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

/** アトレ3階の明るいタイル床 */
export function makeTileFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(11);
    ctx.fillStyle = '#3f3a33';
    ctx.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = 0.86 + rng.range(-0.05, 0.05);
        ctx.fillStyle = `rgb(${Math.round(205 * v)},${Math.round(190 * v)},${Math.round(165 * v)})`;
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        ctx.fillStyle = 'rgba(255,245,225,0.1)';
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, 2);
      }
    }
  });
}

/** スカイウォークの赤・灰色の菱形床 */
export function makeDiamondFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(23);
    ctx.fillStyle = '#5b1f1f';
    ctx.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.save();
        const cx = i * s * 2 + s;
        const cy = j * s * 2 + s;
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4);
        const v = rng.range(0.9, 1.08);
        ctx.fillStyle = `rgb(${Math.round(120 * v)},${Math.round(42 * v)},${Math.round(42 * v)})`;
        ctx.fillRect(-s * 0.78, -s * 0.78, s * 1.56, s * 1.56);
        ctx.restore();
      }
    }
    // 灰色の帯
    ctx.globalAlpha = 0.55;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = '#9a9792';
      ctx.save();
      ctx.translate(k * s + s / 2, h / 2);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-s * 0.12, -h, s * 0.24, h * 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * s);
      ctx.lineTo(w, i * s);
      ctx.stroke();
    }
  });
}

/** 動く歩道のベルト（溝のあるゴム） */
export function makeBeltTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#22272d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3a424c';
    ctx.lineWidth = 4;
    for (let y = -4; y < h + 8; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let y = -4; y < h + 8; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y + 3);
      ctx.lineTo(w, y + 3);
      ctx.stroke();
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
        // 窓枠
        ctx.strokeStyle = opts.mortar ?? 'rgba(15,18,24,0.7)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, ww, hh);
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
    ctx.fillStyle = '#d6c6ab';
    ctx.fillRect(0, 0, w, h);
    const step = 64;
    const pal = ['#9d5540', '#8d4a37', '#a8624a', '#94513d', '#b4765b', '#c79a7f', '#a05c45'];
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
          ctx.strokeStyle = '#dacbb4';
          ctx.lineWidth = 2;
          ctx.stroke();
          // 石の面取りハイライト
          ctx.strokeStyle = 'rgba(255,230,205,0.12)';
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
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.05)' : 'rgba(255,240,220,0.05)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  });
}

/** スカイウォークのブラウン＆スレートの菱形タイル床（歩行帯） */
export function makeBrownDiamondFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(31);
    ctx.fillStyle = '#403833';
    ctx.fillRect(0, 0, w, h);
    const s = 64;
    const pal = ['#7d6757', '#8b7462', '#4a4c50', '#5c5754', '#725d4f', '#95806c'];
    for (let gy = -2; gy <= h / s + 2; gy++) {
      for (let gx = -2; gx <= w / s + 2; gx++) {
        const cx = gx * s + (gy % 2 === 0 ? 0 : s / 2);
        const cy = gy * (s * 0.5);
        const hw = s * 0.62;
        const hh = s * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - hh + 1.5);
        ctx.lineTo(cx + hw - 1.5, cy);
        ctx.lineTo(cx, cy + hh - 1.5);
        ctx.lineTo(cx - hw + 1.5, cy);
        ctx.closePath();
        const idx = (gx + gy * 3 + 60) % pal.length;
        ctx.fillStyle = pal[idx];
        ctx.fill();
        ctx.strokeStyle = '#2c2622';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // 光沢のにじみ
        ctx.fillStyle = 'rgba(255,240,220,0.05)';
        ctx.beginPath();
        ctx.moveTo(cx, cy - hh + 4);
        ctx.lineTo(cx + hw - 8, cy - 4);
        ctx.lineTo(cx + 4, cy + 2);
        ctx.closePath();
        ctx.fill();
        if (idx % 5 === 0) {
          ctx.fillStyle = `rgba(190,160,130,${rng.range(0.15, 0.35)})`;
          ctx.beginPath();
          ctx.arc(cx, cy, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  });
}

