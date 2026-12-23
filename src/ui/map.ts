/**
 * オフラインのベクター地図（ミニマップ＋全体マップ）。
 * 外部の地図タイル・画像は使わず、src/world/layout.ts の座標定数だけから Canvas 2D で描画する。
 * +X = 東（右）、+Z = 南（下）。上が北。
 */
import type { CollisionWorld } from '../world/collision';
import {
  GARDEN_PRECINCT,
  pointInPolygon,
  KUSUNOKI_POINTS,
  KUSUNOKI_HALF_W,
  PROMENADE_POINTS,
  PROMENADE_HALF_W,
  SLOPE_POINTS,
  SLOPE_HALF_W,
  RAMP,
  PLATANUS_POINTS,
  PLATANUS_HALF_W,
  CLOCK_PLAZA,
  TREE,
  PAVILION_POLY,
  BLUE_NOTE_POLY,
  GLASS_SQUARE_POLY,
  CENTER_PLAZA_BLDG,
  TERRACE2_POLY,
  SAPPORO_HQ_POLY,
  SAPPO_SQUARE,
  CENTER_COURT,
  CHATEAU_PLAZA,
  CHATEAU_POLY,
  MUSEUM_POLY,
  BRICK_END_POLY,
  TOWER_SOLID_POLY,
  WESTIN_POLY,
  LOBBY,
  TOWER,
  GARDEN_HALL,
  START,
  type Vec2,
  type ZoneId,
} from '../world/layout';

export interface MapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** ガーデンプレイス全体＋くすのき通りが収まる地図の範囲（ワールド座標 m） */
export const MAP_BOUNDS: MapBounds = { minX: 266, maxX: 554, minZ: 380, maxZ: 704 };

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapProjection {
  width: number;
  height: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  bounds: MapBounds;
  project(x: number, z: number): MapPoint;
}

/** ワールド座標 → キャンバス座標（上が北）の投影を作る */
export function createMapProjection(
  width: number,
  height: number,
  bounds: MapBounds = MAP_BOUNDS,
  padding = 12,
): MapProjection {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1e-6, bounds.maxZ - bounds.minZ);
  const usableW = Math.max(1, width - padding * 2);
  const usableH = Math.max(1, height - padding * 2);
  const scale = Math.min(usableW / spanX, usableH / spanZ);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanZ * scale) / 2;
  return {
    width,
    height,
    scale,
    offsetX,
    offsetY,
    bounds,
    project(x: number, z: number): MapPoint {
      return { x: offsetX + (x - bounds.minX) * scale, y: offsetY + (z - bounds.minZ) * scale };
    },
  };
}

/** yaw（0=北, +90°=東）のときの地図上の進行方向（x=右, y=下） */
export function forwardVector(yaw: number): MapPoint {
  return { x: Math.sin(yaw), y: -Math.cos(yaw) };
}

export interface MapPlayer {
  x: number;
  z: number;
  yaw: number;
  zone?: ZoneId;
}

/** R8.24: 全体マップのピンから移動できる主要スポット */
export interface MapDestination {
  id: string;
  name: string;
  x: number;
  z: number;
  /** 到着時の向き（度。0=北、90=東） */
  yaw: number;
  /** 到着時の見上げ・見下ろし（度） */
  pitch: number;
}

