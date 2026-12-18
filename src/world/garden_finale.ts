import * as THREE from 'three';
import type { WorldContext } from './context';
import {
  addBox,
  addInstances,
  addPlane,
  addPyramidRoof,
  type InstanceItem,
} from './helpers';
import {
  BRICK_END,
  CHATEAU,
  CHATEAU_PLAZA,
  WESTIN,
} from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { createRng } from './rng';

function addGableRoofs(
  scene: THREE.Object3D,
  material: THREE.Material,
  blocks: { cx: number; cz: number; w: number; d: number; eaveY: number; rise: number }[],
  name = 'gable-roofs',
): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const tri = (a: number[], b: number[], c: number[]): void => {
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
    const fl = [x0, ey, z0];
    const fr = [x1, ey, z0];
    const bl = [x0, ey, z1];
    const br = [x1, ey, z1];
    const rl = [x0, ry, b.cz];
    const rr = [x1, ry, b.cz];
    tri(fl, rl, rr);
    tri(fl, rr, fr);
    tri(bl, br, rr);
    tri(bl, rr, rl);
    tri(fl, bl, rl);
    tri(fr, rr, br);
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

/** Zone F4〜F5: シャトー広場・シャトー・BRICK END・ウェスティン・背景の高層棟・外周の仕上げ */
export function buildGardenFinale(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(6606);

  // ============================================================
  // シャトー広場と境界
  // ============================================================
  const pz = CHATEAU_PLAZA;
  const plazaMat = createPlaneMat(tex.stonePaving, 20, 14, { roughness: 0.82 });
  addPlane(scene, plazaMat, 84, 58, (pz.xMin + pz.xMax) / 2 - 2, 0.014, (pz.zMin + pz.zMax) / 2 + 3, 0, -Math.PI / 2, 'chateau-plaza-paving');
  // 北側の生垣（プラタナス通りが入る開口 x 545..553 を空ける）
  props.addHedgeLine(510, 614, 545, 614, 1.0, 0.95, 0, true, true);
  props.addHedgeLine(553, 614, 568, 614, 1.0, 0.95, 0, true, true);
  props.addHedgeLine(568, 614, 568, 622.5, 0.9, 0.9, 0, true, true);
  // 南東の境界（BRICK END の東側）
  props.addHedgeLine(544, 660.5, 569, 660.5, 1.0, 0.95, 0, true, true);
  // フォアコート南の境界
  props.addHedgeLine(430, 654, 430, 658, 0.95, 0.9, 0, true, true);
  props.addHedgeLine(430, 664, 480, 664, 1.0, 0.95, 0, true, true);
  // ウェスティン〜シャトーのすき間を塞ぐ
  props.addHedgeLine(606, 632, 606, 664, 0.95, 0.9, 0, true, true);
  // 西側の背景との境界（センタープラザ裏・歩道の西端）
  props.addHedgeLine(326, 558, 326, 604, 0.9, 0.9, 0, true, true);
  props.addHedgeLine(326, 604, 354, 604, 0.9, 0.9, 0, true, true);
  props.addHedgeLine(350, 550, 350, 564, 0.85, 0.9, 0, true, true);
  props.addHedgeLine(350, 596, 350, 604, 0.85, 0.9, 0, true, true);
  props.addHedgeLine(344, 523, 362, 523, 0.9, 0.9, 0, true, true);
  props.addHedgeLine(356, 522, 356, 550, 0.85, 0.9, 0, true, true);
  // 醸造施設の南西角からプラタナス通り北側の生垣までを塞ぐ
  props.addHedgeLine(434, 530, 434, 570.5, 1.0, 0.95, 0, true, true);
  collision.addWall(434, 570.5, 432.82, 570.28, 'seal-brewery-platanus');

  // サイン（レンガの台座）
  addBox(scene, { material: createPlaneMat(tex.brickWall, 2, 1, { roughness: 0.92 }), cx: 528, cz: 616.0, sx: 4.6, sz: 0.55, y0: 0, y1: 1.45 });
  addGardenSign(ctx, 'chateauPlaza', 4.4, 1.1, 528, 1.85, 615.68, 0);
  collision.addBoxCenter(528, 616.0, 4.6, 0.6, 'chateau-sign-plinth');

  // ============================================================
  // シャトーレストラン（クリーム色の石調・フランス風シャトー）
  // ============================================================
  {
    const c = CHATEAU;
    const wallMat = createPlaneMat(tex.chateauWall, 4, 4, { roughness: 0.86 });
    const wallMatTower = createPlaneMat(tex.chateauWall, 2, 4, { roughness: 0.86 });
    // 本体
    addBox(scene, { material: wallMat, cx: 587, cz: 643, sx: 36, sz: 38, y0: 0, y1: 13.5, name: 'chateau-main' });
    collision.addBox(569, 605, 624, 662, 'chateau-main');
    // 北西と南西の塔（角の丸屋根風）
    for (const [tx, tz, tag] of [
      [570.8, 627.0, 'chateau-tower-nw'],
      [570.8, 656.0, 'chateau-tower-sw'],
    ] as const) {
      addBox(scene, { material: wallMatTower, cx: tx, cz: tz, sx: 11.6, sz: 11.6, y0: 0, y1: 17.5, name: tag });
      collision.addBox(tx - 5.8, tx + 5.8, tz - 5.8, tz + 5.8, tag);
      addBox(scene, { material: mats.creamStone, cx: tx, cz: tz, sx: 12.1, sz: 12.1, y0: 0, y1: 1.1 });
      addBox(scene, { material: mats.creamStone, cx: tx, cz: tz, sx: 12.1, sz: 12.1, y0: 10.6, y1: 11.1 });
      addBox(scene, { material: mats.creamStone, cx: tx, cz: tz, sx: 12.3, sz: 12.3, y0: 17.0, y1: 17.6 });
      addPyramidRoof(scene, mats.roofSlate, tx, tz, 7.0, 7.0, 17.6, 6.4, 0, 'chateau-tower-roof');
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mats.glowGold);
      fin.position.set(tx, 24.25, tz);
      scene.add(fin);
      ctx.addGold(tx, 24.25, tz);
      ctx.addSparkle(tx, 24.25, tz);
      // 棟の石の帯
      addBox(scene, { material: mats.creamStone, cx: tx, cz: tz + 5.84, sx: 0.35, sz: 0.2, y0: 1.0, y1: 17.2 });
    }
    // 中央の正面切妻（玄関ポルチコ）
    addBox(scene, { material: wallMatTower, cx: 566.2, cz: 641.5, sx: 5.8, sz: 17, y0: 0, y1: 15.5, name: 'chateau-frontispiece' });
    collision.addBox(563.3, 569.1, 633, 650, 'chateau-frontispiece');
    addBox(scene, { material: mats.creamStone, cx: 566.2, cz: 641.5, sx: 6.3, sz: 17.5, y0: 0, y1: 0.9 });
    addBox(scene, { material: mats.creamStone, cx: 566.2, cz: 641.5, sx: 6.3, sz: 17.5, y0: 14.9, y1: 15.5 });
    addPyramidRoof(scene, mats.roofSlate, 566.2, 641.5, 4.2, 9.4, 15.5, 3.8, 0, 'chateau-front-pediment');
    // 主屋根（寄棟・スレート）
    addPyramidRoof(scene, mats.roofSlate, 587, 643, 19.2, 20.0, 13.5, 6.0, 0, 'chateau-main-roof');
    // 煙突
    const chimneys: InstanceItem[] = [];
    for (const [x, z] of [
      [583, 629],
      [594, 630],
      [581, 652],
      [596, 654],
    ] as const) {
      chimneys.push({ x, y: 21.2, z, sx: 1.25, sy: 5.2, sz: 1.25 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, chimneys, 'chateau-chimneys');
    const caps: InstanceItem[] = [];
    for (const [x, z] of [
      [583, 629],
      [594, 630],
      [581, 652],
      [596, 654],
    ] as const) {
      caps.push({ x, y: 23.95, z, sx: 1.55, sy: 0.28, sz: 1.55 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.roofSlate, caps, 'chateau-chimney-caps');
    // 窓（フレームと暖色のガラスをインスタンスで）
    const frameItems: InstanceItem[] = [];
    const glassItems: InstanceItem[] = [];
    const addWestWindow = (xWall: number, z: number, y: number, w: number, h: number): void => {
      frameItems.push({ x: xWall - 0.06, y, z, sx: 0.12, sy: h + 0.42, sz: w + 0.38 });
      glassItems.push({ x: xWall - 0.14, y, z, sx: 0.12, sy: h, sz: w });
    };
    const addNorthWindow = (x: number, zWall: number, y: number, w: number, h: number): void => {
      frameItems.push({ x, y, z: zWall - 0.06, sx: w + 0.38, sy: h + 0.42, sz: 0.12 });
      glassItems.push({ x, y, z: zWall - 0.14, sx: w, sy: h, sz: 0.12 });
    };
    for (const wz of [624.5, 629.5, 653.5, 658.5]) {
      for (const wy of [3.9, 7.7, 11.5, 15.0]) {
        if (wz < 630) addWestWindow(565.0, wz, wy, 1.35, 2.1);
        else addWestWindow(565.0, wz, wy, 1.35, 2.1);
      }
    }
    for (const wy of [5.6, 9.0, 12.2]) addWestWindow(563.3, 641.5, wy, 2.0, 2.6);
    for (const wx of [580, 588, 596]) {
      for (const wy of [3.7, 7.4, 10.8]) addNorthWindow(wx, 624, wy, 2.0, 2.4);
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, frameItems, 'chateau-window-frames');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, glassItems, 'chateau-windows');
    // 玄関（木の扉・ガラスの灯り・両脇のランタン・石段）
    addBox(scene, { material: mats.woodDark, cx: 563.25, cz: 641.5, sx: 0.16, sz: 3.2, y0: 0.1, y1: 4.4 });
    addPlane(scene, mats.glowWarm, 2.1, 3.2, 563.14, 2.3, 641.5, -Math.PI / 2, 0, 'chateau-door-glow');
    addBox(scene, { material: mats.metalBrass, cx: 563.1, cz: 641.5, sx: 0.06, sy: 0.06, sz: 2.6, y0: 1.4, y1: 1.46 });
    for (const dz of [-2.4, 2.4]) {
      addBox(scene, { material: mats.metalDark, cx: 562.3, cz: 641.5 + dz, sx: 0.08, sz: 0.08, y0: 0, y1: 2.9 });
      addBox(scene, { material: mats.glowSoft, cx: 562.3, cz: 641.5 + dz, sx: 0.28, sy: 0.36, sz: 0.28, y0: 2.8, y1: 3.16 });
      ctx.addSparkle(562.3, 3.0, 641.5 + dz);
    }
    for (let i = 0; i < 3; i++) {
      addBox(scene, {
        material: mats.creamStone,
        cx: 562.0 - i * 0.9,
        cz: 641.5,
        sx: 1.8,
        sz: 11.0 - i * 0.6,
        y0: 0,
        y1: 0.15 + (2 - i) * 0.15,
        name: `chateau-step-${i}`,
      });
    }
    // 屋根の電飾と正面の灯り
    for (let i = 0; i < 30; i++) {
      const x = 566 + (i / 29) * 42;
      const y = 13.7 + Math.sin((i / 29) * Math.PI) * 1.2;
      ctx.addGold(x, y, 623.6);
    }
    for (let i = 0; i < 12; i++) {
      ctx.addGold(564.9, 0.9 + i * 0.4, 633.2);
      ctx.addGold(564.9, 0.9 + i * 0.4, 649.8);
    }
    const cLight = new THREE.PointLight('#ffd7a4', 75, 44, 1.8);
    cLight.position.set(552, 6.0, 641.5);
    scene.add(cLight);
    ctx.addPointLight(cLight, 75, 60);
  }

  // ============================================================
  // BRICK END（赤レンガ調の飲食棟・2 階建て）
  // ============================================================
  {
    const b = BRICK_END;
    const bw = b.xMax - b.xMin;
    const bd = b.zMax - b.zMin;
    const bcx = (b.xMin + b.xMax) / 2;
    const bcz = (b.zMin + b.zMax) / 2;
    const brickMat = createPlaneMat(tex.brickWall, 12, 3, { roughness: 0.93 });
    addBox(scene, { material: brickMat, cx: bcx, cz: bcz, sx: bw, sz: bd, y0: 0, y1: 9.2, name: 'brick-end' });
    addBox(scene, { material: mats.stoneDark, cx: bcx, cz: bcz, sx: bw + 0.3, sz: bd + 0.3, y0: 0, y1: 0.7 });
    collision.addBox(b.xMin, b.xMax, b.zMin, b.zMax, 'brick-end');
    // 切妻屋根 3 連
    const roofBlocks = [480, 501.3, 522.6].map((x0, i) => ({
      cx: x0 + (i === 2 ? (544 - x0) / 2 : 10.65),
      cz: 674.5,
      w: i === 2 ? 544 - x0 : 21.3,
      d: 20.2,
      eaveY: 9.2,
      rise: 3.2,
    }));
    addGableRoofs(scene, mats.roofSlate, roofBlocks, 'brick-end-roofs');
    // 1 階の店先（創作の店名・暖色の窓）
    const shops = ['wineShop', 'record', 'lumi', 'pan', 'hinata', 'mimosa'];
    for (let i = 0; i < shops.length; i++) {
      const x = 485.9 + i * 10.9;
      addPlane(scene, mats[`shop_${shops[i]}`], 9.2, 4.6, x, 2.55, b.zMin - 0.07, Math.PI, 0, `brick-end-shop-${i}`);
      ctx.addSparkle(x, 4.9, b.zMin - 0.6);
    }
    // 日除けの庇
    const awnings: InstanceItem[] = [];
    for (let i = 0; i < shops.length; i++) {
      awnings.push({ x: 485.9 + i * 10.9, y: 5.05, z: b.zMin - 0.7, sx: 8.8, sy: 0.12, sz: 1.3 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.roofRed, awnings, 'brick-end-awnings');
    // 2 階の窓（フレームと暖色ガラス）
    const frames: InstanceItem[] = [];
    const glasses: InstanceItem[] = [];
    for (let i = 0; i < 10; i++) {
      const x = 485.2 + i * 6.05;
      frames.push({ x, y: 6.75, z: b.zMin - 0.08, sx: 2.1, sy: 2.7, sz: 0.12 });
      glasses.push({ x, y: 6.75, z: b.zMin - 0.16, sx: 1.7, sy: 2.3, sz: 0.1 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, frames, 'brick-end-window-frames');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, glasses, 'brick-end-windows');
    // 屋根の煙突・換気塔
    const vents: InstanceItem[] = [];
    for (const x of [492, 512, 533]) vents.push({ x, y: 12.9, z: 674.5, sx: 1.1, sy: 2.6, sz: 1.1 });
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.brickDark, vents, 'brick-end-vents');
    // サインと軒先の電飾
    addGardenSign(ctx, 'brickEnd', 6.0, 1.25, 512, 8.55, b.zMin - 0.13, Math.PI);
    for (let i = 0; i < 26; i++) {
      ctx.addGold(481 + (i / 25) * 62, 9.35, b.zMin - 0.55);
      if (i % 5 === 0) ctx.addSparkle(481 + (i / 25) * 62, 9.35, b.zMin - 0.55);
    }
    const bLight = new THREE.PointLight('#ffd2a0', 62, 38, 1.8);
    bLight.position.set(512, 5.0, 655);
    scene.add(bLight);
    ctx.addPointLight(bLight, 62, 48);
  }

  // ============================================================
  // ウェスティンホテル東京（高層ホテル・東南のシルエット）
  // ============================================================
  {
    const w = WESTIN;
    const ww = w.xMax - w.xMin;
    const wd = w.zMax - w.zMin;
    const wcx = (w.xMin + w.xMax) / 2;
    const wcz = (w.zMin + w.zMax) / 2;
    const hotelMat = createPlaneMat(tex.hotelFacade, 1, 1, { basic: true });
    addBox(scene, { material: hotelMat, cx: wcx, cz: wcz, sx: ww, sz: wd, y0: -0.5, y1: 76, name: 'westin-hotel' });
    addBox(scene, { material: hotelMat, cx: wcx, cz: wcz, sx: ww - 8, sz: wd - 10, y0: 76, y1: 96, name: 'westin-hotel-upper' });
    addBox(scene, { material: mats.stoneDark, cx: wcx, cz: wcz, sx: ww - 14, sz: wd - 16, y0: 96, y1: 99, name: 'westin-hotel-crown' });
    collision.addBox(w.xMin, w.xMax, w.zMin, w.zMax, 'westin-hotel');
    ctx.addRed(wcx, 100.2, wcz);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), mats.glowRed);
    beacon.position.set(wcx, 99.8, wcz);
    scene.add(beacon);
    // 西面の入口の灯り（シャトー広場側から見える）
    addPlane(scene, mats.glowWarm, 7.0, 3.4, w.xMin - 0.07, 2.2, wcz - 2, -Math.PI / 2, 0, 'westin-entrance');
    addBox(scene, { material: mats.metalDark, cx: w.xMin - 1.2, cz: wcz - 2, sx: 2.4, sz: 8.0, y0: 4.3, y1: 4.55 });
    addBox(scene, { material: mats.stoneLight, cx: w.xMin - 0.25, cz: wcz - 2, sx: 0.5, sz: 12.0, y0: 0, y1: 5.6 });
    ctx.addSparkle(w.xMin - 1.0, 4.0, wcz - 4.5);
    ctx.addSparkle(w.xMin - 1.0, 4.0, wcz + 0.5);
  }

  // ============================================================
  // ガーデンテラス・ビュータワーなどの背景高層棟
  // ============================================================
  const addBackdrop = (cx: number, cz: number, sx: number, sz: number, h: number, matKey: string, name: string, beacon = false): void => {
    const y0 = -0.6;
    const mesh = addBox(scene, { material: mats[matKey], cx, cz, sx, sz, y0, y1: y0 + h, name });
    void mesh;
    if (beacon) ctx.addRed(cx, y0 + h + 1.2, cz);
  };
  addBackdrop(488, 708, 40, 36, 108, 'terraceFacade', 'garden-terrace-1', true);
  addBackdrop(619, 661, 30, 30, 48, 'terrace2Facade', 'garden-terrace-2');
  addBackdrop(695, 580, 38, 40, 102, 'terraceFacade', 'view-tower', true);
  addBackdrop(704, 690, 40, 34, 62, 'terraceFacade', 'background-residential-1', true);
  addBackdrop(390, 730, 32, 30, 64, 'terrace2Facade', 'background-residential-2');
  addBackdrop(738, 500, 30, 32, 74, 'terraceFacade', 'background-office-1', true);
  addBackdrop(300, 712, 34, 30, 42, 'cityB', 'background-building-1');
  addBackdrop(732, 640, 30, 28, 40, 'cityC', 'background-building-2');
  addBackdrop(600, 720, 44, 34, 54, 'cityA', 'background-building-3');
  addBackdrop(340, 500, 30, 26, 36, 'cityC', 'background-building-4');

  // 遠景のビル群（インスタンスで 3 テクスチャに集約）
  const ringA: InstanceItem[] = [];
  const ringB: InstanceItem[] = [];
  const ringC: InstanceItem[] = [];
  for (let i = 0; i < 34; i++) {
    const ang = (i / 34) * Math.PI * 2 + 0.22;
    const radius = 320 + (i % 4) * 42 + ((i * 17) % 30);
    const bx = 430 + Math.cos(ang) * radius;
    const bz = 560 + Math.sin(ang) * radius * 0.95;
    // 最寄りの建物が近すぎる場所は少しずらす
    const w = 24 + (i % 5) * 6;
    const d = 22 + ((i * 3) % 5) * 5;
    const h = 36 + ((i * 13) % 7) * 11;
    const item: InstanceItem = { x: bx, y: -0.6 + h / 2, z: bz, sx: w, sy: h, sz: d, rotY: (i % 7) * 0.12 };
    if (i % 3 === 0) ringA.push(item);
    else if (i % 3 === 1) ringB.push(item);
    else ringC.push(item);
    if (h > 70) ctx.addRed(bx, -0.6 + h + 1.5, bz);
  }
  const cityBox = new THREE.BoxGeometry(1, 1, 1);
  addInstances(scene, cityBox, mats.cityA, ringA, 'skyline-a');
  addInstances(scene, cityBox, mats.cityB, ringB, 'skyline-b');
  addInstances(scene, cityBox, mats.cityC, ringC, 'skyline-c');

  // ============================================================
  // シャトー広場・フォアコートの賑わい（小屋・並木・街灯・ベンチ・植栽・人影）
  // ============================================================
  props.addHut(ctx, { x: 514, z: 621, rotY: 0, shopKey: 'wineShop', width: 2.9, depth: 2.4, height: 2.3 });
  props.addHut(ctx, { x: 522.5, z: 621, rotY: 0, shopKey: 'toy', width: 2.9, depth: 2.4, height: 2.3 });
  props.addHut(ctx, { x: 515.5, z: 652, rotY: Math.PI, shopKey: 'flower2', width: 2.9, depth: 2.4, height: 2.3 });

  // シャトー広場のイルミネーションの木
  const plazaTrees = [
    { x: 512.0, z: 639.0, h: 6.4, style: 'evergreen' as const, lights: 58, seed: 8101 },
    { x: 536.0, z: 654.5, h: 6.0, style: 'platanus' as const, lights: 52, seed: 8102 },
    { x: 558.0, z: 629.0, h: 5.8, style: 'evergreen' as const, lights: 48, seed: 8103 },
    { x: 492.0, z: 583.0, h: 6.8, style: 'evergreen' as const, lights: 58, seed: 8110 },
    { x: 499.0, z: 605.0, h: 6.2, style: 'platanus' as const, lights: 50, seed: 8111 },
  ];
  for (const t of plazaTrees) {
    props.addTree({ x: t.x, z: t.z, baseY: 0, height: t.h, style: t.style, lights: t.lights, seed: t.seed });
    props.addPlanterBox(t.x, t.z, 1.9, 1.9, 0.45, 0);
    collision.addBoxCenter(t.x, t.z, 1.9, 1.9, 'plaza-tree-planter');
  }
  // トピアリーと植え込み
  for (const [x, z] of [
    [509.5, 632],
    [527, 648],
    [560, 620],
    [544, 656],
    [515, 645],
    [552, 643],
    [470, 598],
    [494, 620],
  ] as const) {
    props.addTopiary(x, z, 0, 1.7);
  }
  // 街灯
  for (const [x, z, h] of [
    [517, 617, 4.2],
    [549, 628, 4.2],
    [560, 652, 4.2],
    [534, 657, 4.2],
    [506, 628, 4.2],
    [449, 582, 4.0],
    [446, 642, 4.0],
    [480, 656, 4.0],
    [490, 572, 4.0],
    [514, 596, 4.0],
  ] as const) {
    props.addLamp({ x, z, height: h });
  }
  // ベンチ
  props.addBench(530, 634, 0);
  props.addBench(550, 653, Math.PI);
  props.addBench(560, 637, -Math.PI / 2);
  props.addBench(468, 648, Math.PI / 2);
  props.addBench(492, 595, 0);
  props.addBench(516, 610, -0.4);
  // 花壇・低い植栽
  props.addHedgeBox(530, 654.5, 3.4, 1.0, 0.55, 0, true, true);
  props.addHedgeBox(488, 600, 1.2, 3.6, 0.7, 0, true, true);
  props.addHedgeBox(504, 646, 1.0, 3.0, 0.6, 0, false, true);

  // 広場を横切るストリングライト
  const addStrand = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, sag: number, count = 24): void => {
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      ctx.addGold(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * sag, z1 + (z2 - z1) * t);
    }
  };
  addStrand(517, 4.4, 617, 549, 4.4, 628, 0.7);
  addStrand(516, 4.4, 618, 515, 4.4, 651, 0.7);
  addStrand(534, 4.4, 657, 560, 4.4, 652, 0.8);
  addStrand(449, 4.2, 582, 446, 4.2, 642, 1.0);
  addStrand(446, 4.2, 642, 480, 4.2, 656, 0.8);

  // 人影（ガーデンプレイス内のあちこちに）
  const people: { x: number; z: number; y?: number }[] = [
    { x: 300.0, z: 502.0 },
    { x: 330.5, z: 514.5 },
    { x: 323.0, z: 493.5 },
    { x: 531.0, z: 636.0 },
    { x: 548.0, z: 642.0 },
    { x: 522.0, z: 644.0 },
    { x: 556.0, z: 636.0 },
    { x: 536.0, z: 650.0 },
    { x: 464.0, z: 652.0 },
    { x: 472.0, z: 636.0 },
    { x: 484.0, z: 648.0 },
    { x: 452.0, z: 630.0 },
    { x: 494.0, z: 600.0 },
    { x: 365.0, z: 570.0, y: -4 },
    { x: 400.0, z: 586.0, y: -4 },
    { x: 392.0, z: 564.0, y: -4 },
    { x: 405.0, z: 573.0, y: -4 },
    { x: 372.0, z: 588.0, y: -4 },
  ];
  for (const p of people) props.addPerson(p.x, p.z, p.y ?? 0);

  void rng;
}
