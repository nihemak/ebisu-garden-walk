import * as THREE from 'three';
import {
  makeBrickTexture,
  makeFanCobbleTexture,
  makeCanvasTexture,
  makeCityBlockTexture,
  makeCityVariantTexture,
  makeClockFaceTexture,
  makeFacadeTexture,
  makeGlowTexture,
  makeInteriorWindowTexture,
  makeStoneBlockTexture,
  makeSignTexture,
  makeShopFrontTexture,
  makeVaultGlassTexture,
  makePromenadePavingTexture,
  makePromenadePavingNormal,
  makePromenadePavingRoughness,
  makeStonePavingTexture,
  makeStonePavingNormal,
  makeStonePavingRoughness,
  makeCarpetTexture,
  makeCarpetNormal,
  makeNightEnvironmentTexture,
  makeDuskEnvironmentTexture,
  makeHeadquartersFacadeTexture,
  makeCenterPlazaFacadeTexture,
  makeGlassSquareFacadeTexture,
  makeRoseTileTexture,
  makeMuseumPanelFacadeTexture,
  makeMuseumVerticalSignTexture,
  makeCinemaLobbyTexture,
  makeMuseumLobbyTexture,
  makeTowerGlassFacadeTexture,
  makeLobbySkylightTexture,
  makeLobbyMosaicTexture,
  makeCenterPlazaUpperFacadeTexture,
} from './textures';
import { createRng } from './rng';

export interface WorldTextures {
  glow: THREE.CanvasTexture;
  dot: THREE.CanvasTexture;
  brickPaving: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  stonePaving: THREE.CanvasTexture;
  stoneBlock: THREE.CanvasTexture;
  vaultGlass: THREE.CanvasTexture;
  promenadePaving: THREE.CanvasTexture;
  promenadePavingNormal: THREE.CanvasTexture;
  promenadePavingRoughness: THREE.CanvasTexture;
  stonePavingNormal: THREE.CanvasTexture;
  stonePavingRoughness: THREE.CanvasTexture;
  carpet: THREE.CanvasTexture;
  carpetNormal: THREE.CanvasTexture;
  nightEnv: THREE.CanvasTexture;
  duskEnv: THREE.CanvasTexture;
  windowWarm: THREE.CanvasTexture;
  windowWarm2: THREE.CanvasTexture;
  windowCool: THREE.CanvasTexture;
  windowDim: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  towerFacade: THREE.CanvasTexture;
  hotelFacade: THREE.CanvasTexture;
  terraceFacade: THREE.CanvasTexture;
  terrace2Facade: THREE.CanvasTexture;
  brickFacade: THREE.CanvasTexture;
  brickFacadeDark: THREE.CanvasTexture;
  headquartersFacade: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  museumFacade: THREE.CanvasTexture;
  hallFacade: THREE.CanvasTexture;
  chateauWall: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  chateauWindow: THREE.CanvasTexture;
  vaultSky: THREE.CanvasTexture;
  vaultRoofSky: THREE.CanvasTexture;
  checkerTile: THREE.CanvasTexture;
  centerPlazaFacade: THREE.CanvasTexture;
  centerPlazaUpperFacade: THREE.CanvasTexture;
  glassSquareFacade: THREE.CanvasTexture;
  roseTile: THREE.CanvasTexture;
  museumVerticalSign: THREE.CanvasTexture;
  cinemaLobby: THREE.CanvasTexture;
  museumLobby: THREE.CanvasTexture;
  lobbySkylight: THREE.CanvasTexture;
  lobbyMosaic: THREE.CanvasTexture;
  cityA: THREE.CanvasTexture;
  cityB: THREE.CanvasTexture;
  cityC: THREE.CanvasTexture;
  cityD: THREE.CanvasTexture;
  cityE: THREE.CanvasTexture;
  cityF: THREE.CanvasTexture;
  cityG: THREE.CanvasTexture;
  signs: Record<string, THREE.CanvasTexture>;
  shops: Record<string, THREE.CanvasTexture>;
}

