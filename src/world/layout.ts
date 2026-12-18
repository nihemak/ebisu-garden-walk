/**
 * ワールドの座標・順路・床高・ゾーン判定（docs/MAP.md / docs/ROUTE.md と対応）。
 * 1 単位 = 1m。原点 = 日比谷線 恵比寿駅 1 番出口の地上地点。
 * +X = 東、+Z = 南、+Y = 上。
 */

export type ZoneId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface Vec2 {
  x: number;
  z: number;
}

export interface PolylineSample {
  /** 近い線分上の点 */
  px: number;
  pz: number;
  /** 全体の道のりに沿った距離 s（先頭からの累積） */
  s: number;
  /** 全長 */
  total: number;
  /** 線分の単位接線（進行方向） */
  tx: number;
  tz: number;
  /** 進行方向に対する右側を正とする符号付き横距離 */
  lateral: number;
  distance: number;
}

export const EYE_HEIGHT = 1.6;
export const LEVEL_3F = 12;
export const LEVEL_B1 = -4;

/** 1番出口 → 3階のエスカレーター（上り） */
export const ESC_A = { x1: 8, z1: 6, y1: 0, x2: 28, z2: 20, y2: 12, halfW: 1.9 };

/** アトレ恵比寿 3階の一直線の通路 */
export const ATRE = { x1: 28, z1: 20, x2: 116, z2: 152, y: 12, halfW: 3.5 };

/** JR恵比寿駅 東口改札（右手・南西側）の目安 */
export const JR_GATE: Vec2 = { x: 98, z: 130 };

/** 恵比寿スカイウォーク（屋内・動く歩道） */
export const SKYWALK_POINTS: Vec2[] = [
  { x: 116, z: 152 },
  { x: 160, z: 230 },
  { x: 204, z: 305 },
  { x: 236, z: 378 },
  { x: 270, z: 449 },
];
export const SKYWALK_HALF_W = 4;
export const SKYWALK_Y = 12;
export const BELT = { inner: 0.2, outer: 1.4, speed: 1.0 };

/** スカイウォーク終点 → 地上へ降りるエスカレーター */
export const ESC_B = { x1: 270, z1: 449, y1: 12, x2: 282, z2: 473, y2: 0, halfW: 2.0 };

/** くすのき通り（おおよそ西から東へ） */
export const ROAD = { x1: 250, z1: 487, x2: 560, z2: 412, halfW: 4 };
/** 北西の横断歩道（x 280〜290） */
export const CROSSING = { xMin: 280, xMax: 290, zMin: 468, zMax: 490 };

/** 坂道のプロムナード（時計広場 → センター広場） */
export const SLOPE_POINTS: Vec2[] = [
  { x: 304, z: 526 },
  { x: 318, z: 540 },
  { x: 336, z: 550 },
  { x: 354, z: 562 },
];
export const SLOPE_HALF_W = 4;

/** センター広場（B1 相当） */
export const CENTER = { xMin: 354, xMax: 412, zMin: 556, zMax: 598, y: -4 };

/** センター広場 → プラタナス通りへ上がるスロープ */
export const RAMP = { x1: 412, z1: 574, y1: -4, x2: 434, z2: 574, y2: 0, halfZ: 3 };

/** プラタナス通り */
export const PLATANUS_POINTS: Vec2[] = [
  { x: 434, z: 574 },
  { x: 478, z: 560 },
  { x: 520, z: 572 },
  { x: 548, z: 604 },
  { x: 552, z: 636 },
];
export const PLATANUS_HALF_W = 3.5;

