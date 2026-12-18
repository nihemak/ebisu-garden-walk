import * as THREE from 'three';
import type { WorldContext } from './context';
import {
  addBox,
  addInstances,
  addPlane,
  addPyramidRoof,
  addRibbon,
  addWallRibbon,
  offsetPoints,
  type InstanceItem,
} from './helpers';
import {
  CHATEAU_PLAZA,
  CLOCK_PLAZA,
  ESC_B,
  PAVILION,
  ROAD,
  SLOPE_HALF_W,
  SLOPE_POINTS,
  TREE,
  roadCenterZ,
  sampleSlope,
  type Vec2,
} from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { createRng } from './rng';

interface SlopeSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  y: number;
}

const SLOPE_LEN = (() => {
  let t = 0;
  for (let i = 0; i < SLOPE_POINTS.length - 1; i++) {
    t += Math.hypot(SLOPE_POINTS[i + 1].x - SLOPE_POINTS[i].x, SLOPE_POINTS[i + 1].z - SLOPE_POINTS[i].z);
  }
  return t;
})();

function sampleSlopeAt(s: number): SlopeSample {
  let remaining = Math.max(0, Math.min(SLOPE_LEN, s));
  let acc = 0;
  for (let i = 0; i < SLOPE_POINTS.length - 1; i++) {
    const a = SLOPE_POINTS[i];
    const b = SLOPE_POINTS[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= len || i === SLOPE_POINTS.length - 2) {
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      const y = -4 * (Math.min(SLOPE_LEN, acc + remaining) / SLOPE_LEN);
      return { x: a.x + tx * remaining, z: a.z + tz * remaining, tx, tz, y };
    }
    remaining -= len;
    acc += len;
  }
  return { x: 0, z: 0, tx: 0, tz: 1, y: 0 };
}

