import * as THREE from 'three';
import { createRng, hashString } from './rng';

export type Ctx2D = CanvasRenderingContext2D;

export interface CanvasTexOptions {
  repeatX?: number;
  repeatY?: number;
  wrap?: boolean;
  anisotropy?: number;
}

const created: THREE.CanvasTexture[] = [];

export function trackTexture(tex: THREE.CanvasTexture): THREE.CanvasTexture {
  created.push(tex);
  return tex;
}

export function disposeTrackedTextures(): void {
  for (const t of created) t.dispose();
  created.length = 0;
}

/** 生成したテクスチャの概算 VRAM（MB）。ミップマップ込みの近似値 */
export function estimateTextureMemoryMB(): number {
  let bytes = 0;
  for (const t of created) {
    const img = t.image as { width?: number; height?: number } | undefined;
    const w = img?.width ?? 0;
    const h = img?.height ?? 0;
    if (w > 0 && h > 0) bytes += w * h * 4 * 1.333;
  }
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

export function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: Ctx2D, w: number, h: number) => void,
  opts: CanvasTexOptions = {},
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.wrap !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return trackTexture(tex);
}

/** 柔らかい光の粒（Points のスプライト用） */
export function makeGlowTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    128,
    (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.16, 'rgba(255,246,220,0.95)');
      g.addColorStop(0.4, 'rgba(255,214,140,0.42)');
      g.addColorStop(0.72, 'rgba(255,190,100,0.1)');
      g.addColorStop(1, 'rgba(255,170,70,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    },
    { wrap: false },
  );
}

/** 看板・サイン（創作の文字のみ。実在ロゴ・店舗名は使わない） */
export function makeSignTexture(
  text: string,
  opts: {
    sub?: string;
    width?: number;
    height?: number;
    bg?: string;
    fg?: string;
    accent?: string;
    font?: string;
    weight?: number;
    letterSpacing?: number;
    border?: boolean;
  } = {},
): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 128;
  const font = opts.font ?? "600 52px 'Hiragino Kaku Gothic ProN','Yu Gothic',system-ui,sans-serif";
  const letterSpacing = opts.letterSpacing ?? 2;
  return makeCanvasTexture(
    w,
    h,
    (ctx) => {
      ctx.fillStyle = opts.bg ?? '#161a22';
      ctx.fillRect(0, 0, w, h);
      // かすかなグラデーション
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(255,255,255,0.06)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      if (opts.border !== false) {
        ctx.strokeStyle = opts.accent ?? 'rgba(232,196,130,0.7)';
        ctx.lineWidth = 3;
        ctx.strokeRect(6, 6, w - 12, h - 12);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = opts.fg ?? '#fff1d2';
      ctx.font = font;
      if (letterSpacing === 0 && 'letterSpacing' in ctx) {
        (ctx as unknown as { letterSpacing: string }).letterSpacing = '0px';
      }
      const textY = opts.sub ? h * 0.43 : h * 0.52;
      fitText(ctx, text, w / 2, textY, w * 0.88, 52);
      if (opts.sub) {
        ctx.fillStyle = opts.accent ?? '#e8c482';
        ctx.font = "500 24px 'Hiragino Kaku Gothic ProN','Yu Gothic',system-ui,sans-serif";
        ctx.fillText(opts.sub, w / 2, h * 0.76);
      }
      // R8.20: 看板の天端に薄く積もる雪（創作の演出）
      {
        const srng = createRng(hashString(text) ^ 0x5a0);
        const snowGrad = ctx.createLinearGradient(0, 0, 0, Math.max(10, h * 0.12));
        snowGrad.addColorStop(0, 'rgba(247,251,255,0.94)');
        snowGrad.addColorStop(0.62, 'rgba(232,240,250,0.78)');
        snowGrad.addColorStop(1, 'rgba(220,232,246,0)');
        ctx.fillStyle = snowGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, h * 0.05);
        for (let x = w; x >= 0; x -= 16) ctx.lineTo(x, h * 0.05 + srng.range(0, h * 0.045));
        ctx.closePath();
        ctx.fill();
      }
    },
    { wrap: false },
  );
}

export function fitText(ctx: Ctx2D, text: string, x: number, y: number, maxWidth: number, baseSize: number): void {
  const originalFont = ctx.font;
  const m = /(\d+)px/.exec(originalFont);
  let size = m ? Number(m[1]) : baseSize;
  const setSize = (s: number): void => {
    ctx.font = originalFont.replace(/\d+px/, `${s}px`);
  };
  setSize(size);
  while (ctx.measureText(text).width > maxWidth && size > 8) {
    size -= 1;
    setSize(size);
  }
  ctx.fillText(text, x, y);
}

/** レンガ舗装（赤レンガ系・タイル可能） */
export function makeBrickTexture(
  colors: string[] = ['#8a4b37', '#7a4030', '#965640', '#6f3a2c'],
  mortar = '#463e38',
  seed = 7,
  style: 'paving' | 'wall' = 'paving',
): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(seed);
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, w, h);
    const rows = style === 'paving' ? 8 : 8;
    const cols = 4;
    const bh = h / rows;
    const bw = w / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw / 2);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + offset + 2;
        const y = r * bh + 2;
        const ww = bw - 4;
        const hh = bh - 4;
        ctx.fillStyle = rng.pick(colors);
        ctx.fillRect(x, y, ww, hh);
        // かすかな陰影
        ctx.fillStyle = 'rgba(255,225,195,0.06)';
        ctx.fillRect(x, y, ww, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y + hh - 4, ww, 4);
        // 粒状の汚れ
        for (let k = 0; k < 8; k++) {
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.08)' : 'rgba(255,220,190,0.05)';
          ctx.fillRect(x + rng.range(0, ww), y + rng.range(0, hh), 2, 2);
        }
      }
    }
  });
}

/** 建物ファサードの窓（夜の窓明かり） */
export function makeFacadeTexture(opts: {
  cols: number;
  rows: number;
  base: string;
  mortar?: string;
  litRatio: number;
  seed: number;
  warm?: boolean;
  width?: number;
  height?: number;
  band?: boolean;
  /** R8.20: 住宅棟向けのバルコニー手すり・床スラブの帯を描く */
  balcony?: boolean;
  litPalette?: string[];
}): THREE.CanvasTexture {
  const w = opts.width ?? 256;
  const h = opts.height ?? 512;
  const cols = opts.cols;
  const rows = opts.rows;
  return makeCanvasTexture(w, h, (ctx) => {
    const rng = createRng(opts.seed);
    ctx.fillStyle = opts.base;
    ctx.fillRect(0, 0, w, h);
    // かすかな縦横の陰影
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const litPalette = opts.litPalette ?? (opts.warm === false ? ['#ffe7b8', '#f6d79a', '#d8e4f2', '#fff3d6'] : ['#ffd99c', '#ffe8bd', '#f6c57f', '#ffe3ad']);
    const cw = w / cols;
    const rh = h / rows;
    const mx = cw * 0.18;
    const my = rh * 0.24;
    for (let r = 0; r < rows; r++) {
      // 階の帯
      if (opts.band !== false) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, r * rh, w, rh * 0.1);
        ctx.fillStyle = 'rgba(255,255,255,0.028)';
        ctx.fillRect(0, r * rh + rh * 0.1, w, 2);
      }
      for (let c = 0; c < cols; c++) {
        const x = c * cw + mx;
        const y = r * rh + my;
        const ww = cw - mx * 2;
        const hh = rh - my * 1.6;
        const lit = rng.chance(opts.litRatio * (opts.warm === false ? 0.85 : 1));
        if (lit) {
          const col = rng.pick(litPalette);
          ctx.fillStyle = col;
          ctx.fillRect(x, y, ww, hh);
          const grad = ctx.createLinearGradient(x, y, x, y + hh);
          grad.addColorStop(0, 'rgba(255,255,255,0.2)');
          grad.addColorStop(1, 'rgba(0,0,0,0.12)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, ww, hh);
          // 室内の影（カーテン・人影風の抽象）
          if (rng.chance(0.35)) {
            ctx.fillStyle = 'rgba(60,35,20,0.22)';
            ctx.fillRect(x, y, ww * rng.range(0.25, 0.6), hh);
          }
        } else {
          ctx.fillStyle = rng.chance(0.3) ? '#1b222e' : '#141a24';
          ctx.fillRect(x, y, ww, hh);
          ctx.fillStyle = 'rgba(120,150,190,0.08)';
          ctx.fillRect(x, y, ww, hh * 0.35);
        }
        // 窓枠と桟（縦 1 本・横 1 本の十字桟でファサードにリズムを出す）
        ctx.strokeStyle = opts.mortar ?? 'rgba(15,18,24,0.7)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, ww, hh);
        ctx.strokeStyle = lit ? 'rgba(70,48,28,0.5)' : 'rgba(105,118,138,0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + ww * 0.5, y);
        ctx.lineTo(x + ww * 0.5, y + hh);
        ctx.moveTo(x, y + hh * 0.42);
        ctx.lineTo(x + ww, y + hh * 0.42);
        ctx.stroke();
        // 窓台の影と上のハイライト
        ctx.fillStyle = 'rgba(0,0,0,0.26)';
        ctx.fillRect(x - 1, y + hh + 1, ww + 2, 1.8);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(x, y, ww, 1.4);
        if (!lit && rng.chance(0.3)) {
          // 暗い窓に映り込む夜景の淡い斜光
          ctx.fillStyle = 'rgba(130,165,215,0.10)';
          ctx.beginPath();
          ctx.moveTo(x + ww * 0.12, y + hh);
          ctx.lineTo(x + ww * 0.55, y);
          ctx.lineTo(x + ww * 0.72, y);
          ctx.lineTo(x + ww * 0.3, y + hh);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (opts.balcony) {
        const by = r * rh;
        ctx.fillStyle = 'rgba(232,224,208,0.17)';
        ctx.fillRect(0, by + rh * 0.80, w, Math.max(1, rh * 0.035));
        ctx.fillStyle = 'rgba(22,20,18,0.32)';
        ctx.fillRect(0, by + rh * 0.835, w, Math.max(1.2, rh * 0.05));
        ctx.fillStyle = 'rgba(218,226,234,0.18)';
        ctx.fillRect(0, by + rh * 0.70, w, Math.max(1, rh * 0.018));
        ctx.fillStyle = 'rgba(212,222,232,0.11)';
        for (let x = 0; x < w; x += 8) ctx.fillRect(x, by + rh * 0.70, 1, rh * 0.094);
      }
    }
  });
}

/** 店先の窓（創作の店名・暖色の室内）。R8.8: 2倍解像度（1024×512）にして室内の棚・商品・ガラス表現を追加 */
export function makeShopFrontTexture(opts: {
  name: string;
  palette?: 'warm' | 'cool' | 'green' | 'wine';
  sub?: string;
  width?: number;
  height?: number;
  resolutionScale?: number;
}): THREE.CanvasTexture {
  const scale = opts.resolutionScale ?? 2;
  const lw = opts.width ?? 512;
  const lh = opts.height ?? 256;
  const palettes = {
    warm: { wall: '#2a1e16', glow: '#ffca86', glow2: '#ffe3b3', wood: '#5a3b25', accent: '#e8b56d' },
    cool: { wall: '#191f29', glow: '#f4e6c8', glow2: '#dbe8f5', wood: '#2b3440', accent: '#a8c8e8' },
    green: { wall: '#1d241c', glow: '#f4d89b', glow2: '#ffeac4', wood: '#3a3024', accent: '#9fc08b' },
    wine: { wall: '#2a181c', glow: '#ffc27d', glow2: '#ffdbb0', wood: '#4a2a2a', accent: '#e2a373' },
  } as const;
  const pal = palettes[opts.palette ?? 'warm'];
  return makeCanvasTexture(
    lw * scale,
    lh * scale,
    (ctx) => {
      const w = lw;
      const h = lh;
      ctx.scale(scale, scale);
      const rng = createRng(hashString(opts.name) ^ 0x5eed);
      // 外壁・枠
      ctx.fillStyle = pal.wall;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = pal.wood;
      ctx.fillRect(0, 0, w, 42);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 40, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.055)';
      ctx.fillRect(0, 0, w, 2);
      // 店名サイン
      ctx.fillStyle = '#fff3dc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = "600 26px 'Hiragino Kaku Gothic ProN','Yu Gothic',system-ui,sans-serif";
      fitText(ctx, opts.name, w / 2, 22, w * 0.86, 26);
      // ショーウィンドウ
      const wx = 16;
      const wy = 58;
      const ww = w - 32;
      const wh = h - 78;
      const grad = ctx.createLinearGradient(0, wy, 0, wy + wh);
      grad.addColorStop(0, pal.glow2);
      grad.addColorStop(0.55, pal.glow);
      grad.addColorStop(1, pal.wood);
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      // 天井の照明と奥の壁の陰影（室内の奥行き）
      const ceil = ctx.createLinearGradient(0, wy, 0, wy + wh * 0.35);
      ceil.addColorStop(0, 'rgba(255,250,230,0.45)');
      ceil.addColorStop(1, 'rgba(255,250,230,0)');
      ctx.fillStyle = ceil;
      ctx.fillRect(wx, wy, ww, wh * 0.35);
      ctx.fillStyle = 'rgba(35,22,12,0.16)';
      ctx.fillRect(wx, wy + wh * 0.78, ww, wh * 0.22);
      // カーテン風の縦の陰影（左右）
      for (const side of [0.04, 0.92]) {
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = k % 2 === 0 ? 'rgba(70,42,24,0.12)' : 'rgba(255,240,210,0.08)';
          ctx.fillRect(wx + ww * (side + k * 0.018), wy + 6, ww * 0.016, wh - 12);
        }
      }
      // 棚・商品・灯り（抽象）
      ctx.fillStyle = 'rgba(40,24,12,0.34)';
      for (let i = 0; i < 4; i++) {
        const sy = wy + wh * (0.28 + i * 0.16);
        ctx.fillRect(wx + 10, sy, ww - 20, 4.5);
        ctx.fillStyle = 'rgba(255,238,205,0.16)';
        ctx.fillRect(wx + 10, sy, ww - 20, 1);
        ctx.fillStyle = 'rgba(40,24,12,0.34)';
      }
      // 棚の商品（瓶・箱・本・布）
      const goodsPalette = ['rgba(70,36,18,0.6)', 'rgba(20,30,40,0.5)', 'rgba(120,60,30,0.5)', 'rgba(250,240,220,0.58)', 'rgba(90,120,85,0.45)', 'rgba(150,42,38,0.5)'];
      for (let i = 0; i < 42; i++) {
        const shelf = i % 4;
        const x = wx + 18 + rng.range(0, ww - 42);
        const y = wy + wh * (0.28 + shelf * 0.16) - rng.range(10, 19);
        const cw = rng.range(5, 15);
        const ch = rng.range(8, 22);
        ctx.fillStyle = rng.pick(goodsPalette);
        if (rng.chance(0.28)) {
          // 瓶・ランプ風（角丸のシルエット）
          ctx.beginPath();
          ctx.roundRect(x, y, cw * 0.62, ch, [2]);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, cw, ch);
        }
        if (rng.chance(0.3)) {
          ctx.fillStyle = 'rgba(255,244,220,0.22)';
          ctx.fillRect(x + 1, y + 1, Math.max(1, cw * 0.25), Math.max(1, ch * 0.35));
        }
      }
      // 吊り下げランプ（暖色の光と小さなハロー）
      for (let i = 0; i < 5; i++) {
        const lx = wx + ww * (0.12 + i * 0.19);
        const ly = wy + 20 + (i % 2) * 4;
        const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, 26);
        halo.addColorStop(0, 'rgba(255,244,214,0.55)');
        halo.addColorStop(0.35, 'rgba(255,220,160,0.18)');
        halo.addColorStop(1, 'rgba(255,220,160,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(lx - 26, ly - 26, 52, 52);
        ctx.strokeStyle = 'rgba(40,28,18,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lx, wy);
        ctx.lineTo(lx, ly - 5);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,248,226,0.98)';
        ctx.beginPath();
        ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // 窓枠（太い外枠・縦桟・欄間）
      ctx.strokeStyle = 'rgba(18,14,10,0.92)';
      ctx.lineWidth = 8;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.lineWidth = 4.5;
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(wx + (ww * k) / 4, wy);
        ctx.lineTo(wx + (ww * k) / 4, wy + wh);
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh * 0.24);
      ctx.lineTo(wx + ww, wy + wh * 0.24);
      ctx.stroke();
      // 窓枠の縁の明るい反射（面取り風）
      ctx.strokeStyle = 'rgba(255,240,205,0.24)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(wx + 4, wy + 4, ww - 8, wh - 8);
      // ガラスの映り込み（斜めの帯を2本）
      for (const [x0, x1, alpha] of [[0.58, 0.74, 0.16], [0.30, 0.38, 0.08]] as [number, number, number][]) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(wx + ww * x0, wy);
        ctx.lineTo(wx + ww * (x0 + 0.14), wy);
        ctx.lineTo(wx + ww * (x1), wy + wh);
        ctx.lineTo(wx + ww * (x1 - 0.16), wy + wh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    { wrap: false, anisotropy: 8 },
  );
}

