import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, type InstanceItem } from './helpers';
import {
  GARDEN_HALL,
  MUSEUM,
  PLATANUS_HALF_W,
  PLATANUS_POINTS,
  RAMP,
  type Vec2,
} from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { createRng } from './rng';

const PLATANUS_LEN = (() => {
  let t = 0;
  for (let i = 0; i < PLATANUS_POINTS.length - 1; i++) {
    t += Math.hypot(PLATANUS_POINTS[i + 1].x - PLATANUS_POINTS[i].x, PLATANUS_POINTS[i + 1].z - PLATANUS_POINTS[i].z);
  }
  return t;
})();

interface PathSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
}

function samplePlatanusAt(s: number): PathSample {
  let remaining = Math.max(0, Math.min(PLATANUS_LEN, s));
  for (let i = 0; i < PLATANUS_POINTS.length - 1; i++) {
    const a = PLATANUS_POINTS[i];
    const b = PLATANUS_POINTS[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const last = i === PLATANUS_POINTS.length - 2;
    if (remaining <= len || last) {
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      const d = Math.max(0, Math.min(len, remaining));
      return { x: a.x + tx * d, z: a.z + tz * d, tx, tz, nx: -tz, nz: tx };
    }
    remaining -= len;
  }
  return { x: 0, z: 0, tx: 0, tz: 1, nx: -1, nz: 0 };
}

function addHedgeAlongPath(
  props: GardenProps,
  s0: number,
  s1: number,
  offset: number,
  depth = 0.95,
  height = 0.95,
  step = 4.2,
): void {
  let prev: { x: number; z: number } | null = null;
  for (let s = s0; ; s += step) {
    const ss = Math.min(s, s1);
    const p = samplePlatanusAt(ss);
    const x = p.x + p.nx * offset;
    const z = p.z + p.nz * offset;
    if (prev) props.addHedgeLine(prev.x, prev.z, x, z, depth, height, 0, true, true);
    prev = { x, z };
    if (ss >= s1 - 0.01) break;
  }
}

/** Zone F4〜F5: スロープ・プラタナス通り・ガーデンホール・写真美術館 */
export function buildGardenStreet(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(5505);

  // ============================================================
  // センター広場 → プラタナス通りへ上がるスロープ
  // ============================================================
  const rampPts: Vec2[] = [
    { x: RAMP.x1, z: RAMP.z1 },
    { x: RAMP.x2, z: RAMP.z2 },
  ];
  const rampLen = Math.hypot(RAMP.x2 - RAMP.x1, RAMP.z2 - RAMP.z1);
  addRibbon(scene, {
    material: createPlaneMat(tex.stonePaving, 1, 1, { roughness: 0.86 }),
    points: rampPts,
    halfW: RAMP.halfZ,
    y: (s, total) => RAMP.y1 + ((RAMP.y2 - RAMP.y1) * s) / total,
    vScale: 2.6,
    uvAcross: 2.0,
    name: 'center-ramp-floor',
  });
  void rampLen;
  // スロープの両脇の擁壁（z = 571 / 577）と手すり
  for (const [z, tag] of [
    [RAMP.z1 - RAMP.halfZ - 0.4, 'ramp-wall-n'],
    [RAMP.z1 + RAMP.halfZ + 0.4, 'ramp-wall-s'],
  ] as const) {
    addBox(scene, { material: mats.stone, cx: (RAMP.x1 + RAMP.x2) / 2, cz: z, sx: RAMP.x2 - RAMP.x1 + 0.8, sz: 0.8, y0: -4, y1: 0.9, name: tag });
    collision.addBox(RAMP.x1, RAMP.x2 + 0.4, z - 0.4, z + 0.4, tag);
    addBox(scene, { material: mats.metalDark, cx: (RAMP.x1 + RAMP.x2) / 2, cz: z, sx: RAMP.x2 - RAMP.x1 + 0.2, sy: 0.08, sz: 0.08, y0: 1.0, y1: 1.08 });
  }
  // スロープの端の手すり（中央広場側の擁壁と接続）
  // (Center Plaza の東西擁壁は garden_plaza.ts で作成済み)

  // ============================================================
  // プラタナス通り
  // ============================================================
  addRibbon(scene, {
    material: mats.brickPaving,
    points: PLATANUS_POINTS,
    halfW: PLATANUS_HALF_W,
    y: () => 0,
    vScale: 3.2,
    uvAcross: 2.2,
    name: 'platanus-floor',
  });
  // 通りの縁取り（石の縁石）
  for (const off of [PLATANUS_HALF_W + 0.12, -(PLATANUS_HALF_W + 0.12)]) {
    // ポリラインを少しずつオフセットした細い帯をリボンで描く
    const pts = PLATANUS_POINTS.map((p, i) => {
      // 前後セグメントの右法線の平均で簡易オフセット
      const prev = PLATANUS_POINTS[Math.max(0, i - 1)];
      const next = PLATANUS_POINTS[Math.min(PLATANUS_POINTS.length - 1, i + 1)];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      return { x: p.x - (dz / len) * off, z: p.z + (dx / len) * off };
    });
    addRibbon(scene, {
      material: mats.stoneDark,
      points: pts,
      halfW: 0.1,
      y: () => 0.06,
      vScale: 4,
      name: 'platanus-curb',
    });
  }
  // 外周の生け垣とコライダー: 北西側は全区間、南東側はガーデンホール前の開口（s=18..58）を空ける
  const edgeOff = PLATANUS_HALF_W + 0.4;
  addHedgeAlongPath(props, 0, 142, -edgeOff, 0.95, 0.95, 4.2);
  addHedgeAlongPath(props, 6, 18, edgeOff, 0.95, 0.95, 4.0);
  addHedgeAlongPath(props, 58, 142, edgeOff, 0.95, 0.95, 4.0);

  // 通りの中ほどにアーチ看板（進行方向の逆向き=スロープ側から読める）
  {
    const p = samplePlatanusAt(20);
    const theta = Math.atan2(-p.tx, -p.tz);
    addBox(scene, { material: mats.metalDark, cx: p.x, cz: p.z, sx: 8.8, sy: 0.42, sz: 0.3, y0: 4.8, y1: 5.22, rotY: theta, name: 'platanus-arch-beam' });
    for (const side of [-1, 1]) {
      const px = p.x + p.nx * side * 4.1;
      const pz = p.z + p.nz * side * 4.1;
      addBox(scene, { material: createPlaneMat(tex.brickWall, 1, 2, { roughness: 0.92 }), cx: px, cz: pz, sx: 0.5, sz: 0.5, y0: 0, y1: 5.3 });
      addBox(scene, { material: mats.glowSoft, cx: px, cz: pz, sx: 0.32, sy: 0.38, sz: 0.32, y0: 5.5, y1: 5.88 });
      ctx.addSparkle(px, 5.7, pz);
      collision.addBoxCenter(px, pz, 0.55, 0.55, 'platanus-arch-post');
    }
    addGardenSign(ctx, 'platanus', 5.2, 1.08, p.x - p.tx * 0.2, 5.02, p.z - p.tz * 0.2, theta);
    for (let i = 0; i < 21; i++) {
      const t = i / 20 - 0.5;
      ctx.addGold(p.x + p.nx * t * 8.8, 4.82, p.z + p.nz * t * 8.8);
    }
  }

  // プラタナスの並木（両側）と、通りを横切るストリングライト
  const treeS = [8, 28, 48, 68, 90, 112];
  for (let i = 0; i < treeS.length; i++) {
    const p = samplePlatanusAt(treeS[i]);
    for (const side of [1, -1]) {
      const dist = PLATANUS_HALF_W + 3.0 + (i % 2) * 0.4;
      const tx = p.x + p.nx * side * dist;
      const tz = p.z + p.nz * side * dist;
      props.addTree({
        x: tx,
        z: tz,
        baseY: 0,
        height: 7.2 + (i % 2) * 0.9,
        style: 'platanus',
        lights: 62,
        seed: 6000 + i * 10 + (side > 0 ? 1 : 2),
      });
    }
  }
  // 通りを横切るストリングライト（両端のポール間のカテナリー）
  for (let s = 10; s <= 138; s += 16) {
    const p = samplePlatanusAt(s);
    const halfW = PLATANUS_HALF_W + 1.7;
    for (const side of [-1, 1]) {
      const px = p.x + p.nx * side * halfW;
      const pz = p.z + p.nz * side * halfW;
      addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 0.08, sz: 0.08, y0: 0, y1: 5.7 });
    }
    for (let k = 0; k <= 18; k++) {
      const t = k / 18;
      const lat = (t - 0.5) * 2 * halfW;
      const y = 5.55 - Math.sin(t * Math.PI) * 0.7;
      ctx.addGold(p.x + p.nx * lat, y, p.z + p.nz * lat);
      if (k % 6 === 0) ctx.addSparkle(p.x + p.nx * lat, y, p.z + p.nz * lat);
    }
  }
  // 街灯（両側交互）、ベンチ、点光源
  for (const [s, side] of [
    [14, 1],
    [42, -1],
    [70, 1],
    [98, -1],
    [126, 1],
    [150, -1],
  ] as const) {
    const p = samplePlatanusAt(s);
    props.addLamp({ x: p.x + p.nx * side * (PLATANUS_HALF_W + 1.25), z: p.z + p.nz * side * (PLATANUS_HALF_W + 1.25), height: 4.4 });
  }
  props.addBench(470.5, 558.2, -Math.atan2(PLATANUS_POINTS[0].z - PLATANUS_POINTS[1].z, PLATANUS_POINTS[0].x - PLATANUS_POINTS[1].x));
  props.addBench(534.2, 597.2, -Math.atan2(PLATANUS_POINTS[2].z - PLATANUS_POINTS[3].z, PLATANUS_POINTS[2].x - PLATANUS_POINTS[3].x));
  props.addBench(508.5, 580.0, 0.4);
  props.addTopiary(448.0, 585.0, 0, 1.8);
  props.addTopiary(496.0, 566.0, 0, 1.8);
  props.addLamp({ x: 449.0, z: 586.0, height: 4.1 });
  props.addLamp({ x: 505.0, z: 609.0, height: 4.1 });

  const pl1 = new THREE.PointLight('#ffd6a4', 52, 42, 1.8);
  pl1.position.set(468, 6.0, 570);
  scene.add(pl1);
  ctx.addPointLight(pl1, 52, 44);
  const pl2 = new THREE.PointLight('#ffd6a4', 48, 40, 1.8);
  pl2.position.set(526, 6.0, 602);
  scene.add(pl2);
  ctx.addPointLight(pl2, 48, 40);

  // ============================================================
  // ザ・ガーデンホール（ピンク系の石調・低層ホール）
  // ============================================================
  {
    const h = GARDEN_HALL;
    const hw = h.xMax - h.xMin;
    const hd = h.zMax - h.zMin;
    const hcx = (h.xMin + h.xMax) / 2;
    const hcz = (h.zMin + h.zMax) / 2;
    const hallMat = createPlaneMat(tex.hallFacade, 2, 2, { basic: true });
    addBox(scene, { material: hallMat, cx: hcx, cz: hcz, sx: hw, sz: hd, y0: 0, y1: 13, name: 'garden-hall' });
    addBox(scene, { material: mats.stoneLight, cx: hcx, cz: hcz, sx: hw + 0.5, sz: hd + 0.5, y0: 0, y1: 1.0 });
    addBox(scene, { material: mats.stoneLight, cx: hcx, cz: hcz, sx: hw + 0.7, sz: hd + 0.7, y0: 12.6, y1: 13.2 });
    addBox(scene, { material: mats.roofDark, cx: hcx, cz: hcz, sx: hw - 1.0, sz: hd - 1.0, y0: 13.2, y1: 13.7 });
    collision.addBox(h.xMin, h.xMax, h.zMin, h.zMax, 'garden-hall');
    // 北面のポルチコ（4 本の柱・エンタブラチュア・庇）
    const porticoZ = h.zMin - 1.2;
    for (const x of [h.xMin + 4.0, h.xMin + 12.0, h.xMin + 20.0, h.xMin + 28.0]) {
      addBox(scene, { material: mats.creamStone, cx: x, cz: porticoZ, sx: 0.85, sz: 0.85, y0: 0, y1: 8.6 });
      addBox(scene, { material: mats.creamStone, cx: x, cz: porticoZ, sx: 1.15, sz: 1.15, y0: 0, y1: 0.45 });
      addBox(scene, { material: mats.creamStone, cx: x, cz: porticoZ, sx: 1.15, sz: 1.15, y0: 8.1, y1: 8.5 });
    }
    addBox(scene, { material: mats.creamStone, cx: hcx, cz: porticoZ, sx: hw - 2.5, sz: 1.6, y0: 8.6, y1: 9.5 });
    addBox(scene, { material: mats.roofDark, cx: hcx, cz: porticoZ, sx: hw - 1.8, sz: 2.2, y0: 9.5, y1: 9.8 });
    addBox(scene, { material: mats.metalDark, cx: hcx, cz: h.zMin - 0.05, sx: hw - 4, sz: 0.14, y0: 8.6, y1: 8.9 });
    // 入口と大窓の明かり（北面）
    addPlane(scene, mats.glowWarm, 3.6, 4.2, hcx, 2.35, h.zMin - 0.03, Math.PI, 0, 'garden-hall-door-glow');
    addPlane(scene, mats.glowSoft, 3.4, 5.0, h.xMin + 8.0, 4.0, h.zMin - 0.03, Math.PI, 0, 'garden-hall-window-1');
    addPlane(scene, mats.glowSoft, 3.4, 5.0, h.xMax - 8.0, 4.0, h.zMin - 0.03, Math.PI, 0, 'garden-hall-window-2');
    addBox(scene, { material: mats.metalBrass, cx: hcx, cz: h.zMin - 0.1, sx: 0.06, sz: 0.06, y0: 0.3, y1: 4.1 });
    // 正面の階段（低い 3 段・通行不可のブロック）
    for (let i = 0; i < 3; i++) {
      addBox(scene, { material: mats.stoneLight, cx: hcx, cz: h.zMin - 2.2 - i * 1.35, sx: hw - 5.0 + i * 0.8, sz: 1.35, y0: 0, y1: 0.42 - i * 0.14, name: `hall-step-${i}` });
    }
    collision.addBox(hcx - (hw - 4) / 2, hcx + (hw - 4) / 2, h.zMin - 5.0, h.zMin, 'hall-steps');
    // サインと灯り
    addGardenSign(ctx, 'gardenHall', 5.4, 1.25, hcx, 11.1, h.zMin - 0.06, Math.PI);
    for (const x of [h.xMin + 2, h.xMax - 2]) {
      addBox(scene, { material: mats.glowSoft, cx: x, cz: h.zMin - 0.14, sx: 0.26, sy: 0.34, sz: 0.26, y0: 4.6, y1: 4.94 });
      ctx.addSparkle(x, 4.8, h.zMin - 0.5);
    }
    const hl = new THREE.PointLight('#ffd9ae', 36, 26, 1.8);
    hl.position.set(hcx, 5.0, h.zMin - 2.5);
    scene.add(hl);
    ctx.addPointLight(hl, 36, 28);
    // ホール前の広場（フォアコート）の植栽とベンチ
    props.addHedgeBox(h.xMin - 1.8, (h.zMin + h.zMax) / 2, 1.0, hd - 1.5, 0.85, 0, true, true);
    props.addBench(448.0, 604.0, Math.PI / 2);
    props.addLamp({ x: 449.2, z: 594.0, height: 4.0 });
    props.addTopiary(489.5, 600.0, 0, 1.7);
    props.addTopiary(489.5, 612.0, 0, 1.7);
  }

  // ============================================================
  // 東京都写真美術館（モダンな低層建築・南西の背景）
  // ============================================================
  {
    const m = MUSEUM;
    const mw = m.xMax - m.xMin;
    const md = m.zMax - m.zMin;
    const mcx = (m.xMin + m.xMax) / 2;
    const mcz = (m.zMin + m.zMax) / 2;
    const musMat = createPlaneMat(tex.museumFacade, 3, 2, { basic: true });
    addBox(scene, { material: musMat, cx: mcx, cz: mcz, sx: mw, sz: md, y0: 0, y1: 20, name: 'photo-museum' });
    addBox(scene, { material: mats.stoneDark, cx: mcx, cz: mcz, sx: mw + 0.6, sz: md + 0.6, y0: 0, y1: 1.4 });
    addBox(scene, { material: mats.metalDark, cx: mcx, cz: mcz, sx: mw + 0.8, sz: md + 0.8, y0: 19.6, y1: 20.4 });
    collision.addBox(m.xMin, m.xMax, m.zMin, m.zMax, 'photo-museum');
    // 看板と入口の灯り（北面・東面）
    addGardenSign(ctx, 'photoGallery', 5.6, 1.3, mcx + 12, 17.0, m.zMin - 0.06, Math.PI);
    addGardenSign(ctx, 'photoGallery', 4.8, 1.1, m.xMax + 0.06, 8.5, mcz, Math.PI / 2);
    addPlane(scene, mats.glowWarm, 5.0, 3.2, mcx + 14, 2.1, m.zMin - 0.04, Math.PI, 0, 'museum-entrance');
    addBox(scene, { material: mats.metalDark, cx: mcx + 14, cz: m.zMin - 1.1, sx: 7.0, sz: 2.2, y0: 4.2, y1: 4.45 });
    // 美術館前の低い植栽（歩行エリア外の境界）
    props.addHedgeLine(374, 658, 374, 686, 0.9, 0.9, 0, true, true);
    props.addHedgeLine(374, 656, 430, 656, 0.9, 0.9, 0, true, true);
    props.addHedgeLine(430, 656, 430, 686, 0.9, 0.9, 0, true, true);
    props.addLamp({ x: 420.0, z: 652.0, height: 4.0 });
  }

  // プラタナス通り・ホール前の人影（抽象シルエット）
  const peopleSpots: { x: number; z: number; y?: number }[] = [
    { x: 469.5, z: 571.5 },
    { x: 486.0, z: 567.0 },
    { x: 507.0, z: 566.0 },
    { x: 525.0, z: 580.0 },
    { x: 537.0, z: 596.0 },
    { x: 531.0, z: 614.0 },
    { x: 470.0, z: 588.0 },
    { x: 466.0, z: 632.0 },
    { x: 450.0, z: 640.0 },
    { x: 500.0, z: 612.0 },
  ];
  for (const p of peopleSpots) props.addPerson(p.x, p.z, p.y ?? 0);

  void rng;
}