export function createWorldTextures(): WorldTextures {
  const glow = makeGlowTexture();
  const dot = makeCanvasTexture(
    32,
    32,
    (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    },
    { wrap: false },
  );
  // 赤レンガ調の扇状（ファン）コブル舗装（R2: 動画のガーデンプレイス舗装に合わせて刷新）
  const brickPaving = makeFanCobbleTexture();
  const brickWall = makeBrickTexture(['#7d4634', '#8f523c', '#6f3d2e', '#955a42'], '#40342e', 31, 'wall');
  // R8.6: 石畳は専用のカラーテクスチャに（法線・粗さマップは下で別途生成）
  const stonePaving = makeStonePavingTexture();
  const stoneBlock = makeStoneBlockTexture();
  const vaultGlass = makeVaultGlassTexture();
  vaultGlass.wrapS = THREE.RepeatWrapping;
  vaultGlass.wrapT = THREE.ClampToEdgeWrapping;
  vaultGlass.needsUpdate = true;
  const promenadePaving = makePromenadePavingTexture();
  promenadePaving.wrapS = THREE.RepeatWrapping;
  promenadePaving.wrapT = THREE.RepeatWrapping;
  promenadePaving.needsUpdate = true;
  const promenadePavingNormal = makePromenadePavingNormal();
  const promenadePavingRoughness = makePromenadePavingRoughness();
  const stonePavingNormal = makeStonePavingNormal();
  const stonePavingRoughness = makeStonePavingRoughness();
  const carpet = makeCarpetTexture();
  const carpetNormal = makeCarpetNormal();
  const nightEnv = makeNightEnvironmentTexture();
  nightEnv.mapping = THREE.EquirectangularReflectionMapping;
  nightEnv.wrapS = THREE.RepeatWrapping;
  nightEnv.wrapT = THREE.ClampToEdgeWrapping;
  nightEnv.needsUpdate = true;
  const duskEnv = makeDuskEnvironmentTexture();
  duskEnv.mapping = THREE.EquirectangularReflectionMapping;
  duskEnv.wrapS = THREE.RepeatWrapping;
  duskEnv.wrapT = THREE.ClampToEdgeWrapping;
  duskEnv.needsUpdate = true;
  const windowWarm = makeInteriorWindowTexture('warm');
  const windowWarm2 = makeInteriorWindowTexture('warm2');
  const windowCool = makeInteriorWindowTexture('cool');
  const windowDim = makeInteriorWindowTexture('dim');
  const clockFace = makeClockFaceTexture();
  // R8.20: ガーデンプレイスタワーは明るいグレー／青みガラス＋縦格子の専用テクスチャへ
  const towerFacade = makeTowerGlassFacadeTexture();
  const hotelFacade = makeFacadeTexture({
    cols: 10,
    rows: 24,
    base: '#8c8376',
    litRatio: 0.30,
    seed: 202,
    warm: true,
    balcony: true,
    width: 256,
    height: 512,
    litPalette: ['#ffcf8e', '#ffe1ad', '#f6be7c', '#ffe9c6'],
  });
  const terraceFacade = makeFacadeTexture({
    cols: 12,
    rows: 30,
    base: '#93877a',
    litRatio: 0.33,
    seed: 303,
    warm: true,
    balcony: true,
    width: 256,
    height: 512,
    litPalette: ['#ffd9a0', '#ffe8c0', '#e7b57a', '#f3dfc4'],
  });
  const terrace2Facade = makeFacadeTexture({
    cols: 10,
    rows: 9,
    base: '#9a8274',
    litRatio: 0.42,
    seed: 404,
    warm: true,
    balcony: true,
    width: 256,
    height: 256,
    litPalette: ['#ffd8a2', '#ffe6bd', '#eac08c', '#fff0d2'],
  });
  const brickFacade = makeFacadeTexture({
    cols: 8,
    rows: 4,
    base: '#754331',
    mortar: 'rgba(40,28,22,0.8)',
    litRatio: 0.58,
    seed: 505,
    warm: true,
    width: 256,
    height: 256,
    litPalette: ['#ffd08c', '#ffe0ae', '#f5b978', '#ffe9c8'],
  });
  const brickFacadeDark = makeFacadeTexture({
    cols: 8,
    rows: 3,
    base: '#5c3327',
    mortar: 'rgba(30,20,16,0.8)',
    litRatio: 0.52,
    seed: 606,
    warm: true,
    width: 256,
    height: 256,
    litPalette: ['#ffca82', '#ffdea8', '#efb06c', '#ffe4b8'],
  });
  const glassFacade = makeFacadeTexture({
    cols: 5,
    rows: 4,
    base: '#25313c',
    mortar: 'rgba(12,16,20,0.85)',
    litRatio: 0.72,
    seed: 707,
    warm: false,
    width: 256,
    height: 256,
    litPalette: ['#f7e8c9', '#ffe9be', '#d6e6f4', '#ffe2b0'],
  });
  const museumFacade = makeMuseumPanelFacadeTexture();
  const hallFacade = makeFacadeTexture({
    cols: 6,
    rows: 2,
    base: '#8a6c63',
    litRatio: 0.6,
    seed: 909,
    warm: true,
    width: 256,
    height: 256,
    litPalette: ['#ffd9a4', '#ffe6be', '#efc08c', '#ffeccd'],
  });
  const chateauWall = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#e6d7bb');
    g.addColorStop(0.5, '#d8c5a5');
    g.addColorStop(1, '#bfa886');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120,98,70,0.35)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });
  // R8.16: シャトーのスレート屋根（重なり合う石板）と、暖色の灯りが入るフランス窓
  const slateRoof = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#323d4b');
    g.addColorStop(1, '#28323f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = createRng(7716);
    const rows = 12;
    const cols = 8;
    const rh = h / rows;
    const cw = w / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const tone = rng.next();
        ctx.fillStyle = tone < 0.34 ? '#3d4958' : tone < 0.68 ? '#364250' : tone < 0.88 ? '#2f3a47' : '#44505f';
        ctx.fillRect(x + 1.5, y + 1.5, cw - 3, rh - 3);
        ctx.fillStyle = 'rgba(200,220,245,0.10)';
        ctx.fillRect(x + 2, y + 2, cw - 4, 2.5);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x + 1.5, y + rh - 4, cw - 3, 3);
        if (rng.chance(0.14)) {
          ctx.fillStyle = 'rgba(225,236,250,0.16)';
          ctx.fillRect(x + cw * rng.range(0.15, 0.45), y + 2, cw * rng.range(0.2, 0.4), 2);
        }
      }
    }
  });
  slateRoof.anisotropy = 8;
  const chateauWindow = makeCanvasTexture(256, 384, (ctx, w, h) => {
    // 暗い室内に暖色の明かりがにじむフランス窓。白い格子が窓のリズムをつくる
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d1510');
    g.addColorStop(0.38, '#4d3320');
    g.addColorStop(0.78, '#a36f3a');
    g.addColorStop(1, '#e3b36b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rg = ctx.createRadialGradient(w * 0.5, h * 0.58, 8, w * 0.5, h * 0.58, h * 0.62);
    rg.addColorStop(0, 'rgba(255,228,170,0.68)');
    rg.addColorStop(0.55, 'rgba(255,196,120,0.28)');
    rg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    // カーテンの影（左右）
    ctx.fillStyle = 'rgba(30,20,14,0.48)';
    ctx.fillRect(0, 0, w * 0.16, h);
    ctx.fillRect(w * 0.84, 0, w * 0.16, h);
    ctx.fillStyle = 'rgba(15,10,8,0.2)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(w * 0.03 + i * w * 0.035, 0, w * 0.012, h);
      ctx.fillRect(w * 0.85 + i * w * 0.035, 0, w * 0.012, h);
    }
    // 夜の室内のシルエット（シャンデリア風の淡い光）
    ctx.fillStyle = 'rgba(255,240,205,0.32)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.33, w * 0.2, h * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    // 白い木枠と格子（フランス窓）
    ctx.strokeStyle = '#f2ecdf';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.lineWidth = 7;
    for (const fx of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(w * fx, 4);
      ctx.lineTo(w * fx, h - 4);
      ctx.stroke();
    }
    for (const fy of [0.16, 0.32, 0.48, 0.64, 0.8, 0.94]) {
      ctx.beginPath();
      ctx.moveTo(4, h * fy);
      ctx.lineTo(w - 4, h * fy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 0, w, 20);
  });
  chateauWindow.anisotropy = 8;
  // R8.17: 大屋根ガラス用の夜空のみの環境マップ（街の窓明かりやビルのシルエットを映さない）
  const vaultSky = makeCanvasTexture(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#030919');
    g.addColorStop(0.24, '#071735');
    g.addColorStop(0.42, '#102b58');
    g.addColorStop(0.5, '#284a77');
    g.addColorStop(0.55, '#3a425b');
    g.addColorStop(0.64, '#171a28');
    g.addColorStop(1, '#05070c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 地平線のうっすらした暖色の照り返し（街の明かりの雰囲気だけを残し、建物は描かない）
    const hg = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.62);
    hg.addColorStop(0, 'rgba(255,170,100,0)');
    hg.addColorStop(0.42, 'rgba(255,175,105,0.12)');
    hg.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, h * 0.44, w, h * 0.18);
    const rng = createRng(8617);
    // 星（天頂〜地平線の上側）
    for (let i = 0; i < 300; i++) {
      const x = rng.range(0, w);
      const y = rng.range(0, h * 0.46);
      const a = rng.range(0.16, 0.78);
      ctx.fillStyle = `rgba(220,232,255,${a.toFixed(3)})`;
      const r = rng.range(0.6, 1.7);
      ctx.fillRect(x, y, r, r);
    }
    // 月の青白い光（やわらかなグロー）
    const mx = w * 0.76;
    const my = h * 0.26;
    const mg = ctx.createRadialGradient(mx, my, 3, mx, my, 125);
    mg.addColorStop(0, 'rgba(238,245,255,0.9)');
    mg.addColorStop(0.12, 'rgba(214,230,255,0.45)');
    mg.addColorStop(0.42, 'rgba(140,176,236,0.16)');
    mg.addColorStop(1, 'rgba(90,130,210,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 135, my - 135, 270, 270);
    const moon = ctx.createRadialGradient(mx, my, 1, mx, my, 22);
    moon.addColorStop(0, 'rgba(250,252,255,0.95)');
    moon.addColorStop(0.55, 'rgba(225,236,255,0.72)');
    moon.addColorStop(1, 'rgba(190,215,255,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(mx - 24, my - 24, 48, 48);
    // うっすらした雲の帯
    const clouds = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.52);
    clouds.addColorStop(0, 'rgba(110,140,200,0)');
    clouds.addColorStop(0.5, 'rgba(120,150,210,0.09)');
    clouds.addColorStop(1, 'rgba(110,140,200,0)');
    ctx.fillStyle = clouds;
    for (let i = 0; i < 7; i++) {
      const y = h * (0.34 + i * 0.025);
      ctx.fillRect(0, y + rng.range(-4, 4), w, rng.range(10, 24));
    }
  });
  vaultSky.anisotropy = 8;
  // R8.17: 大屋根の内側から見える夜空の下地（グラデーション＋星＋淡い天の川。ビルは描かない）
  const vaultRoofSky = makeCanvasTexture(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1d4368');
    g.addColorStop(0.16, '#132f54');
    g.addColorStop(0.42, '#081a36');
    g.addColorStop(0.5, '#040f24');
    g.addColorStop(0.58, '#081a36');
    g.addColorStop(0.84, '#132f54');
    g.addColorStop(1, '#1d4368');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 天頂の青み
    const zenith = ctx.createRadialGradient(w * 0.52, h * 0.46, 12, w * 0.52, h * 0.46, w * 0.55);
    zenith.addColorStop(0, 'rgba(44,100,166,0.22)');
    zenith.addColorStop(0.5, 'rgba(24,58,110,0.08)');
    zenith.addColorStop(1, 'rgba(8,20,44,0)');
    ctx.fillStyle = zenith;
    ctx.fillRect(0, 0, w, h);
    // 天の川風の淡い帯
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-0.42);
    const band = ctx.createLinearGradient(0, -90, 0, 90);
    band.addColorStop(0, 'rgba(120,160,220,0)');
    band.addColorStop(0.5, 'rgba(120,160,220,0.07)');
    band.addColorStop(1, 'rgba(120,160,220,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-w * 0.9, -90, w * 1.8, 180);
    ctx.restore();
    const rng = createRng(8618);
    for (let i = 0; i < 360; i++) {
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      const a = rng.range(0.12, 0.62);
      ctx.fillStyle = `rgba(228,238,255,${a.toFixed(3)})`;
      const r = rng.range(0.5, 1.5);
      ctx.fillRect(x, y, r, r);
      if (i % 37 === 0) {
        ctx.fillStyle = 'rgba(230,240,255,0.10)';
        ctx.fillRect(x - 2, y, r + 4, 1);
        ctx.fillRect(x, y - 2, 1, r + 4);
      }
    }
    // 小さな月の光（左右に1つずつ。u をクランプして使うため単発で見える）
    const mx = w * 0.3;
    const my = h * 0.36;
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, 78);
    mg.addColorStop(0, 'rgba(236,244,255,0.72)');
    mg.addColorStop(0.12, 'rgba(208,226,255,0.3)');
    mg.addColorStop(0.5, 'rgba(130,170,230,0.1)');
    mg.addColorStop(1, 'rgba(90,130,210,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 82, my - 82, 164, 164);
  });
  vaultRoofSky.anisotropy = 8;
  // R8.18: センター広場の黒白市松の床（ロッジア・柱列の彩り）
  const checkerTile = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const n = 8;
    const ts = w / n;
    const rng = createRng(8619);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const dark = (r + c) % 2 === 0;
        const x = c * ts;
        const y = r * ts;
        ctx.fillStyle = dark ? '#232a33' : '#e4dccb';
        ctx.fillRect(x, y, ts, ts);
        // 石の色むら・かすかな筋
        const g = ctx.createLinearGradient(x, y, x + ts, y + ts);
        g.addColorStop(0, dark ? 'rgba(120,145,175,0.10)' : 'rgba(255,252,240,0.24)');
        g.addColorStop(0.5, 'rgba(0,0,0,0)');
        g.addColorStop(1, dark ? 'rgba(0,0,0,0.16)' : 'rgba(120,100,80,0.10)');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, ts, ts);
        if (rng.chance(0.55)) {
          ctx.strokeStyle = dark ? 'rgba(190,212,235,0.12)' : 'rgba(105,88,70,0.14)';
          ctx.lineWidth = rng.range(0.8, 1.8);
          ctx.beginPath();
          ctx.moveTo(x + rng.range(4, ts * 0.5), y + rng.range(4, ts - 4));
          ctx.bezierCurveTo(x + ts * 0.4, y + rng.range(0, ts), x + ts * 0.7, y + rng.range(0, ts), x + ts - rng.range(4, 20), y + rng.range(8, ts - 6));
          ctx.stroke();
        }
        // 目地と面取り
        ctx.strokeStyle = 'rgba(16,15,14,0.42)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, ts - 3, ts - 3);
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 4, y + 4, ts - 8, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(x + 4, y + ts - 7, ts - 8, 3);
      }
    }
    // 冬の薄い汚れ・霜
    for (let i = 0; i < 7; i++) {
      const cx = rng.range(0, w);
      const cy = rng.range(0, h);
      const rr = rng.range(18, 58);
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rr);
      g.addColorStop(0, rng.chance(0.5) ? 'rgba(220,232,248,0.12)' : 'rgba(40,32,26,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr, rr * 0.6, rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // 8×8 の市松を 12×8 へ（一辺 0.725m の正方形タイル、8 が偶数なので継ぎ目なく繰り返せる）
  checkerTile.wrapS = THREE.RepeatWrapping;
  checkerTile.wrapT = THREE.RepeatWrapping;
  checkerTile.repeat.set(1.5, 1.0);
  checkerTile.anisotropy = 8;
  // R8.19: センタープラザ／グラススクエア／シネマ・美術館用の新テクスチャ
  const centerPlazaFacade = makeCenterPlazaFacadeTexture();
  const centerPlazaUpperFacade = makeCenterPlazaUpperFacadeTexture();
  const glassSquareFacade = makeGlassSquareFacadeTexture();
  const roseTile = makeRoseTileTexture();
  const museumVerticalSign = makeMuseumVerticalSignTexture();
  const cinemaLobby = makeCinemaLobbyTexture();
  const museumLobby = makeMuseumLobbyTexture();
  const lobbySkylight = makeLobbySkylightTexture();
  const lobbyMosaic = makeLobbyMosaicTexture();
  const headquartersFacade = makeHeadquartersFacadeTexture();
  // R8.20: 背景の街並みを「青灰ガラス」「暖色のコンクリート」「濃いスレート」へ描き分ける
  const cityA = makeCityBlockTexture(501, 0.38, '#1b2836', ['#d9e6f2', '#ffe2b5', '#f3d09b', '#edf2f7', '#ffd9a1']);
  const cityB = makeCityBlockTexture(502, 0.34, '#2b2a2c', ['#ffcf8e', '#ffe2b3', '#efbd7d', '#ffe9c8', '#f4d3a3']);
  const cityC = makeCityBlockTexture(503, 0.46, '#141b28', ['#ffd391', '#ffe6b8', '#d8e6f5', '#f0c484', '#ffeacb']);
  // R8.43 (X-06): 背景ビル群の多様性（ガラス／集合住宅スラブ／赤レンガ／白いタワー）
  const cityD = makeCityVariantTexture(511, 'glass');
  const cityE = makeCityVariantTexture(512, 'slab');
  const cityF = makeCityVariantTexture(513, 'brick');
  const cityG = makeCityVariantTexture(514, 'white');

  const signDefs: Record<string, { text: string; sub?: string; bg?: string; fg?: string; accent?: string; w?: number; h?: number; font?: string; letterSpacing?: number }> = {
    gardenPlace: { text: 'GARDEN PLACE', sub: '恵比寿ガーデンプレイス', bg: '#1c1612', fg: '#ffeccf', accent: '#d8a65c' },
    clockPlaza: { text: 'CLOCK PLAZA', sub: '時計広場', bg: '#301d18', fg: '#ffe9c6', accent: '#e8be7e' },
    // R8.12: エントランスパビリオンの白い玄関ポーチ／ガラス庇に載せる、クリーム地＋焦げ茶セリフの創作看板
    pavilionEntrance: { text: 'GARDEN PLACE', sub: '時計広場エントランス', bg: '#efe5d0', fg: '#3b2b19', accent: '#9f7d43', w: 768, h: 128, font: "600 48px Georgia, 'Times New Roman', serif" },
    centerPlaza: { text: 'CENTER PLAZA', sub: 'センター広場', bg: '#1c1510', fg: '#ffe4bd', accent: '#d6a55c' },
    glassSquare: { text: 'GLASS SQUARE', sub: 'グラススクエア', bg: '#121d26', fg: '#f0f8ff', accent: '#9cc6e6' },
    blueNote: { text: 'BLUE NOTE PLACE', sub: 'DINING & MUSIC', bg: '#0f1524', fg: '#f3f6ff', accent: '#a3b8ee' },
    cinema: { text: 'GARDEN CINEMA', sub: 'ミニシアター', bg: '#0f1f19', fg: '#f4fff5', accent: '#9fd6b5' },
    hotel: { text: 'GARDEN HOTEL', sub: 'ホテル エントランス', bg: '#1b1510', fg: '#fff4e0', accent: '#dfba84' },
    gardenHall: { text: 'GARDEN HALL', sub: 'ガーデンホール', bg: '#221612', fg: '#ffe7d4', accent: '#e6b796' },
    photoGallery: { text: 'PHOTO GALLERY', sub: '写真美術館', bg: '#121c22', fg: '#eef5f8', accent: '#8ec7d2' },
    brickEnd: { text: 'BRICK END', sub: 'RESTAURANT & BAR', bg: '#1c110d', fg: '#ffe3b8', accent: '#e0a05d' },
    brewery: { text: 'BREWERY', sub: '醸造所・ミュージアム', bg: '#2a1914', fg: '#ffe0b0', accent: '#d99b5c' },
    // R8.13: サッポロ本社の屋上に載せる創作サイン（実在ロゴ・実在社名は使わない）
    gardenBrewery: { text: 'GARDEN BREWERY', sub: 'ビールと庭の博物館', bg: '#2a1a14', fg: '#ffe6bc', accent: '#d7a463', w: 1024, h: 192, font: "700 64px Georgia, 'Times New Roman', serif" },
    towerLobby: { text: 'TOWER LOBBY', sub: 'タワー1階', bg: '#1d232c', fg: '#f2ead9', accent: '#cbb78d' },
    // R8.38: タワーオフィス入口と案内板の創作サイン（実在施設名は使わない）
    towerEntrance: { text: 'GARDEN TOWER', sub: 'タワー オフィス入口', bg: '#181b1f', fg: '#f6efe0', accent: '#d3b47c' },
    towerDirectory: { text: 'TOWER DIRECTORY', sub: 'タワー1階 案内板', bg: '#13211f', fg: '#eaf6f2', accent: '#8fd2c2' },
    towerService: { text: 'SERVICE & LOADING', sub: '搬入・駐車場 入口', bg: '#262522', fg: '#f2efe4', accent: '#d8b06a' },
    // R8.40: テラス弐番館 北側エントランスとガーデンホール駐車・搬入口の創作サイン
    terrace2Entrance: { text: 'TERRACE 2', sub: 'テラス弐番館 北側エントランス', bg: '#2a2420', fg: '#f5ecd9', accent: '#d6b273' },
    gardenHallParking: { text: 'GARDEN HALL PARKING', sub: '搬入・駐車場', bg: '#1f2124', fg: '#f2eee3', accent: '#d9b168' },
    // R8.42: BRICK END 南西側の赤レンガのアーチ門と路地の創作サイン
    brickAlley: { text: 'BRICK END ALLEY', sub: '路地裏の入口', bg: '#3a1712', fg: '#ffe7c2', accent: '#e0a45c' },
    platanus: { text: 'PLATANUS STREET', sub: 'プラタナス通り', bg: '#1b1410', fg: '#ffe8c2', accent: '#e0b572' },
    chateauPlaza: { text: 'CHATEAU PLAZA', sub: 'シャトー広場', bg: '#2a2118', fg: '#fff1d6', accent: '#e6c58d' },
    chateau: { text: 'LE CHATEAU', sub: 'フランス風レストラン', bg: '#1d1410', fg: '#fff2dc', accent: '#e8c491' },
    // R8.37: シャトー広場のカフェテラスに載せる創作サイン（実在の店名は使わない）
    cafeTerrace: { text: 'CAFE LUMIERE', sub: 'テラスカフェ', bg: '#4a1814', fg: '#fff3dc', accent: '#e8b06b' },
    slope: { text: 'PROMENADE', sub: '坂道のプロムナード', bg: '#281c15', fg: '#ffe9c2', accent: '#e6bd7c' },
    market: { text: 'MARCHÉ', sub: 'クリスマスマルシェ', bg: '#2d1f16', fg: '#ffe8c4', accent: '#e5bc82' },
    plazaMap: { text: 'GARDEN MAP', sub: '時計広場 案内', bg: '#1e1b19', fg: '#f7ecd8', accent: '#d8b476' },
    casePlaque: { text: 'CRYSTAL CHANDELIER', sub: 'ガラスケースの展示', bg: '#221a12', fg: '#fff0d2', accent: '#e2bd82' },
    b1Directory: { text: 'CENTER PLAZA B1', sub: 'ショップ & レストラン', bg: '#1d1a17', fg: '#f8ecd8', accent: '#d8b476' },
    treeGreeting: { text: 'MERRY WINTER', sub: '時計広場のクリスマスツリー', bg: '#2a1714', fg: '#fff0d8', accent: '#e8b96e' },
    promenadeCafe: { text: 'PROMENADE CAFE', sub: 'テラス & ショップ', bg: '#4b2612', fg: '#fff4dc', accent: '#ffcf8a' },
    hotWine: { text: 'HOT WINE', sub: 'スパイスと柑橘のホットワイン', bg: '#5a2118', fg: '#ffe6c4', accent: '#e8b06b' },
  };
  const signs: Record<string, THREE.CanvasTexture> = {};
  for (const [k, d] of Object.entries(signDefs)) {
    signs[k] = makeSignTexture(d.text, { sub: d.sub, bg: d.bg, fg: d.fg, accent: d.accent, width: d.w ?? 512, height: d.h ?? 128, font: d.font, letterSpacing: d.letterSpacing });
  }

  const shopDefs: Record<string, { name: string; palette: 'warm' | 'cool' | 'green' | 'wine'; sub?: string }> = {
    aoi: { name: 'AOI BOOKS', palette: 'cool' },
    lumi: { name: 'KISSA LUMI', palette: 'warm' },
    pan: { name: 'PAN & CO.', palette: 'warm' },
    flower: { name: 'FLOWER ATELIER', palette: 'green' },
    mimosa: { name: 'SWEETS MIMOSA', palette: 'wine' },
    kasa: { name: 'TEA ROOM KASA', palette: 'green' },
    record: { name: 'RECORD & COFFEE', palette: 'warm' },
    hinata: { name: 'BAKERY HINATA', palette: 'warm' },
    studio: { name: 'STUDIO SORA', palette: 'cool' },
    wineShop: { name: 'CAVE DE VIN', palette: 'wine' },
    toy: { name: 'LITTLE TOY BOX', palette: 'warm' },
    flower2: { name: 'MIMOSA FLORIST', palette: 'green' },
    atelier: { name: 'ATELIER LUNE', palette: 'cool' },
  };
  const shops: Record<string, THREE.CanvasTexture> = {};
  for (const [k, d] of Object.entries(shopDefs)) {
    shops[k] = makeShopFrontTexture({ name: d.name, palette: d.palette, sub: d.sub });
  }

  return {
    glow,
    dot,
    brickPaving,
    brickWall,
    stonePaving,
    stoneBlock,
    vaultGlass,
    promenadePaving,
    promenadePavingNormal,
    promenadePavingRoughness,
    stonePavingNormal,
    stonePavingRoughness,
    carpet,
    carpetNormal,
    nightEnv,
    duskEnv,
    windowWarm,
    windowWarm2,
    windowCool,
    windowDim,
    clockFace,
    towerFacade,
    hotelFacade,
    terraceFacade,
    terrace2Facade,
    brickFacade,
    brickFacadeDark,
    headquartersFacade,
    glassFacade,
    museumFacade,
    hallFacade,
    chateauWall,
    slateRoof,
    chateauWindow,
    vaultSky,
    vaultRoofSky,
    checkerTile,
    centerPlazaFacade,
    centerPlazaUpperFacade,
    glassSquareFacade,
    roseTile,
    museumVerticalSign,
    cinemaLobby,
    museumLobby,
    lobbySkylight,
    lobbyMosaic,
    cityA,
    cityB,
    cityC,
    cityD,
    cityE,
    cityF,
    cityG,
    signs,
    shops,
  };
}