/** 時計の文字盤 */
export function makeClockFaceTexture(): THREE.CanvasTexture {
  // R8.12: 時計塔の石枠に収まる、明るい石色の四角いプレート＋円形文字盤。
  // 夜でも時刻が読み取れるよう、文字盤は淡いクリーム、目盛りとローマ数字は焦げ茶で描く。
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const rng = createRng(5120);
      // 石のプレート（四隅に淡い陰影と目地）
      ctx.fillStyle = '#d9c8a5';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 120; i++) {
        ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,246,224,0.05)' : 'rgba(76,56,32,0.05)';
        ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(6, 24), rng.range(4, 16));
      }
      ctx.strokeStyle = 'rgba(92,68,38,0.55)';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = '#f4e8cf';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, w - 40, h - 40);
      // 石枠の四隅に小さな花飾り（控えめな点）
      for (const [sx, sy] of [[58, 58], [w - 58, 58], [58, h - 58], [w - 58, h - 58]] as [number, number][]) {
        ctx.fillStyle = '#b89355';
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6ecd5';
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // 外側の濃い真鍮リング
      ctx.beginPath();
      ctx.arc(cx, cy, 224, 0, Math.PI * 2);
      ctx.fillStyle = '#6f5732';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 214, 0, Math.PI * 2);
      ctx.fillStyle = '#b8944e';
      ctx.fill();
      // 文字盤
      ctx.beginPath();
      ctx.arc(cx, cy, 202, 0, Math.PI * 2);
      const dial = ctx.createRadialGradient(cx - 48, cy - 66, 10, cx, cy, 208);
      dial.addColorStop(0, '#fffaf0');
      dial.addColorStop(0.62, '#f4ead2');
      dial.addColorStop(1, '#d9c7a0');
      ctx.fillStyle = dial;
      ctx.fill();
      ctx.strokeStyle = '#5a4526';
      ctx.lineWidth = 5;
      ctx.stroke();
      // インナーリング
      ctx.strokeStyle = 'rgba(138,106,53,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 176, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.stroke();
      // 分目盛り（60目）と時目盛り（太い12本）
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2;
        const isHour = i % 5 === 0;
        const r1 = isHour ? 178 : 188;
        const r2 = 198;
        ctx.strokeStyle = isHour ? '#3a2c18' : 'rgba(58,44,24,0.62)';
        ctx.lineWidth = isHour ? 7 : 2.6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
        ctx.lineTo(cx + Math.sin(a) * r2, cy - Math.cos(a) * r2);
        ctx.stroke();
      }
      // ローマ数字
      ctx.fillStyle = '#3a2c18';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 144;
        ctx.save();
        ctx.translate(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
        ctx.font = `${i === 0 ? 700 : 600} ${i === 0 ? 42 : 36}px Georgia, 'Times New Roman', serif`;
        ctx.fillText(nums[i], 0, 0);
        ctx.restore();
      }
      // 中心の星と真鍮のボス
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(138,106,53,0.55)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(88, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#b08a46';
      ctx.fill();
      ctx.strokeStyle = '#4c381e';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#fff2d0';
      ctx.fill();
    },
    { wrap: false },
  );
}

/** 室内の奥行きを描いた窓テクスチャ（カーテン・ブラインド・棚・ランプ・窓枠の影） */
export function makeInteriorWindowTexture(variant: 'warm' | 'warm2' | 'cool' | 'dim'): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(variant === 'warm' ? 6101 : variant === 'warm2' ? 6102 : variant === 'cool' ? 6103 : 6104);
      // 外枠（暗い木・金属）
      ctx.fillStyle = '#13151a';
      ctx.fillRect(0, 0, w, h);
      const frame = 14;
      const gx = frame;
      const gy = frame;
      const gw = w - frame * 2;
      const gh = h - frame * 2;
      // ガラスの奥の明かり（グラデーション）
      const g = ctx.createLinearGradient(0, gy, 0, gy + gh);
      if (variant === 'cool') {
        g.addColorStop(0, '#dfeaf4');
        g.addColorStop(0.55, '#b9ccdf');
        g.addColorStop(1, '#6f8298');
      } else if (variant === 'dim') {
        g.addColorStop(0, '#4a4030');
        g.addColorStop(0.6, '#2c251b');
        g.addColorStop(1, '#17130f');
      } else {
        g.addColorStop(0, '#ffe4b5');
        g.addColorStop(0.5, '#f0bf7e');
        g.addColorStop(1, '#9a6740');
      }
      ctx.fillStyle = g;
      ctx.fillRect(gx, gy, gw, gh);

      // カーテン（左右に寄せた布。透過の重なりでひだを描く）
      const curtainSide = variant === 'cool' ? 'both' : variant === 'dim' ? 'left' : 'right';
      const drawCurtain = (x0: number, cw: number) => {
        const cg = ctx.createLinearGradient(x0, 0, x0 + cw, 0);
        const base = variant === 'cool' ? 'rgba(70,95,120,' : variant === 'dim' ? 'rgba(40,32,22,' : 'rgba(120,80,45,';
        cg.addColorStop(0, base + '0.72)');
        cg.addColorStop(0.5, base + '0.45)');
        cg.addColorStop(1, base + '0.12)');
        ctx.fillStyle = cg;
        ctx.fillRect(x0, gy, cw, gh);
        for (let k = 0; k < 6; k++) {
          const fx = x0 + (cw * (k + 0.5)) / 6;
          ctx.strokeStyle = 'rgba(0,0,0,0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(fx, gy);
          ctx.lineTo(fx + rng.range(-4, 4), gy + gh);
          ctx.stroke();
        }
      };
      if (curtainSide === 'both') {
        drawCurtain(gx, gw * 0.3);
        drawCurtain(gx + gw * 0.7, gw * 0.3);
      } else if (curtainSide === 'left') {
        drawCurtain(gx, gw * 0.24);
      } else {
        drawCurtain(gx + gw * 0.74, gw * 0.26);
      }

      if (variant === 'cool') {
        // ブラインドの横筋
        for (let yy = gy + 10; yy < gy + gh * 0.62; yy += 11) {
          ctx.fillStyle = 'rgba(40,55,75,0.22)';
          ctx.fillRect(gx, yy, gw, 2.5);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(gx, yy + 3, gw, 1.2);
        }
      }

      // 室内の気配（吊りランプ・棚・本・鉢植えのシルエット。人型は置かない）
      if (variant === 'warm' || variant === 'warm2') {
        // 吊りランプの丸い明かり
        const lx = variant === 'warm' ? gx + gw * 0.38 : gx + gw * 0.64;
        const ly = gy + gh * 0.28;
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, gw * 0.3);
        lg.addColorStop(0, 'rgba(255,247,215,0.95)');
        lg.addColorStop(0.22, 'rgba(255,220,150,0.55)');
        lg.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeStyle = 'rgba(35,25,18,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx, gy);
        ctx.lineTo(lx, ly - gw * 0.12);
        ctx.stroke();
        ctx.fillStyle = '#3a2a1c';
        ctx.beginPath();
        ctx.ellipse(lx, ly - gw * 0.11, gw * 0.1, gw * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
        // 棚と並ぶ小物のシルエット
        const shelfY = gy + gh * (variant === 'warm' ? 0.66 : 0.58);
        ctx.fillStyle = 'rgba(60,40,24,0.78)';
        ctx.fillRect(gx + gw * 0.12, shelfY, gw * 0.76, 3.5);
        for (let k = 0; k < 5; k++) {
          const bx = gx + gw * (0.2 + k * 0.13);
          if (rng.chance(0.6)) {
            ctx.fillStyle = rng.pick(['#6b2f20', '#7d532a', '#3f4d3a', '#8b6a3c']);
            ctx.fillRect(bx, shelfY - rng.range(10, 19), rng.range(5, 8), 18);
          }
        }
        // 鉢植えの葉のシルエット
        ctx.fillStyle = 'rgba(30,48,32,0.75)';
        const px = variant === 'warm' ? gx + gw * 0.7 : gx + gw * 0.25;
        const py = gy + gh * 0.86;
        ctx.fillRect(px - 5, py - 8, 10, 12);
        for (let k = 0; k < 6; k++) {
          ctx.beginPath();
          ctx.ellipse(px + rng.range(-10, 10), py - 14 - rng.range(0, 14), 4, 9, rng.range(-0.6, 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
        // 窓辺の影
        ctx.fillStyle = 'rgba(30,18,10,0.25)';
        ctx.fillRect(gx, gy + gh * 0.88, gw, gh * 0.12);
      } else if (variant === 'dim') {
        // 暗い窓にぼんやり灯る小さな明かり
        const lg = ctx.createRadialGradient(gx + gw * 0.6, gy + gh * 0.55, 2, gx + gw * 0.6, gy + gh * 0.55, gw * 0.28);
        lg.addColorStop(0, 'rgba(255,205,135,0.5)');
        lg.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(gx, gy, gw, gh);
      }

      // ガラスの映り込み（斜めの淡い光）
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, gw, gh);
      ctx.clip();
      const rg = ctx.createLinearGradient(gx, gy + gh, gx + gw, gy);
      rg.addColorStop(0.38, 'rgba(255,255,255,0)');
      rg.addColorStop(0.47, 'rgba(210,230,255,0.14)');
      rg.addColorStop(0.53, 'rgba(210,230,255,0.05)');
      rg.addColorStop(0.6, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.restore();

      // 窓枠（外枠・中桟・窓台）
      ctx.strokeStyle = '#0f1013';
      ctx.lineWidth = frame;
      ctx.strokeRect(frame / 2, frame / 2, w - frame, h - frame);
      ctx.strokeStyle = 'rgba(160,140,105,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(frame, frame, gw, gh);
      // 中桟（縦 1 本・横 1 本）と上枠の細い帯
      const mx = w * 0.5;
      const my = gy + gh * 0.42;
      ctx.fillStyle = '#17181b';
      ctx.fillRect(mx - 4, gy, 8, gh);
      ctx.fillRect(gx, my - 3.5, gw, 7);
      ctx.fillStyle = 'rgba(190,170,130,0.28)';
      ctx.fillRect(mx - 4, gy, 1.5, gh);
      ctx.fillRect(gx, my - 3.5, gw, 1.4);
      // 窓台の影とガラス上部のハイライト
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(gx, gy + gh - 3, gw, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(gx, gy, gw, 2);
    },
    { wrap: false },
  );
}

/** もみの木の枝葉カード（針葉の枝先を描いた透過テクスチャ。背景は透明）
 *  R8.7 試作B: 1024×1024 に高解像度化し、枝を増やして針葉の密度・色の陰影・若枝を細かく描く。
 *  描画は 512×512 の論理座標で行い、ctx.scale(2,2) で 2 倍の解像度に描く。 */
export function makeFirCardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const rng = createRng(8101);
      ctx.clearRect(0, 0, w, h);
      ctx.scale(2, 2);
      const S = 512; // 論理サイズ
      const cx = S / 2;
      const grassDark = ['#0f2717', '#14301c', '#193820', '#0d2314', '#1c3d24'];
      const grassMid = ['#264c2c', '#2c5832', '#336137', '#214529', '#3a693b'];
      const grassLight = ['#4a7840', '#578648', '#659350', '#3d6a37', '#76a05c'];
      ctx.lineCap = 'round';
      const drawNeedle = (x: number, y: number, angle: number, len: number, color: string, lw: number, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      const pickNeedleColor = (): string => {
        const r = rng.next();
        if (r < 0.42) return rng.pick(grassDark);
        if (r < 0.82) return rng.pick(grassMid);
        return rng.pick(grassLight);
      };
      // 背後の暗い針葉の影（カードの隙間を埋めて奥行きを出す）
      for (let i = 0; i < 90; i++) {
        const bx = cx + rng.range(-180, 180);
        const by = rng.range(70, 490);
        const a = -Math.PI / 2 + rng.range(-1.35, 1.35);
        drawNeedle(bx, by, a, rng.range(45, 120), rng.pick(grassDark), rng.range(5, 11), rng.range(0.35, 0.55));
      }
      // 中央の枝（下から上へ。少し節のある曲線）
      const stemTop = { x: cx + 6, y: 38 };
      const stemBottom = { x: cx - 4, y: S - 14 };
      ctx.strokeStyle = '#3a2b1b';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(stemBottom.x, stemBottom.y);
      ctx.quadraticCurveTo(cx + 2, S * 0.5, stemTop.x, stemTop.y);
      ctx.stroke();
      // 中央の枝に沿う針葉（下から上へ、暗→中間→明の順で重ねる）
      for (let i = 0; i < 130; i++) {
        const t = i / 129;
        const y = stemBottom.y + (stemTop.y - stemBottom.y) * t;
        const x = cx + Math.sin(t * 2.2) * 4;
        const spread = 84 * (1 - t * 0.72) + 10;
        for (const side of [-1, 1]) {
          const ang = -Math.PI / 2 + side * rng.range(0.52, 1.18);
          const len = rng.range(14, 34) * (1 - t * 0.25) + 5;
          const col = pickNeedleColor();
          const sx = x + side * rng.range(1.5, spread * 0.24);
          drawNeedle(sx, y + rng.range(-4, 4), ang, len, col, rng.range(1.2, 2.5), 0.95);
          if (rng.chance(0.55)) drawNeedle(sx, y, ang + side * 0.45, len * 0.68, rng.pick(grassMid), 1.4, 0.9);
        }
      }
      // 左右に伸びる小枝と針葉のスプレー
      const nBranch = 12;
      for (let b = 0; b < nBranch; b++) {
        const t = (b + 0.55) / (nBranch + 0.35);
        const y = stemBottom.y - 8 + (stemTop.y - stemBottom.y + 8) * t;
        const bx = cx + Math.sin(t * 2.2) * 4;
        for (const side of [-1, 1]) {
          const len = (1 - t * 0.68) * 176 + 26;
          const ang = -Math.PI / 2 + side * rng.range(0.90, 1.26);
          const ex = bx + Math.cos(ang) * len;
          const ey = y + Math.sin(ang) * len + rng.range(-7, 7);
          const mx = (bx + ex) / 2 + side * rng.range(-7, 7);
          const my = (y + ey) / 2 + rng.range(-11, 11);
          // 小枝の軸
          ctx.strokeStyle = '#3f2f1e';
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 3.4 * (1 - t * 0.45);
          ctx.beginPath();
          ctx.moveTo(bx, y);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
          ctx.globalAlpha = 1;
          // 小枝に沿って針葉のクラスタを密に描く
          const clusters = Math.round(34 * (1 - t * 0.35)) + 16;
          for (let k = 0; k < clusters; k++) {
            const u = (k + rng.range(0, 0.85)) / clusters;
            const px = bx + (ex - bx) * u + Math.sin(u * Math.PI) * (mx - (bx + ex) / 2) * 0.5;
            const py = y + (ey - y) * u + Math.sin(u * Math.PI) * (my - (y + ey) / 2) * 0.5;
            const r = (1 - u * 0.32) * (0.95 - t * 0.28);
            const baseAng = Math.atan2(ey - y, ex - bx);
            const tuftColor = pickNeedleColor();
            for (let q = 0; q < 6; q++) {
              const na = baseAng + rng.range(-1.18, 1.18);
              const nl = rng.range(6, 14) * r;
              drawNeedle(px, py, na, nl, tuftColor, rng.range(0.9, 1.8), 0.95);
            }
            // 明るい先端の芽・若枝
            if (rng.chance(0.16)) {
              ctx.fillStyle = rng.chance(0.5) ? '#8eae62' : '#a7bd72';
              ctx.beginPath();
              ctx.ellipse(px + Math.cos(baseAng) * 3.5, py + Math.sin(baseAng) * 3.5, 3.6, 1.9, baseAng, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      // 先端の芽（頂部）
      ctx.fillStyle = '#678f4d';
      ctx.beginPath();
      ctx.ellipse(cx + 6, 36, 8, 19, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a4bf7a';
      ctx.beginPath();
      ctx.ellipse(cx + 8, 30, 3.6, 11, 0.1, 0, Math.PI * 2);
      ctx.fill();
      // 霜・雪のきらめき（ごく控えめ）
      for (let i = 0; i < 55; i++) {
        ctx.fillStyle = `rgba(225,238,250,${rng.range(0.25, 0.55)})`;
        ctx.beginPath();
        ctx.arc(cx + rng.range(-190, 190), rng.range(45, 480), rng.range(0.6, 1.5), 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { wrap: false, anisotropy: 8 },
  );
}

/** プラタナスの葉クラスタカード（金色〜琥珀の掌状葉を重ねた透過テクスチャ）
 *  R8.8: 1024×1024 に高解像度化し、奥の暗い葉・中間色・手前の明るい葉のレイヤーを増やした。 */
export function makePlatanusCardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const rng = createRng(8202);
      ctx.clearRect(0, 0, w, h);
      ctx.scale(2, 2);
      const S = 512;
      const colors = ['#c9932d', '#d4a33d', '#b68122', '#e0b34d', '#a9741c', '#d9a841', '#c58f2a', '#d6a03a'];
      const veinColors = ['#e6c273', '#efd38e', '#d7ae58', '#f4dfa2'];
      // 掌状の葉 1 枚
      const drawLeaf = (x: number, y: number, size: number, rot: number, color: string, shade = 0) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        const lobes = 5;
        for (let i = 0; i < lobes; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.58;
          const len = size * (i === 2 ? 1.0 : i === 1 || i === 3 ? 0.86 : 0.62);
          const tipX = Math.cos(a) * len;
          const tipY = Math.sin(a) * len;
          const leftA = a - 0.34;
          const rightA = a + 0.34;
          if (i === 0) ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(Math.cos(leftA) * len * 0.55, Math.sin(leftA) * len * 0.55, tipX, tipY);
          ctx.quadraticCurveTo(Math.cos(rightA) * len * 0.55, Math.sin(rightA) * len * 0.55, Math.cos((a + 0.9) * 0.55) * size * 0.18, Math.sin((a + 0.9) * 0.55) * size * 0.18);
        }
        ctx.closePath();
        ctx.fill();
        // 葉の縁の明るい反射・影
        if (shade > 0) {
          ctx.globalAlpha = 0.16;
          ctx.strokeStyle = '#ffefbf';
          ctx.lineWidth = Math.max(1.2, size * 0.035);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // 葉脈
        ctx.strokeStyle = rng.pick(veinColors);
        ctx.globalAlpha = 0.48;
        ctx.lineWidth = Math.max(1.0, size * 0.02);
        for (let i = 0; i < lobes; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.58;
          const len = size * (i === 2 ? 0.92 : i === 1 || i === 3 ? 0.78 : 0.54);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.26;
        ctx.strokeStyle = '#6e4a11';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.7, -2.6, 0.5);
        ctx.stroke();
        ctx.restore();
      };
      // 葉の塊の奥に暗い影を置く
      const shadowGrad = ctx.createRadialGradient(S * 0.5, S * 0.52, 20, S * 0.5, S * 0.52, S * 0.44);
      shadowGrad.addColorStop(0, 'rgba(62,38,7,0.24)');
      shadowGrad.addColorStop(0.7, 'rgba(62,38,7,0.1)');
      shadowGrad.addColorStop(1, 'rgba(62,38,7,0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(S * 0.5, S * 0.52, S * 0.44, S * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      // 細い枝（曲がりと節のある小枝）
      ctx.strokeStyle = '#5e4528';
      ctx.lineCap = 'round';
      const twigs: [number, number, number, number][] = [
        [S * 0.5, S * 0.93, S * 0.5, S * 0.22],
        [S * 0.5, S * 0.7, S * 0.16, S * 0.34],
        [S * 0.5, S * 0.64, S * 0.82, S * 0.24],
        [S * 0.5, S * 0.82, S * 0.2, S * 0.62],
        [S * 0.5, S * 0.78, S * 0.84, S * 0.56],
        [S * 0.5, S * 0.5, S * 0.26, S * 0.22],
        [S * 0.5, S * 0.46, S * 0.74, S * 0.18],
      ];
      for (const [x0, y0, x1, y1] of twigs) {
        const mx = (x0 + x1) / 2 + rng.range(-10, 10);
        const my = (y0 + y1) / 2 + rng.range(-10, 10);
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(mx, my, x1, y1);
        ctx.stroke();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#755732';
        ctx.beginPath();
        ctx.moveTo(x0 + 2, y0);
        ctx.quadraticCurveTo(mx + 2, my, x1 + 2, y1);
        ctx.stroke();
        ctx.strokeStyle = '#5e4528';
      }
      // 葉をクラスタ状に重ねる（奥の暗い葉 → 中間 → 手前の明るい葉）
      const leaves: { x: number; y: number; size: number; rot: number; layer: number }[] = [];
      for (let i = 0; i < 140; i++) {
        const a = rng.range(0, Math.PI * 2);
        const rr = Math.sqrt(rng.next()) * 0.43;
        const px = S * (0.5 + Math.cos(a) * rr);
        const py = S * (0.52 + Math.sin(a) * rr * 0.93);
        const size = rng.range(27, 48) * (1 - rr * 0.28);
        const layer = rr > 0.31 ? 2 : rr > 0.17 ? 1 : 0;
        leaves.push({ x: px, y: py, size, rot: rng.range(-Math.PI, Math.PI), layer });
      }
      leaves.sort((a, b) => a.layer - b.layer || b.size - a.size);
      for (const L of leaves) {
        const col =
          L.layer === 0
            ? rng.pick(['#9c6a19', '#8c5d15', '#ab7922', '#7f5514'])
            : L.layer === 1
              ? rng.pick(colors)
              : rng.pick(['#d6a13a', '#e0b34d', '#cf982f', '#e8bb58', '#c58f2a']);
        drawLeaf(L.x, L.y, L.size, L.rot, col, L.layer === 2 ? 1 : 0);
      }
      // 小さな明るい葉（きらめき）
      for (let i = 0; i < 18; i++) {
        const a = rng.range(0, 6.28);
        const rr = rng.range(0.05, 0.36);
        drawLeaf(S * (0.5 + Math.cos(a) * rr), S * (0.52 + Math.sin(a) * rr), rng.range(16, 27), rng.range(-3, 3), rng.pick(['#e7c164', '#f0d183', '#d5aa45', '#f4dfa2']), 1);
      }
    },
    { wrap: false, anisotropy: 8 },
  );
}

export function makeShrubCardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(8303);
      ctx.clearRect(0, 0, w, h);
      const greens = ['#2a5630', '#346339', '#3e7142', '#295434', '#4c7f47', '#5b8d50'];
      const drawLeaf = (x: number, y: number, len: number, rot: number, color: string) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.35, -len * 0.5, len, 0);
        ctx.quadraticCurveTo(len * 0.35, len * 0.5, 0, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,185,120,0.4)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.lineTo(len * 0.88, 0);
        ctx.stroke();
        ctx.restore();
      };
      // 枝
      ctx.strokeStyle = '#4b3a24';
      ctx.lineWidth = 3;
      for (const [x1, y1] of [[48, 42], [128, 28], [206, 48], [74, 120], [186, 126]]) {
        ctx.beginPath();
        ctx.moveTo(w / 2, h - 20);
        ctx.quadraticCurveTo((w / 2 + x1) / 2 + rng.range(-10, 10), (h - 20 + y1) / 2, x1, y1);
        ctx.stroke();
      }
      // 葉を重ねる（中心と枝先に多く、四隅は少し空ける）
      for (let i = 0; i < 170; i++) {
        const a = rng.range(0, Math.PI * 2);
        const rr = Math.sqrt(rng.next()) * 0.46;
        const px = w * (0.5 + Math.cos(a) * rr);
        const py = h * (0.52 + Math.sin(a) * rr);
        const L = rng.range(22, 40) * (1 - rr * 0.25);
        const col = rng.pick(greens);
        drawLeaf(px, py, L, rng.range(-Math.PI, Math.PI), col);
      }
      // 明るい若葉
      for (let i = 0; i < 24; i++) {
        const a = rng.range(0, 6.28);
        const rr = rng.range(0.05, 0.34);
        drawLeaf(w * (0.5 + Math.cos(a) * rr), h * (0.5 + Math.sin(a) * rr * 0.9), rng.range(16, 25), rng.range(-3, 3), rng.pick(['#74a06b', '#8bb27b', '#63935f']));
      }
    },
    { wrap: false, anisotropy: 4 },
  );
}

/** 石積み（乱層積み）の壁テクスチャ。目地・面取り・色むら・汚れを描く */
export function makeStoneBlockTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(7201);
    // 目地（暗いモルタル）
    ctx.fillStyle = '#3b342b';
    ctx.fillRect(0, 0, w, h);
    const courses = 8;
    const ch = h / courses;
    const palette = ['#a8967c', '#9d8b72', '#b09e83', '#948268', '#a28f75', '#b3a186', '#8e7d65'];
    for (let r = 0; r < courses; r++) {
      const y0 = r * ch;
      let x = -(r % 2) * 46 - rng.range(0, 20);
      while (x < w) {
        const bw = rng.range(72, 130);
        const gap = 3.2;
        const bx = x + gap / 2;
        const by = y0 + gap / 2;
        const ww = bw - gap;
        const hh = ch - gap;
        const base = rng.pick(palette);
        ctx.fillStyle = base;
        ctx.fillRect(bx, by, ww, hh);
        // 石の面取りハイライトと下辺の影
        ctx.fillStyle = 'rgba(255,244,220,0.12)';
        ctx.fillRect(bx, by, ww, 2.2);
        ctx.fillRect(bx, by, 2.0, hh);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(bx, by + hh - 3, ww, 3);
        ctx.fillRect(bx + ww - 2.4, by, 2.4, hh);
        // 石の内部の陰影むら
        for (let k = 0; k < 5; k++) {
          const rx = bx + rng.range(4, Math.max(5, ww - 10));
          const ry = by + rng.range(4, Math.max(5, hh - 8));
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.10)' : 'rgba(255,235,200,0.07)';
          ctx.fillRect(rx, ry, rng.range(6, 16), rng.range(3, 8));
        }
        // ひび・汚れの粒
        for (let k = 0; k < 14; k++) {
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(30,22,14,0.16)' : 'rgba(255,240,215,0.06)';
          ctx.fillRect(bx + rng.range(0, ww - 2), by + rng.range(0, hh - 2), 1.6, 1.6);
        }
        x += bw;
      }
    }
    // 全体の汚れ・苔のニュアンス
    for (let i = 0; i < 300; i++) {
      ctx.fillStyle = rng.chance(0.65) ? 'rgba(18,14,10,0.10)' : 'rgba(70,85,50,0.06)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(2, 7), rng.range(1, 4));
    }
  });
}