export const MAP_DESTINATIONS: MapDestination[] = [
  { id: 'north-gate', name: '北入口', x: 281.5, z: 466.0, yaw: 135, pitch: 6 },
  { id: 'pavilion', name: 'パビリオン前', x: 308.0, z: 500.0, yaw: 255, pitch: 8 },
  { id: 'clock-plaza', name: '時計広場（ツリー）', x: 342.0, z: 484.0, yaw: 41, pitch: 10 },
  { id: 'center-plaza', name: 'センタープラザ入口', x: 350.0, z: 468.5, yaw: 85, pitch: 8 },
  { id: 'slope-top', name: '坂道入口', x: 360.6, z: 483.9, yaw: 135, pitch: -4 },
  { id: 'slope-mid', name: '坂道中腹', x: 377.0, z: 500.3, yaw: 135, pitch: 2 },
  { id: 'slope-bottom', name: '坂道の下（スタート地点）', x: 388.5, z: 511.8, yaw: 315, pitch: 10 },
  { id: 'center-b1', name: 'センター広場 B1', x: 401.0, z: 538.0, yaw: 26, pitch: 16 },
  { id: 'b1-arcade', name: 'B1 アーケード', x: 418.0, z: 540.0, yaw: 290, pitch: 6 },
  { id: 'sapporo', name: 'サッポロ広場', x: 533.0, z: 417.0, yaw: 223, pitch: 6 },
  { id: 'platanus', name: 'プラタナス通り', x: 529.0, z: 540.0, yaw: 180, pitch: 4 },
  { id: 'chateau', name: 'シャトー広場', x: 495.0, z: 574.5, yaw: 221, pitch: 5 },
  { id: 'museum', name: '写真美術館前', x: 392.0, z: 663.0, yaw: 313, pitch: 8 },
  { id: 'brick-end', name: 'BRICK END 前', x: 342.0, z: 594.0, yaw: 157, pitch: 4 },
  { id: 'tower-lobby', name: 'タワー1階ロビー', x: 362.0, z: 535.0, yaw: 135, pitch: 5 },
];

export interface MapSelection {
  x: number;
  z: number;
  /** 度。0=北、90=東 */
  yaw: number;
  label: string;
}

/** 全体マップの投影パラメータ（drawGardenMap と座標変換で共通） */
function fullMapProjection(canvas: HTMLCanvasElement): MapProjection {
  const cssW = Math.max(1, Math.round(canvas.clientWidth || 600));
  const cssH = Math.max(1, Math.round(canvas.clientHeight || 480));
  return createMapProjection(cssW, cssH, MAP_BOUNDS, 18);
}

/** 全体マップ上のクリック位置（クライアント座標）→ ワールド座標 */
export function mapClientPointToWorld(canvas: HTMLCanvasElement, clientX: number, clientY: number): Vec2 {
  const rect = canvas.getBoundingClientRect();
  const proj = fullMapProjection(canvas);
  const localX = ((clientX - rect.left) / Math.max(1, rect.width)) * proj.width;
  const localY = ((clientY - rect.top) / Math.max(1, rect.height)) * proj.height;
  return {
    x: proj.bounds.minX + (localX - proj.offsetX) / proj.scale,
    z: proj.bounds.minZ + (localY - proj.offsetY) / proj.scale,
  };
}

/** ワールド座標 → 全体マップ上のクライアント座標（検証・案内用） */
export function mapWorldToClientPoint(canvas: HTMLCanvasElement, x: number, z: number): MapPoint | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const proj = fullMapProjection(canvas);
  const p = proj.project(x, z);
  return { x: rect.left + (p.x / proj.width) * rect.width, y: rect.top + (p.y / proj.height) * rect.height };
}

