import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addPyramidRoof, addRibbon, addWallRibbon, offsetPoints, type InstanceItem } from './helpers';
import {
  BRICK_END_POLY,
  CHATEAU,
  CHATEAU_PLAZA,
  CHATEAU_POLY,
  GARDEN_HALL,
  GARDEN_Y,
  MUSEUM,
  MUSEUM_POLY,
  PLATANUS_HALF_W,
  PLATANUS_POINTS,
  pointAtS,
  samplePlatanus,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign, createPlaneMat } from './garden_common';
import { addBlock, addLitWindows, addPavingPlane, addPolygonColliders, addPrism, makeFacadeMat, polyCenter, sharedMat, sharedPavingMat, sharedSnowMat } from './garden_util';
import { createRng } from './rng';

const G = GARDEN_Y;
const QUAY = { x: 0.70710678, z: 0.70710678 }; // 南東向き（建物の軸）
const NE = { x: 0.70710678, z: -0.70710678 }; // 北東向き（シャトーの正面法線）

/** 回転した矩形の 4 隅（world x,z） */
function rectCorners(cx: number, cz: number, sx: number, sz: number, rotY: number): Vec2[] {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const pts: Vec2[] = [];
  for (const [lx, lz] of [
    [-sx / 2, -sz / 2],
    [sx / 2, -sz / 2],
    [sx / 2, sz / 2],
    [-sx / 2, sz / 2],
  ]) {
    pts.push({ x: cx + lx * c + lz * s, z: cz - lx * s + lz * c });
  }
  return pts;
}