/** 夜の街並み・窓明かりの背景（ビル群のファサード） */
export function makeCityBlockTexture(seed: number, litRatio = 0.45, base = '#121826', palette?: string[]): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(seed);
    // 外壁のベースと縦横の陰影
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const vg = ctx.createLinearGradient(0, 0, w, 0);
    vg.addColorStop(0, 'rgba(255,255,255,0.035)');
    vg.addColorStop(0.5, 'rgba(0,0,0,0.05)');
    vg.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    const cols = 12;
    const rows = 10;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      // 階の帯とコンクリートの縦目地
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, r * rh, w, rh * 0.12);
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(0, r * rh + rh * 0.12, w, 1.5);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 3;
        const y = r * rh + rh * 0.24;
        const ww = cw - 6;
        const hh = rh - rh * 0.4;
        const lit = rng.chance(litRatio);
        if (lit) {
          const col = rng.pick(palette ?? ['#ffd391', '#ffe6b8', '#f0c484', '#ffeacb', '#d8e6f5', '#ffcf8a']);
          ctx.fillStyle = col;
          ctx.fillRect(x, y, ww, hh);
          const grad = ctx.createLinearGradient(x, y, x, y + hh);
          grad.addColorStop(0, 'rgba(255,255,255,0.2)');
          grad.addColorStop(1, 'rgba(0,0,0,0.16)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, ww, hh);
          // 室内の影（カーテン・本棚・ランプの抽象）
          if (rng.chance(0.45)) {
            ctx.fillStyle = 'rgba(50,30,18,0.25)';
            ctx.fillRect(x + ww * rng.range(0.0, 0.55), y, ww * rng.range(0.25, 0.5), hh);
          }
          if (rng.chance(0.25)) {
            ctx.fillStyle = 'rgba(255,246,220,0.55)';
            ctx.beginPath();
            ctx.arc(x + ww * rng.range(0.25, 0.75), y + hh * rng.range(0.22, 0.5), 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = rng.chance(0.25) ? '#1b2230' : '#0f1522';
          ctx.fillRect(x, y, ww, hh);
          ctx.fillStyle = 'rgba(120,150,190,0.10)';
          ctx.fillRect(x, y, ww, hh * 0.35);
          if (rng.chance(0.22)) {
            ctx.fillStyle = 'rgba(150,180,220,0.10)';
            ctx.beginPath();
            ctx.moveTo(x + ww * 0.15, y + hh);
            ctx.lineTo(x + ww * 0.55, y);
            ctx.lineTo(x + ww * 0.7, y);
            ctx.lineTo(x + ww * 0.3, y + hh);
            ctx.closePath();
            ctx.fill();
          }
        }
        // 窓枠と中桟
        ctx.strokeStyle = 'rgba(8,10,14,0.8)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x, y, ww, hh);
        ctx.fillStyle = 'rgba(12,14,18,0.6)';
        ctx.fillRect(x + ww * 0.5 - 0.8, y, 1.6, hh);
        ctx.fillRect(x, y + hh * 0.45, ww, 1.4);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(x, y, ww, 1.1);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, y + hh, ww, 1.4);
      }
    }
  });
}

/**
 * R8.43 (X-06): 背景ビル群のバリエーション用テクスチャ（256×256）。
 * - glass: 青灰ガラスのカーテンウォール（縦桟・スパンドレル・映り込み・冷色/暖色の窓明かり）
 * - slab: ベージュの集合住宅スラブ（バルコニーの水平帯・植栽・暖色の疎らな窓明かり）
 * - brick: 赤レンガの中層棟（白い石の帯・アーチ窓・暖色の窓明かり）
 * - white: 白〜シルバーのタワー（細い縦フィン・冷色の窓明かり）
 */
export function makeCityVariantTexture(seed: number, kind: 'glass' | 'slab' | 'brick' | 'white'): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(seed);
    if (kind === 'glass') {
      ctx.fillStyle = '#24394c';
      ctx.fillRect(0, 0, w, h);
      const cols = 14;
      const rows = 8;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = '#16232f';
        ctx.fillRect(0, r * rh, w, rh * 0.24);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 2;
          const y = r * rh + rh * 0.24;
          const ww = cw - 4;
          const hh = rh * 0.76;
          const g = ctx.createLinearGradient(x, y, x + ww, y + hh);
          const lit = rng.chance(0.34);
          if (lit) {
            const col = rng.pick(['#dcecff', '#ffe5bd', '#cfe2f2', '#ffe2b4', '#eef4fb']);
            g.addColorStop(0, col);
            g.addColorStop(1, 'rgba(120,140,160,0.75)');
          } else {
            g.addColorStop(0, rng.chance(0.5) ? '#3b5b72' : '#1a2a3a');
            g.addColorStop(0.55, '#2b455c');
            g.addColorStop(1, '#101a26');
          }
          ctx.fillStyle = g;
          ctx.fillRect(x, y, ww, hh);
          if (!lit && rng.chance(0.3)) {
            ctx.fillStyle = 'rgba(190,220,245,0.2)';
            ctx.beginPath();
            ctx.moveTo(x, y + hh * 0.7);
            ctx.lineTo(x + ww * 0.6, y);
            ctx.lineTo(x + ww, y);
            ctx.lineTo(x + ww * 0.35, y + hh);
            ctx.lineTo(x, y + hh);
            ctx.closePath();
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(10,16,22,0.85)';
          ctx.lineWidth = 1.3;
          ctx.strokeRect(x, y, ww, hh);
        }
      }
      ctx.fillStyle = 'rgba(200,220,238,0.12)';
      ctx.fillRect(0, 0, 2, h);
      ctx.fillRect(w * 0.5, 0, 2, h);
      return;
    }
    if (kind === 'slab') {
      ctx.fillStyle = '#959083';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const rh = h / rows;
      const cols = 9;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        // バルコニーの張り出しと手すり
        ctx.fillStyle = 'rgba(255,250,235,0.16)';
        ctx.fillRect(0, r * rh, w, rh * 0.2);
        ctx.fillStyle = 'rgba(30,26,20,0.35)';
        ctx.fillRect(0, r * rh + rh * 0.2, w, rh * 0.08);
        ctx.fillStyle = 'rgba(40,38,34,0.5)';
        ctx.fillRect(0, r * rh + rh * 0.55, w, 2);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + 4;
          const y = r * rh + rh * 0.3;
          const ww = cw - 8;
          const hh = rh * 0.48;
          const lit = rng.chance(0.3);
          ctx.fillStyle = lit ? rng.pick(['#ffe0a8', '#ffd28e', '#fff0cf', '#ffe7b8']) : '#171b22';
          ctx.fillRect(x, y, ww, hh);
          if (lit) {
            ctx.fillStyle = 'rgba(70,40,20,0.25)';
            ctx.fillRect(x, y, ww * rng.range(0.2, 0.5), hh);
          } else {
            ctx.fillStyle = 'rgba(130,160,200,0.12)';
            ctx.fillRect(x, y, ww, hh * 0.4);
          }
          ctx.strokeStyle = 'rgba(20,18,14,0.75)';
          ctx.lineWidth = 1.3;
          ctx.strokeRect(x, y, ww, hh);
        }
        // 植栽の緑の帯
        ctx.fillStyle = 'rgba(40,66,42,0.45)';
        for (let c = 0; c < cols; c++) {
          if (rng.chance(0.35)) ctx.fillRect(c * cw + 3, r * rh + rh * 0.16, cw - 6, rh * 0.06);
        }
      }
      ctx.fillStyle = 'rgba(35,30,24,0.35)';
      for (let c = 0; c <= cols; c++) ctx.fillRect(c * cw - 1, 0, 2, h);
      return;
    }
    if (kind === 'brick') {
      ctx.fillStyle = '#6f3d2d';
      ctx.fillRect(0, 0, w, h);
      // レンガの目地
      ctx.fillStyle = 'rgba(30,16,10,0.28)';
      for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
      for (let r = 0; r < h / 8; r++) {
        for (let x = (r % 2) * 9 - 9; x < w; x += 18) ctx.fillRect(x, r * 8, 1, 8);
      }
      ctx.fillStyle = 'rgba(255,210,170,0.05)';
      ctx.fillRect(0, 0, w, h);
      const rows = 6;
      const rh = h / rows;
      const cols = 7;
      const cw = w / cols;
      for (let r = 0; r < rows; r++) {
        // 石の帯
        ctx.fillStyle = '#cbbca0';
        ctx.fillRect(0, r * rh + rh * 0.82, w, rh * 0.12);
        ctx.fillStyle = 'rgba(50,30,18,0.35)';
        ctx.fillRect(0, r * rh + rh * 0.94, w, rh * 0.04);
        for (let c = 0; c < cols; c++) {
          const x = c * cw + cw * 0.18;
          const y = r * rh + rh * 0.2;
          const ww = cw * 0.64;
          const hh = rh * 0.58;
          const lit = rng.chance(0.46);
          ctx.fillStyle = lit ? rng.pick(['#ffdca4', '#ffe8bd', '#ffd18c', '#fff0d3']) : '#161412';
          ctx.beginPath();
          ctx.moveTo(x, y + hh);
          ctx.lineTo(x, y + ww * 0.45);
          ctx.arc(x + ww * 0.5, y + ww * 0.45, ww * 0.5, Math.PI, 0);
          ctx.lineTo(x + ww, y + hh);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#d9cbb0';
          ctx.lineWidth = 2;
          ctx.stroke();
          if (!lit) {
            ctx.fillStyle = 'rgba(120,150,190,0.12)';
            ctx.fillRect(x + 2, y + hh * 0.3, ww - 4, hh * 0.3);
          }
        }
      }
      return;
    }
    // white: 白〜シルバーのタワー（縦フィンと冷色の窓）
    ctx.fillStyle = '#bcc3c8';
    ctx.fillRect(0, 0, w, h);
    const cols = 16;
    const rows = 10;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = 'rgba(50,58,66,0.32)';
      ctx.fillRect(0, r * rh, w, rh * 0.12);
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 2;
        const y = r * rh + rh * 0.2;
        const ww = cw - 5;
        const hh = rh * 0.66;
        const lit = rng.chance(0.32);
        ctx.fillStyle = lit ? rng.pick(['#d9ecff', '#eef5ff', '#ffe8c4', '#cfe4f7']) : '#1a2633';
        ctx.fillRect(x, y, ww, hh);
        if (!lit) {
          ctx.fillStyle = 'rgba(190,220,245,0.12)';
          ctx.fillRect(x, y, ww, hh * 0.45);
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, r * rh, w, 1.5);
    }
    for (let c = 0; c <= cols; c++) {
      ctx.fillStyle = 'rgba(238,242,245,0.5)';
      ctx.fillRect(c * cw - 1, 0, 2, h);
    }
  });
}

/** 星・雪の背景用の小さな点テクスチャ */
export function makeDotTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    32,
    32,
    (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    },
    { wrap: false },
  );
}


