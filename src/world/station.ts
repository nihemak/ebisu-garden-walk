import * as THREE from 'three';
import { addBox, addCorridorColliders, addInstances, addPlane, addRibbon, addSign, addWallRibbon, offsetPoints } from './helpers';
import {
  ATRE,
  ESC_A,
  JR_GATE,
  LEVEL_3F,
  sampleSegment,
  type Vec2,
} from './layout';
import type { WorldContext } from './context';
import { createRng } from './rng';
import { createPlaneMat } from './garden_common';

const upVec = (x: number, y: number, z: number): [number, number, number] => [x, y, z];

/** Zone A〜C: 1番出口の地上、エスカレーター、アトレ3階の通路、JR東口改札前 */
export function buildStation(ctx: WorldContext): void {
  const { scene, collision, mats } = ctx;
  const rng = createRng(1201);

  // ============================================================
  // Zone A: 1番出口の地上（小さな駅前ロビー）
  // ============================================================
  // 床（石畳）
  const exitFloorMat = createPlaneMat(ctx.tex.stonePaving, 8, 8, { roughness: 0.88 });
  addPlane(scene, exitFloorMat, 16, 17, 4, 0.002, 5.0, 0, -Math.PI / 2, 'exit1-floor');
  const stationBrickMat = createPlaneMat(ctx.tex.brickWall, 5, 5, { roughness: 0.92 });
  // 床の縁取り
  addBox(scene, { material: mats.stoneDark, cx: 4, cz: -3.4, sx: 16.5, sz: 0.5, y0: -0.1, y1: 0.05 });
  addBox(scene, { material: mats.stoneDark, cx: -3.6, cz: 5, sx: 0.5, sz: 17.5, y0: -0.1, y1: 0.05 });
  addBox(scene, { material: mats.stoneDark, cx: 11.6, cz: 5, sx: 0.5, sz: 17.5, y0: -0.1, y1: 0.05 });
  addBox(scene, { material: mats.stoneDark, cx: 4, cz: 13.6, sx: 16.5, sz: 0.5, y0: -0.1, y1: 0.05 });

  // 出口1のファサード（石調の壁・地下へ続く階段の気配）
  addBox(scene, { material: mats.stone, cx: -3.2, cz: 5, sx: 1.0, sz: 17.5, y0: 0, y1: 8.5, name: 'exit1-west-wall' });
  addBox(scene, { material: mats.stone, cx: 4, cz: -3.2, sx: 16.5, sz: 1.0, y0: 0, y1: 8.5, name: 'exit1-north-wall' });
  addBox(scene, { material: stationBrickMat, cx: 11.4, cz: 1.2, sx: 1.0, sz: 8.8, y0: 0, y1: 8.5, name: 'exit1-east-wall-n' });
  addBox(scene, { material: stationBrickMat, cx: 11.4, cz: 11.9, sx: 1.0, sz: 2.6, y0: 0, y1: 8.5, name: 'exit1-east-wall-s' });
  addBox(scene, { material: mats.stoneDark, cx: 4, cz: 13.2, sx: 16.0, sz: 0.9, y0: 0, y1: 4.0, name: 'exit1-south-parapet' });
  // 地下への階段（見た目のみ・柵で入れない）
  addBox(scene, { material: mats.metalDark, cx: -1.2, cz: 1.8, sx: 3.4, sz: 4.2, y0: -0.08, y1: 0.06, name: 'exit1-stairwell' });
  for (let i = 0; i < 6; i++) {
    addBox(scene, { material: mats.stone, cx: -2.4 + i * 0.0, cz: 0.15 + i * 0.55, sx: 2.9, sz: 0.5, y0: -0.4 - i * 0.16, y1: -0.1 - i * 0.16 });
  }
  // 地下へ続く階段の手すりと天井の気配
  addBox(scene, { material: mats.metalBrass, cx: -2.85, cz: 1.6, sx: 0.08, sz: 3.8, y0: 0.0, y1: 0.95 });
  addBox(scene, { material: mats.metalBrass, cx: 0.45, cz: 1.6, sx: 0.08, sz: 3.8, y0: 0.0, y1: 0.95 });
  // 1番出口の案内板（エスカレーター基部のアーチ上に掲出）
  // ※位置は下のアーチ作成後に計算する
  // エスカレーター基部のゲート風アーチ（歩行を邪魔しないよう両脇に柱を置く）
  const gateDir = new THREE.Vector2(ESC_A.x2 - ESC_A.x1, ESC_A.z2 - ESC_A.z1).normalize();
  const gateRight = new THREE.Vector2(-gateDir.y, gateDir.x);
  for (const side of [-1, 1]) {
    addBox(scene, {
      material: mats.stoneLight,
      cx: ESC_A.x1 + gateRight.x * side * 3.35,
      cz: ESC_A.z1 + gateRight.y * side * 3.35,
      sx: 0.62,
      sz: 0.62,
      y0: 0,
      y1: 4.0,
    });
    addBox(scene, {
      material: mats.metalBrass,
      cx: ESC_A.x1 + gateRight.x * side * 3.35,
      cz: ESC_A.z1 + gateRight.y * side * 3.35,
      sx: 0.8,
      sy: 0.18,
      sz: 0.8,
      y0: 4.0,
      y1: 4.18,
    });
    ctx.addSparkle(ESC_A.x1 + gateRight.x * side * 3.35, 4.35, ESC_A.z1 + gateRight.y * side * 3.35);
  }
  addBox(scene, {
    material: mats.stoneLight,
    cx: ESC_A.x1,
    cz: ESC_A.z1,
    sx: 7.4,
    sy: 0.55,
    sz: 0.45,
    y0: 3.85,
    y1: 4.4,
    rotY: Math.atan2(-gateRight.y, gateRight.x),
  });
  addSign(
    scene,
    mats.sign_exit1,
    3.4,
    0.86,
    ESC_A.x1 - gateDir.x * 0.3,
    4.95,
    ESC_A.z1 - gateDir.y * 0.3,
    Math.atan2(-gateDir.x, -gateDir.y),
    'sign-exit1',
  );
  // アーチ上の金色の電飾（入口の目印）
  for (let i = 0; i < 15; i++) {
    const t = i / 14 - 0.5;
    ctx.addGold(ESC_A.x1 + gateRight.x * t * 7.1, 4.45, ESC_A.z1 + gateRight.y * t * 7.1);
  }
  // 天井の照明（暖色）と案内板
  const exitLampGeo = new THREE.SphereGeometry(0.16, 10, 8);
  addInstances(
    scene,
    exitLampGeo,
    mats.glowSoft,
    [
      { x: -1.5, y: 4.0, z: 4.2, sx: 1.2, sy: 0.55, sz: 1.2 },
      { x: 1.0, y: 4.0, z: 3.8, sx: 1.0, sy: 0.5, sz: 1.0 },
      { x: 4.6, y: 3.0, z: 2.6, sx: 1.1, sy: 0.7, sz: 1.1 },
    ],
    'exit1-lamps',
  );
  // 案内板（創作の地図パネル）
  const mapBoard = new THREE.Group();
  void mapBoard;
  addBox(scene, { material: mats.woodDark, cx: 6.0, cz: 9.8, sx: 1.6, sz: 0.12, y0: 0, y1: 1.9 });
  addBox(scene, { material: mats.metalBrass, cx: 6.0, cz: 9.7, sx: 1.3, sz: 0.04, y0: 0.35, y1: 1.65 });
  // 出口1の両脇の植栽（自然な境界）
  addBox(scene, { material: mats.stoneDark, cx: 7.6, cz: 12.4, sx: 2.2, sz: 1.0, y0: 0, y1: 0.55 });
  addBox(scene, { material: mats.foliage, cx: 7.6, cz: 12.4, sx: 2.0, sz: 0.8, y0: 0.55, y1: 1.1 });
  collision.addBox(7.6 - 1.1, 7.6 + 1.1, 12.4 - 0.5, 12.4 + 0.5, 'exit1-planter');

  // Zone A 地面の外周コライダー
  const half = 0.5;
  // 西壁
  collision.addWall(-2.7, -3.2 - half, -2.7, 13.6 + half, 'station-west');
  // 北壁
  collision.addWall(-3.2, -2.7, 11.4 + half, -2.7, 'station-north');
  // 南のパラペット
  collision.addWall(-3.2, 13.2, 11.4, 13.2, 'station-south');
  // 東壁（エスカレーター開口部を空ける）
  // エスカレーター中心線 (8,6)->(40,31.8) が x=11.4 を横切る位置と幅から開口部を計算する
  const escGapT = (11.4 - ESC_A.x1) / (ESC_A.x2 - ESC_A.x1);
  const escGapZc = ESC_A.z1 + (ESC_A.z2 - ESC_A.z1) * escGapT;
  const escHorizLen = Math.hypot(ESC_A.x2 - ESC_A.x1, ESC_A.z2 - ESC_A.z1);
  const escGapHalfZ = ((ESC_A.halfW + 0.55) * escHorizLen) / (ESC_A.x2 - ESC_A.x1);
  const escGapZ0 = escGapZc - escGapHalfZ - 0.15;
  const escGapZ1 = escGapZc + escGapHalfZ + 0.15;
  collision.addWall(11.4, -2.7, 11.4, escGapZ0, 'station-east-n');
  collision.addWall(11.4, escGapZ1, 11.4, 13.2, 'station-east-s');

  // ============================================================
  // Zone A: エスカレーター（1番出口正面 → 3階）
  // ============================================================
  const escDir = new THREE.Vector2(ESC_A.x2 - ESC_A.x1, ESC_A.z2 - ESC_A.z1).normalize();
  const escLen = Math.hypot(ESC_A.x2 - ESC_A.x1, ESC_A.z2 - ESC_A.z1);
  const escRight = new THREE.Vector2(-escDir.y, escDir.x);
  const escLeft = new THREE.Vector2(escDir.y, -escDir.x);
  // 床（エスカレーターの踏み面のベース）
  addRibbon(scene, {
    material: mats.stone,
    points: [
      { x: ESC_A.x1, z: ESC_A.z1 },
      { x: ESC_A.x2, z: ESC_A.z2 },
    ],
    halfW: ESC_A.halfW,
    y: (s, total) => ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / total,
    vScale: 3,
    name: 'escalator-floor',
  });
  // ステップ（インスタンス）: 上り階段らしい段差
  const stepCount = 46;
  const stepItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let i = 0; i < stepCount; i++) {
    const f = (i + 0.5) / stepCount;
    const s = f * escLen;
    const cx = ESC_A.x1 + escDir.x * s;
    const cz = ESC_A.z1 + escDir.y * s;
    const cy = ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / escLen;
    stepItems.push({ x: cx, y: cy + 0.03, z: cz, sx: 3.5, sy: 0.14, sz: 0.42, rotY: -Math.atan2(escDir.y, escDir.x) });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, stepItems, 'escalator-steps');
  // ステップの黄色い縁取り
  const stepEdgeItems = stepItems.map((it) => ({
    x: it.x + escLeft.x * 1.62 + escDir.x * 0.0,
    y: it.y + 0.08,
    z: it.z + escLeft.y * 1.62,
    sx: 0.12,
    sy: 0.03,
    sz: 0.42,
    rotY: it.rotY,
  }));
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowGold, stepEdgeItems, 'escalator-step-edges');
  // ガラスのバラストレード（両側）と黒い手すり
  for (const side of [1, -1]) {
    const ox = (side > 0 ? escLeft.x : escRight.x) * (ESC_A.halfW + 0.15);
    const oz = (side > 0 ? escLeft.y : escRight.y) * (ESC_A.halfW + 0.15);
    const pts = [
      { x: ESC_A.x1 + ox, z: ESC_A.z1 + oz },
      { x: ESC_A.x2 + ox, z: ESC_A.z2 + oz },
    ];
    addWallRibbon(scene, {
      material: mats.glassTint,
      points: pts,
      offset: 0,
      height: 1.15,
      y: (s, total) => ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / total + 0.22,
      name: 'escalator-glass',
    });
    addWallRibbon(scene, {
      material: mats.metalDark,
      points: pts,
      offset: 0,
      height: 0.12,
      y: (s, total) => ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / total + 1.34,
      name: 'escalator-handrail',
    });
  }
  // エスカレーターの側壁コライダー（バラストレード位置）
  collision.addWall(ESC_A.x1 + escLeft.x * (ESC_A.halfW + 0.15), ESC_A.z1 + escLeft.y * (ESC_A.halfW + 0.15), ESC_A.x2 + escLeft.x * (ESC_A.halfW + 0.15), ESC_A.z2 + escLeft.y * (ESC_A.halfW + 0.15), 'escalator-left');
  collision.addWall(ESC_A.x1 + escRight.x * (ESC_A.halfW + 0.15), ESC_A.z1 + escRight.y * (ESC_A.halfW + 0.15), ESC_A.x2 + escRight.x * (ESC_A.halfW + 0.15), ESC_A.z2 + escRight.y * (ESC_A.halfW + 0.15), 'escalator-right');
  // 駅ロビーの東壁上の開口部とエスカレーター側壁の隙間を塞ぐ
  const baseLeft = { x: ESC_A.x1 + escLeft.x * (ESC_A.halfW + 0.15), z: ESC_A.z1 + escLeft.y * (ESC_A.halfW + 0.15) };
  const baseRight = { x: ESC_A.x1 + escRight.x * (ESC_A.halfW + 0.15), z: ESC_A.z1 + escRight.y * (ESC_A.halfW + 0.15) };
  collision.addWall(baseLeft.x, baseLeft.z, 11.4, escGapZ0, 'escalator-seal-left');
  collision.addWall(baseRight.x, baseRight.z, 11.4, escGapZ1, 'escalator-seal-right');
  // エスカレーターの壁・天井の建築（明るい石調の吹き抜け）
  const escWallH = 7.5;
  // 左壁（ESCの進行方向に対して左=北東側）と右壁
  for (const [side, off] of [
    ['left', ESC_A.halfW + 0.55],
    ['right', -(ESC_A.halfW + 0.55)],
  ] as const) {
    const pts = offsetPoints(
      [
        { x: ESC_A.x1, z: ESC_A.z1 },
        { x: ESC_A.x2, z: ESC_A.z2 },
      ],
      off,
    );
    addWallRibbon(scene, {
      material: mats.stone,
      points: pts,
      offset: 0,
      height: escWallH,
      y: (s, total) => ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / total - 1.5,
      name: `escalator-wall-${side}`,
    });
  }
  // 天井（エスカレーター上部の吹き抜け）
  addRibbon(scene, {
    material: new THREE.MeshStandardMaterial({ color: '#cfc4ad', roughness: 0.8, side: THREE.DoubleSide }),
    points: [
      { x: ESC_A.x1, z: ESC_A.z1 },
      { x: ESC_A.x2, z: ESC_A.z2 },
    ],
    halfW: ESC_A.halfW + 0.9,
    y: (s, total) => ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / total + escWallH - 1.5,
    vScale: 4,
    name: 'escalator-ceiling',
  });
  // ステップ横の灯り（小さな点灯）と天井の照明
  const escCeilLamps: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const rotEsc = -Math.atan2(escDir.y, escDir.x);
  for (let i = 0; i < 8; i++) {
    const s = ((i + 0.5) / 8) * escLen;
    const cx = ESC_A.x1 + escDir.x * s;
    const cz = ESC_A.z1 + escDir.y * s;
    const cy = ESC_A.y1 + ((ESC_A.y2 - ESC_A.y1) * s) / escLen + 4.2;
    ctx.addSparkle(cx, cy, cz);
    escCeilLamps.push({ x: cx, y: cy + 1.55, z: cz, sx: 0.55, sy: 0.06, sz: 1.8, rotY: rotEsc });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowSoft, escCeilLamps, 'escalator-ceiling-lamps');
  // 1番出口の地上を暖かく照らす点光源
  const exitLight = new THREE.PointLight('#ffd6a2', 170, 40, 1.5);
  exitLight.position.set(4.5, 4.3, 4.2);
  scene.add(exitLight);
  ctx.addPointLight(exitLight, 170, 120);
  // 出口1の地上とエスカレーター上端の継ぎ目を塞ぐ壁
  const topLeft = { x: ESC_A.x2 + escLeft.x * (ESC_A.halfW + 0.55), z: ESC_A.z2 + escLeft.y * (ESC_A.halfW + 0.55) };
  const topRight = { x: ESC_A.x2 + escRight.x * (ESC_A.halfW + 0.55), z: ESC_A.z2 + escRight.y * (ESC_A.halfW + 0.55) };
  // 3階ホールの床パッチ（継ぎ目の隙間を埋める）
  const junctionFloorMat = createPlaneMat(ctx.tex.tileFloor, 6, 6, { roughness: 0.4, metalness: 0.05 });
  addPlane(scene, junctionFloorMat, 11, 11, ESC_A.x2, LEVEL_3F + 0.001, ESC_A.z2, 0, -Math.PI / 2, 'atre-junction-floor');
  collision.addWall(topLeft.x, topLeft.z, ESC_A.x2 + 4.2, ESC_A.z2 - 2.0, 'esc-top-seal-left');
  collision.addWall(topRight.x, topRight.z, ESC_A.x2 - 2.0, ESC_A.z2 + 4.2, 'esc-top-seal-right');

  // ============================================================
  // Zone B: アトレ恵比寿 3階の一直線の通路
  // ============================================================
  const atrePts: Vec2[] = [
    { x: ATRE.x1, z: ATRE.z1 },
    { x: ATRE.x2, z: ATRE.z2 },
  ];
  const atreLen = Math.hypot(ATRE.x2 - ATRE.x1, ATRE.z2 - ATRE.z1);
  const atreDir = new THREE.Vector2(ATRE.x2 - ATRE.x1, ATRE.z2 - ATRE.z1).normalize();
  const atreRight = new THREE.Vector2(-atreDir.y, atreDir.x);
  const atreLeft = new THREE.Vector2(atreDir.y, -atreDir.x);
  const atreCeilH = 4.4;

  // 床（明るいタイル）
  addRibbon(scene, {
    material: mats.tileFloor,
    points: atrePts,
    halfW: ATRE.halfW,
    y: () => ATRE.y,
    vScale: 3.6,
    uvAcross: 2,
    name: 'atre-floor',
  });
  // 天井（明るいクリーム色・両面。夜でも館内が明るく見えるよう発光を強める）
  const atreCeilMat = new THREE.MeshStandardMaterial({ color: '#f6ecd8', roughness: 0.82, side: THREE.DoubleSide, emissive: '#8d7a58', emissiveIntensity: 0.95 });
  addRibbon(scene, {
    material: atreCeilMat,
    points: atrePts,
    halfW: ATRE.halfW + 0.1,
    y: () => ATRE.y + atreCeilH,
    vScale: 4,
    uvAcross: 2,
    name: 'atre-ceiling',
  });
  // 床の明るさを底上げする淡いタイルの重ね（発光寄りの明るい店舗床）
  const atreFloorBrightMat = new THREE.MeshStandardMaterial({
    color: '#fff3dd',
    roughness: 0.42,
    metalness: 0.04,
    emissive: '#6b5c45',
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  addRibbon(scene, {
    material: atreFloorBrightMat,
    points: atrePts,
    halfW: ATRE.halfW - 0.05,
    y: () => ATRE.y + 0.004,
    vScale: 3.6,
    uvAcross: 2,
    name: 'atre-floor-bright',
  });
  // 両側の壁（店先の背面）
  for (const off of [ATRE.halfW + 0.3, -(ATRE.halfW + 0.3)]) {
    addWallRibbon(scene, {
      material: mats.brickWall,
      points: atrePts,
      offset: off,
      height: atreCeilH,
      y: () => ATRE.y,
      name: 'atre-wall',
    });
  }
  // コリドーの当たり判定（左右の壁）。始点はエスカレーター上端、終点はスカイウォーク入口で接続
  addCorridorColliders(collision, atrePts, ATRE.halfW + 0.2, { startTrim: 0.6, endTrim: 0.5, tag: 'atre-wall' });

  // 店先（左・右交互）: 創作の店名と灯り
  const shopKeys = ['aoi', 'lumi', 'pan', 'flower', 'mimosa', 'kasa', 'record', 'hinata', 'studio', 'wineShop', 'toy', 'flower2'];
  let shopIdx = 0;
  const shopPositions: { s: number; side: 1 | -1; key: string }[] = [];
  for (let s = 12; s < atreLen - 8; s += 24.5) {
    shopPositions.push({ s, side: 1, key: shopKeys[shopIdx % shopKeys.length] });
    shopIdx++;
    if (s + 12.25 < atreLen - 8) {
      shopPositions.push({ s: s + 12.25, side: -1, key: shopKeys[shopIdx % shopKeys.length] });
      shopIdx++;
    }
  }
  for (const sp of shopPositions) {
    const nx = sp.side > 0 ? -atreRight.x : atreRight.x;
    const nz = sp.side > 0 ? -atreRight.y : atreRight.y;
    const off = sp.side * (ATRE.halfW - 0.12);
    const px = ATRE.x1 + atreDir.x * sp.s + atreRight.x * off;
    const pz = ATRE.z1 + atreDir.y * sp.s + atreRight.y * off;
    const rotY = Math.atan2(nx, nz);
    const mat = mats[`shop_${sp.key}`];
    const mesh = addPlane(scene, mat, 7.2, 3.6, px, ATRE.y + 1.9, pz, rotY, 0, `shop-${sp.key}`);
    mesh.renderOrder = 1;
    // 店先の照明（暖色の小さなグロー）
    ctx.addSparkle(px - nx * 1.4, ATRE.y + 3.3, pz - nz * 1.4);
  }
  // 通路の柱（木目・真鍮調のアクセント）を左右にインスタンス配置
  const pillarItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  for (let s = 8; s < atreLen; s += 24.5) {
    for (const side of [1, -1]) {
      const off = side * (ATRE.halfW - 0.55);
      pillarItems.push({
        x: ATRE.x1 + atreDir.x * s + atreRight.x * off,
        y: ATRE.y + atreCeilH / 2,
        z: ATRE.z1 + atreDir.y * s + atreRight.y * off,
        sx: 0.45,
        sy: atreCeilH,
        sz: 0.45,
      });
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, pillarItems, 'atre-pillars');

  // 天井の梁と照明（インスタンス）
  const beamItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const lampItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  const lampRodItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  const lightStripItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const rotYBeam = -Math.atan2(atreDir.y, atreDir.x);
  for (let s = 2; s < atreLen; s += 8.2) {
    const cx = ATRE.x1 + atreDir.x * s;
    const cz = ATRE.z1 + atreDir.y * s;
    beamItems.push({ x: cx, y: ATRE.y + atreCeilH - 0.18, z: cz, sx: 0.26, sy: 0.3, sz: ATRE.halfW * 2, rotY: rotYBeam });
    // 丸型ペンダント（中央に 2 個）
    for (const off of [-1.7, 1.7]) {
      const lx = cx + atreRight.x * off;
      const lz = cz + atreRight.y * off;
      lampItems.push({ x: lx, y: ATRE.y + atreCeilH - 0.95, z: lz, sx: 0.55, sy: 0.28, sz: 0.55 });
      lampRodItems.push({ x: lx, y: ATRE.y + atreCeilH - 0.55, z: lz, sx: 0.04, sy: 0.7, sz: 0.04 });
    }
    lightStripItems.push({ x: cx + atreDir.x * 4.1, y: ATRE.y + atreCeilH - 0.06, z: cz + atreDir.y * 4.1, sx: 0.16, sy: 0.05, sz: 3.2, rotY: rotYBeam });
  }
  // 左右の壁の高い位置に連続したコーブ照明（館内全体を明るく見せる発光帯）
  for (const side of [1, -1]) {
    const off = side * (ATRE.halfW - 0.08);
    const cxm = ATRE.x1 + atreDir.x * (atreLen * 0.5) + atreRight.x * off;
    const czm = ATRE.z1 + atreDir.y * (atreLen * 0.5) + atreRight.y * off;
    lightStripItems.push({ x: cxm, y: ATRE.y + 3.12, z: czm, sx: atreLen - 2, sy: 0.14, sz: 0.07, rotY: rotYBeam });
    // 床に沿った裾の明かり（足元のウォールウォッシャー）
    const cx2 = ATRE.x1 + atreDir.x * (atreLen * 0.5) + atreRight.x * side * (ATRE.halfW - 0.14);
    const cz2 = ATRE.z1 + atreDir.y * (atreLen * 0.5) + atreRight.y * side * (ATRE.halfW - 0.14);
    lightStripItems.push({ x: cx2, y: ATRE.y + 0.12, z: cz2, sx: atreLen - 2.5, sy: 0.09, sz: 0.05, rotY: rotYBeam });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, beamItems, 'atre-beams');
  addInstances(scene, new THREE.SphereGeometry(1, 12, 8), mats.glowSoft, lampItems, 'atre-pendants');
  addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 6), mats.metalBrass, lampRodItems, 'atre-pendant-rods');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWhite, lightStripItems, 'atre-light-strips');

  // 天井の点光源（暖色。夜でも館内全体が明るく見えるよう強化）
  const l1 = new THREE.PointLight('#ffd9a8', 300, 110, 1.4);
  l1.position.set(64, ATRE.y + 3.9, 70);
  scene.add(l1);
  ctx.addPointLight(l1, 300, 210);
  const l2 = new THREE.PointLight('#ffe0b5', 240, 82, 1.45);
  l2.position.set(95, ATRE.y + 3.8, 119);
  scene.add(l2);
  ctx.addPointLight(l2, 240, 170);
  const l2b = new THREE.PointLight('#ffe2b8', 150, 46, 1.55);
  l2b.position.set(43.5, ATRE.y + 3.6, 38.5);
  scene.add(l2b);
  ctx.addPointLight(l2b, 150, 105);

  // 通路のベンチ・植栽（左右の壁際。中心は空ける）
  const benchItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const planterItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  for (const s of [30, 74, 116]) {
    const off = ATRE.halfW - 1.15;
    const px = ATRE.x1 + atreDir.x * s + atreRight.x * off;
    const pz = ATRE.z1 + atreDir.y * s + atreRight.y * off;
    benchItems.push({ x: px, y: ATRE.y + 0.45, z: pz, sx: 0.55, sy: 0.09, sz: 2.2, rotY: rotYBeam });
    planterItems.push({ x: px - atreRight.x * 0.9, y: ATRE.y + 0.55, z: pz - atreRight.y * 0.9, sx: 0.7, sy: 0.9, sz: 0.7 });
    collision.addBoxCenter(px, pz, 0.8, 2.4, 'atre-bench');
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.wood, benchItems, 'atre-benches');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliage, planterItems, 'atre-planters');

  // 案内サイン（GARDEN GATE 3F）を通路の要所に（入口上部・中ほど・JR 手前）
  const addOverheadSign = (sPos: number, key: string, width = 5.2, height = 1.25): void => {
    const cx = ATRE.x1 + atreDir.x * sPos;
    const cz = ATRE.z1 + atreDir.y * sPos;
    addSign(scene, mats[`sign_${key}`], width, height, cx, ATRE.y + 3.65, cz, Math.atan2(-atreDir.x, -atreDir.y), `sign-${key}-${Math.round(sPos)}`);
    // 吊り下げ用の細いロッド
    for (const side of [-1, 1]) {
      addBox(scene, {
        material: mats.metalDark,
        cx: cx + atreRight.x * side * width * 0.38,
        cz: cz + atreRight.y * side * width * 0.38,
        sx: 0.05,
        sz: 0.05,
        y0: ATRE.y + 3.65 + height * 0.5,
        y1: ATRE.y + atreCeilH,
      });
    }
    ctx.addSparkle(cx, ATRE.y + 3.9, cz);
  };
  addOverheadSign(14, 'gardenGate', 5.6, 1.4);
  addOverheadSign(72, 'gardenGate', 4.6, 1.15);
  addOverheadSign(122, 'eastGate', 4.6, 1.15);
  // 店先の足元を彩る小プランターとメニュー看板（インスタンス）
  const menuItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (const sPos of [20, 44, 68, 92, 110]) {
    for (const side of [-1, 1]) {
      const off = side * (ATRE.halfW - 0.75);
      menuItems.push({
        x: ATRE.x1 + atreDir.x * sPos + atreRight.x * off,
        y: ATRE.y + 0.55,
        z: ATRE.z1 + atreDir.y * sPos + atreRight.y * off,
        sx: 0.08,
        sy: 1.1,
        sz: 0.55,
        rotY: rotYBeam,
      });
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, menuItems, 'atre-menu-stands');

  // ============================================================
  // Zone C: JR恵比寿駅 東口改札前（右手・南西側）
  // ============================================================
  const gateS = Math.hypot(JR_GATE.x - ATRE.x1, JR_GATE.z - ATRE.z1);
  void gateS;
  // 改札の位置（右手の壁際）
  const gateCenter = { x: 104.0, z: 132.0 };
  // 袖壁と改札ブース（壁から通路側へ少し張り出す）
  addBox(scene, { material: mats.concreteDark, cx: 102.4, cz: 135.2, sx: 5.2, sz: 2.6, y0: ATRE.y, y1: ATRE.y + 0.95, rotY: rotYBeam, name: 'jr-gate-booth' });
  // 改札機の列（インスタンス）
  const gateItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const gateLeds: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const along = (i - 2) * 1.35;
    const gx = gateCenter.x + atreDir.x * along + atreRight.x * 1.0;
    const gz = gateCenter.z + atreDir.y * along + atreRight.y * 1.0;
    gateItems.push({ x: gx, y: ATRE.y + 0.55, z: gz, sx: 0.36, sy: 1.05, sz: 0.75, rotY: rotYBeam });
    gateLeds.push({ x: gx - atreRight.x * 0.22, y: ATRE.y + 1.08, z: gz - atreRight.y * 0.22, sx: 0.12, sy: 0.06, sz: 0.32 });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, gateItems, 'jr-gates');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowBlue, gateLeds, 'jr-gate-leds');
  // 改札の上のサイン（壁面に沿って）
  const gateSignX = 102.2 + atreDir.x * 6.7;
  const gateSignZ = 133.4 + atreDir.y * 6.7;
  void gateSignX;
  void gateSignZ;
  const eastGateX = 101.8 + atreRight.x * 2.2;
  const eastGateZ = 130.6 + atreRight.y * 2.2;
  addSign(scene, mats.sign_eastGate, 6.0, 1.5, eastGateX, ATRE.y + 3.35, eastGateZ, Math.atan2(-atreRight.x, -atreRight.y), 'sign-east-gate');
  // 券売機風の明かり（右壁・インスタンス）
  const machineItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let i = 0; i < 3; i++) {
    const s = 118 + i * 2.2;
    machineItems.push({ x: ATRE.x1 + atreDir.x * s + atreRight.x * (ATRE.halfW - 0.7), y: ATRE.y + 1.1, z: ATRE.z1 + atreDir.y * s + atreRight.y * (ATRE.halfW - 0.7), sx: 0.75, sy: 1.7, sz: 0.5, rotY: rotYBeam });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, machineItems, 'jr-machines');
  // 電車の気配: 右壁の窓（青白い光の帯）
  const windowX = 104 + atreRight.x * (ATRE.halfW - 0.6);
  const windowZ = 132 + atreRight.y * (ATRE.halfW - 0.6);
  addPlane(scene, mats.glowBlue, 5.5, 1.9, windowX, ATRE.y + 2.2, windowZ, Math.atan2(-atreRight.x, -atreRight.y), 0, 'jr-window');
  // 改札内側の明かり（点光源）
  const l3 = new THREE.PointLight('#cfe2ff', 70, 30, 1.8);
  l3.position.set(99, ATRE.y + 3.2, 127);
  scene.add(l3);
  ctx.addPointLight(l3, 70, 50);

  // ============================================================
  // 人の気配（抽象的なシルエット・顔なし）
  // ============================================================
  const coatColors = ['#2a2d35', '#3b2f2a', '#2f3832', '#40312e', '#242a33', '#4a3d33'];
  const bodyItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; color?: string }[] = [];
  const headItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; color?: string }[] = [];
  const personSpots: { x: number; z: number; y: number }[] = [
    { x: 2.4, z: 8.2, y: 0 },
    { x: 5.5, z: 7.4, y: 0 },
    // アトレ 3 階の通路に沿って配置（中心線から左右に少しずらす）
    { x: 46.2, z: 43.2, y: ATRE.y },
    { x: 56.6, z: 61.6, y: ATRE.y },
    { x: 66.2, z: 68.2, y: ATRE.y },
    { x: 78.2, z: 95.8, y: ATRE.y },
    { x: 88.6, z: 111.2, y: ATRE.y },
    { x: 94.6, z: 119.6, y: ATRE.y },
    { x: 106.8, z: 139.8, y: ATRE.y },
    { x: 111.8, z: 147.6, y: ATRE.y },
  ];
  for (const p of personSpots) {
    const col = rng.pick(coatColors);
    const h = rng.range(1.55, 1.78);
    bodyItems.push({ x: p.x, y: p.y + h * 0.42, z: p.z, sx: 0.42, sy: h * 0.82, sz: 0.32, color: col });
    headItems.push({ x: p.x, y: p.y + h * 0.9, z: p.z, sx: 0.24, sy: 0.27, sz: 0.24, color: '#c9a98c' });
  }
  addInstances(scene, new THREE.CylinderGeometry(0.5, 0.62, 1, 8), mats.stone, bodyItems, 'people-bodies');
  addInstances(scene, new THREE.SphereGeometry(0.5, 10, 8), mats.stone, headItems, 'people-heads');
  // (静的メッシュ統合の対象外にする動的メッシュはここでは未設定)
  // 注: インスタンスカラーを使うため、マテリアルを頂点カラー対応にする
  for (const nm of ['people-bodies', 'people-heads']) {
    const m = scene.getObjectByName(nm);
    if (m instanceof THREE.InstancedMesh) {
      m.material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    }
  }

  // 監督の目印（未使用変数の抑制）
  ctx.addSparkle(8, 3.4, 6);
  upVec(0, 0, 0);
}
