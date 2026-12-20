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

/** もみの木の枝葉カード（針葉の枝先を描いた透過テクスチャ。背景は透明） */
export function makeFirCardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(8101);
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const grassDark = ['#15301d', '#1b3b25', '#21452a', '#183722'];
      const grassMid = ['#2b5732', '#33633a', '#2a5630', '#3a6b3c'];
      const grassLight = ['#4d7a45', '#5a8a4d', '#456f3e', '#679356'];
      ctx.lineCap = 'round';
      // 背後の暗い針葉（奥行き）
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
      // 中央の枝（下から上へ）
      const stemTop = { x: cx + 6, y: 42 };
      const stemBottom = { x: cx - 4, y: h - 18 };
      ctx.strokeStyle = '#3a2c1c';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(stemBottom.x, stemBottom.y);
      ctx.quadraticCurveTo(cx + 2, h * 0.5, stemTop.x, stemTop.y);
      ctx.stroke();
      // 針葉の房を下から上へ（中央の枝に沿って）
      for (let i = 0; i < 70; i++) {
        const t = i / 69;
        const y = stemBottom.y + (stemTop.y - stemBottom.y) * t;
        const x = cx + Math.sin(t * 2.2) * 4;
        const spread = 92 * (1 - t * 0.72) + 12;
        for (const side of [-1, 1]) {
          const ang = -Math.PI / 2 + side * rng.range(0.55, 1.15);
          const len = rng.range(22, 46) * (1 - t * 0.25) + 6;
          const col = rng.chance(0.35) ? rng.pick(grassDark) : rng.chance(0.55) ? rng.pick(grassMid) : rng.pick(grassLight);
          const sx = x + side * rng.range(2, spread * 0.25);
          drawNeedle(sx, y + rng.range(-5, 5), ang, len, col, rng.range(2.2, 4.2), 0.95);
          if (rng.chance(0.6)) drawNeedle(sx, y, ang + side * 0.5, len * 0.7, rng.pick(grassMid), 2.4, 0.9);
        }
      }
      // 左右に伸びる小枝と針葉のスプレー
      const nBranch = 9;
      for (let b = 0; b < nBranch; b++) {
        const t = (b + 0.6) / (nBranch + 0.4); // 0..1 bottom→top
        const y = stemBottom.y - 10 + (stemTop.y - stemBottom.y + 10) * t;
        const bx = cx + Math.sin(t * 2.2) * 4;
        for (const side of [-1, 1]) {
          const len = (1 - t * 0.7) * 185 + 28;
          const ang = -Math.PI / 2 + side * rng.range(0.95, 1.28);
          const ex = bx + Math.cos(ang) * len;
          const ey = y + Math.sin(ang) * len + rng.range(-8, 8);
          const mx = (bx + ex) / 2 + side * rng.range(-8, 8);
          const my = (y + ey) / 2 + rng.range(-12, 12);
          // 小枝の軸
          ctx.strokeStyle = '#40301f';
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 4.2 * (1 - t * 0.45);
          ctx.beginPath();
          ctx.moveTo(bx, y);
          ctx.quadraticCurveTo(mx, my, ex, ey);
          ctx.stroke();
          ctx.globalAlpha = 1;
          // 小枝に沿って針葉のクラスタを描く
          const clusters = Math.round(26 * (1 - t * 0.35)) + 10;
          for (let k = 0; k < clusters; k++) {
            const u = (k + rng.range(0, 0.8)) / clusters;
            const px = bx + (ex - bx) * u + Math.sin(u * Math.PI) * (mx - (bx + ex) / 2) * 0.5;
            const py = y + (ey - y) * u + Math.sin(u * Math.PI) * (my - (y + ey) / 2) * 0.5;
            const r = (1 - u * 0.35) * (0.9 - t * 0.3);
            const tuftColor = rng.chance(0.3) ? rng.pick(grassDark) : rng.chance(0.55) ? rng.pick(grassMid) : rng.pick(grassLight);
            // 小枝の向きに直交する針葉の束
            const baseAng = Math.atan2(ey - y, ex - bx);
            for (let q = 0; q < 5; q++) {
              const na = baseAng + rng.range(-1.15, 1.15);
              const nl = rng.range(7, 15) * r;
              drawNeedle(px, py, na, nl, tuftColor, rng.range(1.8, 3.0), 0.95);
            }
            // 明るい先端の芽
            if (rng.chance(0.18)) {
              ctx.fillStyle = '#8eae62';
              ctx.beginPath();
              ctx.ellipse(px + Math.cos(baseAng) * 4, py + Math.sin(baseAng) * 4, 4.5, 2.4, baseAng, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      // 先端の芽（頂部）
      ctx.fillStyle = '#678f4d';
      ctx.beginPath();
      ctx.ellipse(cx + 6, 38, 9, 20, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#93b06b';
      ctx.beginPath();
      ctx.ellipse(cx + 8, 32, 4, 12, 0.1, 0, Math.PI * 2);
      ctx.fill();
    },
    { wrap: false, anisotropy: 4 },
  );
}

/** プラタナスの葉クラスタカード（金色〜琥珀の掌状葉を重ねた透過テクスチャ） */
export function makePlatanusCardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(8202);
      ctx.clearRect(0, 0, w, h);
      const colors = ['#c9932d', '#d4a33d', '#b68122', '#e0b34d', '#a9741c', '#d9a841', '#c58f2a'];
      const veinColors = ['#e6c273', '#efd38e', '#d7ae58'];
      // 掌状の葉 1 枚
      const drawLeaf = (x: number, y: number, size: number, rot: number, color: string) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = color;
        // 5 裂の掌状葉（中心から放射状に裂片）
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
        // 葉脈
        ctx.strokeStyle = rng.pick(veinColors);
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = Math.max(1.2, size * 0.022);
        for (let i = 0; i < lobes; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.58;
          const len = size * (i === 2 ? 0.92 : i === 1 || i === 3 ? 0.78 : 0.54);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = '#6e4a11';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.7, -2.6, 0.5);
        ctx.stroke();
        ctx.restore();
      };
      // 細い枝
      ctx.strokeStyle = '#5e4528';
      ctx.lineCap = 'round';
      const twigs: [number, number, number, number][] = [
        [w * 0.5, h * 0.92, w * 0.5, h * 0.25],
        [w * 0.5, h * 0.62, w * 0.2, h * 0.3],
        [w * 0.5, h * 0.58, w * 0.76, h * 0.22],
        [w * 0.5, h * 0.8, w * 0.24, h * 0.62],
        [w * 0.5, h * 0.75, w * 0.8, h * 0.56],
      ];
      for (const [x0, y0, x1, y1] of twigs) {
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + x1) / 2 + rng.range(-10, 10), (y0 + y1) / 2 + rng.range(-10, 10), x1, y1);
        ctx.stroke();
      }
      // 葉をクラスタ状に重ねる（中心〜周辺。四隅は透明にしてカードらしく）
      const leaves: { x: number; y: number; size: number; rot: number }[] = [];
      for (let i = 0; i < 64; i++) {
        const a = rng.range(0, Math.PI * 2);
        const rr = Math.sqrt(rng.next()) * 0.43;
        const px = w * (0.5 + Math.cos(a) * rr);
        const py = h * (0.5 + Math.sin(a) * rr * 0.94);
        const size = rng.range(38, 66) * (1 - rr * 0.35);
        leaves.push({ x: px, y: py, size, rot: rng.range(-Math.PI, Math.PI) });
      }
      // 奥の暗い葉→手前の明るい葉の順に重ねる
      leaves.sort((a, b) => b.size - a.size);
      for (let i = 0; i < leaves.length; i++) {
        const L = leaves[i];
        const col = i < 14 ? rng.pick(['#9c6a19', '#8c5d15', '#ab7922']) : rng.pick(colors);
        drawLeaf(L.x, L.y, L.size, L.rot, col);
      }
      // 小さな明るい葉（きらめき）
      for (let i = 0; i < 12; i++) {
        const a = rng.range(0, 6.28);
        const rr = rng.range(0.05, 0.36);
        drawLeaf(w * (0.5 + Math.cos(a) * rr), h * (0.5 + Math.sin(a) * rr), rng.range(22, 34), rng.range(-3, 3), rng.pick(['#e7c164', '#f0d183', '#d5aa45']));
      }
    },
    { wrap: false, anisotropy: 4 },
  );
}

