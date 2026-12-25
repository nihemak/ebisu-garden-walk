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
import { addBlock, addChordBox, addLitWindows, addPavingPlane, addPolygonColliders, addPrism, makeFacadeMat, polyCenter, sharedMat, sharedPavingMat, sharedSnowMat } from './garden_util';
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
    const ringMat = new THREE.MeshStandardMaterial({ color: '#9c5f4e', roughness: 0.7, metalness: 0.08, emissive: '#4a241b', emissiveIntensity: 0.35 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.45, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(487, G + 0.042, 575);
    scene.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.1, 40), new THREE.MeshStandardMaterial({ color: '#d8bda6', roughness: 0.64, emissive: '#5a4130', emissiveIntensity: 0.22 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(487, G + 0.041, 575);
    scene.add(disc);
    // 真鍮の星飾り
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addBox(scene, { material: mats.metalBrass, cx: 487 + Math.cos(a) * 1.7, cz: 575 + Math.sin(a) * 1.7, sx: 2.1, sy: 0.015, sz: 0.1, y0: G + 0.043, y1: G + 0.058, rotY: -a, name: 'chateau-medallion-ray' });
    }
    // R8.16: マルシェ（シャトー広場のクリスマスマーケット）。
    // 公式写真（2026 クリスマスマルシェ：シャトー広場）に合わせ、白い山型テント5棟を
    // シャトーの正面（奥の端）に一列で並べ、中央の赤絨毯軸（t≈0）は通路として空ける。
    // 位置はシャトー中心 (472,600) からの (t=長軸/南東, o=正面/北東) 座標で指定する。
    const plazaCenter = { x: 472.0, z: 600.0 };
    const plazaQ = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
    const plazaN = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
    const atPlaza = (t: number, o: number): { x: number; z: number } => ({
      x: plazaCenter.x + plazaQ.x * t + plazaN.x * o,
      z: plazaCenter.z + plazaQ.z * t + plazaN.z * o,
    });
    {
      const faceRot = Math.atan2(plazaN.x, plazaN.z);
      const hutDefs: { t: number; o: number; key: string }[] = [
        { t: -12.5, o: 25.5, key: 'wineShop' },
        { t: -8.2, o: 25.5, key: 'mimosa' },
        { t: -4.2, o: 25.5, key: 'flower' },
        { t: 4.2, o: 25.5, key: 'mimosa' },
        { t: 8.2, o: 25.5, key: 'wineShop' },
      ];
      for (const h of hutDefs) {
        const p = atPlaza(h.t, h.o);
        props.addHut(ctx, { x: p.x, z: p.z, rotY: faceRot, shopKey: h.key, width: 3.0, depth: 2.4, height: 2.35, baseY: G, roofHeight: 1.65, style: 'tent' });
      }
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
    // R8.29: 通年の丸い石のプランター（ローズ石の鉢＋クリーム石の縁＋常緑小高木）と雪帽子
    {
      const roundPlanters: [number, number, number][] = [
        [466.5, 566.5, 3.6],
        [500.8, 592.5, 3.8],
        [448.5, 591.0, 3.4],
      ];
      for (const [px, pz, th] of roundPlanters) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.44, 0.54, 24), mats.b5RoseStone);
        pot.position.set(px, G + 0.27, pz);
        pot.name = 'chateau-round-planter';
        scene.add(pot);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 28), mats.b5CreamTrim);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(px, G + 0.56, pz);
        rim.name = 'chateau-round-planter-rim';
        scene.add(rim);
        const soil = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.1, 24), mats.foliageLit);
        soil.position.set(px, G + 0.58, pz);
        soil.name = 'chateau-round-planter-soil';
        scene.add(soil);
        props.addTree({ x: px, z: pz, baseY: G + 0.62, height: th, style: 'evergreen', lights: 24, seed: 7190 + Math.round(px * 3 + pz), leafScale: 0.64, baseCover: false, contactShadow: 1.5 });
        const snow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 5), sharedSnowMat());
        snow.scale.set(2.35, 0.15, 2.35);
        snow.position.set(px, G + 0.66, pz);
        snow.name = 'chateau-round-planter-snow';
        scene.add(snow);
        collision.addBoxCenter(px, pz, 2.7, 2.7, 'chateau-round-planter');
      }
    }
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
    // R8.16: シャトー前のマルシェ列の上を飾るストリングライト（列の前後に2本）
    for (const o of [27.6, 23.4]) {
      const a = atPlaza(-15.5, o);
      const b = atPlaza(11.0, o);
      strand(a.x, 6.7, a.z, b.x, 6.7, b.z, 0.9, 30);
    }
    // 看板
    addGardenSign(ctx, 'chateauPlaza', 4.4, 1.1, 489.0, G + 2.6, 568.5, Math.PI * 0.12);
    // 雪だまりとランタン
    {
      const snowMat = sharedSnowMat();
      const snow: InstanceItem[] = [];
      for (let i = 0; i < 12; i++) {
        const x = 456 + rng.range(0, 54);
        const z = 555 + rng.range(0, 40);
        const sx = rng.range(0.7, 1.5);
        const sy = rng.range(0.2, 0.4);
        const sz = rng.range(0.6, 1.3);
        const rotY = rng.range(0, 3);
        // R8.16: マルシェ列（o≈23.5）と欄干テラスの上には雪だまりを置かない
        const rx = x - plazaCenter.x;
        const rz = z - plazaCenter.z;
        const lt = (rx + rz) * Math.SQRT1_2;
        const lo = (rx - rz) * Math.SQRT1_2;
        if (lo > 22.4 && lo < 28.6 && lt > -15.5 && lt < 11.5) continue;
        snow.push({ x, y: G + 0.1, z, sx, sy, sz, rotY });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowMat, snow, 'chateau-plaza-snow');
    }
    const pl1 = new THREE.PointLight('#ffd8aa', 175, 30, 1.55);
    pl1.position.set(495, G + 5.4, 568);
    scene.add(pl1);
    ctx.addPointLight(pl1, 175, 125);
  }

  // ============================================================
  // R8.37 (F-03): シャトー東〜北東隣の赤い日除けカフェテラスとピンク石の商業棟ファサード
  // テラス弐番館の南東コーナー切欠き壁（z=563.7・x=505.3）に店先と赤い日除けを付け、
  // その前のシャトー広場に屋外テーブル・椅子・傘・木の植栽枡を置く（既存の順路は避ける）。
  // ============================================================
  {
    const cafeRed = sharedMat('cafeTerraceRed', () =>
      new THREE.MeshStandardMaterial({ color: '#b3222c', roughness: 0.62, metalness: 0.02, emissive: '#4d0d12', emissiveIntensity: 0.38, side: THREE.DoubleSide }),
    ) as THREE.MeshStandardMaterial;
    const cafeUmbrella = sharedMat('cafeTerraceUmbrella', () =>
      new THREE.MeshStandardMaterial({ color: '#efe3cc', roughness: 0.82, metalness: 0.02, emissive: '#5a4c37', emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    ) as THREE.MeshStandardMaterial;
    const cafeStone = mats.b22PinkGranite;
    const cafeWood = mats.wood;

    // ---- 1. テラスデッキ（ローズ舗装の張り出し。既存の石畳の上に 1.4cm 重ねる） ----
    addPavingPlane(scene, mats.b5RosePaving, 13.2, 9.4, 511.8, G + 0.044, 568.9, 13.2 / 2.4, 9.4 / 2.4, 'cafe-terrace-deck');

    // ---- 2. ピンク石の商業棟ファサード（切欠き壁 z=563.7・x=505.3） ----
    {
      const stoneItems: InstanceItem[] = [];
      // 腰壁（南向きの切欠き壁 z=563.7）
      stoneItems.push({ x: 511.05, y: G + 0.27, z: 563.86, sx: 11.5, sy: 0.54, sz: 0.24 });
      // 腰壁（東向きの切欠き側壁 x=505.3）
      stoneItems.push({ x: 505.44, y: G + 0.27, z: 566.25, sx: 0.26, sy: 0.54, sz: 5.1 });
      // 両端のピンク石の付柱
      stoneItems.push({ x: 505.55, y: G + 3.72, z: 563.96, sx: 0.56, sy: 7.44, sz: 0.5 });
      stoneItems.push({ x: 516.55, y: G + 3.72, z: 563.96, sx: 0.56, sy: 7.44, sz: 0.5 });
      // 看板を載せるピンク石の帯
      stoneItems.push({ x: 511.05, y: G + 5.1, z: 563.92, sx: 10.6, sy: 1.12, sz: 0.3 });
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), cafeStone, stoneItems, 'cafe-facade-stone');

      // 暗色の水平ルーバー（店先の上）
      const louverItems: InstanceItem[] = [];
      for (let i = 0; i < 8; i++) {
        louverItems.push({ x: 511.05, y: G + 5.9 + i * 0.15, z: 563.88, sx: 10.5, sy: 0.13, sz: 0.18 });
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, louverItems, 'cafe-facade-louvers');

      // 店先の暖色の窓・扉（既存の創作店先テクスチャを再利用）
      addLitWindows(scene, {
        a: { x: 506.3, z: 563.74 },
        b: { x: 516.0, z: 563.74 },
        nx: 0,
        nz: 1,
        y: G + 2.15,
        height: 2.85,
        count: 3,
        material: mats.shop_lumi,
        materials: [mats.shop_lumi, mats.shop_record, mats.shop_pan],
        margin: 0.55,
        offset: 0.03,
        aspect: 1.12,
        name: 'cafe-storefront-window',
      });

      // 赤い丸屋根の日除け（切欠き壁から外へ 1.2m、高さ G+3.35〜4.55m）
      {
        const segA = 10;
        const x0 = 509.8;
        const x1 = 514.6;
        const yc = G + 3.35;
        const zWall = 563.78;
        const R = 1.2;
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        for (let ix = 0; ix <= 1; ix++) {
          const x = ix === 0 ? x0 : x1;
          for (let ia = 0; ia <= segA; ia++) {
            const th = (ia / segA) * (Math.PI / 2);
            pos.push(x, yc + R * Math.cos(th), zWall + R * Math.sin(th));
            uv.push(ix, ia / segA);
          }
        }
        for (let ia = 0; ia < segA; ia++) {
          const a = ia;
          const b = ia + 1;
          const c = segA + 1 + ia;
          const d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const awning = new THREE.Mesh(geo, cafeRed);
        awning.name = 'cafe-red-awning';
        scene.add(awning);
        addBox(scene, { material: mats.b5CreamTrim, cx: (x0 + x1) / 2, cz: zWall + R, sx: x1 - x0 + 0.1, sy: 0.14, sz: 0.1, y0: yc - 0.07, y1: yc + 0.07, name: 'cafe-awning-valance' });
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          ctx.addGold(x0 + (x1 - x0) * t, yc - 0.12, zWall + R + 0.06);
          if (i % 5 === 0) ctx.addSparkle(x0 + (x1 - x0) * t, yc - 0.08, zWall + R + 0.06);
        }
      }
      // 屋外の創作看板（既存の常緑樹に隠れないよう左寄りに載せる）
      addGardenSign(ctx, 'cafeTerrace', 4.0, 1.0, 509.4, G + 5.1, 564.08, 0);
    }

    // ---- 3. カフェテラスの机・椅子・傘・木の植栽枡 ----
    const tables: [number, number][] = [
      [507.7, 566.0],
      [510.6, 566.2],
      [513.4, 565.5],
      [506.8, 569.8],
      [509.2, 569.3],
      [516.4, 572.8],
    ];
    const umbrellaTables: [number, number][] = [
      [507.7, 566.0],
      [506.8, 569.8],
      [516.4, 572.8],
    ];
    // 各テーブルに対する椅子の位置と、机から遠ざかる向き（背もたれの向き）
    const chairDefs: { x: number; z: number; ox: number; oz: number; alongX: boolean }[] = [
      { x: 506.75, z: 566.0, ox: -1, oz: 0, alongX: true },
      { x: 508.65, z: 566.0, ox: 1, oz: 0, alongX: true },
      { x: 509.65, z: 566.2, ox: -1, oz: 0, alongX: true },
      { x: 511.55, z: 566.2, ox: 1, oz: 0, alongX: true },
      { x: 512.45, z: 565.5, ox: -1, oz: 0, alongX: true },
      { x: 514.35, z: 565.5, ox: 1, oz: 0, alongX: true },
      { x: 505.95, z: 569.8, ox: -1, oz: 0, alongX: true },
      { x: 507.65, z: 569.8, ox: 1, oz: 0, alongX: true },
      { x: 509.2, z: 568.4, ox: 0, oz: -1, alongX: false },
      { x: 509.2, z: 570.2, ox: 0, oz: 1, alongX: false },
      { x: 515.65, z: 572.8, ox: -1, oz: 0, alongX: true },
      { x: 517.15, z: 572.8, ox: 1, oz: 0, alongX: true },
    ];
    const planters: { x: number; z: number; len: number }[] = [
      { x: 518.05, z: 570.2, len: 2.0 },
      { x: 518.05, z: 572.8, len: 1.8 },
      { x: 517.9, z: 567.3, len: 1.6 },
      { x: 505.55, z: 571.6, len: 1.8 },
    ];

    {
      const unitBox = new THREE.BoxGeometry(1, 1, 1);
      const redItems: InstanceItem[] = [];
      const metalItems: InstanceItem[] = [];
      const woodItems: InstanceItem[] = [];
      const umbrellaItems: InstanceItem[] = [];
      const greenItems: InstanceItem[] = [];
      const cafeSnowItems: InstanceItem[] = [];

      for (const [tx, tz] of tables) {
        // テーブルの脚（金属の円柱）と台座、赤いテーブルクロス
        metalItems.push({ x: tx, y: G + 0.415, z: tz, sx: 0.08, sy: 0.73, sz: 0.08 });
        metalItems.push({ x: tx, y: G + 0.07, z: tz, sx: 0.3, sy: 0.05, sz: 0.3 });
        redItems.push({ x: tx, y: G + 0.82, z: tz, sx: 0.96, sy: 0.08, sz: 0.96 });
        // 机の周りの椅子（座面＋背もたれ）
        for (const c of chairDefs) {
          if (Math.abs(c.x - tx) <= 0.95 && Math.abs(c.z - tz) <= 0.95) {
            woodItems.push({ x: c.x, y: G + 0.465, z: c.z, sx: 0.42, sy: 0.07, sz: 0.42 });
            if (c.alongX) {
              woodItems.push({ x: c.x + c.ox * 0.2, y: G + 0.74, z: c.z, sx: 0.06, sy: 0.48, sz: 0.42 });
            } else {
              woodItems.push({ x: c.x, y: G + 0.74, z: c.z + c.oz * 0.2, sx: 0.42, sy: 0.48, sz: 0.06 });
            }
          }
        }
      }
      // 左いちばんの窓の上に小さな赤い斜め日除け
      redItems.push({ x: 507.7, y: G + 3.63, z: 564.23, sx: 2.7, sy: 0.08, sz: 1.15, rx: 0.55 });

      for (const [tx, tz] of umbrellaTables) {
        metalItems.push({ x: tx, y: G + 2.275, z: tz, sx: 0.055, sy: 2.75, sz: 0.055 });
        umbrellaItems.push({ x: tx, y: G + 3.375, z: tz });
        cafeSnowItems.push({ x: tx, y: G + 3.66, z: tz, sx: 0.42, sy: 0.13, sz: 0.42 });
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.3;
          ctx.addGold(tx + Math.cos(a) * 1.72, G + 3.08, tz + Math.sin(a) * 1.72);
        }
        ctx.addSparkle(tx, G + 3.2, tz);
      }

      for (const p of planters) {
        // 木の植栽枡と中低木、雪
        woodItems.push({ x: p.x, y: G + 0.36, z: p.z, sx: 0.62, sy: 0.62, sz: p.len });
        const half = p.len * 0.25;
        for (const zz of [-half, half]) {
          greenItems.push({ x: p.x, y: G + 0.92, z: p.z + zz, sx: 0.42, sy: 0.4, sz: 0.52 });
        }
        cafeSnowItems.push({ x: p.x, y: G + 1.14, z: p.z, sx: 0.34, sy: 0.09, sz: p.len * 0.36 });
        ctx.addSparkle(p.x, G + 1.25, p.z);
      }

      addInstances(scene, unitBox, cafeRed, redItems, 'cafe-terrace-red');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 10), mats.metalDark, metalItems, 'cafe-terrace-metal');
      addInstances(scene, unitBox, cafeWood, woodItems, 'cafe-terrace-wood');
      addInstances(scene, new THREE.ConeGeometry(1.75, 0.65, 8, 1, true), cafeUmbrella, umbrellaItems, 'cafe-umbrella-canopy');
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, greenItems, 'cafe-terrace-greenery');
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), cafeSnowItems, 'cafe-terrace-snow');
    }

    // ---- 4. 当たり判定（机・椅子のまとまりと植栽枡。既存の順路は塞がない） ----
    for (const [tx, tz] of tables) collision.addBoxCenter(tx, tz, 1.7, 1.7, 'cafe-terrace-table');
    for (const p of planters) collision.addBoxCenter(p.x, p.z, 0.78, p.len, 'cafe-terrace-planter');
  }

  // ============================================================
  // シャトーレストラン（OSM way 343173484 を踏襲したフランス風シャトー）
  // R8.16: 参考写真（クリーム石＋タンの壁、急なマンサード屋根の角パヴィリオン2棟、
  // 中央の三角ペディメント、ドーマー、煙突、石の欄干テラス）へ寄せて作り直した。
  // ============================================================
  {
    const chateauRot = -Math.PI / 4;
    const cx = 472.0;
    const cz = 600.0;
    const bigW = 24.0;
    const bigD = 14.0;
    const Q = { x: Math.SQRT1_2, z: Math.SQRT1_2 }; // 建物の長軸（南東向き）
    const N = { x: Math.SQRT1_2, z: -Math.SQRT1_2 }; // 正面（北東向き）
    const at = (along: number, out: number, y: number): { x: number; y: number; z: number } => ({
      x: cx + Q.x * along + N.x * out,
      y,
      z: cz + Q.z * along + N.z * out,
    });
    const frontRot = Math.atan2(N.x, N.z); // 平面が正面（北東）を向く rotY
    const sideRotPos = Math.atan2(Q.x, Q.z); // +along 側の端面
    const sideRotNeg = Math.atan2(-Q.x, -Q.z); // -along 側の端面
    const sideBoxRot = chateauRot + Math.PI / 2; // 端面の接線（N 方向）をローカル X にする

    // ---- マテリアル ----
    const stone = sharedMat('chateauStone', () => {
      const t = tex.chateauWall.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 2.4);
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({ map: t, color: '#c9a878', roughness: 0.88, emissive: '#3a2815', emissiveIntensity: 0.24 });
    }) as THREE.MeshStandardMaterial;
    const trim = sharedMat('chateauTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#e5d8be', roughness: 0.72, metalness: 0.03, emissive: '#4d3e29', emissiveIntensity: 0.34 }),
    ) as THREE.Material;
    const roofSlate = sharedMat('chateauSlateRoof', () => {
      const t = tex.slateRoof.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return new THREE.MeshStandardMaterial({
        map: t,
        color: '#f2f5fa',
        roughness: 0.58,
        metalness: 0.28,
        emissive: '#1b2534',
        emissiveIntensity: 0.46,
        envMap: tex.nightEnv,
        envMapIntensity: 0.35,
        side: THREE.DoubleSide,
      });
    }) as THREE.Material;
    const iron = sharedMat('chateauIron', () =>
      new THREE.MeshStandardMaterial({ color: '#26282c', roughness: 0.42, metalness: 0.55, emissive: '#131518', emissiveIntensity: 0.3 }),
    ) as THREE.Material;
    const windowMat = sharedMat('chateauWindowMat', () => new THREE.MeshBasicMaterial({ map: tex.chateauWindow })) as THREE.Material;
    const runnerMat = sharedMat('chateauRunner', () =>
      new THREE.MeshStandardMaterial({ color: '#4a0f15', roughness: 0.92, metalness: 0.03, emissive: '#230609', emissiveIntensity: 0.16 }),
    ) as THREE.Material;
    // R8.32: 丸窓（オイユ・ド・ブフ）用のガラス。インスタンスカラーで明暗を振る
    const oculusMat = sharedMat('chateauOculusMat', () => new THREE.MeshBasicMaterial({ color: '#ffffff' })) as THREE.Material;

    // ---- インスタンス用の配列（コール数を抑える） ----
    const trimItems: InstanceItem[] = [];
    const windowItems: InstanceItem[] = [];
    const ironItems: InstanceItem[] = [];
    const balusterItems: InstanceItem[] = [];
    const finialItems: InstanceItem[] = [];
    const snowItems: InstanceItem[] = [];
    const crestFinialItems: InstanceItem[] = [];
    const archTrimItems: InstanceItem[] = [];
    const archIronItems: InstanceItem[] = [];
    const oculusItems: InstanceItem[] = [];
    const oculusRingItems: InstanceItem[] = [];
    const slateItems: InstanceItem[] = [];
    const winRng = createRng(8616);
    const winPalette = ['#ffe0b0', '#ffd9a2', '#f7c787', '#e6c08c', '#fff0d2', '#9b8b76', '#776d5f', '#b7a389', '#ffe7c2', '#8f877c'];
    const snowMat = sharedSnowMat();

    const trimFront = (along: number, out: number, y0: number, y1: number, sx: number, sz: number): void => {
      const p = at(along, out, 0);
      trimItems.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY: chateauRot });
    };
    const trimSide = (faceAlong: number, out: number, y0: number, y1: number, sx: number, sz: number): void => {
      const p = at(faceAlong, out, 0);
      trimItems.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY: sideBoxRot });
    };
    const trimBoxAt = (along: number, out: number, y0: number, y1: number, sx: number, sz: number, rotY = chateauRot): void => {
      const p = at(along, out, 0);
      trimItems.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY });
    };
    const ironBox = (along: number, out: number, y0: number, y1: number, sx: number, sz: number, rotY = chateauRot): void => {
      const p = at(along, out, 0);
      ironItems.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY });
    };

    // R8.32: 棟の上のアイアンクレスト（連続する立子と先端の飾り・四隅のフィニアル）
    const addCresting = (centerAlong: number, centerOut: number, halfX: number, halfZ: number, baseY: number, spacing: number): void => {
      const railTop = baseY + 0.34;
      // 4辺の上枠
      ironBox(centerAlong, centerOut - halfZ, railTop, railTop + 0.06, halfX * 2 + 0.1, 0.06);
      ironBox(centerAlong, centerOut + halfZ, railTop, railTop + 0.06, halfX * 2 + 0.1, 0.06);
      ironBox(centerAlong - halfX, centerOut, railTop, railTop + 0.06, 0.06, halfZ * 2 + 0.1);
      ironBox(centerAlong + halfX, centerOut, railTop, railTop + 0.06, 0.06, halfZ * 2 + 0.1);
      // 立子と先端の飾り（沿う方向の2辺）
      const nx = Math.max(2, Math.round((halfX * 2) / spacing));
      for (let i = 0; i <= nx; i++) {
        const t = centerAlong - halfX + (i / nx) * halfX * 2;
        for (const side of [-1, 1]) {
          const p = at(t, centerOut + side * halfZ, 0);
          ironItems.push({ x: p.x, y: (baseY + railTop + 0.1) / 2, z: p.z, sx: 0.035, sy: railTop + 0.1 - baseY, sz: 0.035, rotY: chateauRot });
          crestFinialItems.push({ x: p.x, y: railTop + 0.14, z: p.z, sx: 0.1, sy: 0.16, sz: 0.1 });
        }
      }
      // 立子と先端の飾り（奥行き方向の2辺。角は四隅フィニアルに含める）
      const nz = Math.max(2, Math.round((halfZ * 2) / spacing));
      for (let i = 1; i < nz; i++) {
        const t = centerOut - halfZ + (i / nz) * halfZ * 2;
        for (const side of [-1, 1]) {
          const p = at(centerAlong + side * halfX, t, 0);
          ironItems.push({ x: p.x, y: (baseY + railTop + 0.1) / 2, z: p.z, sx: 0.035, sy: railTop + 0.1 - baseY, sz: 0.035, rotY: chateauRot });
          crestFinialItems.push({ x: p.x, y: railTop + 0.14, z: p.z, sx: 0.1, sy: 0.16, sz: 0.1 });
        }
      }
      // 四隅の大きなフィニアル（鉄の棒＋球）
      for (const sa of [-1, 1]) {
        for (const so of [-1, 1]) {
          const p = at(centerAlong + sa * halfX, centerOut + so * halfZ, 0);
          ironItems.push({ x: p.x, y: baseY + 0.42, z: p.z, sx: 0.06, sy: 0.84, sz: 0.06, rotY: chateauRot });
          crestFinialItems.push({ x: p.x, y: baseY + 0.88, z: p.z, sx: 0.18, sy: 0.24, sz: 0.18 });
        }
      }
    };

    // 四角錐台のマンサード屋根（下端は長方形、上端は topScaleX / topScaleZ の長方形）
    const addMansard = (
      centerAlong: number,
      centerOut: number,
      halfX: number,
      halfZ: number,
      topScaleX: number,
      topScaleZ: number,
      baseY: number,
      height: number,
      name: string,
    ): THREE.Mesh => {
      const tx = halfX * topScaleX;
      const tz = halfZ * topScaleZ;
      const positions: number[] = [];
      const uvs: number[] = [];
      const rep = 2.4;
      const quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], uLen: number, vLen: number): void => {
        positions.push(...a, ...b, ...c, ...a, ...c, ...d);
        uvs.push(0, 0, uLen, 0, uLen, vLen, 0, 0, uLen, vLen, 0, vLen);
      };
      quad([-halfX, 0, -halfZ], [halfX, 0, -halfZ], [tx, height, -tz], [-tx, height, -tz], (2 * halfX) / rep, height / rep);
      quad([halfX, 0, -halfZ], [halfX, 0, halfZ], [tx, height, tz], [tx, height, -tz], (2 * halfZ) / rep, height / rep);
      quad([halfX, 0, halfZ], [-halfX, 0, halfZ], [-tx, height, tz], [tx, height, tz], (2 * halfX) / rep, height / rep);
      quad([-halfX, 0, halfZ], [-halfX, 0, -halfZ], [-tx, height, -tz], [-tx, height, tz], (2 * halfZ) / rep, height / rep);
      quad([-tx, height, -tz], [tx, height, -tz], [tx, height, tz], [-tx, height, tz], Math.max(0.4, (2 * tx) / rep), Math.max(0.4, (2 * tz) / rep));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, roofSlate);
      const p = at(centerAlong, centerOut, 0);
      mesh.position.set(p.x, baseY, p.z);
      mesh.rotation.y = chateauRot;
      mesh.name = name;
      scene.add(mesh);
      return mesh;
    };

    // ---- 本体・基壇・石の帯・コーニス ----
    addBlock(scene, { cx, cz, sx: bigW, sz: bigD, y0: G, y1: G + 11.6, rotY: chateauRot, material: stone, name: 'chateau-main' });
    addBlock(scene, { cx, cz, sx: bigW + 0.7, sz: bigD + 0.7, y0: G, y1: G + 1.05, rotY: chateauRot, material: trim, name: 'chateau-plinth' });
    addBlock(scene, { cx, cz, sx: bigW + 0.55, sz: bigD + 0.55, y0: G + 5.45, y1: G + 5.8, rotY: chateauRot, material: trim, name: 'chateau-stringcourse-1' });
    addBlock(scene, { cx, cz, sx: bigW + 0.9, sz: bigD + 0.9, y0: G + 11.25, y1: G + 11.85, rotY: chateauRot, material: trim, name: 'chateau-cornice' });

    // ---- 角の方形パヴィリオン（R8.32: 屋根を高く急にし、棟にクレストと四隅フィニアルを載せる） ----
    for (const s of [-1, 1]) {
      const p = at(s * 9.0, 0.25, 0);
      addBlock(scene, { cx: p.x, cz: p.z, sx: 6.0, sz: 13.8, y0: G, y1: G + 13.3, rotY: chateauRot, material: stone, name: 'chateau-corner-pavilion' });
      addBlock(scene, { cx: p.x, cz: p.z, sx: 6.5, sz: 14.3, y0: G + 12.85, y1: G + 13.45, rotY: chateauRot, material: trim, name: 'chateau-corner-cornice' });
      addMansard(s * 9.0, 0.25, 3.35, 7.25, 0.36, 0.12, G + 13.45, 5.35, 'chateau-corner-roof');
      addBlock(scene, { cx: p.x, cz: p.z, sx: 2.75, sz: 2.05, y0: G + 18.8, y1: G + 18.98, rotY: chateauRot, material: roofSlate, name: 'chateau-corner-roof-cap' });
      addCresting(s * 9.0, 0.25, 1.3, 0.96, G + 18.98, 0.5);
      snowItems.push({ x: p.x, y: G + 19.05, z: p.z, sx: 1.7, sy: 0.12, sz: 1.15, rotY: chateauRot });
    }

    // ---- 中央のマンサード屋根（R8.32: 高さとボリュームを増し、棟にクレストと雪を載せる） ----
    addMansard(0, 0, 6.0, 6.55, 0.7, 0.24, G + 11.85, 4.15, 'chateau-main-roof');
    {
      const p = at(0, 0, 0);
      addBlock(scene, { cx: p.x, cz: p.z, sx: 8.9, sz: 3.5, y0: G + 16.0, y1: G + 16.18, rotY: chateauRot, material: roofSlate, name: 'chateau-main-roof-cap' });
      addCresting(0, 0, 4.45, 1.75, G + 16.18, 0.52);
      snowItems.push({ x: p.x, y: G + 16.25, z: p.z, sx: 7.2, sy: 0.13, sz: 2.5, rotY: chateauRot });
    }

    // ---- 正面の張り出し（アヴァンコール）と三角ペディメント ----
    const frontOut = 9.85; // 正面張り出しの前面（中心からの out）
    const pav = at(0, 7.95, 0);
    const pavW = 7.2;
    const pavD = 3.8;
    addBlock(scene, { cx: pav.x, cz: pav.z, sx: pavW, sz: pavD, y0: G, y1: G + 12.9, rotY: chateauRot, material: stone, name: 'chateau-frontispiece' });
    addBlock(scene, { cx: pav.x, cz: pav.z, sx: pavW + 0.7, sz: pavD + 0.7, y0: G + 12.55, y1: G + 13.15, rotY: chateauRot, material: trim, name: 'chateau-frontispiece-cornice' });
    addPyramidRoof(scene, roofSlate, pav.x, pav.z, 3.75, 2.15, G + 13.15, 2.5, chateauRot, 'chateau-frontispiece-roof');
    {
      const shape = new THREE.Shape();
      shape.moveTo(-3.9, 0);
      shape.lineTo(3.9, 0);
      shape.lineTo(0, 2.25);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false });
      const mesh = new THREE.Mesh(geo, trim);
      const base = at(0, frontOut - 0.06, G + 13.15);
      mesh.position.set(base.x, base.y, base.z);
      mesh.rotation.y = frontRot;
      mesh.name = 'chateau-pediment';
      scene.add(mesh);
      // ペディメント中央の飾り（石のリング＋金の核）
      const med = at(0, frontOut + 0.38, G + 14.0);
      const medRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.075, 6, 20), trim);
      medRing.position.set(med.x, med.y, med.z);
      medRing.rotation.y = frontRot;
      medRing.name = 'chateau-pediment-medallion-ring';
      scene.add(medRing);
      const medCore = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), mats.glowGold);
      const mc = at(0, frontOut + 0.4, G + 14.0);
      medCore.position.set(mc.x, mc.y, mc.z);
      medCore.rotation.y = frontRot;
      medCore.name = 'chateau-pediment-medallion-core';
      scene.add(medCore);
      ctx.addSparkle(med.x, med.y, med.z);
      // R8.32: 正面ペディメント屋根の頂部に鉄のフィニアル（棒＋球）を立てる
      const fp = at(0, 7.95, 0);
      ironItems.push({ x: fp.x, y: G + 15.65 + 0.65, z: fp.z, sx: 0.055, sy: 1.3, sz: 0.055, rotY: chateauRot });
      crestFinialItems.push({ x: fp.x, y: G + 17.0, z: fp.z, sx: 0.17, sy: 0.23, sz: 0.17 });
      ctx.addSparkle(fp.x, G + 17.1, fp.z);
      // 屋根の四方の隅に小さな飾り
      for (const sa of [-1, 1]) {
        for (const so of [-1, 1]) {
          const ep = at(sa * 3.55, 7.95 + so * 1.95, 0);
          ironItems.push({ x: ep.x, y: G + 13.15 + 0.35, z: ep.z, sx: 0.05, sy: 0.7, sz: 0.05, rotY: chateauRot });
          crestFinialItems.push({ x: ep.x, y: G + 13.15 + 0.74, z: ep.z, sx: 0.13, sy: 0.18, sz: 0.13 });
        }
      }
    }

    // ---- 窓ヘルパー（正面・側面。すべてインスタンス1回で描く） ----
    const addFrontWindow = (
      along: number,
      faceOut: number,
      y: number,
      w: number,
      h: number,
      opts: { color?: string; balcony?: boolean } = {},
    ): void => {
      const wp = at(along, faceOut + 0.035, y);
      windowItems.push({ x: wp.x, y, z: wp.z, sx: w, sy: h, sz: 1, rotY: frontRot, color: opts.color ?? winRng.pick(winPalette) });
      const fo = faceOut + 0.15;
      trimFront(along - (w / 2 + 0.1), fo, y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimFront(along + (w / 2 + 0.1), fo, y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimFront(along, fo, y - h / 2 - 0.2, y - h / 2 - 0.03, w + 0.56, 0.36);
      trimFront(along, fo, y + h / 2 + 0.06, y + h / 2 + 0.26, w + 0.62, 0.34);
      if (opts.balcony) {
        // 石のバルコニー床＋アイアン手すり
        trimFront(along, faceOut + 0.32, y - h / 2 - 0.13, y - h / 2 - 0.02, w + 0.95, 0.62);
        const railY0 = y - h / 2 + 0.86;
        ironBox(along, faceOut + 0.62, railY0, railY0 + 0.06, w + 0.95, 0.06);
        for (const side of [-1, 1]) {
          ironBox(along + side * (w / 2 + 0.44), faceOut + 0.36, railY0, railY0 + 0.06, 0.06, 0.5);
        }
        const bars = 5;
        for (let i = 0; i < bars; i++) {
          const a2 = along - (w + 0.7) / 2 + ((i + 0.5) / bars) * (w + 0.7);
          ironBox(a2, faceOut + 0.61, y - h / 2 + 0.02, railY0, 0.04, 0.04);
        }
      }
    };
    const addSideWindow = (
      sideSign: number,
      faceAlong: number,
      out: number,
      y: number,
      w: number,
      h: number,
      color?: string,
    ): void => {
      const rotY = sideSign > 0 ? sideRotPos : sideRotNeg;
      const wp = at(faceAlong + sideSign * 0.035, out, y);
      windowItems.push({ x: wp.x, y, z: wp.z, sx: w, sy: h, sz: 1, rotY, color: color ?? winRng.pick(winPalette) });
      const fa = faceAlong + sideSign * 0.15;
      trimSide(fa, out - (w / 2 + 0.1), y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimSide(fa, out + (w / 2 + 0.1), y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimSide(fa, out, y - h / 2 - 0.2, y - h / 2 - 0.03, w + 0.56, 0.36);
      trimSide(fa, out, y + h / 2 + 0.06, y + h / 2 + 0.26, w + 0.62, 0.34);
    };
    // R8.32: 背面（南西を向く裏側の大壁）の窓。背面は out = -7.0
    const addBackWindow = (along: number, y: number, w: number, h: number, color?: string): void => {
      const faceOut = -7.0;
      const wp = at(along, faceOut - 0.035, y);
      windowItems.push({ x: wp.x, y, z: wp.z, sx: w, sy: h, sz: 1, rotY: frontRot + Math.PI, color: color ?? winRng.pick(winPalette) });
      const fo = faceOut - 0.15;
      trimFront(along - (w / 2 + 0.1), fo, y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimFront(along + (w / 2 + 0.1), fo, y - h / 2 - 0.08, y + h / 2 + 0.1, 0.2, 0.26);
      trimFront(along, fo, y - h / 2 - 0.2, y - h / 2 - 0.03, w + 0.56, 0.36);
      trimFront(along, fo, y + h / 2 + 0.06, y + h / 2 + 0.26, w + 0.62, 0.34);
    };

    // ---- 正面窓の配置 ----
    // 角パヴィリオン（各3階）
    for (const s of [-1, 1]) {
      const fa = s * 9.0;
      addFrontWindow(fa, 7.15, G + 2.75, 1.9, 3.0);
      addFrontWindow(fa, 7.15, G + 6.9, 1.9, 2.55, { balcony: true });
      addFrontWindow(fa, 7.15, G + 9.85, 1.9, 2.0);
    }
    // 正面中央の左右（張り出しと角パヴィリオンの間・各1ベイ）
    for (const s of [-1, 1]) {
      const fa = s * 4.8;
      addFrontWindow(fa, 7.0, G + 2.65, 1.35, 2.75);
      addFrontWindow(fa, 7.0, G +6.7, 1.35, 2.35);
      addFrontWindow(fa, 7.0, G + 9.95, 1.25, 2.0);
    }
    // 正面張り出し（玄関まわり）
    addFrontWindow(-2.42, frontOut, G + 2.75, 1.35, 2.9);
    addFrontWindow(2.42, frontOut, G + 2.75, 1.35, 2.9);
    addFrontWindow(0, frontOut, G + 7.25, 1.8, 2.8, { balcony: true, color: '#ffe3b4' });
    addFrontWindow(-2.42, frontOut, G + 7.15, 1.3, 2.35);
    addFrontWindow(2.42, frontOut, G + 7.15, 1.3, 2.35);
    addFrontWindow(0, frontOut, G + 10.3, 1.55, 2.05, { color: '#ffe0b0' });
    addFrontWindow(-2.42, frontOut, G + 10.2, 1.15, 1.85);
    addFrontWindow(2.42, frontOut, G + 10.2, 1.15, 1.85);
    // 両端の側面窓
    for (const s of [-1, 1]) {
      for (const o of [-3.6, 0, 3.6]) {
        addSideWindow(s, s * 12.0, o, G + 2.65, 1.35, 2.6);
        addSideWindow(s, s * 12.0, o, G + 6.75, 1.35, 2.3);
        addSideWindow(s, s * 12.0, o, G + 10.0, 1.2, 1.9);
      }
    }
    // R8.32: 背面の窓（5ベイ×3階）。裏側から見ても空白の大壁にならないようにする
    for (const along of [-9.0, -4.5, 0, 4.5, 9.0]) {
      addBackWindow(along, G + 2.75, 1.45, 2.8);
      addBackWindow(along, G + 6.75, 1.45, 2.4);
      addBackWindow(along, G + 10.0, 1.3, 2.0);
    }

    // ---- 正面張り出しの石の付柱・クォイン（切り石の隅飾り） ----
    for (const t of [-3.43, -1.18, 1.18, 3.43]) {
      trimBoxAt(t, frontOut + 0.13, G + 1.0, G + 12.55, 0.34, 0.22);
      trimBoxAt(t, frontOut + 0.17, G, G + 0.55, 0.56, 0.32);
      trimBoxAt(t, frontOut + 0.17, G + 12.25, G + 12.55, 0.54, 0.3);
    }
    const addQuoinColumn = (tCorner: number, tDir: number, faceOut: number, rows: number): void => {
      for (let i = 0; i < rows; i++) {
        const y0 = G + 1.15 + i * 0.84;
        const w = i % 2 === 0 ? 0.82 : 0.56;
        trimFront(tCorner + tDir * (w / 2 + 0.02), faceOut + 0.16, y0, y0 + 0.56, w, 0.24);
      }
    };
    for (const [tc, td] of [[-12.0, 1], [-6.0, -1], [6.0, 1], [12.0, -1]] as [number, number][]) {
      addQuoinColumn(tc, td, 7.15, 14);
    }
    for (const [tc, td] of [[-3.6, 1], [3.6, -1]] as [number, number][]) {
      addQuoinColumn(tc, td, frontOut, 13);
    }

    // ---- 玄関（アーチ戸・半円欄間・石の柱・3段ステップ・リース・ランタン・看板） ----
    {
      const doorY = G + 2.55;
      const dp = at(0, frontOut + 0.03, doorY);
      windowItems.push({ x: dp.x, y: doorY, z: dp.z, sx: 2.5, sy: 3.8, sz: 1, rotY: frontRot, color: '#ffe2b0' });
      trimFront(-1.35, frontOut + 0.16, G + 0.55, G + 4.55, 0.22, 0.3);
      trimFront(1.35, frontOut + 0.16, G + 0.55, G + 4.55, 0.22, 0.3);
      trimFront(0, frontOut + 0.16, G + 4.45, G + 4.65, 2.9, 0.32);
      trimFront(0, frontOut + 0.18, G, G + 0.55, 3.3, 0.4);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.18, 8, 26, Math.PI), trim);
      const ap = at(0, frontOut + 0.22, G + 4.55);
      arc.position.set(ap.x, ap.y, ap.z);
      arc.rotation.y = frontRot;
      arc.name = 'chateau-door-arch';
      scene.add(arc);
      trimFront(0, frontOut + 0.24, G + 6.05, G + 6.52, 0.58, 0.36);
      for (const t of [-1.95, 1.95]) {
        trimFront(t, frontOut + 0.2, G + 0.25, G + 4.62, 0.44, 0.44);
        trimFront(t, frontOut + 0.2, G, G + 0.5, 0.66, 0.62);
        trimFront(t, frontOut + 0.2, G + 4.36, G + 4.8, 0.64, 0.42);
      }
      const fan = new THREE.Mesh(new THREE.CircleGeometry(1.45, 24, 0, Math.PI), mats.glowWarm);
      const fp = at(0, frontOut + 0.18, G + 4.55);
      fan.position.set(fp.x, fp.y, fp.z);
      fan.rotation.y = frontRot;
      fan.name = 'chateau-door-fanlight';
      scene.add(fan);
      for (const [off, h, w] of [[0.55, 0.32, 5.4], [1.1, 0.2, 6.1], [1.65, 0.1, 6.8]] as [number, number, number][]) {
        trimBoxAt(0, frontOut + off, G, G + h, w, 0.62);
      }
      const wp = at(0, frontOut + 0.26, G + 2.85);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.13, 8, 24), mats.foliage);
      wreath.position.set(wp.x, wp.y, wp.z);
      wreath.rotation.y = frontRot;
      wreath.name = 'chateau-door-wreath';
      scene.add(wreath);
      const bow = at(0, frontOut + 0.2, G + 2.5);
      addBox(scene, { material: mats.brick, cx: bow.x, cz: bow.z, sx: 0.32, sy: 0.22, sz: 0.07, y0: G + 2.42, y1: G + 2.64, rotY: chateauRot, name: 'chateau-door-bow' });
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const lp = at(Math.cos(a) * 0.55, frontOut + 0.18, G + 2.85 + Math.sin(a) * 0.55);
        ctx.addGold(lp.x, lp.y, lp.z);
      }
      for (const t of [-2.6, 2.6]) {
        trimBoxAt(t, frontOut + 0.42, G + 1.4, G + 4.35, 0.08, 0.08);
        const lp = at(t, frontOut + 0.46, G + 4.55);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), mats.glowSoft);
        lamp.position.set(lp.x, lp.y, lp.z);
        lamp.rotation.y = frontRot;
        lamp.name = 'chateau-entrance-lantern';
        scene.add(lamp);
        ctx.addSparkle(lp.x, lp.y, lp.z);
      }
      // 正面の創作看板（フリーズに載せる）
      const sp = at(0, frontOut + 0.42, G + 12.85);
      addGardenSign(ctx, 'chateau', 4.5, 0.58, sp.x, G + 12.85, sp.z, frontRot);
    }

    // ---- ドーマー窓（角パヴィリオン・中央屋根の丸窓・側面・背面） ----
    for (const s of [-1, 1]) {
      const da = s * 9.0;
      trimBoxAt(da, 5.95, G + 14.25, G + 15.95, 1.75, 1.35);
      const wp = at(da, 6.66, G + 15.05);
      windowItems.push({ x: wp.x, y: G + 15.05, z: wp.z, sx: 0.95, sy: 1.05, sz: 1, rotY: frontRot, color: '#ffe6bd' });
      const dr = at(da, 5.95, 0);
      addPyramidRoof(scene, roofSlate, dr.x, dr.z, 1.05, 0.86, G + 15.95, 0.78, chateauRot, 'chateau-corner-dormer-roof');
      trimFront(da, 6.62, G + 15.72, G + 15.98, 1.5, 0.25);
      // R8.32: アーチ型の石のまぐさ・要石・両脇の持送り
      const ah = at(da, 6.68, 0);
      archTrimItems.push({ x: ah.x, y: G + 15.52, z: ah.z, sx: 1.5, sy: 0.58, sz: 1, rotY: frontRot });
      trimFront(da, 6.72, G + 15.8, G + 16.02, 0.26, 0.3);
      for (const side of [-1, 1]) {
        trimFront(da + side * 0.98, 6.6, G + 14.18, G + 15.9, 0.18, 0.24);
        trimFront(da + side * 0.62, 6.74, G + 15.42, G + 15.72, 0.3, 0.22);
        ctx.addGold(ah.x + Q.x * side * 0.55, G + 15.6, ah.z + Q.z * side * 0.55);
      }
      snowItems.push({ x: dr.x, y: G + 16.55, z: dr.z, sx: 0.85, sy: 0.1, sz: 0.65, rotY: chateauRot });
      ctx.addSparkle(wp.x, wp.y, wp.z);
    }
    // R8.32: 中央屋根の正面は、石の枠を持つ丸窓（オイユ・ド・ブフ）を左右2つずつ
    {
      const oculusColors = ['#f7c27a', '#ffe4b3', '#6f7f92', '#ffd28f'];
      let oi = 0;
      for (const s of [-1, 1]) {
        for (const j of [-1, 1]) {
          const da = s * (4.8 + j * 0.56);
          // 正面からも見えるよう、屋根の裾（コーニスのすぐ上）に下ろして置く
          const cy = G + 12.75;
          // 小さな石のドーマー枠とスレート帽
          trimBoxAt(da, 5.8, cy - 0.5, cy + 0.5, 1.0, 0.62);
          const cap = at(da, 5.78, 0);
          slateItems.push({ x: cap.x, y: cy + 0.59, z: cap.z, sx: 1.3, sy: 0.16, sz: 0.84, rotY: chateauRot });
          snowItems.push({ x: cap.x, y: cy + 0.71, z: cap.z, sx: 0.98, sy: 0.08, sz: 0.56, rotY: chateauRot });
          // 丸窓のガラス面・石のリング・アーチのまぐさ
          const gp = at(da, 6.15, cy);
          oculusItems.push({ x: gp.x, y: cy, z: gp.z, sx: 1, sy: 1, sz: 1, rotY: frontRot, color: oculusColors[oi % oculusColors.length] });
          oculusRingItems.push({ x: gp.x, y: cy, z: gp.z, sx: 1, sy: 1, sz: 1, rotY: frontRot });
          const hp = at(da, 6.19, 0);
          archTrimItems.push({ x: hp.x, y: cy + 0.16, z: hp.z, sx: 1.0, sy: 0.54, sz: 1, rotY: frontRot });
          trimBoxAt(da, 6.22, cy + 0.4, cy + 0.56, 0.2, 0.24);
          ctx.addGold(gp.x, cy + 0.5, gp.z);
          if (oi % 2 === 0) ctx.addSparkle(gp.x, cy + 0.54, gp.z);
          oi++;
        }
      }
    }
    // R8.32: 角パヴィリオンの外側面（南東・北西端）の小さなドーマー
    for (const s of [-1, 1]) {
      trimSide(s * 11.65, 0.25, G + 14.55, G + 16.05, 1.5, 1.3);
      const wp = at(s * 12.335, 0.25, G + 15.25);
      windowItems.push({ x: wp.x, y: G + 15.25, z: wp.z, sx: 0.85, sy: 1.0, sz: 1, rotY: s > 0 ? sideRotPos : sideRotNeg, color: '#ffe4bb' });
      const dr = at(s * 11.65, 0.25, 0);
      addPyramidRoof(scene, roofSlate, dr.x, dr.z, 0.95, 0.82, G + 16.05, 0.72, chateauRot, 'chateau-side-dormer-roof');
      trimSide(s * 12.3, 0.25, G + 15.86, G + 16.08, 1.25, 0.22);
      snowItems.push({ x: dr.x, y: G + 16.62, z: dr.z, sx: 0.75, sy: 0.09, sz: 0.65, rotY: chateauRot });
      ctx.addSparkle(wp.x, wp.y, wp.z);
    }
    // R8.32: 背面（南西向き）の屋根のドーマー2基
    for (const s of [-1, 1]) {
      const da = s * 4.75;
      trimBoxAt(da, -4.6, G + 12.75, G + 14.25, 1.3, 1.3);
      const wp = at(da, -5.27, G + 13.45);
      windowItems.push({ x: wp.x, y: G + 13.45, z: wp.z, sx: 0.8, sy: 1.0, sz: 1, rotY: frontRot + Math.PI, color: '#ffe4bb' });
      const dr = at(da, -4.6, 0);
      addPyramidRoof(scene, roofSlate, dr.x, dr.z, 0.82, 0.78, G + 14.25, 0.7, chateauRot, 'chateau-rear-dormer-roof');
      trimFront(da, -5.24, G + 14.1, G + 14.3, 1.15, 0.22);
      snowItems.push({ x: dr.x, y: G + 14.82, z: dr.z, sx: 0.68, sy: 0.09, sz: 0.58, rotY: chateauRot });
      ctx.addSparkle(wp.x, wp.y, wp.z);
    }

    // ---- 煙突（R8.32: 正面に高く立つ石の煙突2本＋S字スクロール、低めの石の煙突2本） ----
    {
      const addStoneChimney = (tc: number, to: number, yBase: number, yTop: number, wAlong: number, wOut: number, scroll: boolean, pots: number): void => {
        const p = at(tc, to, 0);
        trimItems.push({ x: p.x, y: G + (yBase + yTop) / 2, z: p.z, sx: wAlong, sy: yTop - yBase, sz: wOut, rotY: chateauRot });
        // 笠と雪
        trimItems.push({ x: p.x, y: G + yTop + 0.14, z: p.z, sx: wAlong + 0.42, sy: 0.28, sz: wOut + 0.34, rotY: chateauRot });
        snowItems.push({ x: p.x, y: G + yTop + 0.34, z: p.z, sx: wAlong + 0.26, sy: 0.12, sz: wOut + 0.2, rotY: chateauRot });
        // 黒い円筒の煙突口
        const potOffsets = pots === 2 ? [-wAlong * 0.24, wAlong * 0.24] : [0];
        for (const off of potOffsets) {
          const cp = at(tc + off, to, 0);
          ironItems.push({ x: cp.x, y: G + yTop + 0.66, z: cp.z, sx: 0.24, sy: 0.52, sz: 0.24, rotY: chateauRot });
        }
        // 正面の鉄のスクロール（上下2つの半円アーチ）
        if (scroll) {
          const faceOut = to + wOut / 2 + 0.09;
          const upper = at(tc, faceOut, G + yTop - 0.95);
          archIronItems.push({ x: upper.x, y: upper.y, z: upper.z, sx: 0.6, sy: 0.56, sz: 1, rotY: frontRot });
          const lower = at(tc, faceOut, G + yTop - 1.52);
          archIronItems.push({ x: lower.x, y: lower.y, z: lower.z, sx: 0.6, sy: 0.56, sz: 1, rotY: frontRot, rz: Math.PI });
        }
        ctx.addSparkle(p.x, G + yTop + 0.35, p.z);
      };
      addStoneChimney(-2.6, 0.15, 15.2, 20.05, 1.15, 0.95, true, 2);
      addStoneChimney(2.6, 0.15, 15.2, 20.05, 1.15, 0.95, true, 2);
      addStoneChimney(-6.85, -2.2, 15.6, 19.35, 0.85, 0.72, false, 1);
      addStoneChimney(6.85, -2.2, 15.6, 19.35, 0.85, 0.72, false, 1);
    }

    // ---- 前庭の石の欄干（中央の赤絨毯軸は空ける） ----
    const outB = 13.4;
    const balSegs: [number, number][] = [[-9.8, -2.3], [2.3, 9.8]];
    for (const [t0, t1] of balSegs) {
      const mid = (t0 + t1) / 2;
      const len = t1 - t0;
      trimBoxAt(mid, outB, G, G + 0.28, len, 0.5);
      trimBoxAt(mid, outB, G + 0.95, G + 1.1, len, 0.42);
      const nBal = Math.max(2, Math.floor((len - 0.7) / 0.48));
      for (let i = 0; i < nBal; i++) {
        const tt = t0 + 0.35 + ((i + 0.5) / nBal) * (len - 0.7);
        const p = at(tt, outB, G + 0.615);
        balusterItems.push({ x: p.x, y: p.y, z: p.z, sx: 0.17, sy: 0.67, sz: 0.17, rotY: chateauRot });
      }
      const a = at(t0, outB, 0);
      const b = at(t1, outB, 0);
      collision.addWall(a.x, a.z, b.x, b.z, 'chateau-balustrade');
    }
    for (const t of [-9.8, -6.05, -2.3, 2.3, 6.05, 9.8]) {
      trimBoxAt(t, outB, G, G + 1.4, 0.56, 0.56);
      trimBoxAt(t, outB, G + 1.4, G + 1.54, 0.72, 0.72);
      const p = at(t, outB, G + 1.75);
      finialItems.push({ x: p.x, y: p.y, z: p.z, sx: 0.42, sy: 0.42, sz: 0.42 });
      snowItems.push({ x: p.x, y: G + 1.99, z: p.z, sx: 0.34, sy: 0.08, sz: 0.34, rotY: t });
      collision.addBoxCenter(p.x, p.z, 0.6, 0.6, 'chateau-balustrade-post');
      ctx.addSparkle(p.x, G + 2.0, p.z);
    }

    // ---- 赤絨毯のランナー（正面から時計広場側へ約18m）と真鍮の縁 ----
    {
      const rc = at(0, frontOut + 11.0, 0);
      addBox(scene, { material: runnerMat, cx: rc.x, cz: rc.z, sx: 2.3, sy: 0.02, sz: 18.0, y0: G + 0.055, y1: G + 0.075, rotY: chateauRot, name: 'chateau-red-runner' });
      for (const along of [-1.18, 1.18]) {
        const ep = at(along, frontOut + 11.0, 0);
        addBox(scene, { material: mats.metalBrass, cx: ep.x, cz: ep.z, sx: 0.05, sy: 0.035, sz: 18.0, y0: G + 0.065, y1: G + 0.1, rotY: chateauRot, name: 'chateau-red-runner-trim' });
      }
    }

    // ---- 絨毯の脇の常緑トピアリー（欄干の外側に2本） ----
    for (const [along, th, seed] of [[-5.0, 4.2, 8311], [5.0, 4.4, 8312]] as [number, number, number][]) {
      const tp = at(along, 15.2, 0);
      props.addTree({ x: tp.x, z: tp.z, baseY: G, height: th, style: 'evergreen', lights: 105, seed, leafScale: 0.86 });
      ctx.addSparkle(tp.x, G + th + 0.12, tp.z);
      collision.addBoxCenter(tp.x, tp.z, 0.95, 0.95, 'chateau-topiary');
      snowItems.push({ x: tp.x, y: G + 0.14, z: tp.z, sx: 0.78, sy: 0.25, sz: 0.67, rotY: along });
    }

    // ---- コーニス・屋根まわりの電飾 ----
    for (let i = 0; i <= 26; i++) {
      const t = (i / 26 - 0.5) * (bigW - 0.3);
      const g = at(t, 7.62, G + 11.55);
      ctx.addGold(g.x, g.y, g.z);
      if (i % 4 === 0) ctx.addSparkle(g.x, g.y + 0.03, g.z);
    }
    for (let i = 0; i <= 18; i++) {
      const t = (i / 18 - 0.5) * (pavW + 0.3);
      const g = at(t, frontOut + 0.47, G + 13.22);
      ctx.addGold(g.x, g.y, g.z);
      if (i % 3 === 0) ctx.addSparkle(g.x, g.y + 0.03, g.z);
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 8; i++) {
        const t = s * 9.0 + (i / 8 - 0.5) * 5.4;
        const g = at(t, 7.58, G + 13.16);
        ctx.addGold(g.x, g.y, g.z);
        if (i % 2 === 0) ctx.addSparkle(g.x, g.y + 0.03, g.z);
      }
    }

    // ---- コーニスと屋根の雪 ----
    {
      const srng = createRng(8231);
      for (let i = 0; i < 16; i++) {
        if (srng.chance(0.2)) continue;
        const t = ((i + 0.5) / 16 - 0.5) * (bigW - 0.6);
        const p = at(t, 7.55, G + 11.98);
        snowItems.push({ x: p.x, y: p.y, z: p.z, sx: srng.range(0.5, 0.9), sy: srng.range(0.1, 0.16), sz: srng.range(0.3, 0.5), rotY: chateauRot + srng.range(-0.25, 0.25) });
      }
      for (let i = 0; i < 8; i++) {
        if (srng.chance(0.2)) continue;
        const t = ((i + 0.5) / 8 - 0.5) * (pavW + 0.2);
        const p = at(t, frontOut + 0.42, G + 13.2);
        snowItems.push({ x: p.x, y: p.y, z: p.z, sx: srng.range(0.4, 0.7), sy: srng.range(0.09, 0.14), sz: srng.range(0.26, 0.4), rotY: chateauRot });
      }
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          if (srng.chance(0.25)) continue;
          const t = s * 9.0 + ((i + 0.5) / 6 - 0.5) * 5.2;
          const p = at(t, 7.58, G + 13.6);
          snowItems.push({ x: p.x, y: p.y, z: p.z, sx: srng.range(0.42, 0.72), sy: srng.range(0.09, 0.14), sz: srng.range(0.28, 0.42), rotY: chateauRot });
        }
      }
    }

    // ---- インスタンスをまとめて構築 ----
    {
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      addInstances(scene, boxGeo, trim, trimItems, 'chateau-trim');
      addInstances(scene, new THREE.PlaneGeometry(1, 1), windowMat, windowItems, 'chateau-windows');
      addInstances(scene, boxGeo, iron, ironItems, 'chateau-iron');
      addInstances(scene, new THREE.CylinderGeometry(0.5, 0.38, 1, 8), trim, balusterItems, 'chateau-balusters');
      addInstances(scene, new THREE.SphereGeometry(0.5, 12, 8), trim, finialItems, 'chateau-finials');
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowMat, snowItems, 'chateau-facade-snow');
      // R8.32: 棟のクレスト飾り・アーチまぐさ・鉄のスクロール・丸窓・スレートの帽
      addInstances(scene, new THREE.SphereGeometry(0.5, 6, 5), iron, crestFinialItems, 'chateau-crest-finials');
      addInstances(scene, new THREE.TorusGeometry(0.5, 0.1, 6, 14, Math.PI), trim, archTrimItems, 'chateau-arch-hoods');
      addInstances(scene, new THREE.TorusGeometry(0.5, 0.1, 6, 14, Math.PI), iron, archIronItems, 'chateau-iron-scrolls');
      addInstances(scene, new THREE.CircleGeometry(0.3, 16), oculusMat, oculusItems, 'chateau-oculus-glass');
      addInstances(scene, new THREE.TorusGeometry(0.35, 0.075, 6, 18), trim, oculusRingItems, 'chateau-oculus-frame');
      addInstances(scene, boxGeo, roofSlate, slateItems, 'chateau-slate-trim');
    }

    // ---- 当たり判定（本体・正面張り出し・生け垣） ----
    addPolygonColliders(collision, rectCorners(cx, cz, bigW + 0.3, bigD + 0.3, chateauRot), 'chateau-main');
    addPolygonColliders(collision, rectCorners(pav.x, pav.z, pavW + 0.2, pavD + 0.2, chateauRot), 'chateau-front');
    for (const sgn of [-1, 1]) {
      const p = at(sgn * 7.6, 11.7, 0);
      addBox(scene, { material: mats.foliageLit, cx: p.x, cz: p.z, sx: 4.4, sy: 0.9, sz: 1.0, y0: G + 0.3, y1: G + 1.2, rotY: chateauRot, name: 'chateau-parterre-hedge' });
      addBox(scene, { material: mats.stoneLight, cx: p.x, cz: p.z, sx: 4.7, sy: 0.32, sz: 1.3, y0: G, y1: G + 0.32, rotY: chateauRot, name: 'chateau-parterre-box' });
      collision.addBoxCenter(p.x, p.z, 4.7, 1.3, 'chateau-parterre');
    }

    // ---- シャトー前の照明（暖色） ----
    const cl = new THREE.PointLight('#ffd0a0', 250, 34, 1.5);
    const clp = at(0, 15.0, G + 6.2);
    cl.position.set(clp.x, clp.y, clp.z);
    scene.add(cl);
    ctx.addPointLight(cl, 250, 175);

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
    addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 2.95, height: 3.9, count: 5, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowWarm2, mats.windowWarm, mats.windowCool, mats.windowWarm2], margin: 1.0, offset: 0.15, aspect: 1.3, name: 'garden-hall-lower-window' });
    addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 8.45, height: 2.6, count: 5, material: mats.windowWarm2, materials: [mats.windowWarm2, mats.windowCool, mats.windowWarm, mats.windowWarm2, mats.windowDim], margin: 1.0, offset: 0.15, aspect: 1.15, name: 'garden-hall-lower-window-upper' });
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
    // R8: ガーデンホールの地上ファサードに石の付柱・窓枠・庇の吊り灯・赤絨毯・常緑樹を足し、平板な大壁をやめる
    {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const nl = Math.hypot(n.x, n.z);
      const nx = n.x / nl;
      const nz = n.z / nl;
      const faceRot = -Math.atan2(tz, tx);
      const nRot = Math.atan2(nx, nz);
      const hAt = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({ x: a.x + tx * d + nx * out, y, z: a.z + tz * d + nz * out });
      const hallTrim = sharedMat('gardenHallTrim', () => new THREE.MeshStandardMaterial({ color: '#dcc9aa', roughness: 0.76, metalness: 0.03, emissive: '#473823', emissiveIntensity: 0.28 })) as THREE.Material;
      const bay = (len - 2.0) / 5;
      // 6 本の付柱（両端と窓の間）＋台座・柱頭
      for (let i = 0; i <= 5; i++) {
        const d = 1.0 + bay * i;
        const p = hAt(d, 0.2, G + 6.1);
        addBox(scene, { material: hallTrim, cx: p.x, cz: p.z, sx: 0.56, sz: 0.48, y0: G + 0.1, y1: G + 12.1, rotY: faceRot, name: 'garden-hall-pilaster' });
        addBox(scene, { material: hallTrim, cx: p.x, cz: p.z, sx: 0.78, sz: 0.66, y0: G, y1: G + 0.55, rotY: faceRot, name: 'garden-hall-pilaster-base' });
        addBox(scene, { material: hallTrim, cx: p.x, cz: p.z, sx: 0.74, sz: 0.62, y0: G + 11.75, y1: G + 12.25, rotY: faceRot, name: 'garden-hall-pilaster-cap' });
      }
      // 腰の石帯・2 階の境の石帯・上のコーニス（窓の段に重ならない高さ）
      for (const [yy, hh, depth] of [[0.7, 0.7, 0.34], [5.82, 0.34, 0.44], [10.8, 0.4, 0.5], [12.25, 0.45, 0.58]] as [number, number, number][]) {
        const p = hAt(len / 2, 0.16, G + yy + hh / 2);
        addBox(scene, { material: yy === 0.7 || yy === 12.25 ? mats.stoneDark : hallTrim, cx: p.x, cz: p.z, sx: len + 0.35, sz: depth, y0: G + yy, y1: G + yy + hh, rotY: faceRot, name: 'garden-hall-belt-course' });
      }
      // 各窓のガラス桟（縦 1 本・横 2 本）と石の窓台・まぐさ
      for (let i = 0; i < 5; i++) {
        const dc = 1.0 + bay * (i + 0.5);
        for (const [yy, hh] of [[G + 2.95, 3.9], [G + 8.45, 2.6]] as [number, number][]) {
          const c = hAt(dc, 0.2, yy);
          addBox(scene, { material: mats.woodDark, cx: c.x, cz: c.z, sx: 0.12, sz: 0.16, y0: yy - hh / 2, y1: yy + hh / 2, rotY: faceRot, name: 'garden-hall-window-mullion' });
          for (const frac of [-0.23, 0.2]) {
            const b = hAt(dc, 0.2, yy + hh * frac);
            addBox(scene, { material: mats.woodDark, cx: b.x, cz: b.z, sx: bay * 0.7, sz: 0.14, y0: yy + hh * frac - 0.05, y1: yy + hh * frac + 0.05, rotY: faceRot, name: 'garden-hall-window-transom' });
          }
          const sill = hAt(dc, 0.22, yy - hh / 2 - 0.08);
          addBox(scene, { material: hallTrim, cx: sill.x, cz: sill.z, sx: bay * 0.82, sz: 0.3, y0: yy - hh / 2 - 0.16, y1: yy - hh / 2, rotY: faceRot, name: 'garden-hall-window-sill' });
          const lint = hAt(dc, 0.2, yy + hh / 2 + 0.1);
          addBox(scene, { material: hallTrim, cx: lint.x, cz: lint.z, sx: bay * 0.86, sz: 0.32, y0: yy + hh / 2, y1: yy + hh / 2 + 0.2, rotY: faceRot, name: 'garden-hall-window-lintel' });
        }
      }
      // 入口の両脇を飾るランタン（真鍮の腕と暖色のグローブ）
      for (const d of [1.0 + bay * 2.0 - 0.34, 1.0 + bay * 3.0 + 0.34]) {
        const arm = hAt(d, 0.55, G + 4.55);
        addBox(scene, { material: mats.metalDark, cx: arm.x, cz: arm.z, sx: 0.08, sz: 0.62, y0: G + 4.5, y1: G + 4.58, rotY: faceRot, name: 'garden-hall-lantern-arm' });
        const lp = hAt(d, 0.86, G + 4.35);
        const g = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), mats.glowSoft);
        g.position.set(lp.x, lp.y, lp.z);
        g.name = 'garden-hall-lantern';
        scene.add(g);
        ctx.addSparkle(lp.x, lp.y, lp.z);
      }
      // 既存の庇に真鍮の縁取りと吊り下げグローブ 5 灯、屋根の雪
      {
        const cp = hAt(len / 2, 1.2, G + 5.12);
        addBox(scene, { material: mats.metalBrass, cx: cp.x + nx * 1.14, cz: cp.z + nz * 1.14, sx: len * 0.62 + 0.1, sz: 0.12, y0: G + 4.94, y1: G + 5.06, rotY: faceRot, name: 'garden-hall-canopy-brass' });
        for (let i = 0; i < 5; i++) {
          const d = 1.0 + bay * (i + 0.5);
          const pp = hAt(d, 1.2, G + 4.3);
          addBox(scene, { material: mats.metalBrass, cx: pp.x + nx * 1.05, cz: pp.z + nz * 1.05, sx: 0.04, sz: 0.04, y0: G + 4.5, y1: G + 4.95, rotY: faceRot, name: 'garden-hall-pendant-rod' });
          const gg = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), mats.glowSoft);
          gg.position.set(pp.x + nx * 1.05, G + 4.34, pp.z + nz * 1.05);
          gg.name = 'garden-hall-pendant-globe';
          scene.add(gg);
          ctx.addSparkle(pp.x + nx * 1.05, G + 4.34, pp.z + nz * 1.05);
        }
        const sp = hAt(len * 0.31, 1.2, G + 6.6);
        addBox(scene, { material: mats.metalDark, cx: sp.x, cz: sp.z, sx: len * 0.2, sz: 0.16, y0: G + 5.32, y1: G + 5.5, rotY: faceRot, name: 'garden-hall-sign-bracket' });
      }
      // 赤絨毯のランナー（正面入口から広場へ約 12m）と両脇の常緑樹
      const runnerMat = new THREE.MeshStandardMaterial({ color: '#7a1c23', roughness: 0.88, metalness: 0.03, emissive: '#3a0c10', emissiveIntensity: 0.3 });
      const rp = hAt(len / 2, 7.0, G + 0.068);
      addBox(scene, { material: runnerMat, cx: rp.x, cz: rp.z, sx: 2.6, sy: 0.04, y1: G + 0.088, sz: 11.0, y0: G + 0.048, rotY: faceRot, name: 'garden-hall-red-runner' });
      for (const off of [-1.33, 1.33]) {
        const ep = hAt(len / 2 + off, 7.0, G + 0.07);
        addBox(scene, { material: mats.metalBrass, cx: ep.x, cz: ep.z, sx: 0.05, sz: 11.0, y0: G + 0.055, y1: G + 0.09, rotY: faceRot, name: 'garden-hall-red-runner-trim' });
      }
      for (const [d, out, th, seed] of [[len / 2 - 3.3, 4.8, 3.8, 8611], [len / 2 + 3.3, 4.8, 3.8, 8612]] as [number, number, number, number][]) {
        const tp = hAt(d, out, G);
        props.addTree({ x: tp.x, z: tp.z, baseY: G, height: th, style: 'evergreen', lights: 88, seed, leafScale: 0.78 });
        ctx.addSparkle(tp.x, G + th + 0.1, tp.z);
        collision.addBoxCenter(tp.x, tp.z, 0.86, 0.86, 'garden-hall-tree');
      }
      // ファサード前の植栽台（石のプランターと低い常緑）。R8.40 で東端の駐車・搬入アンダークロフトを設けたため西側2台のみ
      for (const d of [36.0, 43.2]) {
        const pp = hAt(d, 2.4, G);
        addBox(scene, { material: mats.stoneDark, cx: pp.x, cz: pp.z, sx: 1.9, sz: 1.9, y0: G, y1: G + 0.7, rotY: faceRot, name: 'garden-hall-planter' });
        addBox(scene, { material: mats.foliageLit, cx: pp.x, cz: pp.z, sx: 1.6, sz: 1.6, y0: G + 0.7, y1: G + 1.35, rotY: faceRot, name: 'garden-hall-planter-hedge' });
        const snow = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 5), sharedSnowMat());
        snow.scale.set(1.05, 0.24, 1.05);
        snow.position.set(pp.x, G + 1.42, pp.z);
        scene.add(snow);
        collision.addBoxCenter(pp.x, pp.z, 1.1, 1.1, 'garden-hall-planter');
      }
      // コーニスと電飾・雪
      for (let i = 0; i <= 28; i++) {
        const d = (i / 28) * len;
        const p = hAt(d, 0.55, G + 12.28);
        ctx.addGold(p.x, p.y, p.z);
        if (i % 4 === 0) ctx.addSparkle(p.x, p.y + 0.03, p.z);
      }
      const snowItems: InstanceItem[] = [];
      const srng = createRng(8633);
      for (let i = 0; i < 16; i++) {
        if (srng.chance(0.2)) continue;
        const p = hAt(((i + 0.5) / 16) * len, 0.42, G + 12.52);
        snowItems.push({ x: p.x, y: p.y, z: p.z, sx: srng.range(0.45, 0.8), sy: srng.range(0.09, 0.14), sz: srng.range(0.28, 0.42), rotY: faceRot + srng.range(-0.2, 0.2) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'garden-hall-cornice-snow');
      void nRot;
    }
    // ---- R8.35 (F-06): ガーデンホールの角張ったガラスキャノピー・ガラスロビー・花崗岩ファサード ----
    {
      const ha = { x: 437.0, z: 615.5 };
      const hb = { x: 403.0, z: 648.0 };
      const hdx = hb.x - ha.x;
      const hdz = hb.z - ha.z;
      const hlen = Math.hypot(hdx, hdz);
      const htx = hdx / hlen;
      const htz = hdz / hlen;
      const hnl = Math.hypot(0.72, 0.69);
      const hnx = 0.72 / hnl;
      const hnz = 0.69 / hnl;
      const hRot = -Math.atan2(htz, htx);
      const hAt = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({
        x: ha.x + htx * d + hnx * out,
        y,
        z: ha.z + htz * d + hnz * out,
      });
      const granite = mats.b22PinkGranite;
      const tealFrame = mats.b5TealSteel;
      const lobbyGlass = sharedMat('gardenHallLobbyGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#86b7b3',
          roughness: 0.08,
          metalness: 0.42,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          side: THREE.DoubleSide,
          emissive: '#2d5752',
          emissiveIntensity: 0.62,
          envMap: tex.nightEnv,
          envMapIntensity: 1.25,
        }),
      ) as THREE.Material;
      const graniteItems: InstanceItem[] = [];
      const lobbyFrameItems: InstanceItem[] = [];
      const canopyFrameItems: InstanceItem[] = [];

      // ---- 1. ガラスロビー（正面入口の張り出し。5面のファセット硝子張り） ----
      const plan = [
        { d: 17.7, out: 0.12 },
        { d: 18.0, out: 1.55 },
        { d: 20.9, out: 2.35 },
        { d: 24.2, out: 2.35 },
        { d: 27.0, out: 1.55 },
        { d: 27.3, out: 0.12 },
      ];
      const planW = plan.map((p) => {
        const q = hAt(p.d, p.out, 0);
        return { x: q.x, z: q.z };
      });
      const yBase = G + 0.28;
      const yTop = G + 5.06;
      {
        const lPos: number[] = [];
        const lUv: number[] = [];
        const lIdx: number[] = [];
        for (let i = 0; i < planW.length - 1; i++) {
          const p0 = planW[i];
          const p1 = planW[i + 1];
          const base = lPos.length / 3;
          lPos.push(p0.x, yBase, p0.z, p1.x, yBase, p1.z, p1.x, yTop, p1.z, p0.x, yTop, p0.z);
          lUv.push(0, 0, 1, 0, 1, 1, 0, 1);
          lIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          const dxs = p1.x - p0.x;
          const dzs = p1.z - p0.z;
          const segL = Math.hypot(dxs, dzs);
          const segRot = -Math.atan2(dzs, dxs);
          // 腰の花崗岩の立上り（G〜yBase）
          graniteItems.push({ x: (p0.x + p1.x) / 2, y: G + 0.14, z: (p0.z + p1.z) / 2, sx: segL + 0.08, sy: 0.28, sz: 0.24, rotY: segRot });
          // 上下の鉄骨枠
          for (const [yy0, yy1] of [[yBase, yBase + 0.14], [yTop - 0.1, yTop + 0.06]] as [number, number][]) {
            lobbyFrameItems.push({ x: (p0.x + p1.x) / 2, y: (yy0 + yy1) / 2, z: (p0.z + p1.z) / 2, sx: segL + 0.04, sy: yy1 - yy0, sz: 0.14, rotY: segRot });
          }
          // 側面と正面の途中の扉・縦枠
          collision.addWall(p0.x, p0.z, p1.x, p1.z, 'garden-hall-glass-lobby');
        }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
        lg.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
        lg.setIndex(lIdx);
        lg.computeVertexNormals();
        const lobby = new THREE.Mesh(lg, lobbyGlass);
        lobby.name = 'garden-hall-glass-lobby';
        scene.add(lobby);
        // 縦枠（6頂点＋正面の扉まわり）
        for (let i = 0; i < plan.length; i++) {
          const w = planW[i];
          lobbyFrameItems.push({ x: w.x, y: (yBase + yTop) / 2, z: w.z, sx: 0.13, sy: yTop - yBase, sz: 0.17, rotY: hRot });
        }
        for (const d of [21.25, 22.55, 23.85]) {
          const p = hAt(d, 2.35, 0);
          const w = d === 22.55 ? 0.08 : 0.16;
          lobbyFrameItems.push({ x: p.x, y: (yBase + yTop) / 2, z: p.z, sx: w, sy: yTop - yBase, sz: d === 22.55 ? 0.12 : 0.18, rotY: hRot });
        }
        // 正面の横枠（腰高のガラス桟と扉の上枠）
        for (const [d0, d1] of [[18.0, 20.9], [20.9, 24.2], [24.2, 27.0]] as [number, number][]) {
          const p0 = hAt(d0, 2.35, 0);
          const p1 = hAt(d1, 2.35, 0);
          const dxs = p1.x - p0.x;
          const dzs = p1.z - p0.z;
          const segL = Math.hypot(dxs, dzs);
          const segRot = -Math.atan2(dzs, dxs);
          lobbyFrameItems.push({ x: (p0.x + p1.x) / 2, y: G + 2.12, z: (p0.z + p1.z) / 2, sx: segL, sy: 0.08, sz: 0.07, rotY: segRot });
          if (d0 === 20.9) {
            lobbyFrameItems.push({ x: (p0.x + p1.x) / 2, y: G + 3.98, z: (p0.z + p1.z) / 2, sx: segL, sy: 0.12, sz: 0.1, rotY: segRot });
          }
        }
        // ロビー内部の天井灯（既存キャノピーの下、扉の上）
        const lp = hAt(22.55, 2.12, G + 4.9);
        addBox(scene, { material: mats.glowWarm, cx: lp.x, cz: lp.z, sx: 3.0, sy: 0.08, sz: 0.16, y0: G + 4.86, y1: G + 4.94, rotY: hRot, name: 'garden-hall-lobby-soffit-light' });
        // 正面中央の扉の合わせ目に金色の電飾
        for (let i = 0; i < 7; i++) {
          const g = hAt(22.55, 2.42, G + 0.6 + i * 0.55);
          ctx.addGold(g.x, g.y, g.z);
          if (i === 0) ctx.addSparkle(g.x, g.y, g.z);
        }
      }

      // ---- 2. 角張ったガラスキャノピー（既存クリーム庇の上に重ねる折り紙状のファセット屋根） ----
      {
        const cDs = [14.9, 18.5, 22.55, 26.6, 30.2];
        const attachOut = 2.3;
        const attachY = G + 5.58;
        const eaveOuts = [3.55, 4.85, 3.72, 4.85, 3.55];
        const eaveY = G + 4.74;
        const attachPts = cDs.map((d) => hAt(d, attachOut, attachY));
        const eavePts = cDs.map((d, i) => hAt(d, eaveOuts[i], eaveY));
        const cPos: number[] = [];
        const cUv: number[] = [];
        const cIdx: number[] = [];
        for (let i = 0; i < cDs.length - 1; i++) {
          const A = attachPts[i];
          const B = attachPts[i + 1];
          const C = eavePts[i + 1];
          const D = eavePts[i];
          const base = cPos.length / 3;
          cPos.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, D.x, D.y, D.z);
          cUv.push(0, 0, 1, 0, 1, 1, 0, 1);
          cIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        const cg = new THREE.BufferGeometry();
        cg.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
        cg.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
        cg.setIndex(cIdx);
        cg.computeVertexNormals();
        const canopy = new THREE.Mesh(cg, mats.glassRoof);
        canopy.name = 'garden-hall-angular-canopy';
        scene.add(canopy);
        // 取付側・軒先の水平梁（インスタンス）と斜めの折りリブ（addChordBox）
        const pushBeam = (p0: { x: number; y: number; z: number }, p1: { x: number; y: number; z: number }): void => {
          const dxs = p1.x - p0.x;
          const dzs = p1.z - p0.z;
          const segL = Math.hypot(dxs, dzs);
          canopyFrameItems.push({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2, z: (p0.z + p1.z) / 2, sx: segL + 0.06, sy: 0.13, sz: 0.16, rotY: -Math.atan2(dzs, dxs) });
        };
        for (let i = 0; i < cDs.length - 1; i++) {
          pushBeam(attachPts[i], attachPts[i + 1]);
          pushBeam(eavePts[i], eavePts[i + 1]);
        }
        for (let i = 0; i < cDs.length; i++) {
          addChordBox(scene, attachPts[i], eavePts[i], 0.1, 0.16, tealFrame, 'garden-hall-canopy-rib');
        }
        // 軒先の電飾
        for (let i = 0; i < cDs.length - 1; i++) {
          const p0 = eavePts[i];
          const p1 = eavePts[i + 1];
          const segL = Math.hypot(p1.x - p0.x, p1.z - p0.z);
          const n = Math.max(2, Math.round(segL / 0.85));
          for (let k = 0; k <= n; k++) {
            const t = k / n;
            const gx = p0.x + (p1.x - p0.x) * t + hnx * 0.06;
            const gz = p0.z + (p1.z - p0.z) * t + hnz * 0.06;
            ctx.addGold(gx, eaveY - 0.1, gz);
            if ((i * 5 + k) % 4 === 0) ctx.addSparkle(gx, eaveY - 0.06, gz);
          }
        }
      }

      // ---- 3. 花崗岩のファサード（腰壁・入口を挟む大きな門柱・控え壁） ----
      {
        // 腰壁（幅広のピンク花崗岩）
        const pl = hAt(hlen / 2, 0.22, 0);
        graniteItems.push({ x: pl.x, y: G + 0.6, z: pl.z, sx: hlen - 1.0, sy: 1.2, sz: 0.42, rotY: hRot });
        // ロビーを挟む大きな門柱（2本）＋台座・柱頭
        for (const d of [15.75, 29.25]) {
          const p = hAt(d, 0.86, 0);
          graniteItems.push({ x: p.x, y: (G + G + 13.25) / 2, z: p.z, sx: 1.5, sy: 13.25, sz: 1.25, rotY: hRot });
          graniteItems.push({ x: p.x, y: G + 0.55, z: p.z, sx: 1.85, sy: 1.1, sz: 1.55, rotY: hRot });
          graniteItems.push({ x: p.x, y: G + 12.95, z: p.z, sx: 1.75, sy: 0.6, sz: 1.45, rotY: hRot });
          collision.addBoxCenter(p.x, p.z, 1.7, 1.7, 'garden-hall-granite-pier');
        }
        // ファサードの控え壁（控えめな花崗岩の縦柱）
        for (const d of [5.5, 14.5, 32.5, 41.5]) {
          const p = hAt(d, 0.3, 0);
          graniteItems.push({ x: p.x, y: (G + 1.2 + G + 12.1) / 2, z: p.z, sx: 0.7, sy: 10.9, sz: 0.38, rotY: hRot });
        }
      }

      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, graniteItems, 'garden-hall-granite');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), tealFrame, lobbyFrameItems, 'garden-hall-lobby-frame');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), tealFrame, canopyFrameItems, 'garden-hall-canopy-frame');
    }
    // ---- R8.40 (F-07): ガーデンホール東〜北側の駐車・搬入アンダークロフト（低い格子天井・角柱・サービス扉・バン） ----
    {
      const pa = { x: 437.0, z: 615.5 };
      const pb = { x: 403.0, z: 648.0 };
      const pdx = pb.x - pa.x;
      const pdz = pb.z - pa.z;
      const plen = Math.hypot(pdx, pdz);
      const ptx = pdx / plen;
      const ptz = pdz / plen;
      const pnl = Math.hypot(0.72, 0.69);
      const pnx = 0.72 / pnl;
      const pnz = 0.69 / pnl;
      const pRot = -Math.atan2(ptz, ptx);
      const pSignRot = Math.atan2(pnx, pnz);
      const pAt = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({ x: pa.x + ptx * d + pnx * out, y, z: pa.z + ptz * d + pnz * out });
      const d0 = 0.9;
      const d1 = 12.9;
      const dC = (d0 + d1) / 2;
      const bayW = d1 - d0;
      const depth = 5.3;
      const granite = mats.b22PinkGranite;
      const cream = mats.b5CreamTrim;
      const dark = mats.metalDark;
      const pkGranite: InstanceItem[] = [];
      const pkCream: InstanceItem[] = [];
      const pkDark: InstanceItem[] = [];
      const pkDoors: InstanceItem[] = [];
      const pkGlow: InstanceItem[] = [];
      const pkWindows: InstanceItem[] = [];
      const pkCones: InstanceItem[] = [];
      const terrazzoMat = sharedMat('gardenHallParkingTerrazzo', () =>
        new THREE.MeshStandardMaterial({
          color: '#9a978f', roughness: 0.52, metalness: 0.08, emissive: '#2c2a26', emissiveIntensity: 0.28, envMap: tex.nightEnv, envMapIntensity: 0.35,
        }),
      ) as THREE.Material;
      const ceilingMat = sharedMat('gardenHallParkingCeiling', () =>
        new THREE.MeshStandardMaterial({
          color: '#d6d2c5', roughness: 0.78, metalness: 0.04, emissive: '#3a3830', emissiveIntensity: 0.34,
        }),
      ) as THREE.Material;
      const doorMat = sharedMat('gardenHallParkingDoor', () =>
        new THREE.MeshStandardMaterial({
          color: '#7d8285', roughness: 0.52, metalness: 0.42, emissive: '#25282a', emissiveIntensity: 0.34, envMap: tex.nightEnv, envMapIntensity: 0.4,
        }),
      ) as THREE.Material;
      const coneMat = sharedMat('gardenHallParkingCone', () =>
        new THREE.MeshStandardMaterial({ color: '#d9662b', roughness: 0.7, metalness: 0.03, emissive: '#52220c', emissiveIntensity: 0.4 }),
      ) as THREE.Material;
      const vanMat = sharedMat('gardenHallParkingVan', () =>
        new THREE.MeshStandardMaterial({
          color: '#e2e1d9', roughness: 0.5, metalness: 0.22, emissive: '#3a3934', emissiveIntensity: 0.3, envMap: tex.nightEnv, envMapIntensity: 0.4,
        }),
      ) as THREE.Material;
      const itemAt = (arr: InstanceItem[], d: number, out: number, y: number, sx: number, sy: number, sz: number, rotY = pRot): void => {
        const q = pAt(d, out, y);
        arr.push({ x: q.x, y, z: q.z, sx, sy, sz, rotY });
      };
      // 1. テラゾー床と低い格子天井のスラブ
      const fl = pAt(dC, depth / 2, G + 0.036);
      addPlane(scene, terrazzoMat, bayW + 0.4, depth + 0.2, fl.x, G + 0.036, fl.z, pRot, -Math.PI / 2, 'garden-hall-parking-floor');
      const ce = pAt(dC, depth / 2, 0);
      addBox(scene, { material: ceilingMat, cx: ce.x, cz: ce.z, sx: bayW + 0.5, sz: depth + 0.5, y0: G + 3.42, y1: G + 3.66, rotY: pRot, name: 'garden-hall-parking-ceiling' });
      // 2. ピンク花崗岩の壁・大きな角柱（手前3本・奥2本）・クリーム石の目地
      itemAt(pkGranite, dC, 0.62, G + 1.72, bayW, 3.44, 0.18);
      itemAt(pkDark, dC, 0.72, G + 0.11, bayW, 0.22, 0.05);
      for (const yy of [G + 1.55, G + 2.85]) itemAt(pkCream, dC, 0.72, yy, bayW, 0.05, 0.05);
      for (const dJ of [2.4, 4.9, 7.4, 9.9, 12.4]) itemAt(pkCream, dJ, 0.715, G + 1.72, 0.05, 3.3, 0.05);
      for (const dCol of [1.9, 6.9, 11.9]) {
        const q = pAt(dCol, 4.8, 0);
        itemAt(pkGranite, dCol, 4.8, G + 1.69, 0.95, 3.38, 0.95);
        itemAt(pkDark, dCol, 4.8, G + 0.17, 1.25, 0.34, 1.25);
        collision.addBoxCenter(q.x, q.z, 1.06, 1.06, 'garden-hall-parking-column');
      }
      for (const dCol of [3.9, 10.0]) {
        const q = pAt(dCol, 0.98, 0);
        itemAt(pkGranite, dCol, 0.98, G + 1.65, 0.68, 3.3, 0.68);
        itemAt(pkDark, dCol, 0.98, G + 0.14, 0.9, 0.28, 0.9);
        collision.addBoxCenter(q.x, q.z, 0.8, 0.8, 'garden-hall-parking-column');
      }
      // 背面の壁の当たり判定（プレイヤーが壁にめり込まないように）
      {
        const w0 = pAt(d0, 0.5, 0);
        const w1 = pAt(d1, 0.5, 0);
        collision.addWall(w0.x, w0.z, w1.x, w1.z, 'garden-hall-parking-wall');
      }
      // 3. 金属のサービス扉 2 か所と暖色の小窓、創作サイン
      for (const dDoor of [3.3, 10.4]) {
        for (const sgn of [-1, 1]) {
          itemAt(pkDoors, dDoor + sgn * 0.43, 0.73, G + 1.16, 0.82, 2.22, 0.07);
          itemAt(pkDark, dDoor + sgn * 0.9, 0.74, G + 1.2, 0.08, 2.35, 0.1);
        }
        itemAt(pkDark, dDoor, 0.74, G + 2.36, 1.9, 0.1, 0.12);
        itemAt(pkDark, dDoor, 0.76, G + 0.3, 1.7, 0.22, 0.05);
        itemAt(pkDark, dDoor, 0.76, G + 1.3, 0.06, 0.95, 0.06);
      }
      for (const dW of [5.9, 7.6]) {
        const q = pAt(dW, 0.74, G + 2.12);
        pkWindows.push({ x: q.x, y: G + 2.12, z: q.z, sx: 1.25, sy: 1.05, sz: 1, rotY: pSignRot });
        itemAt(pkDark, dW, 0.73, G + 2.12, 1.4, 1.2, 0.06);
      }
      const sg = pAt(7.0, 0.74, G + 3.04);
      addGardenSign(ctx, 'gardenHallParking', 3.0, 0.54, sg.x, G + 3.04, sg.z, pSignRot);
      // 4. 天井の格子梁・外縁の梁・発光ライン・ダウンライト
      for (const out of [0.35, 1.05, 1.75, 2.45, 3.15, 3.85, 4.55, 5.15]) {
        itemAt(pkDark, dC, out, G + 3.36, bayW, 0.085, 0.09);
      }
      for (let k = 0; k <= 10; k++) {
        const dRib = d0 + 0.35 + k * ((bayW - 0.7) / 10);
        itemAt(pkDark, dRib, depth / 2, G + 3.36, 0.09, 0.085, depth - 0.2);
      }
      itemAt(pkDark, dC, depth - 0.1, G + 3.51, bayW + 0.2, 0.26, 0.14);
      for (const dEdge of [d0 + 0.04, d1 - 0.04]) itemAt(pkDark, dEdge, depth / 2, G + 3.48, 0.14, 0.24, depth);
      for (const out of [1.4, 2.75, 4.1]) {
        itemAt(pkGlow, dC, out, G + 3.38, bayW - 1.2, 0.055, 0.14);
      }
      for (let k = 0; k < 6; k++) {
        const q = pAt(d0 + 1.2 + k * 2.0, k % 2 === 0 ? 1.6 : 3.4, G + 3.32);
        ctx.addSparkle(q.x, G + 3.32, q.z);
      }
      // 5. 駐車中の白いバン（創作の簡略モデル）とカラーコーン
      {
        const vd = 8.7;
        const vout = 2.8;
        const vc = pAt(vd, vout, 0);
        addBox(scene, { material: vanMat, cx: vc.x, cz: vc.z, sx: 4.2, sz: 1.85, y0: G + 0.45, y1: G + 2.2, rotY: pRot, name: 'garden-hall-parking-van' });
        itemAt(pkDark, vd, vout, G + 0.33, 4.0, 0.26, 1.7);
        itemAt(pkDark, vd - 2.12, vout, G + 1.7, 0.07, 0.62, 1.58);
        for (const sgn of [-1, 1]) {
          itemAt(pkDark, vd + sgn * 1.1, vout + 0.93, G + 1.72, 1.5, 0.56, 0.05);
          itemAt(pkDark, vd + sgn * 1.1, vout - 0.93, G + 1.72, 1.5, 0.56, 0.05);
          for (const dd of [-1.35, 1.35]) itemAt(pkDark, vd + dd, vout + sgn * 0.82, G + 0.34, 0.68, 0.68, 0.2);
        }
        itemAt(pkDark, vd + 2.12, vout, G + 0.62, 0.07, 0.22, 1.7);
        for (const sgn of [-1, 1]) {
          const tl = pAt(vd + 2.14, vout + sgn * 0.7, G + 1.15);
          pkGlow.push({ x: tl.x, y: G + 1.15, z: tl.z, sx: 0.06, sy: 0.18, sz: 0.3, rotY: pRot });
        }
        collision.addBoxCenter(vc.x, vc.z, 3.4, 3.4, 'garden-hall-van');
        // カラーコーン
        const coneSpots: [number, number][] = [[2.5, 4.2], [5.5, 4.0], [7.9, 4.35], [10.6, 4.1]];
        for (const [cd, co] of coneSpots) {
          const q = pAt(cd, co, G);
          pkCones.push({ x: q.x, y: G + 0.25, z: q.z, sx: 1, sy: 1, sz: 1 });
          itemAt(pkDark, cd, co, G + 0.03, 0.34, 0.06, 0.34);
          collision.addBoxCenter(q.x, q.z, 0.32, 0.32, 'garden-hall-cone');
        }
      }
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      addInstances(scene, boxGeo, granite, pkGranite, 'garden-hall-parking-granite');
      addInstances(scene, boxGeo, cream, pkCream, 'garden-hall-parking-cream');
      addInstances(scene, boxGeo, dark, pkDark, 'garden-hall-parking-dark');
      addInstances(scene, boxGeo, doorMat, pkDoors, 'garden-hall-parking-doors');
      addInstances(scene, boxGeo, mats.glowWarm, pkGlow, 'garden-hall-parking-glow');
      addInstances(scene, new THREE.PlaneGeometry(1, 1), mats.windowWarm, pkWindows, 'garden-hall-parking-windows');
      addInstances(scene, new THREE.ConeGeometry(0.19, 0.5, 10), coneMat, pkCones, 'garden-hall-parking-cones');
      void plen;
    }
    const hl = new THREE.PointLight('#ffd7ae', 360, 34, 1.4);
    hl.position.set(422.0 + n.x * 2.4, G + 4.8, 630.0 + n.z * 2.4);
    scene.add(hl);
    ctx.addPointLight(hl, 360, 250);
  }

  // ============================================================
  // プラタナス通り（くすのき通りから南西へカーブする並木道）
  // ============================================================
  {
    // R8.19: 車道のアスファルトをやめ、ローズ系の石畳の歩行者空間へ（共通素材 b5RosePaving）
    addRibbon(scene, { material: mats.b5RosePaving, points: PLATANUS_POINTS, halfW: PLATANUS_HALF_W, y: () => G - 0.36, vScale: 4, uvAcross: 2.2, name: 'platanus-road' });
    // 中央の白線はやめて、真鍮の細い象嵌ラインに
    addRibbon(scene, { material: mats.metalBrass, points: PLATANUS_POINTS, halfW: 0.055, y: () => G - 0.345, vScale: 4, name: 'platanus-center-inlay' });
    // 両側の歩道と縁石（ローズがかったクリーム石）
    for (const off of [PLATANUS_HALF_W + 1.35, -(PLATANUS_HALF_W + 1.35)]) {
      addRibbon(scene, { material: createPlaneMat(tex.stonePaving, 1, 1, { roughness: 0.84, color: '#f3dac8' }), points: offsetPoints(PLATANUS_POINTS, off), halfW: 1.35, y: () => G - 0.05, vScale: 2.4, uvAcross: 1.2, name: 'platanus-sidewalk' });
      addRibbon(scene, { material: mats.stoneLight, points: offsetPoints(PLATANUS_POINTS, off + (off > 0 ? -1.3 : 1.3)), halfW: 0.12, y: () => G - 0.02, vScale: 4, name: 'platanus-curb' });
    }
    // R8: 車道と歩道の段差の側面（縁石の立ち上がり）と下敷きを足し、背景色（青）が線状に透けるのを防ぐ
    addRibbon(scene, { material: mats.stoneDark, points: PLATANUS_POINTS, halfW: PLATANUS_HALF_W + 2.95, y: () => G - 0.375, vScale: 4, name: 'platanus-road-underlay' });
    for (const off of [PLATANUS_HALF_W, -PLATANUS_HALF_W]) {
      addWallRibbon(scene, { material: mats.stoneLight, points: PLATANUS_POINTS, offset: off, height: 0.36, y: () => G - 0.37, name: 'platanus-curb-face' });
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
    // R8.29: プラタナス通りの両側に連続する低い生け垣とローズ石の植栽枡（横断歩道・既存植栽台・水景は避ける）
    {
      const sStart = 96;
      const sEnd = totalLen - 8;
      const step = 4.6;
      for (let s = sStart; s < sEnd; s += step) {
        const s1 = Math.min(sEnd, s + step - 0.4);
        if (s1 - s < 1.8) continue;
        const p0 = pointAt(s);
        const p1 = pointAt(s1);
        const midS = (s + s1) / 2;
        const midP = pointAt(midS);
        if (Math.abs(midP.z - 581) < 5.8 || Math.abs(midP.z - 636) < 5.8) continue;
        const n0x = -p0.tz;
        const n0z = p0.tx;
        const n1x = -p1.tz;
        const n1z = p1.tx;
        for (const side of [1, -1] as const) {
          if ((side === 1 && Math.abs(midS - 138.8) < 2.8) || (side === -1 && Math.abs(midS - 233.3) < 2.8)) continue;
          const off = side * (PLATANUS_HALF_W + 3.05);
          const ax = p0.x + n0x * off;
          const az = p0.z + n0z * off;
          const bx = p1.x + n1x * off;
          const bz = p1.z + n1z * off;
          if (side === 1 && Math.hypot((ax + bx) / 2 - 505.0, (az + bz) / 2 - 590.0) < 7.5) continue;
          props.addHedgeLine(ax, az, bx, bz, 0.68, 0.82, G - 0.02, false, true);
        }
      }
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
    // R8.19: 浅い水景（ホテル西側の広場）・ベンチ・ローズ石の植栽台（順路から離れた位置・当たり判定は水景のみ）
    {
      const bx = 505.0;
      const bz = 590.0;
      const basinRot = -Math.atan2(0.832, -0.555);
      const c = Math.cos(basinRot);
      const sn = Math.sin(basinRot);
      const local = (lx: number, lz: number): { x: number; z: number } => ({ x: bx + lx * c + lz * sn, z: bz - lx * sn + lz * c });
      const waterMat = sharedMat('b5Water', () =>
        new THREE.MeshStandardMaterial({ color: '#223b44', roughness: 0.08, metalness: 0.32, emissive: '#0d2026', emissiveIntensity: 0.5, envMap: tex.nightEnv, envMapIntensity: 0.95 }),
      ) as THREE.Material;
      // ローズ石の低い縁（長辺 5.6m・短辺 3.0m・高さ 0.30m）
      for (const lz of [-1.37, 1.37]) {
        const q = local(0, lz);
        addBox(scene, { material: mats.b5RoseStone, cx: q.x, cz: q.z, sx: 5.6, sz: 0.26, y0: G, y1: G + 0.3, rotY: basinRot, name: 'platanus-basin-rim' });
      }
      for (const lx of [-2.67, 2.67]) {
        const q = local(lx, 0);
        addBox(scene, { material: mats.b5RoseStone, cx: q.x, cz: q.z, sx: 0.26, sz: 2.48, y0: G, y1: G + 0.3, rotY: basinRot, name: 'platanus-basin-rim' });
      }
      // 水面（やや暗い反射）
      addBox(scene, { material: waterMat, cx: bx, cz: bz, sx: 5.06, sz: 2.48, y0: G + 0.06, y1: G + 0.16, rotY: basinRot, name: 'platanus-basin-water' });
      // 水中の小さな灯りと波紋風のきらめき
      for (const lx of [-1.6, 1.6]) {
        const q = local(lx, 0);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mats.glowWarm);
        lamp.position.set(q.x, G + 0.19, q.z);
        lamp.name = 'platanus-basin-lamp';
        scene.add(lamp);
        ctx.addSparkle(q.x, G + 0.25, q.z);
      }
      ctx.addSparkle(bx - 1.0, G + 0.22, bz + 0.4);
      ctx.addSparkle(bx + 1.2, G + 0.22, bz - 0.5);
      collision.addBoxCenter(bx, bz, 4.6, 4.6, 'platanus-basin');
      // ベンチ（並木の間の歩道外側）
      const benchSpots: [number, 1 | -1][] = [[125, 1], [165.5, -1], [206, -1], [247, 1], [287, -1]];
      for (const [bs, side] of benchSpots) {
        const p = pointAtS(PLATANUS_POINTS, bs);
        const nx = -p.tz;
        const nz = p.tx;
        const d = side * (PLATANUS_HALF_W + 2.1);
        props.addBench(p.x + nx * d, p.z + nz * d, -Math.atan2(p.tz, p.tx), G - 0.05);
      }
      // ローズ石の低い植栽台（常緑と雪）
      const planterSpots: [number, 1 | -1][] = [[138.8, 1], [233.3, -1]];
      for (const [ps, side] of planterSpots) {
        const p = pointAtS(PLATANUS_POINTS, ps);
        const nx = -p.tz;
        const nz = p.tx;
        const d = side * (PLATANUS_HALF_W + 2.3);
        const px = p.x + nx * d;
        const pz = p.z + nz * d;
        const rot = -Math.atan2(p.tz, p.tx);
        addBox(scene, { material: mats.b5RoseStone, cx: px, cz: pz, sx: 1.8, sz: 0.72, y0: G - 0.05, y1: G + 0.55, rotY: rot, name: 'platanus-rose-planter' });
        addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 1.56, sz: 0.52, y0: G + 0.55, y1: G + 1.02, rotY: rot, name: 'platanus-rose-planter-hedge' });
        const snow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 5), sharedSnowMat());
        snow.scale.set(1.45, 0.2, 0.55);
        snow.position.set(px, G + 1.06, pz);
        snow.rotation.y = rot;
        snow.name = 'platanus-rose-planter-snow';
        scene.add(snow);
      }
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
    (side.map as THREE.Texture).repeat.set(1.0, 1.0);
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
    addPlane(scene, mats.museumLobby, 3.2, 3.6, frontC.x + fwd.x * 0.03, G + 2.0, frontC.z + fwd.z * 0.03, Math.atan2(fwd.x, fwd.z), 0, 'museum-entrance-glass');
    addPlane(scene, mats.museumLobby, 2.6, 3.2, frontC.x + fwd.x * 0.06 + tvec.x * 2.1, G + 2.0, frontC.z + fwd.z * 0.06 + tvec.z * 2.1, Math.atan2(fwd.x, fwd.z), 0, 'museum-entrance-glass-side');
    addBox(scene, { material: mats.metalDark, cx: frontC.x + fwd.x * 0.42, cz: frontC.z + fwd.z * 0.42, sx: 10.6, sy: 0.22, sz: 2.0, y0: G + 4.7, y1: G + 4.92, rotY: vestRot, name: 'museum-entrance-canopy' });
    addBox(scene, { material: mats.glowWarm, cx: frontC.x + fwd.x * 0.4, cz: frontC.z + fwd.z * 0.4, sx: 9.6, sy: 0.06, sz: 0.16, y0: G + 4.63, y1: G + 4.69, rotY: vestRot, name: 'museum-canopy-light' });
    for (let i = 0; i <= 11; i++) {
      const t = (i / 11 - 0.5) * 8.4;
      ctx.addGold(frontC.x + fwd.x * 1.0 + tvec.x * t, G + 4.6, frontC.z + fwd.z * 1.0 + tvec.z * t);
    }
    // R8.42 (F-09): 正面サインを控えめな大きさにし、入口まわりを静かな案内板と石の前庭に整える
    addGardenSign(ctx, 'photoGallery', 4.3, 1.08, frontC.x + fwd.x * 0.09, G + 6.15, frontC.z + fwd.z * 0.09, Math.atan2(fwd.x, fwd.z));
    // 入口まわり（控えめな壁面案内板・小さな縦長サイン・石の前庭。当たり判定なし）
    {
      const wallAt = (t: number, y: number, out = 0.1): { x: number; y: number; z: number } => ({
        x: frontC.x + fwd.x * out + tvec.x * t,
        y,
        z: frontC.z + fwd.z * out + tvec.z * t,
      });
      const faceRot = Math.atan2(fwd.x, fwd.z);
      const inlayItems: InstanceItem[] = [];
      const boardFrames: InstanceItem[] = [];
      const boardPapers: InstanceItem[] = [];
      const pushWall = (arr: InstanceItem[], t: number, y: number, out: number, sx: number, sy: number, sz: number): void => {
        const q = wallAt(t, y, out);
        arr.push({ x: q.x, y, z: q.z, sx, sy, sz, rotY: faceRot });
      };
      // 小さな縦長サイン（旧: 1.15×4.6m の吊り下げ → 0.6×2.5m を入口右脇の壁面へ）
      const vp = wallAt(3.85, G + 3.35, 0.14);
      addPlane(scene, mats.sign_photoGalleryVertical, 0.6, 2.5, vp.x, vp.y, vp.z, faceRot, 0, 'sign-photoGalleryVertical');
      pushWall(boardFrames, 3.85, G + 3.35, 0.1, 0.72, 2.64, 0.06);
      // 壁面の案内板 2 面（左側）と小さな壁灯
      for (const tb of [-3.75, -2.6]) {
        pushWall(boardFrames, tb, G + 2.05, 0.16, 0.92, 1.18, 0.07);
        pushWall(boardPapers, tb, G + 2.05, 0.2, 0.74, 1.0, 0.02);
        ctx.addSparkle(wallAt(tb, G + 2.68, 0.22).x, G + 2.68, wallAt(tb, G + 2.68, 0.22).z);
      }
      pushWall(boardFrames, -3.2, G + 3.15, 0.14, 1.4, 0.12, 0.16);
      pushWall(inlayItems, -3.2, G + 3.04, 0.2, 1.1, 0.06, 0.08);
      // 前庭: 市松に代えて落ち着いた石の舗装と真鍮の象嵌
      const forecourtMat = sharedMat('museumForecourtStone', () =>
        new THREE.MeshStandardMaterial({
          color: '#b9b3a7', roughness: 0.72, metalness: 0.05, emissive: '#322f28', emissiveIntensity: 0.24,
          envMap: tex.nightEnv, envMapIntensity: 0.2,
        }),
      ) as THREE.Material;
      const fp = { x: frontC.x + fwd.x * 1.9, z: frontC.z + fwd.z * 1.9 };
      addBox(scene, { material: forecourtMat, cx: fp.x, cz: fp.z, sx: 5.8, sz: 4.2, y0: G + 0.022, y1: G + 0.048, rotY: vestRot, name: 'museum-forecourt-stone' });
      // 真鍮の縁取りと控えめな目地の象嵌
      for (const lat of [-2.96, 2.96]) {
        const e = { x: fp.x + tvec.x * lat, z: fp.z + tvec.z * lat };
        addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 0.06, sz: 4.34, y0: G + 0.046, y1: G + 0.06, rotY: vestRot, name: 'museum-forecourt-trim' });
      }
      for (const dep of [-2.16, 2.16]) {
        const e = { x: fp.x + fwd.x * dep, z: fp.z + fwd.z * dep };
        addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 5.92, sz: 0.06, y0: G + 0.046, y1: G + 0.06, rotY: vestRot, name: 'museum-forecourt-trim' });
      }
      for (const dep of [-0.75, 0.75]) {
        const e = { x: fp.x + fwd.x * dep, z: fp.z + fwd.z * dep };
        addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 0.04, sz: 4.02, y0: G + 0.049, y1: G + 0.058, rotY: vestRot, name: 'museum-forecourt-inlay' });
      }
      for (const lat of [-1.9, 1.9]) {
        const e = { x: fp.x + tvec.x * lat, z: fp.z + tvec.z * lat };
        addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 0.04, sz: 5.64, y0: G + 0.049, y1: G + 0.058, rotY: vestRot, name: 'museum-forecourt-inlay' });
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, boardFrames, 'museum-notice-frames');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, boardPapers, 'museum-notice-papers');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, inlayItems, 'museum-wall-light');
      void boardFrames;
      void boardPapers;
    }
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
        // R8.19: 赤レンガの迫り石風の扁平アーチと要石・受石
        const faceRot = Math.atan2(n.x, n.z);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 6, 22, Math.PI), mats.brickDark);
        arch.position.set(a.x + tx * d + n.x * 0.14, G + 4.36, a.z + tz * d + n.z * 0.14);
        arch.rotation.y = faceRot;
        arch.scale.set(1, 0.36, 1);
        arch.name = 'brick-end-arch';
        scene.add(arch);
        addBox(scene, { material: mats.b5CreamTrim, cx: a.x + tx * d + n.x * 0.32, cz: a.z + tz * d + n.z * 0.32, sx: 0.36, sz: 0.34, y0: G + 5.02, y1: G + 5.32, rotY: faceRot, name: 'brick-end-arch-keystone' });
        for (const off of [-2.12, 2.12]) {
          addBox(scene, { material: mats.b5CreamTrim, cx: a.x + tx * (d + off) + n.x * 0.26, cz: a.z + tz * (d + off) + n.z * 0.26, sx: 0.34, sz: 0.32, y0: G + 4.18, y1: G + 4.46, rotY: faceRot, name: 'brick-end-arch-springer' });
        }
      }
      addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 7.0, height: 2.0, count: 3, material: mats.glowWarm, margin: 1.5, offset: 0.1, aspect: 1.15, name: 'brick-end-upper-window' });
      // R8.19: 中央ベイ前の低い赤レンガ階段とローズ石の植栽台（当たり判定なし・順路から離れている）
      {
        const cd = margin + bay * 1.5;
        const rot = -Math.atan2(tz, tx);
        for (const [out, w, dep, h] of [[0.55, 4.6, 1.1, 0.3], [1.15, 4.9, 0.6, 0.2], [1.65, 5.2, 0.5, 0.1]] as [number, number, number, number][]) {
          const px = a.x + tx * cd + n.x * out;
          const pz = a.z + tz * cd + n.z * out;
          addBox(scene, { material: mats.brick, cx: px, cz: pz, sx: w, sz: dep, y0: G, y1: G + h, rotY: rot, name: 'brick-end-step' });
          addBox(scene, { material: mats.b5CreamTrim, cx: px + n.x * (dep / 2 + 0.04), cz: pz + n.z * (dep / 2 + 0.04), sx: w + 0.06, sz: 0.12, y0: G + h - 0.05, y1: G + h + 0.02, rotY: rot, name: 'brick-end-step-nosing' });
        }
        for (const t of [-3.25, 3.25]) {
          const px = a.x + tx * (cd + t) + n.x * 0.95;
          const pz = a.z + tz * (cd + t) + n.z * 0.95;
          addBox(scene, { material: mats.b5RoseStone, cx: px, cz: pz, sx: 1.25, sz: 1.25, y0: G, y1: G + 0.62, rotY: rot, name: 'brick-end-planter' });
          addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 1.05, sz: 1.05, y0: G + 0.62, y1: G + 1.12, rotY: rot, name: 'brick-end-planter-hedge' });
          const snow = new THREE.Mesh(new THREE.SphereGeometry(0.52, 8, 5), sharedSnowMat());
          snow.scale.set(1.02, 0.2, 1.02);
          snow.position.set(px, G + 1.16, pz);
          snow.name = 'brick-end-planter-snow';
          scene.add(snow);
        }
      }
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
    // 北西のファサード（JR線路沿いプロムナードに面する）: 入口の灯りと窓・アーチ・階段
    {
      const a = BRICK_END_POLY[3];
      const b = BRICK_END_POLY[0];
      const n = { x: -0.84, z: -0.54 };
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const faceRot = Math.atan2(n.x, n.z);
      const margin = 0.8;
      const bay = (len - margin * 2) / 2;
      addLitWindows(scene, { a, b, nx: n.x, nz: n.z, y: G + 2.55, height: 3.3, count: 2, material: mats.shop_wineShop, materials: [mats.shop_wineShop, mats.shop_record], margin, offset: 0.12, aspect: 1.25, name: 'brick-end-nw-window' });
      addGardenSign(ctx, 'brickEnd', 3.6, 0.95, (a.x + b.x) / 2 + n.x * 0.3, G + 6.3, (a.z + b.z) / 2 + n.z * 0.3, faceRot);
      // R8.19: 北西ファサードの扁平アーチ・要石・受石と玄関前の低い階段・植栽台
      for (let i = 0; i < 2; i++) {
        const d = margin + bay * (i + 0.5);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.15, 6, 20, Math.PI), mats.brickDark);
        arch.position.set(a.x + tx * d + n.x * 0.16, G + 4.25, a.z + tz * d + n.z * 0.16);
        arch.rotation.y = faceRot;
        arch.scale.set(1, 0.34, 1);
        arch.name = 'brick-end-nw-arch';
        scene.add(arch);
        addBox(scene, { material: mats.b5CreamTrim, cx: a.x + tx * d + n.x * 0.32, cz: a.z + tz * d + n.z * 0.32, sx: 0.34, sz: 0.32, y0: G + 4.78, y1: G + 5.08, rotY: faceRot, name: 'brick-end-nw-arch-keystone' });
        for (const off of [-1.84, 1.84]) {
          addBox(scene, { material: mats.b5CreamTrim, cx: a.x + tx * (d + off) + n.x * 0.28, cz: a.z + tz * (d + off) + n.z * 0.28, sx: 0.32, sz: 0.3, y0: G + 4.06, y1: G + 4.34, rotY: faceRot, name: 'brick-end-nw-arch-springer' });
        }
      }
      {
        const cd = len / 2;
        const rot = -Math.atan2(tz, tx);
        for (const [out, w, dep, h] of [[0.55, 4.4, 1.0, 0.28], [1.1, 4.7, 0.55, 0.18], [1.55, 4.9, 0.45, 0.09]] as [number, number, number, number][]) {
          const px = a.x + tx * cd + n.x * out;
          const pz = a.z + tz * cd + n.z * out;
          addBox(scene, { material: mats.brick, cx: px, cz: pz, sx: w, sz: dep, y0: G, y1: G + h, rotY: rot, name: 'brick-end-nw-step' });
          addBox(scene, { material: mats.b5CreamTrim, cx: px + n.x * (dep / 2 + 0.035), cz: pz + n.z * (dep / 2 + 0.035), sx: w + 0.06, sz: 0.1, y0: G + h - 0.04, y1: G + h + 0.02, rotY: rot, name: 'brick-end-nw-step-nosing' });
        }
        for (const t of [-2.75, 2.75]) {
          const px = a.x + tx * (cd + t) + n.x * 0.9;
          const pz = a.z + tz * (cd + t) + n.z * 0.9;
          addBox(scene, { material: mats.b5RoseStone, cx: px, cz: pz, sx: 1.05, sz: 0.85, y0: G, y1: G + 0.58, rotY: rot, name: 'brick-end-nw-planter' });
          addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 0.86, sz: 0.66, y0: G + 0.58, y1: G + 1.02, rotY: rot, name: 'brick-end-nw-planter-hedge' });
          const snow = new THREE.Mesh(new THREE.SphereGeometry(0.44, 8, 5), sharedSnowMat());
          snow.scale.set(1.02, 0.2, 0.72);
          snow.position.set(px, G + 1.06, pz);
          snow.rotation.y = rot;
          snow.name = 'brick-end-nw-planter-snow';
          scene.add(snow);
        }
      }
    }
    // ---- R8.42 (F-10): 南西側の赤レンガのアーチ門・路地・段状植栽台・屋外階段 ----
    {
      const fa = BRICK_END_POLY[3];
      const fb = BRICK_END_POLY[2];
      const fdx = fb.x - fa.x;
      const fdz = fb.z - fa.z;
      const flen = Math.hypot(fdx, fdz);
      const ftx = fdx / flen;
      const ftz = fdz / flen;
      const fnx = -ftz;
      const fnz = ftx; // 南西（外向き）
      const fRot = -Math.atan2(ftz, ftx);
      const fSignRot = Math.atan2(fnx, fnz);
      const fAt = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({ x: fa.x + ftx * d + fnx * out, y, z: fa.z + ftz * d + fnz * out });
      const brickItems: InstanceItem[] = [];
      const creamItems: InstanceItem[] = [];
      const roseItems: InstanceItem[] = [];
      const hedgeItems: InstanceItem[] = [];
      const darkItems: InstanceItem[] = [];
      const glowItems: InstanceItem[] = [];
      const snowItems: InstanceItem[] = [];
      const alleyItems: InstanceItem[] = [];
      const addItem = (arr: InstanceItem[], d: number, out: number, y: number, sx: number, sy: number, sz: number, rotY = fRot): void => {
        const q = fAt(d, out, y);
        arr.push({ x: q.x, y, z: q.z, sx, sy, sz, rotY });
      };
      const alleyDark = sharedMat('brickAlleyDark', () =>
        new THREE.MeshStandardMaterial({ color: '#14100c', roughness: 0.92, metalness: 0.02, emissive: '#1c120a', emissiveIntensity: 0.28 }),
      ) as THREE.Material;

      // 1. 赤レンガのアーチ門と暗い路地の入口（中心 d=9.4m・開口幅2.8m・スプリング G+2.9m）
      const dC = 9.4;
      for (const sgn of [-1, 1]) {
        const pier = fAt(dC + sgn * 1.85, 0.36, 0);
        addItem(brickItems, dC + sgn * 1.85, 0.36, G + 1.45, 0.9, 2.9, 0.7);
        addItem(creamItems, dC + sgn * 1.85, 0.38, G + 2.94, 1.02, 0.16, 0.8);
        addItem(creamItems, dC + sgn * 1.85, 0.4, G + 0.13, 1.04, 0.26, 0.82);
        collision.addBoxCenter(pier.x, pier.z, 1.0, 1.0, 'brick-end-alley-pier');
        // 外側の控え柱
        const butt = fAt(dC + sgn * 2.78, 0.22, 0);
        addItem(brickItems, dC + sgn * 2.78, 0.22, G + 2.25, 0.46, 4.5, 0.34);
        addItem(creamItems, dC + sgn * 2.78, 0.24, G + 4.52, 0.56, 0.14, 0.42);
        collision.addBoxCenter(butt.x, butt.z, 0.55, 0.55, 'brick-end-alley-pier');
      }
      {
        const ac = fAt(dC, 0.38, G + 2.9);
        const arch = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.23, 8, 24, Math.PI), mats.brickDark);
        arch.position.set(ac.x, G + 2.9, ac.z);
        arch.rotation.y = fRot;
        arch.name = 'brick-end-alley-arch';
        scene.add(arch);
      }
      addItem(creamItems, dC, 0.44, G + 4.35, 0.36, 0.42, 0.4);
      // 暗い路地の奥と床・灯り・吊り看板
      addItem(alleyItems, dC, 0.06, G + 1.55, 2.76, 3.1, 0.08);
      addItem(brickItems, dC, 1.0, G + 0.02, 2.76, 0.04, 1.9);
      for (const sgn of [-1, 1]) {
        addItem(glowItems, dC + sgn * 0.72, 0.5, G + 2.35, 0.14, 0.22, 0.14);
        addItem(darkItems, dC + sgn * 0.86, 0.74, G + 4.02, 0.05, 0.46, 0.05);
        ctx.addGold(fAt(dC + sgn * 0.45, 0.36, G + 1.25).x, G + 1.25, fAt(dC + sgn * 0.45, 0.36, G + 1.25).z);
      }
      addGardenSign(ctx, 'brickAlley', 2.3, 0.58, fAt(dC, 0.72, G + 3.62).x, G + 3.62, fAt(dC, 0.72, G + 3.62).z, fSignRot);
      addItem(darkItems, dC, 0.72, G + 3.62, 2.46, 0.72, 0.06);
      addItem(glowItems, dC, 0.68, G + 3.24, 1.8, 0.05, 0.05);
      ctx.addSparkle(fAt(dC, 0.74, G + 3.62).x, G + 3.96, fAt(dC, 0.74, G + 3.62).z);

      // 2. 西側の段状レンガ植栽台（d=1.2〜6.5m）
      {
        const tiers: [number, number, number][] = [[0.55, 0.86, 0.66], [1.32, 0.72, 0.44], [1.97, 0.64, 0.22]];
        const dPlanter = 3.86;
        const wPlanter = 5.3;
        for (const [out, dep, h] of tiers) {
          addItem(brickItems, dPlanter, out, G + h / 2, wPlanter, h, dep);
          addItem(creamItems, dPlanter, out + dep / 2 + 0.025, G + h + 0.01, wPlanter + 0.06, 0.06, 0.1);
        }
        for (let k = 0; k < 6; k++) {
          const hd = 1.5 + (k * (wPlanter - 0.6)) / 5;
          addItem(roseItems, hd, 0.55, G + 0.7, 0.66, 0.08, 0.7);
          hedgeItems.push({ ...fAt(hd, 0.55, G + 1.0), sx: 0.62, sy: 0.52, sz: 0.66, rotY: k * 0.9 });
          if (k % 2 === 0) ctx.addSparkle(fAt(hd, 0.6, G + 1.3).x, G + 1.3, fAt(hd, 0.6, G + 1.3).z);
        }
        for (let k = 0; k < 4; k++) {
          const hd = 2.0 + (k * (wPlanter - 1.4)) / 3;
          hedgeItems.push({ ...fAt(hd, 1.32, G + 0.69), sx: 0.58, sy: 0.44, sz: 0.56, rotY: 1.4 + k * 0.7 });
        }
        for (const [sd, so] of [[2.2, 0.55], [3.9, 0.55], [5.4, 0.55], [3.0, 1.32], [4.8, 1.32]] as [number, number][]) {
          snowItems.push({ ...fAt(sd, so, G + 1.3), sx: 0.56, sy: 0.1, sz: 0.58 });
        }
        collision.addPolygon(
          [fAt(1.1, 0.2, 0), fAt(6.6, 0.2, 0), fAt(6.6, 2.36, 0), fAt(1.1, 2.36, 0)],
          'brick-end-stepped-planter',
          true,
        );
      }

      // 3. 東側の屋外レンガ階段と低い玄関（d=12.7〜16.8m）
      {
        const dStair = 14.75;
        const wStair = 4.0;
        const steps: [number, number, number][] = [[2.05, 0.46, 0.16], [1.6, 0.46, 0.32], [1.15, 0.46, 0.48], [0.7, 0.46, 0.64]];
        for (const [out, dep, h] of steps) {
          addItem(brickItems, dStair, out, G + h / 2, wStair, h, dep);
          addItem(creamItems, dStair, out + dep / 2 + 0.025, G + h - 0.02, wStair + 0.06, 0.05, 0.1);
        }
        addItem(brickItems, dStair, 0.27, G + 0.4, wStair, 0.8, 0.5);
        addItem(creamItems, dStair, 0.02, G + 0.8, wStair + 0.08, 0.08, 0.14);
        for (const sgn of [-1, 1]) {
          addItem(brickItems, dStair + sgn * (wStair / 2 + 0.2), 1.25, G + 0.52, 0.4, 1.04, 2.3);
          addItem(creamItems, dStair + sgn * (wStair / 2 + 0.2), 1.25, G + 1.07, 0.48, 0.08, 2.36);
          addItem(darkItems, dStair + sgn * (wStair / 2 - 0.06), 1.55, G + 1.2, 0.05, 0.9, 0.05);
        }
        addItem(darkItems, dStair, 1.55, G + 1.64, wStair - 0.1, 0.06, 0.06);
        // 低い玄関の暗い開口とブラケット灯
        addItem(alleyItems, dStair, 0.06, G + 1.95, 1.3, 2.3, 0.08);
        addItem(brickItems, dStair, 0.14, G + 3.12, 1.7, 0.2, 0.3);
        addItem(creamItems, dStair, 0.18, G + 3.26, 1.86, 0.1, 0.36);
        addItem(glowItems, dStair, 0.22, G + 2.5, 0.26, 0.3, 0.26);
        ctx.addSparkle(fAt(dStair, 0.24, G + 2.5).x, G + 2.5, fAt(dStair, 0.24, G + 2.5).z);
        collision.addPolygon(
          [fAt(12.65, 0.16, 0), fAt(16.85, 0.16, 0), fAt(16.85, 2.36, 0), fAt(12.65, 2.36, 0)],
          'brick-end-outside-steps',
          true,
        );
      }
      const box = new THREE.BoxGeometry(1, 1, 1);
      addInstances(scene, box, mats.brick, brickItems, 'brick-end-alley-brick');
      addInstances(scene, box, mats.b5CreamTrim, creamItems, 'brick-end-alley-cream');
      addInstances(scene, box, mats.b5RoseStone, roseItems, 'brick-end-alley-soil');
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, hedgeItems, 'brick-end-alley-hedge');
      addInstances(scene, box, mats.metalDark, darkItems, 'brick-end-alley-dark');
      addInstances(scene, box, mats.glowWarm, glowItems, 'brick-end-alley-glow');
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'brick-end-alley-snow');
      addInstances(scene, box, alleyDark, alleyItems, 'brick-end-alley-recess');
    }
    const bl = new THREE.PointLight('#ffcb96', 420, 32, 1.45);
    bl.position.set(348.5 + 0.49 * 2.6, G + 4.4, 603.0 - 0.872 * 2.6);
    scene.add(bl);
    ctx.addPointLight(bl, 420, 295);
  }

  // R8.48 (X-04): OSMの噴水（中心 (520.5,548.7)、径約5.8m）を、テラス弐番館東側の広場に
  // 円形の石の噴水として追加する。歩行順路から離し、当たり判定は矩形で近似する。
  {
    const fx = 520.5;
    const fz = 548.7;
    const stoneItems: InstanceItem[] = [];
    const waterItems: InstanceItem[] = [];
    // 石の台座・外周の立ち上がり・中央の柱・受け皿・頂部の飾り
    stoneItems.push({ x: fx, y: G + 0.17, z: fz, sx: 2.25, sy: 0.34, sz: 2.25 });
    stoneItems.push({ x: fx, y: G + 0.31, z: fz, sx: 2.13, sy: 0.1, sz: 2.13 });
    stoneItems.push({ x: fx, y: G + 0.67, z: fz, sx: 0.42, sy: 0.7, sz: 0.42 });
    stoneItems.push({ x: fx, y: G + 1.08, z: fz, sx: 0.72, sy: 0.14, sz: 0.72 });
    stoneItems.push({ x: fx, y: G + 1.27, z: fz, sx: 0.16, sy: 0.24, sz: 0.16 });
    // 水面（暗い反射）は既存の「b5Water」を共有する
    const fountainWaterMat = sharedMat('b5Water', () =>
      new THREE.MeshStandardMaterial({
        color: '#223b44',
        roughness: 0.08,
        metalness: 0.32,
        emissive: '#0d2026',
        emissiveIntensity: 0.5,
        envMap: tex.nightEnv,
        envMapIntensity: 0.95,
      }),
    ) as THREE.Material;
    waterItems.push({ x: fx, y: G + 0.355, z: fz, sx: 1.82, sy: 0.04, sz: 1.82 });
    waterItems.push({ x: fx, y: G + 1.16, z: fz, sx: 0.6, sy: 0.035, sz: 0.6 });
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 24), mats.b5RoseStone, stoneItems, 'garden-fountain-stone');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 24), fountainWaterMat, waterItems, 'garden-fountain-water');

    // 噴水の飛沫（点描。追加のメッシュコールは不要）
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const rad = i % 3 === 0 ? 0.2 : 0.55 + (i % 5) * 0.12;
      const y = G + 1.2 + (i % 4) * 0.16;
      ctx.addSparkle(fx + Math.cos(a) * rad, y, fz + Math.sin(a) * rad);
      ctx.addGold(fx + Math.cos(a) * (rad + 0.15), y + 0.12, fz + Math.sin(a) * (rad + 0.15));
    }
    ctx.addSparkle(fx, G + 1.45, fz);
    ctx.addSparkle(fx, G + 1.62, fz);

    // 円形の噴水を近似する矩形の当たり判定（中心での判定と順路の確認を容易にする）
    collision.addBoxCenter(fx, fz, 4.5, 4.5, 'garden-fountain');
  }

  // R8.48 (X-04/X-05): OSMの小さな神社（中心 (524.3,484.5)、約5.5×14.2m）を、
  // サッポロ本社東側〜プラタナス通りの間の広場に、実名・ロゴを使わない創作の小さな社として追加する。
  // 既存順路（x=529付近）と当たり判定を確認し、社殿・鳥居・灯籠・常緑樹・低い植栽で構成する。
  {
    const stoneItems: InstanceItem[] = [];
    const woodItems: InstanceItem[] = [];
    const creamItems: InstanceItem[] = [];
    const roofItems: InstanceItem[] = [];
    const floorY = G + 0.42;
    const hallX = 523.6;
    const hallZ = 482.4;

    // 石の基壇と東側の2段の踏み石
    stoneItems.push({ x: 523.75, y: G + 0.21, z: 482.45, sx: 4.1, sy: 0.42, sz: 6.0 });
    stoneItems.push({ x: 526.05, y: G + 0.14, z: 482.45, sx: 0.5, sy: 0.28, sz: 2.4 });
    stoneItems.push({ x: 526.55, y: G + 0.07, z: 482.45, sx: 0.5, sy: 0.14, sz: 2.8 });

    // 社殿の床・壁パネル・木の柱と梁
    woodItems.push({ x: hallX, y: floorY + 0.08, z: hallZ, sx: 3.0, sy: 0.16, sz: 4.1 });
    creamItems.push({ x: hallX, y: floorY + 1.14, z: hallZ, sx: 2.6, sy: 1.82, sz: 3.7 });
    for (const dx of [-1.4, 1.4]) {
      for (const dz of [-1.95, 1.95]) {
        woodItems.push({ x: hallX + dx, y: floorY + 1.15, z: hallZ + dz, sx: 0.18, sy: 2.2, sz: 0.18 });
      }
    }
    for (const dz of [-2.0, 2.0]) {
      woodItems.push({ x: hallX, y: floorY + 2.18, z: hallZ + dz, sx: 3.3, sy: 0.16, sz: 0.18 });
      woodItems.push({ x: hallX, y: floorY + 0.22, z: hallZ + dz, sx: 3.3, sy: 0.14, sz: 0.18 });
    }
    for (const dx of [-1.5, 1.5]) {
      woodItems.push({ x: hallX + dx, y: floorY + 2.18, z: hallZ, sx: 0.18, sy: 0.16, sz: 4.2 });
      woodItems.push({ x: hallX + dx, y: floorY + 0.22, z: hallZ, sx: 0.18, sy: 0.14, sz: 4.2 });
    }
    // 東正面の暗い開口と格子枠
    woodItems.push({ x: hallX + 1.32, y: floorY + 1.08, z: hallZ, sx: 0.08, sy: 1.58, sz: 1.24 });
    for (const dz of [-0.66, 0.66]) {
      woodItems.push({ x: hallX + 1.36, y: floorY + 1.08, z: hallZ + dz, sx: 0.12, sy: 1.68, sz: 0.12 });
    }
    woodItems.push({ x: hallX + 1.36, y: floorY + 1.88, z: hallZ, sx: 0.12, sy: 0.12, sz: 1.44 });
    woodItems.push({ x: hallX + 1.36, y: floorY + 0.28, z: hallZ, sx: 0.12, sy: 0.12, sz: 1.44 });
    // 東・西の妻壁（クリーム石の階段状の三角）
    for (const x of [hallX - 1.32, hallX + 1.32]) {
      for (let i = 0; i < 5; i++) {
        const w = 2.55 - i * 0.5;
        const yy = G + 2.57 + i * 0.2;
        creamItems.push({ x, y: yy, z: hallZ, sx: 0.08, sy: 0.2, sz: Math.max(0.28, w) });
      }
    }
    // 反り屋根（銅板風の青緑）二面と大棟、妻飾り（千木）
    const roofAngle = Math.atan2(0.88, 2.35);
    roofItems.push({ x: hallX, y: G + 3.11, z: hallZ + 1.175, sx: 4.6, sy: 0.14, sz: 2.52, rx: roofAngle });
    roofItems.push({ x: hallX, y: G + 3.11, z: hallZ - 1.175, sx: 4.6, sy: 0.14, sz: 2.52, rx: Math.PI - roofAngle });
    roofItems.push({ x: hallX, y: G + 3.63, z: hallZ, sx: 4.72, sy: 0.18, sz: 0.22 });
    for (const x of [hallX - 2.05, hallX + 2.05]) {
      for (const sgn of [-1, 1]) {
        woodItems.push({ x: x + sgn * 0.12, y: G + 3.92, z: hallZ, sx: 0.09, sy: 1.05, sz: 0.09, rz: sgn * 0.52 });
      }
    }
    // 鳥居（東側の入口、木の柱と二本の貫）
    const toriiX = 527.45;
    for (const dz of [-1.2, 1.2]) {
      woodItems.push({ x: toriiX, y: G + 1.5, z: hallZ + dz, sx: 0.28, sy: 3.0, sz: 0.28 });
      stoneItems.push({ x: toriiX, y: G + 0.08, z: hallZ + dz, sx: 0.5, sy: 0.16, sz: 0.5 });
    }
    woodItems.push({ x: toriiX, y: G + 3.08, z: hallZ, sx: 0.32, sy: 0.2, sz: 3.4 });
    woodItems.push({ x: toriiX, y: G + 2.62, z: hallZ, sx: 0.22, sy: 0.16, sz: 2.8 });
    woodItems.push({ x: toriiX, y: G + 2.85, z: hallZ, sx: 0.16, sy: 0.44, sz: 0.18 });
    // 石の灯籠2基（南側の参道脇。灯りは点描で表す）
    for (const [lx, lz] of [[522.3, 487.4], [525.6, 487.4]] as [number, number][]) {
      stoneItems.push({ x: lx, y: G + 0.07, z: lz, sx: 0.34, sy: 0.14, sz: 0.34 });
      stoneItems.push({ x: lx, y: G + 0.42, z: lz, sx: 0.18, sy: 0.55, sz: 0.18 });
      creamItems.push({ x: lx, y: G + 0.81, z: lz, sx: 0.28, sy: 0.24, sz: 0.28 });
      stoneItems.push({ x: lx, y: G + 0.99, z: lz, sx: 0.42, sy: 0.12, sz: 0.42 });
      ctx.addSparkle(lx, G + 0.84, lz);
    }

    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.stoneLight, stoneItems, 'shrine-stone');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, woodItems, 'shrine-dark-wood');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, creamItems, 'shrine-cream');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.tealMetal, roofItems, 'shrine-copper-roof');

    // 常緑樹と低い植栽（既存のインスタンス群に載せる）
    props.addTree({ x: 522.3, z: 489.3, baseY: G, height: 3.8, style: 'evergreen', lights: 40, seed: 9481, leafScale: 0.62 });
    props.addTree({ x: 525.8, z: 478.2, baseY: G, height: 3.6, style: 'evergreen', lights: 36, seed: 9482, leafScale: 0.6 });
    props.addHedgeBox(521.7, 482.4, 0.5, 4.6, 0.55, G, false, true);
    props.addHedgeBox(524.0, 489.7, 3.2, 0.55, 0.5, G, false, true);

    // 屋根の縁と鳥居に沿う控えめな金色の灯り
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      ctx.addGold(hallX - 2.2 + t * 4.4, G + 3.65, hallZ + 0.02);
      if (i % 4 === 0) ctx.addSparkle(hallX - 2.2 + t * 4.4, G + 3.7, hallZ + 0.02);
    }
    for (const dz of [-1.45, 1.45]) {
      ctx.addSparkle(toriiX, G + 3.2, hallZ + dz);
    }

    // 当たり判定（社殿の基壇・鳥居の柱・常緑樹）
    collision.addBoxCenter(523.75, 482.45, 4.2, 6.1, 'shrine-hall');
    collision.addBoxCenter(toriiX, hallZ - 1.2, 0.34, 0.34, 'shrine-torii-post');
    collision.addBoxCenter(toriiX, hallZ + 1.2, 0.34, 0.34, 'shrine-torii-post');
    collision.addBoxCenter(522.3, 489.3, 0.8, 0.8, 'shrine-tree');
    collision.addBoxCenter(525.8, 478.2, 0.8, 0.8, 'shrine-tree');
  }

  // 未使用の抑制
  void addPlane;
  void addWallRibbon;
  void MUSEUM;
  void rng;
}
