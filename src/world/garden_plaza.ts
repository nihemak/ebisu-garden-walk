import * as THREE from 'three';
import type { WorldContext } from './context';
import {
  addBox,
  addInstances,
  addPlane,
  addPyramidRoof,
  addRibbon,
  addSign,
  offsetPoints,
  type InstanceItem,
} from './helpers';
import {
  BRICK_END,
  CENTER,
  CENTER_PLAZA_BLDG,
  CHATEAU,
  CHATEAU_PLAZA,
  GARDEN_HALL,
  GLASS_SQUARE,
  LOBBY,
  MUSEUM,
  PLATANUS_HALF_W,
  PLATANUS_POINTS,
  PODIUM,
  RAMP,
  TOWER,
  WESTIN,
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

function samplePathAt(points: { x: number; z: number }[], s: number): PathSample {
  let remaining = s;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const last = i === points.length - 2;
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

function addGableRoofs(
  scene: THREE.Object3D,
  material: THREE.Material,
  blocks: { cx: number; cz: number; w: number; d: number; eaveY: number; rise: number }[],
  name = 'gable-roofs',
): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]): void => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c);
    indices.push(base, base + 1, base + 2);
  };
  for (const b of blocks) {
    const x0 = b.cx - b.w / 2;
    const x1 = b.cx + b.w / 2;
    const z0 = b.cz - b.d / 2;
    const z1 = b.cz + b.d / 2;
    const ey = b.eaveY;
    const ry = b.eaveY + b.rise;
    const frontL: [number, number, number] = [x0, ey, z0];
    const frontR: [number, number, number] = [x1, ey, z0];
    const backL: [number, number, number] = [x0, ey, z1];
    const backR: [number, number, number] = [x1, ey, z1];
    const ridgeL: [number, number, number] = [x0, ry, b.cz];
    const ridgeR: [number, number, number] = [x1, ry, b.cz];
    // 北側の屋根（表）と南側の屋根
    pushTri(frontL, ridgeL, ridgeR);
    pushTri(frontL, ridgeR, frontR);
    pushTri(backL, backR, ridgeR);
    pushTri(backL, ridgeR, ridgeL);
    // 妻壁（両端の三角形）
    pushTri(frontL, backL, ridgeL);
    pushTri(frontR, ridgeR, backR);
    void positions;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = material.clone();
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  scene.add(mesh);
  return mesh;
}