/** 植木鉢・低木用の葉カード（緑の葉を枝に沿って重ねた透過テクスチャ） */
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
export function makeCityBlockTexture(seed: number, litRatio = 0.45, base = '#121826'): THREE.CanvasTexture {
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
          const col = rng.pick(['#ffd391', '#ffe6b8', '#f0c484', '#ffeacb', '#d8e6f5', '#ffcf8a']);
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


/** R5: ガラスの大屋根用の汚れ・雨筋・霜よけのテクスチャ（パネルごとの色むらと下端の霜） */
export function makeVaultGlassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = createRng(6201);
    ctx.fillStyle = '#eef5f7';
    ctx.fillRect(0, 0, w, h);
    // パネルごとの色むら
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const a = rng.range(0.025, 0.1);
        ctx.fillStyle = rng.chance(0.55) ? `rgba(140,178,200,${a})` : `rgba(255,244,220,${a * 0.8})`;
        ctx.fillRect((i * w) / 6, (j * h) / 6, w / 6, h / 6);
      }
    }
    // 雨筋・汚れ（アーチに沿って流れる筋）
    for (let k = 0; k < 54; k++) {
      const x = rng.range(0, w);
      const y0 = rng.range(0, h);
      const len = rng.range(16, 74);
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      g.addColorStop(0, 'rgba(110,134,146,0)');
      g.addColorStop(0.4, 'rgba(110,134,146,0.15)');
      g.addColorStop(1, 'rgba(110,134,146,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = rng.range(0.8, 2.4);
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + rng.range(-2.5, 2.5), y0 + len);
      ctx.stroke();
    }
    // パネル境界のガスケット汚れ（u 方向の継ぎ目と v 方向の主パーリン位置）
    ctx.fillStyle = 'rgba(66,86,94,0.18)';
    for (const u of [0, w / 3, (2 * w) / 3]) ctx.fillRect(u - 1.5, 0, 3, h);
    for (const v of [0.0, 0.09, 0.25, 0.5, 0.75, 0.91, 1.0]) ctx.fillRect(0, v * h - 1.5, w, 3);
    // 下端（壁際）の霜・雪の白い縁
    for (const [y0, y1] of [[0, h * 0.13], [h, h * 0.87]] as [number, number][]) {
      const frost = ctx.createLinearGradient(0, y0, 0, y1);
      frost.addColorStop(0, 'rgba(234,243,252,0.6)');
      frost.addColorStop(1, 'rgba(234,243,252,0)');
      ctx.fillStyle = frost;
      ctx.fillRect(0, Math.min(y0, y1), w, h * 0.13);
    }
  });
}