/** 扇状（ファン）パターンのレンガ舗装（ガーデンプレイスの広場・プロムナード） */
export function makeFanCobbleTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(77);
    // R5: 赤橙に寄りすぎた扇状コブルを、落ち着いたテラコッタ〜ローズブラウンの石畳に調整し、
    // 霜・汚れ・石ごとの色むらを加える
    ctx.fillStyle = '#74604f';
    ctx.fillRect(0, 0, w, h);
    const step = 64;
    const pal = ['#875743', '#7c4f3d', '#916149', '#835340', '#996a52', '#a2745a', '#8a5c47', '#6f5449', '#a67f64', '#7a5546'];
    // 下向きの半円ファンを互い違いに重ねる。タイル境界をまたぐよう範囲を広めに描く
    for (let row = -1; row <= h / step + 1; row++) {
      const cy = row * step;
      const off = row % 2 === 0 ? 0 : step / 2;
      for (let cx = -step; cx <= w + step; cx += step) {
        const x = cx + off;
        const r = step * 0.62;
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, Math.PI);
        ctx.closePath();
        ctx.clip();
        const wedges = 7;
        for (let k = 0; k < wedges; k++) {
          const a = (Math.PI * (k + 0.04)) / wedges;
          const b = (Math.PI * (k + 1.04)) / wedges;
          ctx.beginPath();
          ctx.moveTo(x, cy);
          ctx.arc(x, cy, r * 1.25, a, b);
          ctx.closePath();
          const idx = (k * 3 + row * 2 + Math.round(x / step) * 5 + 70) % pal.length;
          ctx.fillStyle = pal[idx];
          ctx.fill();
          // 同じ扇の中でも石ごとに明るさを変える
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(20,12,10,0.10)' : 'rgba(255,226,198,0.07)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(196,172,146,0.46)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // 石の面取りハイライトと内側の影
          ctx.strokeStyle = 'rgba(255,230,205,0.11)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x, cy, r * 0.86, a + 0.03, b - 0.03);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(32,20,16,0.16)';
          ctx.beginPath();
          ctx.arc(x, cy, r * 0.2, a + 0.05, b - 0.05);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // 広い汚れ・湿り気のむら（暗い染み）
    for (let i = 0; i < 7; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(30, 76);
      const g = ctx.createRadialGradient(cx, cy, rr * 0.1, cx, cy, rr);
      g.addColorStop(0, 'rgba(38,28,22,0.17)');
      g.addColorStop(0.65, 'rgba(38,28,22,0.06)');
      g.addColorStop(1, 'rgba(38,28,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr * rng.range(0.7, 1.3), rr * rng.range(0.5, 1.0), rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    // 霜・雪のかすかな粉（寒色の白い粒と霜の縁）
    for (let i = 0; i < 9; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(16, 44);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, 'rgba(214,228,246,0.16)');
      g.addColorStop(0.7, 'rgba(214,228,246,0.06)');
      g.addColorStop(1, 'rgba(214,228,246,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr * rng.range(0.8, 1.4), rr * rng.range(0.45, 0.9), rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    // 粒状の汚れと霜の粒
    for (let i = 0; i < 900; i++) {
      const r = rng.next();
      if (r < 0.5) ctx.fillStyle = 'rgba(10,8,6,0.10)';
      else if (r < 0.86) ctx.fillStyle = 'rgba(255,238,218,0.06)';
      else ctx.fillStyle = 'rgba(224,236,250,0.22)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.chance(0.85) ? 2 : 3, 2);
    }
  });
}


/** データ用（リニア）のキャンバステクスチャ。法線・粗さマップなど色変換しないマップに使う */
export function makeLinearTexture(
  w: number,
  h: number,
  draw: (ctx: Ctx2D, w: number, h: number) => void,
  opts: CanvasTexOptions = {},
): THREE.CanvasTexture {
  const tex = makeCanvasTexture(w, h, draw, { anisotropy: opts.anisotropy ?? 8, ...opts });
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 高さマップ（グレースケール）から接空間法線マップを作る（タイリング可能） */
export function makeNormalMapFromHeight(
  w: number,
  h: number,
  drawHeight: (ctx: Ctx2D, w: number, h: number) => void,
  strength = 2.0,
): THREE.CanvasTexture {
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hctx = heightCanvas.getContext('2d');
  if (!hctx) throw new Error('2D canvas context unavailable');
  hctx.fillStyle = '#000';
  hctx.fillRect(0, 0, w, h);
  drawHeight(hctx, w, h);
  const src = hctx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const octx = outCanvas.getContext('2d');
  if (!octx) throw new Error('2D canvas context unavailable');
  const image = octx.createImageData(w, h);
  const sample = (x: number, y: number): number => {
    const xx = ((x % w) + w) % w;
    const yy = ((y % h) + h) % h;
    return src[(yy * w + xx) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y);
      const dy = sample(x, y + 1) - sample(x, y - 1);
      // 画像の Y は下向きなので、接空間の G 成分は +dy にする（three.js の OpenGL 流儀）
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * w + x) * 4;
      image.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      image.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      image.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      image.data[idx + 3] = 255;
    }
  }
  octx.putImageData(image, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return trackTexture(tex);
}

/** タイリングする放射グラデーション（継ぎ目をまたぐ汚れ・濡れむら用） */
function fillWrappedBlob(
  ctx: Ctx2D,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  stops: [number, string][],
): void {
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      const x = cx + ox;
      const y = cy + oy;
      if (x + rx < 0 || x - rx > w || y + ry < 0 || y - ry > h) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
      for (const [p, c] of stops) g.addColorStop(p, c);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ============================================================
// R8.6 質感試作: 坂道・大屋根のための PBR テクスチャ群
// ============================================================

/** 夜の街の反射用の簡易環境マップ（正距円筒図法）。ガラス・石畳・真鍮の映り込みに使う */
export function makeNightEnvironmentTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      // 空：天頂（上）→地平線（中ほど）→地面（下）
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#050b1e');
      sky.addColorStop(0.28, '#0c1a3d');
      sky.addColorStop(0.44, '#20345e');
      sky.addColorStop(0.5, '#4a4050');
      sky.addColorStop(0.55, '#33261f');
      sky.addColorStop(1, '#08090e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 地平線の街並みのシルエット（反射に縦方向の强弱を与える）
      const rng = createRng(8601);
      let x = 0;
      while (x < w) {
        const bw = rng.range(18, 52);
        const bh = rng.range(28, 96);
        const top = h * 0.5 - bh;
        ctx.fillStyle = `rgba(${Math.round(rng.range(8, 16))},${Math.round(rng.range(12, 20))},${Math.round(rng.range(20, 30))},0.92)`;
        ctx.fillRect(x, top, bw + 1, bh + 10);
        // 窓明かり
        const winCount = Math.floor(rng.range(2, 8));
        for (let k = 0; k < winCount; k++) {
          const wx = x + rng.range(3, Math.max(4, bw - 4));
          const wy = top + rng.range(4, Math.max(5, bh - 4));
          ctx.fillStyle = rng.chance(0.7) ? 'rgba(255,196,120,0.85)' : 'rgba(190,214,255,0.65)';
          ctx.fillRect(wx, wy, rng.range(1.5, 3.5), rng.range(2, 4));
        }
        x += bw + rng.range(1, 8);
      }

      // 地平線の街灯り（暖色の光の帯）と月の青白い光
      const glowPositions: [number, number, number, string][] = [
        [0.08, 0.5, 64, 'rgba(255,170,80,0.32)'],
        [0.22, 0.49, 52, 'rgba(255,190,110,0.26)'],
        [0.38, 0.51, 78, 'rgba(255,160,70,0.28)'],
        [0.54, 0.5, 58, 'rgba(255,196,120,0.3)'],
        [0.69, 0.5, 74, 'rgba(255,170,85,0.27)'],
        [0.83, 0.49, 52, 'rgba(255,186,104,0.3)'],
        [0.95, 0.5, 66, 'rgba(255,168,80,0.26)'],
        [0.6, 0.2, 130, 'rgba(150,190,255,0.2)'],
      ];
      for (const [fx, fy, r, color] of glowPositions) {
        const gx = fx * w;
        const gy = fy * h;
        for (const ox of [-w, 0, w]) {
          const g = ctx.createRadialGradient(gx + ox, gy, 0, gx + ox, gy, r);
          g.addColorStop(0, color);
          g.addColorStop(0.35, color.replace(/0\.\d+\)$/, '0.18)'));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(gx + ox - r, gy - r, r * 2, r * 2);
        }
      }

      // ツリーや電飾の暖色の粒（ガラス面に映る細かい光）
      for (let i = 0; i < 260; i++) {
        const gx = rng.range(0, w);
        const gy = h * 0.43 + rng.range(-62, 46);
        const r = rng.range(1.5, 5.2);
        const warm = rng.chance(0.8);
        ctx.fillStyle = warm ? `rgba(255,${Math.round(rng.range(190, 230))},${Math.round(rng.range(110, 170))},${rng.range(0.45, 0.9)})` : `rgba(190,215,255,${rng.range(0.35, 0.7)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { anisotropy: 3 },
  );
}

/** R8.8: 夕方用の環境マップ（暖色の地平線と青い上空。ガラス・石畳・真鍮の映り込みを時間帯に合わせる） */
export function makeDuskEnvironmentTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#17264c');
      sky.addColorStop(0.24, '#33477a');
      sky.addColorStop(0.42, '#8a6a78');
      sky.addColorStop(0.5, '#e39a62');
      sky.addColorStop(0.56, '#8a5a48');
      sky.addColorStop(0.72, '#2a2022');
      sky.addColorStop(1, '#0c0b10');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 夕方の街並みシルエットと窓明かり
      const rng = createRng(8602);
      let x = 0;
      while (x < w) {
        const bw = rng.range(18, 52);
        const bh = rng.range(26, 92);
        const top = h * 0.5 - bh;
        ctx.fillStyle = `rgba(${Math.round(rng.range(16, 24))},${Math.round(rng.range(16, 24))},${Math.round(rng.range(22, 32))},0.92)`;
        ctx.fillRect(x, top, bw + 1, bh + 10);
        const winCount = Math.floor(rng.range(2, 8));
        for (let k = 0; k < winCount; k++) {
          const wx = x + rng.range(3, Math.max(4, bw - 4));
          const wy = top + rng.range(4, Math.max(5, bh - 4));
          ctx.fillStyle = rng.chance(0.62) ? 'rgba(255,205,130,0.85)' : 'rgba(190,214,255,0.55)';
          ctx.fillRect(wx, wy, rng.range(1.5, 3.5), rng.range(2, 4));
        }
        x += bw + rng.range(1, 8);
      }

      // 夕方の暖色の光の帯（やや控えめ）
      const glows: [number, number, number, string][] = [
        [0.08, 0.5, 60, 'rgba(255,180,100,0.28)'],
        [0.24, 0.49, 48, 'rgba(255,200,130,0.22)'],
        [0.4, 0.51, 72, 'rgba(255,165,90,0.24)'],
        [0.56, 0.5, 56, 'rgba(255,205,140,0.26)'],
        [0.71, 0.5, 66, 'rgba(255,170,95,0.22)'],
        [0.86, 0.49, 50, 'rgba(255,198,120,0.25)'],
        [0.96, 0.5, 58, 'rgba(255,168,88,0.22)'],
        [0.6, 0.18, 120, 'rgba(150,185,255,0.16)'],
      ];
      for (const [fx, fy, r, color] of glows) {
        const gx = fx * w;
        const gy = fy * h;
        for (const ox of [-w, 0, w]) {
          const g = ctx.createRadialGradient(gx + ox, gy, 0, gx + ox, gy, r);
          g.addColorStop(0, color);
          g.addColorStop(0.35, color.replace(/0\.\d+\)$/, '0.16)'));
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(gx + ox - r, gy - r, r * 2, r * 2);
        }
      }
      // 夕方の電飾・街灯の粒
      for (let i = 0; i < 220; i++) {
        const gx = rng.range(0, w);
        const gy = h * 0.44 + rng.range(-56, 44);
        const r = rng.range(1.5, 5.0);
        ctx.fillStyle = rng.chance(0.82)
          ? `rgba(255,${Math.round(rng.range(195, 235))},${Math.round(rng.range(120, 180))},${rng.range(0.4, 0.85)})`
          : `rgba(195,215,255,${rng.range(0.3, 0.65)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { anisotropy: 3 },
  );
}

/**
 * R8.21: 坂道プロムナードの敷石（不規則な石を組み合わせたクラレット風モザイク）。
 * 色・高さ・粗さの3マップで同じ石割りを使う。
 */
function drawPromenadeMosaic(
  ctx: Ctx2D,
  w: number,
  h: number,
  mode: 'color' | 'height' | 'rough',
  seed = 6301,
): void {
  const rng = createRng(seed);
  const n = 9;
  const cell = w / n;
  const jitter = cell * 0.3;
  const pts: { x: number; y: number }[][] = [];
  for (let i = 0; i <= n; i++) {
    const row: { x: number; y: number }[] = [];
    for (let j = 0; j <= n; j++) {
      let x = i * cell;
      let y = j * cell;
      if (i > 0 && i < n) x += rng.range(-jitter, jitter);
      if (j > 0 && j < n) y += rng.range(-jitter, jitter);
      row.push({ x, y });
    }
    pts.push(row);
  }
  if (mode === 'color') {
    ctx.fillStyle = '#6b6053'; // 目地
    ctx.fillRect(0, 0, w, h);
  } else if (mode === 'height') {
    ctx.fillStyle = '#1e1e1e';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, w, h);
  }
  const palette = ['#a98f7f', '#c2a996', '#9f8a7c', '#bfa48f', '#ad9382', '#d0b8a4', '#947f70', '#c9ad98', '#b59a86', '#cdb49f', '#b29c8c', '#d6c0ac'];
  const drawPoly = (poly: { x: number; y: number }[], colIdx: number, tone: number) => {
    let cx = 0;
    let cy = 0;
    for (const pt of poly) {
      cx += pt.x;
      cy += pt.y;
    }
    cx /= poly.length;
    cy /= poly.length;
    const shrink = 0.9;
    const sp = poly.map((pt) => ({ x: cx + (pt.x - cx) * shrink, y: cy + (pt.y - cy) * shrink }));
    ctx.beginPath();
    ctx.moveTo(sp[0].x, sp[0].y);
    for (let i = 1; i < sp.length; i++) ctx.lineTo(sp[i].x, sp[i].y);
    ctx.closePath();
    if (mode === 'color') {
      ctx.fillStyle = palette[colIdx];
      ctx.fill();
      // 石の面取りの明暗
      ctx.fillStyle = tone > 0.5 ? 'rgba(255,243,228,0.09)' : 'rgba(60,40,30,0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,232,0.14)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sp[0].x, sp[0].y);
      ctx.lineTo(sp[1].x, sp[1].y);
      ctx.lineTo(sp[2].x, sp[2].y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(46,36,28,0.26)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 細かな色むら
      ctx.fillStyle = tone > 0.6 ? 'rgba(255,244,228,0.08)' : 'rgba(60,42,30,0.09)';
      const ex = cx + (tone - 0.5) * cell * 0.3;
      const ey = cy + (tone - 0.5) * cell * 0.2;
      ctx.beginPath();
      ctx.ellipse(ex, ey, cell * (0.12 + tone * 0.12), cell * 0.07, tone * 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (mode === 'height') {
      const v = Math.round(150 + tone * 78);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fill();
    } else {
      const v = Math.round(118 + tone * 76);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fill();
    }
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p00 = pts[i][j];
      const p10 = pts[i + 1][j];
      const p11 = pts[i + 1][j + 1];
      const p01 = pts[i][j + 1];
      const colIdx = Math.floor(rng.range(0, palette.length)) % palette.length;
      const tone = rng.range(0, 1);
      const split = rng.chance(0.26);
      const diagPick = rng.chance(0.5);
      const tone2 = rng.range(0, 1);
      if (split) {
        if (diagPick) {
          drawPoly([p00, p10, p11], colIdx, tone);
          drawPoly([p00, p11, p01], (colIdx + 3) % palette.length, tone2);
        } else {
          drawPoly([p00, p10, p01], colIdx, tone);
          drawPoly([p10, p11, p01], (colIdx + 3) % palette.length, tone2);
        }
      } else {
        drawPoly([p00, p10, p11, p01], colIdx, tone);
      }
    }
  }

  // R8.45 (D-01): 四角い石帯・ダイヤモンド型インセット・明暗の大きな幾何学模様。
  // 色・高さ・粗さの3マップで同じ幾何学模様を描き、タイル境界でも帯が途切れないよう
  // 端の帯は半帯ずつ（左右・上下）に分けて描く。
  const fillRectMode = (x: number, y: number, rw: number, rh: number, color: string, height: number, rough: number): void => {
    ctx.fillStyle = mode === 'color' ? color : mode === 'height' ? `rgb(${height},${height},${height})` : `rgb(${rough},${rough},${rough})`;
    ctx.fillRect(x, y, rw, rh);
  };
  const fillPolyMode = (poly: { x: number; y: number }[], color: string, height: number, rough: number): void => {
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    ctx.fillStyle = mode === 'color' ? color : mode === 'height' ? `rgb(${height},${height},${height})` : `rgb(${rough},${rough},${rough})`;
    ctx.fill();
  };
  const strokeLineMode = (x1: number, y1: number, x2: number, y2: number, color: string, height: number, rough: number, lineWidth = 2): void => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = mode === 'color' ? color : mode === 'height' ? `rgb(${height},${height},${height})` : `rgb(${rough},${rough},${rough})`;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };
  const strokeRectMode = (x: number, y: number, rw: number, rh: number, color: string, height: number, rough: number, lineWidth = 2): void => {
    strokeLineMode(x, y, x + rw, y, color, height, rough, lineWidth);
    strokeLineMode(x + rw, y, x + rw, y + rh, color, height, rough, lineWidth);
    strokeLineMode(x + rw, y + rh, x, y + rh, color, height, rough, lineWidth);
    strokeLineMode(x, y + rh, x, y, color, height, rough, lineWidth);
  };
  const diamond = (cx: number, cy: number, r: number): { x: number; y: number }[] => [
    { x: cx, y: cy - r },
    { x: cx + r, y: cy },
    { x: cx, y: cy + r },
    { x: cx - r, y: cy },
  ];
  const strokePolyMode = (poly: { x: number; y: number }[], color: string, height: number, rough: number, lineWidth = 2): void => {
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    ctx.strokeStyle = mode === 'color' ? color : mode === 'height' ? `rgb(${height},${height},${height})` : `rgb(${rough},${rough},${rough})`;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  const bandW = Math.round(w * 0.066); // 512px で約34px（舗装で約0.4mの石帯）
  const bandColor = '#baad99';
  const bandJointColor = 'rgba(67,54,41,0.42)';
  const bandEdgeColor = 'rgba(58,46,35,0.58)';
  const lightStone = '#c6b8a4';
  const creamStone = '#bcae99';
  const charcoal = '#57514c';
  const rose = '#9f5b48';
  const darkLine = 'rgba(42,34,26,0.62)';

  // 縦・横の石帯（端は半帯ずつ）
  const vBands: [number, number][] = [
    [-bandW / 2, bandW],
    [w / 2 - bandW / 2, bandW],
    [w - bandW / 2, bandW],
  ];
  const hBands: [number, number][] = [
    [-bandW / 2, bandW],
    [h / 2 - bandW / 2, bandW],
    [h - bandW / 2, bandW],
  ];
  for (const [x, bw] of vBands) fillRectMode(x, 0, bw, h, bandColor, 206, 132);
  for (const [y, bh] of hBands) fillRectMode(0, y, w, bh, bandColor, 208, 130);

  // 石帯の目地（縦帯には横目地、横帯には縦目地）
  for (const [x, bw] of vBands) {
    for (let y = 0; y < h; y += 64) {
      strokeLineMode(x, y, x + bw, y, bandJointColor, 116, 188, 2);
    }
  }
  for (const [y, bh] of hBands) {
    for (let x = 0; x < w; x += 64) {
      strokeLineMode(x, y, x, y + bh, bandJointColor, 116, 188, 2);
    }
  }
  // 石帯の縁取り
  for (const x of [bandW / 2, w / 2 - bandW / 2, w / 2 + bandW / 2, w - bandW / 2]) {
    strokeLineMode(x, 0, x, h, bandEdgeColor, 100, 176, 2.2);
  }
  for (const y of [bandW / 2, h / 2 - bandW / 2, h / 2 + bandW / 2, h - bandW / 2]) {
    strokeLineMode(0, y, w, y, bandEdgeColor, 100, 176, 2.2);
  }

  // 4つの大きなパネル（左上: 濃いダイヤ、右上: 明るいフレーム、左下: 市松、右下: ローズのダイヤ）
  const panelHalf = w / 4 - bandW / 2 - 8;
  const panels = [
    { cx: w / 4, cy: h / 4, kind: 'diamondDark' as const },
    { cx: (3 * w) / 4, cy: h / 4, kind: 'frame' as const },
    { cx: w / 4, cy: (3 * h) / 4, kind: 'checker' as const },
    { cx: (3 * w) / 4, cy: (3 * h) / 4, kind: 'diamondRose' as const },
  ];
  for (const panel of panels) {
    const { cx, cy, kind } = panel;
    if (kind === 'diamondDark') {
      const d = panelHalf * 0.86;
      fillPolyMode(diamond(cx, cy, d + 9), lightStone, 214, 122);
      strokePolyMode(diamond(cx, cy, d + 9), darkLine, 94, 176, 2.4);
      fillPolyMode(diamond(cx, cy, d), charcoal, 170, 154);
      strokePolyMode(diamond(cx, cy, d), darkLine, 112, 168, 1.8);
      fillPolyMode(diamond(cx, cy, d * 0.56), creamStone, 198, 134);
      strokePolyMode(diamond(cx, cy, d * 0.56), darkLine, 110, 166, 1.5);
      fillPolyMode(diamond(cx, cy, d * 0.28), rose, 184, 142);
      strokePolyMode(diamond(cx, cy, d * 0.28), darkLine, 112, 168, 1.5);
    } else if (kind === 'frame') {
      const outer = panelHalf * 0.9;
      const thickness = panelHalf * 0.24;
      const inner = outer - thickness;
      fillRectMode(cx - outer, cy - outer, outer * 2, thickness, lightStone, 210, 126);
      fillRectMode(cx - outer, cy + inner, outer * 2, thickness, lightStone, 210, 126);
      fillRectMode(cx - outer, cy - inner, thickness, inner * 2, lightStone, 210, 126);
      fillRectMode(cx + inner, cy - inner, thickness, inner * 2, lightStone, 210, 126);
      // フレームの目地
      for (let k = -outer + 64; k < outer; k += 64) {
        strokeLineMode(cx + k, cy - outer, cx + k, cy - outer + thickness, bandJointColor, 114, 186, 1.6);
        strokeLineMode(cx + k, cy + inner, cx + k, cy + outer, bandJointColor, 114, 186, 1.6);
        strokeLineMode(cx - outer, cy + k, cx - outer + thickness, cy + k, bandJointColor, 114, 186, 1.6);
        strokeLineMode(cx + inner, cy + k, cx + outer, cy + k, bandJointColor, 114, 186, 1.6);
      }
      strokeRectMode(cx - outer, cy - outer, outer * 2, outer * 2, darkLine, 96, 176, 2.2);
      strokeRectMode(cx - inner, cy - inner, inner * 2, inner * 2, darkLine, 100, 174, 2);
      // 中央の小さなローズ石のインセット
      const d = panelHalf * 0.24;
      fillPolyMode(diamond(cx, cy, d + 6), lightStone, 210, 128);
      strokePolyMode(diamond(cx, cy, d + 6), darkLine, 102, 172, 1.8);
      fillPolyMode(diamond(cx, cy, d), rose, 188, 138);
      strokePolyMode(diamond(cx, cy, d), darkLine, 112, 168, 1.5);
    } else if (kind === 'checker') {
      const half = panelHalf * 0.88;
      const cells = 4;
      const size = (half * 2) / cells;
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < cells; j++) {
          const dark = (i + j) % 2 === 0;
          fillRectMode(
            cx - half + i * size,
            cy - half + j * size,
            size,
            size,
            dark ? charcoal : lightStone,
            dark ? 172 : 208,
            dark ? 148 : 124,
          );
        }
      }
      for (let i = 0; i <= cells; i++) {
        const p = -half + i * size;
        strokeLineMode(cx + p, cy - half, cx + p, cy + half, darkLine, 104, 176, 2);
        strokeLineMode(cx - half, cy + p, cx + half, cy + p, darkLine, 104, 176, 2);
      }
      strokeRectMode(cx - half, cy - half, half * 2, half * 2, darkLine, 94, 178, 2.4);
    } else {
      const d = panelHalf * 0.86;
      fillPolyMode(diamond(cx, cy, d + 9), lightStone, 214, 122);
      strokePolyMode(diamond(cx, cy, d + 9), darkLine, 94, 176, 2.4);
      fillPolyMode(diamond(cx, cy, d), rose, 186, 142);
      strokePolyMode(diamond(cx, cy, d), darkLine, 112, 168, 1.8);
      fillPolyMode(diamond(cx, cy, d * 0.54), creamStone, 202, 130);
      strokePolyMode(diamond(cx, cy, d * 0.54), darkLine, 108, 166, 1.6);
      fillPolyMode(diamond(cx, cy, d * 0.25), charcoal, 170, 152);
      strokePolyMode(diamond(cx, cy, d * 0.25), darkLine, 110, 168, 1.5);
    }
  }

  if (mode === 'color' || mode === 'rough') {
    // 冬の薄い霜・汚れ
    const rng2 = createRng(seed + 7);
    for (let i = 0; i < 9; i++) {
      fillWrappedBlob(
        ctx,
        w,
        h,
        rng2.range(0, w),
        rng2.range(0, h),
        rng2.range(30, 90),
        rng2.range(18, 54),
        rng2.range(0, 3),
        mode === 'color'
          ? [
              [0, rng2.chance(0.5) ? 'rgba(232,240,248,0.10)' : 'rgba(62,44,34,0.10)'],
              [1, 'rgba(0,0,0,0)'],
            ]
          : [
              [0, 'rgba(90,90,90,0.35)'],
              [1, 'rgba(90,90,90,0)'],
            ],
      );
    }
  }
}

/** 坂道プロムナードのクラレット風敷石（色） */
export function makePromenadePavingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => drawPromenadeMosaic(ctx, w, h, 'color', 6301), { anisotropy: 8 });
}

/** 坂道プロムナードのクラレット風敷石（法線マップ） */
export function makePromenadePavingNormal(): THREE.CanvasTexture {
  return makeNormalMapFromHeight(512, 512, (ctx, w, h) => drawPromenadeMosaic(ctx, w, h, 'height', 6301), 2.0);
}

/** 坂道プロムナードのクラレット風敷石（粗さマップ） */
export function makePromenadePavingRoughness(): THREE.CanvasTexture {
  return makeLinearTexture(512, 512, (ctx, w, h) => drawPromenadeMosaic(ctx, w, h, 'rough', 6301), { anisotropy: 8 });
}

/** 石畳（B1 センター広場・坂道の側帯）のカラーテクスチャ */
export function makeStonePavingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(6401);
    ctx.fillStyle = '#342e27';
    ctx.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    const pal = ['#b3a48b', '#a99983', '#c0b098', '#9f917b', '#b9aa90', '#a39178', '#c7b79d', '#ab9b82'];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const idx = (i * 7 + j * 13 + 3) % pal.length;
        const base = pal[idx];
        const px = i * s;
        const py = j * s;
        // 石の面（目地を 3px 残す）
        ctx.fillStyle = base;
        ctx.fillRect(px + 2, py + 2, s - 4, s - 4);
        // 面取りの明暗
        ctx.fillStyle = 'rgba(255,246,226,0.14)';
        ctx.fillRect(px + 2, py + 2, s - 4, 3);
        ctx.fillRect(px + 2, py + 2, 3, s - 4);
        ctx.fillStyle = 'rgba(24,19,14,0.18)';
        ctx.fillRect(px + 2, py + s - 5, s - 4, 3);
        ctx.fillRect(px + s - 5, py + 2, 3, s - 4);
        // 石肌の斑・細かいひび・汚れ
        for (let k = 0; k < 30; k++) {
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,244,224,0.07)' : 'rgba(34,26,18,0.10)';
          ctx.fillRect(px + rng.range(8, s - 10), py + rng.range(8, s - 10), rng.range(2, 9), rng.range(1, 3));
        }
        if (rng.chance(0.5)) {
          ctx.strokeStyle = 'rgba(40,32,24,0.18)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          const sx = px + rng.range(16, s - 16);
          const sy = py + rng.range(16, s - 16);
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + rng.range(-22, 22), sy + rng.range(-16, 16));
          ctx.stroke();
        }
      }
    }
    // 広い汚れ・湿り気のむら
    for (let i = 0; i < 7; i++) {
      fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(50, 140), rng.range(34, 90), rng.range(0, 3), [
        [0, 'rgba(38,28,20,0.16)'],
        [0.6, 'rgba(38,28,20,0.06)'],
        [1, 'rgba(38,28,20,0)'],
      ]);
    }
    // 霜・雪の粉
    for (let i = 0; i < 17; i++) {
      fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(16, 48), rng.range(10, 34), rng.range(0, 3), [
        [0, 'rgba(216,230,248,0.16)'],
        [0.7, 'rgba(216,230,248,0.05)'],
        [1, 'rgba(216,230,248,0)'],
      ]);
    }
    for (let i = 0; i < 1100; i++) {
      const r = rng.next();
      if (r < 0.5) ctx.fillStyle = 'rgba(10,8,6,0.10)';
      else if (r < 0.84) ctx.fillStyle = 'rgba(255,242,222,0.07)';
      else ctx.fillStyle = 'rgba(226,238,252,0.24)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.chance(0.85) ? 2 : 3, 2);
    }
  }, { anisotropy: 8 });
}