/** 時計広場・エントランスパビリオン */
export const CLOCK_PLAZA = { xMin: 296, xMax: 342, zMin: 486, zMax: 526 };
export const PAVILION = { xMin: 344, xMax: 358, zMin: 496, zMax: 518 };
export const TREE = { x: 320, z: 510 };
export const SAPPO_SQUARE = { xMin: 360, xMax: 432, zMin: 486, zMax: 522 };
export const CHATEAU_PLAZA = { xMin: 506, xMax: 566, zMin: 614, zMax: 660 };
export const BRICK_END = { xMin: 480, xMax: 544, zMin: 665, zMax: 684 };
export const TOWER = { xMin: 378, xMax: 430, zMin: 602, zMax: 654, height: 167 };
export const PODIUM = { xMin: 354, xMax: 430, zMin: 598, zMax: 622, height: 12 };
export const LOBBY = { xMin: 430, xMax: 448, zMin: 604, zMax: 624, doorZMin: 611, doorZMax: 617 };
export const GLASS_SQUARE = { xMin: 362, xMax: 392, zMin: 522, zMax: 550 };
export const CENTER_PLAZA_BLDG = { xMin: 326, xMax: 350, zMin: 564, zMax: 596 };
export const BREWERY_BLDG = { xMin: 434, xMax: 492, zMin: 478, zMax: 530 };
export const GARDEN_HALL = { xMin: 454, xMax: 486, zMin: 592, zMax: 622 };
export const MUSEUM = { xMin: 320, xMax: 374, zMin: 642, zMax: 684 };
export const CHATEAU = { xMin: 568, xMax: 606, zMin: 622, zMax: 662 };
export const WESTIN = { xMin: 608, xMax: 654, zMin: 578, zMax: 632 };

/** スタート地点（1番出口の地上） */
export const START = { x: 0, y: 0, z: 1.2, yaw: 118, pitch: 0 };

export interface HeroView {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
}

/**
 * ヒーローショットのカメラ（docs/VIEWPOINTS.md と対応）。
 * yaw: 北(-Z)を 0°、東(+X)を 90°、南(+Z)を 180°、西を 270°。
 * forward = (sin(yaw), 0, -cos(yaw))、pitch は上が正。
 */
export const HERO_VIEWS: HeroView[] = [
  { id: 1, name: '1番出口 → 地上 → エスカレーター', x: 2.0, y: 1.6, z: 2.0, yaw: 121, pitch: 14, fov: 70 },
  { id: 2, name: 'アトレ恵比寿 3階の館内通路', x: 42.0, y: 13.6, z: 40.0, yaw: 143, pitch: -2, fov: 68 },
  { id: 3, name: 'JR恵比寿駅 東口改札前', x: 97.0, y: 13.6, z: 124.0, yaw: 150, pitch: -2, fov: 70 },
  { id: 4, name: 'スカイウォーク入口と動く歩道', x: 117.5, y: 13.6, z: 155.0, yaw: 150, pitch: 1, fov: 72 },
  { id: 5, name: '動く歩道の先に街とタワー', x: 204.0, y: 13.6, z: 306.0, yaw: 152, pitch: 5, fov: 70 },
  { id: 6, name: '屋外に出た瞬間のガーデンプレイス', x: 284.0, y: 1.6, z: 486.0, yaw: 136, pitch: 9, fov: 68 },
  { id: 7, name: '夜の時計広場・時計塔・クリスマスツリー', x: 310.0, y: 1.6, z: 497.0, yaw: 144, pitch: 12, fov: 66 },
  { id: 8, name: '坂道のプロムナードと大屋根', x: 306.5, y: 1.37, z: 528.5, yaw: 123, pitch: 3, fov: 68 },
  { id: 9, name: 'センター広場・バカラのシャンデリア', x: 370.0, y: -2.4, z: 566.0, yaw: 120, pitch: 18, fov: 66 },
  { id: 10, name: 'プラタナス通り〜シャトー広場', x: 534.0, y: 1.6, z: 622.0, yaw: 124, pitch: 9, fov: 66 },
  { id: 11, name: 'BRICK END・タワー周辺の夜景', x: 470.0, y: 1.6, z: 650.0, yaw: 140, pitch: 8, fov: 68 },
];

function precompute(points: Vec2[]): { lengths: number[]; total: number } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const d = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    lengths.push(d);
    total += d;
  }
  return { lengths, total };
}

const SKY_META = precompute(SKYWALK_POINTS);
const SLOPE_META = precompute(SLOPE_POINTS);
const PLATANUS_META = precompute(PLATANUS_POINTS);