/** Zone E〜F1〜F2: 道路・横断歩道・北西入口・時計広場・エントランスパビリオン・坂道のプロムナード */
export function buildGardenApproach(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(3303);

  // ============================================================
  // くすのき通り・横断歩道・歩道
  // ============================================================
  const roadPts: Vec2[] = [
    { x: ROAD.x1, z: ROAD.z1 },
    { x: ROAD.x2, z: ROAD.z2 },
  ];
  addRibbon(scene, { material: mats.asphalt, points: roadPts, halfW: ROAD.halfW, y: () => 0.02, vScale: 4, name: 'kusunoki-road' });
  // 中央線（破線風に細い帯）
  addRibbon(scene, {
    material: new THREE.MeshStandardMaterial({ color: '#c9c2ad', roughness: 0.9 }),
    points: offsetPoints(roadPts, 0),
    halfW: 0.07,
    y: () => 0.032,
    vScale: 3,
    name: 'road-center-line',
  });
  // 歩道（道路の両側）
  for (const off of [5.6, -5.6]) {
    addRibbon(scene, {
      material: createPlaneMat(tex.stonePaving, 1, 1, { roughness: 0.88 }),
      points: offsetPoints(roadPts, off),
      halfW: 1.55,
      y: () => 0.025,
      vScale: 2.4,
      uvAcross: 1.2,
      name: 'road-sidewalk',
    });
    addRibbon(scene, {
      material: mats.stoneDark,
      points: offsetPoints(roadPts, off + (off > 0 ? -1.45 : 1.45)),
      halfW: 0.14,
      y: () => 0.08,
      vScale: 4,
      name: 'road-curb',
    });
  }
  // 横断歩道のゼブラ（x 280〜290 の帯）
  const roadAngle = Math.atan2(ROAD.z2 - ROAD.z1, ROAD.x2 - ROAD.x1);
  const roadDir = new THREE.Vector2(Math.cos(roadAngle), Math.sin(roadAngle));
  // 道路の法線（進行方向に対して右）
  const roadNormal = new THREE.Vector2(-roadDir.y, roadDir.x);
  const zebraRotY = Math.atan2(roadNormal.y, roadNormal.x) - Math.PI / 2; // 箱の長辺 (local z) を法線に沿わせる
  for (let i = 0; i < 6; i++) {
    const cx = 280.9 + i * 1.65;
    const cz = roadCenterZ(cx);
    addBox(scene, {
      material: mats.stoneLight,
      cx,
      cz,
      sx: 0.62,
      sz: 8.0,
      y0: 0.03,
      y1: 0.048,
      rotY: zebraRotY,
      name: 'crosswalk-zebra',
    });
  }
  // 横断歩道の両側の境界（車道へ出ないための見えない壁）とガードレール
  // 西側はエスカレーター着地地点（約 x280〜284, z472〜474）と接続するため z=473.6 から
  collision.addWall(290.7, 469.0, 290.7, 486.6, 'crossing-edge-e');
  collision.addWall(279.3, 473.6, 279.3, 486.6, 'crossing-edge-w');
  collision.addWall(280.08, 473.96, 279.3, 473.6, 'landing-seal-w');
  // 道路両縁のガードレール（横断歩道の開口部を除く）
  const railItems: InstanceItem[] = [];
  const postItems: InstanceItem[] = [];
  const addGuardrail = (x1: number, z1: number, x2: number, z2: number, collide = true): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const rotY = -Math.atan2(dz, dx);
    railItems.push({ x: (x1 + x2) / 2, y: 0.92, z: (z1 + z2) / 2, sx: len, sy: 0.07, sz: 0.06, rotY });
    const n = Math.max(1, Math.round(len / 2.1));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      postItems.push({ x: x1 + dx * t, y: 0.5, z: z1 + dz * t, sx: 0.08, sy: 1.0, sz: 0.08 });
    }
    if (collide) collision.addWall(x1, z1, x2, z2, 'road-guardrail');
  };
  for (const side of [-1, 1]) {
    const off = side * 4.35;
    const edgePts = offsetPoints(roadPts, off);
    // edgePts は 2 点（始点と終点）。x 方向に補間して開口部で分割する
    const xa = edgePts[0].x;
    const za = edgePts[0].z;
    const xb = edgePts[1].x;
    const zb = edgePts[1].z;
    const seg = (fromX: number, toX: number): void => {
      const t0 = (fromX - xa) / (xb - xa);
      const t1 = (toX - xa) / (xb - xa);
      addGuardrail(xa + (xb - xa) * t0, za + (zb - za) * t0, xa + (xb - xa) * t1, za + (zb - za) * t1);
    };
    if (side < 0) {
      // 北側の縁
      seg(ROAD.x1 + 2, 279.15);
      seg(290.85, 500);
      seg(500, ROAD.x2 - 2);
    } else {
      // 南側の縁
      seg(ROAD.x1 + 2, 279.15);
      seg(290.85, 480);
      seg(480, ROAD.x2 - 2);
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, railItems, 'road-guardrails');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, postItems, 'road-guardrail-posts');

  // 北側歩道のフェンス（スカイウォーク着地付近を囲う）
  addGuardrail(266, 472.6, 277.6, 472.6);
  addGuardrail(284.0, 472.3, 291.5, 472.0);
  addGuardrail(291.5, 472.0, 310, 466.9);
  addGuardrail(264.5, 468, 264.5, 476);
  addGuardrail(312, 462, 312, 470);
  // 南側歩道からガーデンプレイスへ入る区画の外側境界は後述の生垣で塞ぐ

  // 横断歩道の信号（創作のデザイン）
  const addSignal = (x: number, z: number, facing: number): void => {
    addBox(scene, { material: mats.metalDark, cx: x, cz: z, sx: 0.15, sz: 0.15, y0: 0, y1: 4.6 });
    addBox(scene, { material: mats.metalDark, cx: x + Math.sin(facing) * 1.2, cz: z + Math.cos(facing) * 1.2, sx: 2.4, sy: 0.12, sz: 0.12, y0: 4.3, y1: 4.42, rotY: facing });
    const hx = x + Math.sin(facing) * 2.3;
    const hz = z + Math.cos(facing) * 2.3;
    addBox(scene, { material: mats.metalDark, cx: hx, cz: hz, sx: 0.42, sz: 0.3, y0: 3.9, y1: 4.5, rotY: facing });
    // 青信号の灯り
    addBox(scene, { material: mats.glowGreen, cx: hx, cz: hz, sx: 0.24, sy: 0.08, sz: 0.24, y0: 4.0, y1: 4.08 });
    ctx.addSparkle(hx, 4.05, hz);
  };
  addSignal(277.4, 472.2, Math.PI * 0.5);
  addSignal(292.4, 486.0, -Math.PI * 0.5);

  // 街灯（道路沿い）
  props.addLamp({ x: 276.8, z: 469.6, height: 4.8 });
  props.addLamp({ x: 295.2, z: 489.2, height: 4.8 });
  props.addLamp({ x: 306, z: 469.5, height: 4.4 });
  props.addLamp({ x: 330, z: 462.6, height: 4.4 });

  // ============================================================
  // ガーデンプレイスの地面（赤レンガ舗装）
  // ============================================================
  const groundMat = createPlaneMat(tex.brickPaving, 150, 125, { roughness: 0.9 });
  addPlane(scene, groundMat, 320, 270, 425, 0.006, 590, 0, -Math.PI / 2, 'garden-ground-brick');
  // 遠景の地面
  addPlane(scene, mats.asphalt, 1400, 1400, 300, -0.65, 400, 0, -Math.PI / 2, 'far-ground');

  // ============================================================
  // 北西入口〜時計広場の外周（自然な生垣・柵で区切る）
  // ============================================================
  // 西の境界（入口〜時計広場の南西）
  props.addHedgeLine(280, 486.6, 280, 532, 1.1, 1.05, 0, true, true);
  // 北の境界（横断歩道の東側〜サッポロ広場の北端）
  props.addHedgeLine(290.8, 486, 434, 486, 1.0, 1.0, 0, true, true);
  // 時計広場の南西の境界（坂道入口の右手前まで）
  props.addHedgeLine(280, 532, 301.0, 529.0, 1.0, 0.95, 0, true, true);
  // 坂道入口の左側〜東の境界（エントランスパビリオンの南東まで）
  props.addHedgeLine(307.0, 523.0, 344, 523, 1.0, 0.95, 0, true, true);

  // 時計広場の装飾: ツリーピットの円形広場と植栽
  const pitOuter = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 0.1, 40), mats.stoneDark);
  pitOuter.position.set(TREE.x, 0.05, TREE.z);
  pitOuter.name = 'tree-pit-outer';
  scene.add(pitOuter);
  const pitInner = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.46, 32), mats.stoneDark);
  pitInner.position.set(TREE.x, 0.23, TREE.z);
  pitInner.name = 'tree-planter';
  scene.add(pitInner);
  const pitSoil = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 0.06, 32), mats.foliage);
  pitSoil.position.set(TREE.x, 0.48, TREE.z);
  scene.add(pitSoil);
  collision.addBoxCenter(TREE.x, TREE.z, 8.8, 8.8, 'tree-planter');
  // プランターの縁をぐるりと囲む低い植え込み（見た目のみ・当たり判定は上で確保）
  const ringItems: InstanceItem[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ringItems.push({ x: TREE.x + Math.cos(a) * 4.95, y: 0.55, z: TREE.z + Math.sin(a) * 4.95, sx: 1.0, sy: 0.5, sz: 0.8, rotY: -a + Math.PI / 2 });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliageLit, ringItems, 'tree-planter-hedge');

  // ============================================================
  // クリスマスツリー（高さ約 10m・赤系オーナメント 300 個以上）
  // ============================================================
  const treeMat = new THREE.MeshStandardMaterial({ color: '#153623', roughness: 0.92, emissive: '#0a1d12', emissiveIntensity: 0.35 });
  const layers = [
    { base: 0.9, h: 3.4, r: 4.25 },
    { base: 2.55, h: 3.2, r: 3.55 },
    { base: 4.2, h: 2.95, r: 2.85 },
    { base: 5.75, h: 2.6, r: 2.15 },
    { base: 7.3, h: 2.8, r: 1.42 },
  ];
  // 幹
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.6, 10), mats.trunk);
  trunk.position.set(TREE.x, 1.4, TREE.z);
  scene.add(trunk);
  // 段状の葉（インスタンス）
  const treeConeItems: InstanceItem[] = layers.map((l) => ({
    x: TREE.x,
    y: l.base + l.h / 2,
    z: TREE.z,
    sx: l.r,
    sy: l.h,
    sz: l.r,
  }));
  addInstances(scene, new THREE.ConeGeometry(1, 1, 16), treeMat, treeConeItems, 'christmas-tree-cones');
  // オーナメント（赤系中心・金・クリーム）360 個以上
  const ornamentGeo = new THREE.SphereGeometry(1, 8, 6);
  const ornamentMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.32, metalness: 0.35, emissive: '#2a1208', emissiveIntensity: 0.4 });
  const ornamentItems: InstanceItem[] = [];
  const palette = ['#c9342a', '#d84436', '#a61f19', '#e15a48', '#e8b861', '#f2d59a', '#fff1d2'];
  for (let i = 0; i < 380; i++) {
    const layer = layers[rng.int(0, layers.length - 1)];
    const frac = rng.range(0.08, 0.92);
    const y = layer.base + layer.h * frac;
    const r = layer.r * (1 - frac * 0.82) + 0.12;
    const a = rng.range(0, Math.PI * 2);
    const size = rng.range(0.1, 0.18);
    const color = rng.chance(0.62) ? rng.pick(palette.slice(0, 4)) : rng.pick(palette.slice(4));
    ornamentItems.push({ x: TREE.x + Math.cos(a) * r, y, z: TREE.z + Math.sin(a) * r, sx: size, sy: size, sz: size, color });
  }
  addInstances(scene, ornamentGeo, ornamentMat, ornamentItems, 'christmas-tree-ornaments');
  // ツリーの電飾（暖色の粒）
  for (let i = 0; i < 360; i++) {
    const layer = layers[rng.int(0, layers.length - 1)];
    const frac = rng.range(0.02, 0.98);
    const y = layer.base + layer.h * frac;
    const r = layer.r * (1 - frac * 0.85) + 0.1;
    const a = rng.range(0, Math.PI * 2);
    ctx.addGold(TREE.x + Math.cos(a) * r, y, TREE.z + Math.sin(a) * r);
    if (i % 7 === 0) ctx.addSparkle(TREE.x + Math.cos(a) * r * 0.95, y + 0.1, TREE.z + Math.sin(a) * r * 0.95);
    if (i % 11 === 0) ctx.addRed(TREE.x + Math.cos(a) * r * 0.9, y, TREE.z + Math.sin(a) * r * 0.9);
  }
  // ツリーの星（上部の輝き）
  const starMat = new THREE.MeshBasicMaterial({ color: '#ffe9b0' });
  const star1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), starMat);
  star1.scale.set(1, 1.6, 0.32);
  star1.position.set(TREE.x, 10.45, TREE.z);
  scene.add(star1);
  const star2 = star1.clone();
  star2.rotation.y = Math.PI / 2;
  star2.scale.set(0.32, 1.6, 1);
  scene.add(star2);
  const starHalo = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff3d0', transparent: true, opacity: 0.45 }));
  starHalo.position.set(TREE.x, 10.45, TREE.z);
  scene.add(starHalo);
  for (let i = 0; i < 30; i++) ctx.addSparkle(TREE.x + rng.range(-0.6, 0.6), 10.4 + rng.range(-0.6, 0.9), TREE.z + rng.range(-0.6, 0.6));
  // ツリーの根元の灯り
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.addGold(TREE.x + Math.cos(a) * 4.3, 0.9 + Math.sin(i * 1.7) * 0.15, TREE.z + Math.sin(a) * 4.3);
  }

  // ============================================================
  // エントランスパビリオンと時計塔（創作のデザイン）
  // ============================================================
  const brickMat = createPlaneMat(tex.brickWall, 6, 4, { roughness: 0.93 });
  const brickMatTower = createPlaneMat(tex.brickWall, 3, 4, { roughness: 0.93 });
  const pavX = (PAVILION.xMin + PAVILION.xMax) / 2;
  const pavZ = (PAVILION.zMin + PAVILION.zMax) / 2;
  const pavW = PAVILION.xMax - PAVILION.xMin;
  const pavD = PAVILION.zMax - PAVILION.zMin;
  addBox(scene, { material: brickMat, cx: pavX, cz: pavZ, sx: pavW, sz: pavD, y0: 0, y1: 8.4, name: 'entrance-pavilion' });
  // 石の基壇とコーニス
  addBox(scene, { material: mats.creamStone, cx: pavX, cz: pavZ, sx: pavW + 0.5, sz: pavD + 0.5, y0: 0, y1: 0.9 });
  addBox(scene, { material: mats.creamStone, cx: pavX, cz: pavZ, sx: pavW + 0.45, sz: pavD + 0.45, y0: 4.05, y1: 4.35 });
  addBox(scene, { material: mats.creamStone, cx: pavX, cz: pavZ, sx: pavW + 0.65, sz: pavD + 0.65, y0: 8.2, y1: 8.6 });
  // 屋根（寄棟・スレート）
  addPyramidRoof(scene, mats.roofSlate, pavX, pavZ, pavW / 2 + 0.8, pavD / 2 + 0.8, 8.6, 4.0, 0, 'pavilion-roof');
  // 時計塔（パビリオンの北西寄りに建つ）
  const towerCx = PAVILION.xMin + 4.0;
  const towerCz = PAVILION.zMin + 5.2;
  const towerW = 6.2;
  addBox(scene, { material: brickMatTower, cx: towerCx, cz: towerCz, sx: towerW, sz: towerW, y0: 0, y1: 17.4, name: 'clock-tower' });
  addBox(scene, { material: mats.creamStone, cx: towerCx, cz: towerCz, sx: towerW + 0.45, sz: towerW + 0.45, y0: 10.8, y1: 11.2 });
  addBox(scene, { material: mats.creamStone, cx: towerCx, cz: towerCz, sx: towerW + 0.55, sz: towerW + 0.55, y0: 16.9, y1: 17.5 });
  addPyramidRoof(scene, mats.roofSlate, towerCx, towerCz, towerW / 2 + 0.55, towerW / 2 + 0.55, 17.5, 5.4, 0, 'clock-tower-roof');
  // 塔の四隅の小塔（ピナクル）
  const pinItems: InstanceItem[] = [];
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      pinItems.push({ x: towerCx + dx * (towerW / 2 - 0.15), y: 16.4, z: towerCz + dz * (towerW / 2 - 0.15), sx: 0.42, sy: 1.8, sz: 0.42 });
    }
  }
  addInstances(scene, new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), mats.roofSlate, pinItems, 'clock-tower-pinnacles');
  // 塔の頂点の金の飾り
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mats.glowGold);
  finial.position.set(towerCx, 23.15, towerCz);
  scene.add(finial);
  ctx.addGold(towerCx, 23.15, towerCz);
  ctx.addSparkle(towerCx, 23.15, towerCz);
  // 時計の文字盤（四面）と針
  const clockSize = 3.5;
  const faceY = 13.5;
  const faceOffset = towerW / 2 + 0.03;
  const faceDefs: { x: number; z: number; rotY: number }[] = [
    { x: towerCx - faceOffset, z: towerCz, rotY: -Math.PI / 2 },
    { x: towerCx + faceOffset, z: towerCz, rotY: Math.PI / 2 },
    { x: towerCx, z: towerCz - faceOffset, rotY: Math.PI },
    { x: towerCx, z: towerCz + faceOffset, rotY: 0 },
  ];
  for (const f of faceDefs) {
    addPlane(scene, mats.clockFace, clockSize, clockSize, f.x, faceY, f.z, f.rotY, 0, 'clock-face');
  }
  // 時計針は 4 面ぶんを 2 つの InstancedMesh（時針・分針）にまとめて描画する
  {
    const handMat = new THREE.MeshBasicMaterial({ color: '#2c2115' });
    const hourGeo = new THREE.BoxGeometry(0.12, 0.95, 0.03);
    hourGeo.translate(0, 0.32, 0);
    const minuteGeo = new THREE.BoxGeometry(0.085, 1.35, 0.03);
    minuteGeo.translate(0, 0.5, 0);
    const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10);
    hubGeo.rotateX(Math.PI / 2);
    const hourHands = new THREE.InstancedMesh(hourGeo, handMat, faceDefs.length);
    const minuteHands = new THREE.InstancedMesh(minuteGeo, handMat, faceDefs.length);
    const hubs = new THREE.InstancedMesh(hubGeo, handMat, faceDefs.length);
    hourHands.name = 'clock-hour-hands';
    minuteHands.name = 'clock-minute-hands';
    hubs.name = 'clock-hubs';
    for (const h of [hourHands, minuteHands, hubs]) {
      h.userData.noMerge = true;
      h.frustumCulled = false;
      scene.add(h);
    }
    const baseMats: THREE.Matrix4[] = [];
    const unitQuat = new THREE.Quaternion();
    const unitScale = new THREE.Vector3(1, 1, 1);
    for (const f of faceDefs) {
      const nx = Math.sin(f.rotY);
      const nz = Math.cos(f.rotY);
      const pos = new THREE.Vector3(f.x + nx * 0.045, faceY, f.z + nz * 0.045);
      const quatY = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.rotY, 0));
      const base = new THREE.Matrix4().compose(pos, quatY, unitScale);
      baseMats.push(base);
      hubs.setMatrixAt(faceDefs.indexOf(f), base);
    }
    hubs.instanceMatrix.needsUpdate = true;
    const rot = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    // 時計針を現在時刻に合わせて動かす（4 面ぶんまとめて更新）
    ctx.updatables.push({
      update() {
        const now = new Date();
        const minutes = now.getMinutes() + now.getSeconds() / 60;
        const hours = (now.getHours() % 12) + minutes / 60;
        const hourAngle = -(hours / 12) * Math.PI * 2;
        const minAngle = -(minutes / 60) * Math.PI * 2;
        for (let i = 0; i < faceDefs.length; i++) {
          rot.makeRotationZ(minAngle);
          out.multiplyMatrices(baseMats[i], rot);
          minuteHands.setMatrixAt(i, out);
          rot.makeRotationZ(hourAngle);
          out.multiplyMatrices(baseMats[i], rot);
          hourHands.setMatrixAt(i, out);
        }
        minuteHands.instanceMatrix.needsUpdate = true;
        hourHands.instanceMatrix.needsUpdate = true;
      },
    });
    void unitQuat;
  }
  // 塔の鐘楼の明かり（四面のアーチ窓風）
  for (const f of faceDefs) {
    const nx = Math.sin(f.rotY);
    const nz = Math.cos(f.rotY);
    addPlane(scene, mats.glowWarm, 1.5, 1.9, f.x + nx * 0.06, 15.55, f.z + nz * 0.06, f.rotY, 0, 'belfry-window');
    addBox(scene, { material: mats.creamStone, cx: f.x + nx * 0.09, cz: f.z + nz * 0.09, sx: 0.1, sy: 2.1, sz: 0.1, y0: 14.5, y1: 16.6 });
  }
  // からくり時計の小さなバルコニーと黄金の人形（創作）
  const balkX = PAVILION.xMin - 0.3;
  addBox(scene, { material: mats.creamStone, cx: balkX - 0.3, cz: towerCz + 0.2, sx: 1.0, sz: 3.2, y0: 8.9, y1: 9.15 });
  addBox(scene, { material: mats.metalBrass, cx: balkX - 0.75, cz: towerCz + 0.2, sx: 0.06, sz: 3.0, y0: 9.15, y1: 9.95 });
  const figureItems: InstanceItem[] = [];
  for (let i = 0; i < 4; i++) {
    const z = towerCz - 1.05 + i * 0.7;
    figureItems.push({ x: balkX - 0.35, y: 9.62, z, sx: 0.12, sy: 0.5, sz: 0.12 });
    figureItems.push({ x: balkX - 0.35, y: 9.95, z, sx: 0.11, sy: 0.11, sz: 0.11 });
  }
  addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mats.metalBrass, figureItems.filter((_, i) => i % 2 === 0), 'karakuri-figures-body');
  addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowGold, figureItems.filter((_, i) => i % 2 === 1), 'karakuri-figures-head');
  // パビリオンの正面（西面）の窓と入口
  const westX = PAVILION.xMin - 0.02;
  const windowXs = [500, 506, 512, 516.5];
  for (const wz of windowXs) {
    if (wz > PAVILION.zMax - 2 || wz < PAVILION.zMin + 1) continue;
    addPlane(scene, mats.glowWarm, 2.2, 2.6, westX, 6.1, wz, -Math.PI / 2, 0, 'pavilion-window-upper');
    addPlane(scene, mats.glowSoft, 2.2, 2.4, westX, 2.9, wz, -Math.PI / 2, 0, 'pavilion-window-lower');
  }
  // 窓の格子（縦枠）
  const mullionItems: InstanceItem[] = [];
  for (const wz of [503, 509, 514.8]) {
    mullionItems.push({ x: westX - 0.05, y: 4.6, z: wz, sx: 0.1, sy: 4.4, sz: 0.12 });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, mullionItems, 'pavilion-mullions');
  // 正面入口（木の扉＋ガラスの灯り＋庇）
  addBox(scene, { material: mats.woodDark, cx: westX - 0.04, cz: 510.5, sx: 0.18, sz: 2.6, y0: 0.05, y1: 3.1 });
  addPlane(scene, mats.glowWarm, 1.7, 2.2, westX - 0.14, 1.75, 510.5, -Math.PI / 2, 0, 'pavilion-door-glow');
  addBox(scene, { material: mats.metalBrass, cx: westX - 0.16, cz: 510.5, sx: 0.05, sy: 2.4, sz: 0.05, y0: 0.5, y1: 2.9 });
  addBox(scene, { material: mats.roofRed, cx: westX - 0.7, cz: 510.5, sx: 1.5, sz: 4.4, y0: 3.35, y1: 3.55 });
  addBox(scene, { material: mats.metalBrass, cx: westX - 0.7, cz: 510.5, sx: 1.55, sy: 0.08, sz: 4.5, y0: 3.6, y1: 3.68 });
  // 入口の両脇のランタン
  for (const dz of [-1.9, 1.9]) {
    addBox(scene, { material: mats.metalDark, cx: westX - 0.55, cz: 510.5 + dz, sx: 0.09, sy: 0.09, sz: 0.09, y0: 2.5, y1: 3.2 });
    addBox(scene, { material: mats.glowSoft, cx: westX - 0.55, cz: 510.5 + dz, sx: 0.26, sy: 0.34, sz: 0.26, y0: 2.95, y1: 3.29 });
    ctx.addSparkle(westX - 0.55, 3.1, 510.5 + dz);
  }
  // パビリオンの看板
  addGardenSign(ctx, 'clockPlaza', 4.0, 1.0, westX - 0.12, 7.9, 511.8, -Math.PI / 2);
  // パビリオンの角のランタンと電飾
  for (let i = 0; i < 32; i++) {
    ctx.addGold(PAVILION.xMin - 0.2, 8.75 + Math.sin(i * 1.3) * 0.08, PAVILION.zMin + (i / 31) * pavD);
    if (i % 5 === 0) ctx.addSparkle(PAVILION.xMin - 0.25, 8.85, PAVILION.zMin + (i / 31) * pavD);
  }
  // パビリオンの窓辺の小花壇と足元の植栽
  for (const wz of [500, 506, 512, 516.5]) {
    if (wz > PAVILION.zMax - 2 || wz < PAVILION.zMin + 1) continue;
    addBox(scene, { material: mats.woodDark, cx: PAVILION.xMin - 0.35, cz: wz, sx: 0.45, sz: 1.6, y0: 4.55, y1: 4.85 });
    addBox(scene, { material: mats.foliageLit, cx: PAVILION.xMin - 0.35, cz: wz, sx: 0.4, sz: 1.4, y0: 4.85, y1: 5.2 });
  }
  addBox(scene, { material: mats.metalDark, cx: PAVILION.xMin - 0.25, cz: PAVILION.zMin + 1.0, sx: 0.12, sz: 0.12, y0: 4.3, y1: 8.8 });
  addBox(scene, { material: mats.metalDark, cx: PAVILION.xMin - 0.25, cz: PAVILION.zMax - 1.0, sx: 0.12, sz: 0.12, y0: 4.3, y1: 8.8 });
  // パビリオンのコリダー（建物本体）
  collision.addBox(PAVILION.xMin - 0.3, PAVILION.xMax + 0.3, PAVILION.zMin - 0.3, PAVILION.zMax + 0.3, 'entrance-pavilion');
  // 時計塔の点光源ではないが、パビリオンの灯り
  const pl = new THREE.PointLight('#ffd2a0', 20, 24, 1.8);
  pl.position.set(PAVILION.xMin - 1.5, 4.5, pavZ);
  scene.add(pl);
  ctx.addPointLight(pl, 20, 16);

  // ============================================================
  // 時計広場のマルシェ小屋・サイン・植栽・灯り
  // ============================================================
  props.addHut(ctx, { x: 306, z: 493.2, rotY: 0, shopKey: 'lumi', width: 2.8, depth: 2.3, height: 2.25 });
  props.addHut(ctx, { x: 314.2, z: 493.2, rotY: 0, shopKey: 'pan', width: 2.8, depth: 2.3, height: 2.25 });
  props.addHut(ctx, { x: 333.2, z: 493.8, rotY: 0, shopKey: 'mimosa', width: 2.8, depth: 2.3, height: 2.25 });
  props.addHut(ctx, { x: 317.2, z: 521.2, rotY: Math.PI, shopKey: 'kasa', width: 2.8, depth: 2.3, height: 2.25 });
  props.addHut(ctx, { x: 333.2, z: 521.2, rotY: Math.PI, shopKey: 'flower', width: 2.8, depth: 2.3, height: 2.25 });
  // 入口付近の看板（レンガの台座に載せる）
  const brickTrimMat = createPlaneMat(tex.brickWall, 2, 1, { roughness: 0.92 });
  addBox(scene, { material: brickTrimMat, cx: 298.2, cz: 491.2, sx: 4.1, sz: 0.55, y0: 0, y1: 1.45, rotY: -1.89 });
  addGardenSign(ctx, 'clockPlaza', 4.0, 1.0, 297.9, 1.85, 491.0, -1.89);
  // 時計広場のベンチとプランター
  props.addBench(301.0, 513.5, Math.PI / 2);
  props.addBench(338.0, 506.0, -Math.PI / 2);
  props.addTopiary(291.5, 497.5, 0, 1.9);
  props.addTopiary(291.5, 520.5, 0, 1.9);
  props.addTopiary(338.5, 528, 0, 1.6);
  props.addLamp({ x: 288.5, z: 504.5, height: 4.3 });
  props.addLamp({ x: 306.0, z: 524.0, height: 4.3 });
  props.addLamp({ x: 338.0, z: 490.0, height: 4.3 });
  // 時計広場のストリングライト（パビリオンから広場を横切る）
  const addStrand = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, sag: number, count = 26): void => {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
      ctx.addGold(x, y, z);
      if (i % 6 === 0) ctx.addSparkle(x, y, z);
    }
  };
  addStrand(344, 8.4, 500, 306, 5.2, 493.5, 1.0);
  addStrand(344, 8.4, 512, 312, 5.2, 521.5, 1.0);
  addStrand(306, 5.2, 493.5, 286, 5.6, 504, 0.8);
  // 時計広場の点光源（暖色）
  const cp1 = new THREE.PointLight('#ffd4a0', 170, 54, 1.5);
  cp1.position.set(318, 6.5, 506);
  scene.add(cp1);
  ctx.addPointLight(cp1, 170, 120);
  const cp2 = new THREE.PointLight('#ffc98a', 20, 30, 1.9);
  cp2.position.set(330, 4.2, 516);
  scene.add(cp2);
  ctx.addPointLight(cp2, 20, 16);

  // ============================================================
  // 坂道のプロムナード（時計広場 → センター広場）
  // ============================================================
  addRibbon(scene, {
    material: mats.brickPaving,
    points: SLOPE_POINTS,
    halfW: SLOPE_HALF_W,
    y: (s, total) => -4 * (s / total),
    vScale: 3.2,
    uvAcross: 2.4,
    name: 'slope-promenade-floor',
  });
  // 低い石壁（両側）と生け垣、コライダー
  for (const off of [SLOPE_HALF_W + 0.35, -(SLOPE_HALF_W + 0.35)]) {
    addWallRibbon(scene, {
      material: mats.stoneDark,
      points: SLOPE_POINTS,
      offset: off,
      height: 0.62,
      y: (s, total) => -4 * (s / total) - 0.02,
      name: 'slope-low-wall',
    });
    // 壁の上側の植え込み（低い生垣を壁の外側に。線分の向きに沿って回転させる）
    const hp = offsetPoints(SLOPE_POINTS, off + (off > 0 ? 0.9 : -0.9));
    const cum: number[] = [0];
    for (let i = 1; i < SLOPE_POINTS.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(SLOPE_POINTS[i].x - SLOPE_POINTS[i - 1].x, SLOPE_POINTS[i].z - SLOPE_POINTS[i - 1].z));
    }
    const tot = cum[cum.length - 1] || 1;
    for (let i = 0; i < hp.length - 1; i++) {
      const a = hp[i];
      const b = hp[i + 1];
      const ya = -4 * (cum[i] / tot);
      const yb = -4 * (cum[i + 1] / tot);
      props.addHedgeLine(a.x, a.z, b.x, b.z, 0.85, 0.72, (ya + yb) / 2 + 0.5, false, false);
    }
  }
  // 坂道の左右コライダー（壁の位置）
  for (let i = 0; i < SLOPE_POINTS.length - 1; i++) {
    const a = SLOPE_POINTS[i];
    const b = SLOPE_POINTS[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1e-6;
    const nx = -dz / len;
    const nz = dx / len;
    for (const off of [SLOPE_HALF_W + 0.35, -(SLOPE_HALF_W + 0.35)]) {
      collision.addWall(a.x + nx * off, a.z + nz * off, b.x + nx * off, b.z + nz * off, 'slope-wall');
    }
  }
  // 坂道入口のアーチとサイン
  const startP = sampleSlopeAt(0);
  const startDir = new THREE.Vector2(startP.tx, startP.tz);
  const startRight = new THREE.Vector2(-startDir.y, startDir.x);
  const pillarA = { x: startP.x + startRight.x * (SLOPE_HALF_W + 0.5), z: startP.z + startRight.y * (SLOPE_HALF_W + 0.5) };
  const pillarB = { x: startP.x - startRight.x * (SLOPE_HALF_W + 0.5), z: startP.z - startRight.y * (SLOPE_HALF_W + 0.5) };
  for (const p of [pillarA, pillarB]) {
    addBox(scene, { material: createPlaneMat(tex.brickWall, 1, 2, { roughness: 0.92 }), cx: p.x, cz: p.z, sx: 0.62, sz: 0.62, y0: 0, y1: 4.3 });
    addBox(scene, { material: mats.creamStone, cx: p.x, cz: p.z, sx: 0.82, sy: 0.22, sz: 0.82, y0: 4.3, y1: 4.52 });
    addBox(scene, { material: mats.glowSoft, cx: p.x, cz: p.z, sx: 0.3, sy: 0.36, sz: 0.3, y0: 4.75, y1: 5.11 });
    ctx.addSparkle(p.x, 4.95, p.z);
    collision.addBoxCenter(p.x, p.z, 0.66, 0.66, 'slope-pillar');
  }
  const archCx = startP.x;
  const archCz = startP.z;
  addBox(scene, { material: mats.metalDark, cx: archCx, cz: archCz, sx: 9.3, sy: 0.5, sz: 0.32, y0: 4.3, y1: 4.8, rotY: Math.atan2(startRight.y, startRight.x) + Math.PI / 2 });
  // サインは坂道の進行方向と逆向き（時計広場側から読める）に面する
  addGardenSign(ctx, 'slope', 5.4, 1.25, archCx - startP.tx * 0.22, 4.55, archCz - startP.tz * 0.22, Math.atan2(-startP.tx, -startP.tz));
  // 坂道のアーチ下の電飾（入口）
  for (let i = 0; i < 16; i++) {
    const t = i / 15 - 0.5;
    ctx.addGold(archCx + startRight.x * t * 8.8, 4.55, archCz + startRight.y * t * 8.8);
  }
  // 坂道沿いの並木（左右 4 本ずつ、金色のイルミネーション）
  const slopeTreeS = [7, 22, 37, 52];
  for (let i = 0; i < slopeTreeS.length; i++) {
    const p = sampleSlopeAt(slopeTreeS[i]);
    const nx = -p.tz;
    const nz = p.tx;
    for (const side of [1, -1]) {
      const dist = SLOPE_HALF_W + 3.2 + (i % 2) * 0.5;
      const tx = p.x + nx * side * dist;
      const tz = p.z + nz * side * dist;
      props.addTree({
        x: tx,
        z: tz,
        baseY: p.y - 0.1,
        height: 6.6 + (i % 2) * 1.1,
        style: 'evergreen',
        lights: 100,
        seed: 5000 + i * 10 + (side > 0 ? 1 : 2),
      });
    }
  }
  // 坂道の街灯（左右交互）
  for (const s of [12, 30, 48, 61]) {
    const p = sampleSlopeAt(s);
    const nx = -p.tz;
    const nz = p.tx;
    const side = Math.round(s / 12) % 2 === 0 ? 1 : -1;
    props.addLamp({ x: p.x + nx * side * (SLOPE_HALF_W + 1.6), z: p.z + nz * side * (SLOPE_HALF_W + 1.6), baseY: p.y, height: 3.9 });
  }
  // 坂道を横切るストリングライト（天井の電飾）
  for (const s of [10, 26, 42, 57]) {
    const p = sampleSlopeAt(s);
    const nx = -p.tz;
    const nz = p.tx;
    const halfW = SLOPE_HALF_W + 2.4;
    const yBase = p.y + 5.4;
    for (let k = 0; k <= 18; k++) {
      const t = k / 18;
      const lateral = (t - 0.5) * 2 * halfW;
      const y = yBase - Math.sin(t * Math.PI) * 0.75;
      ctx.addGold(p.x + nx * lateral, y, p.z + nz * lateral);
    }
    // 両端のポール
    for (const side of [-1, 1]) {
      const px = p.x + nx * side * halfW;
      const pz = p.z + nz * side * halfW;
      addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 0.08, sz: 0.08, y0: p.y, y1: p.y + 5.5 });
    }
  }
  // 坂道の金の灯り（壁の上を流れるような粒）
  for (let i = 0; i < 90; i++) {
    const s = (i / 90) * SLOPE_LEN;
    const p = sampleSlopeAt(s);
    const nx = -p.tz;
    const nz = p.tx;
    for (const side of [1, -1]) {
      ctx.addGold(p.x + nx * side * (SLOPE_HALF_W + 0.3), p.y + 0.75 + Math.sin(i * 0.9) * 0.1, p.z + nz * side * (SLOPE_HALF_W + 0.3));
    }
  }
  // 坂道の点光源
  const sl = new THREE.PointLight('#ffd09a', 20, 24, 1.8);
  sl.position.set(330, 1.5, 542);
  scene.add(sl);
  ctx.addPointLight(sl, 20, 16);

  // 使わない変数の抑制
  void CLOCK_PLAZA;
  void CHATEAU_PLAZA;
  void ESC_B;
  void sampleSlope;
  void rng;
}
