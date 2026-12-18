import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addSign, type InstanceItem } from './helpers';
import { CENTER, CENTER_PLAZA_BLDG, GLASS_SQUARE, LOBBY, PODIUM, TOWER } from './layout';
import { GardenProps, addGardenSign, createPlaneMat } from './garden_common';
import { makeFacadeTexture } from './textures';

/** Zone F・G: グラススクエア、センタープラザ（商業棟）、タワー基壇・タワー・1階ロビー */
export function buildGardenFacilities(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;

  // ============================================================
  // グラススクエア（センター広場の北・低層商業棟）
  // ============================================================
  {
    const g = GLASS_SQUARE;
    const gw = g.xMax - g.xMin;
    const gd = g.zMax - g.zMin;
    const gcx = (g.xMin + g.xMax) / 2;
    const gcz = (g.zMin + g.zMax) / 2;
    const mat = createPlaneMat(tex.glassFacade, 4, 3, { basic: true });
    addBox(scene, { material: mat, cx: gcx, cz: gcz, sx: gw, sz: gd, y0: 0, y1: 16, name: 'glass-square' });
    addBox(scene, { material: mats.stoneDark, cx: gcx, cz: gcz, sx: gw + 0.5, sz: gd + 0.5, y0: 0, y1: 1.2 });
    addBox(scene, { material: mats.stoneLight, cx: gcx, cz: gcz, sx: gw + 0.6, sz: gd + 0.6, y0: 15.7, y1: 16.2 });
    collision.addBox(g.xMin, g.xMax, g.zMin, g.zMax, 'glass-square');
    // サイン（西面と南面）
    addGardenSign(ctx, 'glassSquare', 4.6, 1.15, g.xMin - 0.08, 6.6, gcz + 1.5, -Math.PI / 2);
    addGardenSign(ctx, 'glassSquare', 4.6, 1.15, gcx, 10.8, g.zMax + 0.08, 0);
    // 西面の入口（暖色の店先）と庇
    addPlane(scene, mats.shop_studio, 5.4, 2.9, g.xMin - 0.07, 2.0, gcz + 1.5, -Math.PI / 2, 0, 'glass-square-entrance');
    addBox(scene, { material: mats.metalDark, cx: g.xMin - 1.0, cz: gcz + 1.5, sx: 2.0, sz: 5.8, y0: 3.85, y1: 4.05 });
    ctx.addSparkle(g.xMin - 1.2, 4.2, gcz + 1.5);
    ctx.addSparkle(g.xMin - 1.2, 4.2, gcz - 0.6);
    // 南面の店先の明かり（センター広場側）
    addPlane(scene, mats.shop_aoi, 4.6, 2.6, gcx - 4.5, 2.0, g.zMax + 0.07, 0, 0, 'glass-square-south-shop');
    const gl = new THREE.PointLight('#ffd9a8', 26, 22, 1.9);
    gl.position.set(g.xMin - 1.6, 3.4, gcz + 1.5);
    scene.add(gl);
    ctx.addPointLight(gl, 26, 20);
  }

  // ============================================================
  // センタープラザ（商業棟・赤レンガ調＋ガラスドーム）
  // ============================================================
  {
    const b = CENTER_PLAZA_BLDG;
    const bw = b.xMax - b.xMin;
    const bd = b.zMax - b.zMin;
    const bcx = (b.xMin + b.xMax) / 2;
    const bcz = (b.zMin + b.zMax) / 2;
    const mat = createPlaneMat(tex.brickFacade, 5, 4, { basic: true });
    addBox(scene, { material: mat, cx: bcx, cz: bcz, sx: bw, sz: bd, y0: 0, y1: 18, name: 'center-plaza-building' });
    addBox(scene, { material: mats.stoneDark, cx: bcx, cz: bcz, sx: bw + 0.5, sz: bd + 0.5, y0: 0, y1: 1.1 });
    addBox(scene, { material: mats.stoneLight, cx: bcx, cz: bcz, sx: bw + 0.6, sz: bd + 0.6, y0: 17.6, y1: 18.2 });
    collision.addBox(b.xMin, b.xMax, b.zMin, b.zMax, 'center-plaza-building');
    // ガラスドーム
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.glassTint);
    dome.scale.set(1, 0.55, 1);
    dome.position.set(bcx, 18.1, bcz);
    dome.name = 'center-plaza-dome';
    scene.add(dome);
    const domeRing = new THREE.Mesh(new THREE.TorusGeometry(8.25, 0.16, 6, 32), mats.metalDark);
    domeRing.rotation.x = Math.PI / 2;
    domeRing.position.set(bcx, 18.15, bcz);
    scene.add(domeRing);
    // サインと東面の店先（センター広場側）
    addGardenSign(ctx, 'centerPlaza', 4.6, 1.15, b.xMax + 0.08, 8.6, bcz, Math.PI / 2);
    addPlane(scene, mats.shop_lumi, 5.2, 2.8, b.xMax + 0.07, 2.2, bcz - 7, Math.PI / 2, 0, 'center-plaza-east-shop-1');
    addPlane(scene, mats.shop_wineShop, 5.2, 2.8, b.xMax + 0.07, 2.2, bcz + 7, Math.PI / 2, 0, 'center-plaza-east-shop-2');
    addBox(scene, { material: mats.roofRed, cx: b.xMax + 0.8, cz: bcz - 7, sx: 1.6, sz: 5.6, y0: 3.85, y1: 4.05 });
    addBox(scene, { material: mats.roofRed, cx: b.xMax + 0.8, cz: bcz + 7, sx: 1.6, sz: 5.6, y0: 3.85, y1: 4.05 });
    ctx.addSparkle(b.xMax + 1.1, 4.2, bcz - 7);
    ctx.addSparkle(b.xMax + 1.1, 4.2, bcz + 7);
    const bl = new THREE.PointLight('#ffd6a2', 30, 24, 1.9);
    bl.position.set(b.xMax + 1.8, 3.4, bcz);
    scene.add(bl);
    ctx.addPointLight(bl, 30, 24);
  }

  // ============================================================
  // タワー基壇・タワー本体（高さ 167m）
  // ============================================================
  {
    const p = PODIUM;
    const pw = p.xMax - p.xMin;
    const pd = p.zMax - p.zMin;
    const pcx = (p.xMin + p.xMax) / 2;
    const pcz = (p.zMin + p.zMax) / 2;
    const podiumTex = makeFacadeTexture({
      cols: 20,
      rows: 7,
      base: '#46362e',
      mortar: 'rgba(24,18,15,0.85)',
      litRatio: 0.3,
      seed: 712,
      warm: true,
      width: 512,
      height: 256,
      litPalette: ['#edc088', '#ffd9a4', '#d2a06a', '#f4e0c2'],
    });
    const podMat = new THREE.MeshBasicMaterial({ map: podiumTex });
    addBox(scene, { material: podMat, cx: pcx, cz: pcz, sx: pw, sz: pd, y0: -4, y1: p.height, name: 'tower-podium' });
    addBox(scene, { material: mats.stoneDark, cx: pcx, cz: pcz, sx: pw + 1.0, sz: pd + 1.0, y0: p.height - 0.35, y1: p.height + 0.25 });
    collision.addBox(p.xMin, p.xMax, p.zMin, p.zMax, 'tower-podium');
    // 基壇の北面（センター広場側）の柱・コーニス・日除け
    const pilasterLower: InstanceItem[] = [];
    const pilasterUpper: InstanceItem[] = [];
    const awnings: InstanceItem[] = [];
    for (const x of [358.5, 367, 375.5, 384, 392.5, 401, 409.5, 418, 426.5]) {
      pilasterLower.push({ x, y: -1.5, z: p.zMin - 0.2, sx: 0.38, sy: 5.0, sz: 0.42 });
      pilasterUpper.push({ x, y: 6.5, z: p.zMin - 0.12, sx: 0.3, sy: 10.7, sz: 0.24 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.brickDark, pilasterLower, 'podium-pilasters-lower');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.brickDark, pilasterUpper, 'podium-pilasters-upper');
    addBox(scene, { material: mats.stoneDark, cx: 391, cz: p.zMin - 0.25, sx: pw - 2.0, sz: 0.5, y0: 0.75, y1: 1.15, name: 'podium-cornice' });
    for (let i = 0; i < 6; i++) {
      awnings.push({ x: 363 + i * 8.2, y: 0.58, z: p.zMin - 0.85, sx: 7.1, sy: 0.12, sz: 1.55 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.roofRed, awnings, 'podium-shop-awnings');
    for (let i = 0; i < 28; i++) {
      const x = 359 + i * 1.85;
      ctx.addGold(x, 1.25, p.zMin - 0.55);
      if (i % 6 === 0) ctx.addSparkle(x, 1.25, p.zMin - 0.55);
    }
    // 塔本体（基壇の上に立ち上がる）。ファサードは窓の並びを 2×2 反復
    const t = TOWER;
    const tw = t.xMax - t.xMin;
    const td = t.zMax - t.zMin;
    const tcx = (t.xMin + t.xMax) / 2;
    const tcz = (t.zMin + t.zMax) / 2;
    const towerTex = tex.towerFacade.clone();
    towerTex.wrapS = THREE.RepeatWrapping;
    towerTex.wrapT = THREE.RepeatWrapping;
    towerTex.repeat.set(2, 2);
    towerTex.needsUpdate = true;
    const towerMat = new THREE.MeshBasicMaterial({ map: towerTex });
    addBox(scene, { material: towerMat, cx: tcx, cz: tcz, sx: tw, sz: td, y0: 12, y1: t.height, name: 'garden-tower' });
    collision.addBox(t.xMin, t.xMax, t.zMin, t.zMax, 'garden-tower');
    // 頂部のクラウン・アンテナ・航空障害灯
    addBox(scene, { material: mats.metalDark, cx: tcx, cz: tcz, sx: tw - 12, sz: td - 12, y0: t.height, y1: t.height + 3.2, name: 'tower-crown' });
    addBox(scene, { material: towerMat, cx: tcx, cz: tcz, sx: tw - 26, sz: td - 26, y0: t.height + 3.2, y1: t.height + 6.5, name: 'tower-crown-top' });
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 9, 8), mats.metalDark);
    mast.position.set(tcx, t.height + 11, tcz);
    scene.add(mast);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#e04b35' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), beaconMat);
    beacon.position.set(tcx, t.height + 15.6, tcz);
    beacon.name = 'tower-aviation-beacon';
    beacon.userData.noMerge = true;
    scene.add(beacon);
    ctx.addRed(tcx, t.height + 15.6, tcz);
    ctx.addRed(tcx, t.height + 1.2, tcz);
    // 点灯の瞬き（航空障害灯）
    ctx.updatables.push({
      update(_dt, elapsed) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 1.6);
        const m = beacon.material as THREE.MeshBasicMaterial;
        m.color.setRGB(0.88 * pulse + 0.12, 0.2 * pulse, 0.12 * pulse);
      },
    });
    // 基壇の東面の窓明かり（ロビー付近）
    addPlane(scene, mats.glowWarm, 5.0, 2.4, p.xMax + 0.06, 1.8, 600.2, Math.PI / 2, 0, 'podium-east-window-1');
    addPlane(scene, mats.glowWarm, 5.0, 2.4, p.xMax + 0.06, 1.8, 621.0, Math.PI / 2, 0, 'podium-east-window-2');
    // 基壇の屋上の植栽（見た目のみ）
    const roofPlanters: InstanceItem[] = [];
    for (const x of [362, 372, 384, 398, 410, 422]) {
      roofPlanters.push({ x, y: p.height + 0.65, z: 601.5, sx: 2.2, sy: 0.7, sz: 0.9 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliage, roofPlanters, 'podium-roof-hedges');
  }

  // ============================================================
  // タワー1階 公共ロビー（Zone G・東側ガラスパビリオン）
  // ============================================================
  {
    const l = LOBBY;
    const lw = l.xMax - l.xMin;
    const ld = l.zMax - l.zMin;
    const lcx = (l.xMin + l.xMax) / 2;
    const lcz = (l.zMin + l.zMax) / 2;
    const ceilH = 4.7;
    // 床と天井
    addPlane(scene, createPlaneMat(tex.tileFloor, 9, 10, { roughness: 0.4, metalness: 0.05 }), lw, ld, lcx, 0.012, lcz, 0, -Math.PI / 2, 'lobby-floor');
    const ceilMat = new THREE.MeshStandardMaterial({ color: '#cfc5b2', roughness: 0.85, side: THREE.DoubleSide });
    addPlane(scene, ceilMat, lw, ld, lcx, ceilH, lcz, 0, Math.PI / 2, 'lobby-ceiling');
    // ガラス外周（北・南・東の扉の両脇）とフレーム
    addBox(scene, { material: mats.glassTint, cx: lcx, cz: l.zMin + 0.04, sx: lw, sz: 0.08, y0: 0.05, y1: ceilH - 0.1, name: 'lobby-glass-n' });
    addBox(scene, { material: mats.glassTint, cx: lcx, cz: l.zMax - 0.04, sx: lw, sz: 0.08, y0: 0.05, y1: ceilH - 0.1, name: 'lobby-glass-s' });
    addBox(scene, { material: mats.glassTint, cx: l.xMax - 0.04, cz: (l.zMin + l.doorZMin) / 2, sx: 0.08, sz: l.doorZMin - l.zMin, y0: 0.05, y1: ceilH - 0.1, name: 'lobby-glass-e1' });
    addBox(scene, { material: mats.glassTint, cx: l.xMax - 0.04, cz: (l.doorZMax + l.zMax) / 2, sx: 0.08, sz: l.zMax - l.doorZMax, y0: 0.05, y1: ceilH - 0.1, name: 'lobby-glass-e2' });
    // フレーム（マリオンと梁）
    const frameItems: InstanceItem[] = [];
    for (let x = l.xMin; x <= l.xMax + 0.01; x += 2.25) {
      frameItems.push({ x, y: ceilH / 2, z: l.zMin, sx: 0.1, sy: ceilH, sz: 0.14 });
      frameItems.push({ x, y: ceilH / 2, z: l.zMax, sx: 0.1, sy: ceilH, sz: 0.14 });
    }
    for (let z = l.zMin; z <= l.zMax + 0.01; z += 2.0) {
      frameItems.push({ x: l.xMin, y: ceilH / 2, z, sx: 0.1, sy: ceilH, sz: 0.1 });
      if (z < l.doorZMin || z > l.doorZMax) frameItems.push({ x: l.xMax, y: ceilH / 2, z, sx: 0.1, sy: ceilH, sz: 0.1 });
    }
    for (const y of [0.08, ceilH - 0.08]) {
      frameItems.push({ x: lcx, y, z: l.zMin, sx: lw, sy: 0.14, sz: 0.14 });
      frameItems.push({ x: lcx, y, z: l.zMax, sx: lw, sy: 0.14, sz: 0.14 });
      frameItems.push({ x: l.xMax, y, z: l.zMin, sx: 0.14, sy: 0.14, sz: l.doorZMin - l.zMin });
      frameItems.push({ x: l.xMax, y, z: l.zMax, sx: 0.14, sy: 0.14, sz: l.zMax - l.doorZMax });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, frameItems, 'lobby-frame');
    // ロビーの当たり判定（東の扉の開口あり）
    collision.addWall(l.xMin, l.zMin, l.xMax, l.zMin, 'lobby-n');
    collision.addWall(l.xMin, l.zMax, l.xMax, l.zMax, 'lobby-s');
    collision.addWall(l.xMin, l.zMin, l.xMin, l.zMax, 'lobby-w');
    collision.addWall(l.xMax, l.zMin, l.xMax, l.doorZMin, 'lobby-e1');
    collision.addWall(l.xMax, l.doorZMax, l.xMax, l.zMax, 'lobby-e2');
    // 西面の内装（木調パネル）とエレベーター扉
    addPlane(scene, mats.wood, lw + 0.8, ceilH - 0.1, l.xMin + 0.05, ceilH / 2, lcz, Math.PI / 2, 0, 'lobby-wood-wall');
    const liftItems: InstanceItem[] = [];
    const liftLed: InstanceItem[] = [];
    for (const z of [l.zMin + 5, lcz, l.zMax - 5]) {
      liftItems.push({ x: l.xMin + 0.12, y: 1.25, z, sx: 0.06, sy: 2.4, sz: 1.35 });
      liftLed.push({ x: l.xMin + 0.17, y: 2.62, z, sx: 0.05, sy: 0.18, sz: 0.9 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, liftItems, 'lobby-elevator-doors');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowBlue, liftLed, 'lobby-elevator-leds');
    // 受付カウンターと植栽
    addBox(scene, { material: mats.woodDark, cx: 439.5, cz: 608.4, sx: 3.8, sz: 0.9, y0: 0.05, y1: 1.05 });
    addBox(scene, { material: mats.stoneLight, cx: 439.5, cz: 608.4, sx: 4.0, sz: 1.05, y0: 1.05, y1: 1.13 });
    addBox(scene, { material: mats.metalBrass, cx: 441.5, cz: 608.4, sx: 0.35, sz: 0.25, y0: 1.13, y1: 1.5 });
    addBox(scene, { material: mats.foliage, cx: 441.5, cz: 608.4, sx: 0.5, sz: 0.42, y0: 1.45, y1: 1.85 });
    collision.addBoxCenter(439.5, 608.4, 4.0, 1.1, 'lobby-desk');
    // ベンチ
    props.addBench(441.5, 621.0, 0, 0);
    // サイン（エレベーター上部）
    addGardenSign(ctx, 'towerLobby', 3.8, 0.95, l.xMin + 0.2, 3.65, lcz, Math.PI / 2);
    // 天井の照明（細長い発光帯）
    const ceilingLights: InstanceItem[] = [];
    for (const x of [435, 439.5, 444]) {
      for (const z of [609, 615.5, 620.5]) {
        ceilingLights.push({ x, y: ceilH - 0.04, z, sx: 0.18, sy: 0.04, sz: 3.4 });
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowSoft, ceilingLights, 'lobby-ceiling-lights');
    for (const x of [435, 439.5, 444]) for (const z of [609, 615.5, 620.5]) ctx.addSparkle(x, ceilH - 0.3, z);
    // 入口の庇・フレーム・灯り（東面 x = l.xMax）
    addBox(scene, { material: mats.metalDark, cx: l.xMax + 1.0, cz: lcz, sx: 2.2, sz: 7.8, y0: ceilH - 0.12, y1: ceilH + 0.12 });
    addBox(scene, { material: mats.metalDark, cx: l.xMax, cz: l.doorZMin, sx: 0.16, sy: ceilH, sz: 0.16, y0: 0, y1: ceilH });
    addBox(scene, { material: mats.metalDark, cx: l.xMax, cz: l.doorZMax, sx: 0.16, sy: ceilH, sz: 0.16, y0: 0, y1: ceilH });
    addPlane(scene, mats.glowWarm, 2.2, 0.5, l.xMax + 0.12, ceilH + 0.25, lcz, Math.PI / 2, 0, 'lobby-entry-glow');
    ctx.addSparkle(l.xMax + 0.6, ceilH - 0.4, lcz - 2.5);
    ctx.addSparkle(l.xMax + 0.6, ceilH - 0.4, lcz + 2.5);
    // ロビーの点光源
    const ll = new THREE.PointLight('#ffe0b8', 100, 27, 1.6);
    ll.position.set(lcx, 3.7, lcz);
    scene.add(ll);
    ctx.addPointLight(ll, 100, 76);
    // フォアコート（ロビー前）の灯りと植栽
    props.addTopiary(l.xMax + 3.2, l.zMin + 1.5, 0, 1.8);
    props.addTopiary(l.xMax + 3.2, l.zMax - 1.5, 0, 1.8);
    props.addLamp({ x: l.xMax + 3.4, z: lcz, height: 4.2, arm: false });
  }

  // タワー周辺の広場（フォアコート）と暖色の灯り
  const fl = new THREE.PointLight('#ffd2a0', 20, 26, 1.8);
  fl.position.set(466, 5.0, 640);
  scene.add(fl);
  ctx.addPointLight(fl, 20, 16);
  void CENTER;
}
