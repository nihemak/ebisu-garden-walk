import * as THREE from 'three';
import {
  makeBeltTexture,
  makeBrickTexture,
  makeBrownDiamondFloorTexture,
  makeCheckerFloorTexture,
  makeFanCobbleTexture,
  makePosterTexture,
  makeRailMapTexture,
  makeCanvasTexture,
  makeCityBlockTexture,
  makeClockFaceTexture,
  makeDiamondFloorTexture,
  makeFacadeTexture,
  makeGlowTexture,
  makeSignTexture,
  makeShopFrontTexture,
  makeTileFloorTexture,
} from './textures';

export interface WorldTextures {
  glow: THREE.CanvasTexture;
  dot: THREE.CanvasTexture;
  brickPaving: THREE.CanvasTexture;
  brickWall: THREE.CanvasTexture;
  brownDiamondFloor: THREE.CanvasTexture;
  checkerFloor: THREE.CanvasTexture;
  posterSun: THREE.CanvasTexture;
  posterBlue: THREE.CanvasTexture;
  posterRed: THREE.CanvasTexture;
  railMap: THREE.CanvasTexture;
  stonePaving: THREE.CanvasTexture;
  tileFloor: THREE.CanvasTexture;
  diamondFloor: THREE.CanvasTexture;
  belt: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  towerFacade: THREE.CanvasTexture;
  hotelFacade: THREE.CanvasTexture;
  terraceFacade: THREE.CanvasTexture;
  terrace2Facade: THREE.CanvasTexture;
  brickFacade: THREE.CanvasTexture;
  brickFacadeDark: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  museumFacade: THREE.CanvasTexture;
  hallFacade: THREE.CanvasTexture;
  chateauWall: THREE.CanvasTexture;
  cityA: THREE.CanvasTexture;
  cityB: THREE.CanvasTexture;
  cityC: THREE.CanvasTexture;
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
  const brownDiamondFloor = makeBrownDiamondFloorTexture();
  const checkerFloor = makeCheckerFloorTexture();
  const posterSun = makePosterTexture('sun');
  const posterBlue = makePosterTexture('blue');
  const posterRed = makePosterTexture('red');
  const railMap = makeRailMapTexture();
  const brickWall = makeBrickTexture(['#7d4634', '#8f523c', '#6f3d2e', '#955a42'], '#40342e', 31, 'wall');
  const stonePaving = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const rng = { v: 0.5 };
    ctx.fillStyle = '#39352f';
    ctx.fillRect(0, 0, w, h);
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        rng.v = 0.86 + ((i * 7 + j * 13) % 11) * 0.012;
        ctx.fillStyle = `rgb(${Math.round(158 * rng.v)},${Math.round(146 * rng.v)},${Math.round(126 * rng.v)})`;
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        ctx.fillStyle = 'rgba(255,245,225,0.06)';
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, 2);
      }
    }
  });
  const tileFloor = makeTileFloorTexture();
  const diamondFloor = makeDiamondFloorTexture();
  const belt = makeBeltTexture();
  const clockFace = makeClockFaceTexture();
  const towerFacade = makeFacadeTexture({
    cols: 9,
    rows: 20,
    base: '#515965',
    litRatio: 0.36,
    seed: 101,
    warm: false,
    width: 256,
    height: 512,
    litPalette: ['#ffdca6', '#f2c37e', '#d9e7f5', '#f7e4bf'],
  });
  const hotelFacade = makeFacadeTexture({
    cols: 10,
    rows: 24,
    base: '#696359',
    litRatio: 0.34,
    seed: 202,
    warm: true,
    width: 256,
    height: 512,
    litPalette: ['#ffcf8e', '#ffe1ad', '#f6be7c', '#ffe9c6'],
  });
  const terraceFacade = makeFacadeTexture({
    cols: 12,
    rows: 30,
    base: '#6f6358',
    litRatio: 0.38,
    seed: 303,
    warm: true,
    width: 256,
    height: 512,
    litPalette: ['#ffd9a0', '#ffe8c0', '#e7b57a', '#f3dfc4'],
  });
  const terrace2Facade = makeFacadeTexture({
    cols: 10,
    rows: 9,
    base: '#7a6a5c',
    litRatio: 0.4,
    seed: 404,
    warm: true,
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
  const museumFacade = makeFacadeTexture({
    cols: 6,
    rows: 3,
    base: '#5f6368',
    litRatio: 0.55,
    seed: 808,
    warm: false,
    width: 256,
    height: 256,
    litPalette: ['#ffe3b5', '#f6d9a8', '#dce8f3', '#fff0d2'],
  });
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
  const cityA = makeCityBlockTexture(501, 0.42, '#101624');
  const cityB = makeCityBlockTexture(502, 0.38, '#131a28');
  const cityC = makeCityBlockTexture(503, 0.5, '#0e1420');

  const signDefs: Record<string, { text: string; sub?: string; bg?: string; fg?: string; accent?: string; w?: number; h?: number; font?: string }> = {
    exit1: { text: '1番出口', sub: '日比谷線 恵比寿駅', bg: '#1c2430', fg: '#fff0d4', accent: '#e8c482' },
    gardenGate: { text: 'GARDEN GATE 3F', sub: 'JR東口改札 → スカイウォーク', bg: '#6e1f3d', fg: '#fff0dc', accent: '#f2d39a' },
    skyBanner: { text: 'WINTER GARDEN WALK', sub: '恵比寿ガーデンプレイス', bg: '#d8a13c', fg: '#2a190d', accent: '#7a2c1b' },
    skywalkExit: { text: 'SKY WALK', sub: '恵比寿スカイウォーク', bg: '#1d4a42', fg: '#f3d391', accent: '#e0b860' },
    eastGate: { text: 'EAST GATE', sub: 'JR恵比寿駅 東口改札', bg: '#1b2633', fg: '#eaf2fb', accent: '#9cc2e4' },
    skywalk: { text: 'SKY WALK', sub: '恵比寿ガーデンプレイス方面', bg: '#1c3448', fg: '#f0f7ff', accent: '#9cc8ec' },
    gardenPlace: { text: 'GARDEN PLACE', sub: '恵比寿ガーデンプレイス', bg: '#2a1c18', fg: '#ffedcc', accent: '#e8be7e' },
    clockPlaza: { text: 'CLOCK PLAZA', sub: '時計広場', bg: '#301d18', fg: '#ffe9c6', accent: '#e8be7e' },
    centerPlaza: { text: 'CENTER PLAZA', sub: 'センター広場', bg: '#26201a', fg: '#ffedcf', accent: '#e2b779' },
    glassSquare: { text: 'GLASS SQUARE', sub: 'グラススクエア', bg: '#1e2830', fg: '#edf5fb', accent: '#accbe0' },
    blueNote: { text: 'BLUE NOTE PLACE', sub: 'DINING & MUSIC', bg: '#151b2c', fg: '#eef2ff', accent: '#8fa8e8' },
    cinema: { text: 'GARDEN CINEMA', sub: 'ミニシアター', bg: '#16251f', fg: '#eef7ef', accent: '#a9d8bd' },
    hotel: { text: 'GARDEN HOTEL', sub: 'ホテル エントランス', bg: '#241d16', fg: '#fff2dc', accent: '#e2c08d' },
    gardenHall: { text: 'GARDEN HALL', sub: 'ガーデンホール', bg: '#33211f', fg: '#ffe6d2', accent: '#e2b196' },
    photoGallery: { text: 'PHOTO GALLERY', sub: '写真美術館', bg: '#1b222c', fg: '#e8eff7', accent: '#a8c1d8' },
    brickEnd: { text: 'BRICK END', sub: 'RESTAURANT & BAR', bg: '#2c1814', fg: '#ffe2b4', accent: '#dc9a63' },
    brewery: { text: 'BREWERY', sub: '醸造所・ミュージアム', bg: '#2a1914', fg: '#ffe0b0', accent: '#d99b5c' },
    towerLobby: { text: 'TOWER LOBBY', sub: 'タワー1階', bg: '#1d232c', fg: '#f2ead9', accent: '#cbb78d' },
    platanus: { text: 'PLATANUS STREET', sub: 'プラタナス通り', bg: '#251c15', fg: '#ffe7be', accent: '#e5bd7e' },
    chateauPlaza: { text: 'CHATEAU PLAZA', sub: 'シャトー広場', bg: '#2a2118', fg: '#fff1d6', accent: '#e6c58d' },
    chateau: { text: 'LE CHATEAU', sub: 'フランス風レストラン', bg: '#2a1d18', fg: '#fff0d8', accent: '#e2bd86' },
    slope: { text: 'PROMENADE', sub: '坂道のプロムナード', bg: '#281c15', fg: '#ffe9c2', accent: '#e6bd7c' },
    market: { text: 'MARCHÉ', sub: 'クリスマスマルシェ', bg: '#2d1f16', fg: '#ffe8c4', accent: '#e5bc82' },
  };
  const signs: Record<string, THREE.CanvasTexture> = {};
  for (const [k, d] of Object.entries(signDefs)) {
    signs[k] = makeSignTexture(d.text, { sub: d.sub, bg: d.bg, fg: d.fg, accent: d.accent, width: d.w ?? 512, height: d.h ?? 128 });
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
    brownDiamondFloor,
    checkerFloor,
    posterSun,
    posterBlue,
    posterRed,
    railMap,
    stonePaving,
    tileFloor,
    diamondFloor,
    belt,
    clockFace,
    towerFacade,
    hotelFacade,
    terraceFacade,
    terrace2Facade,
    brickFacade,
    brickFacadeDark,
    glassFacade,
    museumFacade,
    hallFacade,
    chateauWall,
    cityA,
    cityB,
    cityC,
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
    metalDark: get('metalDark', () => stdDS('#242b34', 0.45, 0.7)),
    metalLight: get('metalLight', () => stdDS('#8d949c', 0.35, 0.75)),
    metalBrass: get('metalBrass', () => stdDS('#b08a4a', 0.4, 0.65)),
    wood: get('wood', () => stdDS('#6a4527', 0.85)),
    woodDark: get('woodDark', () => stdDS('#3a2a1c', 0.9)),
    roofDark: get('roofDark', () => stdDS('#2b2f38', 0.7)),
    roofSlate: get('roofSlate', () => stdDS('#3b4658', 0.68)),
    roofRed: get('roofRed', () => stdDS('#6b3a2c', 0.85)),
    foliage: get('foliage', () => stdDS('#1f3b2b', 0.95)),
    foliageLit: get('foliageLit', () => stdDS('#2d5034', 0.9)),
    trunk: get('trunk', () => stdDS('#4a3728', 0.95)),
    creamStone: get('creamStone', () => stdDS('#d9c9a8', 0.82)),
    pinkStone: get('pinkStone', () => stdDS('#b58f83', 0.86)),
    brick: get('brick', () => stdDS('#854531', 0.93)),
    brickDark: get('brickDark', () => stdDS('#5f3025', 0.95)),
    glassTint: get('glassTint', () => new THREE.MeshStandardMaterial({ color: '#9cc4dd', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })),
    glassDark: get('glassDark', () => new THREE.MeshStandardMaterial({ color: '#182331', roughness: 0.2, metalness: 0.4, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })),
    glassRoof: get('glassRoof', () => new THREE.MeshStandardMaterial({ color: '#a9c9e8', roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide, emissive: '#2a4666', emissiveIntensity: 0.5 })),
    tealMetal: get('tealMetal', () => stdDS('#1c525d', 0.5, 0.38, { emissive: '#0f2e36', emissiveIntensity: 0.55 })),
    // 動画を参考にした創作ポスター・路線図の自己発光パネル（低画質では非表示）
    posterSun: get('posterSun', () => new THREE.MeshBasicMaterial({ map: tex.posterSun, color: '#ffffff' })),
    posterBlue: get('posterBlue', () => new THREE.MeshBasicMaterial({ map: tex.posterBlue, color: '#ffffff' })),
    posterRed: get('posterRed', () => new THREE.MeshBasicMaterial({ map: tex.posterRed, color: '#ffffff' })),
    railMap: get('railMap', () => new THREE.MeshBasicMaterial({ map: tex.railMap, color: '#ffffff' })),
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
    stonePaving: get('stonePaving', () => new THREE.MeshStandardMaterial({ map: tex.stonePaving, roughness: 0.86 })),
    tileFloor: get('tileFloor', () => new THREE.MeshStandardMaterial({ map: tex.tileFloor, roughness: 0.38, metalness: 0.05 })),
    diamondFloor: get('diamondFloor', () => new THREE.MeshStandardMaterial({ map: tex.diamondFloor, roughness: 0.62, metalness: 0.08 })),
    belt: get('belt', () => new THREE.MeshStandardMaterial({ map: tex.belt, roughness: 0.55, metalness: 0.15 })),
    clockFace: get('clockFace', () => new THREE.MeshBasicMaterial({ map: tex.clockFace })),
    chateauWall: get('chateauWall', () => new THREE.MeshStandardMaterial({ map: tex.chateauWall, roughness: 0.85, side: THREE.DoubleSide })),
    // ファサード（夜の窓明かりをテクスチャに含む）
    towerFacade: get('towerFacade', () => new THREE.MeshBasicMaterial({ map: tex.towerFacade })),
    hotelFacade: get('hotelFacade', () => new THREE.MeshBasicMaterial({ map: tex.hotelFacade })),
    terraceFacade: get('terraceFacade', () => new THREE.MeshBasicMaterial({ map: tex.terraceFacade })),
    terrace2Facade: get('terrace2Facade', () => new THREE.MeshBasicMaterial({ map: tex.terrace2Facade })),
    brickFacade: get('brickFacade', () => new THREE.MeshBasicMaterial({ map: tex.brickFacade })),
    brickFacadeDark: get('brickFacadeDark', () => new THREE.MeshBasicMaterial({ map: tex.brickFacadeDark })),
    glassFacade: get('glassFacade', () => new THREE.MeshBasicMaterial({ map: tex.glassFacade })),
    museumFacade: get('museumFacade', () => new THREE.MeshBasicMaterial({ map: tex.museumFacade })),
    hallFacade: get('hallFacade', () => new THREE.MeshBasicMaterial({ map: tex.hallFacade })),
    cityA: get('cityA', () => new THREE.MeshBasicMaterial({ map: tex.cityA })),
    cityB: get('cityB', () => new THREE.MeshBasicMaterial({ map: tex.cityB })),
    cityC: get('cityC', () => new THREE.MeshBasicMaterial({ map: tex.cityC })),
  };

  for (const [k, t] of Object.entries(tex.signs)) {
    M[`sign_${k}`] = new THREE.MeshBasicMaterial({ map: t });
  }
  for (const [k, t] of Object.entries(tex.shops)) {
    M[`shop_${k}`] = new THREE.MeshBasicMaterial({ map: t });
  }
  // 低画質モードでは補助的なサインと店先テクスチャを間引いて描画コールを抑える
  // （主要な誘導サインと代表的な店先は残す。マテリアル単位でマージされるため userData.lowHide で一括非表示になる）
  for (const k of ['market', 'glassSquare', 'blueNote', 'cinema', 'hotel', 'gardenHall', 'chateauPlaza', 'gardenPlace', 'brewery']) {
    if (M[`sign_${k}`]) M[`sign_${k}`].userData.lowHide = true;
  }
  for (const k of ['aoi', 'flower', 'kasa', 'record', 'studio', 'toy']) {
    if (M[`shop_${k}`]) M[`shop_${k}`].userData.lowHide = true;
  }
  // R2 で追加した創作ポスター・路線図・バナーは低画質では間引く
  for (const k of ['skyBanner', 'skywalkExit']) {
    if (M[`sign_${k}`]) M[`sign_${k}`].userData.lowHide = true;
  }
  for (const k of ['posterSun', 'posterBlue', 'posterRed', 'railMap']) {
    if (M[k]) M[k].userData.lowHide = true;
  }
  return M;
}