/** アトレ 3 階のクリーム＆チャコールの市松タイル床（45° 回転のチェック） */
export function makeCheckerFloorTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(41);
    ctx.fillStyle = '#cbbfa9';
    ctx.fillRect(0, 0, w, h);
    const half = 64;
    const drawDiamond = (cx: number, cy: number, color: string, shade: number): void => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - half + 2);
      ctx.lineTo(cx + half - 2, cy);
      ctx.lineTo(cx, cy + half - 2);
      ctx.lineTo(cx - half + 2, cy);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,78,62,0.5)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // 研磨されたタイルの淡い照り返し
      ctx.save();
      ctx.clip();
      const g = ctx.createLinearGradient(cx - half, cy - half, cx + half, cy + half);
      g.addColorStop(0, `rgba(255,250,238,${0.16 * shade})`);
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
      ctx.restore();
    };
    for (let j = -2; j <= h / 128 + 2; j++) {
      for (let i = -2; i <= w / 128 + 2; i++) {
        const bx = i * 128;
        const by = j * 128;
        const creamA = rng.chance(0.5) ? '#f2ead9' : '#ece2cf';
        const creamB = rng.chance(0.5) ? '#f4eddb' : '#eee5d2';
        drawDiamond(bx + 64, by + 64, rng.chance(0.5) ? '#4b5157' : '#4f5559', 1.0);
        drawDiamond(bx, by, creamA, 0.9);
        drawDiamond(bx + 128, by, creamB, 0.9);
        drawDiamond(bx, by + 128, creamB, 0.9);
        drawDiamond(bx + 128, by + 128, creamA, 0.9);
      }
    }
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,255,240,0.05)' : 'rgba(30,30,30,0.05)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), 2, 2);
    }
  });
}