export function makeStonePavingNormal(): THREE.CanvasTexture {
  return makeNormalMapFromHeight(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(6411);
      ctx.fillStyle = '#242424';
      ctx.fillRect(0, 0, w, h);
      const n = 4;
      const s = w / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const v = Math.round(rng.range(196, 226));
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect(i * s + 4, j * s + 4, s - 8, s - 8);
          // 石の面の中央を少し盛り上げる
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(i * s + 26, j * s + 26, s - 52, s - 52);
        }
      }
      // 細かなへこみ
      for (let k = 0; k < 400; k++) {
        ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)';
        ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(2, 5), rng.range(1, 3));
      }
    },
    2.4,
  );
}

export function makeStonePavingRoughness(): THREE.CanvasTexture {
  return makeLinearTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(6421);
    ctx.fillStyle = '#d2d2d2';
    ctx.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = Math.round(rng.range(118, 172));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
        // 磨かれた部分
        if (rng.chance(0.55)) {
          ctx.fillStyle = 'rgba(54,54,54,0.5)';
          ctx.fillRect(i * s + rng.range(18, s - 44), j * s + rng.range(18, s - 44), rng.range(18, 42), rng.range(10, 24));
        }
      }
    }
    // 湿り気
    for (let i = 0; i < 8; i++) {
      fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(46, 130), rng.range(26, 70), rng.range(0, 3), [
        [0, 'rgba(38,38,38,0.62)'],
        [0.55, 'rgba(64,64,64,0.3)'],
        [1, 'rgba(84,84,84,0)'],
      ]);
    }
    // 霜
    for (let i = 0; i < 6; i++) {
      fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(20, 52), rng.range(12, 32), rng.range(0, 3), [
        [0, 'rgba(232,232,232,0.55)'],
        [1, 'rgba(232,232,232,0)'],
      ]);
    }
    for (let i = 0; i < 800; i++) {
      const v = Math.round(rng.range(90, 230));
      ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 2));
    }
  });
}

/** 赤絨毯の織り目（色）。u が道幅方向、v が坂道方向 */
export function makeCarpetTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(6501);
    ctx.fillStyle = '#5b0e14';
    ctx.fillRect(0, 0, w, h);
    // 毛足の縦筋（進行方向）
    for (let i = 0; i < 900; i++) {
      const x = rng.range(0, w);
      const len = rng.range(8, 42);
      const y = rng.range(0, h);
      ctx.strokeStyle = rng.chance(0.55) ? `rgba(30,4,7,${rng.range(0.08, 0.2)})` : `rgba(235,120,110,${rng.range(0.05, 0.12)})`;
      ctx.lineWidth = rng.range(0.6, 1.8);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rng.range(-1.5, 1.5), y + len);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - h);
      ctx.lineTo(x + rng.range(-1.5, 1.5), y + len - h);
      ctx.stroke();
    }
    // 歩行で擦れた明るい筋・影のムラ
    for (let i = 0; i < 5; i++) {
      fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(24, 64), rng.range(18, 42), rng.range(0, 3), [
        [0, rng.chance(0.5) ? 'rgba(255,170,150,0.08)' : 'rgba(20,2,5,0.16)'],
        [1, 'rgba(20,2,5,0)'],
      ]);
    }
    for (let i = 0; i < 1000; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(20,2,4,0.16)' : 'rgba(255,190,170,0.07)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 2), rng.range(1, 3));
    }
  }, { anisotropy: 8 });
}

export function makeCarpetNormal(): THREE.CanvasTexture {
  return makeNormalMapFromHeight(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(6511);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) {
        const x = rng.range(0, w);
        const y = rng.range(0, h);
        const len = rng.range(8, 40);
        const v = Math.round(rng.range(80, 210));
        ctx.strokeStyle = `rgba(${v},${v},${v},0.55)`;
        ctx.lineWidth = rng.range(0.7, 1.8);
        for (const oy of [-h, 0, h]) {
          ctx.beginPath();
          ctx.moveTo(x, y + oy);
          ctx.lineTo(x + rng.range(-1.5, 1.5), y + oy + len);
          ctx.stroke();
        }
      }
      for (let i = 0; i < 4; i++) {
        fillWrappedBlob(ctx, w, h, rng.range(0, w), rng.range(0, h), rng.range(20, 56), rng.range(14, 34), rng.range(0, 3), [
          [0, 'rgba(0,0,0,0.22)'],
          [1, 'rgba(0,0,0,0)'],
        ]);
      }
    },
    1.15,
  );
}