export function samplePolyline(points: Vec2[], meta: { lengths: number[]; total: number }, x: number, z: number): PolylineSample {
  let bestDist = Infinity;
  let best: PolylineSample | null = null;
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = meta.lengths[i] || 1e-6;
    const tx = dx / len;
    const tz = dz / len;
    const raw = (x - a.x) * tx + (z - a.z) * tz;
    const t = Math.max(0, Math.min(len, raw));
    const px = a.x + tx * t;
    const pz = a.z + tz * t;
    const dist = Math.hypot(x - px, z - pz);
    // 右法線 = (-tz, tx) に対して正（右側）
    const lateral = (x - px) * -tz + (z - pz) * tx;
    if (dist < bestDist) {
      bestDist = dist;
      best = { px, pz, s: acc + t, total: meta.total, tx, tz, lateral, distance: dist };
    }
    acc += len;
  }
  return best as PolylineSample;
}

export function sampleSkywalk(x: number, z: number): PolylineSample {
  return samplePolyline(SKYWALK_POINTS, SKY_META, x, z);
}

export function sampleSlope(x: number, z: number): PolylineSample {
  return samplePolyline(SLOPE_POINTS, SLOPE_META, x, z);
}

export function samplePlatanus(x: number, z: number): PolylineSample {
  return samplePolyline(PLATANUS_POINTS, PLATANUS_META, x, z);
}

export function sampleSegment(x1: number, z1: number, x2: number, z2: number, x: number, z: number): {
  t: number;
  raw: number;
  px: number;
  pz: number;
  tx: number;
  tz: number;
  lateral: number;
  distance: number;
  length: number;
} {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz) || 1e-6;
  const tx = dx / length;
  const tz = dz / length;
  const raw = (x - x1) * tx + (z - z1) * tz;
  const t = Math.max(0, Math.min(length, raw));
  const px = x1 + tx * t;
  const pz = z1 + tz * t;
  const lateral = (x - px) * -tz + (z - pz) * tx;
  return { t, raw, px, pz, tx, tz, lateral, distance: Math.hypot(x - px, z - pz), length };
}

export function roadCenterZ(x: number): number {
  return ROAD.z1 + ((x - ROAD.x1) / (ROAD.x2 - ROAD.x1)) * (ROAD.z2 - ROAD.z1);
}

export type ConveyorKind = 'escalatorA' | 'escalatorB' | 'beltForward' | 'beltBackward';

export interface ConveyorState {
  kind: ConveyorKind | null;
  vx: number;
  vz: number;
  onBelt: boolean;
  beltLane: 'forward' | 'backward' | null;
}

/** 床の高さ（y）。歩ける領域は衝突壁で囲われている前提。 */
export function floorHeightAt(x: number, z: number): number {
  // スカイウォーク終点 → 地上エスカレーター（スカイウォーク終端の延長上にあるため先に判定）
  const eb = sampleSegment(ESC_B.x1, ESC_B.z1, ESC_B.x2, ESC_B.z2, x, z);
  if (eb.raw >= -0.4 && eb.raw <= eb.length + 0.8 && Math.abs(eb.lateral) <= ESC_B.halfW + 0.9) {
    const t = Math.max(0, Math.min(1, eb.raw / eb.length));
    return ESC_B.y1 + (ESC_B.y2 - ESC_B.y1) * t;
  }

  // スカイウォーク（3階・屋内）
  const sw = sampleSkywalk(x, z);
  if (sw.distance <= SKYWALK_HALF_W + 0.9) return SKYWALK_Y;

  // アトレ3階の通路
  const at = sampleSegment(ATRE.x1, ATRE.z1, ATRE.x2, ATRE.z2, x, z);
  if (at.raw >= -0.6 && at.raw <= at.length + 0.9 && Math.abs(at.lateral) <= ATRE.halfW + 0.9) return ATRE.y;

  // 1番出口 → 3階エスカレーター
  const ea = sampleSegment(ESC_A.x1, ESC_A.z1, ESC_A.x2, ESC_A.z2, x, z);
  if (ea.raw >= -0.4 && ea.raw <= ea.length + 0.4 && Math.abs(ea.lateral) <= ESC_A.halfW + 0.9) {
    const t = Math.max(0, Math.min(1, ea.raw / ea.length));
    return ESC_A.y1 + (ESC_A.y2 - ESC_A.y1) * t;
  }

  // 坂道のプロムナード（時計広場 0 → センター広場 -4）
  const sl = sampleSlope(x, z);
  if (sl.distance <= SLOPE_HALF_W + 0.9) {
    const t = Math.max(0, Math.min(1, sl.s / sl.total));
    return -4 * t;
  }

  // センター広場 → プラタナス通りへ上がるスロープ
  if (x >= RAMP.x1 - 0.5 && x <= RAMP.x2 + 0.5 && Math.abs(z - RAMP.z1) <= RAMP.halfZ + 1.0) {
    const t = Math.max(0, Math.min(1, (x - RAMP.x1) / (RAMP.x2 - RAMP.x1)));
    return RAMP.y1 + (RAMP.y2 - RAMP.y1) * t;
  }

  // センター広場（B1）
  if (x >= CENTER.xMin && x <= CENTER.xMax && z >= CENTER.zMin && z <= CENTER.zMax) return CENTER.y;

  return 0;
}

