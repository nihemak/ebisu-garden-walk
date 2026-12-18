import type { ZoneId } from '../world/layout';
import type { PlayerSnapshot } from '../player/controller';

export interface AudioSettings {
  master: number; // 0..1
  bgm: number;
  ambient: number;
  sfx: number;
  voice: number;
  muted: boolean;
}

export interface AudioLevels {
  started: boolean;
  active: boolean;
  paused: boolean;
  state: string;
  muted: boolean;
  zone: ZoneId | null;
  onBelt: boolean;
  masterRms: number;
  bgmRms: number;
  ambientRms: number;
  sfxRms: number;
  voiceRms: number;
  layerGains: Record<string, number>;
  caption: string | null;
}

type LayerKey = 'station' | 'atre' | 'jr' | 'skywalk' | 'outdoor' | 'garden';

const LAYER_TARGETS: Record<ZoneId, Partial<Record<LayerKey, number>>> = {
  A: { station: 1 },
  B: { atre: 1 },
  C: { jr: 1 },
  D: { skywalk: 1 },
  E: { outdoor: 1 },
  F: { garden: 1 },
  G: { atre: 0.45, garden: 0.35 },
};

const ANNOUNCEMENTS: Partial<Record<ZoneId, string>> = {
  B: '三階のガーデンゲートです。スカイウォーク方面へ、まっすぐお進みください。',
  C: 'JR恵比寿駅の東口改札です。そのまま進むと、スカイウォークの入口があります。',
  D: '恵比寿スカイウォークです。動く歩道に乗ると、ガーデンプレイス方面へ進みます。',
  F: '恵比寿ガーデンプレイスに到着しました。時計広場と冬のイルミネーションをお楽しみください。',
  G: 'タワー一階の公共ロビーです。夜の街並みを、窓辺からご覧いただけます。',
};

