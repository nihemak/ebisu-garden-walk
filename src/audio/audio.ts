import type { ZoneId } from '../world/layout';
import type { PlayerSnapshot } from '../player/controller';
import { CAROLS, type Carol } from './carols';

export interface AudioSettings {
  master: number; // 0..1
  bgm: number;
  ambient: number;
  sfx: number;
  muted: boolean;
}

export interface AudioLevels {
  started: boolean;
  active: boolean;
  paused: boolean;
  state: string;
  muted: boolean;
  zone: ZoneId | null;
  masterRms: number;
  bgmRms: number;
  ambientRms: number;
  sfxRms: number;
  bgmStyle: BgmStyle;
  bgmTuneId: string;
  bgmTitle: string;
  bgmPlaylistIndex: number;
  bgmPlaylistLength: number;
  layerGains: Record<string, number>;
}

type LayerKey = 'outdoor' | 'crowd' | 'fountain' | 'indoor';
export type BgmStyle = 'festive' | 'promenade' | 'gallery' | 'musicbox' | 'lobby';

/** ゾーンごとの環境音バランス（駅・アトレ・スカイウォークの音は廃止し、ガーデンプレイス内の空気感のみに） */
const LAYER_TARGETS: Record<ZoneId, Partial<Record<LayerKey, number>>> = {
  A: { outdoor: 0.85, crowd: 0.25 },
  B: { outdoor: 0.55, crowd: 0.9, fountain: 0.12 },
  C: { outdoor: 0.8, crowd: 0.45, fountain: 1.0 },
  D: { outdoor: 0.82, crowd: 0.2 },
  E: { indoor: 0.92, crowd: 0.55, fountain: 0.28 },
  F: { outdoor: 0.78, crowd: 0.55, fountain: 0.32 },
  G: { indoor: 1.0, crowd: 0.18 },
};

/**
 * ゾーンごとの BGM の表情。10 曲のパブリックドメイン・キャロルを共通プレイリストとして巡回し、
 * 場所によって編成（ベル／オルゴール／ギャラリー／ロビーなど）を変える。
 */
const BGM_STYLE_BY_ZONE: Record<ZoneId, BgmStyle> = {
  A: 'festive',
  B: 'festive',
  C: 'promenade',
  D: 'promenade',
  E: 'gallery',
  F: 'musicbox',
  G: 'lobby',
};