/** エスカレーター・動く歩道の自動搬送状態 */
export function conveyorAt(x: number, z: number): ConveyorState {
  const none: ConveyorState = { kind: null, vx: 0, vz: 0, onBelt: false, beltLane: null };

  // スカイウォークの動く歩道
  const sw = sampleSkywalk(x, z);
  if (sw.s > 1.5 && sw.s < sw.total - 1.5 && Math.abs(sw.lateral) <= SKYWALK_HALF_W + 0.2) {
    if (sw.lateral >= BELT.inner && sw.lateral <= BELT.outer) {
      return { kind: 'beltForward', vx: sw.tx * BELT.speed, vz: sw.tz * BELT.speed, onBelt: true, beltLane: 'forward' };
    }
    if (sw.lateral <= -BELT.inner && sw.lateral >= -BELT.outer) {
      return { kind: 'beltBackward', vx: -sw.tx * BELT.speed, vz: -sw.tz * BELT.speed, onBelt: true, beltLane: 'backward' };
    }
  }

  // 1番出口 → 3階のエスカレーター（上り方向へ自動搬送）
  const ea = sampleSegment(ESC_A.x1, ESC_A.z1, ESC_A.x2, ESC_A.z2, x, z);
  if (ea.raw > 0.3 && ea.raw < ea.length - 0.3 && Math.abs(ea.lateral) <= ESC_A.halfW - 0.25) {
    return { kind: 'escalatorA', vx: ea.tx * 0.55, vz: ea.tz * 0.55, onBelt: false, beltLane: null };
  }

  // スカイウォーク終点 → 地上のエスカレーター（下り方向へ自動搬送）
  const eb = sampleSegment(ESC_B.x1, ESC_B.z1, ESC_B.x2, ESC_B.z2, x, z);
  if (eb.raw > 0.3 && eb.raw < eb.length - 0.3 && Math.abs(eb.lateral) <= ESC_B.halfW - 0.25) {
    return { kind: 'escalatorB', vx: eb.tx * 0.55, vz: eb.tz * 0.55, onBelt: false, beltLane: null };
  }

  return none;
}

export interface AreaInfo {
  zone: ZoneId;
  name: string;
  sub?: string;
}

