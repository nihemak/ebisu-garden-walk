import * as THREE from 'three';
import type { WorldContext } from './context';
import {
  addBox,
  addInstances,
  addPlane,
  addPyramidRoof,
  addRibbon,
  addSign,
  addWallRibbon,
  offsetPoints,
  type InstanceItem,
} from './helpers';
import {
  B1_Y,
  BLUE_NOTE_POLY,
  CENTER_PLAZA_BLDG,
  CLOCK_PLAZA,
  CROSSING_POINTS,
  GARDEN_Y,
  KUSUNOKI_HALF_W,
  KUSUNOKI_POINTS,
  PAVILION_POLY,
  PROMENADE_HALF_W,
  PROMENADE_POINTS,
  SLOPE_EDGE_LAT,
  SLOPE_HALF_W,
  SLOPE_POINTS,
  START,
  TREE,
  pointAtS,
  pointInPolygon,
  sampleSlope,
  type Vec2,
} from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { addChordBox, addLitWindows, addLightPool, addPolygonColliders, addBlock, addPavingPlane, sharedMat, sharedPavingMat, sharedSnowMat } from './garden_util';
import { makeClassicalBackdropTexture } from './textures';
import { createRng } from './rng';
import { addModelInstances, makeSpiralLights, sampleAssetVertices, type ModelTransform } from './models';

const G = GARDEN_Y;

/** 地面の明るい発光寄りレンガ舗装マテリアル（夜でも足元が見える） */
function brightPavingMat(ctx: WorldContext, repeatX: number, repeatY: number, tint = '#c9a686', emissive = '#2f1609', emissiveIntensity = 0.22): THREE.Material {
  const t = ctx.tex.brickPaving.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map: t,
    color: tint,
    roughness: 0.86,
    emissive,
    emissiveIntensity,
  });
}