/** ガラスの大屋根用の汚れ・雨筋・霜・ガスケット（明るいほど透明、暗いほど汚れ） */
export function makeVaultGlassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(6201);
    // ベースは少し濁った青白（明るい = きれいなガラス）
    ctx.fillStyle = '#d7e3e6';
    ctx.fillRect(0, 0, w, h);
    // パネルごとの色むら・汚れ（主リブ 3 分割・中間リブ 6 分割）
    const cols = 6;
    const rows = 4;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const a = rng.range(0.03, 0.13);
        ctx.fillStyle = rng.chance(0.55) ? `rgba(92,126,145,${a})` : `rgba(255,244,220,${a * 0.7})`;
        ctx.fillRect((i * w) / cols, (j * h) / rows, w / cols, h / rows);
        if (rng.chance(0.35)) {
          ctx.fillStyle = `rgba(74,102,118,${rng.range(0.04, 0.12)})`;
          ctx.fillRect((i * w) / cols + rng.range(4, w / cols - 14), (j * h) / rows + rng.range(6, h / rows - 24), rng.range(8, 28), rng.range(8, 24));
        }
      }
    }
    // 雨筋（アーチに沿って流れる筋）と汚れ
    for (let k = 0; k < 90; k++) {
      const x = rng.range(0, w);
      const y0 = rng.range(-30, h);
      const len = rng.range(18, 110);
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      const a = rng.range(0.1, 0.32);
      g.addColorStop(0, 'rgba(62,86,100,0)');
      g.addColorStop(0.35, `rgba(62,86,100,${a})`);
      g.addColorStop(1, 'rgba(62,86,100,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = rng.range(0.7, 3.0);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + rng.range(-3, 3), y0 + len);
      ctx.stroke();
      // 左右の繰り返し端にも複製
      ctx.beginPath();
      ctx.moveTo(x + w, y0);
      ctx.lineTo(x + w + rng.range(-3, 3), y0 + len);
      ctx.stroke();
    }
    // パネル境界のガスケット（u 方向のリブ、v 方向のパーリン）
    ctx.fillStyle = 'rgba(50,68,76,0.34)';
    for (let i = 0; i <= 6; i++) {
      const u = (i / 6) * w;
      ctx.fillRect(u - 1.6, 0, 3.2, h);
      ctx.fillRect(u - 1.6 + w, 0, 3.2, h);
    }
    for (const frac of [0, 0.09, 0.17, 0.25, 0.335, 0.5, 0.665, 0.75, 0.83, 0.91, 1]) {
      ctx.fillRect(0, frac * h - 1.4, w, 2.8);
    }
    // ガスケットの両脇の明るい縁（反射）と汚れ
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i <= 6; i++) ctx.fillRect((i / 6) * w + 2.2, 0, 1.2, h);
    // 下端（軒）の霜・雪の白い縁
    for (const [y0, y1] of [[0, h * 0.14], [h, h * 0.86]] as [number, number][]) {
      const frost = ctx.createLinearGradient(0, y0, 0, y1);
      frost.addColorStop(0, 'rgba(240,247,255,0.75)');
      frost.addColorStop(0.35, 'rgba(236,246,255,0.28)');
      frost.addColorStop(1, 'rgba(236,246,255,0)');
      ctx.fillStyle = frost;
      ctx.fillRect(0, Math.min(y0, y1), w, h * 0.14);
    }
    // 水面のような明るい照り返しの粒（霜・飛沫）
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rng.chance(0.75) ? `rgba(255,255,255,${rng.range(0.06, 0.22)})` : `rgba(30,48,58,${rng.range(0.08, 0.2)})`;
      const sz = rng.range(1, 3.2);
      ctx.fillRect(rng.range(0, w), rng.range(0, h), sz, sz * rng.range(0.5, 1.5));
    }
    // ホコリ・鳥のふん風の小さな染み
    for (let i = 0; i < 55; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(2, 8);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, 'rgba(58,70,74,0.22)');
      g.addColorStop(1, 'rgba(58,70,74,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr, rr * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * R8.13: サッポロ本社ビル用の赤褐色レンガ＋小さい正方形窓のファサード（512×512・横方向にタイル可能）。
 * 上端に白いペントハウス帯、その下に5段の小さい窓、下端に暗い1階の開口を描く。
 * 実在ロゴ・文字・写真は使っていない。
 */
export function makeHeadquartersFacadeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(8121);
      // 赤褐色レンガの壁（横方向にタイルできるよう 16px 幅のレンガを敷き詰める）
      ctx.fillStyle = '#5d3527';
      ctx.fillRect(0, 0, w, h);
      const brickW = 16;
      const brickH = 6;
      const palette = ['#6c3b2b', '#76432f', '#633526', '#7d4935', '#5d3325', '#72402e'];
      for (let r = 0; r * brickH < h; r++) {
        const y = r * brickH;
        const off = (r % 2) * (brickW / 2);
        for (let c = -1; c <= w / brickW + 1; c++) {
          const x = c * brickW + off;
          ctx.fillStyle = rng.pick(palette);
          ctx.fillRect(x + 1, y + 1, brickW - 2, brickH - 2);
          ctx.fillStyle = 'rgba(255,225,200,0.05)';
          ctx.fillRect(x + 1, y + 1, brickW - 2, 1.5);
          ctx.fillStyle = 'rgba(24,12,8,0.16)';
          ctx.fillRect(x + 1, y + brickH - 3, brickW - 2, 1.5);
        }
        ctx.fillStyle = 'rgba(38,23,17,0.55)';
        ctx.fillRect(0, y, w, 1.2);
      }
      // 壁全体の暖色グラデーション（夜の街灯に照らされたような陰影）
      const wallShade = ctx.createLinearGradient(0, 0, 0, h);
      wallShade.addColorStop(0, 'rgba(255,210,170,0.06)');
      wallShade.addColorStop(0.55, 'rgba(20,10,6,0.02)');
      wallShade.addColorStop(1, 'rgba(12,8,6,0.24)');
      ctx.fillStyle = wallShade;
      ctx.fillRect(0, 0, w, h);

      // 最上階の白いペントハウス帯
      ctx.fillStyle = '#e8dfcd';
      ctx.fillRect(0, 0, w, 62);
      ctx.fillStyle = 'rgba(255,250,238,0.55)';
      ctx.fillRect(0, 0, w, 9);
      ctx.fillStyle = 'rgba(98,78,52,0.35)';
      ctx.fillRect(0, 9, w, 3);
      ctx.fillStyle = 'rgba(98,78,52,0.28)';
      ctx.fillRect(0, 58, w, 4);
      // 白い帯の横長の窓（半分ほどを淡い寒色の明かりにする）
      const stripY = 20;
      const stripH = 27;
      const segments = 8;
      const segW = w / segments;
      for (let i = 0; i < segments; i++) {
        const x = i * segW + 9;
        const g = ctx.createLinearGradient(0, stripY, 0, stripY + stripH);
        const lit = i % 3 === 0 || i === 5;
        if (lit) {
          g.addColorStop(0, '#c9d6e2');
          g.addColorStop(1, '#8497a8');
        } else {
          g.addColorStop(0, '#40556a');
          g.addColorStop(0.55, '#2c3d4e');
          g.addColorStop(1, '#1d2a36');
        }
        ctx.fillStyle = g;
        ctx.fillRect(x, stripY, segW - 18, stripH);
        ctx.strokeStyle = 'rgba(46,36,24,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, stripY, segW - 18, stripH);
        ctx.fillStyle = 'rgba(232,223,205,0.5)';
        ctx.fillRect(x + (segW - 18) * 0.5 - 1, stripY, 2, stripH);
      }

      // 2〜6階（5段）の小さい正方形に近い窓
      const rows = 5;
      const cols = 10;
      const topStart = 72;
      const rowH = 74;
      const bayW = w / cols;
      for (let r = 0; r < rows; r++) {
        const yTop = topStart + r * rowH;
        // 階の石の帯（ピンクがかった薄い石の目地）
        ctx.fillStyle = 'rgba(196,171,148,0.62)';
        ctx.fillRect(0, yTop - 5, w, 4);
        ctx.fillStyle = 'rgba(30,16,10,0.34)';
        ctx.fillRect(0, yTop - 1, w, 2.5);
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5) * bayW;
          const ww = 30;
          const wh = 39;
          const x = Math.round(cx - ww / 2);
          const y = yTop + 17;
          // 石の窓枠（少し盛り上がった枠）
          ctx.fillStyle = '#c4ad94';
          ctx.fillRect(x - 5, y - 5, ww + 10, wh + 10);
          ctx.fillStyle = 'rgba(255,242,220,0.42)';
          ctx.fillRect(x - 5, y - 5, ww + 10, 2);
          ctx.fillStyle = 'rgba(40,22,14,0.5)';
          ctx.fillRect(x - 5, y + wh + 3, ww + 10, 3);
          // 少し彫り込んだ暗いガラス
          const lit = rng.chance(r >= 3 ? 0.2 : 0.27);
          const g = ctx.createLinearGradient(0, y, 0, y + wh);
          if (lit) {
            const warm = rng.chance(0.68);
            g.addColorStop(0, warm ? '#ffe0a8' : '#dfe8f0');
            g.addColorStop(0.55, warm ? '#d9a25f' : '#a9bac8');
            g.addColorStop(1, warm ? '#7a4c26' : '#5b6e80');
          } else {
            g.addColorStop(0, rng.chance(0.4) ? '#455b70' : '#354a5e');
            g.addColorStop(0.5, '#233545');
            g.addColorStop(1, '#16222e');
          }
          ctx.fillStyle = '#211510';
          ctx.fillRect(x - 2, y - 2, ww + 4, wh + 4);
          ctx.fillStyle = g;
          ctx.fillRect(x, y, ww, wh);
          // ガラスの映り込み
          ctx.fillStyle = lit ? 'rgba(255,248,224,0.18)' : 'rgba(150,185,220,0.14)';
          ctx.beginPath();
          ctx.moveTo(x + 3, y + wh);
          ctx.lineTo(x + ww * 0.52, y);
          ctx.lineTo(x + ww * 0.78, y);
          ctx.lineTo(x + ww * 0.36, y + wh);
          ctx.closePath();
          ctx.fill();
          // 十字の桟（正方形窓に小さなリズムを付ける）
          ctx.strokeStyle = lit ? 'rgba(76,50,28,0.55)' : 'rgba(120,140,162,0.32)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + ww * 0.5, y);
          ctx.lineTo(x + ww * 0.5, y + wh);
          ctx.moveTo(x, y + wh * 0.48);
          ctx.lineTo(x + ww, y + wh * 0.48);
          ctx.stroke();
          // 室内の影（カーテン／人影風）
          if (lit && rng.chance(0.35)) {
            ctx.fillStyle = 'rgba(66,40,20,0.24)';
            ctx.fillRect(x + 2, y + 2, ww * 0.34, wh - 4);
          }
        }
      }

      // 1階（下層）の暗い開口帯（玄関・店先・ロビー）
      const groundY = topStart + rows * rowH; // 442
      ctx.fillStyle = '#b09a82';
      ctx.fillRect(0, groundY, w, 9);
      ctx.fillStyle = 'rgba(28,16,10,0.42)';
      ctx.fillRect(0, groundY + 9, w, 3);
      ctx.fillStyle = '#261d18';
      ctx.fillRect(0, groundY + 12, w, h - groundY - 12);
      const gCols = 8;
      const gW = w / gCols;
      for (let i = 0; i < gCols; i++) {
        const x = i * gW + 10;
        const gw = gW - 20;
        const gy = groundY + 24;
        const gh = h - gy - 7;
        const g = ctx.createLinearGradient(0, gy, 0, gy + gh);
        if (i % 3 === 1) {
          g.addColorStop(0, '#f3c780');
          g.addColorStop(0.55, '#b57b42');
          g.addColorStop(1, '#5b3a22');
        } else {
          g.addColorStop(0, '#31475a');
          g.addColorStop(0.55, '#1d2c3a');
          g.addColorStop(1, '#111b25');
        }
        ctx.fillStyle = '#3e2f24';
        ctx.fillRect(x - 5, gy - 5, gw + 10, gh + 7);
        ctx.fillStyle = g;
        ctx.fillRect(x, gy, gw, gh);
        ctx.fillStyle = 'rgba(22,15,12,0.55)';
        ctx.fillRect(x + gw * 0.5 - 2, gy, 4, gh);
        // 石の付柱
        ctx.fillStyle = '#a98f76';
        ctx.fillRect(i * gW + 1, groundY + 14, 9, h - groundY - 14);
        ctx.fillStyle = 'rgba(255,240,218,0.18)';
        ctx.fillRect(i * gW + 1, groundY + 14, 3, h - groundY - 14);
      }
      // 壁面下部の照り返し
      const foot = ctx.createLinearGradient(0, h - 46, 0, h);
      foot.addColorStop(0, 'rgba(255,190,120,0)');
      foot.addColorStop(1, 'rgba(255,196,132,0.14)');
      ctx.fillStyle = foot;
      ctx.fillRect(0, h - 46, w, 46);
    },
    { repeatX: 1, repeatY: 1, anisotropy: 4 },
  );
}

/**
 * R8.19: センタープラザのローズ石＋店先ファサード（1024×512）。
 * 横 12m で 4 ベイ、縦は建物の B1〜屋根上端（17.4m）を 1 枚で表す。
 * v=0 が下端（B1 地下）、v=1 が上端。地上 G は下から 4.8/17.4 付近に来る。
 */
export function makeCenterPlazaFacadeTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(1024, 512, (ctx, w, h) => {
    const rng = createRng(1941);
    // ローズ石のベース
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#d8a392');
    base.addColorStop(0.55, '#cb8d7f');
    base.addColorStop(1, '#b9786c');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 石積みの目地と色むら
    const course = 26;
    for (let r = 0; r < Math.ceil(h / course); r++) {
      const y0 = r * course;
      for (let x = -((r % 2) * 32); x < w; x += 64) {
        const xx = Math.max(0, x);
        const x1 = Math.min(w, x + 64);
        if (x1 <= xx) continue;
        if (rng.chance(0.38)) {
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,236,224,0.055)' : 'rgba(74,34,28,0.06)';
          ctx.fillRect(xx, y0, x1 - xx, course);
        }
      }
      ctx.strokeStyle = 'rgba(72,34,28,0.20)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 0.5);
      ctx.lineTo(w, y0 + 0.5);
      ctx.stroke();
      for (let x = (r % 2) * 32; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y0);
        ctx.lineTo(x + 0.5, y0 + course);
        ctx.stroke();
      }
    }
    // 最上部のクリーム石コーニス
    ctx.fillStyle = '#eadcc2';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillStyle = 'rgba(40,24,18,0.34)';
    ctx.fillRect(0, 26, w, 5);
    // コーニス下のデンティル
    ctx.fillStyle = '#d9c5a7';
    for (let x = 0; x < w; x += 24) ctx.fillRect(x + 4, 31, 14, 8);

    const bayW = w / 4;
    // 各ベイの上階窓・日除け・1 階ガラス店先
    for (let b = 0; b < 4; b++) {
      const x0 = b * bayW;
      // 付柱（ベイ境界の左右に半ぶんずつ）
      const drawPilaster = (px: number) => {
        const g = ctx.createLinearGradient(px - 11, 0, px + 11, 0);
        g.addColorStop(0, 'rgba(255,235,220,0.20)');
        g.addColorStop(0.45, 'rgba(255,235,220,0.04)');
        g.addColorStop(1, 'rgba(60,26,20,0.20)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 11, 40, 22, h - 52);
        ctx.fillStyle = '#e8d6bd';
        ctx.fillRect(px - 15, 36, 30, 14);
        ctx.fillRect(px - 15, h - 34, 30, 12);
      };
      // ベイ境界は 0,256,512,768,1024。端は半分ずつ描いてシームレスにする
      if (b === 0) {
        drawPilaster(8);
        drawPilaster(w - 8);
      }
      drawPilaster(x0 + bayW);

      // 上階窓（クリーム石の窓枠・暖色または落ち着いたガラス）
      const wx = x0 + 58;
      const wy = 66;
      const ww = 140;
      const wh = 132;
      ctx.fillStyle = 'rgba(52,24,20,0.30)';
      ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
      const lit = rng.chance(0.72);
      const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
      if (lit) {
        wg.addColorStop(0, '#ffe7bf');
        wg.addColorStop(0.55, '#f4c58f');
        wg.addColorStop(1, '#c98a55');
      } else {
        wg.addColorStop(0, '#4a5566');
        wg.addColorStop(1, '#232b39');
      }
      ctx.fillStyle = wg;
      ctx.fillRect(wx, wy, ww, wh);
      if (lit) {
        // 室内の棚・人影・カーテンの抽象
        ctx.fillStyle = 'rgba(120,70,38,0.28)';
        ctx.fillRect(wx + 8, wy + wh * 0.62, ww - 16, 6);
        ctx.fillRect(wx + rng.range(12, 50), wy + wh * 0.4, rng.range(22, 40), wh * 0.4);
        ctx.fillStyle = 'rgba(255,248,226,0.22)';
        ctx.fillRect(wx + ww * 0.58, wy + 8, 10, wh - 16);
      }
      // ガラスの映り込み
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(wx + 14, wy);
      ctx.lineTo(wx + 46, wy);
      ctx.lineTo(wx + 8, wy + wh);
      ctx.lineTo(wx - 24, wy + wh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 木枠の十字
      ctx.fillStyle = '#4a3224';
      ctx.fillRect(wx + ww / 2 - 3.5, wy, 7, wh);
      ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
      // 窓枠のクリーム石
      ctx.strokeStyle = '#ecd9c0';
      ctx.lineWidth = 9;
      ctx.strokeRect(wx - 4.5, wy - 4.5, ww + 9, wh + 9);
      ctx.fillStyle = '#e6d1b4';
      ctx.fillRect(wx - 13, wy + wh + 5, ww + 26, 10);
      ctx.fillStyle = 'rgba(45,22,18,0.28)';
      ctx.fillRect(wx - 13, wy + wh + 15, ww + 26, 4);

      // 階間のクリーム石帯
      ctx.fillStyle = '#e9d3b8';
      ctx.fillRect(0, 220, w, 28);
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(0, 220, w, 4);
      ctx.fillStyle = 'rgba(45,22,18,0.28)';
      ctx.fillRect(0, 244, w, 4);

      // 深緑の日除け（ベイごとにゆるい台形と垂れ飾り）
      const ax0 = x0 + 22;
      const ax1 = x0 + bayW - 22;
      const ag = ctx.createLinearGradient(0, 250, 0, 306);
      ag.addColorStop(0, '#2c7561');
      ag.addColorStop(1, '#16493c');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(ax0 + 8, 250);
      ctx.lineTo(ax1 - 8, 250);
      ctx.lineTo(ax1, 292);
      ctx.lineTo(ax0, 292);
      ctx.closePath();
      ctx.fill();
      // 布の筋
      ctx.strokeStyle = 'rgba(10,30,25,0.35)';
      ctx.lineWidth = 1.5;
      for (let x = ax0 + 18; x < ax1; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 250);
        ctx.lineTo(x + (x - x0 - bayW / 2) * 0.02, 292);
        ctx.stroke();
      }
      // 垂れ飾り（スカラップ）
      ctx.fillStyle = '#1a5244';
      for (let x = ax0; x < ax1 - 6; x += 22) {
        ctx.beginPath();
        ctx.arc(x + 11, 294, 12, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(ax0, 304, ax1 - ax0, 5);

      // 1 階の大きなガラス店先（下層。地上 G より上が見える）
      const gx = x0 + 34;
      const gy = 320;
      const gw = bayW - 68;
      const gh = 160;
      ctx.fillStyle = 'rgba(44,20,16,0.35)';
      ctx.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
      const shopGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      shopGrad.addColorStop(0, '#ffe7bd');
      shopGrad.addColorStop(0.55, '#efbf88');
      shopGrad.addColorStop(1, '#b97c4d');
      ctx.fillStyle = shopGrad;
      ctx.fillRect(gx, gy, gw, gh);
      // 店内の棚・商品・カウンターの抽象
      ctx.fillStyle = 'rgba(84,46,24,0.34)';
      ctx.fillRect(gx + 6, gy + gh * 0.68, gw - 12, 5);
      ctx.fillRect(gx + 6, gy + gh * 0.84, gw - 12, 5);
      const goods = ['#9c3a30', '#d8a545', '#3d7358', '#e8dcc0', '#5a7898'];
      for (let k = 0; k < 8; k++) {
        const px = gx + 14 + rng.range(0, gw - 28);
        const py = gy + gh * (rng.chance(0.5) ? 0.60 : 0.78);
        ctx.fillStyle = goods[Math.floor(rng.range(0, goods.length))];
        ctx.fillRect(px, py - rng.range(10, 24), rng.range(6, 14), rng.range(14, 26));
      }
      // 人影風のシルエット
      ctx.fillStyle = 'rgba(48,28,20,0.25)';
      if (rng.chance(0.8)) {
        const sx = gx + rng.range(20, gw - 30);
        ctx.beginPath();
        ctx.ellipse(sx, gy + gh * 0.6, 7, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(sx - 8, gy + gh * 0.64, 16, gh * 0.28);
      }
      // ガラスの映り込み
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, gw, gh);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (const off of [0.16, 0.32, 0.72]) {
        ctx.beginPath();
        ctx.moveTo(gx + gw * off, gy);
        ctx.lineTo(gx + gw * off + 26, gy);
        ctx.lineTo(gx + gw * off - 10, gy + gh);
        ctx.lineTo(gx + gw * off - 36, gy + gh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // 濃色の建具枠（外枠・縦桟・横桟）
      ctx.strokeStyle = '#3c2a20';
      ctx.lineWidth = 9;
      ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = '#3c2a20';
      ctx.fillRect(gx + gw / 2 - 4, gy, 8, gh);
      ctx.fillRect(gx, gy + gh * 0.3, gw, 7);
      ctx.fillStyle = '#b98f4b';
      ctx.fillRect(gx + gw / 2 - 14, gy + gh * 0.55, 5, gh * 0.22);
      ctx.fillRect(gx + gw / 2 + 9, gy + gh * 0.55, 5, gh * 0.22);
    }
    // 底部の台座（B1 より下に見える部分）
    ctx.fillStyle = '#9a6257';
    ctx.fillRect(0, 486, w, 26);
    ctx.fillStyle = 'rgba(255,235,220,0.18)';
    ctx.fillRect(0, 486, w, 4);
    // 冬の薄い汚れ・霜
    for (let i = 0; i < 10; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(30, h - 20);
      const rr = rng.range(30, 90);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(255,245,235,0.06)' : 'rgba(60,30,24,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.19: グラススクエアの明るい石＋大ガラスのファサード（512×512。横 12m で 4 ベイ、縦は 1 枚） */
export function makeGlassSquareFacadeTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(1942);
    // 淡いクリーム石のベース
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#e7dcc8');
    base.addColorStop(0.55, '#dccfba');
    base.addColorStop(1, '#c9bca6');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 石積みの目地（細かめ）
    for (let y = 0; y < h; y += 32) {
      ctx.strokeStyle = 'rgba(90,72,54,0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    // 上部のコーニスとクレリオストリー風の小窓帯
    ctx.fillStyle = '#f0e7d5';
    ctx.fillRect(0, 0, w, 22);
    ctx.fillStyle = 'rgba(80,60,40,0.24)';
    ctx.fillRect(0, 22, w, 4);
    ctx.fillStyle = '#cfc2ab';
    ctx.fillRect(0, 26, w, 82);
    for (let b = 0; b < 4; b++) {
      const x = b * 128 + 42;
      ctx.fillStyle = rng.chance(0.65) ? '#ffe3b5' : '#3a4452';
      ctx.fillRect(x, 42, 44, 48);
      ctx.strokeStyle = '#a9977e';
      ctx.lineWidth = 5;
      ctx.strokeRect(x - 2.5, 42 - 2.5, 49, 53);
      ctx.fillStyle = 'rgba(40,28,20,0.4)';
      ctx.fillRect(x + 20, 42, 4, 48);
      ctx.fillRect(x, 64, 44, 4);
    }
    // 下部の大きなガラス（白い細枠・暖色の室内）
    const gy = 146;
    const gh = 316;
    for (let b = 0; b < 4; b++) {
      const gx = b * 128 + 20;
      const gw = 88;
      ctx.fillStyle = 'rgba(60,44,30,0.3)';
      ctx.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);
      const g = ctx.createLinearGradient(0, gy, 0, gy + gh);
      g.addColorStop(0, '#fff0cf');
      g.addColorStop(0.5, '#f3cc97');
      g.addColorStop(1, '#c0915c');
      ctx.fillStyle = g;
      ctx.fillRect(gx, gy, gw, gh);
      // 室内の植栽・人影・家具の抽象
      ctx.fillStyle = 'rgba(58,92,64,0.42)';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(gx + rng.range(10, gw - 10), gy + gh * rng.range(0.55, 0.8), rng.range(8, 16), rng.range(12, 24), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(50,30,20,0.25)';
      ctx.fillRect(gx + gw * rng.range(0.2, 0.6), gy + gh * 0.68, rng.range(10, 18), gh * 0.26);
      // ガラスの映り込み
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, gw, gh);
      ctx.clip();
      ctx.fillStyle = 'rgba(235,248,255,0.18)';
      for (const off of [0.2, 0.52, 0.82]) {
        ctx.beginPath();
        ctx.moveTo(gx + gw * off, gy);
        ctx.lineTo(gx + gw * off + 16, gy);
        ctx.lineTo(gx + gw * off - 18, gy + gh);
        ctx.lineTo(gx + gw * off - 34, gy + gh);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // 白い細枠
      ctx.strokeStyle = '#f3ede2';
      ctx.lineWidth = 7;
      ctx.strokeRect(gx, gy, gw, gh);
      ctx.fillStyle = '#f3ede2';
      ctx.fillRect(gx + gw / 2 - 2.5, gy, 5, gh);
      for (const f of [0.33, 0.66]) ctx.fillRect(gx, gy + gh * f, gw, 4);
    }
    // 下部の台座
    ctx.fillStyle = '#b3a58e';
    ctx.fillRect(0, 474, w, 38);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(0, 474, w, 4);
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.19: ローズ石のタイル（512×512。6×6 の目地入り。シネマ入口や壁パネル用） */
export function makeRoseTileTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(1943);
    const n = 6;
    const ts = w / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = c * ts;
        const y = r * ts;
        const shade = rng.range(-8, 8);
        const rr = Math.max(0, Math.min(255, 208 + shade));
        const gg = Math.max(0, Math.min(255, 158 + shade * 0.7));
        const bb = Math.max(0, Math.min(255, 144 + shade * 0.7));
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(x, y, ts, ts);
        // 石の微妙な筋・むら
        const g = ctx.createLinearGradient(x, y, x + ts, y + ts);
        g.addColorStop(0, 'rgba(255,240,230,0.16)');
        g.addColorStop(0.5, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(90,45,36,0.14)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, ts, ts);
        if (rng.chance(0.5)) {
          ctx.strokeStyle = 'rgba(120,72,60,0.16)';
          ctx.lineWidth = rng.range(0.8, 1.6);
          ctx.beginPath();
          ctx.moveTo(x + rng.range(6, ts * 0.4), y + rng.range(8, ts - 8));
          ctx.lineTo(x + rng.range(ts * 0.6, ts - 6), y + rng.range(8, ts - 8));
          ctx.stroke();
        }
        // 目地と面取り
        ctx.strokeStyle = 'rgba(88,50,42,0.45)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, ts - 3, ts - 3);
        ctx.fillStyle = 'rgba(255,244,234,0.24)';
        ctx.fillRect(x + 4, y + 4, ts - 8, 3);
        ctx.fillStyle = 'rgba(70,36,28,0.18)';
        ctx.fillRect(x + 4, y + ts - 7, ts - 8, 3);
      }
    }
    // 冬の薄い霜
    for (let i = 0; i < 6; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(20, 60);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, 'rgba(230,240,250,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.29: 写真美術館の外観（花崗岩の腰壁＋青灰の金属・ガラスパネル＋折り畳みファセット） */
export function makeMuseumPanelFacadeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(8282);
      // 上部：青灰の金属・ガラスパネル
      const upperH = 382;
      const g = ctx.createLinearGradient(0, 0, 0, upperH);
      g.addColorStop(0, '#9cafba');
      g.addColorStop(0.55, '#7f949f');
      g.addColorStop(1, '#687c88');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, upperH);
      const cols = 6;
      const rows = 4;
      const cw = w / cols;
      const rh = upperH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          const shade = rng.range(-10, 10);
          const rr = Math.max(0, Math.min(255, 150 + shade));
          const gg = Math.max(0, Math.min(255, 171 + shade));
          const bb = Math.max(0, Math.min(255, 184 + shade));
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
          // 折り畳み・ダイヤモンド状のファセット（三角のハイライトと影）
          const facetType = (r * cols + c) % 5;
          ctx.fillStyle = 'rgba(236,246,250,0.18)';
          ctx.beginPath();
          ctx.moveTo(x + 2, y + 2);
          ctx.lineTo(x + cw - 2, y + 2);
          ctx.lineTo(x + cw - 2, y + rh * 0.52);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(30,52,66,0.14)';
          ctx.beginPath();
          ctx.moveTo(x + 2, y + rh - 2);
          ctx.lineTo(x + cw - 2, y + rh - 2);
          ctx.lineTo(x + 2, y + rh * 0.45);
          ctx.closePath();
          ctx.fill();
          if (facetType === 1) {
            ctx.fillStyle = 'rgba(240,246,248,0.22)';
            ctx.beginPath();
            ctx.moveTo(x + 2, y + 2);
            ctx.lineTo(x + cw * 0.56, y + 2);
            ctx.lineTo(x + 2, y + rh * 0.78);
            ctx.closePath();
            ctx.fill();
          } else if (facetType === 3) {
            ctx.fillStyle = 'rgba(226,242,248,0.25)';
            ctx.beginPath();
            ctx.moveTo(x + cw - 2, y + 2);
            ctx.lineTo(x + cw - 2, y + rh * 0.82);
            ctx.lineTo(x + cw * 0.42, y + 2);
            ctx.closePath();
            ctx.fill();
          }
          // 一部はガラス窓（暖色・寒色の控えめな灯り）
          if (facetType === 2 && rng.chance(0.62)) {
            ctx.fillStyle = rng.chance(0.35) ? 'rgba(255,228,176,0.62)' : 'rgba(202,225,238,0.52)';
            ctx.fillRect(x + cw * 0.22, y + rh * 0.22, cw * 0.56, rh * 0.58);
            ctx.strokeStyle = 'rgba(34,53,64,0.75)';
            ctx.lineWidth = 3;
            ctx.strokeRect(x + cw * 0.22, y + rh * 0.22, cw * 0.56, rh * 0.58);
            ctx.beginPath();
            ctx.moveTo(x + cw * 0.5, y + rh * 0.22);
            ctx.lineTo(x + cw * 0.5, y + rh * 0.8);
            ctx.stroke();
          }
          // パネルの目地と小口のハイライト
          ctx.strokeStyle = 'rgba(37,54,64,0.78)';
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x + 4, y + 4, cw - 8, 2);
          ctx.fillStyle = 'rgba(20,35,45,0.15)';
          ctx.fillRect(x + 4, y + rh - 6, cw - 8, 2);
        }
      }
      // 下部：淡いピンク花崗岩の腰壁（大判の石パネル）
      const baseY = upperH;
      const baseH = h - baseY;
      ctx.fillStyle = '#c9ada0';
      ctx.fillRect(0, baseY, w, baseH);
      const baseCols = 4;
      const baseRows = 2;
      const bw = w / baseCols;
      const bh = baseH / baseRows;
      for (let r = 0; r < baseRows; r++) {
        for (let c = 0; c < baseCols; c++) {
          const x = c * bw;
          const y = baseY + r * bh;
          const shade = rng.range(-9, 9);
          ctx.fillStyle = `rgb(${Math.max(0, 201 + shade)},${Math.max(0, 173 + shade)},${Math.max(0, 160 + shade)})`;
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          // 石の細かい粒・雲状のむら
          for (let k = 0; k < 7; k++) {
            const sx = x + rng.range(8, bw - 8);
            const sy = y + rng.range(8, bh - 8);
            const rr = rng.range(8, 26);
            const rg = ctx.createRadialGradient(sx, sy, 1, sx, sy, rr);
            rg.addColorStop(0, rng.chance(0.5) ? 'rgba(255,235,225,0.16)' : 'rgba(110,82,72,0.14)');
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = rg;
            ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
          }
          ctx.strokeStyle = 'rgba(111,82,73,0.6)';
          ctx.lineWidth = 4;
          ctx.strokeRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
          ctx.fillStyle = 'rgba(255,244,236,0.24)';
          ctx.fillRect(x + 4, y + 4, bw - 8, 3);
          ctx.fillStyle = 'rgba(88,58,50,0.18)';
          ctx.fillRect(x + 4, y + bh - 7, bw - 8, 3);
        }
      }
      // 腰壁と上部の間の影の帯
      ctx.fillStyle = 'rgba(20,26,30,0.55)';
      ctx.fillRect(0, baseY - 6, w, 8);
      // 冬の薄い霜
      for (let i = 0; i < 5; i++) {
        const cx = rng.range(0, w);
        const cy = rng.range(0, h);
        const rr = rng.range(30, 70);
        const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
        rg.addColorStop(0, 'rgba(232,242,250,0.12)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
    },
    { anisotropy: 8 },
  );
}

/** R8.19: 写真美術館の縦長サイン（128×512、創作の「PHOTO MUSEUM」縦組み） */
export function makeMuseumVerticalSignTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    128,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#1b2428';
      ctx.fillRect(0, 0, w, h);
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, 'rgba(255,255,255,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0.25)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // 青緑の外枠
      ctx.strokeStyle = '#2f8078';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.strokeStyle = 'rgba(47,128,120,0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(13, 13, w - 26, h - 26);
      // 縦組みの英字（PHOTO / MUSEUM）
      const drawVertical = (word: string, startY: number, step: number) => {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = "700 44px Georgia, 'Times New Roman', serif";
        ctx.fillStyle = '#f4eedf';
        for (let i = 0; i < word.length; i++) {
          ctx.fillText(word[i], w / 2, startY + i * step);
        }
      };
      drawVertical('PHOTO', 64, 42);
      // 区切りの真鍮ラインと小さな粋なアクセント
      ctx.fillStyle = '#d8b77c';
      ctx.fillRect(30, 260, w - 60, 4);
      ctx.fillStyle = '#b3483d';
      ctx.fillRect(36, 272, w - 72, 8);
      drawVertical('MUSEUM', 304, 36);
      // 下端の小さなサイン
      ctx.fillStyle = '#9fc0d4';
      ctx.font = "500 15px 'Hiragino Kaku Gothic ProN','Yu Gothic',system-ui,sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('写真美術館', w / 2, 486);
    },
    { wrap: false, anisotropy: 8 },
  );
}