/** クリック位置の近く（しきい値 px 以内）にあるピンを返す */
export function nearestMapDestination(canvas: HTMLCanvasElement, clientX: number, clientY: number, thresholdPx = 13): MapDestination | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const proj = fullMapProjection(canvas);
  let best: MapDestination | null = null;
  let bestDist = Infinity;
  for (const d of MAP_DESTINATIONS) {
    const p = proj.project(d.x, d.z);
    const sx = rect.left + (p.x / proj.width) * rect.width;
    const sy = rect.top + (p.y / proj.height) * rect.height;
    const dist = Math.hypot(clientX - sx, clientY - sy);
    if (dist <= thresholdPx && dist < bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * 建物の外周コライダーは「線分」なので、内側の点は衝突判定に引っかからない。
 * 地図クリックのスナップでは、建物ポリゴンの内側も明示的に歩行不可として扱う。
 */
function isInsideBuilding(x: number, z: number): boolean {
  const buildings: Vec2[][] = [
    PAVILION_POLY,
    BLUE_NOTE_POLY,
    GLASS_SQUARE_POLY,
    CENTER_PLAZA_BLDG,
    TERRACE2_POLY,
    SAPPORO_HQ_POLY,
    CHATEAU_POLY,
    MUSEUM_POLY,
    BRICK_END_POLY,
    TOWER_SOLID_POLY,
    WESTIN_POLY,
    rectPolygon(GARDEN_HALL.cx, GARDEN_HALL.cz, GARDEN_HALL.sx, GARDEN_HALL.sz, GARDEN_HALL.rotY),
  ];
  for (const poly of buildings) {
    if (pointInPolygon(x, z, poly)) return true;
  }
  return false;
}

/**
 * 選んだ地点に最も近い歩行可能地点を探す。
 * 敷地外・建物・柵の中なら、半径 maxRadius 以内でコライダーに当たらない場所へスナップする。
 */
export function findNearestWalkablePoint(
  x: number,
  z: number,
  collision: Pick<CollisionWorld, 'resolve'>,
  maxRadius = 22,
): Vec2 | null {
  const walkable = (px: number, pz: number): boolean => {
    if (!pointInPolygon(px, pz, GARDEN_PRECINCT)) return false;
    if (isInsideBuilding(px, pz)) return false;
    return !collision.resolve(px, pz).hit;
  };
  if (walkable(x, z)) return { x, z };
  const step = 0.6;
  for (let radius = step; radius <= maxRadius + 1e-6; radius += step) {
    const samples = Math.max(12, Math.ceil((radius * Math.PI * 2) / 0.7));
    const phase = (radius * 0.37) % (Math.PI * 2);
    let best: Vec2 | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < samples; i++) {
      const a = phase + (i / samples) * Math.PI * 2;
      const px = x + Math.cos(a) * radius;
      const pz = z + Math.sin(a) * radius;
      if (!walkable(px, pz)) continue;
      const dist = Math.hypot(px - x, pz - z);
      if (dist < bestDist) {
        best = { x: px, z: pz };
        bestDist = dist;
      }
    }
    if (best) return best;
  }
  return null;
}

interface MapLabel {
  text: string;
  x: number;
  z: number;
  dx?: number;
  dy?: number;
  align?: CanvasTextAlign;
}

const LABELS: MapLabel[] = [
  { text: '北入口', x: 280, z: 456, dx: 8, dy: -4, align: 'left' },
  { text: 'パビリオン', x: 294, z: 488, dx: -2, dy: 32, align: 'left' },
  { text: '時計広場', x: 322, z: 486, dx: 0, dy: 0, align: 'center' },
  { text: 'サッポロ広場', x: 492, z: 432, dx: 0, dy: 0, align: 'center' },
  { text: 'センター広場 B1', x: 420, z: 545, dx: 0, dy: 15, align: 'center' },
  { text: 'タワー1階ロビー', x: 360, z: 536, dx: -4, dy: 30, align: 'center' },
  { text: 'プラタナス通り', x: 532, z: 522, dx: -6, dy: 0, align: 'right' },
  { text: 'シャトー広場', x: 486, z: 570, dx: 0, dy: -4, align: 'center' },
  { text: 'ガーデンホール', x: 411, z: 613, dx: 0, dy: -15, align: 'center' },
  { text: '写真美術館', x: 357, z: 648, dx: 0, dy: 12, align: 'center' },
  { text: 'BRICK END', x: 343, z: 603, dx: -10, dy: -8, align: 'right' },
];

function polygonPath(ctx: CanvasRenderingContext2D, proj: MapProjection, pts: Vec2[]): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = proj.project(pts[i].x, pts[i].z);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function polylinePath(ctx: CanvasRenderingContext2D, proj: MapProjection, pts: Vec2[], close = false): void {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = proj.project(pts[i].x, pts[i].z);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  if (close) ctx.closePath();
}

function rectPolygon(cx: number, cz: number, sx: number, sz: number, rotY: number): Vec2[] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const hx = sx / 2;
  const hz = sz / 2;
  const corners: [number, number][] = [
    [-hx, -hz],
    [hx, -hz],
    [hx, hz],
    [-hx, hz],
  ];
  return corners.map(([x, z]) => ({ x: cx + x * c + z * s, z: cz - x * s + z * c }));
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawHatch(
  ctx: CanvasRenderingContext2D,
  proj: MapProjection,
  pts: Vec2[],
  step: number,
): void {
  ctx.save();
  polygonPath(ctx, proj, pts);
  ctx.clip();
  const min = proj.project(
    Math.min(...pts.map((p) => p.x)),
    Math.min(...pts.map((p) => p.z)),
  );
  const max = proj.project(
    Math.max(...pts.map((p) => p.x)),
    Math.max(...pts.map((p) => p.z)),
  );
  ctx.strokeStyle = 'rgba(164, 204, 255, 0.2)';
  ctx.lineWidth = 1;
  for (let x = min.x - (max.y - min.y); x < max.x + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, max.y);
    ctx.lineTo(x + (max.y - min.y), min.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLabel(ctx: CanvasRenderingContext2D, proj: MapProjection, label: MapLabel, fontSize: number): void {
  const p = proj.project(label.x, label.z);
  const x = p.x + (label.dx ?? 0);
  const y = p.y + (label.dy ?? 0);
  ctx.font = `600 ${fontSize}px 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Yu Gothic UI', 'Noto Sans JP', system-ui, sans-serif`;
  ctx.textAlign = label.align ?? 'center';
  ctx.textBaseline = 'middle';
  const metrics = ctx.measureText(label.text);
  const w = metrics.width;
  const h = fontSize + 6;
  let bx = x - w / 2;
  if (ctx.textAlign === 'left') bx = x - 3;
  else if (ctx.textAlign === 'right') bx = x - w - 3;
  ctx.fillStyle = 'rgba(5, 9, 17, 0.72)';
  ctx.fillRect(bx - 2, y - h / 2, w + 10, h);
  ctx.strokeStyle = 'rgba(242, 200, 121, 0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 2 + 0.5, y - h / 2 + 0.5, w + 9, h - 1);
  ctx.fillStyle = '#f4ead8';
  ctx.fillText(label.text, x, y + 0.5);
}

function drawPlayer(ctx: CanvasRenderingContext2D, proj: MapProjection, player: MapPlayer, compact: boolean): void {
  const p = proj.project(player.x, player.z);
  const f = forwardVector(player.yaw);
  const size = compact ? 6.4 : 8.8;
  const rx = -f.y;
  const ry = f.x;

  // 視界の扇形
  ctx.save();
  const spread = 0.55;
  const a1 = player.yaw - spread;
  const a2 = player.yaw + spread;
  const v1 = forwardVector(a1);
  const v2 = forwardVector(a2);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + v1.x * size * 2.7, p.y + v1.y * size * 2.7);
  ctx.lineTo(p.x + v2.x * size * 2.7, p.y + v2.y * size * 2.7);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 210, 125, 0.18)';
  ctx.fill();
  ctx.restore();

  // 現在地の輪
  ctx.beginPath();
  ctx.arc(p.x, p.y, size * 1.7, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 12, 22, 0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 145, 0.55)';
  ctx.lineWidth = compact ? 1.1 : 1.4;
  ctx.stroke();

  // 向きを示す矢印
  ctx.beginPath();
  ctx.moveTo(p.x + f.x * size, p.y + f.y * size);
  ctx.lineTo(p.x - f.x * size * 0.68 + rx * size * 0.66, p.y - f.y * size * 0.68 + ry * size * 0.66);
  ctx.lineTo(p.x - f.x * size * 0.32, p.y - f.y * size * 0.32);
  ctx.lineTo(p.x - f.x * size * 0.68 - rx * size * 0.66, p.y - f.y * size * 0.68 - ry * size * 0.66);
  ctx.closePath();
  ctx.fillStyle = '#ffd27d';
  ctx.fill();
  ctx.strokeStyle = '#2a1c0d';
  ctx.lineWidth = compact ? 1.2 : 1.4;
  ctx.stroke();
}

function drawDestinationPins(
  ctx: CanvasRenderingContext2D,
  proj: MapProjection,
  destinations: MapDestination[],
  selected: MapSelection | null,
): void {
  const r = 8;
  destinations.forEach((d, index) => {
    const p = proj.project(d.x, d.z);
    const isSelected = selected !== null && Math.hypot(selected.x - d.x, selected.z - d.z) < 0.45;
    ctx.save();
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(127, 227, 255, 0.24)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = isSelected ? '#ffd27d' : 'rgba(9, 18, 32, 0.94)';
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#fff3cf' : 'rgba(242, 200, 121, 0.88)';
    ctx.lineWidth = isSelected ? 1.8 : 1.3;
    ctx.stroke();
    ctx.font = "700 9px system-ui, 'Hiragino Sans', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isSelected ? '#2a1c0d' : '#ffe4ae';
    ctx.fillText(String(index + 1), p.x, p.y + 0.6);
    ctx.restore();
  });
}

function drawSelectionMarker(ctx: CanvasRenderingContext2D, proj: MapProjection, selected: MapSelection): void {
  const p = proj.project(selected.x, selected.z);
  const yawRad = (selected.yaw * Math.PI) / 180;
  const f = forwardVector(yawRad);
  const rx = -f.y;
  const ry = f.x;
  ctx.save();
  // 外側のリングと十字
  ctx.beginPath();
  ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 12, 22, 0.55)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 227, 255, 0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#8fe7ff';
  ctx.lineWidth = 1.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - 17, p.y);
  ctx.lineTo(p.x - 11, p.y);
  ctx.moveTo(p.x + 11, p.y);
  ctx.lineTo(p.x + 17, p.y);
  ctx.moveTo(p.x, p.y - 17);
  ctx.lineTo(p.x, p.y - 11);
  ctx.moveTo(p.x, p.y + 11);
  ctx.lineTo(p.x, p.y + 17);
  ctx.stroke();
  // 向きの矢印（到着後に見る方向）
  ctx.beginPath();
  ctx.moveTo(p.x + f.x * 11, p.y + f.y * 11);
  ctx.lineTo(p.x - f.x * 5 + rx * 5, p.y - f.y * 5 + ry * 5);
  ctx.lineTo(p.x - f.x * 2, p.y - f.y * 2);
  ctx.lineTo(p.x - f.x * 5 - rx * 5, p.y - f.y * 5 - ry * 5);
  ctx.closePath();
  ctx.fillStyle = '#8fe7ff';
  ctx.fill();
  ctx.strokeStyle = '#06202b';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/**
 * 地図を描画する。compact=true でミニマップ（ラベル省略・簡略化）、false で全体マップ。
 */