/** R3: くすのき通り・北入口プロムナード（Zone A）・時計広場（Zone B）・エントランスパビリオン・坂道のプロムナード（Zone D） */
export function buildGardenApproach(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(3303);

  // ============================================================
  // くすのき通り（OSM way 92249574 の線形）
  // ============================================================
  const roadPts = KUSUNOKI_POINTS;
  // R8: 北西側の敷地外（横断歩道の周囲）に下地のアスファルトを敷き、青い背景が地面の抜けとして見えないようにする
  addPlane(scene, mats.asphalt, 140, 115, 278, G - 0.395, 463, 0, -Math.PI / 2, 'north-approach-underlay');
  addRibbon(scene, { material: mats.asphalt, points: roadPts, halfW: KUSUNOKI_HALF_W, y: () => G - 0.38, vScale: 4, name: 'kusunoki-road' });
  // 中央線（破線風の細い帯）
  addRibbon(scene, {
    material: new THREE.MeshStandardMaterial({ color: '#d8d0bc', roughness: 0.9, emissive: '#3a372e', emissiveIntensity: 0.3 }),
    points: roadPts,
    halfW: 0.08,
    y: () => G - 0.36,
    vScale: 3,
    name: 'road-center-line',
  });
  // 両側の歩道と縁石
  for (const off of [KUSUNOKI_HALF_W + 1.6, -(KUSUNOKI_HALF_W + 1.6)]) {
    addRibbon(scene, {
      material: createPlaneMat(tex.stonePaving, 1, 1, { roughness: 0.84 }),
      points: offsetPoints(roadPts, off),
      halfW: 1.55,
      y: () => G - 0.05,
      vScale: 2.4,
      uvAcross: 1.2,
      name: 'road-sidewalk',
    });
    addRibbon(scene, {
      material: mats.stoneDark,
      points: offsetPoints(roadPts, off + (off > 0 ? -1.5 : 1.5)),
      halfW: 0.14,
      y: () => G - 0.02,
      vScale: 4,
      name: 'road-curb',
    });
  }

  // R8: 車道と歩道の段差の側面（縁石）を縦の帯で塞ぎ、下の青い背景が線状に見えないようにする
  for (const off of [KUSUNOKI_HALF_W, -KUSUNOKI_HALF_W]) {
    addWallRibbon(scene, { material: mats.stoneLight, points: roadPts, offset: off, height: 0.34, y: () => G - 0.38, name: 'road-curb-face' });
  }

  // 横断歩道のゼブラ（くすのき通り側 → 北入口ゲート）。歩行方向に 0.62m 幅の白線を並べる
  {
    const c0 = CROSSING_POINTS[0];
    const c1 = CROSSING_POINTS[CROSSING_POINTS.length - 1];
    const ax = c0.x;
    const az = c0.z;
    const dx = c1.x - c0.x;
    const dz = c1.z - c0.z;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    // 横断帯に沿った向き（ローカル x を道路方向に合わせる）
    const barRot = -Math.atan2(uz, ux) + Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const s = 5.2 + i * 1.45;
      const cx = ax + ux * s;
      const cz = az + uz * s;
      addBox(scene, { material: mats.stoneLight, cx, cz, sx: 5.4, sz: 0.62, y0: G - 0.365, y1: G - 0.345, rotY: barRot, name: 'crosswalk-zebra' });
    }
  }

  // 横断歩道の両側に立つ信号（夜でも目立つ明るい灯り）
  const addSignal = (x: number, z: number, facing: number): void => {
    addBox(scene, { material: mats.metalDark, cx: x, cz: z, sx: 0.15, sz: 0.15, y0: G, y1: G + 4.8 });
    addBox(scene, { material: mats.metalDark, cx: x + Math.sin(facing) * 0.9, cz: z + Math.cos(facing) * 0.9, sx: 2.0, sy: 0.12, sz: 0.12, y0: G + 4.5, y1: G + 4.62, rotY: facing });
    const hx = x + Math.sin(facing) * 1.7;
    const hz = z + Math.cos(facing) * 1.7;
    addBox(scene, { material: mats.metalDark, cx: hx, cz: hz, sx: 0.42, sz: 0.3, y0: G + 4.1, y1: G + 4.7, rotY: facing });
    addBox(scene, { material: mats.glowGreen, cx: hx, cz: hz, sx: 0.24, sy: 0.08, sz: 0.24, y0: G + 4.2, y1: G + 4.28 });
    ctx.addSparkle(hx, G + 4.25, hz);
  };
  addSignal(267.5, 455.5, Math.PI * 0.55);
  addSignal(281.2, 470.6, -Math.PI * 0.45);

  // 道路の北側のガードレール（南側は外周フェンスを finale で建てる）
  {
    const railItems: InstanceItem[] = [];
    const postItems: InstanceItem[] = [];
    const northEdge = offsetPoints(roadPts, -(KUSUNOKI_HALF_W + 0.15));
    for (let i = 0; i < northEdge.length - 1; i++) {
      const p = northEdge[i];
      const q = northEdge[i + 1];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      if (len < 0.5) continue;
      if (i === 0) continue; // 交差点付近は開口
      const nx = (p.x + q.x) / 2;
      const nz = (p.z + q.z) / 2;
      railItems.push({ x: nx, y: G + 0.9, z: nz, sx: len, sy: 0.08, sz: 0.07, rotY: -Math.atan2(q.z - p.z, q.x - p.x) });
      const n = Math.max(1, Math.round(len / 2.4));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        postItems.push({ x: p.x + (q.x - p.x) * t, y: G + 0.5, z: p.z + (q.z - p.z) * t, sx: 0.08, sy: 1.0, sz: 0.08 });
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, railItems, 'road-north-guardrail');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, postItems, 'road-north-posts');
  }
  // 街灯（道路沿い）
  for (const [x, z, off] of [
    [292, 462, 5.6],
    [320, 445, 5.8],
    [360, 429, 5.6],
    [404, 415, 5.8],
    [450, 404, 5.6],
    [500, 397, 5.8],
  ] as [number, number, number][]) {
    const p = offsetPoints(roadPts, off);
    // オフセット線の最も近い点を求める
    let best = p[0];
    let bd = Infinity;
    for (const q of p) {
      const d = Math.hypot(q.x - x, q.z - z);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    props.addLamp({ x: best.x, z: best.z, baseY: G - 0.02, height: 4.8 });
  }

  // ============================================================
  // 北入口 → JR 線路沿いプロムナード（Zone A）
  // ============================================================
  addRibbon(scene, {
    material: sharedPavingMat(tex.brickPaving, 'brickWarm'),
    points: PROMENADE_POINTS,
    halfW: PROMENADE_HALF_W,
    y: () => G + 0.012,
    vScale: 3.2,
    uvAcross: 2.2,
    name: 'west-promenade-floor',
  });
  // 縁取りの石帯
  for (const off of [PROMENADE_HALF_W + 0.18, -(PROMENADE_HALF_W + 0.18)]) {
    addRibbon(scene, {
      material: mats.stoneLight,
      points: offsetPoints(PROMENADE_POINTS, off),
      halfW: 0.16,
      y: () => G + 0.026,
      vScale: 2,
      name: 'west-promenade-curb',
    });
  }
  // プロムナードの灯り（足元のボラード + 街灯）
  const bollardBody: InstanceItem[] = [];
  const bollardTop: InstanceItem[] = [];
  {
    const total = PROMENADE_POINTS.reduce((acc, p, i) => (i === 0 ? 0 : acc + Math.hypot(p.x - PROMENADE_POINTS[i - 1].x, p.z - PROMENADE_POINTS[i - 1].z)), 0);
    for (let s = 5; s < total - 3; s += 7.5) {
      const p = pointAtS(PROMENADE_POINTS, s);
      const nx = -p.tz;
      const nz = p.tx;
      for (const side of [1, -1]) {
        const px = p.x + nx * side * (PROMENADE_HALF_W - 0.35);
        const pz = p.z + nz * side * (PROMENADE_HALF_W - 0.35);
        bollardBody.push({ x: px, y: G + 0.42, z: pz, sx: 0.13, sy: 0.84, sz: 0.13 });
        bollardTop.push({ x: px, y: G + 0.9, z: pz, sx: 0.2, sy: 0.16, sz: 0.2 });
        if (s % 15 < 7.5) ctx.addSparkle(px, G + 0.92, pz);
      }
    }
  }
  addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 8), mats.metalDark, bollardBody, 'promenade-bollards');
  addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowSoft, bollardTop, 'promenade-bollard-lights');
  for (const s of [12, 46, 82, 118]) {
    const p = pointAtS(PROMENADE_POINTS, s);
    props.addLamp({ x: p.x - p.tz * (PROMENADE_HALF_W - 0.5), z: p.z + p.tx * (PROMENADE_HALF_W - 0.5), baseY: G, height: 4.4 });
  }
  // 北入口の歓迎サイン（進行方向左手・パビリオンの西北西）
  addGardenSign(ctx, 'gardenPlace', 4.8, 1.2, 281.5, G + 2.75, 477.5, Math.atan2(0.88, -0.47));

  // R8: 北入口ゲート（石の門柱＋鉄のアーチ＋電飾）と入口まわりの常緑樹・雪
  {
    const gateA = { x: 271.5, z: 463.5 }; // GARDEN_PRECINCT の西端（gateWest）
    const gateB = { x: 284.5, z: 459.8 }; // GARDEN_PRECINCT の東端（gateEast）
    const gdx = gateB.x - gateA.x;
    const gdz = gateB.z - gateA.z;
    const gLen = Math.hypot(gdx, gdz);
    const gtx = gdx / gLen;
    const gtz = gdz / gLen;
    const nNW = { x: gtz, z: -gtx }; // 北西（外側・カメラ側）向きの法線
    const rotNW = Math.atan2(nNW.x, nNW.z);
    const gateMid = { x: (gateA.x + gateB.x) / 2, z: (gateA.z + gateB.z) / 2 };
    const pierMat = sharedMat('northGatePier', () => {
      const t = tex.stoneBlock.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(0.45, 0.9);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, color: '#d9c7a8', roughness: 0.82, metalness: 0.03, emissive: '#3f3220', emissiveIntensity: 0.3 });
    }) as THREE.Material;
    for (const gp of [gateA, gateB]) {
      addBox(scene, { material: pierMat, cx: gp.x, cz: gp.z, sx: 1.14, sy: 1.14, sz: 1.14, y0: G, y1: G + 0.62, rotY: rotNW, name: 'north-gate-pier-base' });
      addBox(scene, { material: pierMat, cx: gp.x, cz: gp.z, sx: 0.82, sy: 0.82, sz: 0.82, y0: G + 0.62, y1: G + 4.3, rotY: rotNW, name: 'north-gate-pier' });
      addBox(scene, { material: mats.creamStone, cx: gp.x, cz: gp.z, sx: 1.08, sy: 1.08, sz: 1.08, y0: G + 4.3, y1: G + 4.66, rotY: rotNW, name: 'north-gate-pier-cap' });
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mats.glowSoft);
      globe.position.set(gp.x, G + 4.94, gp.z);
      globe.name = 'north-gate-globe';
      scene.add(globe);
      ctx.addSparkle(gp.x, G + 4.96, gp.z);
      collision.addBoxCenter(gp.x, gp.z, 1.1, 1.1, 'north-gate-pier');
    }
    // 鉄のアーチ（浅いアーチ）とアーチに沿う暖色の電飾
    const segs = 12;
    let prev: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = gateA.x + gdx * t;
      const pz = gateA.z + gdz * t;
      const py = G + 4.36 + Math.sin(Math.PI * t) * 1.12;
      if (prev) addChordBox(scene, prev, { x: px, y: py, z: pz }, 0.11, 0.14, mats.metalDark, 'north-gate-arch');
      prev = { x: px, y: py, z: pz };
      ctx.addGold(px, py + 0.17, pz);
      if (i % 2 === 0) ctx.addSparkle(px, py + 0.2, pz);
    }
    for (let i = 1; i < 24; i++) {
      const t = i / 24;
      ctx.addGold(gateA.x + gdx * t, G + 4.5 + Math.sin(Math.PI * t) * 1.17, gateA.z + gdz * t);
    }
    // 垂れ下がる電飾のスワッグ（アーチ下のカテナリー）
    for (let i = 0; i <= 32; i++) {
      const t = i / 32;
      const px = gateA.x + gdx * t;
      const pz = gateA.z + gdz * t;
      const py = G + 4.26 - Math.sin(Math.PI * t) * 0.5;
      ctx.addGold(px, py, pz);
      if (i % 6 === 0) ctx.addSparkle(px, py + 0.03, pz);
    }
    // 中央に吊るす GARDEN PLACE の看板（北西＝外側に向ける）
    {
      const sx = gateMid.x + nNW.x * 0.06;
      const sz = gateMid.z + nNW.z * 0.06;
      addBox(scene, { material: mats.woodDark, cx: sx - nNW.x * 0.06, cz: sz - nNW.z * 0.06, sx: 4.86, sy: 1.0, sz: 0.1, y0: G + 4.1, y1: G + 5.1, rotY: rotNW, name: 'north-gate-sign-backing' });
      addGardenSign(ctx, 'gardenPlace', 4.6, 0.92, sx, G + 4.6, sz, rotNW);
      for (const off of [-1.7, 1.7]) {
        const hx = gateMid.x + gtx * off;
        const hz = gateMid.z + gtz * off;
        addBox(scene, { material: mats.metalBrass, cx: hx, cz: hz, sx: 0.06, sy: 0.5, sz: 0.06, y0: G + 4.1, y1: G + 4.6, name: 'north-gate-sign-rod' });
      }
    }
    // 雪の帽子（門柱の笠とアーチ上）
    const gateSnow: InstanceItem[] = [];
    for (const gp of [gateA, gateB]) {
      gateSnow.push({ x: gp.x, y: G + 4.76, z: gp.z, sx: 0.72, sy: 0.16, sz: 0.72, rotY: rotNW });
    }
    for (const t of [0.37, 0.5, 0.63]) {
      gateSnow.push({ x: gateA.x + gdx * t, y: G + 4.36 + Math.sin(Math.PI * t) * 1.12 + 0.1, z: gateA.z + gdz * t, sx: 0.55, sy: 0.12, sz: 0.28, rotY: Math.atan2(gdx, -gdz) });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), gateSnow, 'north-gate-snow');
    // 入口の内側を彩る小さな常緑樹（イルミネーション付き）と雪だまり
    for (const [tx, tz, th, seed] of [[284.7, 468.9, 3.5, 8711], [275.4, 471.0, 3.2, 8712]] as [number, number, number, number][]) {
      props.addTree({ x: tx, z: tz, baseY: G, height: th, style: 'evergreen', lights: 72, seed, leafScale: 0.72 });
      collision.addBoxCenter(tx, tz, 0.82, 0.82, 'north-gate-tree');
    }
    const entranceSnow: InstanceItem[] = [];
    for (const [sx, sz, w] of [[276.6, 472.3, 0.9], [286.1, 470.5, 0.8], [280.2, 462.1, 1.0], [272.5, 466.4, 0.75], [288.5, 464.2, 0.9]] as [number, number, number][]) {
      entranceSnow.push({ x: sx, y: G + 0.11, z: sz, sx: w, sy: 0.22, sz: w * 0.78, rotY: sx * 0.7 });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), entranceSnow, 'north-gate-snow-piles');
  }

  // ============================================================
  // エントランスパビリオン（OSM way 93182041 の四角形を踏襲。時計塔付き）
  // ============================================================
  const pavCenter = { x: 296.0, z: 481.75 };
  const pavRot = 0.3805; // 北辺 A→B (15,-6) の向き
  const pavW = 16.2;
  const pavD = 17.5;
  const pavBase = G;
  const pavWallMat = new THREE.MeshStandardMaterial({
    map: (() => {
      const t = tex.brickWall.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(4, 3);
      t.needsUpdate = true;
      return t;
    })(),
    color: '#ffe0c4',
    roughness: 0.9,
    emissive: '#5a2f1c',
    emissiveIntensity: 0.55,
  });
  // 石の基壇・本体・コーニス
  const pavPlinthMat = sharedMat('pavilionPlinthStone', () => {
    const t = tex.stoneBlock.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4.8, 0.42);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, color: '#d8c6a8', roughness: 0.82, metalness: 0.03, emissive: '#3e3020', emissiveIntensity: 0.25 });
  }) as THREE.Material;
  addBlock(scene, { cx: pavCenter.x, cz: pavCenter.z, sx: pavW + 0.7, sz: pavD + 0.7, y0: pavBase, y1: pavBase + 1.08, rotY: pavRot, material: pavPlinthMat, name: 'pavilion-plinth' });
  addBlock(scene, { cx: pavCenter.x, cz: pavCenter.z, sx: pavW + 0.88, sz: pavD + 0.88, y0: pavBase + 1.08, y1: pavBase + 1.26, rotY: pavRot, material: mats.creamStone, name: 'pavilion-plinth-cap' });
  addBlock(scene, { cx: pavCenter.x, cz: pavCenter.z, sx: pavW, sz: pavD, y0: pavBase, y1: pavBase + 8.8, rotY: pavRot, material: pavWallMat, name: 'entrance-pavilion' });
  addBlock(scene, { cx: pavCenter.x, cz: pavCenter.z, sx: pavW + 0.6, sz: pavD + 0.6, y0: pavBase + 8.55, y1: pavBase + 9.0, rotY: pavRot, material: mats.creamStone, name: 'pavilion-cornice' });
  addPyramidRoof(scene, mats.roofSlate, pavCenter.x, pavCenter.z, pavW / 2 + 1.0, pavD / 2 + 1.0, pavBase + 9.0, 4.2, pavRot, 'pavilion-roof');
  // 屋根の上に小さな採光ドーム（ガラス調の丸屋根）
  {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.glassRoof);
    dome.position.set(pavCenter.x, pavBase + 12.4, pavCenter.z);
    dome.scale.set(1, 0.8, 1);
    scene.add(dome);
  }

  // ローカル座標 (lx, lz) → ワールド座標（回転 pavRot）
  const pavLocal = (lx: number, lz: number): Vec2 => ({
    x: pavCenter.x + lx * Math.cos(pavRot) + lz * Math.sin(pavRot),
    z: pavCenter.z - lx * Math.sin(pavRot) + lz * Math.cos(pavRot),
  });
  const faceX = pavW / 2 + 0.04;
  const faceZ = pavD / 2 + 0.04;

  // R8.12: パビリオンと時計塔の立体ディテール（石の帯・アーチ窓・白い玄関ポーチ・ガラス庇）を
  // パビリオン中心のローカル座標（+x=東南東, +z=南西）で組み立てる。既存の箱・コライダー・順路は変えない。
  const pavTrimMat = sharedMat('pavilionStoneTrim', () =>
    new THREE.MeshStandardMaterial({ color: '#eee3cc', roughness: 0.7, metalness: 0.02, emissive: '#57482f', emissiveIntensity: 0.34 }),
  ) as THREE.Material;
  const pavGroup = new THREE.Group();
  pavGroup.name = 'pavilion-detail-group';
  pavGroup.position.set(pavCenter.x, pavBase, pavCenter.z);
  pavGroup.rotation.y = pavRot;
  scene.add(pavGroup);
  type PavFace = 'pz' | 'nz' | 'px' | 'nx';
  const pavFaceInfo: Record<PavFace, { rotY: number; nx: number; nz: number }> = {
    pz: { rotY: 0, nx: 0, nz: 1 },
    nz: { rotY: Math.PI, nx: 0, nz: -1 },
    px: { rotY: Math.PI / 2, nx: 1, nz: 0 },
    nx: { rotY: -Math.PI / 2, nx: -1, nz: 0 },
  };
  const pavFacePos = (face: PavFace, c: number, y: number, off: number): [number, number, number] => {
    const f = pavFaceInfo[face];
    return [
      f.nx === 0 ? c : f.nx > 0 ? pavW / 2 + off : -pavW / 2 - off,
      y,
      f.nz === 0 ? c : f.nz > 0 ? pavD / 2 + off : -pavD / 2 - off,
    ];
  };
  const pavFaceBox = (
    face: PavFace,
    c: number,
    y: number,
    tangent: number,
    height: number,
    depth: number,
    material: THREE.Material,
    off = 0.1,
    name = 'pavilion-detail-box',
  ): THREE.Mesh => {
    const f = pavFaceInfo[face];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(tangent, height, depth), material);
    const [x, py, z] = pavFacePos(face, c, y, off + depth / 2);
    mesh.position.set(x, py, z);
    mesh.rotation.y = f.rotY;
    mesh.name = name;
    pavGroup.add(mesh);
    return mesh;
  };
  const pavFacePlane = (
    face: PavFace,
    c: number,
    y: number,
    w: number,
    h: number,
    material: THREE.Material,
    off = 0.07,
    name = 'pavilion-detail-plane',
  ): THREE.Mesh => {
    const f = pavFaceInfo[face];
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    const [x, py, z] = pavFacePos(face, c, y, off);
    mesh.position.set(x, py, z);
    mesh.rotation.y = f.rotY;
    mesh.renderOrder = 1;
    mesh.name = name;
    pavGroup.add(mesh);
    return mesh;
  };
  // クリーム石の窓枠＋アーチを持つ縦長窓（既存の単純な矩形窓を置き換える）
  const addArchedWindow = (
    face: PavFace,
    c: number,
    yBottom: number,
    w: number,
    hRect: number,
    glassMat: THREE.Material,
    frameMat: THREE.Material = pavTrimMat,
  ): void => {
    const f = pavFaceInfo[face];
    const r = w / 2;
    pavFacePlane(face, c, yBottom + hRect / 2, w, hRect, glassMat, 0.055, 'pavilion-arched-window');
    // 半円の欄間（縦長の矩形の上に載せる）
    const fan = new THREE.Mesh(new THREE.CircleGeometry(r, 20, 0, Math.PI), glassMat);
    const [fx, fy, fz] = pavFacePos(face, c, yBottom + hRect, 0.055);
    fan.position.set(fx, fy, fz);
    fan.rotation.y = f.rotY;
    fan.renderOrder = 1;
    fan.name = 'pavilion-arched-fanlight';
    pavGroup.add(fan);
    // 石の左右枠・窓台・迫り石
    for (const side of [-1, 1]) {
      pavFaceBox(face, c + side * (r + 0.09), yBottom + hRect / 2 + 0.02, 0.18, hRect + 0.14, 0.16, frameMat, 0.06, 'pavilion-arched-jamb');
    }
    pavFaceBox(face, c, yBottom - 0.08, w + 0.48, 0.14, 0.24, frameMat, 0.05, 'pavilion-arched-sill');
    const arch = new THREE.Mesh(new THREE.TorusGeometry(r + 0.07, 0.085, 6, 18, Math.PI), frameMat);
    const [ax, ay, az] = pavFacePos(face, c, yBottom + hRect, 0.14);
    arch.position.set(ax, ay, az);
    arch.rotation.y = f.rotY;
    arch.name = 'pavilion-arched-trim';
    pavGroup.add(arch);
    pavFaceBox(face, c, yBottom + hRect + r + 0.06, 0.28, 0.3, 0.2, frameMat, 0.13, 'pavilion-arched-keystone');
    // 木の十字桟（ガラスの奥行きを出す）
    pavFaceBox(face, c, yBottom + hRect / 2, 0.05, hRect, 0.045, mats.woodDark, 0.075, 'pavilion-arched-mullion');
    pavFaceBox(face, c, yBottom + hRect * 0.64, w, 0.05, 0.045, mats.woodDark, 0.075, 'pavilion-arched-transom');
  };
  const UPPER_WINDOW_XS = [-5.7, -1.9, 1.9, 5.7];
  const UPPER_WINDOW_BOTTOM = 6.0;
  const UPPER_WINDOW_H = 1.58;
  const UPPER_WINDOW_W = 1.72;
  // プラザ向け (+z ローカル) の店先と入口: 1 階は明るい店先、2 階は窓と時計塔のバルコニー
  {
    // 店先 3 軒（創作の店名テクスチャ）
    const shops: THREE.Material[] = [mats.shop_lumi, mats.shop_pan, mats.shop_mimosa];
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 4.9;
      const p = pavLocal(lx, faceZ + 0.02);
      addPlane(scene, shops[i], 4.0, 3.8, p.x, pavBase + 3.05, p.z, pavRot, 0, 'pavilion-shop');
      // 店先の上の縞になった日除け（暖色）
      const awn = pavLocal(lx, faceZ + 0.55);
      addBox(scene, { material: i === 1 ? mats.creamStone : mats.roofRed, cx: awn.x, cz: awn.z, sx: 4.3, sy: 0.13, sz: 1.1, y0: pavBase + 5.15, y1: pavBase + 5.28, rotY: pavRot });
    }
    // R8.12: 2 階のアーチ窓（石の窓枠＋半円欄間）。看板は下のガラス庇の正面に移す
    const plazaWindowMats = [mats.windowWarm, mats.windowWarm2, mats.windowCool, mats.windowWarm];
    UPPER_WINDOW_XS.forEach((lx, i) => addArchedWindow('pz', lx, UPPER_WINDOW_BOTTOM, UPPER_WINDOW_W, UPPER_WINDOW_H, plazaWindowMats[i % plazaWindowMats.length]));
    // 入口のランタン
    for (const lx of [-7.1, 7.1]) {
      const p = pavLocal(lx, faceZ + 0.45);
      addBox(scene, { material: mats.metalDark, cx: p.x, cz: p.z, sx: 0.1, sz: 0.1, y0: pavBase + 2.7, y1: pavBase + 4.4 });
      addBox(scene, { material: mats.glowSoft, cx: p.x, cz: p.z, sx: 0.34, sy: 0.44, sz: 0.34, y0: pavBase + 4.4, y1: pavBase + 4.84 });
      ctx.addSparkle(p.x, pavBase + 4.6, p.z);
    }
  }
  // 東側 (+x ローカル) の店先と窓（時計広場のツリーに面する）
  {
    const nrm = { x: Math.cos(pavRot), z: -Math.sin(pavRot) };
    const a = pavLocal(faceX, -pavD / 2 + 0.8);
    const b = pavLocal(faceX, pavD / 2 - 0.8);
    addLitWindows(scene, { a, b, nx: nrm.x, nz: nrm.z, y: pavBase + 2.75, height: 3.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowWarm2], margin: 0.5, offset: 0.05, aspect: 1.3, name: 'pavilion-side-shop-glow' });
    addPlane(scene, mats.shop_pan, 3.0, 3.3, pavLocal(faceX + 0.07, 2.4).x, pavBase + 2.7, pavLocal(faceX + 0.07, 2.4).z, Math.atan2(nrm.x, nrm.z), 0, 'pavilion-side-shop');
  }
  // 北西側（くすのき通りに面する −z 面）と南西側 (−x 面) の窓・入口
  {
    const nrmNW = { x: -Math.sin(pavRot), z: -Math.cos(pavRot) };
    addLitWindows(scene, { a: pavLocal(-pavW / 2 + 0.7, -faceZ), b: pavLocal(pavW / 2 - 0.7, -faceZ), nx: nrmNW.x, nz: nrmNW.z, y: pavBase + 3.0, height: 2.8, count: 3, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowWarm2, mats.windowDim], margin: 0.5, offset: 0.05, aspect: 1.2, name: 'pavilion-road-window' });
    // R8.12: 道路側と東西側の上階も、石枠のアーチ窓で統一する
    const roadWindowMats = [mats.windowWarm, mats.windowCool, mats.windowWarm2, mats.windowDim];
    UPPER_WINDOW_XS.forEach((lx, i) => addArchedWindow('nz', lx, UPPER_WINDOW_BOTTOM, UPPER_WINDOW_W, UPPER_WINDOW_H, roadWindowMats[i % roadWindowMats.length]));
    const eastWindowMats = [mats.windowWarm2, mats.windowWarm, mats.windowCool, mats.windowDim];
    UPPER_WINDOW_XS.forEach((lz, i) => addArchedWindow('px', lz, UPPER_WINDOW_BOTTOM, UPPER_WINDOW_W, UPPER_WINDOW_H, eastWindowMats[i % eastWindowMats.length]));
    const westWindowMats = [mats.windowWarm, mats.windowDim, mats.windowWarm2, mats.windowCool];
    UPPER_WINDOW_XS.forEach((lz, i) => addArchedWindow('nx', lz, UPPER_WINDOW_BOTTOM, UPPER_WINDOW_W, UPPER_WINDOW_H, westWindowMats[i % westWindowMats.length]));
    const nrmSW = { x: -Math.cos(pavRot), z: Math.sin(pavRot) };
    addLitWindows(scene, { a: pavLocal(-faceX, -pavD / 2 + 0.8), b: pavLocal(-faceX, pavD / 2 - 0.8), nx: nrmSW.x, nz: nrmSW.z, y: pavBase + 3.0, height: 3.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowDim], margin: 0.5, offset: 0.05, aspect: 1.2, name: 'pavilion-promenade-window' });
    // 道路側の 1 階窓の間に、白い石の付柱を入れて 3 つの大きな開口を読み分ける
    for (const lx of [-2.3, 2.3]) {
      pavFaceBox('nz', lx, 3.05, 0.34, 3.5, 0.3, pavTrimMat, 0.02, 'pavilion-road-ground-pilaster');
      pavFaceBox('nz', lx, 1.5, 0.52, 0.5, 0.42, pavTrimMat, 0.02, 'pavilion-road-ground-pilaster-base');
      pavFaceBox('nz', lx, 4.62, 0.5, 0.34, 0.4, pavTrimMat, 0.02, 'pavilion-road-ground-pilaster-cap');
    }
  }

  // パビリオンの花箱・コーニスの電飾（全 4 面を立体的に見せる。窓枠は上のアーチ窓ヘルパーで追加済み）
  {
    const pavFlowerBoxes: InstanceItem[] = [];
    const pavGreens: InstanceItem[] = [];
    const pushFlowerBox = (lx: number, lz: number, w: number): void => {
      const p = pavLocal(lx, lz);
      pavFlowerBoxes.push({ x: p.x, y: pavBase + 5.98, z: p.z, sx: w, sy: 0.34, sz: 0.54, rotY: pavRot });
      pavGreens.push({ x: p.x, y: pavBase + 6.3, z: p.z, sx: w - 0.25, sy: 0.42, sz: 0.42, rotY: pavRot });
      for (let k = 0; k < 5; k++) {
        const u = (k / 4 - 0.5) * (w - 0.5);
        ctx.addGold(p.x + Math.cos(pavRot) * u, pavBase + 6.54, p.z - Math.sin(pavRot) * u);
      }
    };
    // 4 面のアーチ窓（中心 ±1.9, ±5.7）に合わせた花箱
    for (const lx of UPPER_WINDOW_XS) {
      pushFlowerBox(lx, faceZ + 0.3, 1.95);
      pushFlowerBox(lx, -(faceZ + 0.3), 1.95);
    }
    for (const lz of UPPER_WINDOW_XS) {
      pushFlowerBox(faceX + 0.3, lz, 1.95);
      pushFlowerBox(-(faceX + 0.3), lz, 1.95);
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, pavFlowerBoxes, 'pavilion-flower-boxes');
    addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, pavGreens, 'pavilion-flower-greens');
    // 東側 (+x) の店先に日除けと棚
    {
      const p = pavLocal(faceX + 0.45, 1.8);
      addBox(scene, { material: mats.roofRed, cx: p.x, cz: p.z, sx: 0.95, sy: 0.12, sz: 4.6, y0: pavBase + 4.45, y1: pavBase + 4.57, rotY: pavRot, name: 'pavilion-side-awning' });
      const q = pavLocal(faceX + 0.26, 1.8);
      addBox(scene, { material: mats.woodDark, cx: q.x, cz: q.z, sx: 0.3, sy: 0.14, sz: 3.7, y0: pavBase + 0.9, y1: pavBase + 1.04, rotY: pavRot, name: 'pavilion-side-sill' });
    }
    // パビリオンのコーニスに沿った金色の電飾（4 辺）
    const halfW = pavW / 2 + 0.34;
    const halfD = pavD / 2 + 0.34;
    const corners: [number, number][] = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [halfW, halfD],
      [-halfW, halfD],
    ];
    let gi = 0;
    for (let e = 0; e < corners.length; e++) {
      const [x0, z0] = corners[e];
      const [x1, z1] = corners[(e + 1) % corners.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.round(len / 0.62);
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const p = pavLocal(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t);
        ctx.addGold(p.x, pavBase + 8.78, p.z);
        if (gi % 6 === 0) ctx.addSparkle(p.x, pavBase + 8.82, p.z);
        gi++;
      }
    }
    // 時計塔のバンドと屋根の縁にも電飾
    for (const lx of [-1, 1]) {
      for (const lz of [-1, 1]) {
        const p = pavLocal(4.7 + lx * (5.2 / 2 + 0.32), -5.9 + lz * (5.2 / 2 + 0.32));
        ctx.addSparkle(p.x, pavBase + 10.9, p.z);
      }
    }
    const towerCorners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    for (let e = 0; e < towerCorners.length; e++) {
      const [ax, az] = towerCorners[e];
      const [bx, bz] = towerCorners[(e + 1) % towerCorners.length];
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        const lx = 4.7 + (ax + (bx - ax) * t) * (5.2 / 2 + 0.34);
        const lz = -5.9 + (az + (bz - az) * t) * (5.2 / 2 + 0.34);
        const p = pavLocal(lx, lz);
        ctx.addGold(p.x, pavBase + 18.5, p.z);
        if (k % 4 === 0) ctx.addSparkle(p.x, pavBase + 18.54, p.z);
      }
    }
  }

  // R5: パビリオンの石材の柱・帯・雨樋・壁灯（立面の平板さをなくす）
  {
    const pilasterMat = pavTrimMat;
    // 四隅は、角石（クォイン）を交互に積んだ伝統的な石の隅飾りにする
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = pavLocal(sx * (pavW / 2 + 0.06), sz * (pavD / 2 + 0.06));
        addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: 0.68, sy: 0.68, sz: 0.68, y0: pavBase, y1: pavBase + 0.55, rotY: pavRot, name: 'pavilion-pilaster-base' });
        addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: 0.66, sy: 0.66, sz: 0.66, y0: pavBase + 8.2, y1: pavBase + 8.55, rotY: pavRot, name: 'pavilion-pilaster-cap' });
        for (let q = 0; q < 18; q++) {
          const wq = q % 2 === 0 ? 0.62 : 0.44;
          const qy = 1.42 + q * 0.38;
          const m = new THREE.Mesh(new THREE.BoxGeometry(wq, 0.32, wq), pilasterMat);
          m.position.set(sx * (pavW / 2 + 0.05), qy, sz * (pavD / 2 + 0.05));
          m.name = 'pavilion-quoin';
          pavGroup.add(m);
        }
      }
    }
    // 中间の石の帯（4 面）
    for (const [lx, lz, wx, wz] of [
      [0, faceZ + 0.04, pavW + 0.12, 0.14],
      [0, -(faceZ + 0.04), pavW + 0.12, 0.14],
      [faceX + 0.04, 0, 0.14, pavD + 0.12],
      [-(faceX + 0.04), 0, 0.14, pavD + 0.12],
    ] as [number, number, number, number][]) {
      const p = pavLocal(lx, lz);
      addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: wx, sy: 0.18, sz: wz, y0: pavBase + 4.92, y1: pavBase + 5.1, rotY: pavRot, name: 'pavilion-string-course' });
    }
    // 雨樋（真鍮ではなく暗い金属の細い縦樋）
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = pavLocal(sx * (pavW / 2 - 0.12), sz * (pavD / 2 + 0.14));
        addBox(scene, { material: mats.metalDark, cx: p.x, cz: p.z, sx: 0.07, sy: 0.07, sz: 0.07, y0: pavBase + 0.05, y1: pavBase + 8.7, rotY: pavRot, name: 'pavilion-downspout' });
      }
    }
    // 壁に付く小さなスコーン灯（道路側とプラザ側）
    const sconceSpots: [number, number, number, number][] = [
      [-(pavW / 2 + 0.24), faceZ - 0.4, -Math.sin(pavRot), -Math.cos(pavRot)],
      [pavW / 2 + 0.24, faceZ - 0.4, Math.sin(pavRot), Math.cos(pavRot)],
      [-faceX, 4.1, Math.cos(pavRot), -Math.sin(pavRot)],
      [faceX, 4.1, -Math.cos(pavRot), Math.sin(pavRot)],
    ];
    for (const [lx, lz, nx, nz] of sconceSpots) {
      const p = pavLocal(lx, lz);
      addBox(scene, { material: mats.metalDark, cx: p.x + nx * 0.1, cz: p.z + nz * 0.1, sx: 0.36, sy: 0.06, sz: 0.06, y0: pavBase + 5.05, y1: pavBase + 5.11, rotY: Math.atan2(nx, nz), name: 'pavilion-sconce-arm' });
      addBox(scene, { material: mats.glowWarm, cx: p.x + nx * 0.26, cz: p.z + nz * 0.26, sx: 0.2, sy: 0.32, sz: 0.2, y0: pavBase + 4.92, y1: pavBase + 5.24, rotY: Math.atan2(nx, nz), name: 'pavilion-sconce' });
      ctx.addSparkle(p.x + nx * 0.26, pavBase + 5.1, p.z + nz * 0.26);
    }
    // R5: パビリオンのコーニス（屋根の軒）に積もる雪
    {
      const snowRng = createRng(5122);
      const items: InstanceItem[] = [];
      const hs = pavW / 2 + 0.34;
      const hd = pavD / 2 + 0.34;
      const corners: [number, number][] = [[-hs, -hd], [hs, -hd], [hs, hd], [-hs, hd]];
      for (let e = 0; e < corners.length; e++) {
        const [x0, z0] = corners[e];
        const [x1, z1] = corners[(e + 1) % corners.length];
        const len = Math.hypot(x1 - x0, z1 - z0);
        const n = Math.round(len / 1.25);
        for (let k = 0; k < n; k++) {
          if (snowRng.chance(0.25)) continue;
          const tt = (k + 0.5) / n;
          const p = pavLocal(x0 + (x1 - x0) * tt, z0 + (z1 - z0) * tt);
          items.push({
            x: p.x,
            y: pavBase + 9.06,
            z: p.z,
            sx: snowRng.range(0.35, 0.62),
            sy: snowRng.range(0.08, 0.15),
            sz: snowRng.range(0.3, 0.48),
            rotY: pavRot + snowRng.range(-0.3, 0.3),
          });
        }
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), items, 'pavilion-cornice-snow');
    }
  }

  // R8.12: 白い柱列の玄関ポーチ（道路側）と白フレームのガラス庇（プラザ側）。
  // どちらも既存の 1 階店先・窓の手前に張り出すだけで、建物の当たり判定と歩行順路には干渉しない。
  {
    const canopyGlassMat = sharedMat('pavilionGlassCanopy', () =>
      new THREE.MeshPhysicalMaterial({
        color: '#d3e8ea',
        roughness: 0.08,
        metalness: 0.25,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        side: THREE.DoubleSide,
        envMap: tex.nightEnv,
        envMapIntensity: 0.85,
        emissive: '#33566a',
        emissiveIntensity: 0.55,
      }),
    ) as THREE.Material;
    const localBox = (
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      name: string,
      rotX = 0,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
      mesh.position.set(x, y, z);
      mesh.rotation.x = rotX;
      mesh.name = name;
      pavGroup.add(mesh);
      return mesh;
    };
    const localCylinder = (
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
      topR: number,
      bottomR: number,
      height: number,
      segs: number,
      name: string,
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, bottomR, height, segs), material);
      mesh.position.set(x, y, z);
      mesh.name = name;
      pavGroup.add(mesh);
      return mesh;
    };
    const localSphere = (material: THREE.Material, x: number, y: number, z: number, r: number, name: string, scaleY = 1): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), material);
      mesh.position.set(x, y, z);
      mesh.scale.y = scaleY;
      mesh.name = name;
      pavGroup.add(mesh);
      return mesh;
    };
    const porticoSnow: InstanceItem[] = [];
    const addSnowAt = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number): void => {
      const p = pavLocal(lx, lz);
      porticoSnow.push({ x: p.x, y: pavBase + ly, z: p.z, sx, sy, sz, rotY: pavRot });
    };
    const addGlobeLights = (xs: number[], y: number, lz: number, r: number): void => {
      for (const lx of xs) {
        localSphere(mats.glowSoft, lx, y, lz, r, 'pavilion-portico-globe');
        const p = pavLocal(lx, lz);
        ctx.addSparkle(p.x, pavBase + y, p.z);
      }
    };
    const addGoldEdge = (lx0: number, lx1: number, ly: number, lz: number, n = 28): void => {
      for (let i = 0; i <= n; i++) {
        const lx = lx0 + ((lx1 - lx0) * i) / n;
        const p = pavLocal(lx, lz);
        ctx.addGold(p.x, pavBase + ly, p.z);
        if (i % 5 === 0) ctx.addSparkle(p.x, pavBase + ly + 0.03, p.z);
      }
    };
    const addPlanter = (lx: number, lz: number, w: number, d: number, label: string): void => {
      localBox(mats.woodDark, lx, 0.32, lz, w, 0.54, d, `${label}-box`);
      localBox(pavTrimMat, lx, 0.61, lz, w + 0.12, 0.1, d + 0.12, `${label}-lip`);
      // 低い常緑の茂み（3 球）と赤い実、雪帽子、足元の電飾
      for (let k = -1; k <= 1; k++) {
        const gx = lx + (k * w) / 3.2;
        localSphere(mats.foliageLit, gx, 0.86 + (k === 0 ? 0.06 : 0), lz, 0.3, `${label}-greens`, 0.82).scale.x = 1.15;
      }
      addSnowAt(lx, 1.1, lz, w * 0.44, 0.1, d * 0.42);
      const wpt = pavLocal(lx, lz);
      ctx.addSparkle(wpt.x, pavBase + 1.08, wpt.z);
      collision.addBoxCenter(wpt.x, wpt.z, w + 0.05, d + 0.05, `${label}-collider`);
      // 赤い実（植栽の前に小さな光点を 3 つ）
      for (let k = -1; k <= 1; k++) {
        const rx = lx + k * w * 0.28;
        const rp = pavLocal(rx, lz);
        ctx.addRed(rp.x, pavBase + 0.94 + (k === 0 ? 0.05 : 0), rp.z);
      }
    };

    // ---- 道路（北西）側の正面玄関ポーチ ----
    {
      const beamZ = -11.05;
      const beamW = 12.7;
      localBox(pavTrimMat, 0, 5.35, beamZ, beamW, 0.8, 0.38, 'pavilion-portico-entablature');
      localBox(pavTrimMat, 0, 5.8, beamZ - 0.02, beamW + 0.34, 0.11, 0.62, 'pavilion-portico-cornice');
      localBox(pavTrimMat, 0, 4.92, beamZ, beamW + 0.16, 0.11, 0.5, 'pavilion-portico-bottom-trim');
      // 4 本の白い丸柱（台座・胴・柱頭）
      const colXs = [-5.25, -1.75, 1.75, 5.25];
      const colZ = -10.86;
      for (const lx of colXs) {
        localBox(pavTrimMat, lx, 0.16, colZ, 0.62, 0.32, 0.62, 'pavilion-portico-column-pedestal');
        localCylinder(pavTrimMat, lx, 0.39, colZ, 0.3, 0.34, 0.14, 16, 'pavilion-portico-column-base');
        localCylinder(pavTrimMat, lx, 2.4, colZ, 0.2, 0.235, 3.9, 16, 'pavilion-portico-column-shaft');
        localCylinder(pavTrimMat, lx, 4.4, colZ, 0.3, 0.21, 0.14, 16, 'pavilion-portico-column-neck');
        localBox(pavTrimMat, lx, 4.61, colZ, 0.58, 0.28, 0.58, 'pavilion-portico-column-abacus');
        localBox(pavTrimMat, lx, 4.84, colZ, 0.46, 0.2, 0.46, 'pavilion-portico-column-block');
        const wp = pavLocal(lx, colZ);
        collision.addBoxCenter(wp.x, wp.z, 0.54, 0.54, 'pavilion-portico-column');
      }
      // ガラス屋根（壁から手前へ緩く下がる）と白フレームの登り梁・母屋
      const roofCenterZ = -9.9;
      const roofAngle = -Math.atan2(0.42, 2.3);
      localBox(canopyGlassMat, 0, 5.77, roofCenterZ, 12.5, 0.045, 2.42, 'pavilion-portico-glass', roofAngle);
      for (const lx of [-6.12, -3.06, 0, 3.06, 6.12]) {
        localBox(pavTrimMat, lx, 5.8, roofCenterZ, 0.11, 0.09, 2.46, 'pavilion-portico-rib', roofAngle);
      }
      for (const lx of [-6.28, 6.28]) {
        localBox(pavTrimMat, lx, 5.74, roofCenterZ, 0.16, 0.14, 2.5, 'pavilion-portico-side-beam', roofAngle);
      }
      localBox(pavTrimMat, 0, 5.96, -9.92, 12.7, 0.08, 0.12, 'pavilion-portico-wall-purlin');
      localBox(pavTrimMat, 0, 5.68, -10.86, 12.7, 0.08, 0.12, 'pavilion-portico-front-purlin');
      // 正面のクリーム看板（創作名）と真鍮枠
      {
        const sp = pavLocal(0, beamZ - 0.2);
        addGardenSign(ctx, 'pavilionEntrance', 4.5, 0.74, sp.x, pavBase + 5.35, sp.z, pavRot + Math.PI);
        localBox(mats.metalBrass, 0, 5.76, beamZ - 0.2, 4.66, 0.05, 0.06, 'pavilion-portico-sign-top-trim');
        localBox(mats.metalBrass, 0, 4.94, beamZ - 0.2, 4.66, 0.05, 0.06, 'pavilion-portico-sign-bottom-trim');
      }
      // 暖色の小球ランプと、垂れ飾りに沿う電飾（既存の雰囲気を引き継ぐ）
      addGlobeLights([-4.4, -2.2, 0, 2.2, 4.4], 4.8, beamZ + 0.1, 0.11);
      addGoldEdge(-6.1, 6.1, 5.84, beamZ - 0.36, 28);
      // 笠石の雪
      for (let k = 0; k < 11; k++) {
        if (k % 5 === 2) continue;
        const lx = -5.8 + (k / 10) * 11.6;
        addSnowAt(lx, 5.89, beamZ - 0.02, 0.36 + (k % 3) * 0.05, 0.08 + (k % 2) * 0.025, 0.24);
      }
      // 道路側の黒いボラード（入口アプローチの縁）と植栽
      const bolZ = -13.55;
      for (const lx of [-6.3, -4.2, -2.1, 0, 2.1, 4.2, 6.3]) {
        localCylinder(mats.metalDark, lx, 0.41, bolZ, 0.085, 0.11, 0.82, 10, 'pavilion-entrance-bollard');
        localCylinder(mats.metalBrass, lx, 0.73, bolZ, 0.1, 0.1, 0.07, 10, 'pavilion-entrance-bollard-band');
        localSphere(mats.metalDark, lx, 0.84, bolZ, 0.095, 'pavilion-entrance-bollard-cap', 0.55);
        addSnowAt(lx, 0.9, bolZ, 0.13, 0.045, 0.13);
        const bp = pavLocal(lx, bolZ);
        collision.addBoxCenter(bp.x, bp.z, 0.27, 0.27, 'pavilion-entrance-bollard');
      }
      addPlanter(-7.15, -10.25, 1.55, 0.64, 'pavilion-road-planter');
      addPlanter(7.15, -10.25, 1.55, 0.64, 'pavilion-road-planter');
    }

    // ---- 時計広場（南西）側の白フレーム・ガラス庇 ----
    {
      const beamZ = 11.05;
      const beamW = 13.9;
      localBox(pavTrimMat, 0, 5.31, beamZ, beamW, 0.74, 0.34, 'pavilion-plaza-canopy-entablature');
      localBox(pavTrimMat, 0, 5.74, beamZ + 0.02, beamW + 0.34, 0.11, 0.58, 'pavilion-plaza-canopy-cornice');
      localBox(pavTrimMat, 0, 4.93, beamZ, beamW + 0.16, 0.1, 0.46, 'pavilion-plaza-canopy-bottom-trim');
      // 細い白い柱（4 本）と台座
      const postXs = [-6.6, -2.25, 2.25, 6.6];
      const postZ = 10.88;
      for (const lx of postXs) {
        localBox(pavTrimMat, lx, 0.14, postZ, 0.36, 0.28, 0.36, 'pavilion-plaza-canopy-post-base');
        localBox(pavTrimMat, lx, 2.52, postZ, 0.17, 4.48, 0.17, 'pavilion-plaza-canopy-post');
        localBox(pavTrimMat, lx, 4.82, postZ, 0.34, 0.18, 0.34, 'pavilion-plaza-canopy-post-cap');
        const wp = pavLocal(lx, postZ);
        collision.addBoxCenter(wp.x, wp.z, 0.32, 0.32, 'pavilion-plaza-canopy-post');
      }
      // ガラス屋根と白いリブ（壁側がやや高い）
      const roofCenterZ = 9.9;
      const roofAngle = Math.atan2(0.28, 2.3);
      localBox(canopyGlassMat, 0, 5.82, roofCenterZ, 13.65, 0.045, 2.4, 'pavilion-plaza-canopy-glass', roofAngle);
      for (const lx of [-6.72, -3.36, 0, 3.36, 6.72]) {
        localBox(pavTrimMat, lx, 5.85, roofCenterZ, 0.1, 0.085, 2.44, 'pavilion-plaza-canopy-rib', roofAngle);
      }
      for (const lx of [-6.86, 6.86]) {
        localBox(pavTrimMat, lx, 5.78, roofCenterZ, 0.15, 0.13, 2.48, 'pavilion-plaza-canopy-side-beam', roofAngle);
      }
      localBox(pavTrimMat, 0, 5.98, 9.92, 13.85, 0.08, 0.12, 'pavilion-plaza-canopy-wall-purlin');
      localBox(pavTrimMat, 0, 5.7, 10.86, 13.85, 0.08, 0.12, 'pavilion-plaza-canopy-front-purlin');
      // 正面のクリーム看板と真鍮枠（プラザ向き）
      {
        const sp = pavLocal(0, beamZ + 0.18);
        addGardenSign(ctx, 'pavilionEntrance', 4.6, 0.75, sp.x, pavBase + 5.31, sp.z, pavRot);
        localBox(mats.metalBrass, 0, 5.71, beamZ + 0.18, 4.76, 0.05, 0.06, 'pavilion-plaza-sign-top-trim');
        localBox(mats.metalBrass, 0, 4.91, beamZ + 0.18, 4.76, 0.05, 0.06, 'pavilion-plaza-sign-bottom-trim');
      }
      addGlobeLights([-5.4, -2.7, 0, 2.7, 5.4], 4.8, beamZ - 0.08, 0.115);
      addGoldEdge(-6.7, 6.7, 5.81, beamZ + 0.34, 32);
      // ガラス庇の縁に積もる雪
      for (let k = 0; k < 13; k++) {
        if (k % 6 === 3) continue;
        const lx = -6.3 + (k / 12) * 12.6;
        addSnowAt(lx, 5.82, beamZ, 0.38 + (k % 3) * 0.05, 0.08 + (k % 2) * 0.025, 0.24);
      }
      // プラザ側の植栽（低い木製プランター）
      addPlanter(-6.15, 11.85, 1.6, 0.62, 'pavilion-plaza-planter');
      addPlanter(6.15, 11.85, 1.6, 0.62, 'pavilion-plaza-planter');
    }

    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), porticoSnow, 'pavilion-portico-snow');
  }

  // 時計塔（パビリオンの北寄りに立つ。からくり時計付き）
  const towerL = { lx: 4.7, lz: -5.9 };
  const clockPos = pavLocal(towerL.lx, towerL.lz);
  const towerW = 5.2;
  const towerHalf = towerW / 2;
  const towerFaceY = 14.95; // 文字盤中心（建物の地上高からの相対 y）
  const faceY = pavBase + towerFaceY;
  const plateHalf = 1.725;
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.8, sz: towerW + 0.8, y0: pavBase, y1: G + 2.2, rotY: pavRot, material: pavTrimMat, name: 'clock-tower-base' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW, sz: towerW, y0: pavBase, y1: pavBase + 18.4, rotY: pavRot, material: pavWallMat, name: 'clock-tower' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.5, sz: towerW + 0.5, y0: pavBase + 10.55, y1: pavBase + 10.95, rotY: pavRot, material: pavTrimMat, name: 'clock-tower-band' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.7, sz: towerW + 0.7, y0: pavBase + 18.2, y1: pavBase + 18.8, rotY: pavRot, material: pavTrimMat, name: 'clock-tower-cornice' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.34, sz: towerW + 0.34, y0: pavBase + 18.84, y1: pavBase + 19.0, rotY: pavRot, material: mats.roofSlate, name: 'clock-tower-cornice-shadow' });
  addPyramidRoof(scene, mats.roofSlate, clockPos.x, clockPos.z, towerW / 2 + 0.8, towerW / 2 + 0.8, pavBase + 18.9, 4.9, pavRot, 'clock-tower-roof');
  // 頂飾り（真鍮の細い竿と金色の球）
  {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.62, 8), mats.metalBrass);
    rod.position.set(clockPos.x, pavBase + 23.96, clockPos.z);
    rod.name = 'clock-tower-finial-rod';
    scene.add(rod);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 9), mats.glowGold);
    finial.position.set(clockPos.x, pavBase + 24.28, clockPos.z);
    finial.name = 'clock-tower-finial';
    scene.add(finial);
    ctx.addSparkle(clockPos.x, pavBase + 24.28, clockPos.z);
  }
  // 四隅のピナクル（石の台＋スレートの尖塔）
  {
    const pins: InstanceItem[] = [];
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const p = pavLocal(towerL.lx + dx * (towerW / 2 - 0.18), towerL.lz + dz * (towerW / 2 - 0.18));
        pins.push({ x: p.x, y: pavBase + 19.7, z: p.z, sx: 0.46, sy: 1.8, sz: 0.46 });
      }
    }
    addInstances(scene, new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), mats.roofSlate, pins, 'clock-tower-pinnacles');
  }
  // 時計塔の四面に共通するローカル座標ヘルパー（塔の中心 towerL を基準にする）
  const towerPoint = (face: PavFace, c: number, y: number, off: number): [number, number, number] => {
    const f = pavFaceInfo[face];
    const tx = face === 'pz' || face === 'nz' ? c : 0;
    const tz = face === 'px' || face === 'nx' ? c : 0;
    return [towerL.lx + tx + f.nx * (towerHalf + off), y, towerL.lz + tz + f.nz * (towerHalf + off)];
  };
  const towerBox = (
    face: PavFace,
    c: number,
    y: number,
    tangent: number,
    height: number,
    depth: number,
    material: THREE.Material,
    startOff: number,
    name: string,
  ): THREE.Mesh => {
    const f = pavFaceInfo[face];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(tangent, height, depth), material);
    const [x, py, z] = towerPoint(face, c, y, startOff + depth / 2);
    mesh.position.set(x, py, z);
    mesh.rotation.y = f.rotY;
    mesh.name = name;
    pavGroup.add(mesh);
    return mesh;
  };
  const towerPlane = (
    face: PavFace,
    c: number,
    y: number,
    w: number,
    h: number,
    material: THREE.Material,
    off: number,
    name: string,
  ): THREE.Mesh => {
    const f = pavFaceInfo[face];
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    const [x, py, z] = towerPoint(face, c, y, off);
    mesh.position.set(x, py, z);
    mesh.rotation.y = f.rotY;
    mesh.renderOrder = 1;
    mesh.name = name;
    pavGroup.add(mesh);
    return mesh;
  };
  const towerFaces: PavFace[] = ['nz', 'pz', 'px', 'nx'];
  // 四隅の角石（クォイン）
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      for (let q = 0; q < 18; q++) {
        const wq = q % 2 === 0 ? 0.56 : 0.4;
        const m = new THREE.Mesh(new THREE.BoxGeometry(wq, 0.34, wq), pavTrimMat);
        m.position.set(towerL.lx + dx * (towerHalf + 0.04), 9.18 + q * 0.5, towerL.lz + dz * (towerHalf + 0.04));
        m.name = 'clock-tower-quoin';
        pavGroup.add(m);
      }
    }
  }
  // 四面の張り出しバルコニー（オーリエル）と、その上のガラス窓
  for (const face of towerFaces) {
    // 持ち送り（下からせり出す段状の石）
    towerBox(face, 0, 11.06, 2.2, 0.18, 0.28, pavTrimMat, 0.0, 'clock-oriel-corbel-1');
    towerBox(face, 0, 11.23, 2.75, 0.16, 0.58, pavTrimMat, 0.0, 'clock-oriel-corbel-2');
    towerBox(face, 0, 11.38, 3.3, 0.14, 0.88, pavTrimMat, 0.0, 'clock-oriel-corbel-3');
    towerBox(face, 0, 11.5, 3.55, 0.1, 1.02, pavTrimMat, 0.0, 'clock-oriel-floor');
    // 奥の暗いガラス窓と白い桟
    towerPlane(face, 0, 12.28, 3.0, 1.42, mats.windowDim, 0.055, 'clock-oriel-window');
    for (const c of [-0.52, 0.52]) {
      towerBox(face, c, 12.28, 0.07, 1.42, 0.08, pavTrimMat, 0.05, 'clock-oriel-mullion');
    }
    // 左右の石の妻柱
    for (const side of [-1, 1]) {
      towerBox(face, side * 1.55, 12.28, 0.24, 1.46, 0.9, pavTrimMat, 0.0, 'clock-oriel-side-pier');
    }
    // 手すり（腰壁・5 本の親柱・笠）
    towerBox(face, 0, 11.85, 3.28, 0.6, 0.15, pavTrimMat, 0.78, 'clock-oriel-apron');
    for (const c of [-1.36, -0.68, 0, 0.68, 1.36]) {
      towerBox(face, c, 12.47, 0.09, 0.64, 0.1, pavTrimMat, 0.8, 'clock-oriel-baluster');
    }
    towerBox(face, 0, 12.86, 3.36, 0.12, 0.2, pavTrimMat, 0.76, 'clock-oriel-top-rail');
    // 上の石の笠（ clock プレートの直下まで）
    towerBox(face, 0, 13.16, 3.75, 0.26, 1.12, pavTrimMat, 0.0, 'clock-oriel-cornice');
    towerBox(face, 0, 13.33, 3.93, 0.1, 1.22, pavTrimMat, 0.0, 'clock-oriel-cornice-cap');
    // 文字盤の石枠
    towerBox(face, -(plateHalf + 0.1), towerFaceY, 0.2, plateHalf * 2 + 0.2, 0.4, pavTrimMat, 0.02, 'clock-frame-left');
    towerBox(face, plateHalf + 0.1, towerFaceY, 0.2, plateHalf * 2 + 0.2, 0.4, pavTrimMat, 0.02, 'clock-frame-right');
    towerBox(face, 0, towerFaceY + plateHalf + 0.1, plateHalf * 2 + 0.4, 0.2, 0.4, pavTrimMat, 0.02, 'clock-frame-top');
    towerBox(face, 0, towerFaceY - plateHalf - 0.1, plateHalf * 2 + 0.4, 0.2, 0.4, pavTrimMat, 0.02, 'clock-frame-bottom');
    // 文字盤の上に載る三角破風（外側はクリーム石、内側はスレート＋金の飾り球）
    const pedBase = towerFaceY + plateHalf + 0.05;
    const pedH = 1.2;
    {
      const outer = new THREE.Shape();
      outer.moveTo(-1.98, pedBase);
      outer.lineTo(1.98, pedBase);
      outer.lineTo(0, pedBase + pedH);
      outer.closePath();
      const outerGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.26, bevelEnabled: false });
      const outerMesh = new THREE.Mesh(outerGeo, pavTrimMat);
      const [ox, oy, oz] = towerPoint(face, 0, 0, 0.03);
      outerMesh.position.set(ox, oy, oz);
      outerMesh.rotation.y = pavFaceInfo[face].rotY;
      outerMesh.name = 'clock-pediment-cream';
      pavGroup.add(outerMesh);

      const inner = new THREE.Shape();
      inner.moveTo(-1.34, pedBase + 0.2);
      inner.lineTo(1.34, pedBase + 0.2);
      inner.lineTo(0, pedBase + 0.98);
      inner.closePath();
      const innerMesh = new THREE.Mesh(new THREE.ShapeGeometry(inner), mats.roofSlate);
      const [ix, iy, iz] = towerPoint(face, 0, 0, 0.33);
      innerMesh.position.set(ix, iy, iz);
      innerMesh.rotation.y = pavFaceInfo[face].rotY;
      innerMesh.name = 'clock-pediment-slate';
      pavGroup.add(innerMesh);

      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.glowGold);
      const [bx, by, bz] = towerPoint(face, 0, pedBase + 0.52, 0.4);
      boss.position.set(bx, by, bz);
      boss.name = 'clock-pediment-boss';
      pavGroup.add(boss);
    }
  }
  // 時計の文字盤（四面）と動く針
  const clockFaces: { x: number; z: number; rotY: number }[] = [
    { x: clockPos.x + Math.cos(pavRot) * (towerHalf + 0.13), z: clockPos.z - Math.sin(pavRot) * (towerHalf + 0.13), rotY: Math.atan2(Math.cos(pavRot), -Math.sin(pavRot)) },
    { x: clockPos.x - Math.cos(pavRot) * (towerHalf + 0.13), z: clockPos.z + Math.sin(pavRot) * (towerHalf + 0.13), rotY: Math.atan2(-Math.cos(pavRot), Math.sin(pavRot)) },
    { x: clockPos.x + Math.sin(pavRot) * (towerHalf + 0.13), z: clockPos.z + Math.cos(pavRot) * (towerHalf + 0.13), rotY: pavRot },
    { x: clockPos.x - Math.sin(pavRot) * (towerHalf + 0.13), z: clockPos.z - Math.cos(pavRot) * (towerHalf + 0.13), rotY: pavRot + Math.PI },
  ];
  for (const f of clockFaces) addPlane(scene, mats.clockFace, plateHalf * 2, plateHalf * 2, f.x, faceY, f.z, f.rotY, 0, 'clock-face');
  {
    const handMat = new THREE.MeshBasicMaterial({ color: '#2c2115' });
    const hourGeo = new THREE.BoxGeometry(0.12, 0.95, 0.03);
    hourGeo.translate(0, 0.32, 0);
    const minuteGeo = new THREE.BoxGeometry(0.085, 1.35, 0.03);
    minuteGeo.translate(0, 0.5, 0);
    const hourHands = new THREE.InstancedMesh(hourGeo, handMat, 4);
    const minuteHands = new THREE.InstancedMesh(minuteGeo, handMat, 4);
    for (const h of [hourHands, minuteHands]) {
      h.userData.noMerge = true;
      h.frustumCulled = false;
      scene.add(h);
    }
    const baseMats: THREE.Matrix4[] = [];
    const unitScale = new THREE.Vector3(1, 1, 1);
    clockFaces.forEach((f, idx) => {
      const nx = Math.sin(f.rotY);
      const nz = Math.cos(f.rotY);
      const pos = new THREE.Vector3(f.x + nx * 0.05, faceY, f.z + nz * 0.05);
      const quatY = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.rotY, 0));
      baseMats.push(new THREE.Matrix4().compose(pos, quatY, unitScale));
      void idx;
    });
    const rot = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    ctx.updatables.push({
      update() {
        const now = new Date();
        const minutes = now.getMinutes() + now.getSeconds() / 60;
        const hours = (now.getHours() % 12) + minutes / 60;
        const hourAngle = -(hours / 12) * Math.PI * 2;
        const minAngle = -(minutes / 60) * Math.PI * 2;
        for (let i = 0; i < 4; i++) {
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
  }
  // からくり時計の黄金の人形（プラザ側 +z 面のオーリエル内に 5 体）
  {
    const bodies: InstanceItem[] = [];
    const heads: InstanceItem[] = [];
    const figLz = towerL.lz + towerHalf + 0.56;
    for (let i = -2; i <= 2; i++) {
      const p = pavLocal(towerL.lx + i * 0.58, figLz);
      bodies.push({ x: p.x, y: pavBase + 12.35, z: p.z, sx: 0.14, sy: 0.74, sz: 0.14 });
      heads.push({ x: p.x, y: pavBase + 12.84, z: p.z, sx: 0.125, sy: 0.125, sz: 0.125 });
    }
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mats.metalBrass, bodies, 'karakuri-figures-body');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowGold, heads, 'karakuri-figures-head');
  }
  // パビリオンの当たり判定（平面多角形）
  addPolygonColliders(collision, PAVILION_POLY, 'entrance-pavilion');
  // 時計塔・パビリオンの暖色ライト（プラザ側と道路側）
  const pavLight1 = new THREE.PointLight('#ffd2a0', 360, 48, 1.45);
  pavLight1.position.set(308.5, G + 6.0, 497.0);
  scene.add(pavLight1);
  ctx.addPointLight(pavLight1, 360, 260);
  const pavLight2 = new THREE.PointLight('#ffd8ac', 170, 34, 1.55);
  pavLight2.position.set(286.0, G + 5.5, 490.0);
  scene.add(pavLight2);
  ctx.addPointLight(pavLight2, 170, 120);

  // ============================================================
  // 時計広場（クリスマスツリー・マルシェ・植栽・灯り）
  // ============================================================
  // 広場の舗装（パビリオン前〜ツリー〜坂道入口）。坂道・センター広場の開口部にはみ出さないよう分割する
  {
    const plazaMat = sharedPavingMat(tex.brickPaving, 'brickWarm');
    // 西側ブロック（坂道の西側。x 298..357 / z 463.5..558。R7 でツリー移設に合わせ北へ 4.5m 延長）
    addPavingPlane(scene, plazaMat, 59, 94.5, 327.5, G + 0.022, 510.75, 59 / 4.2, 94.5 / 4.5, 'clock-plaza-paving-west');
    // 北側ブロック（坂道開始の北。x 357..398 / z 463.5..482.5）
    addPavingPlane(scene, plazaMat, 41, 19, 377.5, G + 0.021, 473.0, 41 / 4.2, 19 / 4.5, 'clock-plaza-paving-north');
  }
  // R7: ツリーの台座（コンパクトで背の高い深紅の花鉢型プランター。底半径 3.15m・上端 3.45m・高さ 1.16m）
  {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.95, 4.08, 0.18, 40), mats.stoneDark);
    plinth.position.set(TREE.x, G + 0.09, TREE.z);
    plinth.name = 'tree-pot-plinth';
    scene.add(plinth);
    const plinthRim = new THREE.Mesh(new THREE.TorusGeometry(3.99, 0.055, 6, 48), mats.metalBrass);
    plinthRim.rotation.x = Math.PI / 2;
    plinthRim.position.set(TREE.x, G + 0.18, TREE.z);
    scene.add(plinthRim);
    const potMat = new THREE.MeshStandardMaterial({ color: '#7c1622', roughness: 0.82, metalness: 0.04, emissive: '#3a0910', emissiveIntensity: 0.55, side: THREE.DoubleSide });
    const potH = 1.16;
    const potBottomY = G + 0.18;
    const potTopY = potBottomY + potH; // G + 1.34
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.15, potH, 48, 1, true), potMat);
    pot.position.set(TREE.x, potBottomY + potH / 2, TREE.z);
    pot.name = 'tree-red-planter';
    scene.add(pot);
    const potLip = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.08, 8, 48), potMat);
    potLip.rotation.x = Math.PI / 2;
    potLip.position.set(TREE.x, potTopY, TREE.z);
    potLip.name = 'tree-red-planter-lip';
    scene.add(potLip);
    const potGoldBand = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.04, 6, 48), mats.metalBrass);
    potGoldBand.rotation.x = Math.PI / 2;
    potGoldBand.position.set(TREE.x, potBottomY + 0.2, TREE.z);
    scene.add(potGoldBand);
    // 鉢の天面（土壌と低い植え込み）
    const potSoilDark = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.03, 40), mats.stoneDark);
    potSoilDark.position.set(TREE.x, potTopY - 0.005, TREE.z);
    scene.add(potSoilDark);
    const potSoil = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.05, 40), mats.foliageLit);
    potSoil.position.set(TREE.x, potTopY + 0.005, TREE.z);
    potSoil.name = 'tree-pot-soil';
    scene.add(potSoil);
    collision.addBoxCenter(TREE.x, TREE.z, 8.8, 8.8, 'tree-planter');
  }

  // クリスマスツリー（Blender 製の高精細もみの木＋暖色イルミネーション＋オーナメント＋赤い台座）
  {
    const treeBase = G;
    const modelScale = 0.97; // 実高さ 約11.1m
    const treeModel = ctx.models?.conifer;
    if (treeModel) {
      const treeTr: ModelTransform = { x: TREE.x, y: treeBase, z: TREE.z, rotY: 0.4, scale: modelScale };
      addModelInstances(scene, treeModel, [treeTr], 'clock-tree-model');
      // 葉の表面の頂点から暖色の電球を多数採取（参考映像の「金色に輝くもみの木」）
      const leafPts = sampleAssetVertices(
        treeModel,
        ['fir_card_dark', 'fir_card_light'],
        treeTr,
        Math.round(3000 * modelScale),
        4410,
        { radialCenter: { x: TREE.x, z: TREE.z }, radialOffset: 0.08, yOffset: 0.03, minY: treeBase + 1.15, maxY: treeBase + 10.85, uvEllipse: true },
      );
      for (let i = 0; i < leafPts.length; i += 3) {
        ctx.addGold(leafPts[i], leafPts[i + 1], leafPts[i + 2]);
        const idx = i / 3;
        if (idx % 11 === 0) ctx.addRed(leafPts[i] * 0.5 + TREE.x * 0.5, leafPts[i + 1], leafPts[i + 2] * 0.5 + TREE.z * 0.5);
        if (idx % 9 === 0) ctx.addSparkle(leafPts[i], leafPts[i + 1] + 0.02, leafPts[i + 2]);
      }
      // 幹〜枝に沿うらせん状の明るい電球（輪郭を強調）
      const envR = (u: number) => 3.85 * modelScale * Math.pow(1 - u, 0.86) + 0.3;
      const spiral = makeSpiralLights(TREE.x, TREE.z, treeBase + 0.15, 10.15 * modelScale, (u) => envR(u) * 1.02, 1350, 4411, 16);
      for (let i = 0; i < spiral.length; i += 3) {
        ctx.addGold(spiral[i], spiral[i + 1], spiral[i + 2]);
        if ((i / 3) % 6 === 0) ctx.addSparkle(spiral[i], spiral[i + 1] + 0.02, spiral[i + 2]);
      }
      // オーナメント（赤・ゴールド・パール。大きめの球を葉の表面に配置）
      const rngOrn = createRng(4499);
      const palette = ['#d33a2c', '#e34b38', '#b0251e', '#e7b75c', '#f1d59a', '#fff2d8', '#9b1d19'];
      const ornamentItems: InstanceItem[] = [];
      const ornamentCapItems: InstanceItem[] = [];
      const leafSample = sampleAssetVertices(
        treeModel,
        ['fir_card_dark', 'fir_card_light'],
        treeTr,
        640,
        4498,
        { radialCenter: { x: TREE.x, z: TREE.z }, radialOffset: 0.16, yOffset: 0.0, minY: treeBase + 1.4, maxY: treeBase + 10.65, uvEllipse: true },
      );
      for (let k = 0; k < 320; k++) {
        const x = leafSample[k * 6];
        const y = leafSample[k * 6 + 1];
        const z = leafSample[k * 6 + 2];
        const size = rngOrn.range(0.09, 0.21);
        ornamentItems.push({ x, y, z, sx: size, sy: size, sz: size, color: rngOrn.pick(palette) });
        // 真鍮の吊りキャップ（球の上端に小さく載せる）
        ornamentCapItems.push({ x, y: y + size * 0.58, z, sx: size * 0.55, sy: size * 0.36, sz: size * 0.55, rotY: rngOrn.range(0, Math.PI) });
      }
      const ornamentMat = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        roughness: 0.16,
        metalness: 0.55,
        clearcoat: 0.72,
        clearcoatRoughness: 0.1,
        envMap: tex.nightEnv,
        envMapIntensity: 0.8,
        emissive: '#3a160c',
        emissiveIntensity: 0.38,
      });
      addInstances(scene, new THREE.SphereGeometry(0.5, 12, 10), ornamentMat, ornamentItems, 'christmas-tree-ornaments');
      addInstances(scene, new THREE.CylinderGeometry(0.5, 0.58, 0.4, 8), mats.metalBrass, ornamentCapItems, 'christmas-tree-ornament-caps');
      // 天辺の星（立体の八芒星＋発光ハロー）
      const starMat = new THREE.MeshBasicMaterial({ color: '#fff1c2' });
      starMat.color.multiplyScalar(1.22);
      starMat.userData.bloom = true;
      const starGeo = new THREE.OctahedronGeometry(0.95, 0);
      const star1 = new THREE.Mesh(starGeo, starMat);
      star1.scale.set(1, 1.65, 0.34);
      star1.position.set(TREE.x, treeBase + 11.43 * modelScale + 0.38, TREE.z);
      scene.add(star1);
      const star2 = star1.clone();
      star2.rotation.y = Math.PI / 2;
      star2.scale.set(0.34, 1.65, 1);
      scene.add(star2);
      const haloMat = new THREE.MeshBasicMaterial({ color: '#fff2cf', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
      haloMat.color.multiplyScalar(1.0);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.82, 16, 10), haloMat);
      halo.position.copy(star1.position);
      scene.add(halo);
      for (let i = 0; i < 36; i++) {
        ctx.addSparkle(star1.position.x + rngOrn.range(-0.9, 0.9), star1.position.y + rngOrn.range(-0.9, 1.0), star1.position.z + rngOrn.range(-0.9, 0.9));
      }
    } else {
      // フォールバック（モデル読み込み前の単体テスト等）
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 2.6, 10), mats.trunk);
      trunk.position.set(TREE.x, G + 1.4, TREE.z);
      scene.add(trunk);
    }
    // R7: 鉢の上端に沿う暖色の電飾（深紅の花鉢に映える金の粒）。根元の雪だまりも鉢の外周へ寄せる
    const potTopY = G + 0.18 + 1.16; // G + 1.34
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      ctx.addGold(TREE.x + Math.cos(a) * 3.46, potTopY + 0.06 + Math.sin(i * 2.1) * 0.045, TREE.z + Math.sin(a) * 3.46);
      if (i % 6 === 0) ctx.addSparkle(TREE.x + Math.cos(a) * 3.5, potTopY + 0.09, TREE.z + Math.sin(a) * 3.5);
    }
    // 根元の雪だまり（花鉢の台座まわり）
    const snowBand = sharedSnowMat();
    const snowItems: InstanceItem[] = [];
    const rngSnow = createRng(4488);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rngSnow.range(-0.1, 0.1);
      const r = rngSnow.range(4.15, 4.85);
      snowItems.push({
        x: TREE.x + Math.cos(a) * r,
        y: treeBase + 0.12,
        z: TREE.z + Math.sin(a) * r,
        sx: rngSnow.range(0.42, 0.76),
        sy: rngSnow.range(0.16, 0.28),
        sz: rngSnow.range(0.42, 0.76),
        rotY: rngSnow.range(0, 3),
      });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 10, 6), snowBand, snowItems, 'tree-base-snow');
  }
  // R6: ツリー周囲の敷石リング・ギフト・ベンチ・植木鉢（新しいツリー位置 TREE を基準に再配置）
  {
    // 敷石のリング（外周の円形意匠。北端が時計広場の北側舗装内に収まるよう外径を 9.4–9.62m に調整）
    const ringSpecs: [number, number, string][] = [
      [5.65, 5.88, '#8a7a64'],
      [7.55, 7.68, '#b08a4a'],
      [9.4, 9.62, '#8a7a64'],
    ];
    for (const [rIn, rOut, c] of ringSpecs) {
      const mat = sharedMat('clockPlazaRing:' + c, () =>
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: c === '#b08a4a' ? 0.55 : 0.05, emissive: c, emissiveIntensity: 0.22, side: THREE.DoubleSide }),
      ) as THREE.Material;
      const ring = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 72), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(TREE.x, G + 0.045, TREE.z);
      ring.name = 'clock-plaza-tree-ring';
      scene.add(ring);
    }
    // ギフトボックス（赤・金・深緑・クリーム）と金のリボン
    const rngGift = createRng(4520);
    const giftItems: InstanceItem[] = [];
    const ribbonItems: InstanceItem[] = [];
    const giftColors = ['#9c1f27', '#b3222c', '#c2973f', '#2f5d46', '#d8c7a2', '#7b1d26', '#a5312a'];
    const giftAngles = [0.35, 1.15, 1.95, 2.75, 3.55, 4.35, 5.15, 5.95];
    for (let i = 0; i < giftAngles.length; i++) {
      const a = giftAngles[i];
      const rad = rngGift.range(5.0, 5.85);
      const gx = TREE.x + Math.cos(a) * rad;
      const gz = TREE.z + Math.sin(a) * rad;
      const w = rngGift.range(0.38, 0.66);
      const d = rngGift.range(0.34, 0.56);
      const h = rngGift.range(0.3, 0.58);
      const rotY = -a + rngGift.range(-0.3, 0.3);
      const col = rngGift.pick(giftColors);
      giftItems.push({ x: gx, y: G + 0.12 + h / 2, z: gz, sx: w, sy: h, sz: d, rotY, color: col });
      // 金の十字リボン
      ribbonItems.push({ x: gx, y: G + 0.12 + h + 0.015, z: gz, sx: w * 1.03, sy: 0.035, sz: 0.075, rotY });
      ribbonItems.push({ x: gx, y: G + 0.12 + h + 0.018, z: gz, sx: 0.075, sy: 0.037, sz: d * 1.03, rotY });
      ribbonItems.push({ x: gx + rngGift.range(-0.06, 0.06), y: G + 0.12 + h + 0.12, z: gz + rngGift.range(-0.06, 0.06), sx: 0.13, sy: 0.11, sz: 0.13, rotY });
      ctx.addSparkle(gx, G + 0.12 + h + 0.14, gz);
      collision.addBoxCenter(gx, gz, w + 0.12, d + 0.12, 'tree-gift');
    }
    const giftMat = sharedMat('wrappedGiftMat', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.1, emissive: '#24140e', emissiveIntensity: 0.24 })) as THREE.Material;
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), giftMat, giftItems, 'tree-gift-boxes');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalBrass, ribbonItems, 'tree-gift-ribbons');
    // R6: ベンチ（ツリー中心から約 11.5m・ツリーを向く。軸の帯は避ける）
    const benchSpots: [number, number][] = [
      [360.2, 464.8],
      [340.5, 478.0],
      [345.4, 485.0],
      [363.0, 473.5],
    ];
    for (const [bx, bz] of benchSpots) {
      const rotY = Math.atan2(TREE.x - bx, TREE.z - bz);
      props.addBench(bx, bz, rotY, G);
      collision.addBoxCenter(bx, bz, 1.4, 1.4, 'plaza-bench');
    }
    // 追加の植木鉢（新ツリーから 12m 以上・軸の帯を避ける）
    const extraPots: [number, number, number][] = [
      [304.0, 489.5, 0.85],
      [342.0, 492.5, 0.82],
      [327.0, 472.0, 0.9],
      [392.5, 503.0, 0.86],
    ];
    for (let i = 0; i < extraPots.length; i++) {
      const [x, z, sc] = extraPots[i];
      props.addPottedPlant(x, z, G, sc, i * 1.3 + 0.4);
    }
  }
  // ツリーと時計広場を照らす大きな暖色ライト
  {
    const tl = new THREE.PointLight('#ffd8a8', 470, 58, 1.42);
    tl.position.set(TREE.x - 2.0, G + 8.0, TREE.z - 1.5);
    scene.add(tl);
    ctx.addPointLight(tl, 470, 325);
    const tl2 = new THREE.PointLight('#ffe0b8', 250, 40, 1.58);
    tl2.position.set(358.0, G + 5.5, 491.0);
    scene.add(tl2);
    ctx.addPointLight(tl2, 250, 175);
  }

  // クリスマスマルシェの小屋（R6: 新ツリーのリングと軸の帯を避けて 5 棟を再配置）
  const hutDefs: { x: number; z: number; rotY: number; shopKey: string; w: number; d: number; h: number }[] = [
    { x: 315.5, z: 479.0, rotY: 0, shopKey: 'lumi', w: 3.0, d: 2.4, h: 2.35 },
    { x: 323.0, z: 477.0, rotY: 0, shopKey: 'pan', w: 3.0, d: 2.4, h: 2.35 },
    { x: 311.5, z: 471.5, rotY: 0, shopKey: 'flower', w: 2.9, d: 2.3, h: 2.3 },
    { x: 337.0, z: 469.5, rotY: 0, shopKey: 'mimosa', w: 3.0, d: 2.4, h: 2.35 },
    { x: 331.0, z: 474.0, rotY: 0, shopKey: 'kasa', w: 3.0, d: 2.4, h: 2.35 },
  ];
  for (const h of hutDefs) {
    props.addHut(ctx, { x: h.x, z: h.z, rotY: h.rotY, shopKey: h.shopKey, width: h.w, depth: h.d, height: h.h, baseY: G, roofHeight: 1.15 });
  }
  // ツリーの周囲をぐるりと囲うストリングライト（R6: 新ツリー・小屋・パビリオンの位置に合わせて張り直す）
  const addStrand = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, sag: number, count = 24): void => {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = G + y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
      ctx.addGold(x, y, z);
      if (i % 6 === 0) ctx.addSparkle(x, y, z);
    }
  };
  addStrand(310, 8.6, 494, 318, 8.2, 482, 0.9);
  addStrand(318, 8.2, 482, 340, 8.2, 465, 0.95);
  addStrand(336, 7.2, 466, 364, 7.6, 464, 0.85, 28);
  addStrand(363, 7.8, 471, 368, 7.8, 486, 0.85);
  addStrand(368, 7.8, 486, 380, 6.4, 489, 0.8);
  addStrand(344, 8.2, 490, 359, 7.8, 504, 0.9);
  addStrand(359, 7.8, 504, 358, 7.8, 514, 0.75, 26);
  addStrand(310.5, 7.2, 500, 304.5, 7.6, 486, 0.75, 26);
  addStrand(358, 8.2, 508, 366, 7.6, 518, 0.75, 26);
  // ベンチ・トピアリー・街灯（R6: 建物の内側（ブルーノート・センタープラザ）や坂道の開口を避けて再配置）
  props.addBench(358.0, 500.0, Math.PI * 0.75, G);
  props.addBench(351.5, 503.0, -Math.PI * 0.3, G);
  props.addBench(352.0, 498.0, -Math.PI / 2, G);
  props.addBench(321.0, 489.5, -1.42, G);
  props.addBench(358.5, 511.0, 1.35, G);
  props.addTopiary(311.5, 499.0, G, 2.0);
  props.addTopiary(344.0, 496.5, G, 1.7);
  props.addTopiary(330.5, 479.5, G, 1.7);
  props.addTopiary(384.5, 491.0, G, 1.8);
  props.addLamp({ x: 309.0, z: 486.5, baseY: G, height: 4.5 });
  props.addLamp({ x: 370.0, z: 523.0, baseY: G, height: 4.5 });
  props.addLamp({ x: 330.0, z: 483.0, baseY: G, height: 4.5 });
  props.addLamp({ x: 304.5, z: 510.0, baseY: G, height: 4.5 });
  // テラコッタの植木鉢＋植栽（Blender 製モデル。時計広場の彩り）
  {
    const potSpots: [number, number, number][] = [
      [306.5, 469.8, 0.92], [316.0, 469.0, 0.86], [326.5, 467.5, 0.9], [321.5, 467.2, 0.88],
      [336.0, 489.5, 0.95], [381.0, 486.5, 0.9], [363.0, 516.0, 0.88], [389.0, 499.0, 0.92],
    ];
    for (let i = 0; i < potSpots.length; i++) {
      const [x, z, sc] = potSpots[i];
      props.addPottedPlant(x, z, G, sc, i * 1.1);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.4;
        ctx.addGold(x + Math.cos(a) * 0.34 * sc, G + 0.95 * sc + (k % 2) * 0.06, z + Math.sin(a) * 0.34 * sc);
      }
    }
    // ツリーの足元の暖色の光だまり（控えめに）
    addLightPool(scene, tex.glow, TREE.x, G + 0.055, TREE.z, 22, 22, '#ffc477', 0.055);
  }
  // 入口付近の看板（ツリーと時計塔の案内）
  addGardenSign(ctx, 'market', 3.6, 0.95, 305.0, G + 2.5, 494.0, -1.95);
  // R5/R6: ゴミ箱（木の胴＋真鍮の縁＋雪帽子）と案内板（GARDEN MAP・ツリーの挨拶板）
  {
    const binItems: InstanceItem[] = [];
    const binRims: InstanceItem[] = [];
    const binSnow: InstanceItem[] = [];
    const binSpots: [number, number, number][] = [
      [311.2, 484.3, 0.3],
      [350.5, 521.6, 1.1],
      [359.5, 505.5, 2.0],
    ];
    for (const [bx, bz, rot] of binSpots) {
      binItems.push({ x: bx, y: G + 0.42, z: bz, sx: 0.27, sy: 0.72, sz: 0.27, rotY: rot });
      binRims.push({ x: bx, y: G + 0.79, z: bz, sx: 0.3, sy: 0.07, sz: 0.3, rotY: rot });
      binSnow.push({ x: bx, y: G + 0.86, z: bz, sx: 0.25, sy: 0.07, sz: 0.25, rotY: rot });
      collision.addBoxCenter(bx, bz, 0.56, 0.56, 'plaza-bin');
    }
    addInstances(scene, new THREE.CylinderGeometry(0.86, 1.0, 1, 10), mats.woodDark, binItems, 'plaza-bins');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 10), mats.metalBrass, binRims, 'plaza-bin-rims');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), binSnow, 'plaza-bin-snow');
    // 案内板（GARDEN MAP）
    const mapX = 307.6;
    const mapZ = 503.4;
    const mapRot = 2.2;
    for (const off of [-0.92, 0.92]) {
      const px = mapX + Math.cos(mapRot) * off;
      const pz = mapZ - Math.sin(mapRot) * off;
      addBox(scene, { material: mats.woodDark, cx: px, cz: pz, sx: 0.11, sy: 0.11, sz: 0.11, y0: G, y1: G + 2.05, rotY: mapRot, name: 'plaza-map-post' });
    }
    addBox(scene, { material: mats.metalBrass, cx: mapX, cz: mapZ, sx: 2.15, sy: 0.78, sz: 0.08, y0: G + 1.98, y1: G + 2.76, rotY: mapRot, name: 'plaza-map-frame' });
    addGardenSign(ctx, 'plazaMap', 2.0, 0.66, mapX + Math.sin(mapRot) * 0.05, G + 2.37, mapZ + Math.cos(mapRot) * 0.05, mapRot);
    collision.addBoxCenter(mapX, mapZ, 2.0, 0.5, 'plaza-map');
    // ツリーの挨拶板（南西側からツリーを見上げる位置）
    const greetX = 332.0;
    const greetZ = 486.0;
    const greetRot = Math.PI * 0.88;
    for (const off of [-0.7, 0.7]) {
      const px = greetX + Math.cos(greetRot) * off;
      const pz = greetZ - Math.sin(greetRot) * off;
      addBox(scene, { material: mats.woodDark, cx: px, cz: pz, sx: 0.09, sy: 0.09, sz: 0.09, y0: G, y1: G + 1.55, rotY: greetRot, name: 'tree-greeting-post' });
    }
    addBox(scene, { material: mats.metalBrass, cx: greetX, cz: greetZ, sx: 1.78, sy: 0.56, sz: 0.07, y0: G + 1.48, y1: G + 2.04, rotY: greetRot, name: 'tree-greeting-frame' });
    addGardenSign(ctx, 'treeGreeting', 1.64, 0.46, greetX + Math.sin(greetRot) * 0.045, G + 1.76, greetZ + Math.cos(greetRot) * 0.045, greetRot);
    collision.addBoxCenter(greetX, greetZ, 1.8, 0.4, 'tree-greeting');
  }
  // 広場の雪の演出（R6: 新しいツリー・坂道の開口・スタート地点を避けて再配置）
  {
    const snowMat = sharedSnowMat();
    const snowItems: InstanceItem[] = [];
    const pileRng = createRng(6411);
    let tries = 0;
    while (snowItems.length < 26 && tries < 500) {
      tries++;
      const x = pileRng.range(302, 396);
      const z = pileRng.range(468, 526);
      const sl = sampleSlope(x, z);
      if (sl.distance < 9.9) continue; // 坂道の開口・側帯・入口まわりを避ける
      if (Math.hypot(x - TREE.x, z - TREE.z) < 11.2) continue; // ツリーのリング内は不可
      if (Math.hypot(x - START.x, z - START.z) < 4.0) continue; // スタート地点
      if (pointInPolygon(x, z, BLUE_NOTE_POLY) || pointInPolygon(x, z, CENTER_PLAZA_BLDG) || pointInPolygon(x, z, PAVILION_POLY)) continue; // 建物の内側は不可
      snowItems.push({ x, y: G + 0.1, z, sx: pileRng.range(0.55, 1.5), sy: pileRng.range(0.2, 0.44), sz: pileRng.range(0.5, 1.2), rotY: pileRng.range(0, 3) });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowMat, snowItems, 'plaza-snow-piles');
  }

  // ============================================================
  // R8.12: 時計広場の北西側の背景（暗いオフィスビルの箱 → 黄土色の低層商業棟＋青緑ガラスのアーチ）
  // 敷地境界の外にある観賞用の背景で、歩行ルート・当たり判定には含めない。
  // ============================================================
  {
    // 背景建物の足元を埋める下地（既存の北西下地・道路よりわずかに低い位置に敷く）
    addPlane(scene, mats.asphalt, 150, 115, 310, G - 0.398, 405, 0, -Math.PI / 2, 'clock-backdrop-ground');

    // ---- 黄土色のクラシック調低層商業棟（正面ファサードは専用の CanvasTexture） ----
    const bgX = 277;
    const bgZ = 425;
    const bgW = 42;
    const bgD = 15;
    const bgH = 17;
    const bgRot = 0.08;
    const btnX = bgW / 2;
    const btnZ = bgD / 2;
    const backdrop = new THREE.Group();
    backdrop.position.set(bgX, G, bgZ);
    backdrop.rotation.y = bgRot;
    backdrop.name = 'clock-backdrop-classical';
    scene.add(backdrop);
    const bgLocalPoint = (lx: number, ly: number, lz: number): { x: number; y: number; z: number } => ({
      x: bgX + lx * Math.cos(bgRot) + lz * Math.sin(bgRot),
      y: G + ly,
      z: bgZ - lx * Math.sin(bgRot) + lz * Math.cos(bgRot),
    });
    const bgMat = sharedMat('clockBackdropFacade', () => {
      const facadeTex = makeClassicalBackdropTexture();
      // 夜の街並みに馴染むよう、少し暖色寄りのアンバーで全体を落ち着かせる
      return new THREE.MeshBasicMaterial({ map: facadeTex, color: '#c8b184', side: THREE.DoubleSide });
    }) as THREE.Material;
    const bgRoofMat = sharedMat('clockBackdropRoof', () =>
      new THREE.MeshStandardMaterial({ color: '#3d5b4f', roughness: 0.58, metalness: 0.3, emissive: '#1b2f28', emissiveIntensity: 0.42 }),
    ) as THREE.Material;
    const awningTealMat = sharedMat('clockBackdropAwningTeal', () =>
      new THREE.MeshStandardMaterial({ color: '#1f938a', roughness: 0.68, metalness: 0.05, emissive: '#0d3c3a', emissiveIntensity: 0.5 }),
    ) as THREE.Material;
    const bgAdd = (geo: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, name: string, rx = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(lx, ly, lz);
      mesh.rotation.x = rx;
      mesh.name = name;
      backdrop.add(mesh);
      return mesh;
    };
    // 本体・白いコーニス・銅板風の屋根
    bgAdd(new THREE.BoxGeometry(bgW, bgH, bgD), bgMat, 0, bgH / 2, 0, 'clock-backdrop-facade');
    bgAdd(new THREE.BoxGeometry(bgW + 0.8, 0.52, bgD + 0.8), pavTrimMat, 0, bgH + 0.24, 0, 'clock-backdrop-cornice');
    bgAdd(new THREE.BoxGeometry(bgW - 0.8, 1.25, bgD - 0.8), bgRoofMat, 0, bgH + 0.5 + 0.62, 0, 'clock-backdrop-roof');
    // 左寄りの白い丸屋根（ドラムはローズ石、丸屋根はクリーム石）と金の頂飾り
    {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.25, 1.45, 18), mats.pinkStone);
      drum.position.set(-10.5, bgH + 1.55, 0.2);
      drum.name = 'clock-backdrop-dome-drum';
      backdrop.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.05, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), pavTrimMat);
      dome.position.set(-10.5, bgH + 2.25, 0.2);
      dome.scale.y = 0.78;
      dome.name = 'clock-backdrop-dome';
      backdrop.add(dome);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mats.glowGold);
      finial.position.set(-10.5, bgH + 4.75, 0.2);
      finial.name = 'clock-backdrop-dome-finial';
      backdrop.add(finial);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const p = bgLocalPoint(-10.5 + Math.cos(a) * 3.3, bgH + 0.35, 0.2 + Math.sin(a) * 3.3);
        ctx.addGold(p.x, p.y, p.z);
      }
    }
    // 3D の青緑の日除け（正面 5 か所）と白い球の街灯
    for (let i = -2; i <= 2; i++) {
      const cx = i * (bgW / 5);
      bgAdd(new THREE.BoxGeometry(4.6, 0.14, 1.55), awningTealMat, cx, 4.36, btnZ + 0.58, 'clock-backdrop-awning', 0.34);
      bgAdd(new THREE.BoxGeometry(4.5, 0.22, 0.07), awningTealMat, cx, 4.08, btnZ + 1.27, 'clock-backdrop-awning-valance');
      const gp = bgLocalPoint(cx, 5.05, btnZ + 0.36);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), mats.glowSoft);
      globe.position.set(cx, 5.05, btnZ + 0.36);
      globe.name = 'clock-backdrop-globe';
      backdrop.add(globe);
      ctx.addSparkle(gp.x, gp.y, gp.z);
    }
    // 窓の暖色と日除けの下のほのかな明かり（テクスチャだけに頼らず立体感を足す）
    for (const lx of [-12, 0, 12]) {
      const pp = bgLocalPoint(lx, 2.1, btnZ + 0.08);
      addLightPool(scene, tex.glow, pp.x, G + 0.04, pp.z, 12, 7, '#ffd090', 0.1);
      ctx.addSparkle(pp.x, pp.y + 0.1, pp.z);
    }

    // ---- 青緑ガラスの大きなアーチ（低層商業棟の右隣・敷地外の背景） ----
    {
      const ax = 321;
      const az = 419.5;
      const rotA = 0.06;
      const halfW = 11.2;
      const D = 12.5;
      const springH = 4.0;
      const rise = 7.4;
      const zFront = D / 2;
      const zBack = -D / 2;
      const archGroup = new THREE.Group();
      archGroup.position.set(ax, G, az);
      archGroup.rotation.y = rotA;
      archGroup.name = 'clock-backdrop-glass-arch';
      scene.add(archGroup);
      const archToWorld = (lx: number, ly: number, lz: number): { x: number; y: number; z: number } => ({
        x: ax + lx * Math.cos(rotA) + lz * Math.sin(rotA),
        y: G + ly,
        z: az - lx * Math.sin(rotA) + lz * Math.cos(rotA),
      });
      // 半楕円ヴォールトのガラス面（ヴォールト用テクスチャを青緑に染めて使う）
      const archGlassMat = sharedMat('clockBackdropArchGlass', () => {
        const t = tex.vaultGlass.clone();
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(2, 1);
        t.needsUpdate = true;
        return new THREE.MeshStandardMaterial({
          map: t,
          color: '#7bb8b1',
          roughness: 0.22,
          metalness: 0.35,
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
          envMap: tex.nightEnv,
          envMapIntensity: 0.65,
          emissive: '#16515a',
          emissiveIntensity: 0.8,
        });
      }) as THREE.Material;
      {
        const N = 24;
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= N; i++) {
          const theta = (i / N) * Math.PI;
          const x = halfW * Math.cos(theta);
          const y = springH + rise * Math.sin(theta);
          positions.push(x, y, zFront, x, y, zBack);
          uvs.push(i / N, 0, i / N, 1);
        }
        for (let i = 0; i < N; i++) {
          const f0 = i * 2;
          const b0 = f0 + 1;
          const f1 = f0 + 2;
          const b1 = f0 + 3;
          indices.push(f0, b0, b1, f0, b1, f1);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const shell = new THREE.Mesh(geo, archGlassMat);
        shell.name = 'clock-backdrop-arch-glass-shell';
        archGroup.add(shell);
      }
      // 奥の暗い背面と、暖色に灯る入口の奥の窓
      {
        const shape = new THREE.Shape();
        shape.moveTo(-halfW, 0);
        shape.lineTo(-halfW, springH);
        for (let i = 1; i <= 24; i++) {
          const theta = Math.PI - (i / 24) * Math.PI;
          shape.lineTo(halfW * Math.cos(theta), springH + rise * Math.sin(theta));
        }
        shape.lineTo(halfW, 0);
        shape.closePath();
        const back = new THREE.Mesh(new THREE.ShapeGeometry(shape), mats.roofDark);
        back.position.set(0, 0, zBack - 0.18);
        back.name = 'clock-backdrop-arch-back';
        archGroup.add(back);
        const interior = [mats.windowWarm, mats.windowWarm2, mats.windowDim, mats.windowWarm2, mats.windowWarm];
        [-6.2, -3.1, 0, 3.1, 6.2].forEach((lx, i) => {
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.9), interior[i]);
          pane.position.set(lx, 2.15, zBack - 0.12);
          pane.name = 'clock-backdrop-arch-interior-light';
          archGroup.add(pane);
        });
        // 正面の足元にも暖色の光だまり
        const wp = archToWorld(0, 0, zFront + 0.2);
        addLightPool(scene, tex.glow, wp.x, G + 0.04, wp.z, 16, 9, '#ffc782', 0.09);
      }
      // 深緑の鉄骨リブ（奥行き方向に 6 本のアーチ）と、縦方向の母屋（13 本）
      for (let k = 0; k <= 5; k++) {
        const z = zFront - (k / 5) * D;
        const thick = k === 0 ? 0.34 : 0.22;
        const tall = k === 0 ? 0.36 : 0.27;
        const segs = 20;
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI;
          const a1 = ((i + 1) / segs) * Math.PI;
          addChordBox(
            archGroup,
            { x: halfW * Math.cos(a0), y: springH + rise * Math.sin(a0), z },
            { x: halfW * Math.cos(a1), y: springH + rise * Math.sin(a1), z },
            thick,
            tall,
            mats.tealMetal,
            'clock-backdrop-arch-rib',
          );
        }
      }
      for (let j = 0; j <= 12; j++) {
        const th = (j / 12) * Math.PI;
        const x = halfW * Math.cos(th);
        const y = springH + rise * Math.sin(th);
        addChordBox(
          archGroup,
          { x, y, z: zFront },
          { x, y, z: zBack },
          0.16,
          0.18,
          mats.tealMetal,
          'clock-backdrop-arch-purlin',
        );
      }
      // 左右の立ち上がり（深緑の腰壁＋石の台座と笠）
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, springH, D), mats.tealMetal);
        wall.position.set(side * halfW, springH / 2, 0);
        wall.name = 'clock-backdrop-arch-side-wall';
        archGroup.add(wall);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, D + 0.2), mats.stoneDark);
        base.position.set(side * halfW, 0.21, 0);
        base.name = 'clock-backdrop-arch-side-plinth';
        archGroup.add(base);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.26, D + 0.25), mats.stoneLight);
        cap.position.set(side * halfW, springH + 0.13, 0);
        cap.name = 'clock-backdrop-arch-side-cap';
        archGroup.add(cap);
      }
      // 正面リブに沿う控えめな電飾（遠景でも夜の広場らしく見える程度の粒）
      for (let i = 0; i <= 20; i++) {
        const th = (i / 20) * Math.PI;
        const p = archToWorld(halfW * Math.cos(th), springH + rise * Math.sin(th) + 0.12, zFront + 0.05);
        ctx.addGold(p.x, p.y, p.z);
        if (i % 5 === 0) ctx.addSparkle(p.x, p.y + 0.05, p.z);
      }
    }
  }

  // ============================================================
  // R7: 坂道のプロムナード（幅 12m・全長約 46.4m の開けた下り道・両脇の並木・暗緑の柵・側帯・沿道ファサード）
  // ============================================================
  const slopeLen = SLOPE_POINTS.reduce((acc, p, i) => (i === 0 ? 0 : acc + Math.hypot(p.x - SLOPE_POINTS[i - 1].x, p.z - SLOPE_POINTS[i - 1].z)), 0);
  const slopeY = (s: number, total: number): number => G + (B1_Y - G) * Math.max(0, Math.min(1, s / total));
  const slopeYaw = -Math.PI / 4; // ローカル X を軸（南東）、ローカル Z を南西（+lat）へ
  const swN = { x: -Math.SQRT1_2, z: Math.SQRT1_2 };
  const seU = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
  const slopeXY = (s: number, lat: number): { x: number; z: number; y: number } => {
    const p = pointAtS(SLOPE_POINTS, s);
    return { x: p.x + swN.x * lat, z: p.z + swN.z * lat, y: slopeY(s, slopeLen) };
  };
  const WALK_HALF = SLOPE_HALF_W; // 6.0
  const EDGE_LAT = SLOPE_EDGE_LAT; // 8.95
  const FENCE_LAT = SLOPE_HALF_W + 0.1; // 6.1
  const FACADE_LAT = EDGE_LAT - 0.15; // 8.8（ファサードの正面）
  const TREE_LAT = 5.0; // 並木の列（柵の内側 1.1m）

  // R8.8: 坂道の傾斜に沿った接地影デカール。共有マテリアルでマージされる（1 ドローコール）。
  const slopeK = (G - B1_Y) / slopeLen;
  const slopeN3 = new THREE.Vector3(slopeK * seU.x, 1, slopeK * seU.z).normalize();
  const slopeT3 = new THREE.Vector3(seU.x, -slopeK, seU.z).normalize();
  const slopeL3 = new THREE.Vector3(-seU.z, 0, seU.x).normalize();
  const slopeShadowMat = sharedMat(`slopeContactShadow:${tex.glow.uuid}`, () =>
    new THREE.MeshBasicMaterial({
      map: tex.glow,
      color: '#000000',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  ) as THREE.Material;
  const addSlopeShadow = (sCenter: number, lat: number, w: number, d: number): void => {
    const p = slopeXY(sCenter, lat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), slopeShadowMat);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(slopeL3, slopeT3, slopeN3));
    mesh.position.set(p.x + slopeN3.x * 0.024, p.y + slopeN3.y * 0.024, p.z + slopeN3.z * 0.024);
    mesh.renderOrder = 1;
    mesh.name = 'slope-contact-shadow';
    scene.add(mesh);
  };

  // 中央の歩道（赤レンガ＋明るい石帯）と左右の側帯（明るい石舗装）
  {
    const t = tex.promenadePaving.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    const walkMat = new THREE.MeshStandardMaterial({
      map: t,
      normalMap: tex.promenadePavingNormal,
      roughnessMap: tex.promenadePavingRoughness,
      color: '#c9b29c',
      roughness: 1.0,
      metalness: 0.07,
      normalScale: new THREE.Vector2(0.85, 0.85),
      envMap: tex.nightEnv,
      envMapIntensity: 0.45,
      emissive: '#2b1a11',
      emissiveIntensity: 0.08,
    });
    addRibbon(scene, { material: walkMat, points: SLOPE_POINTS, halfW: WALK_HALF, y: (s, total) => slopeY(s, total), vScale: 4.5, uvAcross: 2.4, name: 'slope-walkway' });
    const sideTex = tex.stonePaving.clone();
    sideTex.wrapS = THREE.RepeatWrapping;
    sideTex.wrapT = THREE.RepeatWrapping;
    sideTex.needsUpdate = true;
    const sideNormal = tex.stonePavingNormal.clone();
    sideNormal.wrapS = THREE.RepeatWrapping;
    sideNormal.wrapT = THREE.RepeatWrapping;
    sideNormal.needsUpdate = true;
    const sideRough = tex.stonePavingRoughness.clone();
    sideRough.wrapS = THREE.RepeatWrapping;
    sideRough.wrapT = THREE.RepeatWrapping;
    sideRough.needsUpdate = true;
    const sideMat = new THREE.MeshStandardMaterial({
      map: sideTex,
      normalMap: sideNormal,
      roughnessMap: sideRough,
      color: '#c8b8a2',
      roughness: 1.0,
      metalness: 0.06,
      normalScale: new THREE.Vector2(0.75, 0.75),
      envMap: tex.nightEnv,
      envMapIntensity: 0.42,
      emissive: '#2b2116',
      emissiveIntensity: 0.08,
    });
    for (const side of [1, -1]) {
      // 歩道の帯と少し重ねて隙間（背景の青い線）が出ないようにする
      const inner = WALK_HALF - 0.04;
      const outer = EDGE_LAT + 0.02;
      const off = side * ((inner + outer) / 2);
      const half = (outer - inner) / 2;
      addRibbon(scene, { material: sideMat, points: offsetPoints(SLOPE_POINTS, off), halfW: half, y: (s, total) => slopeY(s, total) + 0.006, vScale: 2.4, uvAcross: (half * 2) / 2.4, name: 'slope-side-strip' });
    }
  }
  // 中央の赤絨毯（一直線の軸を強調する鉄板のモチーフ）と真鍮の縁取り
  {
    const carpetMat = sharedMat('promenadeCarpet', () =>
      new THREE.MeshPhysicalMaterial({
        map: tex.carpet,
        normalMap: tex.carpetNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: '#e2c2ba',
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.16,
        sheenRoughness: 0.9,
        sheenColor: new THREE.Color('#c65c50'),
        envMap: tex.nightEnv,
        envMapIntensity: 0.08,
        emissive: '#2a0609',
        emissiveIntensity: 0.05,
      }),
    ) as THREE.Material;
    const CARPET_HALF = 1.05; // R7: 幅 2.1m（R6 の 1.84m から少し広げる）
    addRibbon(scene, { material: carpetMat, points: SLOPE_POINTS, halfW: CARPET_HALF, y: (s, total) => slopeY(s, total) + 0.018, vScale: 3, uvAcross: 1, name: 'slope-red-carpet' });
    for (const side of [1, -1]) {
      addRibbon(scene, { material: mats.metalBrass, points: offsetPoints(SLOPE_POINTS, side * (CARPET_HALF + 0.04)), halfW: 0.028, y: (s, total) => slopeY(s, total) + 0.026, vScale: 3, uvAcross: 1, name: 'slope-carpet-trim' });
    }
    // 時計広場側（坂道上端 P0 の北西）へ 2.4m 延長（ツリーへ向かう緩やかな導入）
    const slopeStart = SLOPE_POINTS[0];
    const extX = slopeStart.x - seU.x * 1.2;
    const extZ = slopeStart.z - seU.z * 1.2;
    addBox(scene, { material: carpetMat, cx: extX, cz: extZ, sx: 2.4, sz: CARPET_HALF * 2, y0: G + 0.024, y1: G + 0.044, rotY: slopeYaw, name: 'slope-red-carpet-plaza' });
    for (const side of [1, -1]) {
      const ex = extX + swN.x * side * (CARPET_HALF + 0.04);
      const ez = extZ + swN.z * side * (CARPET_HALF + 0.04);
      addBox(scene, { material: mats.metalBrass, cx: ex, cz: ez, sx: 2.4, sz: 0.04, y0: G + 0.034, y1: G + 0.052, rotY: slopeYaw, name: 'slope-carpet-trim-plaza' });
    }
  }
  // 外周の石積み擁壁と笠石（地上の舗装の縁まで塞ぎ、地面裏の空隙を見せない）
  const slopeWallStoneMat = sharedMat('slopeEdgeWallStone', () => {
    const t = tex.stoneBlock.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, color: '#bfa886', roughness: 0.86, metalness: 0.03, emissive: '#2a2115', emissiveIntensity: 0.22, side: THREE.DoubleSide });
  }) as THREE.Material;
  const slopeCapMat = sharedMat('slopeEdgeCap', () => new THREE.MeshStandardMaterial({ color: '#d2c3a6', roughness: 0.72, metalness: 0.03, emissive: '#463a28', emissiveIntensity: 0.26, side: THREE.DoubleSide })) as THREE.Material;
  {
    for (const side of [1, -1]) {
      const lat = side * EDGE_LAT;
      const stations = 22;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= stations; i++) {
        const s = (i / stations) * slopeLen;
        const p = slopeXY(s, lat);
        const bottom = p.y - 0.1;
        const top = G + 0.05;
        pos.push(p.x, bottom, p.z, p.x, top, p.z);
        uv.push(s / 4, 0, s / 4, (top - bottom) / 4);
        if (i < stations) {
          const a = i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const wallMesh = new THREE.Mesh(geo, slopeWallStoneMat);
      wallMesh.name = 'slope-edge-retaining-wall';
      scene.add(wallMesh);
      addWallRibbon(scene, { material: slopeCapMat, points: SLOPE_POINTS, offset: lat, height: 0.16, y: () => G - 0.1, name: 'slope-edge-cap' });
      // 地上側の縁に立つ転落防止のコライダー
      const a2 = slopeXY(0.2, lat);
      const b2 = slopeXY(slopeLen, lat);
      collision.addWall(a2.x, a2.z, b2.x, b2.z, 'slope-edge-wall');
    }
  }
  // 北東側の下り（s=13.5〜slopeLen）は柵の外を植栽帯にして開けた眺めにする（擁壁面は緑のツル植物で覆う）
  {
    const greenItems: InstanceItem[] = [];
    const segN = 18;
    const gStart = 14.0;
    const gEnd = slopeLen - 0.5;
    for (let i = 0; i < segN; i++) {
      const s = gStart + ((gEnd - gStart) * (i + 0.5)) / segN;
      const p = slopeXY(s, -(EDGE_LAT - 0.17));
      const segLen = (gEnd - gStart) / segN;
      greenItems.push({ x: p.x, y: p.y + 1.15, z: p.z, sx: segLen * 1.04, sy: 2.1, sz: 0.24, rotY: slopeYaw });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliage, greenItems, 'slope-green-wall');
    const hp: { x: number; z: number }[] = [];
    for (const s of [13.8, 21.0, 28.2, 35.4, 42.6, slopeLen - 0.4]) {
      const p = slopeXY(s, -(EDGE_LAT + 0.4));
      hp.push({ x: p.x, z: p.z });
    }
    for (let i = 0; i < hp.length - 1; i++) {
      props.addHedgeLine(hp[i].x, hp[i].z, hp[i + 1].x, hp[i + 1].z, 0.72, 0.6, G, false, true);
    }
  }
  // 南西側（右）の長い店先ファサード（9 区画）と北東側（左）上端の赤レンガ棟（4 区画）
  {
    const facadeStoneMat = sharedMat('promenadeFacadeStone', () => {
      const t = tex.stoneBlock.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.2, 1.9);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, color: '#d2be9f', roughness: 0.8, metalness: 0.03, emissive: '#3e3020', emissiveIntensity: 0.28 });
    }) as THREE.Material;
    const facadeBrickMat = sharedMat('promenadeFacadeBrick', () => {
      const t = tex.brickWall.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.8, 3.2);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, color: '#c98f70', roughness: 0.86, metalness: 0.02, emissive: '#3a1f14', emissiveIntensity: 0.3 });
    }) as THREE.Material;
    const roofFlatMat = sharedMat('promenadeRoofFlat', () => new THREE.MeshStandardMaterial({ color: '#333a3b', roughness: 0.72, metalness: 0.12, emissive: '#141a1b', emissiveIntensity: 0.25 })) as THREE.Material;
    const awningGreenMat = sharedMat('promenadeAwningGreen', () => new THREE.MeshStandardMaterial({ color: '#1f5a4a', roughness: 0.55, metalness: 0.08, emissive: '#0b2a22', emissiveIntensity: 0.4 })) as THREE.Material;
    const facadeSillMat = sharedMat('promenadeFacadeTrim', () => new THREE.MeshStandardMaterial({ color: '#d8c8a8', roughness: 0.7, metalness: 0.04, emissive: '#463a26', emissiveIntensity: 0.26 })) as THREE.Material;
    const snowMat = sharedSnowMat();
    const windowKeys = ['windowWarm', 'windowWarm2', 'windowCool', 'windowDim'];
    const addBay = (o: {
      sCenter: number;
      bayW: number;
      side: 1 | -1;
      baseH: number;
      depth: number;
      wallMat: THREE.Material;
      shopKey: string;
      winKeys: [string, string];
      awning: boolean;
      prefix: string;
    }): void => {
      const { sCenter, bayW, side, baseH, depth, wallMat, shopKey, winKeys, awning, prefix } = o;
      const frontLat = side * FACADE_LAT;
      const bodyLat = side * (FACADE_LAT + depth / 2);
      const c = slopeXY(sCenter, bodyLat);
      const base = slopeY(sCenter, slopeLen) - 0.3;
      const top = base + baseH;
      const planeRot = side > 0 ? (3 * Math.PI) / 4 : -Math.PI / 4;
      // 建物本体・屋根・雪
      addBox(scene, { material: wallMat, cx: c.x, cz: c.z, sx: bayW - 0.04, sz: depth, y0: base, y1: top, rotY: slopeYaw, name: `${prefix}-facade-body` });
      addBox(scene, { material: roofFlatMat, cx: c.x, cz: c.z, sx: bayW + 0.06, sz: depth + 0.24, y0: top, y1: top + 0.2, rotY: slopeYaw, name: `${prefix}-facade-roof` });
      addBox(scene, { material: snowMat, cx: c.x, cz: c.z, sx: bayW - 0.1, sz: depth - 0.2, y0: top + 0.2, y1: top + 0.29, rotY: slopeYaw, name: `${prefix}-facade-roof-snow` });
      // 店先（1 階）
      const sp = slopeXY(sCenter, side * (FACADE_LAT - 0.03));
      const shopW = bayW * 0.8;
      const shopH = shopW * 0.86;
      addPlane(scene, mats[`shop_${shopKey}`], shopW, shopH, sp.x, base + 0.35 + shopH / 2, sp.z, planeRot, 0, `${prefix}-shopfront`);
      // 木の縦枠とまぐさ
      for (const off of [-(bayW / 2 - 0.12), bayW / 2 - 0.12]) {
        const fp = slopeXY(sCenter + off, side * (FACADE_LAT - 0.06));
        addBox(scene, { material: mats.woodDark, cx: fp.x, cz: fp.z, sx: 0.16, sz: 0.14, y0: base + 0.05, y1: base + 3.74, rotY: slopeYaw, name: `${prefix}-shop-post` });
      }
      const lp = slopeXY(sCenter, side * (FACADE_LAT - 0.06));
      addBox(scene, { material: mats.woodDark, cx: lp.x, cz: lp.z, sx: bayW - 0.1, sz: 0.14, y0: base + 3.72, y1: base + 3.9, rotY: slopeYaw, name: `${prefix}-shop-lintel` });
      // 日除け（暗緑のオーニングと垂れ幕）
      if (awning) {
        const ap = slopeXY(sCenter, side * (FACADE_LAT - 0.34));
        addBox(scene, { material: awningGreenMat, cx: ap.x, cz: ap.z, sx: bayW * 0.82, sz: 0.72, y0: base + 3.98, y1: base + 4.06, rotY: slopeYaw, name: `${prefix}-awning` });
        const vp = slopeXY(sCenter, side * (FACADE_LAT - 0.68));
        addBox(scene, { material: awningGreenMat, cx: vp.x, cz: vp.z, sx: bayW * 0.82, sz: 0.06, y0: base + 3.82, y1: base + 4.04, rotY: slopeYaw, name: `${prefix}-awning-valance` });
      }
      // 階間のコーニスと最上部のコーニス
      const cp1 = slopeXY(sCenter, side * (FACADE_LAT - 0.08));
      addBox(scene, { material: facadeSillMat, cx: cp1.x, cz: cp1.z, sx: bayW, sz: 0.22, y0: base + 4.2, y1: base + 4.38, rotY: slopeYaw, name: `${prefix}-cornice-mid` });
      const cp2 = slopeXY(sCenter, side * (FACADE_LAT - 0.1));
      addBox(scene, { material: facadeSillMat, cx: cp2.x, cz: cp2.z, sx: bayW, sz: 0.26, y0: top - 0.38, y1: top - 0.16, rotY: slopeYaw, name: `${prefix}-cornice-top` });
      // 2 階の縦長窓（2 つ）と窓台・まぐさ
      const winSeps = [-bayW * 0.22, bayW * 0.22];
      for (let wi = 0; wi < 2; wi++) {
        const wp = slopeXY(sCenter + winSeps[wi], side * (FACADE_LAT - 0.04));
        addPlane(scene, mats[winKeys[wi]], 1.12, 2.25, wp.x, base + 5.6, wp.z, planeRot, 0, `${prefix}-upper-window`);
        const sillP = slopeXY(sCenter + winSeps[wi], side * (FACADE_LAT - 0.08));
        addBox(scene, { material: facadeSillMat, cx: sillP.x, cz: sillP.z, sx: 1.34, sz: 0.2, y0: base + 4.38, y1: base + 4.52, rotY: slopeYaw, name: `${prefix}-window-sill` });
        addBox(scene, { material: mats.woodDark, cx: sillP.x, cz: sillP.z, sx: 1.3, sz: 0.16, y0: base + 6.68, y1: base + 6.82, rotY: slopeYaw, name: `${prefix}-window-lintel` });
        for (const off of [-0.62, 0.62]) {
          const fp2 = slopeXY(sCenter + winSeps[wi] + off, side * (FACADE_LAT - 0.07));
          addBox(scene, { material: mats.woodDark, cx: fp2.x, cz: fp2.z, sx: 0.1, sz: 0.16, y0: base + 4.48, y1: base + 6.74, rotY: slopeYaw, name: `${prefix}-window-frame` });
        }
      }
      void frontLat;
    };

    // 南西側（右）: 9 区画の石の店先ファサード（s=1.0〜42.0m・約 4.56m ピッチ）
    const swStart = 1.0;
    const swEnd = 42.0;
    const swCount = 9;
    const swBay = (swEnd - swStart) / swCount;
    const swShops = ['lumi', 'flower', 'record', 'pan', 'mimosa', 'kasa', 'atelier', 'hinata', 'flower2'];
    const swWins: [string, string][] = [
      ['windowWarm', 'windowWarm2'],
      ['windowWarm2', 'windowCool'],
      ['windowWarm', 'windowWarm2'],
      ['windowCool', 'windowWarm'],
      ['windowWarm2', 'windowWarm'],
      ['windowWarm', 'windowDim'],
      ['windowCool', 'windowWarm2'],
      ['windowWarm2', 'windowWarm'],
      ['windowWarm', 'windowCool'],
    ];
    for (let i = 0; i < swCount; i++) {
      addBay({
        sCenter: swStart + swBay * (i + 0.5),
        bayW: swBay,
        side: 1,
        baseH: 7.4,
        depth: 3.6,
        wallMat: facadeStoneMat,
        shopKey: swShops[i],
        winKeys: swWins[i],
        awning: i % 2 === 0,
        prefix: 'promenade-sw',
      });
    }
    // 南西側の柱（ピラスター）とオレンジ系の創作サイン
    for (let j = 0; j <= swCount; j++) {
      const sb = swStart + swBay * j;
      const pp = slopeXY(sb, FACADE_LAT - 0.1);
      const base = slopeY(sb, slopeLen) - 0.25;
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.34, sz: 0.24, y0: base, y1: base + 7.2, rotY: slopeYaw, name: 'promenade-sw-pilaster' });
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.48, sz: 0.34, y0: base, y1: base + 0.42, rotY: slopeYaw, name: 'promenade-sw-pilaster-base' });
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.46, sz: 0.32, y0: base + 6.85, y1: base + 7.18, rotY: slopeYaw, name: 'promenade-sw-pilaster-cap' });
    }
    {
      // オレンジ系の創作サイン（南西側の上階・中央付近）
      const signS = swStart + swBay * 2.5;
      const signP = slopeXY(signS, FACADE_LAT - 0.1);
      const signBase = slopeY(signS, slopeLen) - 0.3;
      const signRot = (3 * Math.PI) / 4;
      addBox(scene, { material: mats.woodDark, cx: signP.x + swN.x * 0.02, cz: signP.z + swN.z * 0.02, sx: 2.9, sy: 0.78, sz: 0.16, y0: signBase + 4.46, y1: signBase + 5.24, rotY: signRot, name: 'promenade-cafe-sign-frame' });
      addGardenSign(ctx, 'promenadeCafe', 2.74, 0.66, signP.x - swN.x * 0.08, signBase + 4.85, signP.z - swN.z * 0.08, signRot);
    }
    // 北東側（左）: 上端の赤レンガ棟（4 区画・s=0.5〜13.5m）＋緑の日除け
    const neStart = 0.5;
    const neEnd = 13.5;
    const neCount = 4;
    const neBay = (neEnd - neStart) / neCount;
    const neShops = ['aoi', 'wineShop', 'toy', 'studio'];
    const neWins: [string, string][] = [
      ['windowCool', 'windowWarm2'],
      ['windowWarm', 'windowCool'],
      ['windowWarm2', 'windowWarm'],
      ['windowCool', 'windowWarm2'],
    ];
    for (let i = 0; i < neCount; i++) {
      addBay({
        sCenter: neStart + neBay * (i + 0.5),
        bayW: neBay,
        side: -1,
        baseH: 6.8,
        depth: 3.6,
        wallMat: facadeBrickMat,
        shopKey: neShops[i],
        winKeys: neWins[i],
        awning: true,
        prefix: 'promenade-ne',
      });
    }
    for (let j = 0; j <= neCount; j++) {
      const sb = neStart + neBay * j;
      const pp = slopeXY(sb, -(FACADE_LAT - 0.1));
      const base = slopeY(Math.min(slopeLen, Math.max(0, sb)), slopeLen) - 0.25;
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.34, sz: 0.24, y0: base, y1: base + 6.6, rotY: slopeYaw, name: 'promenade-ne-pilaster' });
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.48, sz: 0.34, y0: base, y1: base + 0.42, rotY: slopeYaw, name: 'promenade-ne-pilaster-base' });
      addBox(scene, { material: facadeSillMat, cx: pp.x, cz: pp.z, sx: 0.46, sz: 0.32, y0: base + 6.28, y1: base + 6.6, rotY: slopeYaw, name: 'promenade-ne-pilaster-cap' });
    }
    // ファサードの当たり判定（地上側から建物へ入れない・建物の裏へ回り込まない）
    for (const [side, sA, sB, depth] of [[1, swStart, swEnd, 3.6], [-1, neStart, neEnd, 3.6]] as [number, number, number, number][]) {
      const backLat = side * (FACADE_LAT + depth + 0.05);
      const b0 = slopeXY(sA, backLat);
      const b1 = slopeXY(sB, backLat);
      collision.addWall(b0.x, b0.z, b1.x, b1.z, 'promenade-facade-back');
      const e0 = slopeXY(sA, side * EDGE_LAT);
      const e1 = slopeXY(sA, backLat);
      collision.addWall(e0.x, e0.z, e1.x, e1.z, 'promenade-facade-end');
      const f0 = slopeXY(sB, side * EDGE_LAT);
      const f1 = slopeXY(sB, backLat);
      collision.addWall(f0.x, f0.z, f1.x, f1.z, 'promenade-facade-end');
    }
  }
  // 暗緑の金属柵（X パネル＋縦桟・柱）を左右の縁 ±6.10m に連続させる
  {
    const fenceMat = sharedMat('promenadeFenceMetal', () =>
      new THREE.MeshStandardMaterial({
        color: '#173b36',
        roughness: 0.36,
        metalness: 0.66,
        envMap: tex.nightEnv,
        envMapIntensity: 0.5,
        emissive: '#081a17',
        emissiveIntensity: 0.3,
      }),
    ) as THREE.Material;
    const fenceH = 1.08;
    const s0 = 0.62;
    const s1 = slopeLen - 0.15;
    const panels = 15;
    for (const side of [1, -1]) {
      const lat = side * FENCE_LAT;
      const postS: number[] = [];
      for (let i = 0; i <= panels; i++) postS.push(s0 + ((s1 - s0) * i) / panels);
      for (const s of postS) {
        const p = slopeXY(s, lat);
        addBox(scene, { material: fenceMat, cx: p.x, cz: p.z, sx: 0.085, sy: 1, sz: 0.085, y0: p.y, y1: p.y + fenceH + 0.12, rotY: slopeYaw, name: 'promenade-fence-post' });
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mats.metalBrass);
        cap.position.set(p.x, p.y + fenceH + 0.16, p.z);
        cap.name = 'promenade-fence-cap';
        scene.add(cap);
      }
      for (let i = 0; i < panels; i++) {
        const a = slopeXY(postS[i], lat);
        const b = slopeXY(postS[i + 1], lat);
        const topA = a.y + fenceH - 0.05;
        const topB = b.y + fenceH - 0.05;
        const botA = a.y + 0.16;
        const botB = b.y + 0.16;
        addChordBox(scene, { x: a.x, y: topA, z: a.z }, { x: b.x, y: topB, z: b.z }, 0.05, 0.07, fenceMat, 'promenade-fence-rail');
        addChordBox(scene, { x: a.x, y: botA, z: a.z }, { x: b.x, y: botB, z: b.z }, 0.05, 0.06, fenceMat, 'promenade-fence-rail');
        addChordBox(scene, { x: a.x, y: botA + 0.06, z: a.z }, { x: b.x, y: topB - 0.02, z: b.z }, 0.03, 0.045, fenceMat, 'promenade-fence-x');
        addChordBox(scene, { x: a.x, y: topA - 0.03, z: a.z }, { x: b.x, y: botB + 0.05, z: b.z }, 0.03, 0.045, fenceMat, 'promenade-fence-x');
        for (const frac of [0.33, 0.67]) {
          const mx = a.x + (b.x - a.x) * frac;
          const mz = a.z + (b.z - a.z) * frac;
          const my0 = a.y + (b.y - a.y) * frac + 0.18;
          const my1 = my0 + fenceH - 0.26;
          addChordBox(scene, { x: mx, y: my0, z: mz }, { x: mx, y: my1, z: mz }, 0.028, 0.035, fenceMat, 'promenade-fence-bar');
        }
      }
      const fa = slopeXY(s0, lat);
      const fb = slopeXY(s1, lat);
      collision.addWall(fa.x, fa.z, fb.x, fb.z, 'slope-fence');
    }
  }
  // 坂道の並木（左右 6 本ずつ・道と同じ高さ・柵の内側 ±5.0m。長さに合わせて約 6.8m 間隔に再配分）
  {
    const treeS = [5.4, 12.2, 19.0, 25.8, 32.6, 39.4];
    const heights = [7.8, 8.4, 7.6, 8.2, 7.9, 8.3];
    const pitMat = sharedMat('slopeTreePit', () => new THREE.MeshStandardMaterial({ color: '#3d3a33', roughness: 0.9, metalness: 0.05, emissive: '#18140e', emissiveIntensity: 0.2 })) as THREE.Material;
    for (let i = 0; i < treeS.length; i++) {
      const s = treeS[i];
      for (const side of [1, -1]) {
        const p = slopeXY(s, side * TREE_LAT);
        const seed = 6200 + i * 10 + (side > 0 ? 1 : 2);
        props.addTree({
          x: p.x,
          z: p.z,
          baseY: p.y,
          height: heights[i] + (side > 0 ? 0.15 : -0.1),
          style: 'platanus',
          lights: 96,
          seed,
          leafScale: 0.96,
          detail: 'high',
          baseCover: false,
          contactShadow: 0,
        });
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.78, 0.22, 16), pitMat);
        rim.position.set(p.x, p.y + 0.09, p.z);
        rim.name = 'slope-tree-pit';
        scene.add(rim);
        const soilCap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.02, 16), mats.foliageLit);
        soilCap.position.set(p.x, p.y + 0.205, p.z);
        scene.add(soilCap);
        // R8.8: 樹冠下の柔らかい接地影（坂道の傾斜に沿わせる）
        addSlopeShadow(s, side * TREE_LAT, 4.3, 4.7);
        // 根元の地面スポット（4 灯）
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          const lx = p.x + Math.cos(a) * 1.05;
          const lz = p.z + Math.sin(a) * 1.05;
          const ly = p.y + 0.04;
          const spot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), mats.glowWarm);
          spot.position.set(lx, ly, lz);
          spot.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
          spot.name = 'slope-tree-uplight';
          scene.add(spot);
          ctx.addSparkle(lx, ly + 0.03, lz);
        }
        collision.addBoxCenter(p.x, p.z, 1.15, 1.15, 'slope-tree');
      }
    }
  }
  // 柵際の低いプランター（花付き・樹間の3か所×両側）と側帯のテラコッタの丸鉢（左右 5 か所ずつ）
  {
    const planterBoxMat = sharedMat('slopePlanterBox', () => new THREE.MeshStandardMaterial({ color: '#d8c9ac', roughness: 0.7, metalness: 0.03, emissive: '#463722', emissiveIntensity: 0.25 })) as THREE.Material;
    const flowerItems: InstanceItem[] = [];
    const flowerColors = ['#d6493a', '#f0c14b', '#e8843c', '#f5e9cf', '#c95c7a', '#e0a13a'];
    const boxRng = createRng(6311);
    const snowStripMat = sharedSnowMat();
    const spots: [number, number][] = [[8.8, 1], [8.8, -1], [22.4, 1], [22.4, -1], [36.0, 1], [36.0, -1]];
    for (const [s, side] of spots) {
      const p = slopeXY(s, side * (FENCE_LAT - 0.38));
      addBox(scene, { material: planterBoxMat, cx: p.x, cz: p.z, sx: 1.5, sy: 0.42, sz: 0.56, y0: p.y, y1: p.y + 0.42, rotY: slopeYaw, name: 'slope-planter-box' });
      addBox(scene, { material: mats.foliageLit, cx: p.x, cz: p.z, sx: 1.36, sy: 0.16, sz: 0.44, y0: p.y + 0.4, y1: p.y + 0.56, rotY: slopeYaw, name: 'slope-planter-greens' });
      addBox(scene, { material: snowStripMat, cx: p.x, cz: p.z, sx: 1.2, sy: 0.05, sz: 0.34, y0: p.y + 0.56, y1: p.y + 0.61, rotY: slopeYaw, name: 'slope-planter-snow' });
      addSlopeShadow(s, side * (FENCE_LAT - 0.38), 1.2, 2.2);
      for (let k = 0; k < 8; k++) {
        const along = (k / 7 - 0.5) * 1.25;
        const off = boxRng.range(-0.14, 0.14);
        const fx = p.x + seU.x * along + swN.x * side * off;
        const fz = p.z + seU.z * along + swN.z * side * off;
        flowerItems.push({ x: fx, y: p.y + 0.62 + boxRng.range(0, 0.08), z: fz, sx: boxRng.range(0.08, 0.14), sy: boxRng.range(0.07, 0.12), sz: boxRng.range(0.08, 0.14), color: boxRng.pick(flowerColors) });
      }
      collision.addBoxCenter(p.x, p.z, 1.3, 0.9, 'slope-planter');
    }
    addInstances(scene, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#33200b', emissiveIntensity: 0.5 }), flowerItems, 'slope-planter-flowers');

    // 側帯の丸鉢（淡い台座＋テラコッタ鉢）
    const bowlS = [3.8, 13.5, 23.2, 32.9, 42.4];
    const pedestalMat = sharedMat('slopeBowlPedestal', () => new THREE.MeshStandardMaterial({ color: '#cfc4ae', roughness: 0.6, metalness: 0.04, emissive: '#3f3322', emissiveIntensity: 0.28 })) as THREE.Material;
    for (const s of bowlS) {
      for (const side of [1, -1]) {
        const p = slopeXY(s, side * (FENCE_LAT + 1.05));
        addBox(scene, { material: pedestalMat, cx: p.x, cz: p.z, sx: 0.66, sy: 0.17, sz: 0.66, y0: p.y, y1: p.y + 0.17, rotY: slopeYaw, name: 'slope-bowl-pedestal' });
        addBox(scene, { material: mats.tealMetal, cx: p.x, cz: p.z, sx: 0.72, sy: 0.05, sz: 0.72, y0: p.y + 0.02, y1: p.y + 0.07, rotY: slopeYaw, name: 'slope-bowl-pedestal-trim' });
        props.addPottedPlant(p.x, p.z, p.y + 0.17, 0.82, s * 1.7 + (side > 0 ? 0.4 : 1.1));
        ctx.addSparkle(p.x, p.y + 1.05, p.z);
        const lx = p.x + swN.x * side * 0.62;
        const lz = p.z + swN.z * side * 0.62;
        const spot = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), mats.glowWarm);
        spot.position.set(lx, p.y + 0.012, lz);
        spot.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
        spot.name = 'slope-bowl-spot';
        scene.add(spot);
      }
    }
  }
  // 坂道の街灯（側帯・左右交互）とベンチ（柵の内側）
  {
    const lampSpots: [number, number][] = [[8.0, 1], [18.5, -1], [29.0, 1], [39.5, -1]];
    // R8.8: 街灯の下にごく薄い加算合成の光の筋（ボリューム感）。低画質では非表示。
    const shaftMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#ffd39a') },
        uOpacity: { value: 0.32 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vFade;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vFade = uv.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        varying float vFade;
        void main() {
          vec3 N = normalize(vWorldNormal);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWorldPos);
          float edge = 0.35 + 0.65 * pow(max(dot(N, V), 0.0), 1.4);
          float fade = pow(clamp(vFade, 0.0, 1.0), 1.45) * smoothstep(0.0, 0.18, vFade);
          gl_FragColor = vec4(uColor, fade * edge * uOpacity);
        }
      `,
    });
    shaftMat.userData.lowHide = true;
    const shaftGeo = new THREE.ConeGeometry(2.15, 4.1, 24, 1, true);
    const shaftPos = shaftGeo.getAttribute('position');
    const shaftUv = shaftGeo.getAttribute('uv');
    for (let i = 0; i < shaftPos.count; i++) {
      shaftUv.setY(i, Math.max(0, Math.min(1, (shaftPos.getY(i) + 2.05) / 4.1)));
    }
    shaftUv.needsUpdate = true;
    for (const [s, side] of lampSpots) {
      const p = slopeXY(s, side * (FENCE_LAT + 1.45));
      props.addLamp({ x: p.x, z: p.z, baseY: p.y, height: 4.2 });
      const globeY = p.y + 4.32;
      const mesh = new THREE.Mesh(shaftGeo, shaftMat);
      mesh.position.set(p.x, globeY - 2.05 - 0.08, p.z);
      mesh.renderOrder = 2;
      mesh.name = 'slope-light-shaft';
      scene.add(mesh);
    }
    const benchSpots: [number, number][] = [[15.5, 1], [15.5, -1], [28.5, 1], [28.5, -1]];
    for (const [s, side] of benchSpots) {
      const p = slopeXY(s, side * (FENCE_LAT - 0.55));
      const rotY = side > 0 ? (3 * Math.PI) / 4 : -Math.PI / 4;
      props.addBench(p.x, p.z, rotY, p.y + 0.02);
      addSlopeShadow(s, side * (FENCE_LAT - 0.55), 1.55, 2.5);
      collision.addBoxCenter(p.x, p.z, 1.3, 1.3, 'slope-bench');
    }
  }
  // 路面の細工（真鍮のマンホール 2 枚・排水グレーチング 12）と柵わきの案内サイン
  {
    const slopeK = (G - B1_Y) / slopeLen;
    const slopeNormal = (tx: number, tz: number): THREE.Vector3 => new THREE.Vector3(slopeK * tx, 1, slopeK * tz).normalize();
    const slopeTangent = (tx: number, tz: number): THREE.Vector3 => new THREE.Vector3(tx, -slopeK, tz).normalize();
    const L3 = new THREE.Vector3(-seU.z, 0, seU.x).normalize();
    const T3 = slopeTangent(seU.x, seU.z);
    const N3 = slopeNormal(seU.x, seU.z);
    const qG = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(L3, T3, N3));
    for (const [sDist, lat, r] of [[7.0, 1.4, 0.42], [14.0, -1.4, 0.38]] as [number, number, number][]) {
      const p = slopeXY(sDist, lat);
      const cx = p.x + N3.x * 0.02;
      const cy = p.y + N3.y * 0.02;
      const cz = p.z + N3.z * 0.02;
      const lid = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mats.metalBrass);
      lid.position.set(cx, cy, cz);
      lid.quaternion.copy(qG);
      lid.name = 'slope-manhole-lid';
      scene.add(lid);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.3, 16), mats.metalDark);
      inner.position.set(cx + N3.x * 0.004, cy + N3.y * 0.004, cz + N3.z * 0.004);
      inner.quaternion.copy(qG);
      scene.add(inner);
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.66, r * 0.76, 24), mats.metalDark);
      ring.position.set(cx + N3.x * 0.003, cy + N3.y * 0.003, cz + N3.z * 0.003);
      ring.quaternion.copy(qG);
      scene.add(ring);
    }
    const grateGeo = new THREE.BoxGeometry(0.14, 0.52, 0.022);
    for (const lat of [FENCE_LAT - 0.28, -(FENCE_LAT - 0.28)]) {
      for (const sDist of [2.6, 11.0, 18.5, 25.5, 32.5, 40.5]) {
        const p = slopeXY(sDist, lat);
        const grate = new THREE.Mesh(grateGeo, mats.metalDark);
        grate.position.set(p.x + N3.x * 0.016, p.y + N3.y * 0.016, p.z + N3.z * 0.016);
        grate.quaternion.copy(qG);
        grate.name = 'slope-drain-grate';
        scene.add(grate);
      }
    }
    // 柵わきの PROMENADE サイン（上端・南西側の柵の外側に真鍮枠で掛ける）
    const sp = slopeXY(2.6, FENCE_LAT + 0.04);
    const rotYSign = (3 * Math.PI) / 4; // 法線を北東（歩道側）へ
    addBox(scene, { material: mats.metalBrass, cx: sp.x, cz: sp.z, sx: 1.72, sy: 0.46, sz: 0.05, y0: sp.y + 0.86, y1: sp.y + 1.32, rotY: slopeYaw, name: 'slope-sign-frame' });
    addGardenSign(ctx, 'slope', 1.56, 0.38, sp.x - swN.x * 0.05, sp.y + 1.09, sp.z - swN.z * 0.05, rotYSign);
  }
  // 坂道を照らす暖色ライト（上部・中間・下部）
  {
    const lp = slopeXY(7.5, 0);
    const slTop = new THREE.PointLight('#ffd8a8', 125, 34, 1.54);
    slTop.position.set(lp.x, lp.y + 3.8, lp.z);
    scene.add(slTop);
    ctx.addPointLight(slTop, 125, 88);
    const mp = slopeXY(slopeLen * 0.5, 0);
    const sl = new THREE.PointLight('#ffd39c', 230, 44, 1.5);
    sl.position.set(mp.x, mp.y + 5.0, mp.z);
    scene.add(sl);
    ctx.addPointLight(sl, 230, 160);
    const bp = slopeXY(slopeLen - 8.0, 0);
    const slBot = new THREE.PointLight('#ffe0b6', 115, 28, 1.58);
    slBot.position.set(bp.x, bp.y + 3.6, bp.z);
    scene.add(slBot);
    ctx.addPointLight(slBot, 115, 82);
  }
  void CLOCK_PLAZA;
  void addPlane;
  void sampleSlope;
}


/** 坂道の中心線上の点（高さ付き） */
function sampleSlopeAtDistance(s: number): { x: number; z: number; tx: number; tz: number; y: number } {
  const p = pointAtS(SLOPE_POINTS, s);
  return { x: p.x, z: p.z, tx: p.tx, tz: p.tz, y: GARDEN_Y + (B1_Y - GARDEN_Y) * Math.max(0, Math.min(1, p.s / p.total)) };
}

/** 木箱やランタンなどの小物をまとめて置く補助（未使用でも将来の拡張用） */
export function addWarmLanternRow(scene: THREE.Object3D, material: THREE.Material, items: InstanceItem[]): void {
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), material, items, 'lantern-row');
}

void addBox;
void addPlane;