export interface WorldMaterials {
  mats: { [key: string]: THREE.Material };
}

export function createWorldMaterials(tex: WorldTextures): Record<string, THREE.Material> {
  const std = (color: number | string, roughness = 0.85, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const stdDS = (color: number | string, roughness = 0.85, metalness = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...extra });
  const basic = (color: number | string, extra: Partial<THREE.MeshBasicMaterialParameters> = {}) =>
    new THREE.MeshBasicMaterial({ color, ...extra });
  const cached: Record<string, THREE.Material> = {};
  const get = (key: string, make: () => THREE.Material): THREE.Material => {
    if (!cached[key]) cached[key] = make();
    return cached[key];
  };

  const M: Record<string, THREE.Material> = {
    // 構造・素材
    asphalt: get('asphalt', () => std('#262a30', 0.96)),
    concrete: get('concrete', () => stdDS('#8a857c', 0.92)),
    concreteDark: get('concreteDark', () => stdDS('#4b4a48', 0.94)),
    stone: get('stone', () => stdDS('#b7aa93', 0.88)),
    stoneDark: get('stoneDark', () => stdDS('#5d564b', 0.9)),
    stoneLight: get('stoneLight', () => stdDS('#d6cbb5', 0.82)),
    metalDark: get('metalDark', () => stdDS('#242b34', 0.4, 0.78, { envMap: tex.nightEnv, envMapIntensity: 0.45 })),
    metalLight: get('metalLight', () => stdDS('#8d949c', 0.3, 0.82, { envMap: tex.nightEnv, envMapIntensity: 0.7 })),
    metalBrass: get('metalBrass', () => stdDS('#b98f4b', 0.28, 0.82, { envMap: tex.nightEnv, envMapIntensity: 0.9 })),
    wood: get('wood', () => stdDS('#6a4527', 0.85)),
    woodDark: get('woodDark', () => stdDS('#3a2a1c', 0.9)),
    roofDark: get('roofDark', () => stdDS('#2b2f38', 0.7)),
    roofSlate: get('roofSlate', () => stdDS('#3b4658', 0.68)),
    roofRed: get('roofRed', () => stdDS('#6b3a2c', 0.85)),
    foliage: get('foliage', () => stdDS('#1f3b2b', 0.95)),
    foliageLit: get('foliageLit', () => stdDS('#2d5034', 0.9)),
    trunk: get('trunk', () => stdDS('#4a3728', 0.95)),
    creamStone: get('creamStone', () => stdDS('#d9c9a8', 0.82)),
    pinkStone: get('pinkStone', () => stdDS('#b25c67', 0.84, 0.02, { emissive: '#4b1e29', emissiveIntensity: 0.28 })),
    brick: get('brick', () => stdDS('#854531', 0.93)),
    brickDark: get('brickDark', () => stdDS('#5f3025', 0.95)),
    glassTint: get('glassTint', () => new THREE.MeshStandardMaterial({ color: '#9cc4dd', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMap: tex.nightEnv, envMapIntensity: 0.7 })),
    glassDark: get('glassDark', () => new THREE.MeshStandardMaterial({ color: '#182331', roughness: 0.2, metalness: 0.4, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })),
    glassRoof: get('glassRoof', () => new THREE.MeshStandardMaterial({ color: '#a9c9e8', roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, emissive: '#2a4666', emissiveIntensity: 0.5, envMap: tex.nightEnv, envMapIntensity: 0.9 })),
    tealMetal: get('tealMetal', () => stdDS('#1c525d', 0.42, 0.45, { emissive: '#0f2e36', emissiveIntensity: 0.45, envMap: tex.nightEnv, envMapIntensity: 0.4 })),
    // R8.19: Batch 5 の共通素材（ローズ石・クリーム石・深緑日除け・青緑鉄骨・ローズ舗装）
    b5GreenAwning: get('b5GreenAwning', () => stdDS('#1f5a4a', 0.55, 0.08, { emissive: '#0b2a22', emissiveIntensity: 0.45 })),
    b5RoseStone: get('b5RoseStone', () => stdDS('#d6a08f', 0.8, 0.03, { map: tex.stoneBlock, emissive: '#3b241e', emissiveIntensity: 0.26 })),
    b5RoseTile: get('b5RoseTile', () => stdDS('#ffffff', 0.72, 0.04, { map: tex.roseTile, emissive: '#3f2822', emissiveIntensity: 0.22 })),
    b5CreamTrim: get('b5CreamTrim', () => stdDS('#ead6ba', 0.74, 0.03, { emissive: '#5c432c', emissiveIntensity: 0.32 })),
    b5TealSteel: get('b5TealSteel', () => stdDS('#1f6a63', 0.5, 0.5, { emissive: '#0b2a27', emissiveIntensity: 0.38, envMap: tex.nightEnv, envMapIntensity: 0.45 })),
    b5RosePaving: get('b5RosePaving', () => new THREE.MeshStandardMaterial({ map: tex.stonePaving, normalMap: tex.stonePavingNormal, roughnessMap: tex.stonePavingRoughness, color: '#e6c2ad', roughness: 1.0, metalness: 0.06, normalScale: new THREE.Vector2(0.7, 0.7), envMap: tex.nightEnv, envMapIntensity: 0.35, side: THREE.DoubleSide })),
    cinemaLobby: get('cinemaLobby', () => basic('#ffffff', { map: tex.cinemaLobby })),
    museumLobby: get('museumLobby', () => basic('#ffffff', { map: tex.museumLobby })),
    lobbySkylight: get('lobbySkylight', () => basic('#ffffff', { map: tex.lobbySkylight, side: THREE.DoubleSide })),
    lobbyMosaic: get('lobbyMosaic', () => stdDS('#ffffff', 0.55, 0.1, { map: tex.lobbyMosaic, emissive: '#3a2a22', emissiveIntensity: 0.18, envMap: tex.nightEnv, envMapIntensity: 0.25 })),
    b22PinkGranite: get('b22PinkGranite', () => stdDS('#c18a7f', 0.34, 0.14, { emissive: '#3e211d', emissiveIntensity: 0.3, envMap: tex.nightEnv, envMapIntensity: 0.55 })),
    // 動画を参考にした創作ポスター・路線図の自己発光パネル（低画質では非表示）
    // 発光・灯り（MeshBasic で夜を照らす）
    glowWarm: get('glowWarm', () => basic('#ffd08a')),
    glowGold: get('glowGold', () => basic('#ffc56b')),
    glowSoft: get('glowSoft', () => basic('#ffe8c4')),
    glowWhite: get('glowWhite', () => basic('#fff4e0')),
    glowRed: get('glowRed', () => basic('#e04b35')),
    glowBlue: get('glowBlue', () => basic('#a9c8e8')),
    glowGreen: get('glowGreen', () => basic('#7fc08a')),
    glowGoldT: get('glowGoldT', () => basic('#ffcf7a', { transparent: true, opacity: 0.9 })),
    // テクスチャ素材
    brickPaving: get('brickPaving', () => new THREE.MeshStandardMaterial({ map: tex.brickPaving, roughness: 0.9 })),
    brickWall: get('brickWall', () => new THREE.MeshStandardMaterial({ map: tex.brickWall, roughness: 0.92, side: THREE.DoubleSide })),
    stonePaving: get('stonePaving', () => new THREE.MeshStandardMaterial({ map: tex.stonePaving, normalMap: tex.stonePavingNormal, roughnessMap: tex.stonePavingRoughness, roughness: 1.0, metalness: 0.06, normalScale: new THREE.Vector2(0.7, 0.7), envMap: tex.nightEnv, envMapIntensity: 0.35 })),
    windowWarm: get('windowWarm', () => new THREE.MeshBasicMaterial({ map: tex.windowWarm })),
    windowWarm2: get('windowWarm2', () => new THREE.MeshBasicMaterial({ map: tex.windowWarm2 })),
    windowCool: get('windowCool', () => new THREE.MeshBasicMaterial({ map: tex.windowCool })),
    windowDim: get('windowDim', () => new THREE.MeshBasicMaterial({ map: tex.windowDim })),
    clockFace: get('clockFace', () => new THREE.MeshBasicMaterial({ map: tex.clockFace })),
    chateauWall: get('chateauWall', () => new THREE.MeshStandardMaterial({ map: tex.chateauWall, roughness: 0.85, side: THREE.DoubleSide })),
    // ファサード（夜の窓明かりをテクスチャに含む）
    towerFacade: get('towerFacade', () => new THREE.MeshBasicMaterial({ map: tex.towerFacade })),
    hotelFacade: get('hotelFacade', () => new THREE.MeshBasicMaterial({ map: tex.hotelFacade })),
    terraceFacade: get('terraceFacade', () => new THREE.MeshBasicMaterial({ map: tex.terraceFacade })),
    terrace2Facade: get('terrace2Facade', () => new THREE.MeshBasicMaterial({ map: tex.terrace2Facade })),
    brickFacade: get('brickFacade', () => new THREE.MeshBasicMaterial({ map: tex.brickFacade })),
    brickFacadeDark: get('brickFacadeDark', () => new THREE.MeshBasicMaterial({ map: tex.brickFacadeDark })),
    headquartersFacade: get('headquartersFacade', () => new THREE.MeshBasicMaterial({ map: tex.headquartersFacade })),
    glassFacade: get('glassFacade', () => new THREE.MeshBasicMaterial({ map: tex.glassFacade })),
    museumFacade: get('museumFacade', () => new THREE.MeshBasicMaterial({ map: tex.museumFacade })),
    hallFacade: get('hallFacade', () => new THREE.MeshBasicMaterial({ map: tex.hallFacade })),
    cityA: get('cityA', () => new THREE.MeshBasicMaterial({ map: tex.cityA })),
    cityB: get('cityB', () => new THREE.MeshBasicMaterial({ map: tex.cityB })),
    cityC: get('cityC', () => new THREE.MeshBasicMaterial({ map: tex.cityC })),
    cityD: get('cityD', () => new THREE.MeshBasicMaterial({ map: tex.cityD })),
    cityE: get('cityE', () => new THREE.MeshBasicMaterial({ map: tex.cityE })),
    cityF: get('cityF', () => new THREE.MeshBasicMaterial({ map: tex.cityF })),
    cityG: get('cityG', () => new THREE.MeshBasicMaterial({ map: tex.cityG })),
  };

  // 発光マテリアルは選択的ブルームの対象にする
  for (const [k, m] of Object.entries(M)) {
    if (k.startsWith('glow')) m.userData.bloom = true;
  }
  for (const [k, t] of Object.entries(tex.signs)) {
    M[`sign_${k}`] = new THREE.MeshBasicMaterial({ map: t });
  }
  M['sign_photoGalleryVertical'] = new THREE.MeshBasicMaterial({ map: tex.museumVerticalSign });
  // R8.20: 低画質では重要度の低い小看板を省略してコールを抑える（主要なランドマーク看板は表示）
  for (const k of ['b1Directory', 'casePlaque', 'plazaMap', 'treeGreeting']) {
    const m = M[`sign_${k}`];
    if (m) m.userData.lowHide = true;
  }
  for (const [k, t] of Object.entries(tex.shops)) {
    M[`shop_${k}`] = new THREE.MeshBasicMaterial({ map: t });
  }
  // R3: ガーデンプレイス直行で駅・アトレ・スカイウォークを休止したため、
  // 補助サイン・店先の lowHide は廃止（低画質も描画予算 250 コール内で余裕がある）
  return M;
}