/** R8.19: シネマのロビーガラス（512×384、暖色のロビー・ポスター・ダウンライト・ガラスの映り込み） */
export function makeCinemaLobbyTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(
    512,
    384,
    (ctx, w, h) => {
      const rng = createRng(1944);
      // 暖色のロビー背景
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#4a3425');
      bg.addColorStop(0.35, '#8a5a38');
      bg.addColorStop(0.7, '#d39a5c');
      bg.addColorStop(1, '#8c5a36');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // 天井の帯とダウンライト
      ctx.fillStyle = '#2c1f17';
      ctx.fillRect(0, 0, w, 58);
      for (let i = 0; i < 6; i++) {
        const x = 44 + i * 82;
        const g = ctx.createRadialGradient(x, 34, 2, x, 34, 26);
        g.addColorStop(0, 'rgba(255,244,214,0.95)');
        g.addColorStop(0.4, 'rgba(255,214,140,0.45)');
        g.addColorStop(1, 'rgba(255,190,100,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, 34, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      // 奥の壁と暖色の額縁・カウンター
      ctx.fillStyle = '#6d4a30';
      ctx.fillRect(28, 76, w - 56, 214);
      ctx.fillStyle = '#3b2819';
      ctx.fillRect(28, 270, w - 56, 40);
      // ポスター（映画ポスター風の抽象・創作）
      const posters = [
        { x: 58, y: 100, w: 96, h: 138, c1: '#1f4f5a', c2: '#d8b471', accent: '#f3d9a4' },
        { x: 208, y: 92, w: 104, h: 150, c1: '#5a1f28', c2: '#e8c27b', accent: '#f5e2c0' },
        { x: 362, y: 100, w: 96, h: 138, c1: '#2c3c52', c2: '#cfa46c', accent: '#e9d2a6' },
      ];
      for (const p of posters) {
        ctx.fillStyle = '#221811';
        ctx.fillRect(p.x - 5, p.y - 5, p.w + 10, p.h + 10);
        const pg = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        pg.addColorStop(0, p.c1);
        pg.addColorStop(1, p.c2);
        ctx.fillStyle = pg;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        // 人物・太陽風の抽象
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(p.x + p.w * 0.68, p.y + p.h * 0.3, p.w * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(18,14,12,0.55)';
        ctx.fillRect(p.x + p.w * 0.3, p.y + p.h * 0.5, p.w * 0.26, p.h * 0.36);
        ctx.fillStyle = 'rgba(255,245,225,0.85)';
        ctx.fillRect(p.x + 8, p.y + p.h - 28, p.w * 0.72, 5);
        ctx.fillRect(p.x + 8, p.y + p.h - 18, p.w * 0.5, 4);
      }
      // カウンターと暖色のランプ
      ctx.fillStyle = '#c98b4a';
      ctx.fillRect(150, 214, 210, 50);
      ctx.fillStyle = '#3f2a1c';
      ctx.fillRect(150, 214, 210, 8);
      ctx.fillStyle = 'rgba(255,240,205,0.8)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(184 + i * 36, 204, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // 人影
      ctx.fillStyle = 'rgba(30,20,14,0.55)';
      for (const [x, hh] of [[120, 92], [410, 84]] as [number, number][]) {
        ctx.beginPath();
        ctx.arc(x, 300 - hh, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 12, 300 - hh + 10, 24, hh);
      }
      // 床の照り返し
      const fl = ctx.createLinearGradient(0, 306, 0, h);
      fl.addColorStop(0, 'rgba(255,213,150,0.6)');
      fl.addColorStop(0.4, 'rgba(200,140,80,0.32)');
      fl.addColorStop(1, 'rgba(70,44,28,0.5)');
      ctx.fillStyle = fl;
      ctx.fillRect(0, 306, w, h - 306);
      ctx.fillStyle = 'rgba(40,28,20,0.35)';
      ctx.fillRect(0, 306, w, 3);
      // ガラスの映り込み（斜めの淡い帯）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const off of [0.12, 0.4, 0.72]) {
        ctx.fillStyle = 'rgba(225,240,255,0.10)';
        ctx.beginPath();
        ctx.moveTo(w * off, 0);
        ctx.lineTo(w * off + 46, 0);
        ctx.lineTo(w * off - 18, h);
        ctx.lineTo(w * off - 64, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // ガラスの縁（濃色）
      ctx.strokeStyle = '#2a1d15';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      // 雪・霜の薄い汚れ
      for (let i = 0; i < 5; i++) {
        const cx = rng.range(0, w);
        const cy = rng.range(0, h);
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 50);
        g.addColorStop(0, 'rgba(230,240,250,0.06)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 50, cy - 50, 100, 100);
      }
    },
    { wrap: false, anisotropy: 8 },
  );
  return tex;
}

/** R8.19: 写真美術館の入口ロビー（512×384、明るい白〜淡い石のロビー・展示ポスター・ガラス扉の映り込み） */
export function makeMuseumLobbyTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    384,
    (ctx, w, h) => {
      const rng = createRng(1945);
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#cfd6d8');
      bg.addColorStop(0.4, '#e8e3d8');
      bg.addColorStop(0.75, '#d8cfbe');
      bg.addColorStop(1, '#9a9588');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // 天井の帯とダウンライト
      ctx.fillStyle = '#3a3f42';
      ctx.fillRect(0, 0, w, 52);
      for (let i = 0; i < 6; i++) {
        const x = 44 + i * 82;
        const g = ctx.createRadialGradient(x, 30, 2, x, 30, 24);
        g.addColorStop(0, 'rgba(255,252,238,0.95)');
        g.addColorStop(0.45, 'rgba(255,238,196,0.4)');
        g.addColorStop(1, 'rgba(255,220,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, 30, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      // 奥の壁と展示ポスター（青緑・黄土・赤の抽象）
      ctx.fillStyle = '#dcd5c6';
      ctx.fillRect(26, 70, w - 52, 218);
      ctx.fillStyle = 'rgba(80,70,55,0.25)';
      ctx.fillRect(26, 282, w - 52, 8);
      const posters = [
        { x: 54, y: 94, w: 92, h: 132, c1: '#1d5a5e', c2: '#9fc7b8', ac: '#f1e7cf' },
        { x: 200, y: 88, w: 104, h: 142, c1: '#6a3a2a', c2: '#e2b877', ac: '#f7ecd4' },
        { x: 358, y: 94, w: 92, h: 132, c1: '#324a67', c2: '#c7d5dd', ac: '#fff6e4' },
      ];
      for (const p of posters) {
        ctx.fillStyle = '#e9e2d5';
        ctx.fillRect(p.x - 6, p.y - 6, p.w + 12, p.h + 12);
        ctx.fillStyle = '#2a2824';
        ctx.fillRect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
        const pg = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
        pg.addColorStop(0, p.c1);
        pg.addColorStop(1, p.c2);
        ctx.fillStyle = pg;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        // 写真作品風の抽象的な図形
        ctx.fillStyle = p.ac;
        ctx.beginPath();
        ctx.arc(p.x + p.w * 0.5, p.y + p.h * 0.38, p.w * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,20,20,0.55)';
        ctx.fillRect(p.x + 8, p.y + p.h * 0.62, p.w - 16, 12);
        ctx.fillRect(p.x + 8, p.y + p.h * 0.76, p.w * 0.55, 5);
        ctx.fillStyle = p.ac;
        ctx.fillRect(p.x + 8, p.y + p.h - 18, p.w * 0.42, 5);
      }
      // 受付カウンターと係員の影
      ctx.fillStyle = '#d9d2c4';
      ctx.fillRect(190, 196, 150, 42);
      ctx.fillStyle = '#4a4640';
      ctx.fillRect(190, 196, 150, 6);
      ctx.fillStyle = 'rgba(30,30,28,0.55)';
      ctx.beginPath();
      ctx.arc(268, 196, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(256, 204, 24, 34);
      ctx.fillStyle = 'rgba(30,30,28,0.4)';
      ctx.beginPath();
      ctx.arc(140, 218, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(130, 226, 20, 26);
      // 床の照り返し
      const fl = ctx.createLinearGradient(0, 290, 0, h);
      fl.addColorStop(0, 'rgba(245,240,225,0.6)');
      fl.addColorStop(0.5, 'rgba(190,185,170,0.3)');
      fl.addColorStop(1, 'rgba(70,66,58,0.42)');
      ctx.fillStyle = fl;
      ctx.fillRect(0, 290, w, h - 290);
      // 床の淡い格子
      ctx.strokeStyle = 'rgba(90,82,68,0.18)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < w; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 290);
        ctx.lineTo(x - 16, h);
        ctx.stroke();
      }
      for (let y = 312; y < h; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // ガラスの映り込み
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const off of [0.14, 0.44, 0.74]) {
        ctx.fillStyle = 'rgba(235,245,255,0.10)';
        ctx.beginPath();
        ctx.moveTo(w * off, 0);
        ctx.lineTo(w * off + 44, 0);
        ctx.lineTo(w * off - 20, h);
        ctx.lineTo(w * off - 64, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // 濃色の建具枠（縦桟・横桟）
      ctx.strokeStyle = '#3b3d3f';
      ctx.lineWidth = 12;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#34383b';
      ctx.fillRect(w / 2 - 5, 0, 10, h);
      ctx.fillRect(0, 232, w, 8);
      // 薄い霜
      for (let i = 0; i < 5; i++) {
        const cx = rng.range(0, w);
        const cy = rng.range(0, h);
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 54);
        g.addColorStop(0, 'rgba(235,245,255,0.07)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 54, cy - 54, 108, 108);
      }
    },
    { wrap: false, anisotropy: 8 },
  );
}

/** R8.20: ガーデンプレイスタワー用の明るいグレー／青みガラス＋縦格子の専用ファサード（512×1024） */
export function makeTowerGlassFacadeTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 1024, (ctx, w, h) => {
    const rng = createRng(2020);
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#63798c');
    base.addColorStop(0.45, '#526879');
    base.addColorStop(1, '#3f5262');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const cols = 8;
    const rows = 24;
    const bayW = w / cols;
    const floorH = h / rows;
    for (let c = 0; c <= cols; c++) {
      const x = c * bayW;
      const pg = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
      pg.addColorStop(0, 'rgba(255,255,255,0.06)');
      pg.addColorStop(0.45, '#b8c4cf');
      pg.addColorStop(1, 'rgba(50,62,74,0.7)');
      ctx.fillStyle = pg;
      ctx.fillRect(x - 7, 0, 14, h);
      ctx.fillStyle = 'rgba(20,28,36,0.28)';
      ctx.fillRect(x + 7, 0, 3, h);
    }
    for (let r = 0; r < rows; r++) {
      const y0 = r * floorH;
      ctx.fillStyle = 'rgba(28,38,48,0.32)';
      ctx.fillRect(0, y0, w, floorH * 0.16);
      ctx.fillStyle = 'rgba(230,238,246,0.18)';
      ctx.fillRect(0, y0 + floorH * 0.16, w, 1.5);
      for (let c = 0; c < cols; c++) {
        const x0 = c * bayW + 9;
        const ww = bayW - 18;
        const y = y0 + floorH * 0.22;
        const hh = floorH * 0.68;
        const glass = ctx.createLinearGradient(x0, y, x0 + ww, y + hh);
        glass.addColorStop(0, '#3d5265');
        glass.addColorStop(0.5, '#4a6073');
        glass.addColorStop(1, '#2f4354');
        ctx.fillStyle = glass;
        ctx.fillRect(x0, y, ww, hh);
        if (rng.chance(0.27)) {
          const palette = ['#f2ead6', '#e8e1cf', '#ffdca6', '#d9e7f5', '#f7e4bf'];
          ctx.fillStyle = rng.pick(palette);
          ctx.fillRect(x0 + 2, y + 2, ww - 4, hh - 4);
          ctx.fillStyle = 'rgba(50,36,22,0.20)';
          ctx.fillRect(x0 + rng.range(2, ww * 0.5), y + 2, rng.range(6, ww * 0.3), hh - 4);
        } else if (rng.chance(0.45)) {
          ctx.fillStyle = 'rgba(170,205,235,0.14)';
          ctx.beginPath();
          ctx.moveTo(x0 + ww * 0.15, y + hh);
          ctx.lineTo(x0 + ww * 0.58, y);
          ctx.lineTo(x0 + ww * 0.78, y);
          ctx.lineTo(x0 + ww * 0.35, y + hh);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = 'rgba(18,26,34,0.72)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x0, y, ww, hh);
        ctx.fillStyle = 'rgba(18,26,34,0.62)';
        ctx.fillRect(x0 + ww * 0.5 - 0.9, y, 1.8, hh);
        ctx.fillRect(x0, y + hh * 0.48, ww, 1.6);
        ctx.fillStyle = 'rgba(235,242,248,0.08)';
        ctx.fillRect(x0, y, ww, 1.2);
      }
    }
    for (let i = 0; i < 8; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(30, 90);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(230,240,250,0.05)' : 'rgba(20,28,36,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.22: タワー1階ロビーの白い格子状スカイライト（512×512） */
export function makeLobbySkylightTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(2221);
    // 淡い空色〜白のガラス面
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#dbe6ee');
    base.addColorStop(0.45, '#e9f0f4');
    base.addColorStop(1, '#cfdde7');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // ガラス面の淡い雲・映り込み
    for (let i = 0; i < 12; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(30, 90);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(255,255,255,0.35)' : 'rgba(150,175,195,0.18)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
    // 白い格子枠（8×8）
    const n = 8;
    const s = w / n;
    for (let i = 0; i <= n; i++) {
      const x = i * s;
      ctx.fillStyle = '#f4f7f9';
      ctx.fillRect(x - 6, 0, 12, h);
      ctx.fillStyle = 'rgba(108,124,138,0.45)';
      ctx.fillRect(x + 6, 0, 3, h);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(x - 6, 0, 2, h);
    }
    for (let j = 0; j <= n; j++) {
      const y = j * s;
      ctx.fillStyle = '#f4f7f9';
      ctx.fillRect(0, y - 6, w, 12);
      ctx.fillStyle = 'rgba(108,124,138,0.45)';
      ctx.fillRect(0, y + 6, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(0, y - 6, w, 2);
    }
    // ガラス面の斜めの映り込み
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const off of [0.1, 0.42, 0.74]) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(w * off, 0);
      ctx.lineTo(w * off + 42, 0);
      ctx.lineTo(w * off - 30, h);
      ctx.lineTo(w * off - 72, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.22: タワー基壇の屋外モザイクタイル（赤・グレー・ベージュの小タイル／512×512） */
export function makeLobbyMosaicTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(2222);
    const n = 16;
    const ts = w / n;
    const pal = ['#a85a4b', '#b86b55', '#c19172', '#928d86', '#77726b', '#d9c8b1', '#cbb69e', '#9c5d50', '#b8a48c', '#7b766f', '#c48e72', '#e3d3bd'];
    ctx.fillStyle = '#4f4a43';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const x = c * ts;
        const y = r * ts;
        // 帯状の色パターンを作る（赤系とグレー系・ベージュ系を交互に）
        let idx: number;
        const band = ((r + c) % 4 + 4) % 4;
        if (band === 0) idx = 0 + Math.floor(rng.range(0, 2));
        else if (band === 1) idx = 3 + Math.floor(rng.range(0, 2));
        else if (band === 2) idx = 5 + Math.floor(rng.range(0, 2));
        else idx = 8 + Math.floor(rng.range(0, 4));
        ctx.fillStyle = pal[idx % pal.length];
        ctx.fillRect(x + 1.5, y + 1.5, ts - 3, ts - 3);
        ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,245,232,0.12)' : 'rgba(30,20,16,0.10)';
        ctx.fillRect(x + 2, y + 2, ts - 4, 2.5);
        if (rng.chance(0.3)) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(x + rng.range(3, ts - 6), y + rng.range(4, ts - 6), 3, 1.5);
        }
      }
    }
    // 薄い霜・汚れ
    for (let i = 0; i < 7; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(20, 70);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(235,242,250,0.08)' : 'rgba(30,24,20,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
  tex.anisotropy = 8;
  return tex;
}

/** R8.23: センタープラザの上階（ローズ石＋2フロアの窓・クリーム石の帯・コーニス）512×512 */
export function makeCenterPlazaUpperFacadeTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(2321);
    // ローズ石のベース
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#d9a493');
    base.addColorStop(0.55, '#cc8e80');
    base.addColorStop(1, '#bd7e72');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // 石積みの目地と色むら
    const course = 22;
    for (let r = 0; r < Math.ceil(h / course); r++) {
      const y0 = r * course;
      for (let x = -((r % 2) * 28); x < w; x += 56) {
        const xx = Math.max(0, x);
        const x1 = Math.min(w, x + 56);
        if (x1 <= xx) continue;
        if (rng.chance(0.35)) {
          ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,236,224,0.06)' : 'rgba(74,34,28,0.06)';
          ctx.fillRect(xx, y0, x1 - xx, course);
        }
      }
      ctx.strokeStyle = 'rgba(72,34,28,0.20)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 0.5);
      ctx.lineTo(w, y0 + 0.5);
      ctx.stroke();
      for (let x = (r % 2) * 28; x < w; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y0);
        ctx.lineTo(x + 0.5, y0 + course);
        ctx.stroke();
      }
    }
    // 最上部のクリーム石コーニスとデンティル
    ctx.fillStyle = '#ecdcc1';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, 0, w, 4);
    ctx.fillStyle = 'rgba(40,24,18,0.32)';
    ctx.fillRect(0, 24, w, 4);
    ctx.fillStyle = '#dcc8a9';
    for (let x = 0; x < w; x += 22) ctx.fillRect(x + 4, 28, 12, 7);
    // ベイ（4ベイ・横12m）と付柱
    const bayW = w / 4;
    const drawPilaster = (px: number) => {
      const g = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
      g.addColorStop(0, 'rgba(255,235,220,0.22)');
      g.addColorStop(0.45, 'rgba(255,235,220,0.05)');
      g.addColorStop(1, 'rgba(60,26,20,0.20)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 10, 42, 20, h - 70);
      ctx.fillStyle = '#ead7bd';
      ctx.fillRect(px - 14, 38, 28, 12);
      ctx.fillRect(px - 14, h - 46, 28, 10);
    };
    drawPilaster(8);
    drawPilaster(w - 8);
    // 2フロアの窓（上段 y=58..198、下段 y=278..442）
    const floors: [number, number, number][] = [
      [58, 128, 22],
      [278, 144, 20],
    ];
    for (const [wy, wh, wxOff] of floors) {
      for (let b = 0; b < 4; b++) {
        const x0 = b * bayW;
        const wx = x0 + wxOff;
        const ww = bayW - wxOff * 2;
        // 窓枠の影とクリーム石の枠
        ctx.fillStyle = 'rgba(52,24,20,0.28)';
        ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        ctx.fillStyle = '#eddac1';
        ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
        // ガラス
        const lit = rng.chance(0.66);
        const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
        if (lit) {
          wg.addColorStop(0, '#ffe8c0');
          wg.addColorStop(0.55, '#f2c58f');
          wg.addColorStop(1, '#c78955');
        } else {
          wg.addColorStop(0, '#4b5b6e');
          wg.addColorStop(1, '#222c3b');
        }
        ctx.fillStyle = wg;
        ctx.fillRect(wx, wy, ww, wh);
        if (lit) {
          ctx.fillStyle = 'rgba(120,70,38,0.26)';
          ctx.fillRect(wx + 6, wy + wh * 0.64, ww - 12, 5);
          ctx.fillRect(wx + rng.range(8, 34), wy + wh * 0.38, rng.range(16, 30), wh * 0.4);
          ctx.fillStyle = 'rgba(255,248,226,0.2)';
          ctx.fillRect(wx + ww * 0.56, wy + 6, 8, wh - 12);
        }
        // 映り込み
        ctx.save();
        ctx.beginPath();
        ctx.rect(wx, wy, ww, wh);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.beginPath();
        ctx.moveTo(wx + 10, wy);
        ctx.lineTo(wx + 30, wy);
        ctx.lineTo(wx + 2, wy + wh);
        ctx.lineTo(wx - 18, wy + wh);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        // 窓枠の十字桟とクリーム石のアーチ風まぐさ
        ctx.fillStyle = '#4a3224';
        ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
        ctx.fillRect(wx, wy + wh * 0.46 - 2.5, ww, 5);
        ctx.fillStyle = '#e8d3b8';
        ctx.fillRect(wx - 10, wy - 15, ww + 20, 9);
        ctx.fillStyle = '#6e4334';
        ctx.beginPath();
        ctx.arc(wx + ww / 2, wy - 16, ww * 0.5, Math.PI, Math.PI * 2);
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(232,211,184,0.9)';
        ctx.stroke();
        ctx.fillStyle = '#e8d3b8';
        ctx.fillRect(wx - 9, wy + wh + 4, ww + 18, 9);
      }
    }
    // 階間のクリーム石帯と影
    ctx.fillStyle = '#ead4b8';
    ctx.fillRect(0, 222, w, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(0, 222, w, 4);
    ctx.fillStyle = 'rgba(45,22,18,0.28)';
    ctx.fillRect(0, 248, w, 4);
    // 底部の帯（下層ファサードのコーニスと接続）
    ctx.fillStyle = '#d9c2a5';
    ctx.fillRect(0, 486, w, 26);
    ctx.fillStyle = 'rgba(45,22,18,0.3)';
    ctx.fillRect(0, 482, w, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 486, w, 3);
    // 薄い霜・汚れ
    for (let i = 0; i < 8; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(30, h - 20);
      const rr = rng.range(26, 80);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(255,245,235,0.06)' : 'rgba(60,30,24,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  });
  tex.anisotropy = 8;
  return tex;
}