export function drawGardenMap(
  canvas: HTMLCanvasElement,
  player: MapPlayer,
  options: { compact?: boolean; selected?: MapSelection | null; destinations?: MapDestination[] } = {},
): void {
  const compact = options.compact === true;
  const selected = compact ? null : (options.selected ?? null);
  const destinations = options.destinations ?? MAP_DESTINATIONS;
  const cssW = Math.max(1, Math.round(canvas.clientWidth || (compact ? 150 : 600)));
  const cssH = Math.max(1, Math.round(canvas.clientHeight || (compact ? 160 : 480)));
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const pixelW = Math.round(cssW * dpr);
  const pixelH = Math.round(cssH * dpr);
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  // 背景
  ctx.fillStyle = compact ? 'rgba(7, 12, 22, 0.94)' : '#08101d';
  ctx.fillRect(0, 0, cssW, cssH);

  const proj = createMapProjection(cssW, cssH, MAP_BOUNDS, compact ? 6 : 18);
  const lw = (meters: number): number => Math.max(compact ? 1.2 : 1.6, meters * proj.scale);

  // くすのき通り（敷地の北側を通る道路）
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  polylinePath(ctx, proj, KUSUNOKI_POINTS);
  ctx.strokeStyle = 'rgba(48, 58, 78, 0.9)';
  ctx.lineWidth = lw(KUSUNOKI_HALF_W * 2);
  ctx.stroke();
  ctx.setLineDash([compact ? 3 : 5, compact ? 3 : 5]);
  ctx.strokeStyle = 'rgba(255, 240, 205, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);

  // 敷地の外周
  polygonPath(ctx, proj, GARDEN_PRECINCT);
  ctx.fillStyle = compact ? 'rgba(31, 48, 76, 0.88)' : 'rgba(28, 44, 70, 0.86)';
  ctx.fill();

  // 広場・エリアの下地
  {
    const a = proj.project(CLOCK_PLAZA.xMin, CLOCK_PLAZA.zMin);
    const b = proj.project(CLOCK_PLAZA.xMax, CLOCK_PLAZA.zMax);
    ctx.fillStyle = 'rgba(242, 200, 121, 0.1)';
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  {
    const a = proj.project(SAPPO_SQUARE.xMin, SAPPO_SQUARE.zMin);
    const b = proj.project(SAPPO_SQUARE.xMax, SAPPO_SQUARE.zMax);
    ctx.fillStyle = 'rgba(86, 142, 94, 0.3)';
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.strokeStyle = 'rgba(150, 206, 150, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x - 1, b.y - a.y - 1);
  }
  {
    const a = proj.project(CHATEAU_PLAZA.xMin, CHATEAU_PLAZA.zMin);
    const b = proj.project(CHATEAU_PLAZA.xMax, CHATEAU_PLAZA.zMax);
    ctx.fillStyle = 'rgba(214, 188, 150, 0.12)';
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  // センター広場 B1（地下・斜線）
  polygonPath(ctx, proj, CENTER_COURT);
  ctx.fillStyle = 'rgba(62, 104, 160, 0.62)';
  ctx.fill();
  drawHatch(ctx, proj, CENTER_COURT, compact ? 5 : 7);
  ctx.strokeStyle = 'rgba(160, 204, 255, 0.75)';
  ctx.lineWidth = compact ? 1.1 : 1.4;
  ctx.stroke();

  // プロムナード・並木道・スロープ
  polylinePath(ctx, proj, PROMENADE_POINTS);
  ctx.strokeStyle = 'rgba(224, 200, 150, 0.26)';
  ctx.lineWidth = lw(PROMENADE_HALF_W * 2);
  ctx.stroke();

  polylinePath(ctx, proj, PLATANUS_POINTS);
  ctx.strokeStyle = 'rgba(224, 200, 150, 0.24)';
  ctx.lineWidth = lw(PLATANUS_HALF_W * 2);
  ctx.stroke();

  // 坂道のプロムナード（赤絨毯＋幅 12m）
  polylinePath(ctx, proj, SLOPE_POINTS);
  ctx.strokeStyle = 'rgba(244, 205, 135, 0.5)';
  ctx.lineWidth = lw(SLOPE_HALF_W * 2) + 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(178, 56, 56, 0.72)';
  ctx.lineWidth = lw(SLOPE_HALF_W * 2);
  ctx.stroke();

  // センター広場 B1 → シャトー広場のスロープ
  polylinePath(ctx, proj, [{ x: RAMP.x1, z: RAMP.z1 }, { x: RAMP.x2, z: RAMP.z2 }]);
  ctx.strokeStyle = 'rgba(214, 180, 128, 0.62)';
  ctx.lineWidth = lw(RAMP.halfW * 2);
  ctx.stroke();

  // 建物の輪郭
  const drawBuilding = (pts: Vec2[], fill: string, stroke: string, line = 1.1): void => {
    polygonPath(ctx, proj, pts);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = line;
    ctx.stroke();
  };
  drawBuilding(PAVILION_POLY, 'rgba(220, 200, 164, 0.5)', 'rgba(255, 242, 216, 0.65)');
  drawBuilding(CHATEAU_POLY, 'rgba(196, 170, 140, 0.5)', 'rgba(255, 228, 190, 0.6)');
  drawBuilding(MUSEUM_POLY, 'rgba(132, 168, 210, 0.32)', 'rgba(170, 204, 240, 0.55)');
  drawBuilding(BRICK_END_POLY, 'rgba(178, 96, 72, 0.5)', 'rgba(240, 170, 140, 0.55)');
  drawBuilding(
    rectPolygon(GARDEN_HALL.cx, GARDEN_HALL.cz, GARDEN_HALL.sx, GARDEN_HALL.sz, GARDEN_HALL.rotY),
    'rgba(214, 198, 170, 0.42)',
    'rgba(255, 236, 205, 0.55)',
  );
  // タワーの基壇と高層シャフト
  drawBuilding(
    rectPolygon(TOWER.cx, TOWER.cz, TOWER.size, TOWER.size, TOWER.rotY),
    compact ? 'rgba(150, 174, 220, 0.25)' : 'rgba(140, 166, 214, 0.26)',
    'rgba(190, 212, 255, 0.55)',
  );
  // タワー1階ロビー
  {
    const a = proj.project(LOBBY.xMin, LOBBY.zMin);
    const b = proj.project(LOBBY.xMax, LOBBY.zMax);
    ctx.fillStyle = 'rgba(242, 200, 121, 0.42)';
    ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.strokeStyle = 'rgba(255, 226, 170, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(a.x + 0.5, a.y + 0.5, b.x - a.x - 1, b.y - a.y - 1);
  }
  // スタート地点の目印
  {
    const s = proj.project(START.x, START.z);
    ctx.beginPath();
    ctx.arc(s.x, s.y, compact ? 2 : 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fill();
  }

  // 外周のアウトライン
  polygonPath(ctx, proj, GARDEN_PRECINCT);
  ctx.strokeStyle = 'rgba(242, 200, 121, 0.88)';
  ctx.lineWidth = compact ? 1.3 : 1.7;
  ctx.stroke();

  // クリスマスツリー
  {
    const t = proj.project(TREE.x, TREE.z);
    const r = compact ? 4.2 : 5.6;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 210, 120, 0.2)';
    ctx.fill();
    drawStar(ctx, t.x, t.y, r);
    ctx.fillStyle = '#ffd27d';
    ctx.fill();
    ctx.strokeStyle = '#5a3a12';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 全体マップのラベル・凡例まわり
  if (!compact) {
    const fontSize = Math.max(10, Math.min(13, cssW / 46));
    for (const label of LABELS) drawLabel(ctx, proj, label, fontSize);
    // 北とスケール
    ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2c879';
    ctx.fillText('N ↑', 12, 16);
    const bar = 50 * proj.scale;
    ctx.strokeStyle = 'rgba(244, 234, 216, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, cssH - 14);
    ctx.lineTo(14 + bar, cssH - 14);
    ctx.moveTo(14, cssH - 18);
    ctx.lineTo(14, cssH - 10);
    ctx.moveTo(14 + bar, cssH - 18);
    ctx.lineTo(14 + bar, cssH - 10);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244, 234, 216, 0.8)';
    ctx.font = `600 ${Math.max(9, fontSize - 1)}px system-ui, sans-serif`;
    ctx.fillText('50 m', 16 + bar, cssH - 14);
  } else {
    ctx.font = "700 10px system-ui, sans-serif";
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(242, 200, 121, 0.9)';
    ctx.fillText('N↑', 6, 5);
  }

  // R8.24: 移動先のピン（全体マップのみ）と選択マーカー
  if (!compact) {
    drawDestinationPins(ctx, proj, destinations, selected);
    if (selected) drawSelectionMarker(ctx, proj, selected);
  }

  // 現在地（最後に描いて最前面へ）
  drawPlayer(ctx, proj, player, compact);
}

/** ミニマップ用（軽量・ラベルなし） */
export function drawMinimap(canvas: HTMLCanvasElement, player: MapPlayer): void {
  drawGardenMap(canvas, player, { compact: true });
}