/** R6: 坂道のプロムナード用の舗装（赤レンガ調の列＋周期的な明るい石の横帯＋濡れ・霜むら） */
export function makePromenadePavingTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rng = createRng(6301);
    // 赤レンガ調のフィールド
    ctx.fillStyle = '#5d4c40';
    ctx.fillRect(0, 0, w, h);
    const brickPal = ['#8a5642', '#7f4e3c', '#94614a', '#865240', '#9b6a50', '#7a4b3a', '#a3755a', '#8d5c47'];
    const bh = 26;
    const bw = 64;
    for (let row = 0; row * bh < h; row++) {
      const y = row * bh;
      const off = row % 2 === 0 ? 0 : bw / 2;
      for (let x = -bw; x < w + bw; x += bw) {
        const px = x + off + rng.range(-2, 2);
        const py = y + rng.range(-1.5, 1.5);
        ctx.fillStyle = rng.pick(brickPal);
        ctx.fillRect(px + 1.5, py + 1.5, bw - 3, bh - 3);
        ctx.fillStyle = 'rgba(255,232,205,0.06)';
        ctx.fillRect(px + 1.5, py + 1.5, bw - 3, 2);
        ctx.fillStyle = 'rgba(20,14,10,0.10)';
        ctx.fillRect(px + 1.5, py + bh - 3, bw - 3, 2);
      }
    }
    // 明るい石の横帯（v 方向の端 = 4.5m ごとに 1 本）
    const bandH = 54;
    ctx.fillStyle = '#c9bfae';
    ctx.fillRect(0, 0, w, bandH);
    // 石の目地（帯の中を 4 列に分割）
    ctx.fillStyle = 'rgba(70,62,54,0.45)';
    for (let x = 0; x < w; x += w / 4) ctx.fillRect(x - 1.5, 0, 3, bandH);
    ctx.fillRect(0, bandH - 3, w, 3);
    ctx.fillRect(0, 0, w, 2);
    // 帯の石の色むらと汚れ
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(120,105,88,0.16)' : 'rgba(255,248,235,0.12)';
      ctx.fillRect((i * w) / 4 + 2, 2, w / 4 - 4, bandH - 6);
    }
    // 全体の濡れ・汚れのむら（暗い染み・暖色の照り返し・霜の粒）
    for (let i = 0; i < 8; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(40, 130);
      const g = ctx.createRadialGradient(cx, cy, rr * 0.1, cx, cy, rr);
      g.addColorStop(0, 'rgba(28,20,15,0.16)');
      g.addColorStop(0.6, 'rgba(28,20,15,0.06)');
      g.addColorStop(1, 'rgba(28,20,15,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr * rng.range(0.7, 1.3), rr * rng.range(0.5, 1.0), rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 700; i++) {
      const r = rng.next();
      if (r < 0.55) ctx.fillStyle = 'rgba(10,8,6,0.10)';
      else if (r < 0.86) ctx.fillStyle = 'rgba(255,236,214,0.06)';
      else ctx.fillStyle = 'rgba(222,234,248,0.24)';
      ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.chance(0.8) ? 2 : 3, 2);
    }
  });
}