/** すべての音を Web Audio API のオリジナル合成で鳴らす（外部音源・既存曲は不使用） */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = { master: 0.8, bgm: 0.45, ambient: 0.75, sfx: 0.7, voice: 0.7, muted: false };
  private started = false;
  private active = false;
  private paused = false;
  private muted = false;
  private zone: ZoneId | null = null;
  private onBelt = false;
  private lastZoneForAnnouncement: ZoneId | null = null;
  private announced = new Set<ZoneId>();

  private masterGain!: GainNode;
  private bgmBus!: GainNode;
  private ambientBus!: GainNode;
  private sfxBus!: GainNode;
  private voiceBus!: GainNode;
  private masterAnalyser!: AnalyserNode;
  private bgmAnalyser!: AnalyserNode;
  private ambientAnalyser!: AnalyserNode;
  private sfxAnalyser!: AnalyserNode;
  private voiceAnalyser!: AnalyserNode;

  private layers: Record<LayerKey, { gain: GainNode; value: number }> = {} as never;
  private noiseBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  // BGM
  private nextNoteTime = 0;
  private noteIndex = 0;
  private readonly tempo = 72;
  private bgmTimer = 0;

  // 環境のきっかけ音
  private beltTickTimer = 0;
  private bellTimer = 0;
  private stepCooldown = 0;
  private caption: string | null = null;
  private captionHideTimer: number | null = null;

  onCaption?: (text: string | null) => void;

  get isStarted(): boolean {
    return this.started;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** ユーザー操作（クリック）をきっかけに呼ぶ。AudioContext を再開する */
  async startGame(): Promise<void> {
    this.ensureContext();
    if (!this.ctx) return;
    this.active = true;
    try {
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch {
      /* 自動再生制限は無視してゲームは継続 */
    }
    this.applyMaster();
    this.started = true;
    this.nextNoteTime = this.ctx.currentTime + 0.15;
    this.noteIndex = 0;
    this.bellTimer = 8;
    // 入場のオリジナルあいさつ（創作）
    this.announce('冬の恵比寿ガーデンプレイスへ、ようこそ。ゆっくりとお歩きください。');
  }

  stopGame(): void {
    this.active = false;
    this.applyMaster();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* noop */
    }
    this.setCaption(null);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyMaster();
  }

  async resumeIfNeeded(): Promise<void> {
    if (!this.ctx) return;
    try {
      if (this.ctx.state !== 'running') await this.ctx.resume();
    } catch {
      /* noop */
    }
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
      await this.ctx.resume();
    } catch {
      /* noop */
    }
  }

  restart(): void {
    this.announced.clear();
    this.lastZoneForAnnouncement = null;
    this.noteIndex = 0;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.15;
      this.bgmTimer = 0;
      this.bellTimer = 8;
      this.beltTickTimer = 0;
    }
    this.zone = null;
    this.onBelt = false;
    this.paused = false;
    this.active = false;
    this.applyMaster();
    this.setCaption(null);
  }

  setSettings(s: AudioSettings): void {
    this.settings = { ...s };
    this.muted = s.muted;
    this.applyMaster();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.settings.muted = muted;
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
    this.voiceBus.gain.setTargetAtTime(this.settings.voice, now, 0.05);
  }

  private ensureContext(): void {
    if (this.ctx) return;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;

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
    [this.voiceBus, this.voiceAnalyser] = makeBus();
    this.applyMaster();

    // ノイズバッファ（ピンク風・ブラウン風）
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

    // 各場所の環境音レイヤー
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

    // 駅（地下の響き・改札・遠い電車）
    mkLayer('station', (out) => {
      const rumble = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 190;
      const g = ctx.createGain();
      g.gain.value = 0.42;
      rumble.connect(lp).connect(g).connect(out);
      rumble.start();
      // 遠い電車のうねり
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 46;
      const og = ctx.createGain();
      og.gain.value = 0.05;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.025;
      lfo.connect(lfoGain).connect(og.gain);
      osc.connect(og).connect(out);
      osc.start();
      lfo.start();
      // ざわめき（ゆっくりした波で人の気配に厚みを出す）
      const mur = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 0.7;
      const mg = ctx.createGain();
      mg.gain.value = 0.075;
      const mLfo = ctx.createOscillator();
      mLfo.frequency.value = 0.11;
      const mLfoGain = ctx.createGain();
      mLfoGain.gain.value = 0.022;
      mLfo.connect(mLfoGain).connect(mg.gain);
      mur.connect(bp).connect(mg).connect(out);
      mur.start();
      mLfo.start();
      // 改札のやわらかいオリジナル音（周期的に小さく）
      const chime = (): void => {
        if (!this.ctx || !this.active) return;
        const t = this.ctx.currentTime;
        [659.25, 880.0].forEach((freq, i) => {
          const o = this.ctx!.createOscillator();
          o.type = 'sine';
          o.frequency.value = freq;
          const g = this.ctx!.createGain();
          const st = t + i * 0.14;
          g.gain.setValueAtTime(0.0001, st);
          g.gain.exponentialRampToValueAtTime(0.028, st + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.45);
          o.connect(g).connect(this.ambientBus);
          o.start(st);
          o.stop(st + 0.5);
        });
      };
      window.setInterval(() => {
        if (this.zone === 'A' && this.active && !this.muted && !this.paused) chime();
      }, 7300);
    });

    // アトレ（館内のざわめき・店先の空気）
    mkLayer('atre', (out) => {
      const air = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 0.55;
      const g = ctx.createGain();
      g.gain.value = 0.12;
      air.connect(bp).connect(g).connect(out);
      air.start();
      const low = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      const lg = ctx.createGain();
      lg.gain.value = 0.1;
      low.connect(lp).connect(lg).connect(out);
      low.start();
      // やわらかい空調のハム
      const hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 118;
      const hg = ctx.createGain();
      hg.gain.value = 0.025;
      hum.connect(hg).connect(out);
      hum.start();
      // 館内の明るい空気（高めの帯域をほんのり）
      const bright = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 1650;
      bp2.Q.value = 0.8;
      const bg = ctx.createGain();
      bg.gain.value = 0.026;
      const bLfo = ctx.createOscillator();
      bLfo.frequency.value = 0.16;
      const bLfoGain = ctx.createGain();
      bLfoGain.gain.value = 0.01;
      bLfo.connect(bLfoGain).connect(bg.gain);
      bright.connect(bp2).connect(bg).connect(out);
      bright.start();
      bLfo.start();
    });

    // JR（コンコースの空気・電車の気配）
    mkLayer('jr', (out) => {
      const air = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 0.45;
      const g = ctx.createGain();
      g.gain.value = 0.14;
      air.connect(bp).connect(g).connect(out);
      air.start();
      const train = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      const tg = ctx.createGain();
      tg.gain.value = 0.16;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.08;
      lfo.connect(lfoGain).connect(tg.gain);
      train.connect(lp).connect(tg).connect(out);
      train.start();
      lfo.start();
      // 改札の小さな電子音（周期的なやわらかいビープ・創作）
      const beep = (): void => {
        if (!this.ctx || !this.active) return;
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 1568;
        const gg = this.ctx.createGain();
        const t = this.ctx.currentTime;
        gg.gain.setValueAtTime(0.0001, t);
        gg.gain.exponentialRampToValueAtTime(0.026, t + 0.01);
        gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(gg).connect(this.ambientBus);
        o.start(t);
        o.stop(t + 0.14);
      };
      beep();
      window.setInterval(() => {
        if (this.zone === 'C' && this.active && !this.muted && !this.paused) beep();
      }, 5200);
    });

    // スカイウォーク（モーターの低音・ガラス越しの街）
    mkLayer('skywalk', (out) => {
      const motor = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 240;
      const g = ctx.createGain();
      g.gain.value = 0.32;
      motor.connect(lp).connect(g).connect(out);
      motor.start();
      for (const f of [58, 86.5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = 0.07;
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.value = 210;
        o.connect(lpf).connect(og).connect(out);
        o.start();
      }
      const city = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 760;
      bp.Q.value = 0.5;
      const cg = ctx.createGain();
      cg.gain.value = 0.05;
      city.connect(bp).connect(cg).connect(out);
      city.start();
      // ガラス越しの空気のざわめき
      const glass = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'highpass';
      bp2.frequency.value = 2400;
      const gg = ctx.createGain();
      gg.gain.value = 0.022;
      glass.connect(bp2).connect(gg).connect(out);
      glass.start();
    });

    // 屋外（風・遠い交通）
    mkLayer('outdoor', (out) => {
      const wind = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 480;
      bp.Q.value = 0.35;
      const wg = ctx.createGain();
      wg.gain.value = 0.14;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain).connect(wg.gain);
      wind.connect(bp).connect(wg).connect(out);
      wind.start();
      lfo.start();
      const traffic = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 150;
      const tg = ctx.createGain();
      tg.gain.value = 0.12;
      traffic.connect(lp).connect(tg).connect(out);
      traffic.start();
    });

    // ガーデンプレイス（広場のざわめき・噴水・夜の空気）
    mkLayer('garden', (out) => {
      const mur = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 820;
      bp.Q.value = 0.65;
      const mg = ctx.createGain();
      mg.gain.value = 0.085;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.13;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.03;
      lfo.connect(lfoGain).connect(mg.gain);
      mur.connect(bp).connect(mg).connect(out);
      mur.start();
      lfo.start();
      const fountain = this.makeLoopSource(ctx, this.whiteBuffer);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2400;
      hp.Q.value = 1.1;
      const fg = ctx.createGain();
      fg.gain.value = 0.035;
      fountain.connect(hp).connect(fg).connect(out);
      fountain.start();
      const air = this.makeLoopSource(ctx, this.noiseBuffer);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      const ag = ctx.createGain();
      ag.gain.value = 0.12;
      const aLfo = ctx.createOscillator();
      aLfo.frequency.value = 0.07;
      const aLfoGain = ctx.createGain();
      aLfoGain.gain.value = 0.035;
      aLfo.connect(aLfoGain).connect(ag.gain);
      air.connect(lp).connect(ag).connect(out);
      air.start();
      aLfo.start();
      // 噴水のきらめく水音（高めの帯域）
      const trickle = this.makeLoopSource(ctx, this.whiteBuffer);
      const bp3 = ctx.createBiquadFilter();
      bp3.type = 'bandpass';
      bp3.frequency.value = 3400;
      bp3.Q.value = 1.6;
      const tg = ctx.createGain();
      tg.gain.value = 0.018;
      trickle.connect(bp3).connect(tg).connect(out);
      trickle.start();
    });
  }

  setZone(zone: ZoneId | null, onBelt: boolean): void {
    const changed = zone !== this.zone;
    this.zone = zone;
    this.onBelt = onBelt;
    if (!this.ctx) return;
    // 場所ごとのアナウンス（同じ場所では一度だけ）
    if (changed && zone && !this.announced.has(zone)) {
      if (this.lastZoneForAnnouncement !== zone) {
        this.lastZoneForAnnouncement = zone;
        const text = ANNOUNCEMENTS[zone];
        if (text && this.active && !this.paused) {
          this.announced.add(zone);
          this.announce(text, true);
        }
      }
    }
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
    let freq = 500;
    let q = 0.8;
    let dur = 0.1;
    let vol = 0.16;
    if (snap.onBelt) {
      freq = 300;
      q = 0.6;
      dur = 0.07;
      vol = 0.045;
    } else if (snap.zone === 'B') {
      freq = 1100;
      q = 1.4;
      dur = 0.07;
      vol = 0.1;
    } else if (snap.zone === 'A' || snap.zone === 'C') {
      freq = 380;
      q = 0.7;
      dur = 0.09;
      vol = 0.13;
    } else if (snap.zone === 'D') {
      freq = 700;
      q = 1.0;
      dur = 0.08;
      vol = 0.08;
    } else if (snap.zone === 'F' || snap.zone === 'E') {
      freq = 460;
      q = 0.6;
      dur = 0.11;
      vol = 0.12;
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
    thump.frequency.setValueAtTime(snap.onBelt ? 70 : 95, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.08);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.0001, t);
    tg.gain.exponentialRampToValueAtTime(snap.onBelt ? 0.02 : 0.075, t + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    thump.connect(tg).connect(this.sfxBus);
    thump.start(t);
    thump.stop(t + 0.12);
  }

  /** オリジナルのチャイム＋Web Speech API のアナウンス風音声（フォールバックはテロップ） */
  announce(text: string, withChime = true): void {
    this.setCaption(text);
    if (this.ctx && this.active && !this.muted && !this.paused) {
      const ctx = this.ctx;
      const t = ctx.currentTime;
      if (withChime) {
        [784, 1046.5].forEach((freq, i) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = freq;
          const g = ctx.createGain();
          const st = t + i * 0.16;
          g.gain.setValueAtTime(0.0001, st);
          g.gain.exponentialRampToValueAtTime(0.075, st + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.55);
          o.connect(g).connect(this.voiceBus);
          o.start(st);
          o.stop(st + 0.6);
        });
      }
    }
    // SpeechSynthesis（利用不可・失敗時はテロップのみ）
    try {
      const synth = window.speechSynthesis;
      if (synth && typeof SpeechSynthesisUtterance !== 'undefined' && this.active && !this.muted && !this.paused) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'ja-JP';
        u.rate = 0.98;
        u.pitch = 1.02;
        u.volume = Math.max(0, Math.min(1, this.settings.voice * this.settings.master * 1.1));
        const voices = synth.getVoices();
        const ja = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ja'));
        if (ja) u.voice = ja;
        synth.cancel();
        synth.speak(u);
      }
    } catch {
      /* SpeechSynthesis 非対応はテロップにフォールバック */
    }
  }

  private setCaption(text: string | null): void {
    this.caption = text;
    this.onCaption?.(text);
    if (this.captionHideTimer !== null) {
      window.clearTimeout(this.captionHideTimer);
      this.captionHideTimer = null;
    }
    if (text) {
      this.captionHideTimer = window.setTimeout(() => {
        this.caption = null;
        this.onCaption?.(null);
        this.captionHideTimer = null;
      }, 5200);
    }
  }

  /** 時計塔の鐘（オリジナルの合成ベル） */
  private playBell(): void {
    if (!this.ctx || !this.active || this.muted || this.paused) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const partials = [
      [523.25, 0.16],
      [1046.5, 0.08],
      [1568.0, 0.045],
      [2093.0, 0.025],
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

  /** BGM: 穏やかなピアノ/弦風のオリジナル・アンビエント */
  private scheduleBgm(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const beat = 60 / this.tempo;
    const eighth = beat / 2;
    type Chord = { root: number; notes: number[]; pad: number[] };
    const chords: Chord[] = [
      { root: 146.83, notes: [293.66, 369.99, 440.0, 554.37], pad: [146.83, 220.0] }, // Dmaj7
      { root: 123.47, notes: [246.94, 293.66, 369.99, 440.0], pad: [123.47, 185.0] }, // Bm7
      { root: 98.0, notes: [196.0, 246.94, 293.66, 369.99], pad: [98.0, 146.83] }, // Gmaj7
      { root: 110.0, notes: [220.0, 277.18, 329.63, 392.0], pad: [110.0, 164.81] }, // A6
    ];
    const arpPattern = [0, 1, 2, 1, 3, 2, 1, 2];
    while (this.nextNoteTime < ctx.currentTime + 0.3) {
      const chordIdx = Math.floor(this.noteIndex / 16) % chords.length;
      const inChord = this.noteIndex % 16;
      const chord = chords[chordIdx];
      const t = this.nextNoteTime;
      if (inChord === 0) {
        // パッド（2 オシレーターをゆっくり重ねる）
        for (const f of chord.pad) {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.05, t + 0.9);
          g.gain.setValueAtTime(0.05, t + beat * 8 * 0.8);
          g.gain.linearRampToValueAtTime(0.0001, t + beat * 8 + 1.5);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 420;
          o.connect(lp).connect(g).connect(this.bgmBus);
          o.start(t);
          o.stop(t + beat * 8 + 1.8);
        }
      }
      if (inChord % 2 === 0) {
        const note = chord.notes[arpPattern[(inChord / 2) % arpPattern.length]];
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = note;
        const o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.value = note * 2.001;
        const g = ctx.createGain();
        const peak = 0.075;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
        const g2 = ctx.createGain();
        g2.gain.value = 0.22;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1600;
        o.connect(lp);
        o2.connect(g2).connect(lp);
        lp.connect(g).connect(this.bgmBus);
        o.start(t);
        o2.start(t);
        o.stop(t + 2.2);
        o2.stop(t + 2.2);
      }
      this.noteIndex++;
      this.nextNoteTime += eighth;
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
      const k = Math.min(1, dt * 2.2);
      layer.value += (target - layer.value) * k;
      if (layer.value < 0.001) layer.value = 0;
      layer.gain.gain.setTargetAtTime(layer.value, this.ctx.currentTime, 0.15);
    }
    // BGM スケジューラ
    this.scheduleBgm();
    // 動く歩道のベルト継ぎ目（乗車中だけ）
    if (this.zone === 'D' && this.onBelt) {
      this.beltTickTimer -= dt;
      if (this.beltTickTimer <= 0) {
        this.beltTickTimer = 0.42;
        this.playBeltTick();
      }
    } else {
      this.beltTickTimer = 0;
    }
    // 時計塔の鐘（ガーデンプレイスにいるとき）
    if (this.zone === 'F' || this.zone === 'G') {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        this.bellTimer = 24;
        this.playBell();
      }
    } else {
      this.bellTimer = 8;
    }
  }

  private playBeltTick(): void {
    if (!this.ctx || this.muted || this.paused) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 2.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 1.5, 0.08);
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
      onBelt: this.onBelt,
      masterRms: this.muted || this.paused || !this.active ? 0 : this.rms(this.masterAnalyser),
      bgmRms: this.rms(this.bgmAnalyser),
      ambientRms: this.rms(this.ambientAnalyser),
      sfxRms: this.rms(this.sfxAnalyser),
      voiceRms: this.rms(this.voiceAnalyser),
      layerGains: Object.fromEntries(Object.entries(this.layers).map(([k, v]) => [k, Number(v.value.toFixed(3))])),
      caption: this.caption,
    };
  }
}
