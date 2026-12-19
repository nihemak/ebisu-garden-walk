import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addBox,
  addCorridorColliders,
  addInstances,
  addPlane,
  addRibbon,
  addSign,
  addWallRibbon,
  offsetPoints,
  type InstanceItem,
} from './helpers';
import {
  BELT,
  CENTER_OPENING_HOLE,
  ESC_B,
  GARDEN_Y,
  SKYWALK_HALF_W,
  SKYWALK_POINTS,
  SKYWALK_Y,
  sampleSkywalk,
  type Vec2,
} from './layout';
import type { WorldContext } from './context';
import { createRng } from './rng';
import { createPlaneMat } from './garden_common';
import { addBandStrip, addChordBox, offsetPolyline, sharedMat } from './garden_util';

const HALF = SKYWALK_HALF_W; // 4.0
const KICK_H = 1.05; // 腰壁の高さ
const GLASS_H = 1.9; // 窓ガラスの高さ
const HEAD_Y = SKYWALK_Y + KICK_H + GLASS_H; // 18.15（窓の上端）
const CEIL_BASE = SKYWALK_Y + 3.35; // 18.55（壁の天端・傾斜天井の外側）
const SPINE_Y = SKYWALK_Y + 4.4; // 19.6（中央の天井スパイン）
const SPINE_HALF = 1.45;
const LANDING_CEIL = SKYWALK_Y + 2.8; // 18.0（折れ曲がりランディングの低い天井）
const HALL_LEN = 18.0; // 終点のガーデン側エントランスホールの長さ

/** 距離 s の地点の座標・接線・右法線（右法線は (-tz, tx)） */
function sampleAt(s: number): { x: number; z: number; tx: number; tz: number; rx: number; rz: number } {
  const p = sampleSkywalkByS(s);
  return { x: p.x, z: p.z, tx: p.tx, tz: p.tz, rx: -p.tz, rz: p.tx };
}

/** s0〜s1 の区間のポリライン（両端は補間点、途中の頂点を含む） */
function polylineSlice(points: Vec2[], s0: number, s1: number): Vec2[] {
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const at = (s: number): Vec2 => {
    for (let i = 0; i < points.length - 1; i++) {
      if (s <= cum[i + 1] || i === points.length - 2) {
        const len = cum[i + 1] - cum[i] || 1e-6;
        const t = Math.max(0, Math.min(1, (s - cum[i]) / len));
        return { x: points[i].x + (points[i + 1].x - points[i].x) * t, z: points[i].z + (points[i + 1].z - points[i].z) * t };
      }
    }
    return points[points.length - 1];
  };
  const out: Vec2[] = [at(s0)];
  for (let i = 1; i < points.length - 1; i++) {
    if (cum[i] > s0 + 0.05 && cum[i] < s1 - 0.05) out.push(points[i]);
  }
  out.push(at(s1));
  return out;
}