/** Zone F3〜G: センター広場・タワー・ロビー・プラタナス通り・各施設・背景 */
export function buildGardenPlaza(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(4404);

  // ============================================================
  // センター広場（B1 相当・外周の擁壁と手すり）
  // ============================================================
  const cx = (CENTER.xMin + CENTER.xMax) / 2;
  const cz = (CENTER.zMin + CENTER.zMax) / 2;
  const cw = CENTER.xMax - CENTER.xMin;
  const cd = CENTER.zMax - CENTER.zMin;
  const cFloorMat = createPlaneMat(tex.stonePaving, cw / 4, cd / 4, { roughness: 0.8 });
  addPlane(scene, cFloorMat, cw, cd, cx, CENTER.y + 0.01, cz, 0, -Math.PI / 2, 'center-plaza-floor');

  // 外周の擁壁（北・西の一部・東の一部）と手すり
  const addRetainingWall = (
    bx: number,
    bz: number,
    sx: number,
    sz: number,
    y0: number,
    y1: number,
    tag: string,
    collide = true,
  ): void => {
    addBox(scene, { material: mats.stone, cx: bx, cz: bz, sx, sz, y0, y1, name: tag });
    if (collide) collision.addBoxCenter(bx, bz, sx, sz, tag);
  };
  // 北辺（z = 556）
  addRetainingWall(cx, CENTER.zMin, cw + 0.8, 0.8, CENTER.y, 0.9, 'center-wall-n');
  // 西辺（x = 354）: 坂道の開口 z 558.4..565.6 を空ける
  addRetainingWall(CENTER.xMin, 557.2, 0.8, 2.4, CENTER.y, 0.9, 'center-wall-w1');
  addRetainingWall(CENTER.xMin, 581.8, 0.8, 32.4, CENTER.y, 0.9, 'center-wall-w2');
  // 東辺（x = 412）: スロープの開口 z 571..577 を空ける
  addRetainingWall(CENTER.xMax, 563.5, 0.8, 15.0, CENTER.y, 0.9, 'center-wall-e1');
  addRetainingWall(CENTER.xMax, 587.5, 0.8, 21.0, CENTER.y, 0.9, 'center-wall-e2');
  // 坂道の両脇の端部を擁壁の端に接続する（隙間を塞ぐ）
  collision.addWall(CENTER.xMin, 558.4, 356.4, 558.4, 'center-seal-w1');
  collision.addWall(CENTER.xMin, 565.6, 351.6, 565.6, 'center-seal-w2');
  collision.addWall(CENTER.xMax, 571, 434, 571, 'center-seal-e1');
  collision.addWall(CENTER.xMax, 577, 434, 577, 'center-seal-e2');
  // 天端の手すり（インスタンス）
  const railRailItems: InstanceItem[] = [];
  const railPostItems: InstanceItem[] = [];
  const addRailTop = (x1: number, z1: number, x2: number, z2: number): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rotY = -Math.atan2(dz, dx);
    railRailItems.push({ x: (x1 + x2) / 2, y: 1.02, z: (z1 + z2) / 2, sx: len, sy: 0.07, sz: 0.07, rotY });
    const n = Math.max(1, Math.round(len / 2.4));
    for (let i = 0; i <= n; i++) {
      railPostItems.push({ x: x1 + (dx * i) / n, y: 0.95, z: z1 + (dz * i) / n, sx: 0.05, sy: 0.22, sz: 0.05 });
    }
  };
  addRailTop(CENTER.xMin, CENTER.zMin, CENTER.xMax, CENTER.zMin);
  addRailTop(CENTER.xMin, CENTER.zMin, CENTER.xMin, 558.4);
  addRailTop(CENTER.xMin, 565.6, CENTER.xMin, CENTER.zMax);
  addRailTop(CENTER.xMax, CENTER.zMin, CENTER.xMax, 571);
  addRailTop(CENTER.xMax, 577, CENTER.xMax, CENTER.zMax);
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, railRailItems, 'center-plaza-rails');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, railPostItems, 'center-plaza-rail-posts');

  // ---------- 大屋根（ガラスのアーチ・ヴォールト） ----------
  const archZ0 = CENTER.zMin - 8;
  const archZ1 = CENTER.zMax + 10;
  const archLen = archZ1 - archZ0;
  const archCx = cx;
  const archCz = (archZ0 + archZ1) / 2;
  const halfSpanX = cw / 2 + 6; // 35m
  const springY = 0.3;
  const archH = 15.5;
  const nTheta = 32;
  const nZ = 12;
  {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let iz = 0; iz <= nZ; iz++) {
      const z = archZ0 + (archLen * iz) / nZ;
      for (let it = 0; it <= nTheta; it++) {
        const th = (it / nTheta) * Math.PI;
        const x = archCx + halfSpanX * Math.cos(th);
        const y = springY + archH * Math.sin(th);
        pos.push(x, y, z);
        uv.push(it / nTheta, iz / nZ);
      }
    }
    for (let iz = 0; iz < nZ; iz++) {
      for (let it = 0; it < nTheta; it++) {
        const a = iz * (nTheta + 1) + it;
        const b = a + 1;
        const c = a + (nTheta + 1);
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const glass = new THREE.Mesh(geo, mats.glassRoof);
    glass.name = 'center-canopy-glass';
    scene.add(glass);
  }
  // アーチの骨組み（チューブをインスタンス配置）
  {
    const curvePts: THREE.Vector3[] = [];
    for (let it = 0; it <= 36; it++) {
      const th = (it / 36) * Math.PI;
      curvePts.push(new THREE.Vector3(archCx + halfSpanX * Math.cos(th), springY + archH * Math.sin(th), archCz));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.34, 6, false);
    const ribItems: InstanceItem[] = [];
    const ribCount = 13;
    for (let i = 0; i < ribCount; i++) {
      const z = archZ0 + (archLen * i) / (ribCount - 1);
      ribItems.push({ x: 0, y: 0, z: z - archCz, sx: 1, sy: 1, sz: 1 });
    }
    // TubeGeometry は archCz 中心で作ったので、インスタンスの z オフセットで配置
    const canopyRibMat = new THREE.MeshStandardMaterial({ color: '#66798f', roughness: 0.4, metalness: 0.55, emissive: '#2f4a66', emissiveIntensity: 0.9 });
    const ribs = addInstances(scene, tubeGeo, canopyRibMat, ribItems, 'center-canopy-ribs');
    if (ribs) ribs.position.set(0, 0, archCz);
  }
  // 母屋（z 方向の細い梁）とアーチに沿った電飾
  const purlinItems: InstanceItem[] = [];
  const purlinAngles: number[] = [];
  for (let k = 1; k <= 13; k++) purlinAngles.push((k / 14) * Math.PI);
  for (const th of purlinAngles) {
    const x = archCx + halfSpanX * Math.cos(th);
    const y = springY + archH * Math.sin(th);
    purlinItems.push({ x, y, z: archCz, sx: 0.12, sy: 0.12, sz: archLen });
  }
  const canopyPurlinMat = new THREE.MeshStandardMaterial({ color: '#63758b', roughness: 0.45, metalness: 0.5, emissive: '#2a4360', emissiveIntensity: 0.85 });
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), canopyPurlinMat, purlinItems, 'center-canopy-purlins');
  for (let i = 0; i < 13; i++) {
    const z = archZ0 + (archLen * i) / 12;
    for (let it = 1; it <= 32; it += 1) {
      const th = (it / 33) * Math.PI;
      const px = archCx + (halfSpanX - 0.4) * Math.cos(th);
      const py = springY + (archH - 0.4) * Math.sin(th);
      ctx.addGold(px, py, z);
      if (it % 4 === 0 && i % 2 === 0) ctx.addSparkle(px, py, z);
    }
  }
  // 大屋根から吊るすペンダント（暖色の球とロッド）
  {
    const pendantItems: InstanceItem[] = [];
    const rodItems: InstanceItem[] = [];
    const hangPositions = [
      [366, 566],
      [383, 565],
      [400, 567],
      [366, 590],
      [383, 592],
      [400, 590],
    ] as const;
    for (const [hx, hz] of hangPositions) {
      pendantItems.push({ x: hx, y: 11.4, z: hz, sx: 0.46, sy: 0.5, sz: 0.46 });
      rodItems.push({ x: hx, y: 13.4, z: hz, sx: 0.035, sy: 3.7, sz: 0.035 });
      ctx.addSparkle(hx, 11.3, hz);
      ctx.addGold(hx, 10.9, hz);
    }
    addInstances(scene, new THREE.SphereGeometry(1, 12, 8), mats.glowSoft, pendantItems, 'center-canopy-pendants');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mats.metalDark, rodItems, 'center-canopy-pendant-rods');
  }
  // 大屋根の下を渡るストリングライト（広場に降る光のカーテン）
  {
    const addPlazaStrand = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, sag: number, count = 22): void => {
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        ctx.addGold(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag, z1 + (z2 - z1) * t);
        if (i % 5 === 0) ctx.addSparkle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag, z1 + (z2 - z1) * t);
      }
    };
    for (const z of [560, 568, 586, 594]) addPlazaStrand(357, 7.0, z, 409, 7.0, z, 0.55);
    for (const x of [365, 383, 401]) addPlazaStrand(x, 8.0, 558, x, 8.0, 596, 0.5);
  }
  // 両端のアーチに沿った暖色のコーブ（足元付近のライン）
  for (let iz = 0; iz <= 1; iz++) {
    const z = iz === 0 ? archZ0 : archZ1;
    for (let i = 0; i <= 30; i++) {
      const t = i / 30;
      ctx.addSparkle(archCx + (t - 0.5) * 2 * halfSpanX * 0.98, 0.55, z);
    }
  }

  // ---------- バカラ・エターナル・ライツのシャンデリアとガラスケース ----------
  const scX = 386;
  const scZ = 576;
  const caseHalf = 3.0;
  const caseBottom = CENTER.y;
  const caseTop = CENTER.y + 10;
  // 台座
  addBox(scene, { material: mats.stoneDark, cx: scX, cz: scZ, sx: 6.4, sz: 6.4, y0: caseBottom, y1: caseBottom + 0.35 });
  // ガラスケース（ガラス面）
  addBox(scene, { material: mats.glassTint, cx: scX, cz: scZ, sx: caseHalf * 2 - 0.08, sz: caseHalf * 2 - 0.08, y0: caseBottom + 0.35, y1: caseTop - 0.1, name: 'baccarat-case-glass' });
  // フレーム（12 本の柱・梁）
  const frameItems: InstanceItem[] = [];
  const frameH = caseTop - (caseBottom + 0.35);
  const frameY = (caseBottom + caseTop) / 2 + 0.12;
  for (const dx of [-caseHalf, caseHalf]) {
    for (const dz of [-caseHalf, caseHalf]) {
      frameItems.push({ x: scX + dx, y: frameY, z: scZ + dz, sx: 0.16, sy: frameH, sz: 0.16 });
    }
  }
  for (const y of [caseBottom + 0.35, caseTop - 0.1]) {
    for (const dz of [-caseHalf, caseHalf]) {
      frameItems.push({ x: scX, y, z: scZ + dz, sx: caseHalf * 2, sy: 0.16, sz: 0.16 });
    }
    for (const dx of [-caseHalf, caseHalf]) {
      frameItems.push({ x: scX + dx, y, z: scZ, sx: 0.16, sy: 0.16, sz: caseHalf * 2 });
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, frameItems, 'baccarat-case-frame');
  // ケースの屋根のガラス
  addBox(scene, { material: mats.glassRoof, cx: scX, cz: scZ, sx: caseHalf * 2, sz: caseHalf * 2, y0: caseTop - 0.08, y1: caseTop, name: 'baccarat-case-top' });
  collision.addBoxCenter(scX, scZ, 6.4, 6.4, 'baccarat-case');

  // シャンデリア本体（高さ約 5m・幅約 3m）
  const chTop = 5.55;
  const chBottom = 0.55;
  const chCenter = (chTop + chBottom) / 2;
  // ステム
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, chTop - chBottom, 10), mats.metalBrass);
  stem.position.set(scX, chCenter, scZ);
  scene.add(stem);
  // 中央の光の房
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff2d2' }));
  core.position.set(scX, 3.1, scZ);
  scene.add(core);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe7b8', transparent: true, opacity: 0.16, depthWrite: false }));
  halo.position.set(scX, 3.1, scZ);
  scene.add(halo);
  // リング（インスタンス）
  const ringGeo = new THREE.TorusGeometry(1, 0.035, 6, 44);
  ringGeo.rotateX(Math.PI / 2);
  const tiers = [
    { y: 5.15, r: 0.85 },
    { y: 4.35, r: 1.1 },
    { y: 3.55, r: 1.32 },
    { y: 2.8, r: 1.46 },
    { y: 2.05, r: 1.3 },
    { y: 1.35, r: 0.95 },
    { y: 0.8, r: 0.55 },
  ];
  addInstances(
    scene,
    ringGeo,
    mats.metalBrass,
    tiers.map((t) => ({ x: scX, y: t.y, z: scZ, sx: t.r, sy: 1, sz: t.r })),
    'baccarat-chandelier-rings',
  );
  // クリスタル（約 700 個のオクタヘドロンをインスタンス描画）
  const crystalGeo = new THREE.OctahedronGeometry(1, 0);
  const crystalMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const crystalItems: InstanceItem[] = [];
  const crystalPalette = ['#fff8ea', '#ffe9bf', '#ffe1ad', '#fffdf5', '#f6d79e'];
  for (let ti = 0; ti < tiers.length; ti++) {
    const t = tiers[ti];
    const count = Math.round(14 + t.r * 12);
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ti * 0.4;
      const r = t.r + (rng.chance(0.35) ? rng.range(-0.12, 0.12) : 0);
      const px = scX + Math.cos(a) * r;
      const pz = scZ + Math.sin(a) * r;
      const size = rng.range(0.055, 0.13);
      crystalItems.push({ x: px, y: t.y - size * 0.6, z: pz, sx: size, sy: size * 1.7, sz: size, color: rng.pick(crystalPalette) });
      // 垂れ下がる房（同じ位置から下に 2〜3 個）
      const hangs = rng.int(1, 3);
      for (let h = 1; h <= hangs; h++) {
        crystalItems.push({
          x: px + rng.range(-0.05, 0.05),
          y: t.y - h * rng.range(0.18, 0.3) - size,
          z: pz + rng.range(-0.05, 0.05),
          sx: size * 0.85,
          sy: size * 1.45,
          sz: size * 0.85,
          color: rng.pick(crystalPalette),
        });
      }
      if (rng.chance(0.5)) ctx.addSparkle(px, t.y - rng.range(0.1, 0.9), pz);
      if (rng.chance(0.3)) ctx.addGold(px, t.y - rng.range(0.1, 0.8), pz);
    }
  }
  // スワッグ（リング間の垂れ飾り）
  for (let ti = 0; ti < tiers.length - 1; ti++) {
    const a = tiers[ti];
    const b = tiers[ti + 1];
    for (let k = 0; k < 18; k++) {
      const ang = (k / 18) * Math.PI * 2;
      const midR = (a.r + b.r) / 2;
      for (let s = 0; s < 3; s++) {
        const tt = (s + 0.5) / 3;
        const rr = midR * (0.85 + 0.15 * Math.sin(tt * Math.PI));
        const y = a.y + (b.y - a.y) * tt - 0.18 * Math.sin(tt * Math.PI);
        crystalItems.push({
          x: scX + Math.cos(ang) * rr,
          y,
          z: scZ + Math.sin(ang) * rr,
          sx: 0.055,
          sy: 0.1,
          sz: 0.055,
          color: '#fff3d8',
        });
      }
    }
  }
  addInstances(scene, crystalGeo, crystalMat, crystalItems, 'baccarat-chandelier-crystals');
  // ケース内の光の粒（多め）
  for (let i = 0; i < 420; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = rng.range(0.2, 2.3);
    const y = rng.range(0.8, 5.4);
    const px = scX + Math.cos(a) * r;
    const pz = scZ + Math.sin(a) * r;
    if (rng.chance(0.3)) ctx.addSparkle(px, y, pz);
    else ctx.addGold(px, y, pz);
  }
  // シャンデリアの点光源
  const chLight = new THREE.PointLight('#ffe6bf', 230, 75, 1.5);
  chLight.position.set(scX, 3.1, scZ);
  scene.add(chLight);
  ctx.addPointLight(chLight, 230, 170);
  const chFill = new THREE.PointLight('#ffd6a0', 20, 26, 2.0);
  chFill.position.set(scX - 3.5, -1.2, scZ - 2.0);
  scene.add(chFill);
  ctx.addPointLight(chFill, 20, 16);

  // センター広場の植栽（石のプランターに植えたイルミネーションの木）
  const potted = [
    { x: 360.5, z: 591.5 },
    { x: 405.5, z: 591.5 },
    { x: 405.5, z: 560.5 },
  ];
  for (let i = 0; i < potted.length; i++) {
    const p = potted[i];
    addBox(scene, { material: mats.stoneDark, cx: p.x, cz: p.z, sx: 2.0, sz: 2.0, y0: CENTER.y, y1: CENTER.y + 0.75, name: 'center-tree-planter' });
    addBox(scene, { material: mats.foliage, cx: p.x, cz: p.z, sx: 1.7, sz: 1.7, y0: CENTER.y + 0.75, y1: CENTER.y + 0.95 });
    collision.addBoxCenter(p.x, p.z, 2.0, 2.0, 'center-tree-planter');
    props.addTree({ x: p.x, z: p.z, baseY: CENTER.y + 0.8, height: 4.7, style: 'evergreen', lights: 95, seed: 7000 + i, leafScale: 0.88 });
  }
  // ベンチ・サイン・小店の灯り
  props.addBench(CENTER.xMin + 2.2, 576, Math.PI / 2, CENTER.y);
  props.addBench(CENTER.xMax - 2.2, 582, -Math.PI / 2, CENTER.y);
  addGardenSign(ctx, 'centerPlaza', 6.0, 1.45, cx + 20.5, 2.55, CENTER.zMax - 0.1, Math.PI);
  // センター広場のパーティション（南側・タワー基壇の店先）
  const shopKeys = ['aoi', 'lumi', 'pan', 'flower', 'wineShop', 'hinata'];
  for (let i = 0; i < shopKeys.length; i++) {
    const x = 363 + i * 8.2;
    addPlane(scene, mats[`shop_${shopKeys[i]}`], 7.2, 3.6, x, -1.4, CENTER.zMax - 0.06, Math.PI, 0, `center-shop-${shopKeys[i]}`);
    ctx.addSparkle(x, 0.4, CENTER.zMax - 0.4);
  }
  // タワー基壇の入口（B1 側の明かり）
  addPlane(scene, mats.glowWarm, 6.0, 3.6, 414.5, -1.6, CENTER.zMax - 0.05, Math.PI, 0, 'tower-base-entrance');
  addPlane(scene, mats.glassFacade, 8.0, 4.2, 422.5, -1.5, CENTER.zMax - 0.08, Math.PI, 0, 'tower-base-glass');

  // センター広場の外周の店先（西側・一部）
  addPlane(scene, mats.shop_kasa, 5.6, 2.8, CENTER.xMin + 0.55, -2.4, 578, Math.PI / 2, 0, 'center-west-shop');

  // センター広場の青白い補助灯（ガラス屋根の反射の気配）
  const cpCool = new THREE.PointLight('#cfe2ff', 15, 40, 2.0);
  cpCool.position.set(383, 9.5, 574);
  scene.add(cpCool);
  ctx.addPointLight(cpCool, 15, 12);

  void RAMP;
  void rng;
}
