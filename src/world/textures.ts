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
    }
  });
}

/** 店先の窓（創作の店名・暖色の室内） */
export function makeShopFrontTexture(opts: {
  name: string;
  palette?: 'warm' | 'cool' | 'green' | 'wine';
  sub?: string;
  width?: number;
  height?: number;
}): THREE.CanvasTexture {
  const w = opts.width ?? 512;
  const h = opts.height ?? 256;
  const palettes = {
    warm: { wall: '#2a1e16', glow: '#ffca86', glow2: '#ffe3b3', wood: '#5a3b25', accent: '#e8b56d' },
    cool: { wall: '#191f29', glow: '#f4e6c8', glow2: '#dbe8f5', wood: '#2b3440', accent: '#a8c8e8' },
    green: { wall: '#1d241c', glow: '#f4d89b', glow2: '#ffeac4', wood: '#3a3024', accent: '#9fc08b' },
    wine: { wall: '#2a181c', glow: '#ffc27d', glow2: '#ffdbb0', wood: '#4a2a2a', accent: '#e2a373' },
  } as const;
  const pal = palettes[opts.palette ?? 'warm'];
  return makeCanvasTexture(
    w,
    h,
    (ctx) => {
      const rng = createRng(hashString(opts.name) ^ 0x5eed);
      // 外壁・枠
      ctx.fillStyle = pal.wall;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = pal.wood;
      ctx.fillRect(0, 0, w, 42);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(0, 40, w, 3);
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
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, pal.glow2);
      grad.addColorStop(0.55, pal.glow);
      grad.addColorStop(1, pal.wood);
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);
      // 室内の棚・商品・灯り（抽象）
      ctx.fillStyle = 'rgba(40,24,12,0.32)';
      for (let i = 0; i < 3; i++) {
        const sy = wy + wh * (0.35 + i * 0.2);
        ctx.fillRect(wx + 10, sy, ww - 20, 5);
      }
      for (let i = 0; i < 14; i++) {
        const x = wx + rng.range(18, ww - 26);
        const y = wy + wh * rng.range(0.28, 0.78);
        ctx.fillStyle = rng.pick(['rgba(70,36,18,0.55)', 'rgba(20,30,40,0.45)', 'rgba(120,60,30,0.45)', 'rgba(250,240,220,0.5)']);
        ctx.fillRect(x, y, rng.range(8, 22), rng.range(10, 26));
      }
      // 吊り下げランプ
      for (let i = 0; i < 4; i++) {
        const lx = wx + ww * (0.15 + i * 0.23);
        ctx.fillStyle = 'rgba(255,245,220,0.95)';
        ctx.beginPath();
        ctx.arc(lx, wy + 22, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,225,170,0.004)';
      }
      // 窓枠
      ctx.strokeStyle = 'rgba(18,14,10,0.9)';
      ctx.lineWidth = 8;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.lineWidth = 5;
      for (let k = 1; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(wx + (ww * k) / 3, wy);
        ctx.lineTo(wx + (ww * k) / 3, wy + wh);
        ctx.stroke();
      }
      // ガラスの映り込み
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.62, wy);
      ctx.lineTo(wx + ww * 0.78, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.lineTo(wx + ww * 0.34, wy + wh);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    { wrap: false },
  );
}

/** 時計の文字盤 */
export function makeClockFaceTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#1a1712';
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.fillStyle = '#f6ead0';
      ctx.fill();
      ctx.strokeStyle = '#8a6a35';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = '#3a2c18';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r1 = i % 3 === 0 ? 92 : 100;
        const r2 = 108;
        ctx.lineWidth = i % 3 === 0 ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
        ctx.lineTo(cx + Math.sin(a) * r2, cy - Math.cos(a) * r2);
        ctx.stroke();
      }
      ctx.fillStyle = '#3a2c18';
      ctx.font = "700 26px Georgia, 'Times New Roman', serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 76;
        ctx.save();
        ctx.translate(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
        ctx.fillText(nums[i], 0, 0);
        ctx.restore();
      }
    },
    { wrap: false },
  );
}

/** 夜の街並み・窓明かりの背景（ビル群のファサード） */
export function makeCityBlockTexture(seed: number, litRatio = 0.45, base = '#121826'): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const cols = 12;
    const rows = 10;
    const cw = w / cols;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rng.chance(litRatio);
        ctx.fillStyle = lit ? rng.pick(['#ffd391', '#ffe6b8', '#f0c484', '#cfe0f5']) : '#0f1522';
        ctx.fillRect(c * cw + 3, r * rh + 4, cw - 6, rh - 8);
      }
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
    ctx.fillStyle = '#8d6b55';
    ctx.fillRect(0, 0, w, h);
    const step = 64;
    const pal = ['#8c4633', '#7a3b2b', '#99523d', '#854331', '#a25e46', '#ae7155', '#8f4a36'];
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
          const idx = (k + row * 2 + Math.round(x / step) + 70) % pal.length;
          ctx.fillStyle = pal[idx];
          ctx.fill();
          ctx.strokeStyle = 'rgba(204,178,150,0.42)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // 石の面取りハイライト
          ctx.strokeStyle = 'rgba(255,225,195,0.10)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x, cy, r * 0.86, a + 0.03, b - 0.03);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    // 粒状の汚れ
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.09)' : 'rgba(255,240,220,0.05)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  });
}