/** Zone D: 恵比寿スカイウォーク（R2: 実映像の内装・動く歩道・ランディング・終点ホールに合わせて再構築） */
export function buildSkywalk(ctx: WorldContext): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(2202);
  const pts = SKYWALK_POINTS;
  const total = sampleSkywalk(0, 0).total;
  const len1 = Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z);
  const len2 = Math.hypot(pts[2].x - pts[1].x, pts[2].z - pts[1].z);
  const S1 = len1; // 折れ曲がりランディング開始（約 174.8m）
  const S2 = len1 + len2; // ランディング終了（約 194.4m）
  const HALL_S = total - HALL_LEN; // 終点ホール開始（約 334.6m）
  const glass = mats.glassTint as THREE.MeshStandardMaterial;
  const teal = mats.tealMetal as THREE.MeshStandardMaterial;
  const ceilingMat = sharedMat('brightCeiling', () =>
    new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 0.75, side: THREE.DoubleSide, emissive: '#9a8c70', emissiveIntensity: 0.85 }),
  );

  // ============================================================
  // 床: ダークなベルト台座 → ブラウン菱形タイルの歩行帯 → ランディング/終点ホールのグレー大タイル
  // ============================================================
  addRibbon(scene, { material: mats.concreteDark, points: pts, halfW: HALF, y: () => SKYWALK_Y, vScale: 3.4, uvAcross: 2.4, name: 'skywalk-floor-bed' });
  const laneFloorMat = new THREE.MeshStandardMaterial({
    map: tex.brownDiamondFloor,
    color: '#f0e4d8',
    roughness: 0.5,
    metalness: 0.06,
    emissive: '#5f5044',
    emissiveIntensity: 0.45,
  });
  // 中央の歩行帯（幅 約 2.64m）と左右の外側歩行帯（ベルトと窓の間）
  addRibbon(scene, { material: laneFloorMat, points: pts, halfW: 1.32, y: () => SKYWALK_Y + 0.022, vScale: 3.0, uvAcross: 1.2, name: 'skywalk-walk-lane-center' });
  for (const side of [1, -1]) {
    const edgePts = offsetPoints(pts, side * 3.3);
    addRibbon(scene, { material: laneFloorMat, points: edgePts, halfW: 0.68, y: () => SKYWALK_Y + 0.022, vScale: 3.0, uvAcross: 0.62, name: 'skywalk-walk-lane-outer' });
  }
  // 折れ曲がりランディングの明るいグレー大タイル（低い天井とセット）
  const landingPts = polylineSlice(pts, S1, S2);
  addRibbon(scene, { material: mats.tileFloor, points: landingPts, halfW: HALF - 0.02, y: () => SKYWALK_Y + 0.048, vScale: 2.4, uvAcross: 2, name: 'skywalk-landing-floor' });
  // 終点のエントランスホールのグレー大タイル床
  const hallPts = polylineSlice(pts, HALL_S, total + 0.2);
  addRibbon(scene, { material: mats.tileFloor, points: hallPts, halfW: HALF - 0.02, y: () => SKYWALK_Y + 0.05, vScale: 2.4, uvAcross: 2, name: 'skywalk-hall-floor' });

  // ============================================================
  // 動く歩道: 2 レーンが中央歩行帯を挟んで並ぶ（手前区間と折れ曲がり先の 2 区間に分割）
  // ============================================================
  const prefixPts = polylineSlice(pts, BELT.sStart, BELT.sLanding0);
  const suffixPts = polylineSlice(pts, BELT.sLanding1, BELT.sHallStart);
  const seamItems: InstanceItem[] = [];
  const laneCenter = (BELT.inner + BELT.outer) / 2; // 2.0
  const laneHalf = (BELT.outer - BELT.inner) / 2 + 0.02; // 0.6
  const makeBelt = (speed: number, laneName: string): void => {
    const lateral = speed > 0 ? laneCenter : -laneCenter;
    const beltTex = ctx.tex.belt.clone();
    beltTex.wrapS = THREE.RepeatWrapping;
    beltTex.wrapT = THREE.RepeatWrapping;
    beltTex.needsUpdate = true;
    const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, color: '#aeb6c0', roughness: 0.72, metalness: 0.25, emissive: '#232a30', emissiveIntensity: 0.4 });
    ctx.beltMaterials.push({ material: beltMat, speed, scale: 2.2 });
    for (const slice of [prefixPts, suffixPts]) {
      const lanePts = offsetPoints(slice, lateral);
      addRibbon(scene, { material: beltMat, points: lanePts, halfW: laneHalf, y: () => SKYWALK_Y + 0.045, vScale: 2.2, uvAcross: 1, name: laneName });
      // ターコイズのスカート（縁取り）とイエローの安全ライン
      for (const edge of [laneCenter + 0.64, laneCenter - 0.64]) {
        const ePts = offsetPoints(slice, speed > 0 ? edge : -edge);
        addRibbon(scene, { material: teal, points: ePts, halfW: 0.085, y: () => SKYWALK_Y + 0.06, vScale: 4, name: 'belt-teal-skirt' });
        addRibbon(scene, { material: mats.glowGreen, points: ePts, halfW: 0.022, y: () => SKYWALK_Y + 0.074, vScale: 4, name: 'belt-teal-glow' });
      }
      const yellowPts = offsetPoints(slice, speed > 0 ? laneCenter - 0.72 : -(laneCenter - 0.72));
      addRibbon(scene, { material: mats.glowGold, points: yellowPts, halfW: 0.032, y: () => SKYWALK_Y + 0.062, vScale: 4, name: 'belt-yellow-line' });
    }
    // ベルトの継ぎ目（横桟）
    for (const [a, b] of [
      [BELT.sStart + 6, BELT.sLanding0 - 2],
      [BELT.sLanding1 + 4, BELT.sHallStart - 2],
    ]) {
      for (let s = a; s < b; s += 13.5) {
        const p = sampleAt(s);
        seamItems.push({ x: p.x + p.rx * lateral, y: SKYWALK_Y + 0.068, z: p.z + p.rz * lateral, sx: 0.11, sy: 0.02, sz: laneHalf * 2 - 0.06, rotY: Math.atan2(p.tx, p.tz) });
      }
    }
  };
  makeBelt(BELT.speed, 'belt-forward');
  makeBelt(-BELT.speed, 'belt-backward');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, seamItems, 'belt-seams');
  // 歩行帯〜ベルト間の白い境界ライン（床のアクセント）
  for (const lat of [-1.38, 1.38]) {
    addRibbon(scene, { material: mats.stoneLight, points: offsetPoints(pts, lat), halfW: 0.045, y: () => SKYWALK_Y + 0.05, vScale: 4, name: 'skywalk-lane-edge' });
  }

  // ============================================================
  // 壁・窓: 腰壁（明るい石＋ターコイズの手すり）、大窓、ターコイズの縦枠・方立・ヘッダー
  // ============================================================
  for (const side of [1, -1]) {
    const wallOff = side * (HALF + 0.02);
    addWallRibbon(scene, { material: mats.creamStone, points: pts, offset: wallOff, height: KICK_H, y: () => SKYWALK_Y, name: 'skywalk-kickwall' });
    addWallRibbon(scene, { material: glass, points: pts, offset: side * HALF, height: GLASS_H, y: () => SKYWALK_Y + KICK_H, name: 'skywalk-glass' });
    // 窓の上端のターコイズのヘッダー（外壁のファシアも兼ねる）
    addWallRibbon(scene, { material: teal, points: pts, offset: wallOff, height: CEIL_BASE - HEAD_Y + 0.28, y: () => HEAD_Y, name: 'skywalk-header' });
    // 窓台の上を走るターコイズのスリットと手すり
    addWallRibbon(scene, { material: teal, points: pts, offset: side * (HALF - 0.03), height: 0.14, y: () => SKYWALK_Y + KICK_H - 0.06, name: 'skywalk-sill-teal' });
    addWallRibbon(scene, { material: mats.creamStone, points: pts, offset: side * (HALF - 0.3), height: 0.07, y: () => SKYWALK_Y + KICK_H - 0.12, name: 'skywalk-sill-shelf' });
    // 中間の横桟（ターコイズ）
    addWallRibbon(scene, { material: teal, points: pts, offset: side * (HALF - 0.015), height: 0.075, y: () => SKYWALK_Y + KICK_H + GLASS_H * 0.56, name: 'skywalk-transom' });
  }

  // 縦枠・ターコイズのピア・方立・棚・壁面ライトボックス（インスタンス／個別メッシュ）
  const pierItems: InstanceItem[] = [];
  const mullionItems: InstanceItem[] = [];
  const shelfItems: InstanceItem[] = [];
  const ventItems: InstanceItem[] = [];
  const ceilingLampItems: InstanceItem[] = [];
  const wallLampItems: InstanceItem[] = [];
  const potItems: InstanceItem[] = [];
  const plantItems: InstanceItem[] = [];
  const posterFloorY = SKYWALK_Y + 0.06;
  const posterMats: THREE.Material[] = [mats.posterSun, mats.posterBlue, mats.posterRed];
  let posterIdx = 0;
  for (let s = 2.2; s <= total - 1.0; s += 4.6) {
    const p = sampleAt(s);
    const rotAlong = Math.atan2(p.tx, p.tz); // ローカル Z を進行方向へ
    for (const side of [1, -1]) {
      const lat = side * (HALF - 0.12);
      const px = p.x + p.rx * lat;
      const pz = p.z + p.rz * lat;
      // 縦のターコイズ枠（細い方立）
      mullionItems.push({ x: px, y: SKYWALK_Y + KICK_H + GLASS_H * 0.5, z: pz, sx: 0.2, sy: GLASS_H + 0.1, sz: 0.16, rotY: rotAlong });
      // 太いピア（窓の間のターコイズ柱）: 2 スパンごと
      if (Math.round((s - 2.2) / 4.6) % 2 === 0) {
        pierItems.push({ x: p.x + p.rx * (side * (HALF - 0.16)), y: SKYWALK_Y + 1.6, z: p.z + p.rz * (side * (HALF - 0.16)), sx: 0.36, sy: 3.2, sz: 0.72, rotY: rotAlong });
        // 窓際の白い棚（植栽を置く）
        shelfItems.push({ x: p.x + p.rx * (side * (HALF - 0.62)), y: SKYWALK_Y + 1.24, z: p.z + p.rz * (side * (HALF - 0.62)), sx: 0.72, sy: 0.09, sz: 2.3, rotY: rotAlong });
      }
    }
    // 天井の照明・換気口（中央スパインの左右）
    ceilingLampItems.push({ x: p.x + p.rx * 0.62, y: SPINE_Y - 0.055, z: p.z + p.rz * 0.62, sx: 0.14, sy: 0.05, sz: 3.1, rotY: rotAlong });
    ceilingLampItems.push({ x: p.x - p.rx * 0.62, y: SPINE_Y - 0.055, z: p.z - p.rz * 0.62, sx: 0.14, sy: 0.05, sz: 3.1, rotY: rotAlong });
    ventItems.push({ x: p.x + p.rx * 1.15, y: SPINE_Y - 0.03, z: p.z + p.rz * 1.15, sx: 0.26, sy: 0.04, sz: 0.9, rotY: rotAlong });
    ventItems.push({ x: p.x - p.rx * 1.15, y: SPINE_Y - 0.03, z: p.z - p.rz * 1.15, sx: 0.26, sy: 0.04, sz: 0.9, rotY: rotAlong });
    // 壁際のコーブ照明（リブの内側）
    for (const side of [1, -1]) {
      wallLampItems.push({
        x: p.x + p.rx * (side * (HALF - 0.22)),
        y: HEAD_Y - 0.14,
        z: p.z + p.rz * (side * (HALF - 0.22)),
        sx: 0.07,
        sy: 0.1,
        sz: 4.3,
        rotY: rotAlong,
      });
    }
    // 左側の壁面には大型ライトボックス・ポスター（スパンおき・ランディング/ホール区間を除く）
    const inLanding = s > S1 - 2.5 && s < S2 + 2.5;
    const inHall = s > HALL_S - 1.0;
    const bay = Math.round((s - 2.2) / 4.6);
    if (!inLanding && !inHall && bay % 2 === 1) {
      const side = -1;
      const lat = side * (HALF - 0.3);
      const fx = p.x + p.rx * lat;
      const fz = p.z + p.rz * lat;
      addBox(scene, { material: mats.metalDark, cx: fx - p.rx * 0.02, cz: fz - p.rz * 0.02, sx: 0.1, sy: 2.24, sz: 1.46, y0: SKYWALK_Y + 0.82, y1: SKYWALK_Y + 3.06, rotY: rotAlong, name: 'skywalk-poster-frame' });
      const mat = posterMats[posterIdx % posterMats.length];
      posterIdx++;
      addPlane(scene, mat, 1.28, 2.06, fx + p.rx * 0.05, SKYWALK_Y + 1.94, fz + p.rz * 0.05, Math.atan2(p.rx, p.rz), 0, 'skywalk-poster-lightbox');
    }
    // 窓際の棚の植栽（ピアの位置に置く）
    if (bay % 4 === 2) {
      for (const side of [1, -1]) {
        const lat = side * (HALF - 0.66);
        const px = p.x + p.rx * lat;
        const pz = p.z + p.rz * lat;
        potItems.push({ x: px, y: SKYWALK_Y + 1.53, z: pz, sx: 0.2, sy: 0.2, sz: 0.14, rotY: rotAlong });
        plantItems.push({ x: px, y: SKYWALK_Y + 1.82, z: pz, sx: 0.28, sy: 0.32, sz: 0.26, rotY: rotAlong });
      }
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), teal, pierItems, 'skywalk-teal-piers');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), teal, mullionItems, 'skywalk-teal-mullions');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, shelfItems, 'skywalk-window-shelves');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, ventItems, 'skywalk-ceiling-vents');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWhite, ceilingLampItems, 'skywalk-ceiling-lamps');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowSoft, wallLampItems, 'skywalk-cove-lamps');
  addInstances(scene, new THREE.CylinderGeometry(1, 0.8, 1, 8), mats.brick, potItems, 'skywalk-sill-pots');
  addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, plantItems, 'skywalk-sill-plants');

  // ============================================================
  // 天井: 中央のダークグレーのスパイン＋左右の傾斜したスカイライト/白パネルの翼＋白い垂木
  // ============================================================
  addRibbon(scene, { material: mats.roofSlate, points: pts, halfW: SPINE_HALF, y: () => SPINE_Y, vScale: 4, uvAcross: 1.2, name: 'skywalk-ceiling-spine' });
  // 左側（進行方向に対する左 = ヘルパーの正オフセット）: 白いパネルの傾斜天井、右側: ガラスのスカイライト
  addBandStrip(scene, pts, SPINE_HALF, SPINE_Y + 0.02, HALF + 0.05, CEIL_BASE + 0.02, mats.creamStone, 'skywalk-ceiling-panels-left', 4);
  addBandStrip(scene, pts, -SPINE_HALF, SPINE_Y + 0.02, -(HALF + 0.05), CEIL_BASE + 0.02, mats.glassRoof, 'skywalk-ceiling-skylight-right', 4);
  // スパインと翼の境の白い梁（左右の縦梁）と外側の壁頂の梁
  const innerL = offsetPolyline(pts, SPINE_HALF);
  const innerR = offsetPolyline(pts, -SPINE_HALF);
  const outerL = offsetPolyline(pts, HALF + 0.05);
  const outerR = offsetPolyline(pts, -(HALF + 0.05));
  for (const [arr, y] of [
    [innerL, SPINE_Y + 0.03],
    [innerR, SPINE_Y + 0.03],
    [outerL, CEIL_BASE + 0.05],
    [outerR, CEIL_BASE + 0.05],
  ] as [Vec2[], number][]) {
    for (let i = 0; i < arr.length - 1; i++) {
      addChordBox(scene, { x: arr[i].x, y, z: arr[i].z }, { x: arr[i + 1].x, y, z: arr[i + 1].z }, 0.2, 0.26, mats.creamStone, 'skywalk-roof-beam');
    }
  }
  // 垂木（リブ）: 4.6m ごとに左右の傾斜天井を横切る白い角材
  for (let s = 1.2; s <= total + 0.2; s += 4.6) {
    const p = sampleAt(s);
    for (const side of [1, -1]) {
      const innerLat = side * SPINE_HALF;
      const outerLat = side * (HALF + 0.06);
      addChordBox(
        scene,
        { x: p.x + p.rx * innerLat, y: SPINE_Y + 0.04, z: p.z + p.rz * innerLat },
        { x: p.x + p.rx * outerLat, y: CEIL_BASE + 0.05, z: p.z + p.rz * outerLat },
        0.17,
        0.22,
        mats.creamStone,
        'skywalk-rafter',
      );
    }
  }
  // 傾斜天井（左側の白パネル）に埋め込む細長い発光ライン
  for (let s = 4.6; s <= total - 2; s += 4.6) {
    const p = sampleAt(s);
    const tm = 0.55;
    addChordBox(
      scene,
      { x: p.x + p.rx * (SPINE_HALF + (HALF - SPINE_HALF) * tm), y: CEIL_BASE + (SPINE_Y - CEIL_BASE) * (tm * 0.7) + 0.06, z: p.z + p.rz * (SPINE_HALF + (HALF - SPINE_HALF) * tm) },
      { x: p.x + p.rx * (SPINE_HALF + (HALF - SPINE_HALF) * 0.82), y: CEIL_BASE + (SPINE_Y - CEIL_BASE) * (0.82 * 0.7) + 0.06, z: p.z + p.rz * (SPINE_HALF + (HALF - SPINE_HALF) * 0.82) },
      0.02,
      0.03,
      mats.glowSoft,
      'skywalk-panel-light',
    );
  }

  // ============================================================
  // 折れ曲がりランディング: 低い白い天井、四角いパネル照明、デジタルサイネージ、ベンチ、案内カウンター
  // ============================================================
  {
    addRibbon(scene, { material: ceilingMat, points: landingPts, halfW: HALF + 0.06, y: () => LANDING_CEIL, vScale: 4, uvAcross: 2, name: 'skywalk-landing-ceiling' });
    const panelItems: InstanceItem[] = [];
    const downItems: InstanceItem[] = [];
    for (const s of [S1 + 3.2, S1 + 7.6, S1 + 12.0, S1 + 16.4]) {
      const p = sampleAt(s);
      const rot = Math.atan2(p.tx, p.tz);
      for (const lat of [-2.3, -0.75, 0.75, 2.3]) {
        panelItems.push({ x: p.x + p.rx * lat, y: LANDING_CEIL - 0.055, z: p.z + p.rz * lat, sx: 1.25, sy: 0.05, sz: 0.52, rotY: rot });
      }
      for (const lat of [-3.45, 3.45]) {
        for (const ds of [-0.9, 0.9]) {
          downItems.push({ x: p.x + p.rx * lat + p.tx * ds, y: LANDING_CEIL - 0.05, z: p.z + p.rz * lat + p.tz * ds, sx: 0.15, sy: 0.05, sz: 0.15 });
        }
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWhite, panelItems, 'skywalk-landing-light-panels');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 12), mats.glowSoft, downItems, 'skywalk-landing-downlights');
    // ランディング前後のターコイズの門型フレーム（天井の切り替わりを明確に）
    for (const s of [S1 - 0.2, S2 + 0.2]) {
      const p = sampleAt(s);
      const y = LANDING_CEIL + 0.08;
      addChordBox(scene, { x: p.x - p.rx * (HALF + 0.05), y, z: p.z - p.rz * (HALF + 0.05) }, { x: p.x + p.rx * (HALF + 0.05), y, z: p.z + p.rz * (HALF + 0.05) }, 0.3, 0.42, teal, 'skywalk-landing-portal-beam');
      for (const side of [1, -1]) {
        const lat = side * (HALF - 0.18);
        addBox(scene, { material: teal, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.34, sz: 0.34, y0: SKYWALK_Y, y1: LANDING_CEIL + 0.05, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-landing-portal-post' });
      }
      // 天井の上の隙間を隠す白い垂れ壁
      addChordBox(scene, { x: p.x - p.rx * HALF, y: CEIL_BASE - 0.2, z: p.z - p.rz * HALF }, { x: p.x + p.rx * HALF, y: CEIL_BASE - 0.2, z: p.z + p.rz * HALF }, 0.26, 0.6, mats.creamStone, 'skywalk-landing-bulkhead');
    }
    // デジタルサイネージ（左右の壁、進行方向を向く）
    const screens: [number, number, THREE.Material][] = [
      [S1 + 5.4, -1, mats.posterSun],
      [S1 + 10.0, -1, mats.posterBlue],
      [S1 + 14.6, -1, mats.posterRed],
      [S1 + 7.6, 1, mats.posterBlue],
      [S1 + 13.2, 1, mats.posterSun],
    ];
    for (const [s, side, mat] of screens) {
      const p = sampleAt(s);
      const lat = side * (HALF - 0.3);
      const fx = p.x + p.rx * lat;
      const fz = p.z + p.rz * lat;
      addBox(scene, { material: mats.metalDark, cx: fx - p.rx * side * 0.04, cz: fz - p.rz * side * 0.04, sx: 0.1, sy: 1.42, sz: 2.36, y0: SKYWALK_Y + 1.3, y1: SKYWALK_Y + 2.72, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-landing-screen-frame' });
      addPlane(scene, mat, 2.2, 1.26, fx - p.rx * side * 0.1, SKYWALK_Y + 2.01, fz - p.rz * side * 0.1, Math.atan2(-p.rx * side, -p.rz * side), 0, 'skywalk-landing-screen');
    }
    // ベンチ（左右の壁際）と案内板、観葉植物
    for (const [s, side] of [
      [S1 + 8.6, 1],
      [S1 + 16.8, 1],
      [S1 + 18.0, -1],
    ] as [number, number][]) {
      const p = sampleAt(s);
      const lat = side * (HALF - 0.72);
      const rot = Math.atan2(p.tx, p.tz);
      addBox(scene, { material: mats.creamStone, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.58, sy: 0.1, sz: 2.3, y0: SKYWALK_Y + 0.42, y1: SKYWALK_Y + 0.52, rotY: rot, name: 'skywalk-landing-bench-seat' });
      addBox(scene, { material: teal, cx: p.x + p.rx * (lat + side * 0.26), cz: p.z + p.rz * (lat + side * 0.26), sx: 0.1, sy: 0.62, sz: 2.3, y0: SKYWALK_Y + 0.42, y1: SKYWALK_Y + 1.04, rotY: rot, name: 'skywalk-landing-bench-back' });
      for (const off of [-0.85, 0.85]) {
        addBox(scene, { material: teal, cx: p.x + p.rx * lat + p.tx * off, cz: p.z + p.rz * lat + p.tz * off, sx: 0.5, sy: 0.42, sz: 0.08, y0: SKYWALK_Y, y1: SKYWALK_Y + 0.42, rotY: rot, name: 'skywalk-landing-bench-leg' });
      }
    }
    // 情報コーナーの小さなカウンター（ランディング右側）
    {
      const s = S1 + 11.8;
      const p = sampleAt(s);
      const lat = -(HALF - 0.95);
      const rot = Math.atan2(p.tx, p.tz);
      const cx = p.x + p.rx * lat;
      const cz = p.z + p.rz * lat;
      addBox(scene, { material: mats.woodDark, cx, cz, sx: 0.72, sy: 1.0, sz: 2.6, y0: SKYWALK_Y, y1: SKYWALK_Y + 1.0, rotY: rot, name: 'skywalk-landing-kiosk' });
      addBox(scene, { material: mats.creamStone, cx, cz, sx: 0.9, sy: 0.1, sz: 2.85, y0: SKYWALK_Y + 1.0, y1: SKYWALK_Y + 1.1, rotY: rot, name: 'skywalk-landing-kiosk-top' });
      addPlane(scene, mats.glowBlue, 0.62, 0.42, cx + p.rx * 0.48, SKYWALK_Y + 1.15, cz + p.rz * 0.48, Math.atan2(p.rx, p.rz), 0, 'skywalk-kiosk-display');
    }
    // 植栽（プランター）
    for (const [s, side] of [
      [S1 + 2.2, 1],
      [S1 + 2.2, -1],
      [S1 + 17.6, -1],
    ] as [number, number][]) {
      const p = sampleAt(s);
      const lat = side * (HALF - 0.55);
      addBox(scene, { material: mats.stoneDark, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.6, sy: 0.52, sz: 0.9, y0: SKYWALK_Y, y1: SKYWALK_Y + 0.52, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-landing-planter' });
      plantItems.push({ x: p.x + p.rx * lat, y: SKYWALK_Y + 0.92, z: p.z + p.rz * lat, sx: 0.38, sy: 0.5, sz: 0.46 });
    }
    addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, plantItems.slice(-3), 'skywalk-landing-plants');
  }

  // ============================================================
  // 吊り下げバナー（ランディング手前と折れ曲がり先）
  // ============================================================
  for (const s of [52, 118, 252]) {
    const p = sampleAt(s);
    const rotFace = Math.atan2(-p.tx, -p.tz);
    addSign(scene, mats.sign_skyBanner, 4.2, 0.95, p.x, SKYWALK_Y + 3.32, p.z, rotFace, 'skywalk-hanging-banner');
    for (const lat of [-1.75, 1.75]) {
      addBox(scene, { material: mats.metalDark, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.035, sz: 0.035, y0: SKYWALK_Y + 3.8, y1: SPINE_Y, name: 'skywalk-banner-rod' });
    }
  }

  // ============================================================
  // 終点のガーデン側エントランスホール（HALL_S〜終点）: 低いグレーの天井、ダウンライト、案内カウンター、自販機、植栽
  // ============================================================
  {
    const hallCeilMat = sharedMat('hallCeilGrey', () =>
      new THREE.MeshStandardMaterial({ color: '#6f7782', roughness: 0.82, side: THREE.DoubleSide, emissive: '#4a515c', emissiveIntensity: 0.62 }),
    );
    addRibbon(scene, { material: hallCeilMat, points: hallPts, halfW: HALF + 0.06, y: () => LANDING_CEIL + 0.04, vScale: 4, uvAcross: 2, name: 'skywalk-hall-ceiling' });
    const hallDown: InstanceItem[] = [];
    const hallPanels: InstanceItem[] = [];
    const hallVents: InstanceItem[] = [];
    for (let s = HALL_S + 1.6; s < total - 0.5; s += 2.2) {
      const p = sampleAt(s);
      const rot = Math.atan2(p.tx, p.tz);
      for (const lat of [-3.1, -1.0, 1.0, 3.1]) {
        hallDown.push({ x: p.x + p.rx * lat, y: LANDING_CEIL - 0.03, z: p.z + p.rz * lat, sx: 0.16, sy: 0.05, sz: 0.16 });
      }
      if (Math.round((s - HALL_S) / 2.2) % 3 === 0) {
        for (const lat of [-2.05, 2.05]) {
          hallPanels.push({ x: p.x + p.rx * lat, y: LANDING_CEIL - 0.02, z: p.z + p.rz * lat, sx: 1.25, sy: 0.04, sz: 0.7, rotY: rot });
        }
      }
      if (Math.round((s - HALL_S) / 2.2) % 4 === 1) {
        for (const lat of [-0.1, 0.1]) {
          hallVents.push({ x: p.x + p.rx * lat, y: LANDING_CEIL - 0.01, z: p.z + p.rz * lat, sx: 0.14, sy: 0.03, sz: 1.2, rotY: rot });
        }
      }
    }
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 12), mats.glowSoft, hallDown, 'skywalk-hall-downlights');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWhite, hallPanels, 'skywalk-hall-light-panels');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, hallVents, 'skywalk-hall-vents');
    // ホール入口のターコイズの門型フレーム
    {
      const p = sampleAt(HALL_S - 0.15);
      addChordBox(scene, { x: p.x - p.rx * (HALF + 0.05), y: LANDING_CEIL + 0.12, z: p.z - p.rz * (HALF + 0.05) }, { x: p.x + p.rx * (HALF + 0.05), y: LANDING_CEIL + 0.12, z: p.z + p.rz * (HALF + 0.05) }, 0.3, 0.42, teal, 'skywalk-hall-portal-beam');
      for (const side of [1, -1]) {
        const lat = side * (HALF - 0.18);
        addBox(scene, { material: teal, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.34, sz: 0.34, y0: SKYWALK_Y, y1: LANDING_CEIL + 0.1, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-hall-portal-post' });
      }
      addChordBox(scene, { x: p.x - p.rx * HALF, y: CEIL_BASE - 0.2, z: p.z - p.rz * HALF }, { x: p.x + p.rx * HALF, y: CEIL_BASE - 0.2, z: p.z + p.rz * HALF }, 0.26, 0.6, mats.creamStone, 'skywalk-hall-bulkhead');
    }
    // 案内カウンター（動画の「YEBISU GARDEN PLACE」インフォメーション風・創作）
    {
      const s = HALL_S + 6.8;
      const p = sampleAt(s);
      const lat = -(HALF - 1.05);
      const rot = Math.atan2(p.tx, p.tz);
      const cx = p.x + p.rx * lat;
      const cz = p.z + p.rz * lat;
      const inward = { x: p.rx, z: p.rz };
      addBox(scene, { material: mats.woodDark, cx, cz, sx: 0.9, sy: 1.0, sz: 7.4, y0: SKYWALK_Y, y1: SKYWALK_Y + 1.0, rotY: rot, name: 'skywalk-info-counter-base' });
      addBox(scene, { material: mats.creamStone, cx, cz, sx: 1.15, sy: 0.12, sz: 7.7, y0: SKYWALK_Y + 1.0, y1: SKYWALK_Y + 1.12, rotY: rot, name: 'skywalk-info-counter-top' });
      addBox(scene, { material: mats.creamStone, cx: cx - inward.x * 0.85, cz: cz - inward.z * 0.85, sx: 0.12, sy: 2.6, sz: 7.4, y0: SKYWALK_Y, y1: SKYWALK_Y + 2.6, rotY: rot, name: 'skywalk-info-backwall' });
      addBox(scene, { material: mats.creamStone, cx: cx - inward.x * 0.55, cz: cz - inward.z * 0.55, sx: 1.1, sy: 0.32, sz: 7.9, y0: SKYWALK_Y + 2.6, y1: SKYWALK_Y + 2.92, rotY: rot, name: 'skywalk-info-canopy' });
      addSign(scene, mats.sign_gardenPlace, 3.0, 0.78, cx - inward.x * 0.5, SKYWALK_Y + 2.42, cz - inward.z * 0.5, Math.atan2(inward.x, inward.z), 'sign-skywalk-info-counter');
      // カウンター上の掲示（白い紙・パンフレット風）
      addPlane(scene, mats.glowSoft, 0.5, 0.36, cx + inward.x * 0.58, SKYWALK_Y + 1.32, cz + inward.z * 0.58, Math.atan2(inward.x, inward.z), 0, 'skywalk-info-stand');
      addPlane(scene, mats.glowBlue, 0.62, 0.42, cx + inward.x * 0.58 + p.tx * 1.9, SKYWALK_Y + 1.32, cz + inward.z * 0.58 + p.tz * 1.9, Math.atan2(inward.x, inward.z), 0, 'skywalk-info-screen');
    }
    // 自販機（右壁ぎわに 2 台）
    for (const [s, idx] of [
      [HALL_S + 12.2, 0],
      [HALL_S + 13.7, 1],
    ] as [number, number][]) {
      const p = sampleAt(s);
      const lat = -(HALF - 0.62);
      const rot = Math.atan2(p.tx, p.tz);
      const cx = p.x + p.rx * lat;
      const cz = p.z + p.rz * lat;
      addBox(scene, { material: idx === 0 ? teal : mats.metalDark, cx, cz, sx: 0.72, sy: 1.85, sz: 1.08, y0: SKYWALK_Y, y1: SKYWALK_Y + 1.85, rotY: rot, name: 'skywalk-vending-machine' });
      // 前面のディスプレイ（発光する商品棚風の色面）
      addPlane(scene, mats.glowBlue, 0.82, 0.62, cx + p.rx * 0.38, SKYWALK_Y + 1.38, cz + p.rz * 0.38, Math.atan2(p.rx, p.rz), 0, 'skywalk-vending-display');
      addPlane(scene, mats.glowWhite, 0.82, 0.22, cx + p.rx * 0.38, SKYWALK_Y + 0.95, cz + p.rz * 0.38, Math.atan2(p.rx, p.rz), 0, 'skywalk-vending-shelf');
      addPlane(scene, mats.glowRed, 0.3, 0.1, cx + p.rx * 0.38 + p.tx * 0.2, SKYWALK_Y + 0.66, cz + p.rz * 0.38 + p.tz * 0.2, Math.atan2(p.rx, p.rz), 0, 'skywalk-vending-button');
      addPlane(scene, mats.glowGreen, 0.3, 0.1, cx + p.rx * 0.38 - p.tx * 0.2, SKYWALK_Y + 0.66, cz + p.rz * 0.38 - p.tz * 0.2, Math.atan2(p.rx, p.rz), 0, 'skywalk-vending-button');
    }
    // ホール左壁のポスター・掲示（進行方向を向く）
    {
      const s = HALL_S + 8.2;
      const p = sampleAt(s);
      const lat = HALF - 0.31;
      const fx = p.x + p.rx * lat;
      const fz = p.z + p.rz * lat;
      addBox(scene, { material: mats.metalDark, cx: fx + p.rx * 0.03, cz: fz + p.rz * 0.03, sx: 0.1, sy: 2.32, sz: 1.52, y0: SKYWALK_Y + 0.82, y1: SKYWALK_Y + 3.14, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-hall-poster-frame' });
      addPlane(scene, mats.posterRed, 1.34, 2.14, fx - p.rx * 0.04, SKYWALK_Y + 1.98, fz - p.rz * 0.04, Math.atan2(-p.rx, -p.rz), 0, 'skywalk-hall-poster');
      // ホール入口付近の白い掲示（右壁）
      for (const ds of [-1.4, 1.4]) {
        const q = sampleAt(HALL_S + 2.6 + ds);
        const qlat = -(HALF - 0.3);
        addPlane(scene, mats.glowSoft, 0.52, 0.72, q.x + q.rx * qlat, SKYWALK_Y + 1.95, q.z + q.rz * qlat, Math.atan2(q.rx, q.rz), 0, 'skywalk-hall-notice');
      }
    }
    // 植栽（ホール内の大型プランター）
    for (const [s, side] of [
      [HALL_S + 2.2, 1],
      [HALL_S + 15.8, 1],
      [HALL_S + 15.9, -1],
    ] as [number, number][]) {
      const p = sampleAt(s);
      const lat = side * (HALF - 0.62);
      addBox(scene, { material: mats.brick, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.58, sy: 0.62, sz: 0.58, y0: SKYWALK_Y, y1: SKYWALK_Y + 0.62, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-hall-pot' });
      plantItems.push({ x: p.x + p.rx * lat, y: SKYWALK_Y + 1.16, z: p.z + p.rz * lat, sx: 0.42, sy: 0.56, sz: 0.42 });
    }
    addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, plantItems.slice(-3), 'skywalk-hall-plants');
    // ホール左側の植栽（白い壁ぎわのプランター）
    {
      const s = HALL_S + 10.6;
      const p = sampleAt(s);
      const lat = HALF - 0.68;
      addBox(scene, { material: mats.creamStone, cx: p.x + p.rx * lat, cz: p.z + p.rz * lat, sx: 0.56, sy: 0.5, sz: 1.5, y0: SKYWALK_Y, y1: SKYWALK_Y + 0.5, rotY: Math.atan2(p.tx, p.tz), name: 'skywalk-hall-planter' });
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, [{ x: p.x + p.rx * lat, y: SKYWALK_Y + 0.86, z: p.z + p.rz * lat, sx: 0.34, sy: 0.42, sz: 0.5 }], 'skywalk-hall-planter-plant');
    }
  }

  // ============================================================
  // コリドーの当たり判定・サイン
  // ============================================================
  addCorridorColliders(collision, pts, HALF + 0.08, { startTrim: 0.5, endTrim: 0.4, tag: 'skywalk-wall' });
  // 入口の頭上サイン（進行方向を向く）
  const pEntrance = sampleSkywalkByS(13.5);
  addSign(scene, mats.sign_skywalk, 6.2, 1.55, pEntrance.x, SKYWALK_Y + 2.72, pEntrance.z, Math.atan2(-pEntrance.tx, -pEntrance.tz), 'sign-skywalk-entrance');
  // 途中の小さな壁面サイン（左右交互・壁の内側を向く）
  let signSide = 1;
  for (const s of [92, 160, 232, 300]) {
    const p = sampleAt(s);
    const lat = signSide * (HALF - 0.3);
    const nx = -signSide * p.rx; // 壁の内側（通路側）を向く法線
    const nz = -signSide * p.rz;
    addSign(scene, mats.sign_gardenPlace, 3.2, 0.8, p.x + p.rx * lat, SKYWALK_Y + 2.45, p.z + p.rz * lat, Math.atan2(nx, nz), 'sign-skywalk-mid');
    signSide *= -1;
  }
  // 点光源（暖色と寒色のミックス。白い天井・ターコイズ壁・ブラウン床の夜の館内を明るく保つ）
  const lightPositions: [number, string, number, number][] = [
    [46, '#fff0dc', 500, 110],
    [150, '#f4f1e8', 540, 114],
    [255, '#fff0dc', 500, 112],
  ];
  for (const [sPos, color, intensity, dist] of lightPositions) {
    const p = sampleAt(sPos);
    const pl = new THREE.PointLight(color, intensity, dist, 1.35);
    pl.position.set(p.x, SKYWALK_Y + 2.8, p.z);
    scene.add(pl);
    ctx.addPointLight(pl, intensity, intensity * 0.72);
  }
  // 終点ホール〜出口付近の補助灯
  const pHall = sampleAt(total - 7);
  const slHall = new THREE.PointLight('#fff2de', 320, 42, 1.45);
  slHall.position.set(pHall.x, SKYWALK_Y + 2.5, pHall.z);
  scene.add(slHall);
  ctx.addPointLight(slHall, 320, 230);

  // ============================================================
  // 外の景色（JR線路・街・遠景）: 既存の外部シーン
  // ============================================================
  // 地表（建物の下の地面）。北側は駅周辺の低地、南側（ガーデンプレイス側）は高台の平地
  addPlane(scene, mats.asphalt, 320, 420, 190, -0.55, 300, 0, -Math.PI / 2, 'skywalk-ground-outside');
  {
    const shape = new THREE.Shape();
    shape.moveTo(265, -413);
    shape.lineTo(695, -413);
    shape.lineTo(695, -783);
    shape.lineTo(265, -783);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(CENTER_OPENING_HOLE[0].x, -CENTER_OPENING_HOLE[0].z);
    for (let i = 1; i < CENTER_OPENING_HOLE.length; i++) hole.lineTo(CENTER_OPENING_HOLE[i].x, -CENTER_OPENING_HOLE[i].z);
    hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const plateauMat = new THREE.MeshStandardMaterial({ color: '#6f6557', roughness: 0.92, emissive: '#3b342b', emissiveIntensity: 0.45 });
    const plateau = new THREE.Mesh(geo, plateauMat);
    plateau.position.y = GARDEN_Y - 0.45;
    plateau.name = 'skywalk-plateau-outside';
    scene.add(plateau);
  }
  addBox(scene, { material: mats.concreteDark, cx: 480, cz: 413, sx: 430, sz: 1.6, y0: -0.6, y1: GARDEN_Y - 0.4, name: 'skywalk-plateau-wall' });
  // JR 線路（右側=西側に並走）
  const trackPath = offsetPoints(pts, 10.5);
  addRibbon(scene, { material: mats.concreteDark, points: trackPath, halfW: 3.0, y: () => -0.35, vScale: 4, name: 'jr-trackbed' });
  for (const railOff of [-0.8, 0.8]) {
    addRibbon(scene, { material: mats.metalLight, points: offsetPoints(pts, 10.5 + railOff), halfW: 0.07, y: () => -0.18, vScale: 2, name: 'jr-rail' });
  }
  const sleeperItems: InstanceItem[] = [];
  for (let s = 2; s <= total; s += 2.2) {
    const p = sampleSkywalkByS(s);
    const nx = -p.tz;
    const nz = p.tx;
    sleeperItems.push({ x: p.x + nx * 10.5, y: -0.3, z: p.z + nz * 10.5, sx: 3.4, sy: 0.08, sz: 0.24, rotY: Math.atan2(p.tx, p.tz) });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, sleeperItems, 'jr-sleepers');
  // 架線柱
  const poleItems: InstanceItem[] = [];
  const armItems: InstanceItem[] = [];
  for (let s = 18; s <= total; s += 34) {
    const p = sampleSkywalkByS(s);
    const nx = -p.tz;
    const nz = p.tx;
    const px = p.x + nx * 14.0;
    const pz = p.z + nz * 14.0;
    poleItems.push({ x: px, y: 3.4, z: pz, sx: 0.26, sy: 8.0, sz: 0.26 });
    armItems.push({ x: p.x + nx * 12.4, y: 6.4, z: p.z + nz * 12.4, sx: 3.6, sy: 0.12, sz: 0.12, rotY: Math.atan2(p.tx, p.tz) + Math.PI / 2 });
    ctx.addSparkle(px, 7.2, pz);
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, poleItems, 'jr-catenary-poles');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, armItems, 'jr-catenary-arms');
  // 街の建物（左側=東側、および遠景）
  const cityDefs: { x: number; z: number; w: number; d: number; h: number; mat: string; rotY?: number }[] = [];
  const leftSamples = [30, 70, 112, 156, 205, 250, 300, 338];
  for (let i = 0; i < leftSamples.length; i++) {
    const p = sampleSkywalkByS(leftSamples[i]);
    const nx = p.tz;
    const nz = -p.tx;
    const dist = 24 + (i % 3) * 10;
    cityDefs.push({ x: p.x + nx * dist, z: p.z + nz * dist, w: 16 + (i % 3) * 5, d: 14 + ((i * 3) % 4) * 4, h: 18 + ((i * 7) % 5) * 9, mat: ['cityA', 'cityB', 'cityC'][i % 3], rotY: Math.atan2(p.tx, p.tz) });
  }
  for (let i = 0; i < 5; i++) {
    const p = sampleSkywalkByS(40 + i * 70);
    const nx = -p.tz;
    const nz = p.tx;
    cityDefs.push({ x: p.x + nx * 34, z: p.z + nz * 34, w: 22, d: 18, h: 24 + i * 8, mat: ['cityB', 'cityC', 'cityA'][i % 3] });
  }
  for (const c of cityDefs) {
    const mesh = addBox(scene, { material: mats[c.mat], cx: c.x, cz: c.z, sx: c.w, sz: c.d, y0: -0.5, y1: -0.5 + c.h, rotY: c.rotY });
    mesh.name = 'city-building';
    if (c.h > 35) ctx.addRed(c.x, -0.5 + c.h + 1.0, c.z);
  }
  // 動く電車（JR線路上を周期的に走る）
  const trainGroup = new THREE.Group();
  trainGroup.name = 'jr-train';
  scene.add(trainGroup);
  const carMat = new THREE.MeshStandardMaterial({ color: '#9ba3ab', roughness: 0.45, metalness: 0.55 });
  const windowMat = new THREE.MeshBasicMaterial({ color: '#fff0cf' });
  {
    const carGeos: THREE.BufferGeometry[] = [];
    const winGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const cg = new THREE.BoxGeometry(2.8, 2.9, 16.5);
      cg.translate(0, 1.45, -i * 17.0);
      carGeos.push(cg);
      for (const side of [-1, 1]) {
        const wg = new THREE.BoxGeometry(0.06, 0.82, 14.6);
        wg.translate(side * 1.42, 1.8, -i * 17.0);
        winGeos.push(wg);
      }
    }
    const mergedCar = mergeGeometries(carGeos, false);
    const mergedWin = mergeGeometries(winGeos, false);
    for (const g of carGeos) g.dispose();
    for (const g of winGeos) g.dispose();
    if (mergedCar) trainGroup.add(new THREE.Mesh(mergedCar, carMat));
    if (mergedWin) trainGroup.add(new THREE.Mesh(mergedWin, windowMat));
  }
  trainGroup.traverse((o) => {
    o.userData.noMerge = true;
  });
  const trainState = { s: -60 };
  ctx.updatables.push({
    update(dt, elapsed) {
      void dt;
      const cycle = 58;
      const t = (elapsed + 12) % cycle;
      const travel = t * 11.5;
      trainState.s = travel - 80;
      if (trainState.s < -10 || trainState.s > 390) {
        trainGroup.visible = false;
      } else {
        trainGroup.visible = true;
        const clampedS = Math.max(0, Math.min(total, trainState.s));
        const sample = sampleSkywalkByS(clampedS);
        const nx = -sample.tz;
        const nz = sample.tx;
        trainGroup.position.set(sample.x + nx * 10.5, -0.35, sample.z + nz * 10.5);
        trainGroup.rotation.y = Math.atan2(sample.tx, sample.tz);
      }
    },
  });

  // ============================================================
  // 終点: 北入口ゲートへのレベルな着地アプローチと横断歩道、ガラスと鉄骨のアーチ玄関屋根、終点フレーム
  // ============================================================
  const escPts: Vec2[] = [
    { x: ESC_B.x1, z: ESC_B.z1 },
    { x: ESC_B.x2, z: ESC_B.z2 },
  ];
  const escDir = new THREE.Vector2(ESC_B.x2 - ESC_B.x1, ESC_B.z2 - ESC_B.z1).normalize();
  const landingMat = createPlaneMat(tex.stonePaving, 3, 2, { roughness: 0.82 });
  addRibbon(scene, { material: landingMat, points: escPts, halfW: 3.2, y: () => SKYWALK_Y + 0.004, vScale: 3.2, uvAcross: 2, name: 'skywalk-landing-approach' });
  addPlane(scene, mats.stonePaving, 9.4, 9.4, ESC_B.x1 - escDir.x * 0.6, SKYWALK_Y + 0.002, ESC_B.z1 - escDir.y * 0.6, Math.atan2(escDir.x, escDir.y), -Math.PI / 2, 'skywalk-end-patch');
  const gateW = { x: 271.5, z: 463.5 };
  const gateE = { x: 284.5, z: 459.8 };
  const pEnd = sampleSkywalkByS(total);
  const endRight = { x: -pEnd.tz, z: pEnd.tx };
  const endHalf = HALF + 0.08;
  const skyEndR = { x: pEnd.x + endRight.x * endHalf, z: pEnd.z + endRight.z * endHalf };
  const skyEndL = { x: pEnd.x - endRight.x * endHalf, z: pEnd.z - endRight.z * endHalf };
  const sidePairs: [{ x: number; z: number }, { x: number; z: number }][] = [
    [skyEndR, gateW],
    [skyEndL, gateE],
  ];
  for (const [a, b] of sidePairs) {
    addWallRibbon(scene, { material: mats.glassTint, points: [a, b], offset: 0, height: 1.05, y: () => SKYWALK_Y + 0.18, name: 'arrival-glass-rail' });
    addWallRibbon(scene, { material: teal, points: [a, b], offset: 0, height: 0.12, y: () => SKYWALK_Y + 1.23, name: 'arrival-handrail-teal' });
    collision.addWall(a.x, a.z, b.x, b.z, 'skywalk-arrival-side');
  }
  // 終点のダークグリーン×ゴールドの門型フレーム
  const frameH = 4.35;
  for (const p of [skyEndR, skyEndL]) {
    addBox(scene, { material: teal, cx: p.x, cz: p.z, sx: 0.46, sz: 0.46, y0: SKYWALK_Y, y1: SKYWALK_Y + frameH });
    addBox(scene, { material: mats.glowSoft, cx: p.x, cz: p.z, sx: 0.3, sy: 0.3, sz: 0.3, y0: SKYWALK_Y + frameH + 0.05, y1: SKYWALK_Y + frameH + 0.35 });
    ctx.addSparkle(p.x, SKYWALK_Y + frameH + 0.2, p.z);
  }
  {
    const mid = { x: (skyEndR.x + skyEndL.x) / 2, z: (skyEndR.z + skyEndL.z) / 2 };
    addBox(scene, { material: teal, cx: mid.x, cz: mid.z, sx: endHalf * 2 + 0.9, sy: 0.52, sz: 0.48, y0: SKYWALK_Y + frameH - 0.1, y1: SKYWALK_Y + frameH + 0.42, rotY: Math.atan2(endRight.z, endRight.x) + Math.PI / 2 });
    addSign(scene, mats.sign_skywalkExit, 5.6, 1.35, mid.x - escDir.x * 0.27, SKYWALK_Y + 3.42, mid.z - escDir.y * 0.27, Math.atan2(-escDir.x, -escDir.y), 'sign-skywalk-exit');
    for (let i = 0; i < 19; i++) {
      const t = i / 18 - 0.5;
      ctx.addGold(mid.x + endRight.x * t * (endHalf * 2 + 0.6), SKYWALK_Y + frameH + 0.35, mid.z + endRight.z * t * (endHalf * 2 + 0.6));
    }
    // ガラス扉の縦枠（3 分割）と白い掲示
    for (const frac of [-0.36, 0, 0.36]) {
      const dx = endRight.x * frac * endHalf * 2;
      const dz = endRight.z * frac * endHalf * 2;
      addBox(scene, { material: teal, cx: mid.x + dx, cz: mid.z + dz, sx: 0.14, sz: 0.16, y0: SKYWALK_Y, y1: SKYWALK_Y + frameH - 0.15, rotY: Math.atan2(endRight.z, endRight.x) + Math.PI / 2 });
    }
    addBox(scene, { material: teal, cx: mid.x, cz: mid.z, sx: endHalf * 2, sy: 0.12, sz: 0.14, y0: SKYWALK_Y + 2.5, y1: SKYWALK_Y + 2.62, rotY: Math.atan2(endRight.z, endRight.x) + Math.PI / 2 });
    for (const side of [-1, 1]) {
      const nx = mid.x + endRight.x * side * (endHalf - 1.55) - escDir.x * 0.28;
      const nz = mid.z + endRight.z * side * (endHalf - 1.55) - escDir.y * 0.28;
      addPlane(scene, mats.glowSoft, 0.42, 0.58, nx, SKYWALK_Y + 1.65, nz, Math.atan2(-escDir.x, -escDir.y), 0, 'skywalk-exit-notice');
    }
  }
  // 終点に架かるガラスと鉄骨のアーチ玄関屋根（ダークグリーンのリブ + ガラス）
  {
    const archHalf = HALF + 0.35;
    const springY = CEIL_BASE - 0.15;
    const rise = 3.0;
    const archStations: { s: number; cx: number; cz: number; tx: number; tz: number; rx: number; rz: number }[] = [];
    for (const s of [total - 8.6, total - 4.4, total - 0.4]) {
      const p = sampleAt(s);
      archStations.push({ s, cx: p.x, cz: p.z, tx: p.tx, tz: p.tz, rx: p.rx, rz: p.rz });
    }
    const archN = 12;
    const archPoint = (st: { cx: number; cz: number; rx: number; rz: number }, j: number): { x: number; y: number; z: number } => {
      const t = -1 + (2 * j) / archN;
      const lat = t * archHalf;
      const y = springY + rise * Math.sqrt(Math.max(0, 1 - t * t));
      return { x: st.cx + st.rx * lat, y, z: st.cz + st.rz * lat };
    };
    // アーチリブ（各測点）
    for (const st of archStations) {
      for (let j = 0; j < archN; j++) {
        const a = archPoint(st, j);
        const b = archPoint(st, j + 1);
        addChordBox(scene, a, b, 0.24, 0.34, teal, 'skywalk-arch-rib');
      }
    }
    // パーテン（長手方向のつなぎ材）
    for (let j = 0; j <= archN; j++) {
      for (let k = 0; k < archStations.length - 1; k++) {
        const a = archPoint(archStations[k], j);
        const b = archPoint(archStations[k + 1], j);
        addChordBox(scene, a, b, 0.16, 0.22, teal, 'skywalk-arch-purlin');
      }
    }
    // ガラス面
    const positions: number[] = [];
    const indices: number[] = [];
    for (let j = 0; j <= archN; j++) {
      for (let k = 0; k < archStations.length; k++) {
        const p = archPoint(archStations[k], j);
        positions.push(p.x, p.y + 0.07, p.z);
      }
    }
    const cols = archStations.length;
    for (let j = 0; j < archN; j++) {
      for (let k = 0; k < cols - 1; k++) {
        const a = j * cols + k;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const archGlass = new THREE.Mesh(geo, mats.glassRoof);
    archGlass.name = 'skywalk-arch-glass';
    scene.add(archGlass);
    // アーチの下を照らす暖色の電飾
    for (const st of archStations) {
      for (let j = 2; j <= archN - 2; j += 2) {
        const a = archPoint(st, j);
        ctx.addGold(a.x, a.y - 0.25, a.z);
      }
    }
  }
  // 北入口ゲートの両柱（街灯付き）
  for (const p of [gateW, gateE]) {
    addBox(scene, { material: mats.stoneDark, cx: p.x, cz: p.z, sx: 0.5, sz: 0.5, y0: SKYWALK_Y, y1: SKYWALK_Y + 4.4, name: 'north-gate-post' });
    addBox(scene, { material: mats.glowSoft, cx: p.x, cz: p.z, sx: 0.55, sy: 0.55, sz: 0.55, y0: SKYWALK_Y + 4.4, y1: SKYWALK_Y + 4.95, name: 'north-gate-lamp' });
    ctx.addSparkle(p.x, SKYWALK_Y + 4.65, p.z);
  }
  addBox(scene, { material: mats.metalDark, cx: gateE.x + 1.8, cz: gateE.z - 2.4, sx: 0.14, sz: 0.14, y0: SKYWALK_Y, y1: SKYWALK_Y + 4.1, name: 'skywalk-lamp-post' });
  addBox(scene, { material: mats.glowSoft, cx: gateE.x + 1.8, cz: gateE.z - 2.4, sx: 0.42, sy: 0.42, sz: 0.42, y0: SKYWALK_Y + 4.0, y1: SKYWALK_Y + 4.45, name: 'skywalk-lamp-head' });
  void rng;
}

/** スカイウォークの中心線に沿った座標・接線を返す（s は先頭からの距離） */
const skyCache = (() => {
  const lengths: number[] = [];
  for (let i = 0; i < SKYWALK_POINTS.length - 1; i++) {
    lengths.push(Math.hypot(SKYWALK_POINTS[i + 1].x - SKYWALK_POINTS[i].x, SKYWALK_POINTS[i + 1].z - SKYWALK_POINTS[i].z));
  }
  const total = lengths.reduce((a, b) => a + b, 0);
  return { lengths, total };
})();

function sampleSkywalkByS(s: number): { x: number; z: number; tx: number; tz: number } {
  let remaining = Math.max(0, Math.min(skyCache.total, s));
  for (let i = 0; i < SKYWALK_POINTS.length - 1; i++) {
    const len = skyCache.lengths[i];
    if (remaining <= len || i === SKYWALK_POINTS.length - 2) {
      const a = SKYWALK_POINTS[i];
      const b = SKYWALK_POINTS[i + 1];
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      return { x: a.x + tx * remaining, z: a.z + tz * remaining, tx, tz };
    }
    remaining -= len;
  }
  return { x: 0, z: 0, tx: 0, tz: 1 };
}
