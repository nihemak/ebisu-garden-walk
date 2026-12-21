import type { ZoneId } from '../world/layout';
import type { PlayerSnapshot } from '../player/controller';
import { CAROLS, CORE_CAROL_IDS, carolForArea, getCarolById, type Carol } from './carols';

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
  bgmPlaybackMode: 'area' | 'playlist';
  bgmLoopSingle: boolean;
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
 * ゾーンごとの BGM の表情。通常の散策・オート散策では定番 4 曲を場所ごとに割り当て、
 * ゾーンによって編成（ベル／オルゴール／ギャラリー／ロビーなど）を変える。
 * 音楽モードのプレイリスト再生では「定番4曲」または「すべての曲（10曲）」の曲順コレクションを巡回する。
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
  private settings: AudioSettings = { master: 0.35, bgm: 0.35, ambient: 0.2, sfx: 0.4, muted: false };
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
  private pinkBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  // BGM（場所ごとの割り当て／プレイリスト再生を 2 チャンネルでクロスフェード）
  private readonly bgmCrossfadeSeconds = 4.5;
  private desiredCarol: Carol = CAROLS[0];
  private bgmSlots: { out: GainNode; carol: Carol; step: number; pass: number; nextNoteTime: number; active: boolean }[] = [];
  private activeBgmSlot = 0;
  private bgmStyle: BgmStyle = 'festive';
  private playbackMode: 'area' | 'playlist' = 'area';
  private playlistLoopSingle = false;
  private playlistIds: string[] = [...CORE_CAROL_IDS];
  private lastAreaName = '';

  // 環境のきっかけ音
  private bellTimer = 7;
  private stepCooldown = 0;

  get isStarted(): boolean {
    return this.started;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** 現在の場所に割り当てられた曲（クロスフェード中は新しい曲） */
  get currentCarol(): Carol {
    return this.desiredCarol;
  }

  /** 現在の曲名（HUD 表示用） */
  get currentBgmTitle(): string {
    return this.currentCarol.title;
  }

  /** 実際に音が鳴っている状態か（HUD の曲名表示用） */
  get isAudible(): boolean {
    return this.started && this.active && !this.paused && !this.muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  get isPlaylistMode(): boolean {
    return this.playbackMode === 'playlist';
  }

  get isPausedState(): boolean {
    return this.paused;
  }

  get loopSingle(): boolean {
    return this.playlistLoopSingle;
  }

  /** 現在のプレイリスト曲順コレクション（定番 4 曲／すべての曲のコピー） */
  get playlistTrackIds(): readonly string[] {
    return [...this.playlistIds];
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

  /** 停止・中断・ミュート解除のときに、過去の予約時刻がたまって音が連打されるのを防ぐ */
  private syncSchedule(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const slot of this.bgmSlots) {
      if (slot.active && slot.nextNoteTime < now - 0.25) slot.nextNoteTime = now + 0.15;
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
    this.resetBgmSlots(this.ctx.currentTime);
    this.bellTimer = 7;
    this.bgmStyle = this.playbackMode === 'playlist' ? 'gallery' : this.zone ? BGM_STYLE_BY_ZONE[this.zone] : 'festive';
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
    this.playbackMode = 'area';
    this.playlistLoopSingle = false;
    this.playlistIds = [...CORE_CAROL_IDS];
    this.lastAreaName = '';
    this.desiredCarol = CAROLS[0];
    if (this.ctx) {
      this.resetBgmSlots(this.ctx.currentTime);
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

  /** BGM の 2 チャンネルを初期化する（先頭の曲をアクティブにする） */
  private resetBgmSlots(now: number): void {
    if (!this.ctx || this.bgmSlots.length < 2) return;
    for (const slot of this.bgmSlots) {
      slot.active = false;
      slot.out.gain.cancelScheduledValues(now);
      slot.out.gain.setValueAtTime(0, now);
    }
    const a = this.bgmSlots[0];
    const b = this.bgmSlots[1];
    a.carol = this.desiredCarol;
    a.step = 0;
    a.pass = 0;
    a.nextNoteTime = now + 0.15;
    a.active = true;
    a.out.gain.setValueAtTime(1, now);
    b.carol = this.desiredCarol;
    b.step = 0;
    b.pass = 0;
    b.nextNoteTime = now + 0.15;
    b.active = false;
    b.out.gain.setValueAtTime(0, now);
    this.activeBgmSlot = 0;
  }

  /** 場所が変わったとき、古い曲をフェードアウトしながら新しい曲をフェードインする */
  private crossfadeTo(target: Carol): void {
    const ctx = this.ctx;
    if (!ctx || this.bgmSlots.length < 2) return;
    const now = ctx.currentTime;
    const oldSlot = this.bgmSlots[this.activeBgmSlot];
    const nextIndex = 1 - this.activeBgmSlot;
    const nextSlot = this.bgmSlots[nextIndex];
    const fade = this.bgmCrossfadeSeconds;
    oldSlot.active = false;
    oldSlot.out.gain.cancelScheduledValues(now);
    const oldCur = Math.max(0.0001, oldSlot.out.gain.value);
    oldSlot.out.gain.setValueAtTime(oldCur, now);
    oldSlot.out.gain.linearRampToValueAtTime(0.0001, now + fade);

    nextSlot.carol = target;
    nextSlot.step = 0;
    nextSlot.pass = 0;
    nextSlot.nextNoteTime = now + 0.15;
    nextSlot.active = true;
    nextSlot.out.gain.cancelScheduledValues(now);
    nextSlot.out.gain.setValueAtTime(0, now);
    nextSlot.out.gain.linearRampToValueAtTime(1, now + fade);
    this.activeBgmSlot = nextIndex;
  }

  /** 自前生成のホール残響インパルス（減衰ノイズ＋初期反射。外部の音源・インパルスは使わない） */
  private makeHallImpulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let seed = (0x9e3779b9 ^ (ch * 0x1234567)) >>> 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const white = (seed / 4294967296) * 2 - 1;
        // 高域をやわらかく落として暖かい残響の尾にする
        lp = lp * 0.84 + white * 0.16;
        const u = i / len;
        const env = Math.exp(-u * decay) * (1 - u) * (1 - u);
        data[i] = lp * env;
      }
      // 初期反射（左右でわずかに異なる遅延）
      const early: [number, number][] = [
        [17 + ch * 3, 0.32],
        [36 - ch * 4, 0.22],
        [62 + ch * 2, 0.14],
        [91 + ch * 3, 0.08],
      ];
      for (const [ms, amp] of early) {
        const idx = Math.min(len - 1, Math.max(0, Math.round(ms * 0.001 * rate)));
        data[idx] += amp;
      }
    }
    return buffer;
  }

  /** 必要なら StereoPanner を挟んで左右に配置する（pan=0 ならそのまま out） */
  private pannedOut(ctx: AudioContext, out: AudioNode, pan: number): AudioNode {
    if (!pan || Math.abs(pan) < 0.01 || typeof ctx.createStereoPanner !== 'function') return out;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(out);
    return panner;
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

    const makeBus = (lowpassHz?: number): [GainNode, AnalyserNode] => {
      const g = ctx.createGain();
      const a = ctx.createAnalyser();
      a.fftSize = 2048;
      if (lowpassHz) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lowpassHz;
        lp.Q.value = 0.4;
        g.connect(lp);
        lp.connect(a);
      } else {
        g.connect(a);
      }
      a.connect(this.masterGain);
      return [g, a];
    };
    [this.bgmBus, this.bgmAnalyser] = makeBus();
    // R8.9: BGM にオーケストラ風のホール残響を付ける（自前生成のインパルス応答。外部音源不使用）
    const bgmReverb = ctx.createConvolver();
    bgmReverb.buffer = this.makeHallImpulse(ctx, 2.7, 3.6);
    const bgmReverbLp = ctx.createBiquadFilter();
    bgmReverbLp.type = 'lowpass';
    bgmReverbLp.frequency.value = 3600;
    bgmReverbLp.Q.value = 0.35;
    const bgmReverbWet = ctx.createGain();
    bgmReverbWet.gain.value = 0.28;
    this.bgmBus.connect(bgmReverb);
    bgmReverb.connect(bgmReverbLp).connect(bgmReverbWet).connect(this.masterGain);
    // 環境音の「シャー」を抑えるため、環境音バスにやわらかいローパスを入れる
    [this.ambientBus, this.ambientAnalyser] = makeBus(2200);
    [this.sfxBus, this.sfxAnalyser] = makeBus();
    this.applyMaster();

    // BGM の 2 チャンネル（場所移動時のクロスフェード用）
    this.bgmSlots = [0, 1].map(() => {
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(this.bgmBus);
      return { out, carol: this.desiredCarol, step: 0, pass: 0, nextNoteTime: ctx.currentTime + 0.15, active: false };
    });
    this.activeBgmSlot = 0;

    // ノイズバッファ（ブラウン・ピンク・ホワイト）
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.5);
    const brown = ctx.createBuffer(1, len, sr);
    const pink = ctx.createBuffer(1, len, sr);
    const white = ctx.createBuffer(1, len, sr);
    const bd = brown.getChannelData(0);
    const pd = pink.getChannelData(0);
    const wd = white.getChannelData(0);
    let last = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      wd[i] = w * 0.55;
      last = (last + 0.02 * w) / 1.02;
      bd[i] = last * 3.2;
      // Paul Kellet の簡易ピンクノイズ（高域の「シャー」を抑えた暖かいノイズ）
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    this.noiseBuffer = brown;
    this.pinkBuffer = pink;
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

    // 屋外の夜気（ピンク／ブラウン系のやわらかな風と遠い街の気配。高域のシャーを抑える）
    mkLayer('outdoor', (out) => {
      const wind = this.makeLoopSource(ctx, this.pinkBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 320;
      bp.Q.value = 0.28;
      const wg = ctx.createGain();
      wg.gain.value = 0.11;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain).connect(wg.gain);
      wind.connect(bp).connect(wg).connect(out);
      wind.start();
      lfo.start();
      const city = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      const cg = ctx.createGain();
      cg.gain.value = 0.12;
      city.connect(lp).connect(cg).connect(out);
      city.start();
    });

    // 広場の人の気配（やわらかなざわめき。言葉やアナウンスは含まない）
    mkLayer('crowd', (out) => {
      const mur = this.makeLoopSource(ctx, this.pinkBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 500;
      bp.Q.value = 0.5;
      const mg = ctx.createGain();
      mg.gain.value = 0.055;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.1;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.018;
      lfo.connect(lfoGain).connect(mg.gain);
      mur.connect(bp).connect(mg).connect(out);
      mur.start();
      lfo.start();
      const air = this.makeLoopSource(ctx, this.pinkBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 800;
      const ag = ctx.createGain();
      ag.gain.value = 0.012;
      air.connect(lp).connect(ag).connect(out);
      air.start();
    });

    // 噴水の水音（サッポロ広場・センター広場など。高域のシャーを避け、低めの帯域に抑える）
    mkLayer('fountain', (out) => {
      const water = this.makeLoopSource(ctx, this.pinkBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      bp.Q.value = 0.8;
      const wg = ctx.createGain();
      wg.gain.value = 0.02;
      water.connect(bp).connect(wg).connect(out);
      water.start();
      const trickle = this.makeLoopSource(ctx, this.pinkBuffer);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 1550;
      bp2.Q.value = 1.2;
      const tg = ctx.createGain();
      tg.gain.value = 0.006;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.3;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.002;
      lfo.connect(lfoGain).connect(tg.gain);
      trickle.connect(bp2).connect(tg).connect(out);
      trickle.start();
      lfo.start();
      const splash = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const sg = ctx.createGain();
      sg.gain.value = 0.035;
      splash.connect(lp).connect(sg).connect(out);
      splash.start();
    });

    // 屋内（センター広場 B1・タワー1階ロビー）の落ち着いた空気とハム
    mkLayer('indoor', (out) => {
      const air = this.makeLoopSource(ctx, this.pinkBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 0.5;
      const ag = ctx.createGain();
      ag.gain.value = 0.05;
      air.connect(bp).connect(ag).connect(out);
      air.start();
      const low = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 250;
      const lg = ctx.createGain();
      lg.gain.value = 0.09;
      low.connect(lp).connect(lg).connect(out);
      low.start();
      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 108;
      const hg = ctx.createGain();
      hg.gain.value = 0.014;
      hum.connect(hg).connect(out);
      hum.start();
    });
  }

  /**
   * 現在のゾーンとエリア名を渡す。場所連動モード（area）では場所に対応する曲へ切り替え、
   * ゾーンに応じて編成を変える。プレイリストモード（playlist）では曲を変えず、現在地だけ記録する。
   */
  setZone(zone: ZoneId | null, areaName = ''): void {
    this.zone = zone;
    this.lastAreaName = areaName;
    if (this.playbackMode === 'playlist') return;
    if (zone) this.bgmStyle = BGM_STYLE_BY_ZONE[zone];
    const next = carolForArea(areaName, zone);
    if (this.desiredCarol.id === next.id) return;
    this.desiredCarol = next;
    if (this.started && this.active && this.bgmSlots.length >= 2) this.crossfadeTo(next);
  }

  /** 曲を即座に切り替える（再生中なら 4.5 秒のクロスフェード） */
  private switchToCarol(target: Carol): void {
    if (this.desiredCarol.id === target.id) return;
    this.desiredCarol = target;
    const activeSlot = this.bgmSlots[this.activeBgmSlot];
    if (this.started && this.active && this.bgmSlots.length >= 2 && activeSlot && activeSlot.carol.id !== target.id) {
      this.crossfadeTo(target);
    }
  }

  /**
   * 再生モードを切り替える。
   * - 'area': 場所ごとの固定曲（通常の散策・オート散策）
   * - 'playlist': 選んだ曲を優先し、曲終わりで次の曲へ自動で進む
   */
  setPlaybackMode(mode: 'area' | 'playlist', trackId?: string): void {
    if (mode === 'playlist') {
      this.playbackMode = 'playlist';
      this.bgmStyle = 'gallery';
      const target = trackId ? getCarolById(trackId) : undefined;
      if (target) this.switchToCarol(target);
      return;
    }
    // area モードへ戻す
    this.playbackMode = 'area';
    this.playlistLoopSingle = false;
    this.bgmStyle = this.zone ? BGM_STYLE_BY_ZONE[this.zone] : 'festive';
    const target = carolForArea(this.lastAreaName, this.zone);
    this.switchToCarol(target);
  }

  /** プレイリストモードで指定した曲を再生する */
  playTrack(trackId: string): void {
    const target = getCarolById(trackId);
    if (!target) return;
    this.playbackMode = 'playlist';
    this.bgmStyle = 'gallery';
    this.switchToCarol(target);
  }

  /** プレイリストの曲順コレクションを設定する（定番 4 曲／すべての曲など） */
  setPlaylistCollection(ids: readonly string[]): void {
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      if (!getCarolById(id)) continue;
      seen.add(id);
      valid.push(id);
    }
    if (valid.length > 0) this.playlistIds = valid;
  }

  /** 現在のプレイリストコレクション内で前後の曲 ID を返す */
  private playlistNeighbor(delta: number): string {
    const ids = this.playlistIds.length > 0 ? this.playlistIds : CAROLS.map((c) => c.id);
    let idx = ids.indexOf(this.desiredCarol.id);
    if (idx < 0) idx = delta > 0 ? -1 : 0;
    return ids[(((idx + delta) % ids.length) + ids.length) % ids.length];
  }

  /** プレイリストの次の曲へ */
  nextTrack(): void {
    const next = getCarolById(this.playlistNeighbor(1));
    if (next) this.playTrack(next.id);
  }

  /** プレイリストの前の曲へ */
  prevTrack(): void {
    const prev = getCarolById(this.playlistNeighbor(-1));
    if (prev) this.playTrack(prev.id);
  }

  setPlaylistLoop(loop: boolean): void {
    this.playlistLoopSingle = loop;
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

  // ---------- BGM の音色ヘルパー（すべて自前合成） ----------

  /**
   * R8.9: オーケストラの弦セクション風パッド。
   * 左右にわずかにデチューンしたノコギリ波＋中央の三角波をローパスに通し、
   * ゆっくりしたアタックと長いリリースで弦のうねりを作る。
   */
  private playPad(t: number, freqs: number[], gain: number, dur: number, bright: boolean, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const attack = 0.9;
    const release = 1.55;
    const stopAt = t + dur + release + 0.1;
    const filterHz = bright ? 1500 : 980;
    for (const f of freqs) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = filterHz;
      lp.Q.value = 0.32;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + attack);
      g.gain.setValueAtTime(gain, t + Math.max(attack + 0.05, dur * 0.78));
      g.gain.linearRampToValueAtTime(0.0001, t + dur + release);
      lp.connect(g).connect(out);
      const layers: [number, OscillatorType, number][] = [
        [-7, 'sawtooth', 0.72],
        [0, 'triangle', 0.70],
        [7, 'sawtooth', 0.72],
      ];
      for (const [detune, type, amp] of layers) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = detune;
        const og = ctx.createGain();
        og.gain.value = amp;
        o.connect(og).connect(lp);
        o.start(t);
        o.stop(stopAt);
      }
    }
  }

  /** R8.9: フル・パスで重ねる合唱（「アー」）風パッド。三角波2声＋ビブラート＋ローパス */
  private playChoirPad(t: number, freqs: number[], gain: number, dur: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const attack = 1.2;
    const release = 1.8;
    const stopAt = t + dur + release + 0.1;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 4.7;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 3.4; // セント単位のビブラート（ごく弱い）
    lfo.connect(lfoGain);
    lfo.start(t);
    lfo.stop(stopAt);
    for (const f of freqs) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      lp.Q.value = 0.35;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + attack);
      g.gain.setValueAtTime(gain, t + Math.max(attack + 0.1, dur * 0.72));
      g.gain.linearRampToValueAtTime(0.0001, t + dur + release);
      lp.connect(g).connect(out);
      for (const detune of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const og = ctx.createGain();
        og.gain.value = 0.5;
        o.connect(og).connect(lp);
        // 1 本の LFO から複数のオシレーターへビブラートを分配
        lfoGain.connect(o.detune);
        o.start(t);
        o.stop(stopAt);
      }
    }
  }

  /** R8.9: フル・パスのフレーズ頭に置く、控えめなティンパニ風の低音 */
  private playTimpani(t: number, midi: number, gain: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = midiHz(midi);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.1, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.95, t + 0.18);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = f * 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
    const g2 = ctx.createGain();
    g2.gain.value = 0.14;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    lp.Q.value = 0.35;
    o.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(g).connect(out);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.45);
    o2.stop(t + 1.45);
  }

  /** R8.9: 柔らかいピアノ／フェルトピアノ風の旋律音（チェレスタより温かく丸い） */
  private playPianoNote(t: number, midi: number, gain: number, decay = 2.5, out: AudioNode, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = midiHz(midi);
    const dest = this.pannedOut(ctx, out, pan);
    const specs: [number, number, OscillatorType][] = [
      [1, 0.8, 'triangle'],
      [2.002, 0.3, 'sine'],
      [3.006, 0.1, 'sine'],
      [4.02, 0.05, 'sine'],
    ];
    for (const [mult, amp, type] of specs) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * amp), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (mult === 1 ? 1 : 0.6));
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  /** R8.9: ハープ風のやわらかい伴奏音（ベルより丸く、弦の余韻を残す） */
  private playHarpNote(t: number, midi: number, gain: number, decay = 1.9, out: AudioNode, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = midiHz(midi);
    const dest = this.pannedOut(ctx, out, pan);
    const specs: [number, number, OscillatorType][] = [
      [1, 1, 'sine'],
      [2.002, 0.26, 'triangle'],
      [3.008, 0.1, 'sine'],
    ];
    for (const [mult, amp, type] of specs) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * amp), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * (mult === 1 ? 1 : 0.55));
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  private playBass(t: number, midi: number, gain: number, dur: number, out: AudioNode): void {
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
    lp.connect(g).connect(out);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  /** チェレスタ／オルゴール風のやわらかな旋律音 */
  private playBellNote(t: number, midi: number, gain: number, decay = 1.9, bright = 0.25, out: AudioNode, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const f = midiHz(midi);
    const dest = this.pannedOut(ctx, out, pan);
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
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  /** グロッケン／弦の柔らかい和音アクセント */
  private playSparkleChord(t: number, notes: number[], gain: number, out: AudioNode, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const dest = this.pannedOut(ctx, out, pan);
    for (let i = 0; i < notes.length; i++) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiHz(notes[i] + 12);
      const g = ctx.createGain();
      const st = t + i * 0.035;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(gain, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.2);
      o.connect(g).connect(dest);
      o.start(st);
      o.stop(st + 1.3);
    }
  }

  /**
   * BGM: 場所ごとに割り当てたパブリックドメインの定番キャロルを 1 チャンネルで再生する。
   * 曲ごとに拍子・テンポ・メロディ・和音が異なり、ゾーンの雰囲気（bgmStyle）で編成と表情を変える。
   * 和音・伴奏・音色・テンポはすべて自前のオリジナル編曲。スレイベルのホワイトノイズは使わない。
   */
  private scheduleBgmChannel(
    slot: { out: GainNode; carol: Carol; step: number; pass: number; nextNoteTime: number; active: boolean },
    style: BgmStyle,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const carol = slot.carol;
    const spb = carol.stepsPerBar;
    const totalSteps = carol.melody.length;
    const totalPasses = Math.max(1, carol.passes ?? 1);
    const beat = 60 / carol.tempo;
    const eighth = beat / 2;
    while (slot.nextNoteTime < ctx.currentTime + 0.35) {
      const t = slot.nextNoteTime;
      const step = slot.step;
      const bar = Math.floor(step / spb);
      const stepInBar = step % spb;
      const barDur = spb * eighth;
      const chord = carol.chords[bar % carol.chords.length];
      const melody = carol.melody[step] ?? null;
      const out = slot.out;
      const pass = slot.pass;
      // パスごとのアレンジ: 導入（疎）→ 通常 → フル（厚い）→ 通常 → … → アウトロ（疎）
      const arrangement: 'intro' | 'normal' | 'full' | 'outro' =
        totalPasses <= 1 ? 'normal' : pass === 0 ? 'intro' : pass === totalPasses - 1 ? 'outro' : pass % 3 === 2 ? 'full' : 'normal';
      const soft = arrangement === 'intro' || arrangement === 'outro';
      const dense = arrangement === 'full';
      // ごくわずかなヒューマナイズ（±6ms）と左右の広がり
      const humanT = t + Math.sin(step * 1.7 + bar * 0.9 + pass * 0.6) * 0.006;
      const melodyPan = Math.sin(step * 0.23 + bar * 0.61 + pass * 0.37) * 0.14;
      const arpPan = Math.sin((step + bar) * 0.9 + pass * 0.5) * 0.34;
      const arpAt = (offset: number): number => chord.arp[(((offset % chord.arp.length) + chord.arp.length) % chord.arp.length)];

      // オーケストラの弦セクション風パッド（全スタイルで厚みを出す）
      if (stepInBar === 0) {
        if (style === 'gallery') this.playPad(t, chord.pad.map(midiHz), 0.022, barDur, true, out);
        else if (style === 'musicbox') this.playPad(t, chord.pad.slice(1, 4).map(midiHz), 0.014, barDur, false, out);
        else if (style === 'lobby') this.playPad(t, chord.pad.slice(1, 4).map(midiHz), 0.019, barDur, false, out);
        else this.playPad(t, chord.pad.map(midiHz), style === 'festive' ? 0.022 : 0.018, barDur, style === 'festive', out);
        // フルのパスで合唱とティンパニを重ね、オーケストラのクライマックスを作る
        if (dense && style !== 'musicbox') {
          this.playChoirPad(t, chord.pad.slice(1, 4).map((n) => midiHz(n + 12)), 0.011, barDur, out);
          if ((style === 'festive' || style === 'gallery' || style === 'promenade') && bar % 4 === 0) {
            this.playTimpani(t, chord.root, 0.035, out);
          }
        }
      }

      // ベース（小節頭と中盤。導入・アウトロでは小節頭のみ）
      if (stepInBar === 0) this.playBass(t, chord.root - 12, style === 'gallery' ? 0.06 : 0.052, beat * 1.8, out);
      if (!soft && spb >= 4 && stepInBar === Math.floor(spb / 2)) {
        this.playBass(t, chord.root - 5, 0.036, beat * 1.4, out);
      }

      // 旋律（スタイルごとにピアノ／ベル／チェレスタを主役にし、オクターブを重ねる）
      if (melody !== null) {
        const accent = stepInBar === 0 || stepInBar === Math.floor(spb / 2) ? 1.06 : 0.88;
        if (soft) {
          if (style === 'musicbox') {
            this.playBellNote(humanT, melody + 12, 0.032 * accent, 1.6, 0.22, out, melodyPan);
          } else if (style === 'lobby' || style === 'gallery') {
            this.playPianoNote(humanT, melody, (style === 'lobby' ? 0.034 : 0.028) * accent, 2.9, out, melodyPan);
            this.playBellNote(humanT, melody + 12, 0.011 * accent, 2.5, 0.12, out, -melodyPan * 0.7);
          } else {
            this.playBellNote(humanT, melody, 0.040 * accent, 2.7, 0.14, out, melodyPan);
          }
        } else if (style === 'festive') {
          this.playBellNote(humanT, melody, 0.040 * accent, 2.4, 0.18, out, melodyPan);
          this.playBellNote(humanT, melody + 12, 0.016 * accent, 2.6, 0.2, out, -melodyPan);
          this.playPianoNote(humanT, melody - 12, (dense ? 0.015 : 0.011) * accent, 2.8, out, -melodyPan * 0.5);
          if (dense) this.playBellNote(humanT, melody - 12, 0.014 * accent, 2.4, 0.08, out, 0);
        } else if (style === 'gallery') {
          this.playPianoNote(humanT, melody, 0.030 * accent, 2.9, out, melodyPan);
          this.playBellNote(humanT, melody + 12, 0.023 * accent, 2.6, 0.22, out, -melodyPan);
          if (dense) this.playPianoNote(humanT, melody - 12, 0.016 * accent, 2.8, out, 0);
        } else if (style === 'musicbox') {
          this.playBellNote(humanT, melody + 12, 0.038 * accent, 1.4, 0.26, out, melodyPan);
          if (dense) this.playBellNote(humanT, melody, 0.012 * accent, 2.2, 0.12, out, -melodyPan);
        } else if (style === 'lobby') {
          this.playPianoNote(humanT, melody, 0.040 * accent, 3.0, out, melodyPan);
          this.playBellNote(humanT, melody + 12, 0.012 * accent, 2.6, 0.12, out, -melodyPan);
          if (dense) this.playPianoNote(humanT, melody - 12, 0.018 * accent, 2.8, out, 0);
        } else {
          // promenade
          this.playPianoNote(humanT, melody, 0.023 * accent, 2.8, out, melodyPan);
          this.playBellNote(humanT, melody + 12, 0.025 * accent, 2.5, 0.16, out, -melodyPan);
          if (dense) this.playBellNote(humanT, melody - 12, 0.014 * accent, 2.4, 0.08, out, 0);
        }
      }

      // 伴奏のアルペジオ／きらめき（スレイベルのノイズは廃止し、控えめに。導入・アウトロでは省略）
      if (!soft) {
        if (style === 'festive') {
          if (stepInBar % 2 === 0) {
            this.playBellNote(humanT, arpAt(stepInBar / 2 + bar) + 12, 0.013, 1.8, 0.14, out, arpPan);
          }
          if (stepInBar === 0 && bar % 4 === 0) this.playSparkleChord(humanT, chord.arp.slice(0, 3), 0.012, out, arpPan * 0.7);
        } else if (style === 'promenade') {
          if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.019, 2.0, out, arpPan);
          }
        } else if (style === 'gallery') {
          if (stepInBar % 2 === 0) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.019, 1.9, out, arpPan);
          }
          if (stepInBar === 0 && bar % 2 === 0) this.playSparkleChord(humanT, chord.arp.slice(1, 4), 0.012, out, -arpPan * 0.6);
        } else if (style === 'musicbox') {
          if (stepInBar % 2 === 0) {
            this.playBellNote(humanT, arpAt(stepInBar + bar * 2) + 12, 0.022, 1.0, 0.3, out, arpPan);
          }
          if (stepInBar === 2 || stepInBar === spb - 2) {
            this.playBellNote(humanT, arpAt(stepInBar + bar) + 24, 0.010, 0.7, 0.24, out, -arpPan);
          }
        } else {
          // lobby
          if (stepInBar === 0 || stepInBar === 5) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.017, 1.9, out, arpPan);
          }
        }
        // フルのパスでは合いの手のアルペジオを少し足して厚みを出す
        if (dense) {
          if (style === 'festive' && stepInBar % 2 === 1) {
            this.playBellNote(humanT, arpAt(stepInBar + bar) + 12, 0.008, 1.6, 0.12, out, -arpPan);
          } else if (style === 'gallery' && stepInBar % 2 === 1) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.011, 1.8, out, -arpPan);
          } else if (style === 'promenade' && (stepInBar === 1 || stepInBar === 4)) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.011, 1.8, out, -arpPan);
          } else if (style === 'musicbox' && stepInBar % 2 === 1) {
            this.playBellNote(humanT, arpAt(stepInBar + bar) + 12, 0.012, 0.9, 0.22, out, -arpPan);
          } else if (style === 'lobby' && stepInBar === 3) {
            this.playHarpNote(humanT, arpAt(stepInBar + bar) + 12, 0.011, 1.8, out, -arpPan);
          }
        }
      }

      slot.step++;
      slot.nextNoteTime += eighth;
      if (slot.step >= totalSteps) {
        slot.step = 0;
        if (slot.pass + 1 < totalPasses) {
          slot.pass++;
        } else {
          slot.pass = 0;
          if (this.playbackMode === 'playlist' && !this.playlistLoopSingle && this.bgmSlots[this.activeBgmSlot] === slot) {
            const next = getCarolById(this.playlistNeighbor(1)) ?? CAROLS[0];
            this.desiredCarol = next;
            this.crossfadeTo(next);
            return;
          }
        }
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
    if (!this.muted) {
      for (const slot of this.bgmSlots) {
        if (slot.active) this.scheduleBgmChannel(slot, this.bgmStyle);
      }
    }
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
      bgmPlaybackMode: this.playbackMode,
      bgmLoopSingle: this.playlistLoopSingle,
      bgmTuneId: this.currentCarol.id,
      bgmTitle: this.currentCarol.title,
      bgmPlaylistIndex: Math.max(0, this.playlistIds.indexOf(this.currentCarol.id)),
      bgmPlaylistLength: this.playlistIds.length,
      layerGains: Object.fromEntries(Object.entries(this.layers).map(([k, v]) => [k, Number(v.value.toFixed(3))])),
    };
  }
}