/** Zone F4〜F5: シャトー広場・シャトー・ガーデンホール・プラタナス通り・写真美術館・BRICK END */
export function buildGardenStreet(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(6606);

  // ============================================================
  // シャトー広場（明るい石畳の前庭）
  // ============================================================
  {
    const stoneMat = sharedPavingMat(tex.stonePaving, 'stoneIvory');
    // 3 つの面で坂道・外周フェンスに被らないよう分割（共有マテリアル + UV スケール）
    addPavingPlane(scene, stoneMat, 58, 36, 483, G + 0.03, 564, 58 / 4.8, 36 / 4.8, 'chateau-plaza-paving-a');
    addPavingPlane(scene, stoneMat, 49, 19, 478.5, G + 0.03, 591.5, 49 / 4.8, 19 / 4.8, 'chateau-plaza-paving-b');
    addPavingPlane(scene, stoneMat, 22, 25, 443, G + 0.03, 588.5, 22 / 4.8, 25 / 4.8, 'chateau-plaza-paving-c');
    // 中央の円形飾り（シャトー前のロータリー風）
    const ringMat = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.55, metalness: 0.25, emissive: '#3b250f', emissiveIntensity: 0.45 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.45, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(487, G + 0.042, 575);
    scene.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.1, 40), new THREE.MeshStandardMaterial({ color: '#d9c1a0', roughness: 0.5, emissive: '#6b563a', emissiveIntensity: 0.45 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(487, G + 0.041, 575);
    scene.add(disc);
    // 真鍮の星飾り
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addBox(scene, { material: mats.metalBrass, cx: 487 + Math.cos(a) * 1.7, cz: 575 + Math.sin(a) * 1.7, sx: 2.1, sy: 0.015, sz: 0.1, y0: G + 0.043, y1: G + 0.058, rotY: -a, name: 'chateau-medallion-ray' });
    }
    // マルシェ小屋（シャトー広場のクリスマスマーケット）
    const huts: [number, number, number, string][] = [
      [461.0, 561.5, Math.PI * 0.1, 'wineShop'],
      [505.5, 555.5, -0.25, 'mimosa'],
      [499.0, 585.5, -2.35, 'flower'],
    ];
    for (const [x, z, rotY, shopKey] of huts) {
      props.addHut(ctx, { x, z, rotY, shopKey, width: 3.0, depth: 2.4, height: 2.35, baseY: G, roofHeight: 1.15 });
    }
    // 並木・街灯・ベンチ・トピアリー
    props.addTree({ x: 513.5, z: 570.0, baseY: G, height: 7.4, style: 'evergreen', lights: 105, seed: 7101 });
    collision.addBoxCenter(513.5, 570.0, 1.0, 1.0, 'chateau-tree');
    props.addTree({ x: 459.5, z: 578.5, baseY: G, height: 6.6, style: 'evergreen', lights: 90, seed: 7102 });
    collision.addBoxCenter(459.5, 578.5, 1.0, 1.0, 'chateau-tree');
    props.addLamp({ x: 490.0, z: 557.5, baseY: G, height: 4.6 });
    props.addLamp({ x: 508.0, z: 573.0, baseY: G, height: 4.6 });
    props.addLamp({ x: 459.0, z: 570.0, baseY: G, height: 4.4 });
    props.addLamp({ x: 494.0, z: 594.5, baseY: G, height: 4.4 });
    props.addBench(478.0, 570.0, 1.25, G);
    props.addBench(495.0, 562.5, -0.4, G);
    props.addBench(455.0, 586.0, 0.3, G);
    props.addTopiary(470.0, 562.0, G, 1.9);
    props.addTopiary(506.5, 563.0, G, 1.8);
    props.addTopiary(500.5, 580.5, G, 1.9);
    // テラコッタの植木鉢（シャトー広場の彩り）
    {
      const potSpots: [number, number][] = [[469.0, 556.5], [510.0, 566.5], [496.0, 570.5], [457.5, 563.0]];
      const pots: InstanceItem[] = [];
      const shrubs: InstanceItem[] = [];
      for (const [x, z] of potSpots) {
        pots.push({ x, y: G + 0.28, z, sx: 0.38, sy: 0.56, sz: 0.38 });
        shrubs.push({ x, y: G + 0.82, z, sx: 0.44, sy: 0.42, sz: 0.44 });
        ctx.addSparkle(x, G + 0.9, z);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + 0.4;
          ctx.addGold(x + Math.cos(a) * 0.3, G + 0.96 + (k % 2) * 0.05, z + Math.sin(a) * 0.3);
        }
      }
      addInstances(scene, new THREE.CylinderGeometry(1, 0.78, 1, 12), mats.brick, pots, 'chateau-plaza-flower-pots');
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, shrubs, 'chateau-plaza-potted-shrubs');
    }
    // ストリングライト（シャトー正面からマルシェへ）
    const strand = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, sag: number, n = 22): void => {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = x1 + (x2 - x1) * t;
        const z = z1 + (z2 - z1) * t;
        const y = G + y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag;
        ctx.addGold(x, y, z);
        if (i % 5 === 0) ctx.addSparkle(x, y, z);
      }
    };
    strand(478.5, 9.8, 589.5, 490, 6.0, 558, 1.2);
    strand(481.5, 9.8, 586.5, 505, 6.0, 558, 1.2);
    strand(473.5, 9.8, 594.0, 461, 5.4, 572, 1.0);
    // 看板
    addGardenSign(ctx, 'chateauPlaza', 4.4, 1.1, 489.0, G + 2.6, 568.5, Math.PI * 0.12);
    // 雪だまりとランタン
    {
      const snowMat = sharedSnowMat();
      const snow: InstanceItem[] = [];
      for (let i = 0; i < 12; i++) {
        snow.push({ x: 456 + rng.range(0, 54), y: G + 0.1, z: 555 + rng.range(0, 40), sx: rng.range(0.7, 1.5), sy: rng.range(0.2, 0.4), sz: rng.range(0.6, 1.3), rotY: rng.range(0, 3) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowMat, snow, 'chateau-plaza-snow');
    }
    const pl1 = new THREE.PointLight('#ffd8aa', 340, 36, 1.45);
    pl1.position.set(495, G + 5.0, 568);
    scene.add(pl1);
    ctx.addPointLight(pl1, 340, 240);
  }

  // ============================================================
  // シャトーレストラン（OSM way 343173484 を踏襲したフランス風シャトー）
  // ============================================================
  {
    const chateauRot = -Math.PI / 4;
    const cx = 472.0;
    const cz = 600.0;
    const bigW = 24.0;
    const bigD = 14.0;
    const stone = sharedMat('chateauStone', () => {
      const t = tex.chateauWall.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 2.4);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, color: '#fff0d6', roughness: 0.8, emissive: '#7a5a34', emissiveIntensity: 0.55 });
    }) as THREE.MeshStandardMaterial;
    // 本体（3 階建て相当）
    addBlock(scene, { cx, cz, sx: bigW, sz: bigD, y0: G, y1: G + 11.6, rotY: chateauRot, material: stone, name: 'chateau-main' });
    // 基壇とコーニス（少し大きめの石帯）
    addBlock(scene, { cx, cz, sx: bigW + 0.7, sz: bigD + 0.7, y0: G, y1: G + 1.0, rotY: chateauRot, material: mats.creamStone, name: 'chateau-plinth' });
    addBlock(scene, { cx, cz, sx: bigW + 0.6, sz: bigD + 0.6, y0: G + 5.35, y1: G + 5.65, rotY: chateauRot, material: mats.creamStone, name: 'chateau-stringcourse-1' });
    addBlock(scene, { cx, cz, sx: bigW + 0.9, sz: bigD + 0.9, y0: G + 11.25, y1: G + 11.85, rotY: chateauRot, material: mats.creamStone, name: 'chateau-cornice' });
    // マンサード屋根（スレート）と棟飾り
    addBlock(scene, { cx, cz, sx: bigW - 1.6, sz: bigD - 1.6, y0: G + 11.85, y1: G + 15.2, rotY: chateauRot, material: mats.roofSlate, name: 'chateau-mansard-roof' });
    addBlock(scene, { cx, cz, sx: bigW - 5.0, sz: bigD - 5.0, y0: G + 15.2, y1: G + 15.75, rotY: chateauRot, material: mats.roofSlate, name: 'chateau-roof-ridge' });
    // 正面の張り出し（アヴァンコール）と入口
    const frontFace = { x: cx + NE.x * (bigD / 2), z: cz + NE.z * (bigD / 2) };
    const pav = { x: frontFace.x + NE.x * 1.1, z: frontFace.z + NE.z * 1.1 };
    const pavW = 8.8;
    const pavD = 3.8;
    addBlock(scene, { cx: pav.x, cz: pav.z, sx: pavW, sz: pavD, y0: G, y1: G + 13.6, rotY: chateauRot, material: stone, name: 'chateau-frontispiece' });
    addBlock(scene, { cx: pav.x, cz: pav.z, sx: pavW + 0.7, sz: pavD + 0.7, y0: G + 13.25, y1: G + 13.9, rotY: chateauRot, material: mats.creamStone, name: 'chateau-frontispiece-cornice' });
    addPyramidRoof(scene, mats.roofSlate, pav.x, pav.z, pavW / 2 + 0.7, pavD / 2 + 0.9, G + 13.9, 3.2, chateauRot, 'chateau-frontispiece-roof');
    // 正面の三角ペディメント風の浮き彫り（前面の中央）
    {
      const face = { x: pav.x + NE.x * (pavD / 2 + 0.06), z: pav.z + NE.z * (pavD / 2 + 0.06) };
      const rotYFace = Math.atan2(NE.x, NE.z);
      // 入口の大きなアーチ戸（発光するガラス戸）
      addPlane(scene, mats.glowWarm, 2.6, 4.2, face.x, G + 2.4, face.z, rotYFace, 0, 'chateau-entrance-door');
      addPlane(scene, mats.woodDark, 3.4, 4.6, face.x - NE.x * 0.02, G + 2.55, face.z - NE.z * 0.02, rotYFace, 0, 'chateau-entrance-frame');
      addPlane(scene, mats.glowWarm, 2.6, 4.0, face.x + NE.x * 0.02, G + 2.4, face.z + NE.z * 0.02, rotYFace, 0, 'chateau-entrance-door-glass');
      // 入口の両脇の窓（1 階）
      for (const along of [-3.0, 3.0]) {
        const wx = face.x + QUAY.x * along + NE.x * 0.02;
        const wz = face.z + QUAY.z * along + NE.z * 0.02;
        addPlane(scene, mats.glowWarm, 1.35, 2.7, wx, G + 2.5, wz, rotYFace, 0, 'chateau-front-window-1f');
        addPlane(scene, mats.glowSoft, 1.35, 2.3, wx, G + 7.4, wz, rotYFace, 0, 'chateau-front-window-2f');
        addPlane(scene, mats.glowWarm, 1.2, 1.9, wx, G + 10.6, wz, rotYFace, 0, 'chateau-front-window-3f');
      }
      // 2 階・3 階の中央窓
      addPlane(scene, mats.glowSoft, 1.6, 2.6, face.x, G + 7.4, face.z + 0.01, rotYFace, 0, 'chateau-front-window-2f-c');
      addPlane(scene, mats.glowWarm, 1.4, 2.0, face.x, G + 10.6, face.z + 0.01, rotYFace, 0, 'chateau-front-window-3f-c');
      // 窓の格子（縦桟、真鍮ではなく石の細枠）
      for (const along of [-3.0, 0, 3.0]) {
        addBox(scene, { material: mats.creamStone, cx: face.x + QUAY.x * along + NE.x * 0.07, cz: face.z + QUAY.z * along + NE.z * 0.07, sx: 0.14, sy: 7.6, sz: 0.14, y0: G + 1.2, y1: G + 8.8, rotY: chateauRot, name: 'chateau-window-mullion' });
      }
      // サイン
      addGardenSign(ctx, 'chateau', 5.2, 1.3, face.x + NE.x * 0.22, G + 12.2, face.z + NE.z * 0.22, rotYFace);
      // 入口の両脇のランタン（暖色）
      for (const along of [-2.6, 2.6]) {
        const lx = face.x + QUAY.x * along + NE.x * 0.45;
        const lz = face.z + QUAY.z * along + NE.z * 0.45;
        addBox(scene, { material: mats.metalDark, cx: lx, cz: lz, sx: 0.1, sz: 0.1, y0: G + 2.4, y1: G + 4.3 });
        addBox(scene, { material: mats.glowSoft, cx: lx, cz: lz, sx: 0.36, sy: 0.46, sz: 0.36, y0: G + 4.3, y1: G + 4.76 });
        ctx.addSparkle(lx, G + 4.55, lz);
      }
      // 正面屋根のドーミエール窓（3 つ）
      for (const along of [-6.0, 0, 6.0]) {
        const dxr = cx + QUAY.x * along + NE.x * (bigD / 2 - 0.2);
        const dzr = cz + QUAY.z * along + NE.z * (bigD / 2 - 0.2);
        addBlock(scene, { cx: dxr, cz: dzr, sx: 2.2, sz: 1.6, y0: G + 12.2, y1: G + 14.0, rotY: chateauRot, material: mats.creamStone, name: 'chateau-dormer' });
        addPlane(scene, mats.glowWarm, 1.3, 1.4, dxr + NE.x * 0.86, G + 13.2, dzr + NE.z * 0.86, rotYFace, 0, 'chateau-dormer-window');
      }
    }
    // 側面（南東・北西）の窓（2 階・3 階）
    for (const sx of [-1, 1]) {
      const sideC = { x: cx + QUAY.x * sx * 0.0 + QUAY.x * 0, z: cz };
      void sideC;
      // 長辺（南東面: +u 方向の端）は正面と平行なので、ここでは両端の短辺に窓を並べる
      const endFace = { x: cx + QUAY.x * sx * (bigW / 2 + 0.05), z: cz + QUAY.z * sx * (bigW / 2 + 0.05) };
      // 短辺の外向き法線 = ±u
      const nx = QUAY.x * sx;
      const nz = QUAY.z * sx;
      const rotY = Math.atan2(nx, nz);
      for (const along of [-3.6, 0, 3.6]) {
        const wx = endFace.x + NE.x * along;
        const wz = endFace.z + NE.z * along;
        addPlane(scene, mats.glowWarm, 1.35, 2.5, wx, G + 7.0, wz, rotY, 0, 'chateau-side-window');
        addPlane(scene, mats.glowSoft, 1.2, 1.8, wx, G + 10.0, wz, rotY, 0, 'chateau-side-window-upper');
      }
    }
    // 円塔（トゥレル）2 基（正面の両端）
    const turrets = [
      { x: cx - QUAY.x * 11.2 + NE.x * 5.8, z: cz - QUAY.z * 11.2 + NE.z * 5.8 },
      { x: cx + QUAY.x * 11.2 + NE.x * 5.8, z: cz + QUAY.z * 11.2 + NE.z * 5.8 },
    ];
    for (const [i, t] of turrets.entries()) {
      addBlock(scene, { cx: t.x, cz: t.z, sx: 4.8, sz: 4.8, y0: G, y1: G + 1.2, material: mats.creamStone, name: 'chateau-turret-plinth' });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.3, 15.2, 20), stone);
      drum.position.set(t.x, G + 1.2 + 7.6, t.z);
      drum.name = 'chateau-turret';
      scene.add(drum);
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.35, 20), mats.creamStone);
      belt.position.set(t.x, G + 14.5, t.z);
      scene.add(belt);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.7, 6.6, 20), mats.roofSlate);
      cone.position.set(t.x, G + 16.4 + 3.3, t.z);
      cone.name = 'chateau-turret-roof';
      scene.add(cone);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mats.glowGold);
      fin.position.set(t.x, G + 23.1, t.z);
      scene.add(fin);
      ctx.addSparkle(t.x, G + 23.1, t.z);
      // 円塔の細い窓（灯り）
      const mode = i === 0 ? 1 : -1;
      for (const hy of [G + 7.2, G + 11.2]) {
        const a = Math.atan2(NE.z * mode, NE.x * mode) + 0.3;
        addPlane(scene, mats.glowWarm, 0.8, 2.0, t.x + Math.sin(a + Math.PI / 2) * 2.25, hy, t.z + Math.cos(a + Math.PI / 2) * 2.25, a + Math.PI / 2, 0, 'chateau-turret-window');
      }
      collision.addBoxCenter(t.x, t.z, 4.4, 4.4, 'chateau-turret');
    }
    // 当たり判定（本体・正面張り出し・円塔。地面から見たシルエットに沿った多角形）
    addPolygonColliders(collision, rectCorners(cx, cz, bigW + 0.3, bigD + 0.3, chateauRot), 'chateau-main');
    addPolygonColliders(collision, rectCorners(pav.x, pav.z, pavW + 0.2, pavD + 0.2, chateauRot), 'chateau-front');
    // 入口前の生け垣（左右に低い箱庭）
    for (const sgn of [-1, 1]) {
      const hx = pav.x + QUAY.x * sgn * 7.6 + NE.x * 3.6;
      const hz = pav.z + QUAY.z * sgn * 7.6 + NE.z * 3.6;
      addBox(scene, { material: mats.foliageLit, cx: hx, cz: hz, sx: 4.4, sy: 0.9, sz: 1.0, y0: G + 0.3, y1: G + 1.2, rotY: chateauRot, name: 'chateau-parterre-hedge' });
      addBox(scene, { material: mats.stoneLight, cx: hx, cz: hz, sx: 4.7, sy: 0.32, sz: 1.3, y0: G, y1: G + 0.32, rotY: chateauRot, name: 'chateau-parterre-box' });
      collision.addBoxCenter(hx, hz, 4.7, 1.3, 'chateau-parterre');
    }
    // シャトー前の照明（暖色）
    const cl = new THREE.PointLight('#ffd4a2', 520, 36, 1.4);
    cl.position.set(pav.x + NE.x * 2.5, G + 5.2, pav.z + NE.z * 2.5);
    scene.add(cl);
    ctx.addPointLight(cl, 520, 365);
    // 未使用の抑制
    void CHATEAU;
    void CHATEAU_POLY;
    void CHATEAU_PLAZA;
  }

  // ============================================================
  // ザ・ガーデンホール／ルーム（タワー基壇の南側に連なる低層ホール棟）
  // ============================================================
  {
    const hallRot = GARDEN_HALL.rotY;
    const hallPoly = rectCorners(GARDEN_HALL.cx, GARDEN_HALL.cz, GARDEN_HALL.sx, GARDEN_HALL.sz, hallRot);
    // 基壇屋上から立ち上がるホールの上層（ピンク系の石と大きな窓）
    const side = makeFacadeMat(tex.hallFacade, { tint: '#ffe8d8' });
    (side.map as THREE.Texture).repeat.set(1.4, 1.0);
    addPrism(scene, { pts: hallPoly, y0: G + 22.0, y1: G + 28.2, side, top: mats.roofDark, uScale: 22, name: 'garden-hall-upper' });
    addPyramidRoof(scene, mats.roofSlate, GARDEN_HALL.cx, GARDEN_HALL.cz, GARDEN_HALL.sx / 2 + 1.2, GARDEN_HALL.sz / 2 + 1.2, G + 28.2, 3.2, hallRot, 'garden-hall-roof');
    addGardenSign(ctx, 'gardenHall', 5.6, 1.4, GARDEN_HALL.cx + NE.x * (GARDEN_HALL.sz / 2 + 0.3) + QUAY.x * 2.0, G + 26.2, GARDEN_HALL.cz + NE.z * (GARDEN_HALL.sz / 2 + 0.3) + QUAY.z * 2.0, Math.atan2(NE.x, NE.z));
    // 基壇の地上部分にホールの入口と大きなアーチ窓を設ける（南東の外壁に沿って）
    // 外周辺: (442.5,609.5) → (394.5,656.0) の南東向きの壁（法線は南東）
    const a = { x: 437.0, z: 615.5 };
    const b = { x: 403.0, z: 648.0 };
    const n = { x: 0.72, z: 0.69 };
    addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 2.9, height: 4.4, count: 5, material: mats.glowWarm, margin: 1.0, offset: 0.15, aspect: 1.25, name: 'garden-hall-lower-window' });
    addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 8.4, height: 3.0, count: 5, material: mats.glowSoft, margin: 1.0, offset: 0.15, aspect: 1.1, name: 'garden-hall-lower-window-upper' });
    addGardenSign(ctx, 'gardenHall', 5.2, 1.3, 420.0 + n.x * 0.45, G + 7.0, 631.5 + n.z * 0.45, Math.atan2(n.x, n.z));
    // 入口の庇（キャノピー）とボールド電飾
    {
      const mid = { x: 420.0 + n.x * 1.2, z: 631.5 + n.z * 1.2 };
      const dz = b.z - a.z;
      const dx = b.x - a.x;
      const len = Math.hypot(dx, dz);
      const rot = -Math.atan2(dz, dx);
      addBox(scene, { material: mats.creamStone, cx: mid.x, cz: mid.z, sx: len * 0.62, sy: 0.22, sz: 2.4, y0: G + 5.1, y1: G + 5.32, rotY: rot, name: 'garden-hall-canopy' });
      addBox(scene, { material: mats.glowWarm, cx: mid.x + n.x * 0.2, cz: mid.z + n.z * 0.2, sx: len * 0.6, sy: 0.06, sz: 0.18, y0: G + 5.02, y1: G + 5.08, rotY: rot, name: 'garden-hall-canopy-light' });
      for (let i = 0; i <= 16; i++) {
        const t = (i / 16 - 0.5) * len * 0.6;
        ctx.addGold(mid.x + (dx / len) * t + n.x * 1.15, G + 5.04, mid.z + (dz / len) * t + n.z * 1.15);
      }
    }
    const hl = new THREE.PointLight('#ffd7ae', 480, 38, 1.4);
    hl.position.set(422.0 + n.x * 2.4, G + 4.8, 630.0 + n.z * 2.4);
    scene.add(hl);
    ctx.addPointLight(hl, 480, 335);
  }

  // ============================================================
  // プラタナス通り（くすのき通りから南西へカーブする並木道）
  // ============================================================
  {
    const roadMat = new THREE.MeshStandardMaterial({ color: '#343a44', roughness: 0.9, emissive: '#272b33', emissiveIntensity: 0.45 });
    addRibbon(scene, { material: roadMat, points: PLATANUS_POINTS, halfW: PLATANUS_HALF_W, y: () => G - 0.36, vScale: 4, name: 'platanus-road' });
    // 中央の破線風ライン
    addRibbon(scene, { material: new THREE.MeshStandardMaterial({ color: '#d9d0bc', roughness: 0.9, emissive: '#4a4436', emissiveIntensity: 0.35 }), points: PLATANUS_POINTS, halfW: 0.08, y: () => G - 0.345, vScale: 3, name: 'platanus-center-line' });
    // 両側の歩道と縁石
    for (const off of [PLATANUS_HALF_W + 1.35, -(PLATANUS_HALF_W + 1.35)]) {
      addRibbon(scene, { material: createPlaneMat(tex.stonePaving, 1, 1, { roughness: 0.84 }), points: offsetPoints(PLATANUS_POINTS, off), halfW: 1.35, y: () => G - 0.05, vScale: 2.4, uvAcross: 1.2, name: 'platanus-sidewalk' });
      addRibbon(scene, { material: mats.stoneLight, points: offsetPoints(PLATANUS_POINTS, off + (off > 0 ? -1.3 : 1.3)), halfW: 0.12, y: () => G - 0.02, vScale: 4, name: 'platanus-curb' });
    }
    // 横断歩道（シャトー広場前と美術館前）
    const addCrossing = (zTarget: number): void => {
      // プラタナス通り上で z が zTarget に最も近い点を探す
      let best = { x: 0, z: 0, tx: 0, tz: 1 };
      let bd = Infinity;
      for (let s = 0; s < 400; s += 0.5) {
        const p = pointAtS(PLATANUS_POINTS, s);
        const d = Math.abs(p.z - zTarget);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      const px = best.tx;
      const pz = best.tz;
      const nx = -pz;
      const nz = px;
      const barRot = -Math.atan2(pz, px);
      for (let i = -3; i <= 3; i++) {
        const off = i * 1.05;
        const bx = best.x + nx * off;
        const bz = best.z + nz * off;
        addBox(scene, { material: mats.stoneLight, cx: bx, cz: bz, sx: 2.6, sy: 0.03, sz: 0.55, y0: G - 0.35, y1: G - 0.33, rotY: barRot + Math.PI / 2, name: 'platanus-crossing' });
      }
    };
    addCrossing(581);
    addCrossing(636);

    // 並木（西側は歩行エリアの縁、東側はホテル・テラス前の歩道）
    const treeDefs: { x: number; z: number; side: 1 | -1; seed: number }[] = [];
    // プラタナス通り中心線に沿って、west(+5.0) と east(-5.0) に交互に配置
    let acc = 0;
    const lens: number[] = [];
    for (let i = 0; i < PLATANUS_POINTS.length - 1; i++) {
      const l = Math.hypot(PLATANUS_POINTS[i + 1].x - PLATANUS_POINTS[i].x, PLATANUS_POINTS[i + 1].z - PLATANUS_POINTS[i].z);
      lens.push(l);
    }
    const totalLen = lens.reduce((s, v) => s + v, 0);
    const pointAt = (s: number): { x: number; z: number; tx: number; tz: number } => pointAtS(PLATANUS_POINTS, s);
    for (let s = 105; s < totalLen - 12; s += 13.5) {
      const p = pointAt(s);
      const nx = -p.tz;
      const nz = p.tx;
      // west side (+n) と east side (-n)
      for (const side of [1, -1] as const) {
        const d = side * (PLATANUS_HALF_W + 0.85);
        treeDefs.push({ x: p.x + nx * d, z: p.z + nz * d, side, seed: 8100 + Math.round(s) * 2 + (side > 0 ? 1 : 0) });
      }
      acc += 1;
    }
    void acc;
    for (const t of treeDefs) {
      // 北側（z<475）や敷地外の端は少し内側に寄せる
      props.addTree({ x: t.x, z: t.z, baseY: G, height: 7.4 + (t.seed % 4) * 0.45, style: 'platanus', lights: 95, seed: t.seed, leafScale: 0.92 });
      if (t.side > 0) collision.addBoxCenter(t.x, t.z, 0.85, 0.85, 'platanus-trunk');
      ctx.addSparkle(t.x, G + 6.9, t.z);
    }
    // 通り沿いの街灯（西側の歩道）
    for (const s of [112, 150, 190, 230, 268]) {
      if (s > totalLen - 8) continue;
      const p = pointAt(s);
      const nx = -p.tz;
      const nz = p.tx;
      props.addLamp({ x: p.x + nx * (PLATANUS_HALF_W + 0.9), z: p.z + nz * (PLATANUS_HALF_W + 0.9), baseY: G - 0.02, height: 4.8 });
      props.addLamp({ x: p.x - nx * (PLATANUS_HALF_W + 0.9), z: p.z - nz * (PLATANUS_HALF_W + 0.9), baseY: G - 0.02, height: 4.8 });
    }
    // 通りのサイン
    addGardenSign(ctx, 'platanus', 5.0, 1.25, 522.0, G + 3.0, 548.0, Math.atan2(-0.75, -0.35));
    // 通りの灯り（暖色の列）
    for (let i = 0; i < 70; i++) {
      const s = 108 + (i / 70) * (totalLen - 120);
      const p = pointAt(s);
      const side = i % 2 === 0 ? 1 : -1;
      ctx.addGold(p.x - p.tz * side * (PLATANUS_HALF_W + 0.4), G + 5.0 + Math.sin(i * 0.8) * 0.25, p.z + p.tx * side * (PLATANUS_HALF_W + 0.4));
    }
    // 通りを照らす街灯の光
    const pl = new THREE.PointLight('#ffd6a0', 360, 44, 1.45);
    pl.position.set(529.0, G + 6.0, 570.0);
    scene.add(pl);
    ctx.addPointLight(pl, 360, 250);
    const pl2 = new THREE.PointLight('#ffd6a0', 320, 40, 1.45);
    pl2.position.set(487.0, G + 6.0, 628.0);
    scene.add(pl2);
    ctx.addPointLight(pl2, 320, 225);
    void samplePlatanus;
  }

  // ============================================================
  // 東京都写真美術館（OSM way 93182033。線路沿いの細長い棟）と入口
  // ============================================================
  {
    const side = makeFacadeMat(tex.museumFacade, { tint: '#eef5ff' });
    (side.map as THREE.Texture).repeat.set(1.6, 1.0);
    addPrism(scene, { pts: MUSEUM_POLY, y0: G, y1: G + 19.0, side, top: mats.roofDark, uScale: 20, name: 'photo-museum' });
    addPolygonColliders(collision, MUSEUM_POLY, 'photo-museum');
    // 屋上のスカイライト（ガラス）と塔屋
    addBlock(scene, { cx: 361, cz: 632, sx: 10, sz: 5, y0: G + 19.0, y1: G + 20.6, rotY: -1.13, material: mats.glassRoof, name: 'museum-roof-skylight' });
    addBox(scene, { material: mats.glowSoft, cx: 361, cz: 632, sx: 7.5, sy: 0.08, sz: 3.2, y0: G + 20.6, y1: G + 20.68, rotY: -1.13, name: 'museum-skylight-glow' });
    addBlock(scene, { cx: 350, cz: 612, sx: 7, sz: 6, y0: G + 19.0, y1: G + 22.0, rotY: -1.13, material: sharedMat('roofPlant', () => new THREE.MeshStandardMaterial({ color: '#8a7f6d', roughness: 0.85, emissive: '#3a3328', emissiveIntensity: 0.4 })), name: 'museum-rooftop-plant' });
    // 入口のガラス張りのヴェスティビュール（プラタナス通りに面する東側）
    const vestRot = -1.15; // 壁の接線方向
    const vest = { x: 386.0, z: 656.0 };
    const vestPoly = rectCorners(vest.x, vest.z, 9.6, 3.6, vestRot);
    const vestMat = makeFacadeMat(tex.glassFacade, { tint: '#e8f4ff' });
    (vestMat.map as THREE.Texture).repeat.set(1.4, 1.0);
    addPrism(scene, { pts: vestPoly, y0: G, y1: G + 7.4, side: vestMat, top: mats.roofDark, uScale: 14, name: 'museum-entrance-vestibule' });
    addPolygonColliders(collision, vestPoly, 'museum-vestibule');
    // ヴェスティビュールの正面（通り側）のガラス戸・看板・庇
    const fwd = { x: 0.91, z: -0.41 }; // 通り（北東）向きの法線
    const frontC = { x: vest.x + fwd.x * 1.86, z: vest.z + fwd.z * 1.86 };
    const tvec = { x: Math.cos(vestRot), z: -Math.sin(vestRot) }; // 壁の接線（南東向き）
    addPlane(scene, mats.glowSoft, 3.2, 3.6, frontC.x + fwd.x * 0.03, G + 2.0, frontC.z + fwd.z * 0.03, Math.atan2(fwd.x, fwd.z), 0, 'museum-entrance-glass');
    addPlane(scene, mats.glowWarm, 2.6, 3.2, frontC.x + fwd.x * 0.06 + tvec.x * 2.1, G + 2.0, frontC.z + fwd.z * 0.06 + tvec.z * 2.1, Math.atan2(fwd.x, fwd.z), 0, 'museum-entrance-glass-side');
    addBox(scene, { material: mats.metalDark, cx: frontC.x + fwd.x * 0.42, cz: frontC.z + fwd.z * 0.42, sx: 10.6, sy: 0.22, sz: 2.0, y0: G + 4.7, y1: G + 4.92, rotY: vestRot, name: 'museum-entrance-canopy' });
    addBox(scene, { material: mats.glowWarm, cx: frontC.x + fwd.x * 0.4, cz: frontC.z + fwd.z * 0.4, sx: 9.6, sy: 0.06, sz: 0.16, y0: G + 4.63, y1: G + 4.69, rotY: vestRot, name: 'museum-canopy-light' });
    for (let i = 0; i <= 14; i++) {
      const t = (i / 14 - 0.5) * 9.2;
      ctx.addGold(frontC.x + fwd.x * 1.0 + tvec.x * t, G + 4.6, frontC.z + fwd.z * 1.0 + tvec.z * t);
    }
    addGardenSign(ctx, 'photoGallery', 5.6, 1.4, frontC.x + fwd.x * 0.09, G + 6.25, frontC.z + fwd.z * 0.09, Math.atan2(fwd.x, fwd.z));
    const ml = new THREE.PointLight('#e9f2ff', 420, 34, 1.45);
    ml.position.set(frontC.x + fwd.x * 2.4, G + 4.4, frontC.z + fwd.z * 2.4);
    scene.add(ml);
    ctx.addPointLight(ml, 420, 295);
    void MUSEUM;
  }

  // ============================================================
  // BRICK END（写真美術館の北西側に接する赤レンガの飲食棟）
  // ============================================================
  {
    const side = makeFacadeMat(tex.brickFacadeDark, { tint: '#ffe7d2' });
    addPrism(scene, { pts: BRICK_END_POLY, y0: G, y1: G + 9.2, side, top: mats.roofDark, uScale: 14, uvScale: [1.35, 0.95], name: 'brick-end' });
    addPolygonColliders(collision, BRICK_END_POLY, 'brick-end');
    // 屋根（赤錆びた銅板風の勾配屋根）
    const c = polyCenter(BRICK_END_POLY);
    addBlock(scene, { cx: c.x, cz: c.z, sx: 15.5, sz: 9.2, y0: G + 9.2, y1: G + 10.6, rotY: -Math.PI / 4, material: new THREE.MeshStandardMaterial({ color: '#7a4030', roughness: 0.7, metalness: 0.25, emissive: '#3a1c12', emissiveIntensity: 0.45 }), name: 'brick-end-roof' });
    // 北東のファサード（時計広場南東〜坂道入口に面する）: 店先 + サイン + 電飾
    {
      const a = BRICK_END_POLY[0];
      const b = BRICK_END_POLY[1];
      const n = { x: 0.49, z: -0.872 };
      const shopMats = [mats.shop_wineShop, mats.shop_record, mats.shop_lumi];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const margin = 1.2;
      const bay = (len - margin * 2) / shopMats.length;
      for (let i = 0; i < shopMats.length; i++) {
        const d = margin + bay * (i + 0.5);
        addPlane(scene, shopMats[i], bay * 0.82, 3.7, a.x + tx * d + n.x * 0.1, G + 2.55, a.z + tz * d + n.z * 0.1, Math.atan2(n.x, n.z), 0, 'brick-end-shopfront');
      }
      addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 7.0, height: 2.0, count: 3, material: mats.glowWarm, margin: 1.5, offset: 0.1, aspect: 1.15, name: 'brick-end-upper-window' });
      const mx = a.x + dx * 0.5 + n.x * 0.3;
      const mz = a.z + dz * 0.5 + n.z * 0.3;
      addGardenSign(ctx, 'brickEnd', 4.8, 1.2, mx, G + 5.95, mz, Math.atan2(n.x, n.z));
      // 屋根の縁に沿った金色の電飾
      for (let i = 0; i <= 22; i++) {
        const t = i / 22;
        ctx.addGold(a.x + dx * t + n.x * 0.55, G + 9.2, a.z + dz * t + n.z * 0.55);
        if (i % 5 === 0) ctx.addSparkle(a.x + dx * t + n.x * 0.58, G + 9.2, a.z + dz * t + n.z * 0.58);
      }
      // 前庭のストーブ付きテラス（暖色の柱ランタン）
      for (const d of [margin + bay * 0.5, margin + bay * 1.5, margin + bay * 2.5]) {
        const px = a.x + tx * d + n.x * 1.3;
        const pz = a.z + tz * d + n.z * 1.3;
        addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 0.1, sz: 0.1, y0: G, y1: G + 2.3 });
        addBox(scene, { material: mats.glowWarm, cx: px, cz: pz, sx: 0.32, sy: 0.42, sz: 0.32, y0: G + 2.3, y1: G + 2.72, name: 'brick-end-patio-heater' });
        ctx.addSparkle(px, G + 2.5, pz);
      }
    }
    // 北西のファサード（JR線路沿いプロムナードに面する）: 入口の灯りと窓
    {
      const a = BRICK_END_POLY[3];
      const b = BRICK_END_POLY[0];
      const n = { x: -0.84, z: -0.54 };
      addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 2.7, height: 3.6, count: 2, material: mats.glowWarm, margin: 0.8, offset: 0.12, aspect: 1.25, name: 'brick-end-nw-window' });
      addGardenSign(ctx, 'brickEnd', 3.6, 0.95, (a.x + b.x) / 2 + n.x * 0.3, G + 6.3, (a.z + b.z) / 2 + n.z * 0.3, Math.atan2(n.x, n.z));
    }
    const bl = new THREE.PointLight('#ffcb96', 420, 32, 1.45);
    bl.position.set(348.5 + 0.49 * 2.6, G + 4.4, 603.0 - 0.872 * 2.6);
    scene.add(bl);
    ctx.addPointLight(bl, 420, 295);
  }

  // 未使用の抑制
  void addPlane;
  void addWallRibbon;
  void MUSEUM;
  void rng;
}
