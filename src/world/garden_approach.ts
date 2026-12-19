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
  CLOCK_PLAZA,
  CROSSING_POINTS,
  GARDEN_Y,
  KUSUNOKI_HALF_W,
  KUSUNOKI_POINTS,
  PAVILION_POLY,
  PROMENADE_HALF_W,
  PROMENADE_POINTS,
  SLOPE_HALF_W,
  SLOPE_POINTS,
  TREE,
  pointAtS,
  sampleSlope,
  type Vec2,
} from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { addChordBox, addLitWindows, addLightPool, addPolygonColliders, addBlock, addPavingPlane, sharedMat, sharedPavingMat, sharedSnowMat } from './garden_util';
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
  addBlock(scene, { cx: pavCenter.x, cz: pavCenter.z, sx: pavW + 0.7, sz: pavD + 0.7, y0: pavBase, y1: pavBase + 1.0, rotY: pavRot, material: mats.creamStone, name: 'pavilion-plinth' });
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
  // プラザ向け (+z ローカル) の店先と入口: 1 階は明るい店先、2 階は窓と時計塔のバルコニー
  {
    const nrm = { x: Math.sin(pavRot), z: Math.cos(pavRot) }; // +z 面の外向き法線
    const fCenter = pavLocal(0, faceZ);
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
    // 2 階の窓（灯り）
    addLitWindows(scene, { a: pavLocal(-pavW / 2 + 0.6, faceZ), b: pavLocal(pavW / 2 - 0.6, faceZ), nx: nrm.x, nz: nrm.z, y: pavBase + 7.15, height: 2.1, count: 4, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowWarm2, mats.windowCool, mats.windowWarm], margin: 0.9, offset: 0.05, aspect: 1.0, name: 'pavilion-window-upper' });
    // 2 階の窓の格子桟
    for (let i = 0; i <= 4; i++) {
      const lx = -pavW / 2 + 0.9 + i * ((pavW - 1.8) / 4);
      const p = pavLocal(lx, faceZ + 0.08);
      addBox(scene, { material: mats.creamStone, cx: p.x, cz: p.z, sx: 0.18, sy: 2.4, sz: 0.12, y0: pavBase + 5.9, y1: pavBase + 8.3, rotY: pavRot });
    }
    // 2 階窓の横桟
    for (const wy of [6.55, 7.75]) {
      const p = pavLocal(0, faceZ + 0.1);
      addBox(scene, { material: mats.woodDark, cx: p.x, cz: p.z, sx: pavW - 1.8, sy: 0.08, sz: 0.1, y0: pavBase + wy - 0.04, y1: pavBase + wy + 0.04, rotY: pavRot });
    }
    // パビリオンの看板
    addGardenSign(ctx, 'clockPlaza', 4.6, 1.15, fCenter.x + nrm.x * 0.14, pavBase + 5.72, fCenter.z + nrm.z * 0.14, pavRot);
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
    addLitWindows(scene, { a: pavLocal(-pavW / 2 + 0.7, -faceZ), b: pavLocal(pavW / 2 - 0.7, -faceZ), nx: nrmNW.x, nz: nrmNW.z, y: pavBase + 7.1, height: 2.0, count: 4, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowCool, mats.windowWarm2, mats.windowDim], margin: 0.9, offset: 0.05, aspect: 0.95, name: 'pavilion-road-window-upper' });
    const nrmSW = { x: -Math.cos(pavRot), z: Math.sin(pavRot) };
    addLitWindows(scene, { a: pavLocal(-faceX, -pavD / 2 + 0.8), b: pavLocal(-faceX, pavD / 2 - 0.8), nx: nrmSW.x, nz: nrmSW.z, y: pavBase + 3.0, height: 3.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowDim], margin: 0.5, offset: 0.05, aspect: 1.2, name: 'pavilion-promenade-window' });
  }

  // パビリオンの窓枠・花箱・コーニスの電飾（全 4 面を立体的に見せる）
  {
    const pavFrames: InstanceItem[] = [];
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
    // プラザ向け (+z) 上階窓の花箱
    for (const lx of [-5.4, -1.8, 1.8, 5.4]) pushFlowerBox(lx, faceZ + 0.32, 1.95);
    // くすのき通り向け (−z) の窓枠と花箱
    for (let k = 0; k <= 4; k++) {
      const lx = -(pavW / 2 - 0.7) + k * ((pavW - 1.4) / 4);
      const p = pavLocal(lx, -(faceZ + 0.06));
      pavFrames.push({ x: p.x, y: pavBase + 7.15, z: p.z, sx: 0.17, sy: 2.3, sz: 0.12, rotY: pavRot });
      pavFrames.push({ x: p.x, y: pavBase + 3.0, z: p.z, sx: 0.15, sy: 3.0, sz: 0.12, rotY: pavRot });
    }
    for (const lx of [-6.0, -2.0, 2.0, 6.0]) pushFlowerBox(lx, -(faceZ + 0.22), 1.9);
    // 窓ガラスを十字に区切る細い木桟（道路側の窓が単調な板に見えないように）
    {
      const gap = pavW - 1.4;
      const bay4 = gap / 4;
      const bay3 = gap / 3;
      for (let i = 0; i < 4; i++) {
        const lx = -(gap / 2) + bay4 * (i + 0.5);
        for (const [yy, sy, sx] of [[pavBase + 7.15, 2.1, bay4 * 0.82], [pavBase + 7.15, 0.08, bay4 * 0.82]] as [number, number, number][]) {
          const p = pavLocal(lx, -(faceZ + 0.1));
          if (sy > 0.5) pavFrames.push({ x: p.x, y: yy, z: p.z, sx: 0.08, sy, sz: 0.1, rotY: pavRot });
          else pavFrames.push({ x: p.x, y: yy, z: p.z, sx, sy, sz: 0.1, rotY: pavRot });
        }
      }
      for (let i = 0; i < 3; i++) {
        const lx = -(gap / 2) + bay3 * (i + 0.5);
        for (const [yy, sy, sx] of [[pavBase + 3.0, 2.8, bay3 * 0.82], [pavBase + 3.0, 0.08, bay3 * 0.82], [pavBase + 2.2, 0.08, bay3 * 0.82], [pavBase + 3.8, 0.08, bay3 * 0.82]] as [number, number, number][]) {
          const p = pavLocal(lx, -(faceZ + 0.1));
          if (sy > 0.5) pavFrames.push({ x: p.x, y: yy, z: p.z, sx: 0.08, sy, sz: 0.1, rotY: pavRot });
          else pavFrames.push({ x: p.x, y: yy, z: p.z, sx, sy, sz: 0.1, rotY: pavRot });
        }
      }
    }
    // 西側 (−x) と東側 (+x) の花箱
    for (const lz of [-4.2, 4.2]) {
      pushFlowerBox(-(faceX + 0.28), lz, 1.85);
      pushFlowerBox(faceX + 0.28, lz, 1.85);
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, pavFrames, 'pavilion-window-mullions');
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
        ctx.addSparkle(p.x, pavBase + 10.6, p.z);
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
        ctx.addGold(p.x, pavBase + 17.5, p.z);
        if (k % 4 === 0) ctx.addSparkle(p.x, pavBase + 17.54, p.z);
      }
    }
  }

  // R5: パビリオンの石材の柱・帯・雨樋・壁灯（立面の平板さをなくす）
  {
    const pilasterMat = sharedMat('pavilionStoneTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#cbb997', roughness: 0.72, metalness: 0.02, emissive: '#4c3d26', emissiveIntensity: 0.28 }),
    ) as THREE.Material;
    // 四隅の付柱
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = pavLocal(sx * (pavW / 2 + 0.06), sz * (pavD / 2 + 0.06));
        addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: 0.52, sy: 0.52, sz: 0.52, y0: pavBase, y1: pavBase + 8.55, rotY: pavRot, name: 'pavilion-corner-pilaster' });
        addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: 0.68, sy: 0.68, sz: 0.68, y0: pavBase, y1: pavBase + 0.55, rotY: pavRot, name: 'pavilion-pilaster-base' });
        addBox(scene, { material: pilasterMat, cx: p.x, cz: p.z, sx: 0.66, sy: 0.66, sz: 0.66, y0: pavBase + 8.2, y1: pavBase + 8.55, rotY: pavRot, name: 'pavilion-pilaster-cap' });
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

  // 時計塔（パビリオンの北寄りに立つ。からくり時計付き）
  const towerL = { lx: 4.7, lz: -5.9 };
  const clockPos = pavLocal(towerL.lx, towerL.lz);
  const towerW = 5.2;
  const towerTop = pavBase + 22.0;
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.8, sz: towerW + 0.8, y0: pavBase, y1: G + 2.2, rotY: pavRot, material: mats.creamStone, name: 'clock-tower-base' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW, sz: towerW, y0: pavBase, y1: pavBase + 17.4, rotY: pavRot, material: pavWallMat, name: 'clock-tower' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.5, sz: towerW + 0.5, y0: pavBase + 10.4, y1: pavBase + 10.86, rotY: pavRot, material: mats.creamStone, name: 'clock-tower-band' });
  addBlock(scene, { cx: clockPos.x, cz: clockPos.z, sx: towerW + 0.6, sz: towerW + 0.6, y0: pavBase + 17.2, y1: pavBase + 17.8, rotY: pavRot, material: mats.creamStone, name: 'clock-tower-cornice' });
  addPyramidRoof(scene, mats.roofSlate, clockPos.x, clockPos.z, towerW / 2 + 0.75, towerW / 2 + 0.75, pavBase + 17.8, 4.9, pavRot, 'clock-tower-roof');
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mats.glowGold);
  finial.position.set(clockPos.x, pavBase + 22.9, clockPos.z);
  scene.add(finial);
  ctx.addSparkle(clockPos.x, pavBase + 22.9, clockPos.z);
  // 四隅のピナクル
  {
    const pins: InstanceItem[] = [];
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const p = pavLocal(towerL.lx + dx * (towerW / 2 - 0.2), towerL.lz + dz * (towerW / 2 - 0.2));
        pins.push({ x: p.x, y: pavBase + 18.65, z: p.z, sx: 0.42, sy: 1.7, sz: 0.42 });
      }
    }
    addInstances(scene, new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), mats.roofSlate, pins, 'clock-tower-pinnacles');
  }
  // 時計の文字盤（四面）と動く針
  const faceY = pavBase + 13.8;
  const clockFaces: { x: number; z: number; rotY: number }[] = [
    { x: clockPos.x + Math.cos(pavRot) * (towerW / 2 + 0.04), z: clockPos.z - Math.sin(pavRot) * (towerW / 2 + 0.04), rotY: Math.atan2(Math.cos(pavRot), -Math.sin(pavRot)) },
    { x: clockPos.x - Math.cos(pavRot) * (towerW / 2 + 0.04), z: clockPos.z + Math.sin(pavRot) * (towerW / 2 + 0.04), rotY: Math.atan2(-Math.cos(pavRot), Math.sin(pavRot)) },
    { x: clockPos.x + Math.sin(pavRot) * (towerW / 2 + 0.04), z: clockPos.z + Math.cos(pavRot) * (towerW / 2 + 0.04), rotY: pavRot },
    { x: clockPos.x - Math.sin(pavRot) * (towerW / 2 + 0.04), z: clockPos.z - Math.cos(pavRot) * (towerW / 2 + 0.04), rotY: pavRot + Math.PI },
  ];
  for (const f of clockFaces) addPlane(scene, mats.clockFace, 3.3, 3.3, f.x, faceY, f.z, f.rotY, 0, 'clock-face');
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
  // 鐘楼のアーチ窓の灯り（四面）
  for (const f of clockFaces) {
    const nx = Math.sin(f.rotY);
    const nz = Math.cos(f.rotY);
    addPlane(scene, mats.glowWarm, 1.5, 2.0, f.x + nx * 0.05, pavBase + 15.6, f.z + nz * 0.05, f.rotY, 0, 'belfry-window');
  }
  // からくり時計のバルコニー（プラザ側 +z 面）と黄金の人形
  {
    const nrm = { x: Math.sin(pavRot), z: Math.cos(pavRot) };
    const bz = towerL.lz + towerW / 2 + 0.55;
    const bc = pavLocal(towerL.lx, bz);
    addBox(scene, { material: mats.creamStone, cx: bc.x, cz: bc.z, sx: 4.2, sy: 0.22, sz: 1.1, y0: pavBase + 9.1, y1: pavBase + 9.32, rotY: pavRot, name: 'karakuri-balcony' });
    addBox(scene, { material: mats.metalBrass, cx: bc.x + nrm.x * 0.5, cz: bc.z + nrm.z * 0.5, sx: 4.0, sy: 0.08, sz: 0.06, y0: pavBase + 10.05, y1: pavBase + 10.13, rotY: pavRot });
    for (const sx of [-2.0, -1.0, 0, 1.0, 2.0]) {
      const p = pavLocal(towerL.lx + sx, bz + 0.5);
      addBox(scene, { material: mats.metalBrass, cx: p.x, cz: p.z, sx: 0.06, sy: 0.85, sz: 0.06, y0: pavBase + 9.25, y1: pavBase + 10.1, rotY: pavRot });
    }
    const bodies: InstanceItem[] = [];
    const heads: InstanceItem[] = [];
    for (let i = -2; i <= 2; i++) {
      const p = pavLocal(towerL.lx + i * 0.72, bz + 0.15);
      bodies.push({ x: p.x, y: pavBase + 9.85, z: p.z, sx: 0.17, sy: 0.62, sz: 0.17 });
      heads.push({ x: p.x, y: pavBase + 10.28, z: p.z, sx: 0.14, sy: 0.14, sz: 0.14 });
    }
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mats.metalBrass, bodies, 'karakuri-figures-body');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowGold, heads, 'karakuri-figures-head');
  }
  // 塔の窓（細いアーチ窓の灯り）
  for (const lz of [-3.4, 0, 3.4]) {
    for (const side of [1, -1]) {
      const p = pavLocal(towerL.lx + side * (towerW / 2 + 0.03), towerL.lz + lz);
      addPlane(scene, mats.glowWarm, 0.9, 2.2, p.x, pavBase + 6.2, p.z, side > 0 ? Math.atan2(Math.cos(pavRot), -Math.sin(pavRot)) : Math.atan2(-Math.cos(pavRot), Math.sin(pavRot)), 0, 'clock-tower-slit-window');
    }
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
    // 西側ブロック（坂道の西側。x 298..357 / z 468..558）
    addPavingPlane(scene, plazaMat, 59, 90, 327.5, G + 0.022, 513, 59 / 4.2, 90 / 4.5, 'clock-plaza-paving-west');
    // 北側ブロック（坂道開始の北。x 357..398 / z 466..482.5）
    addPavingPlane(scene, plazaMat, 41, 16.5, 377.5, G + 0.021, 474.25, 41 / 4.2, 16.5 / 4.5, 'clock-plaza-paving-north');
  }
  // ツリーの植栽枡（円形の石枡 + 低い植え込み）
  const pitOuter = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.12, 36), mats.stoneDark);
  pitOuter.position.set(TREE.x, G + 0.08, TREE.z);
  scene.add(pitOuter);
  const pitInner = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.5, 32), mats.stoneLight);
  pitInner.position.set(TREE.x, G + 0.25, TREE.z);
  scene.add(pitInner);
  const pitSoil = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.1, 0.08, 32), mats.foliageLit);
  pitSoil.position.set(TREE.x, G + 0.5, TREE.z);
  scene.add(pitSoil);
  collision.addBoxCenter(TREE.x, TREE.z, 8.8, 8.8, 'tree-planter');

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
      const leafSample = sampleAssetVertices(
        treeModel,
        ['fir_card_dark', 'fir_card_light'],
        treeTr,
        520,
        4498,
        { radialCenter: { x: TREE.x, z: TREE.z }, radialOffset: 0.16, yOffset: 0.0, minY: treeBase + 1.4, maxY: treeBase + 10.65, uvEllipse: true },
      );
      for (let k = 0; k < 260; k++) {
        const x = leafSample[k * 6];
        const y = leafSample[k * 6 + 1];
        const z = leafSample[k * 6 + 2];
        const size = rngOrn.range(0.10, 0.19);
        ornamentItems.push({ x, y, z, sx: size, sy: size, sz: size, color: rngOrn.pick(palette) });
      }
      const ornamentMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, metalness: 0.42, emissive: '#3a160c', emissiveIntensity: 0.8 });
      addInstances(scene, new THREE.SphereGeometry(0.5, 12, 10), ornamentMat, ornamentItems, 'christmas-tree-ornaments');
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
    // 赤い台座（深紅のスカート＋金の縁取りと飾り）
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#7c1622', roughness: 0.85, emissive: '#3a0910', emissiveIntensity: 0.55 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(4.48, 4.72, 0.72, 40, 1, true), skirtMat);
    skirt.position.set(TREE.x, treeBase + 0.42, TREE.z);
    scene.add(skirt);
    const skirtRim = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.075, 6, 40), mats.metalBrass);
    skirtRim.rotation.x = Math.PI / 2;
    skirtRim.position.set(TREE.x, treeBase + 0.08, TREE.z);
    scene.add(skirtRim);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      ctx.addGold(TREE.x + Math.cos(a) * 4.6, treeBase + 0.55 + Math.sin(i * 2.1) * 0.08, TREE.z + Math.sin(a) * 4.6);
      if (i % 6 === 0) ctx.addSparkle(TREE.x + Math.cos(a) * 4.64, treeBase + 0.58, TREE.z + Math.sin(a) * 4.64);
    }
    // 根元の雪だまり
    const snowBand = sharedSnowMat();
    const snowItems: InstanceItem[] = [];
    const rngSnow = createRng(4488);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rngSnow.range(-0.1, 0.1);
      const r = rngSnow.range(4.85, 5.55);
      snowItems.push({
        x: TREE.x + Math.cos(a) * r,
        y: treeBase + 0.14,
        z: TREE.z + Math.sin(a) * r,
        sx: rngSnow.range(0.46, 0.86),
        sy: rngSnow.range(0.16, 0.30),
        sz: rngSnow.range(0.46, 0.86),
        rotY: rngSnow.range(0, 3),
      });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 10, 6), snowBand, snowItems, 'tree-base-snow');
  }
  // R5: ツリー周囲の石の縁取りリングとギフトボックス、広場の追加ベンチ・植木鉢
  {
    // 敷石のリング（外周の円形意匠）
    const ringSpecs: [number, number, string, string][] = [
      [5.65, 5.88, '#8a7a64', '0.36'],
      [7.55, 7.68, '#b08a4a', '0.3'],
      [10.2, 10.42, '#8a7a64', '0.32'],
    ];
    for (const [rIn, rOut, c, op] of ringSpecs) {
      const mat = sharedMat('clockPlazaRing:' + c, () =>
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: c === '#b08a4a' ? 0.55 : 0.05, emissive: c, emissiveIntensity: 0.22, side: THREE.DoubleSide }),
      ) as THREE.Material;
      void op;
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
    // 追加のベンチと植木鉢
    props.addBench(321.0, 489.5, -1.42, G);
    props.addBench(383.5, 502.0, 1.35, G);
    const extraPots: [number, number, number][] = [
      [313.5, 497.0, 0.85],
      [337.5, 521.0, 0.82],
      [361.5, 467.5, 0.9],
      [392.5, 503.0, 0.86],
      [321.0, 512.5, 0.84],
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
    tl2.position.set(366.0, G + 5.0, 495.0);
    scene.add(tl2);
    ctx.addPointLight(tl2, 250, 175);
  }

  // クリスマスマルシェの小屋（プラザの縁に 5 棟・白い屋根と電飾）
  const hutDefs: { x: number; z: number; rotY: number; shopKey: string; w: number; d: number; h: number }[] = [
    { x: 318.5, z: 476.0, rotY: 0, shopKey: 'lumi', w: 3.0, d: 2.4, h: 2.35 },
    { x: 326.5, z: 475.2, rotY: 0, shopKey: 'pan', w: 3.0, d: 2.4, h: 2.35 },
    { x: 366.0, z: 478.0, rotY: 0, shopKey: 'mimosa', w: 3.0, d: 2.4, h: 2.35 },
    { x: 374.0, z: 478.5, rotY: 0, shopKey: 'kasa', w: 3.0, d: 2.4, h: 2.35 },
    { x: 373.5, z: 512.0, rotY: -Math.PI * 0.25, shopKey: 'flower', w: 2.9, d: 2.3, h: 2.3 },
  ];
  for (const h of hutDefs) {
    props.addHut(ctx, { x: h.x, z: h.z, rotY: h.rotY, shopKey: h.shopKey, width: h.w, depth: h.d, height: h.h, baseY: G, roofHeight: 1.15 });
  }
  // ツリーの周囲をぐるりと囲うストリングライト（パビリオン→ツリー→マルシェ）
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
  addStrand(310, 8.7, 494, 340, 8.8, 488, 1.0);
  addStrand(356, 8.6, 488, 382, 6.2, 487, 1.0);
  addStrand(314, 8.7, 498, 342, 6.8, 505, 0.9);
  addStrand(360, 6.8, 500, 388, 5.2, 492, 0.8);
  // R4: ツリーとマルシェを囲う追加のストリングライト（きらめきを増やす）
  addStrand(312, 6.4, 482, 338, 8.2, 470, 0.85, 30);
  addStrand(330, 6.6, 512, 360, 7.6, 514, 0.9, 30);
  addStrand(364, 7.4, 482, 394, 5.4, 502, 0.85, 30);
  addStrand(320, 5.2, 492, 340, 6.4, 516, 0.7, 28);
  addStrand(356, 9.6, 486, 376, 8.2, 506, 0.7, 26);
  // ベンチ・トピアリー・プランター・街灯
  props.addBench(363.5, 503.5, Math.PI * 0.75, G);
  props.addBench(330.0, 507.5, -Math.PI * 0.3, G);
  props.addBench(384.5, 489.0, -Math.PI / 2, G);
  props.addTopiary(311.5, 499.0, G, 2.0);
  props.addTopiary(322.0, 509.0, G, 1.7);
  props.addTopiary(362.5, 474.5, G, 1.7);
  props.addTopiary(390.5, 482.0, G, 1.8);
  props.addLamp({ x: 309.0, z: 486.5, baseY: G, height: 4.5 });
  props.addLamp({ x: 333.0, z: 512.5, baseY: G, height: 4.5 });
  props.addLamp({ x: 365.0, z: 478.0, baseY: G, height: 4.5 });
  props.addLamp({ x: 394.0, z: 495.0, baseY: G, height: 4.5 });
  // テラコッタの植木鉢＋植栽（Blender 製モデル。時計広場の彩り）
  {
    const potSpots: [number, number, number][] = [
      [306.5, 469.8, 0.92], [316.0, 469.0, 0.86], [334.5, 468.4, 0.9], [345.5, 469.2, 0.88],
      [355.0, 480.5, 0.95], [372.5, 482.0, 0.9], [358.0, 513.0, 0.88], [389.0, 499.0, 0.92],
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
  // R5: ゴミ箱（木の胴＋真鍮の縁＋雪帽子）と案内板（GARDEN MAP・ツリーの挨拶板）
  {
    const binItems: InstanceItem[] = [];
    const binRims: InstanceItem[] = [];
    const binSnow: InstanceItem[] = [];
    const binSpots: [number, number, number][] = [
      [311.2, 484.3, 0.3],
      [350.5, 521.6, 1.1],
      [371.8, 486.6, 2.0],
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
    // 案内板（GARDEN MAP）: 西側の通りから広場へ入る位置に木の柱と真鍮枠で立てる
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
    const greetX = 336.2;
    const greetZ = 514.6;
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
  // 広場の雪の演出（白い雪だまり・木箱・ランタン）
  {
    const snowMat = sharedSnowMat();
    const snowItems: InstanceItem[] = [];
    for (let i = 0; i < 26; i++) {
      const x = 306 + rng.range(0, 88);
      const z = 474 + rng.range(0, 40);
      snowItems.push({ x, y: G + 0.1, z, sx: rng.range(0.6, 1.6), sy: rng.range(0.2, 0.46), sz: rng.range(0.5, 1.3), rotY: rng.range(0, 3) });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowMat, snowItems, 'plaza-snow-piles');
  }

  // ============================================================
  // 坂道のプロムナード（時計広場 GARDEN_Y → センター広場 B1_Y）
  // ============================================================
  const slopeLen = SLOPE_POINTS.reduce((acc, p, i) => (i === 0 ? 0 : acc + Math.hypot(p.x - SLOPE_POINTS[i - 1].x, p.z - SLOPE_POINTS[i - 1].z)), 0);
  const slopeY = (s: number, total: number): number => G + (B1_Y - G) * Math.max(0, Math.min(1, s / total));
  addRibbon(scene, {
    material: sharedPavingMat(tex.brickPaving, 'brickWarm'),
    points: SLOPE_POINTS,
    halfW: SLOPE_HALF_W,
    y: slopeY,
    vScale: 3.2,
    uvAcross: 2.2,
    name: 'slope-promenade-floor',
  });
  // R5: 坂道の両脇の地面の隙間を塞ぐ肩幅の舗装と石の縁取り（T 字開口の縁まで届かせる）
  {
    const shoulderMat = sharedPavingMat(tex.brickPaving, 'brickWarm');
    const curbMat = sharedMat('slopeCurbStone', () =>
      new THREE.MeshStandardMaterial({ color: '#b7a58a', roughness: 0.78, metalness: 0.02, emissive: '#463a27', emissiveIntensity: 0.28 }),
    ) as THREE.Material;
    void shoulderMat;
    for (const side of [1, -1] as const) {
      addRibbon(scene, {
        material: curbMat,
        points: offsetPoints(SLOPE_POINTS, side * (SLOPE_HALF_W + 0.14)),
        halfW: 0.18,
        y: (sv, total) => slopeY(sv, total) + 0.024,
        vScale: 3,
        uvAcross: 0.45,
        name: 'slope-curb-edge',
      });
    }
  }
  // 両側の低い石壁（手すり付き）と植え込み、コライダー。
  // 坂道の入口付近（最初の約 5.5m）は壁を設けず、時計広場から開けて見通せるようにする。
  const wallStart = 0.2;
  const wallPts: Vec2[] = [pointAtS(SLOPE_POINTS, wallStart), SLOPE_POINTS[2], SLOPE_POINTS[3]];
  const slopeWallStoneTex = tex.stoneBlock.clone();
  slopeWallStoneTex.wrapS = THREE.RepeatWrapping;
  slopeWallStoneTex.wrapT = THREE.RepeatWrapping;
  slopeWallStoneTex.repeat.set(1, 1);
  slopeWallStoneTex.needsUpdate = true;
  const slopeWallStoneMat = sharedMat('slopeWallStone', () =>
    new THREE.MeshStandardMaterial({ map: slopeWallStoneTex, color: '#a59072', roughness: 0.9, emissive: '#241b11', emissiveIntensity: 0.18, side: THREE.DoubleSide }),
  ) as THREE.Material;
  const slopeWallCapMat = sharedMat('slopeWallCap', () =>
    new THREE.MeshStandardMaterial({ color: '#b3a186', roughness: 0.68, metalness: 0.03, emissive: '#3e3222', emissiveIntensity: 0.22 }),
  ) as THREE.Material;
  const slopeRailPosts: InstanceItem[] = [];
  const slopeSnowItems: InstanceItem[] = [];
  const slopeSnowRng = createRng(5101);
  // R5: 坂道の両脇を「低い白壁」から、上階の地面（G=15.2m）まで立ち上がる石積みの擁壁に作り直す。
  // 坂道の下りに応じて壁が高くなり、上部の地面とパラペット（手すり）まで連続して塞ぐ。
  {
    const wallTopY = G + 0.56;
    const railY = G + 0.74;
    for (const side of [1, -1] as const) {
      const stations: { x: number; z: number; yb: number; s: number }[] = [];
      const step = 1.6;
      for (let ss = wallStart; ss < slopeLen - 0.05; ss += step) {
        const sp = sampleSlopeAtDistance(ss);
        const nx = -sp.tz;
        const nz = sp.tx;
        stations.push({ x: sp.x + nx * side * (SLOPE_HALF_W + 0.3), z: sp.z + nz * side * (SLOPE_HALF_W + 0.3), yb: sp.y - 0.06, s: ss });
      }
      {
        const sp = sampleSlopeAtDistance(slopeLen);
        const nx = -sp.tz;
        const nz = sp.tx;
        stations.push({ x: sp.x + nx * side * (SLOPE_HALF_W + 0.3), z: sp.z + nz * side * (SLOPE_HALF_W + 0.3), yb: B1_Y - 0.06, s: slopeLen });
      }
      // 擁壁の面（下部は坂の地面、上部は G+0.56 のパラペット頂部まで）
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let cum = 0;
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        if (i > 0) cum += Math.hypot(st.x - stations[i - 1].x, st.z - stations[i - 1].z);
        const top = wallTopY;
        positions.push(st.x, st.yb, st.z, st.x, top, st.z);
        uvs.push(cum / 3.2, 0, cum / 3.2, (top - st.yb) / 3.2);
      }
      for (let i = 0; i < stations.length - 1; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const wallMesh = new THREE.Mesh(geo, slopeWallStoneMat);
      wallMesh.name = 'slope-retaining-wall';
      scene.add(wallMesh);
      // 笠石（パラペットの天端）
      const railLine: Vec2[] = stations.map((st) => ({ x: st.x, z: st.z }));
      // R5: 笠石の上に積もる雪（ところどころに白い雪の塊）
      for (let i = 1; i < stations.length; i += 2) {
        if (slopeSnowRng.chance(0.22)) continue;
        const st = stations[i];
        slopeSnowItems.push({
          x: st.x + slopeSnowRng.range(-0.08, 0.08),
          y: wallTopY + 0.075,
          z: st.z + slopeSnowRng.range(-0.08, 0.08),
          sx: slopeSnowRng.range(0.22, 0.38),
          sy: slopeSnowRng.range(0.06, 0.11),
          sz: slopeSnowRng.range(0.18, 0.34),
          rotY: slopeSnowRng.range(0, 3),
        });
      }
      addRibbon(scene, {
        material: slopeWallCapMat,
        points: railLine,
        halfW: 0.22,
        y: () => wallTopY + 0.02,
        vScale: 4,
        uvAcross: 0.5,
        name: 'slope-wall-cap',
      });
      // 真鍮の手すり（笠石の上を連続して通す）
      for (let i = 0; i < stations.length - 1; i++) {
        addChordBox(
          scene,
          { x: stations[i].x, y: railY, z: stations[i].z },
          { x: stations[i + 1].x, y: railY, z: stations[i + 1].z },
          0.085,
          0.075,
          mats.metalBrass,
          'slope-handrail',
        );
      }
      // 手すりの支柱と笠石の上の電飾
      let accAlong = 0;
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        if (i > 0) accAlong += Math.hypot(st.x - stations[i - 1].x, st.z - stations[i - 1].z);
        if (i % 2 === 0) {
          slopeRailPosts.push({ x: st.x, y: wallTopY + 0.15, z: st.z, sx: 0.085, sy: 0.26, sz: 0.085 });
        }
        if (i > 0) {
          const prev = stations[i - 1];
          const segLen = Math.hypot(st.x - prev.x, st.z - prev.z);
          const nLights = Math.max(2, Math.round(segLen / 0.55));
          for (let k = 1; k <= nLights; k++) {
            const tt = k / nLights;
            const lx = prev.x + (st.x - prev.x) * tt;
            const lz = prev.z + (st.z - prev.z) * tt;
            ctx.addGold(lx, wallTopY + 0.08 + Math.sin((accAlong + segLen * tt) * 0.8) * 0.05, lz);
            if (k % 4 === 0) ctx.addSparkle(lx, wallTopY + 0.1, lz);
          }
        }
      }
      // R5: 壁の付け柱（バットレス）と壁灯で長い壁の単調さをなくす
      for (const ss of [8.5, 17.0, 25.5, 34.0]) {
        const sp = sampleSlopeAtDistance(ss);
        const nx = -sp.tz;
        const nz = sp.tx;
        const lat = side * (SLOPE_HALF_W + 0.22);
        const bx = sp.x + nx * lat;
        const bz = sp.z + nz * lat;
        const btm = sp.y - 0.04;
        addBox(scene, {
          material: slopeWallCapMat,
          cx: bx,
          cz: bz,
          sx: 0.42,
          sy: 0.3,
          sz: 0.34,
          y0: btm,
          y1: G + 0.6,
          rotY: -Math.atan2(sp.tz, sp.tx),
          name: 'slope-wall-buttress',
        });
      }
      for (const [ss, litSide] of [[11.5, 1], [20.0, -1], [28.5, 1], [37.0, -1]] as [number, number][]) {
        if (litSide !== side) continue;
        const sp = sampleSlopeAtDistance(ss);
        const nx = -sp.tz;
        const nz = sp.tx;
        const lat = side * (SLOPE_HALF_W + 0.12);
        const lx = sp.x + nx * lat;
        const lz = sp.z + nz * lat;
        const ly = sp.y + 2.35;
        const rotY = Math.atan2(-side * nx, -side * nz);
        addBox(scene, { material: mats.metalDark, cx: lx, cz: lz, sx: 0.14, sy: 0.5, sz: 0.16, y0: ly - 0.05, y1: ly + 0.45, rotY, name: 'slope-wall-lamp-bracket' });
        addBox(scene, { material: mats.glowWarm, cx: lx - nx * 0.12 * side, cz: lz - nz * 0.12 * side, sx: 0.24, sy: 0.3, sz: 0.24, y0: ly + 0.42, y1: ly + 0.72, rotY, name: 'slope-wall-lantern' });
        ctx.addSparkle(lx - nx * 0.12 * side, ly + 0.58, lz - nz * 0.12 * side);
      }
      // 擁壁の外側（上階の地面の縁）に低い生け垣
      const hedgeBasePts: Vec2[] = [pointAtS(SLOPE_POINTS, 11.5), SLOPE_POINTS[2], SLOPE_POINTS[3]];
      const hp = offsetPoints(hedgeBasePts, side * (SLOPE_HALF_W + 1.5));
      for (let i = 0; i < hp.length - 1; i++) {
        props.addHedgeLine(hp[i].x, hp[i].z, hp[i + 1].x, hp[i + 1].z, 0.78, 0.52, G + 0.2, false, true);
        // R5: 坂道の外側の生け垣の上に雪をところどころ載せる
        const segLen = Math.hypot(hp[i + 1].x - hp[i].x, hp[i + 1].z - hp[i].z);
        const n = Math.max(2, Math.round(segLen / 0.85));
        for (let k = 0; k < n; k++) {
          if (slopeSnowRng.chance(0.28)) continue;
          const tt = (k + 0.5) / n;
          slopeSnowItems.push({
            x: hp[i].x + (hp[i + 1].x - hp[i].x) * tt,
            y: G + 0.2 + 0.52 + 0.05,
            z: hp[i].z + (hp[i + 1].z - hp[i].z) * tt,
            sx: slopeSnowRng.range(0.3, 0.52),
            sy: slopeSnowRng.range(0.07, 0.13),
            sz: slopeSnowRng.range(0.24, 0.4),
            rotY: slopeSnowRng.range(0, 3),
          });
        }
      }
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalBrass, slopeRailPosts, 'slope-handrail-posts');
  addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), slopeSnowItems, 'slope-wall-snow');
  // R5: 坂道の路面の細工（真鍮のマンホール蓋・排水溝）と、両脇の壁の柱頭飾り
  {
    const slopeK = (G - B1_Y) / slopeLen; // 下り勾配
    const slopeNormal = (tx: number, tz: number): THREE.Vector3 => new THREE.Vector3(slopeK * tx, 1, slopeK * tz).normalize();
    const slopeTangent = (tx: number, tz: number): THREE.Vector3 => new THREE.Vector3(tx, -slopeK, tz).normalize();
    // 真鍮のマンホール蓋 2 枚（表面に沿って寝かせる）
    for (const [sDist, lat, r] of [[5.4, 1.15, 0.42], [10.6, -1.05, 0.38]] as [number, number, number][]) {
      const p = sampleSlopeAtDistance(sDist);
      const nrm = slopeNormal(p.tx, p.tz);
      const T = slopeTangent(p.tx, p.tz);
      const L = new THREE.Vector3(-p.tz, 0, p.tx).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, T, nrm));
      const cx = p.x - p.tz * lat + nrm.x * 0.014;
      const cy = p.y + nrm.y * 0.014;
      const cz = p.z + p.tx * lat + nrm.z * 0.014;
      const lid = new THREE.Mesh(new THREE.CircleGeometry(r, 24), mats.metalBrass);
      lid.position.set(cx, cy, cz);
      lid.quaternion.copy(q);
      lid.name = 'slope-manhole-lid';
      scene.add(lid);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.3, 16), mats.metalDark);
      inner.position.set(cx + nrm.x * 0.004, cy + nrm.y * 0.004, cz + nrm.z * 0.004);
      inner.quaternion.copy(q);
      scene.add(inner);
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.66, r * 0.76, 24), mats.metalDark);
      ring.position.set(cx + nrm.x * 0.003, cy + nrm.y * 0.003, cz + nrm.z * 0.003);
      ring.quaternion.copy(q);
      scene.add(ring);
    }
    // 排水溝のグレーチング（両脇の壁際に等間隔で置く）
    const grateGeo = new THREE.BoxGeometry(0.14, 0.52, 0.022);
    for (const lat of [SLOPE_HALF_W - 0.42, -(SLOPE_HALF_W - 0.42)]) {
      for (const sDist of [2.9, 6.9, 10.9, 15.2, 20.6, 26.5]) {
        const p = sampleSlopeAtDistance(sDist);
        const nrm = slopeNormal(p.tx, p.tz);
        const T = slopeTangent(p.tx, p.tz);
        const L = new THREE.Vector3(-p.tz, 0, p.tx).normalize();
        const grate = new THREE.Mesh(grateGeo, mats.metalDark);
        grate.position.set(p.x - p.tz * lat + nrm.x * 0.013, p.y + nrm.y * 0.013, p.z + p.tx * lat + nrm.z * 0.013);
        grate.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(L, T, nrm));
        grate.name = 'slope-drain-grate';
        scene.add(grate);
      }
    }
  }
  for (let i = 0; i < wallPts.length - 1; i++) {
    const a = wallPts[i];
    const b = wallPts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1e-6;
    const nx = -dz / len;
    const nz = dx / len;
    for (const off of [SLOPE_HALF_W + 0.3, -(SLOPE_HALF_W + 0.3)]) {
      collision.addWall(a.x + nx * off, a.z + nz * off, b.x + nx * off, b.z + nz * off, 'slope-wall');
    }
  }
  // 坂道入口のアーチ型ガラスキャノピー（深緑の鉄骨リブ＋電飾。参考映像の光のトンネル風の入口）
  {
    const steelMat = sharedMat('slopeCanopySteel', () =>
      new THREE.MeshStandardMaterial({ color: '#153b39', roughness: 0.42, metalness: 0.55, emissive: '#07201e', emissiveIntensity: 0.4 }),
    ) as THREE.Material;
    const s0 = 0.0;
    const s1 = 10.6;
    const halfW = SLOPE_HALF_W + 1.25;
    const archRise = 1.62;
    const segs = 8;
    const lenSegs = 8;
    const stations: { x: number; y: number; z: number; tx: number; tz: number; nx: number; nz: number }[] = [];
    for (let i = 0; i <= lenSegs; i++) {
      const s = s0 + ((s1 - s0) * i) / lenSegs;
      const p = sampleSlopeAtDistance(s);
      stations.push({ x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, nx: -p.tz, nz: p.tx });
    }
    const archY = (lat: number, baseY: number): number => {
      const k = Math.max(0, 1 - (lat / halfW) * (lat / halfW));
      return baseY + 5.05 + archRise * Math.sqrt(k);
    };
    const at = (st: (typeof stations)[number], lat: number, yExtra = 0): { x: number; y: number; z: number } => ({
      x: st.x + st.nx * lat,
      y: archY(lat, st.y) + yExtra,
      z: st.z + st.nz * lat,
    });
    // ガラス屋根
    {
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      for (let i = 0; i <= lenSegs; i++) {
        for (let j = 0; j <= segs; j++) {
          const lat = -halfW + (j / segs) * halfW * 2;
          const p = at(stations[i], lat, 0.05);
          positions.push(p.x, p.y, p.z);
          uvs.push(i / lenSegs * 2, j / segs);
        }
      }
      const row = segs + 1;
      for (let i = 0; i < lenSegs; i++) {
        for (let j = 0; j < segs; j++) {
          const a = i * row + j;
          const b = a + 1;
          const c = a + row;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const glassMat = sharedMat('slopeCanopyGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#7baab4',
          roughness: 0.07,
          metalness: 0.32,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
          emissive: '#2f5c66',
          emissiveIntensity: 0.36,
        }),
      );
      const glass = new THREE.Mesh(geo, glassMat);
      glass.name = 'promenade-canopy-glass';
      scene.add(glass);
    }
    // 深緑の鉄骨リブ（アーチ）と縦のつなぎ材、金色の電飾
    for (let i = 0; i <= lenSegs; i += 2) {
      const st = stations[i];
      for (let j = 0; j < segs; j++) {
        const lat0 = -halfW + (j / segs) * halfW * 2;
        const lat1 = -halfW + ((j + 1) / segs) * halfW * 2;
        const p0 = at(st, lat0, 0.12);
        const p1 = at(st, lat1, 0.12);
        addChordBox(scene, p0, p1, 0.2, 0.26, steelMat, 'promenade-canopy-rib');
      }
    }
    for (const frac of [-0.86, -0.46, 0, 0.46, 0.86]) {
      const lat = frac * halfW;
      for (let i = 0; i < lenSegs; i++) {
        const p0 = at(stations[i], lat, 0.14);
        const p1 = at(stations[i + 1], lat, 0.14);
        addChordBox(scene, p0, p1, 0.16, 0.18, steelMat, 'promenade-canopy-purlin');
      }
    }
    // R5: 細い中間パーリン（ガラス面の分割を細かく）と軒樋
    for (const frac of [-0.66, -0.24, 0.24, 0.66]) {
      const lat = frac * halfW;
      for (let i = 0; i < lenSegs; i++) {
        const p0 = at(stations[i], lat, 0.1);
        const p1 = at(stations[i + 1], lat, 0.1);
        addChordBox(scene, p0, p1, 0.085, 0.1, steelMat, 'promenade-canopy-purlin-thin');
      }
    }
    for (const lat of [-halfW - 0.02, halfW + 0.02]) {
      for (let i = 0; i < lenSegs; i++) {
        const p0 = at(stations[i], lat, 0.06);
        const p1 = at(stations[i + 1], lat, 0.06);
        addChordBox(scene, p0, p1, 0.16, 0.17, steelMat, 'promenade-canopy-gutter');
      }
    }
    // ガラス面の縦の細い目地（パネル分割）
    for (const frac of [-0.66, -0.46, -0.24, 0, 0.24, 0.46, 0.66]) {
      const lat = frac * halfW;
      for (let i = 0; i < lenSegs; i++) {
        const p0 = at(stations[i], lat, 0.02);
        const p1 = at(stations[i + 1], lat, 0.02);
        addChordBox(scene, p0, p1, 0.045, 0.05, steelMat, 'promenade-canopy-glazing-bar');
      }
    }
    // 柱（両側 4 本ずつ）と桁
    for (const i of [0, 2, 4, 6, 8]) {
      const st = stations[i];
      for (const lat of [-halfW + 0.18, halfW - 0.18]) {
        const top = at(st, lat, 0.12);
        addBox(scene, { material: steelMat, cx: top.x, cz: top.z, sx: 0.2, sy: 0.22, sz: 0.2, y0: G, y1: top.y, rotY: Math.atan2(st.nx, st.nz), name: 'promenade-canopy-post' });
      }
    }
    // リブに沿う金色の電飾と、軒先の連続した電球
    for (let i = 0; i <= lenSegs; i += 2) {
      const st = stations[i];
      for (let j = 0; j <= segs * 3; j++) {
        const lat = -halfW + (j / (segs * 3)) * halfW * 2;
        const p = at(st, lat, 0.34);
        ctx.addGold(p.x, p.y, p.z);
        if (j % 6 === 0) ctx.addSparkle(p.x, p.y + 0.03, p.z);
      }
    }
    for (const lat of [-halfW + 0.12, halfW - 0.12]) {
      for (let k = 0; k <= 60; k++) {
        const i = Math.min(lenSegs - 1, Math.floor((k / 60) * lenSegs));
        const f = (k / 60) * lenSegs - i;
        const a = at(stations[i], lat, 0.22);
        const b = at(stations[i + 1], lat, 0.22);
        ctx.addGold(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
        if (k % 4 === 0) ctx.addSparkle(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f + 0.03, a.z + (b.z - a.z) * f);
      }
    }
    // 天井から下がるゆれる光のカーテン（短い縦ストリングを左右に並べる）
    for (const i of [2, 4, 6]) {
      const st = stations[i];
      for (let k = -7; k <= 7; k++) {
        const lat = (k / 15) * (halfW - 0.8) * 2 * 0.72;
        const top = at(st, lat, 0.1);
        const len = 0.55 + 0.35 * (1 - Math.abs(k) / 8);
        for (let q = 1; q <= 4; q++) {
          ctx.addGold(top.x, top.y - (len * q) / 4, top.z);
        }
        if (k % 3 === 0) ctx.addSparkle(top.x, top.y - len, top.z);
      }
    }
    // R5: キャノピーの中央に吊り下げペンダント（ロッド＋暖色のガラス球）
    {
      const rods: InstanceItem[] = [];
      const globes: InstanceItem[] = [];
      for (const i of [2, 4, 6]) {
        const top = at(stations[i], 0, 0.0);
        const gy = top.y - 1.05;
        rods.push({ x: top.x, y: top.y - 0.55, z: top.z, sx: 0.035, sy: 1.0, sz: 0.035 });
        globes.push({ x: top.x, y: gy, z: top.z, sx: 0.16, sy: 0.19, sz: 0.16 });
        ctx.addSparkle(top.x, gy, top.z);
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, rods, 'promenade-pendant-rods');
      addInstances(scene, new THREE.SphereGeometry(1, 10, 8), mats.glowWarm, globes, 'promenade-pendant-globes');
    }
  }
  // R5: 坂道の案内サイン（擁壁の内側に真鍮枠の創作サイン）
  {
    const sp = sampleSlopeAtDistance(8.4);
    const side = 1;
    const nx = -sp.tz;
    const nz = sp.tx;
    const sx = sp.x + nx * side * (SLOPE_HALF_W + 0.22);
    const sz = sp.z + nz * side * (SLOPE_HALF_W + 0.22);
    const sy = sp.y + 2.15;
    const rotY = Math.atan2(-side * nx, -side * nz);
    addBox(scene, { material: mats.metalBrass, cx: sx, cz: sz, sx: 1.98, sy: 0.54, sz: 0.07, y0: sy - 0.27, y1: sy + 0.27, rotY, name: 'slope-sign-frame' });
    addGardenSign(ctx, 'slope', 1.76, 0.44, sx - side * nx * 0.05, sy, sz - side * nz * 0.05, rotY);
    // R5: 反対側の擁壁にも小さな店先案内（マルシェ・ショップの紹介）を掛ける
    const sp2 = sampleSlopeAtDistance(10.4);
    const side2 = -1;
    const nx2 = -sp2.tz;
    const nz2 = sp2.tx;
    const s2x = sp2.x + nx2 * side2 * (SLOPE_HALF_W + 0.22);
    const s2z = sp2.z + nz2 * side2 * (SLOPE_HALF_W + 0.22);
    const s2y = sp2.y + 2.15;
    const rotY2 = Math.atan2(-side2 * nx2, -side2 * nz2);
    addBox(scene, { material: mats.metalBrass, cx: s2x, cz: s2z, sx: 1.7, sy: 0.5, sz: 0.07, y0: s2y - 0.25, y1: s2y + 0.25, rotY: rotY2, name: 'slope-shop-sign-frame' });
    addGardenSign(ctx, 'b1Directory', 1.5, 0.4, s2x - side2 * nx2 * 0.05, s2y, s2z - side2 * nz2 * 0.05, rotY2);
  }
  // 坂道沿いのゴールドのプラタナス並木（Blender 製モデル＋葉と幹の電飾。左右 4 本ずつ）
  {
    const treeS = [12.9, 20.2, 27.4, 34.6];
    for (let i = 0; i < treeS.length; i++) {
      const p = pointAtS(SLOPE_POINTS, treeS[i]);
      const nx = -p.tz;
      const nz = p.tx;
      for (const side of [1, -1]) {
        // 坂の外側の地面はほぼ地上高のままなので、根元は地上に置く
        const dist = SLOPE_HALF_W + 2.05 + (i % 2) * 0.35;
        const tx = p.x + nx * side * dist;
        const tz = p.z + nz * side * dist;
        props.addTree({
          x: tx,
          z: tz,
          baseY: G,
          height: 7.6 + (i % 2) * 0.9,
          style: 'platanus',
          lights: 105,
          seed: 5200 + i * 10 + (side > 0 ? 1 : 2),
          leafScale: 0.96,
          detail: 'high',
        });
      }
    }
    // 坂の途中に置く植木鉢（テラコッタ＋植栽）と足元の光だまり
    for (const [s, side] of [[7.8, -1], [15.5, 1], [23.5, -1], [31.0, 1], [38.2, -1]] as [number, number][]) {
      const p = pointAtS(SLOPE_POINTS, s);
      const nx = -p.tz;
      const nz = p.tx;
      const lat = side * (SLOPE_HALF_W - 0.55);
      const y = slopeY(s, slopeLen);
      props.addPottedPlant(p.x + nx * lat, p.z + nz * lat, y, 0.78 + (s % 4) * 0.03, s);
    }
  }
  // 坂道の街灯（左右交互）
  for (const s of [13, 23, 33]) {
    const p = pointAtS(SLOPE_POINTS, s);
    const nx = -p.tz;
    const nz = p.tx;
    const side = Math.round(s / 10) % 2 === 0 ? 1 : -1;
    props.addLamp({ x: p.x + nx * side * (SLOPE_HALF_W + 1.0), z: p.z + nz * side * (SLOPE_HALF_W + 1.0), baseY: G, height: 4.2 });
  }
  // 坂道を横切るストリングライト（頭上を金の粒が流れる）
  for (const s of [8.5, 18, 27.5, 35.5]) {
    const p = pointAtS(SLOPE_POINTS, s);
    const nx = -p.tz;
    const nz = p.tx;
    const halfW = SLOPE_HALF_W + 1.4;
    const y0 = slopeY(s, slopeLen) + 6.0;
    for (let k = 0; k <= 20; k++) {
      const t = k / 20;
      const lateral = (t - 0.5) * 2 * halfW;
      ctx.addGold(p.x + nx * lateral, y0 - Math.sin(t * Math.PI) * 1.3, p.z + nz * lateral);
      if (k % 5 === 0) ctx.addSparkle(p.x + nx * lateral, y0 - Math.sin(t * Math.PI) * 1.3, p.z + nz * lateral);
    }
  }
  // 坂道を照らす暖色ライト（上部・中間・下部）
  {
    const sp = pointAtS(SLOPE_POINTS, slopeLen * 0.5);
    const sl = new THREE.PointLight('#ffd39c', 340, 46, 1.45);
    sl.position.set(sp.x, G + 2.0, sp.z);
    scene.add(sl);
    ctx.addPointLight(sl, 330, 230);
    const sTop = pointAtS(SLOPE_POINTS, 7.5);
    const slTop = new THREE.PointLight('#ffd8a8', 165, 32, 1.54);
    slTop.position.set(sTop.x, G + 3.6, sTop.z);
    scene.add(slTop);
    ctx.addPointLight(slTop, 165, 115);
    const sBot = pointAtS(SLOPE_POINTS, slopeLen * 0.86);
    const slBot = new THREE.PointLight('#ffe0b6', 125, 28, 1.56);
    slBot.position.set(sBot.x, G - 0.2, sBot.z);
    scene.add(slBot);
    ctx.addPointLight(slBot, 160, 110);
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