const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** すべての音を Web Audio API の自前合成で鳴らす（外部音源・既存の録音・歌詞・アナウンス音声は不使用） */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { master: 0.5, bgm: 0.4, ambient: 0.7, sfx: 0.65, muted: true };
  private started = false;
  private active = false;
  private paused = false;
  private muted = false;
  private zone: ZoneId | null = null;
  /** iOS Safari のアンロック（無音バッファ再生）を済ませたか */
  private primed = false;

  private masterGain!: GainNode;
  private bgmBus!: GainNode;
  private ambientBus!: GainNode;
  private sfxBus!: GainNode;
  private masterAnalyser!: AnalyserNode;
  private bgmAnalyser!: AnalyserNode;
  private ambientAnalyser!: AnalyserNode;
  private sfxAnalyser!: AnalyserNode;

  private layers: Record<LayerKey, { gain: GainNode; value: number }> = {} as never;
  private noiseBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  // BGM（パブリックドメインの定番キャロル 10 曲を巡回。ゾーンで編成が変わる）
  private nextNoteTime = 0;
  /** 現在の曲の中での 8 分音符スロット位置 */
  private carolStep = 0;
  /** CAROLS 配列のインデックス（共通プレイリスト） */
  private playlistIndex = 0;
  private bgmStyle: BgmStyle = 'festive';

  // 環境のきっかけ音
  private bellTimer = 7;
  private stepCooldown = 0;

  get isStarted(): boolean {
    return this.started;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** 現在の曲（プレイリストの並び順） */
  get currentCarol(): Carol {
    const n = CAROLS.length;
    return CAROLS[((this.playlistIndex % n) + n) % n];
  }

  /** 現在の曲名（HUD 表示用） */
  get currentBgmTitle(): string {
    return this.currentCarol.title;
  }

  /** 実際に音が鳴っている状態か（HUD の曲名表示用） */
  get isAudible(): boolean {
    return this.started && this.active && !this.paused && !this.muted;
  }

  /** 現在の AudioContext の状態（running / suspended / interrupted / closed / none） */
  get state(): string {
    return this.ctx ? String(this.ctx.state) : 'none';
  }

  /** 再生中なのに音声が止まっている（iOS のユーザー操作待ちなど）か */
  get needsGesture(): boolean {
    return this.active && !this.paused && !this.muted && this.state !== 'running';
  }

  /**
   * 最初のユーザー操作（pointerdown / touchend / click）で同期的に呼ぶ iOS 向けのアンロック。
   * AudioContext を作成・再開し、無音バッファを 1 回再生して iOS Safari でも確実に音を出せるようにする。
   */
  unlock(): void {
    try {
      this.applyAudioSession();
      this.ensureContext();
      const ctx = this.ctx;
      if (!ctx) return;
      if (this.state !== 'running') {
        void ctx.resume().catch(() => {
          /* 自動再生制限は無視してゲームは継続 */
        });
      }
      if (!this.primed) {
        const length = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 0.03));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate || 44100);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        this.primed = true;
      }
      this.applyMaster();
    } catch {
      /* AudioContext 非対応・作成失敗でもゲームは継続する */
    }
  }

  /** ユーザー操作から音声を再有効化する（停止中の「音声をオンにする」ボタン用） */
  async unlockAndResume(): Promise<void> {
    this.unlock();
    if (this.ctx && this.state !== 'running') {
      try {
        await this.ctx.resume();
      } catch {
        /* noop */
      }
    }
    this.applyMaster();
    this.syncSchedule();
  }

  /** iOS では AudioSession API が使える場合に playback を指定する（サイレントスイッチ対策のベストエフォート） */
  private applyAudioSession(): void {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & { audioSession?: { type?: string } };
    try {
      if (nav.audioSession && typeof nav.audioSession.type === 'string') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      /* 読み取り専用・未対応ブラウザでは無視 */
    }
  }

  /** 停止・中断からの復帰時に、過去の予約時刻がたまって音が連打されるのを防ぐ */
  private syncSchedule(): void {
    if (!this.ctx) return;
    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.15;
    }
  }

  /** ユーザー操作（クリック）をきっかけに呼ぶ。AudioContext を再開する */
  async startGame(): Promise<void> {
    this.unlock();
    if (!this.ctx) return;
    this.active = true;
    try {
      if (this.state !== 'running') await this.ctx.resume();
    } catch {
      /* 自動再生制限は無視してゲームは継続 */
    }
    this.applyMaster();
    this.started = true;
    this.nextNoteTime = this.ctx.currentTime + 0.15;
    this.playlistIndex = 0;
    this.carolStep = 0;
    this.bellTimer = 7;
    this.bgmStyle = this.zone ? BGM_STYLE_BY_ZONE[this.zone] : 'festive';
  }

  stopGame(): void {
    this.active = false;
    this.applyMaster();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyMaster();
  }

  async resumeIfNeeded(): Promise<void> {
    if (!this.ctx) return;
    try {
      if (this.state !== 'running') await this.ctx.resume();
    } catch {
      /* noop */
    }
    this.syncSchedule();
    this.applyMaster();
  }

  async suspend(): Promise<void> {
    if (!this.ctx) return;
    try {
      await this.ctx.suspend();
    } catch {
      /* noop */
    }
  }

  async resume(): Promise<void> {
    if (!this.ctx || !this.started) return;
    try {
      if (this.state !== 'running') await this.ctx.resume();
    } catch {
      /* noop */
    }
    this.syncSchedule();
    this.applyMaster();
  }

  restart(): void {
    this.playlistIndex = 0;
    this.carolStep = 0;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.15;
      this.bellTimer = 7;
    }
    this.zone = null;
    this.paused = false;
    this.active = false;
    this.bgmStyle = 'festive';
    this.applyMaster();
  }

  setSettings(s: AudioSettings): void {
    const wasMuted = this.muted;
    this.settings = { ...s };
    this.muted = s.muted;
    if (wasMuted && !this.muted) this.syncSchedule();
    this.applyMaster();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.settings.muted = muted;
    if (!muted) this.syncSchedule();
    this.applyMaster();
  }

  private applyMaster(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const audible = this.active && !this.paused && !this.muted;
    const master = audible ? this.settings.master : 0;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.bgmBus.gain.setTargetAtTime(this.settings.bgm, now, 0.08);
    this.ambientBus.gain.setTargetAtTime(this.settings.ambient, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(this.settings.sfx, now, 0.05);
  }

  private ensureContext(): void {
    if (this.ctx) return;
    this.applyAudioSession();
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    ctx.addEventListener('statechange', () => {
      if (this.state !== 'running') {
        // iOS の interrupted / suspended から復帰したら次のジェスチャで再アンロックする
        this.primed = false;
      } else {
        this.syncSchedule();
        this.applyMaster();
      }
    });

    // バスと解析ノード
    this.masterGain = ctx.createGain();
    this.masterAnalyser = ctx.createAnalyser();
    this.masterAnalyser.fftSize = 2048;
    // 全体の音量を整える控えめなコンプレッサー（音割れ防止）
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 14;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.25;
    this.masterGain.connect(compressor);
    compressor.connect(this.masterAnalyser);
    this.masterAnalyser.connect(ctx.destination);

    const makeBus = (): [GainNode, AnalyserNode] => {
      const g = ctx.createGain();
      const a = ctx.createAnalyser();
      a.fftSize = 2048;
      g.connect(a);
      a.connect(this.masterGain);
      return [g, a];
    };
    [this.bgmBus, this.bgmAnalyser] = makeBus();
    [this.ambientBus, this.ambientAnalyser] = makeBus();
    [this.sfxBus, this.sfxAnalyser] = makeBus();
    this.applyMaster();

    // ノイズバッファ（ブラウン風・ホワイト）
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.5);
    const brown = ctx.createBuffer(1, len, sr);
    const white = ctx.createBuffer(1, len, sr);
    const bd = brown.getChannelData(0);
    const wd = white.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      wd[i] = w * 0.55;
      last = (last + 0.02 * w) / 1.02;
      bd[i] = last * 3.2;
    }
    this.noiseBuffer = brown;
    this.whiteBuffer = white;

    // ガーデンプレイス内の環境音レイヤー
    this.buildLayers(ctx);
  }

  private makeLoopSource(ctx: AudioContext, buffer: AudioBuffer | null): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = buffer ?? this.whiteBuffer;
    src.loop = true;
    return src;
  }

  private buildLayers(ctx: AudioContext): void {
    const mkLayer = (key: LayerKey, build: (layerGain: GainNode) => void): void => {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.ambientBus);
      build(gain);
      this.layers[key] = { gain, value: 0 };
    };

    // 屋外の夜気（やわらかな風と遠い街の気配。駅・電車・改札の音は入れない）
    mkLayer('outdoor', (out) => {
      const wind = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 440;
      bp.Q.value = 0.32;
      const wg = ctx.createGain();
      wg.gain.value = 0.13;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.055;
      lfo.connect(lfoGain).connect(wg.gain);
      wind.connect(bp).connect(wg).connect(out);
      wind.start();
      lfo.start();
      const city = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;
      const cg = ctx.createGain();
      cg.gain.value = 0.12;
      city.connect(lp).connect(cg).connect(out);
      city.start();
    });

    // 広場の人の気配（やわらかなざわめき。言葉やアナウンスは含まない）
    mkLayer('crowd', (out) => {
      const mur = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 760;
      bp.Q.value = 0.62;
      const mg = ctx.createGain();
      mg.gain.value = 0.075;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.028;
      lfo.connect(lfoGain).connect(mg.gain);
      mur.connect(bp).connect(mg).connect(out);
      mur.start();
      lfo.start();
      const air = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 1500;
      bp2.Q.value = 0.8;
      const ag = ctx.createGain();
      ag.gain.value = 0.022;
      air.connect(bp2).connect(ag).connect(out);
      air.start();
    });

    // 噴水の水音（サッポロ広場・センター広場など）
    mkLayer('fountain', (out) => {
      const water = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2500;
      bp.Q.value = 1.1;
      const wg = ctx.createGain();
      wg.gain.value = 0.036;
      water.connect(bp).connect(wg).connect(out);
      water.start();
      const trickle = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 3600;
      bp2.Q.value = 1.6;
      const tg = ctx.createGain();
      tg.gain.value = 0.02;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.35;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.008;
      lfo.connect(lfoGain).connect(tg.gain);
      trickle.connect(bp2).connect(tg).connect(out);
      trickle.start();
      lfo.start();
      const splash = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      const sg = ctx.createGain();
      sg.gain.value = 0.05;
      splash.connect(lp).connect(sg).connect(out);
      splash.start();
    });

    // 屋内（センター広場 B1・タワー1階ロビー）の落ち着いた空気とハム
    mkLayer('indoor', (out) => {
      const air = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 560;
      bp.Q.value = 0.55;
      const ag = ctx.createGain();
      ag.gain.value = 0.085;
      air.connect(bp).connect(ag).connect(out);
      air.start();
      const low = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      const lg = ctx.createGain();
      lg.gain.value = 0.1;
      low.connect(lp).connect(lg).connect(out);
      low.start();
      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 108;
      const hg = ctx.createGain();
      hg.gain.value = 0.018;
      hum.connect(hg).connect(out);
      hum.start();
    });
  }

  setZone(zone: ZoneId | null): void {
    this.zone = zone;
    if (zone) this.bgmStyle = BGM_STYLE_BY_ZONE[zone];
  }

  /** 足音（床の素材で音色を変える） */
  footstep(snap: PlayerSnapshot): void {
    if (!this.ctx || !this.active || this.muted || this.paused) return;
    if (this.stepCooldown > 0) return;
    this.stepCooldown = 0.2;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    src.loop = false;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    let freq = 480;
    let q = 0.7;
    let dur = 0.1;
    let vol = 0.12;
    if (snap.zone === 'E' || snap.zone === 'G') {
      // 屋内の石床・ロビー
      freq = 920;
      q = 1.2;
      dur = 0.075;
      vol = 0.09;
    } else if (snap.zone === 'B') {
      // 時計広場の石畳
      freq = 640;
      q = 0.95;
      dur = 0.09;
      vol = 0.11;
    } else if (snap.zone === 'F') {
      freq = 520;
      q = 0.65;
      dur = 0.11;
      vol = 0.12;
    } else if (snap.zone === 'A' || snap.zone === 'C' || snap.zone === 'D') {
      freq = 430;
      q = 0.6;
      dur = 0.1;
      vol = 0.115;
    }
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
    // かかとの低い響き
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(snap.zone === 'E' || snap.zone === 'G' ? 76 : 92, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(snap.zone === 'E' || snap.zone === 'G' ? 0.045 : 0.068, t + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    thump.connect(tg).connect(this.sfxBus);
    thump.start(t);
    thump.stop(t + 0.12);
  }

  /** 時計塔の鐘（オリジナルの合成ベル。時計広場で穏やかに鳴らす） */
  private playBell(): void {
    if (!this.ctx || !this.active || this.muted || this.paused) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const partials = [
      [523.25, 0.12],
      [1046.5, 0.06],
      [1568.0, 0.032],
      [2093.0, 0.018],
    ] as const;
    for (const [freq, gain] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g).connect(this.sfxBus);
      o.start(t);
      o.stop(t + 2.5);
    }
  }

  // ---------- BGM の音色ヘルパー（すべてオリジナル合成） ----------

  private playPad(t: number, freqs: number[], gain: number, dur: number, bright = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const f of freqs) {
      for (const detune of [-4, 4]) {
        const o = ctx.createOscillator();
        o.type = bright ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain, t + 0.85);
        g.gain.setValueAtTime(gain, t + dur * 0.78);
        g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.25);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = bright ? 1100 : 720;
        o.connect(lp).connect(g).connect(this.bgmBus);
        o.start(t);
        o.stop(t + dur + 1.4);
      }
    }
  }

  private playBass(t: number, midi: number, gain: number, dur: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = midiHz(midi);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = midiHz(midi) * 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(this.bgmBus);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  /** チェレスタ／オルゴール風のきらめく旋律音 */
  private playBellNote(t: number, midi: number, gain: number, decay = 1.9, bright = 0.25): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = midiHz(midi);
    const specs: [number, number, OscillatorType][] = [
      [1, 1, 'sine'],
      [2.001, bright, 'sine'],
      [3.004, bright * 0.45, 'triangle'],
    ];
    for (const [mult, amp, type] of specs) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * amp), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (mult === 1 ? 1 : 0.55));
      o.connect(g).connect(this.bgmBus);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  /** そりのベル（スレイベル）風の短いきらめき（ホワイトノイズの高域） */
  private playSleigh(t: number, gain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.whiteBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6200 + Math.random() * 600;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    src.connect(hp).connect(bp).connect(g).connect(this.bgmBus);
    const offset = Math.random() * 1.5;
    src.start(t, offset, 0.1);
  }

  /** グロッケン／弦の柔らかい和音アクセント */
  private playSparkleChord(t: number, notes: number[], gain: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (let i = 0; i < notes.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiHz(notes[i] + 12);
      const g = ctx.createGain();
      const st = t + i * 0.035;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(gain, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.2);
      o.connect(g).connect(this.bgmBus);
      o.start(st);
      o.stop(st + 1.3);
    }
  }

  /**
   * BGM: パブリックドメインの定番キャロルを共通プレイリストとして順番に再生する。
   * 曲ごとに拍子・テンポ・メロディ・和音が異なり、ゾーンの雰囲気（bgmStyle）で編成と表情を変える。
   * 和音・伴奏・音色・テンポはすべて自前のオリジナル編曲。
   */
  private scheduleBgm(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const style = this.bgmStyle;
    while (this.nextNoteTime < ctx.currentTime + 0.35) {
      const carol = this.currentCarol;
      const spb = carol.stepsPerBar;
      const totalSteps = carol.melody.length;
      const step = this.carolStep;
      const bar = Math.floor(step / spb);
      const stepInBar = step % spb;
      const beat = 60 / carol.tempo;
      const eighth = beat / 2;
      const barDur = spb * eighth;
      const chord = carol.chords[bar % carol.chords.length];
      const melody = carol.melody[step] ?? null;
      const t = this.nextNoteTime;

      // パッド（小節頭でゆっくり立ち上げる）
      if (stepInBar === 0) {
        if (style === 'gallery') {
          this.playPad(t, chord.pad.map(midiHz), 0.03, barDur, true);
        } else if (style === 'musicbox') {
          this.playPad(t, chord.pad.slice(1, 4).map(midiHz), 0.018, barDur, false);
        } else if (style === 'lobby') {
          this.playPad(t, chord.pad.slice(1, 4).map(midiHz), 0.024, barDur, false);
        } else {
          this.playPad(t, chord.pad.map(midiHz), style === 'festive' ? 0.027 : 0.022, barDur, false);
        }
      }

      // ベース（小節頭と中盤）
      if (stepInBar === 0) this.playBass(t, chord.root - 12, style === 'gallery' ? 0.075 : 0.062, beat * 1.8);
      if (spb >= 4 && stepInBar === Math.floor(spb / 2)) {
        this.playBass(t, chord.root - 5, 0.042, beat * 1.4);
      }

      // 旋律（チェレスタ／オルゴール風。拍の頭は少し強く）
      if (melody !== null) {
        const accent = stepInBar === 0 || stepInBar === Math.floor(spb / 2) ? 1.08 : 0.86;
        if (style === 'festive') {
          this.playBellNote(t, melody + 12, 0.052 * accent, 2.1, 0.3);
          this.playBellNote(t, melody, 0.034 * accent, 1.8, 0.2);
        } else if (style === 'gallery') {
          this.playBellNote(t, melody + 12, 0.045 * accent, 2.4, 0.28);
          this.playBellNote(t, melody, 0.048 * accent, 2.2, 0.18);
        } else if (style === 'musicbox') {
          this.playBellNote(t, melody + 12, 0.056 * accent, 1.1, 0.34);
        } else if (style === 'lobby') {
          this.playBellNote(t, melody, 0.044 * accent, 2.3, 0.16);
        } else {
          this.playBellNote(t, melody + 12, 0.036 * accent, 2.2, 0.2);
        }
      }

      // 伴奏のアルペジオ／きらめき
      const arpAt = (offset: number): number => chord.arp[(((offset % chord.arp.length) + chord.arp.length) % chord.arp.length)];
      if (style === 'festive') {
        if (stepInBar % 2 === 0) {
          this.playBellNote(t, arpAt(stepInBar / 2 + bar) + 12, 0.02, 1.4, 0.2);
        }
        if (stepInBar % 2 === 1 && stepInBar < spb - 1) {
          this.playSleigh(t, stepInBar === 1 || stepInBar === 5 ? 0.034 : 0.022);
        }
        if (stepInBar === 0 && bar % 4 === 0) this.playSparkleChord(t, chord.arp.slice(0, 3), 0.017);
      } else if (style === 'promenade') {
        if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
          this.playBellNote(t, arpAt(stepInBar + bar) + 12, 0.02, 1.8, 0.16);
        }
        if (stepInBar === 3 || stepInBar === spb - 1) this.playSleigh(t, 0.015);
      } else if (style === 'gallery') {
        this.playBellNote(t, arpAt(stepInBar + bar) + 12, stepInBar % 2 === 0 ? 0.022 : 0.014, 1.6, 0.2);
        if (stepInBar === 0 && bar % 2 === 0) this.playSparkleChord(t, chord.arp.slice(1, 4), 0.016);
      } else if (style === 'musicbox') {
        this.playBellNote(t, arpAt(stepInBar + bar * 2) + 12, 0.03, 0.85, 0.36);
        if (stepInBar === 2 || stepInBar === spb - 2) {
          this.playBellNote(t, arpAt(stepInBar + bar) + 24, 0.014, 0.6, 0.3);
        }
      } else {
        // lobby
        if (stepInBar === 0 || stepInBar === 5) {
          this.playBellNote(t, arpAt(stepInBar + bar) + 12, 0.018, 1.7, 0.15);
        }
      }

      this.carolStep++;
      this.nextNoteTime += eighth;
      if (this.carolStep >= totalSteps) {
        this.carolStep = 0;
        this.playlistIndex = (this.playlistIndex + 1) % CAROLS.length;
      }
    }
  }

  update(dt: number): void {
    this.stepCooldown = Math.max(0, this.stepCooldown - dt);
    if (!this.ctx || !this.active) return;

    // 環境音レイヤーのクロスフェード
    const targets: Partial<Record<LayerKey, number>> = this.zone ? LAYER_TARGETS[this.zone] ?? {} : {};
    for (const key of Object.keys(this.layers) as LayerKey[]) {
      const layer = this.layers[key];
      const target = targets[key] ?? 0;
      const k = Math.min(1, dt * 3.6);
      layer.value += (target - layer.value) * k;
      if (layer.value < 0.001) layer.value = 0;
      layer.gain.gain.setTargetAtTime(layer.value, this.ctx.currentTime, 0.1);
    }
    // 音声が止まっている間は BGM を予約しない（復帰時の連打防止）
    this.syncSchedule();
    if (this.state !== 'running') return;
    // ミュート中は新しい音を予約しない（ミュート解除時に syncSchedule() で現在時刻へ合わせる）
    if (!this.muted) this.scheduleBgm();
    // 時計塔の鐘（時計広場にいるとき。穏やかに 22 秒おき）
    if (this.zone === 'B') {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        this.bellTimer = 22;
        this.playBell();
      }
    } else {
      this.bellTimer = 7;
    }
  }

  private rms(analyser: AnalyserNode | undefined): number {
    if (!analyser || !this.ctx || this.ctx.state !== 'running') return 0;
    const buf = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  getLevels(): AudioLevels {
    return {
      started: this.started,
      active: this.active,
      paused: this.paused,
      state: this.ctx?.state ?? 'none',
      muted: this.muted,
      zone: this.zone,
      masterRms: this.muted || this.paused || !this.active ? 0 : this.rms(this.masterAnalyser),
      bgmRms: this.rms(this.bgmAnalyser),
      ambientRms: this.rms(this.ambientAnalyser),
      sfxRms: this.rms(this.sfxAnalyser),
      bgmStyle: this.bgmStyle,
      bgmTuneId: this.currentCarol.id,
      bgmTitle: this.currentCarol.title,
      bgmPlaylistIndex: this.playlistIndex,
      bgmPlaylistLength: CAROLS.length,
      layerGains: Object.fromEntries(Object.entries(this.layers).map(([k, v]) => [k, Number(v.value.toFixed(3))])),
    };
  }
}