/** スカイウォークの壁面ライトボックスやアトレの吊りバナーに使う創作ポスター */
export function makePosterTexture(variant: 'sun' | 'blue' | 'red'): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    384,
    (ctx, w, h) => {
      if (variant === 'sun') {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#101a2c');
        g.addColorStop(0.55, '#1b2740');
        g.addColorStop(1, '#0c1322');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // 大きな星・光条
        ctx.save();
        ctx.translate(w / 2, h * 0.42);
        for (let i = 0; i < 16; i++) {
          ctx.rotate((Math.PI * 2) / 16);
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,190,80,0.9)' : 'rgba(255,120,60,0.55)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(9, -96 - (i % 3) * 18);
          ctx.lineTo(-9, -96 - (i % 3) * 18);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#ffd27a';
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // 人物風のシルエット（抽象）
        ctx.fillStyle = 'rgba(10,14,24,0.8)';
        ctx.beginPath();
        ctx.ellipse(w * 0.68, h * 0.62, 34, 58, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w * 0.7, h * 0.44, 22, 0, Math.PI * 2);
        ctx.fill();
        // 下部の白帯と文字
        ctx.fillStyle = '#f7f0e2';
        ctx.fillRect(0, h * 0.76, w, h * 0.24);
        ctx.fillStyle = '#2a2118';
        ctx.font = "700 22px 'Noto Sans JP', 'Hiragino Sans', sans-serif";
        ctx.textAlign = 'center';
        ctx.fillText('WINTER', w / 2, h * 0.84);
        ctx.fillText('GARDEN LIGHTS', w / 2, h * 0.9);
        ctx.fillStyle = '#7b3a1c';
        ctx.font = "500 12px sans-serif";
        ctx.fillText('YEBISU GARDEN PLACE', w / 2, h * 0.96);
      } else if (variant === 'blue') {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#1b5a8a');
        g.addColorStop(0.5, '#3d98c4');
        g.addColorStop(1, '#173f63');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // 街のシルエットと風船のような丸
        ctx.fillStyle = 'rgba(10,30,52,0.7)';
        for (let i = 0; i < 9; i++) ctx.fillRect(12 + i * 26, h * (0.62 + (i % 3) * 0.05), 20, h);
        const circles = ['#ffd166', '#ef476f', '#06d6a0', '#f78c6b', '#fff3d6'];
        for (let i = 0; i < 12; i++) {
          ctx.fillStyle = circles[i % circles.length];
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(28 + ((i * 47) % 200), 44 + ((i * 61) % 130), 10 + (i % 4) * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff8e8';
        ctx.font = "700 24px 'Noto Sans JP', 'Hiragino Sans', sans-serif";
        ctx.textAlign = 'center';
        ctx.fillText('SKY WALK', w / 2, h * 0.82);
        ctx.font = "500 12px sans-serif";
        ctx.fillText('HELLO, GARDEN PLACE', w / 2, h * 0.88);
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#5e1328');
        g.addColorStop(0.6, '#8a1f39');
        g.addColorStop(1, '#3c0c1a');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // 金の円と幾何学の飾り
        for (let i = 0; i < 7; i++) {
          ctx.strokeStyle = i % 2 === 0 ? '#f2cf8a' : '#eab35a';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(w / 2, h * 0.4, 24 + i * 17, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#f7d690';
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.4, 15, 0, Math.PI * 2);
        ctx.fill();
        // 星の飾り
        ctx.fillStyle = '#ffe8b0';
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(w / 2 + Math.cos(a) * 104, h * 0.4 + Math.sin(a) * 104, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fff1d0';
        ctx.font = "700 25px 'Noto Sans JP', 'Hiragino Sans', sans-serif";
        ctx.textAlign = 'center';
        ctx.fillText('GARDEN', w / 2, h * 0.8);
        ctx.fillText('WALK 3F', w / 2, h * 0.87);
        ctx.font = "500 12px sans-serif";
        ctx.fillStyle = '#f2cf8a';
        ctx.fillText('ATRE EBISU', w / 2, h * 0.93);
      }
    },
    { wrap: false },
  );
}

/** JR 東口改札前の路線図ライトボックス（創作の路線網・実在路線名は使わない） */
export function makeRailMapTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#f4f1e7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1f4f45';
      ctx.fillRect(0, 0, w, 34);
      ctx.fillStyle = '#fff6df';
      ctx.font = "700 17px 'Noto Sans JP', 'Hiragino Sans', sans-serif";
      ctx.textAlign = 'left';
      ctx.fillText('EAST GATE LINE MAP', 14, 23);
      ctx.font = "500 11px sans-serif";
      ctx.textAlign = 'right';
      ctx.fillText('JR EBISU / GARDEN PLACE', w - 14, 22);
      const lines: [string, [number, number][]][] = [
        ['#2a9d5c', [[40, 70], [120, 70], [180, 110], [270, 110], [330, 70], [470, 70]]],
        ['#e8b23a', [[50, 210], [120, 170], [190, 170], [250, 210], [340, 210], [420, 170], [480, 170]]],
        ['#d24b3f', [[70, 100], [140, 140], [220, 140], [280, 90], [360, 90], [440, 130]]],
        ['#3b7fc4', [[90, 200], [150, 75], [250, 75], [300, 160], [390, 200], [470, 110]]],
        ['#9a5bc2', [[60, 160], [170, 120], [240, 190], [330, 150], [420, 90]]],
      ];
      for (const [color, pts] of lines) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 9;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        for (const [x, y] of pts) {
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.stroke();
        }
      }
      // 大きな赤い現在地マーカー
      ctx.fillStyle = '#d83a2f';
      ctx.beginPath();
      ctx.arc(270, 110, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#1f2a33';
      ctx.font = "700 13px 'Noto Sans JP', 'Hiragino Sans', sans-serif";
      ctx.textAlign = 'center';
      ctx.fillText('EAST GATE', 270, 86);
      // 凡例風の色帯
      const legend = ['#2a9d5c', '#e8b23a', '#d24b3f', '#3b7fc4', '#9a5bc2'];
      legend.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(14 + i * 56, 236, 44, 8);
      });
    },
    { wrap: false },
  );
}