export function areaInfoAt(x: number, z: number, y: number): AreaInfo {
  // 3階（アトレ・JR・スカイウォーク）
  if (y > 6) {
    const sw = sampleSkywalk(x, z);
    if (sw.distance <= SKYWALK_HALF_W + 1.5 && sw.s >= -0.5 && sw.s <= sw.total + 0.5) {
      if (sw.s < 18) return { zone: 'D', name: '恵比寿スカイウォーク入口', sub: '動く歩道' };
      return { zone: 'D', name: '恵比寿スカイウォーク', sub: '動く歩道' };
    }
    const at = sampleSegment(ATRE.x1, ATRE.z1, ATRE.x2, ATRE.z2, x, z);
    if (at.raw >= -1 && at.raw <= at.length + 1) {
      const frac = at.raw / at.length;
      if (frac > 0.72) return { zone: 'C', name: 'JR恵比寿駅 東口改札前（3階）' };
      if (frac < 0.08) return { zone: 'B', name: 'アトレ恵比寿 3階', sub: 'エスカレーター上' };
      return { zone: 'B', name: 'アトレ恵比寿 3階の通路' };
    }
    return { zone: 'A', name: '3階へ上るエスカレーター' };
  }

  // スカイウォーク終点エスカレーター
  const eb = sampleSegment(ESC_B.x1, ESC_B.z1, ESC_B.x2, ESC_B.z2, x, z);
  if (eb.distance < ESC_B.halfW + 1.5 && eb.raw > -0.5 && eb.raw < eb.length + 1) {
    return { zone: 'D', name: '恵比寿スカイウォーク終点', sub: '地上へ' };
  }

  // くすのき通り・横断歩道のあたり
  if (x >= 266 && x <= 305 && z >= 455 && z <= 495 && z < 488) {
    return { zone: 'E', name: 'くすのき通り', sub: 'ガーデンプレイス北西入口' };
  }

  // タワー1階ロビー（G）
  if (x >= LOBBY.xMin && x <= LOBBY.xMax && z >= LOBBY.zMin && z <= LOBBY.zMax) {
    return { zone: 'G', name: 'タワー1階 公共ロビー' };
  }

  // センター広場・スロープ（F3/F2）
  if (x >= CENTER.xMin - 1 && x <= CENTER.xMax + 1 && z >= CENTER.zMin - 1 && z <= CENTER.zMax + 1) {
    return { zone: 'F', name: 'センター広場', sub: 'B1・大屋根' };
  }
  if (x >= RAMP.x1 - 1 && x <= RAMP.x2 + 2 && Math.abs(z - RAMP.z1) <= RAMP.halfZ + 1.5) {
    return { zone: 'F', name: 'センター広場前スロープ' };
  }
  const sl = sampleSlope(x, z);
  if (sl.distance <= SLOPE_HALF_W + 1.5) {
    return { zone: 'F', name: '坂道のプロムナード', sub: 'シャンパンゴールドの並木' };
  }

  // 時計広場・エントランスパビリオン（F1）
  if (x >= CLOCK_PLAZA.xMin - 6 && x <= PAVILION.xMax + 2 && z >= 484 && z <= 530) {
    if (x >= PAVILION.xMin && x <= PAVILION.xMax && z >= PAVILION.zMin && z <= PAVILION.zMax) {
      return { zone: 'F', name: 'エントランスパビリオン' };
    }
    return { zone: 'F', name: '時計広場', sub: 'クリスマスツリー・マルシェ' };
  }

  // サッポロ広場
  if (x >= SAPPO_SQUARE.xMin && x <= SAPPO_SQUARE.xMax && z >= SAPPO_SQUARE.zMin && z <= SAPPO_SQUARE.zMax + 4) {
    return { zone: 'F', name: 'サッポロ広場' };
  }

  // プラタナス通り
  const pl = samplePlatanus(x, z);
  if (pl.distance <= PLATANUS_HALF_W + 2.5 && pl.s < pl.total - 12) {
    return { zone: 'F', name: 'プラタナス通り', sub: 'イルミネーションの並木' };
  }

  // シャトー広場・BRICK END・タワー周辺（F4/F5）
  if (x >= BRICK_END.xMin - 4 && x <= BRICK_END.xMax + 4 && z >= BRICK_END.zMin - 6 && z <= BRICK_END.zMax + 3) {
    return { zone: 'F', name: 'BRICK END・タワー周辺' };
  }
  if (x >= CHATEAU_PLAZA.xMin - 4 && x <= CHATEAU.xMax + 2 && z >= CHATEAU_PLAZA.zMin - 4 && z <= BRICK_END.zMax + 4) {
    return { zone: 'F', name: 'シャトー広場', sub: 'シャトーレストラン' };
  }
  if (x >= 446 && x <= 482 && z >= 588 && z <= 624) {
    return { zone: 'F', name: 'ザ・ガーデンホール前' };
  }
  if (x >= 394 && x <= 448 && z >= 634 && z <= 682) {
    return { zone: 'F', name: '東京都写真美術館前' };
  }
  if (x >= 430 && x <= 510 && z >= 570 && z <= 668) {
    return { zone: 'F', name: 'タワー周辺・サッポロ広場' };
  }

  // 北西入口〜屋外
  if (x >= 280 && x <= 360 && z >= 480 && z <= 540) {
    return { zone: 'E', name: 'ガーデンプレイス北西入口' };
  }

  // 1番出口の地上
  if (x < 8.5 && z < 14) {
    return { zone: 'A', name: '日比谷線 恵比寿駅 1番出口', sub: '地上' };
  }

  return { zone: 'F', name: '恵比寿ガーデンプレイス' };
}
