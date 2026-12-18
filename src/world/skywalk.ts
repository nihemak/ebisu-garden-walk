import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  addBox,
  addCorridorColliders,
  addInstances,
  addPlane,
  addRibbon,
  addSign,
  addWallRibbon,
  offsetPoints,
} from './helpers';
import {
  BELT,
  ESC_B,
  SKYWALK_HALF_W,
  SKYWALK_POINTS,
  SKYWALK_Y,
  sampleSkywalk,
  type Vec2,
} from './layout';
import type { WorldContext } from './context';
import { createRng } from './rng';
import { createPlaneMat } from './garden_common';

const CEIL_Y = SKYWALK_Y + 3.4;

/** Zone D: 恵比寿スカイウォーク（屋内通路・動く歩道・街の眺め）＋終点エスカレーター */
export function buildSkywalk(ctx: WorldContext): void {
  const { scene, collision, mats } = ctx;
  const rng = createRng(2202);
  const pts = SKYWALK_POINTS;
  const total = sampleSkywalk(0, 0).total;
  void total;

  // ---------- 床・天井・外装 ----------
  addRibbon(scene, {
    material: mats.diamondFloor,
    points: pts,
    halfW: SKYWALK_HALF_W,
    y: () => SKYWALK_Y,
    vScale: 3.4,
    uvAcross: 2.4,
    name: 'skywalk-floor',
  });
  // 天井（白〜薄灰・両面）
  const ceilMat = new THREE.MeshStandardMaterial({ color: '#e3e8ef', roughness: 0.8, side: THREE.DoubleSide, emissive: '#4d5866', emissiveIntensity: 0.5 });
  addRibbon(scene, {
    material: ceilMat,
    points: pts,
    halfW: SKYWALK_HALF_W + 0.15,
    y: () => CEIL_Y,
    vScale: 4,
    uvAcross: 2.2,
    name: 'skywalk-ceiling',
  });
  // 屋根の外装（上から・下から見える厚み）
  addRibbon(scene, {
    material: mats.metalDark,
    points: pts,
    halfW: SKYWALK_HALF_W + 0.32,
    y: () => CEIL_Y + 0.28,
    vScale: 4,
    name: 'skywalk-roof',
  });
  addRibbon(scene, {
    material: mats.metalDark,
    points: pts,
    halfW: SKYWALK_HALF_W + 0.32,
    y: () => SKYWALK_Y - 0.28,
    vScale: 4,
    name: 'skywalk-underside',
  });

  // ---------- 両側の腰壁・ガラス・上部帯 ----------
  for (const side of [1, -1]) {
    const off = side * (SKYWALK_HALF_W + 0.05);
    // 腰壁（金属＋石調）
    addWallRibbon(scene, {
      material: mats.stoneDark,
      points: pts,
      offset: off,
      height: 1.1,
      y: () => SKYWALK_Y,
      name: 'skywalk-kickwall',
    });
    // 窓ガラス（透明）
    addWallRibbon(scene, {
      material: mats.glassTint,
      points: pts,
      offset: off,
      height: 2.45,
      y: () => SKYWALK_Y + 1.1,
      name: 'skywalk-glass',
    });
    // 中間の横桟
    addWallRibbon(scene, {
      material: mats.metalDark,
      points: pts,
      offset: off,
      height: 0.07,
      y: () => SKYWALK_Y + 2.25,
      name: 'skywalk-midrail',
    });
    // 上部の帯（天井との取り合い）
    addWallRibbon(scene, {
      material: mats.metalDark,
      points: pts,
      offset: off,
      height: 0.55,
      y: () => CEIL_Y - 0.55,
      name: 'skywalk-header',
    });
    // 手すり（腰壁の上）
    addWallRibbon(scene, {
      material: mats.metalLight,
      points: pts,
      offset: side * (SKYWALK_HALF_W - 0.02),
      height: 0.08,
      y: () => SKYWALK_Y + 1.12,
      name: 'skywalk-handrail',
    });
  }
  // 窓の縦桟（インスタンス）
  const mullionItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const ribItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const ceilLampItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const windowLampItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  const seamItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let s = 2; s <= total; s += 4.6) {
    const p = sampleSkywalkByS(s);
    const rotY = Math.atan2(p.tx, p.tz); // 線分方向に長い箱の向き（z 軸基準）
    for (const side of [1, -1]) {
      const nx = -p.tz * side; // 右法線
      const nz = p.tx * side;
      const off = side * SKYWALK_HALF_W;
      mullionItems.push({
        x: p.x + nx * off * 1.0,
        y: SKYWALK_Y + 2.45,
        z: p.z + nz * off * 1.0,
        sx: 0.16,
        sy: 2.5,
        sz: 0.16,
        rotY,
      });
    }
    ribItems.push({
      x: p.x,
      y: CEIL_Y - 0.1,
      z: p.z,
      sx: 0.18,
      sy: 0.18,
      sz: SKYWALK_HALF_W * 2 + 0.2,
      rotY,
    });
    // 天井の細長い照明
    ceilLampItems.push({
      x: p.x,
      y: CEIL_Y - 0.04,
      z: p.z,
      sx: 0.22,
      sy: 0.04,
      sz: 2.6,
      rotY,
    });
    // 窓際のコーブ照明
    for (const side of [1, -1]) {
      const nx = -p.tz * side;
      const nz = p.tx * side;
      windowLampItems.push({
        x: p.x + nx * (SKYWALK_HALF_W - 0.34),
        y: SKYWALK_Y + 3.02,
        z: p.z + nz * (SKYWALK_HALF_W - 0.34),
        sx: 0.06,
        sy: 0.05,
        sz: 2.3,
        rotY,
      });
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, mullionItems, 'skywalk-mullions');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, ribItems, 'skywalk-ceiling-ribs');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWhite, ceilLampItems, 'skywalk-ceiling-lamps');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowSoft, windowLampItems, 'skywalk-window-lamps');

  // ---------- 動く歩道（2レーン＋歩行帯） ----------
  // レーン: lateral +0.2..+1.4（進行方向へ）と -1.4..-0.2（駅方向へ）
  const makeBelt = (lateral: number, speed: number, name: string): void => {
    const lanePath = offsetPoints(pts, lateral);
    const tex = ctx.tex.belt.clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.15 });
    addRibbon(scene, {
      material: mat,
      points: lanePath,
      halfW: 0.6,
      y: () => SKYWALK_Y + 0.035,
      vScale: 2.2,
      uvAcross: 1,
      name,
    });
    ctx.beltMaterials.push({ material: mat, speed, scale: 2.2 });
    // ベルトの縁（金属の細い縁取り）
    for (const edge of [-0.62, 0.62]) {
      const edgePath = offsetPoints(pts, lateral + edge);
      addRibbon(scene, {
        material: mats.metalLight,
        points: edgePath,
        halfW: 0.045,
        y: () => SKYWALK_Y + 0.05,
        vScale: 4,
        name: 'belt-edge',
      });
    }
  };
  makeBelt((BELT.inner + BELT.outer) / 2, BELT.speed, 'belt-forward');
  makeBelt(-(BELT.inner + BELT.outer) / 2, -BELT.speed, 'belt-backward');
  // 中央の歩行帯（わずかに色を変えた床）と両端の継ぎ目
  const centerPath = offsetPoints(pts, 0);
  addRibbon(scene, {
    material: new THREE.MeshStandardMaterial({ color: '#4b4b4d', roughness: 0.8 }),
    points: centerPath,
    halfW: 0.18,
    y: () => SKYWALK_Y + 0.02,
    vScale: 3,
    name: 'belt-center-strip',
  });
  // ベルトの継ぎ目（金属の横桟・一定間隔）
  for (let s = 14; s < total - 8; s += 16) {
    const p = sampleSkywalkByS(s);
    const rotY = Math.atan2(p.tx, p.tz);
    for (const lateral of [0.8, -0.8]) {
      const nx = -p.tz;
      const nz = p.tx;
      seamItems.push({
        x: p.x + nx * lateral,
        y: SKYWALK_Y + 0.062,
        z: p.z + nz * lateral,
        sx: 1.16,
        sy: 0.02,
        sz: 0.11,
        rotY,
      });
    }
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, seamItems, 'belt-seams');

  // ---------- コリドーの当たり判定 ----------
  addCorridorColliders(collision, pts, SKYWALK_HALF_W + 0.08, { startTrim: 0.5, endTrim: 0.4, tag: 'skywalk-wall' });

  // ---------- サイン ----------
  // 入口の頭上サイン（プレイヤーの進行方向に対して正面を向く=法線は -tangent）
  const pEntrance = sampleSkywalkByS(13.5);
  const rotEntrance = Math.atan2(-pEntrance.tx, -pEntrance.tz);
  addSign(scene, mats.sign_skywalk, 6.6, 1.65, pEntrance.x, SKYWALK_Y + 2.85, pEntrance.z, rotEntrance, 'sign-skywalk-entrance');
  // 途中の案内（壁面・左右交互に複数）
  let signSide = 1;
  for (const s of [70, 120, 180, 245, 305]) {
    const p = sampleSkywalkByS(s);
    const rotY = signSide > 0 ? Math.atan2(p.tz, -p.tx) : Math.atan2(-p.tz, p.tx);
    addSign(
      scene,
      mats.sign_gardenPlace,
      4.4,
      1.1,
      p.x + signSide * p.tz * (SKYWALK_HALF_W - 0.2),
      SKYWALK_Y + 2.45,
      p.z - signSide * p.tx * (SKYWALK_HALF_W - 0.2),
      rotY,
      'sign-skywalk-mid',
    );
    signSide *= -1;
  }
  // 点光源（暖色と寒色のミックス）
  const sl1 = new THREE.PointLight('#ffe2bd', 130, 78, 1.5);
  sl1.position.set(150, SKYWALK_Y + 2.9, 218);
  scene.add(sl1);
  ctx.addPointLight(sl1, 130, 98);
  const sl2 = new THREE.PointLight('#ffe6c7', 120, 72, 1.5);
  sl2.position.set(232, SKYWALK_Y + 2.9, 372);
  scene.add(sl2);
  ctx.addPointLight(sl2, 120, 90);
  const sl3 = new THREE.PointLight('#ffe9cf', 20, 30, 1.8);
  sl3.position.set(240, SKYWALK_Y + 2.9, 390);
  scene.add(sl3);
  ctx.addPointLight(sl3, 20, 16);

  // ---------- 外の景色（JR線路・街・遠景） ----------
  // 地表（建物の下の地面）
  addPlane(scene, mats.asphalt, 320, 420, 190, -0.55, 300, 0, -Math.PI / 2, 'skywalk-ground-outside');
  // JR線路（右側=西側に並走）
  const trackPath = offsetPoints(pts, 10.5);
  addRibbon(scene, {
    material: mats.concreteDark,
    points: trackPath,
    halfW: 3.0,
    y: () => -0.35,
    vScale: 4,
    name: 'jr-trackbed',
  });
  for (const railOff of [-0.8, 0.8]) {
    const railPath = offsetPoints(pts, 10.5 + railOff);
    addRibbon(scene, {
      material: mats.metalLight,
      points: railPath,
      halfW: 0.07,
      y: () => -0.18,
      vScale: 2,
      name: 'jr-rail',
    });
  }
  // 枕木（インスタンス）
  const sleeperItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let s = 2; s <= total; s += 2.2) {
    const p = sampleSkywalkByS(s);
    const rotY = Math.atan2(p.tx, p.tz);
    const nx = -p.tz;
    const nz = p.tx;
    sleeperItems.push({
      x: p.x + nx * 10.5,
      y: -0.3,
      z: p.z + nz * 10.5,
      sx: 3.4,
      sy: 0.08,
      sz: 0.24,
      rotY,
    });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, sleeperItems, 'jr-sleepers');
  // 架線柱（右側の線路脇）
  const poleItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number }[] = [];
  const armItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let s = 18; s <= total; s += 34) {
    const p = sampleSkywalkByS(s);
    const nx = -p.tz;
    const nz = p.tx;
    const px = p.x + nx * 14.0;
    const pz = p.z + nz * 14.0;
    poleItems.push({ x: px, y: 3.4, z: pz, sx: 0.26, sy: 8.0, sz: 0.26 });
    armItems.push({ x: p.x + nx * 12.4, y: 6.4, z: p.z + nz * 12.4, sx: 3.6, sy: 0.12, sz: 0.12, rotY: Math.atan2(p.tx, p.tz) + Math.PI / 2 });
    ctx.addSparkle(px, 7.2, pz);
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, poleItems, 'jr-catenary-poles');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, armItems, 'jr-catenary-arms');

  // 街の建物（左側=東側、および遠景）
  const cityDefs: { x: number; z: number; w: number; d: number; h: number; mat: string; rotY?: number }[] = [];
  const leftSamples = [30, 70, 112, 156, 205, 250, 300, 338];
  for (let i = 0; i < leftSamples.length; i++) {
    const p = sampleSkywalkByS(leftSamples[i]);
    // 左側（東）= -right 法線
    const nx = p.tz;
    const nz = -p.tx;
    const dist = 24 + (i % 3) * 10;
    cityDefs.push({
      x: p.x + nx * dist,
      z: p.z + nz * dist,
      w: 16 + (i % 3) * 5,
      d: 14 + ((i * 3) % 4) * 4,
      h: 18 + ((i * 7) % 5) * 9,
      mat: ['cityA', 'cityB', 'cityC'][i % 3],
      rotY: Math.atan2(p.tx, p.tz),
    });
  }
  // 右側の少し奥（線路の向こう）の建物
  for (let i = 0; i < 5; i++) {
    const p = sampleSkywalkByS(40 + i * 70);
    const nx = -p.tz;
    const nz = p.tx;
    cityDefs.push({
      x: p.x + nx * 34,
      z: p.z + nz * 34,
      w: 22,
      d: 18,
      h: 24 + i * 8,
      mat: ['cityB', 'cityC', 'cityA'][i % 3],
    });
  }
  for (const c of cityDefs) {
    const mesh = addBox(scene, {
      material: mats[c.mat],
      cx: c.x,
      cz: c.z,
      sx: c.w,
      sz: c.d,
      y0: -0.5,
      y1: -0.5 + c.h,
      rotY: c.rotY,
    });
    mesh.name = 'city-building';
    // 屋上の赤い航空灯
    if (c.h > 35) ctx.addRed(c.x, -0.5 + c.h + 1.0, c.z);
  }

  // 動く電車（JR線路上を周期的に走る）
  const trainGroup = new THREE.Group();
  trainGroup.name = 'jr-train';
  scene.add(trainGroup);
  const carMat = new THREE.MeshStandardMaterial({ color: '#9ba3ab', roughness: 0.45, metalness: 0.55 });
  const windowMat = new THREE.MeshBasicMaterial({ color: '#fff0cf' });
  {
    const carGeos: THREE.BufferGeometry[] = [];
    const winGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const cg = new THREE.BoxGeometry(2.8, 2.9, 16.5);
      cg.translate(0, 1.45, -i * 17.0);
      carGeos.push(cg);
      for (const side of [-1, 1]) {
        const wg = new THREE.BoxGeometry(0.06, 0.82, 14.6);
        wg.translate(side * 1.42, 1.8, -i * 17.0);
        winGeos.push(wg);
      }
    }
    const mergedCar = mergeGeometries(carGeos, false);
    const mergedWin = mergeGeometries(winGeos, false);
    for (const g of carGeos) g.dispose();
    for (const g of winGeos) g.dispose();
    if (mergedCar) trainGroup.add(new THREE.Mesh(mergedCar, carMat));
    if (mergedWin) trainGroup.add(new THREE.Mesh(mergedWin, windowMat));
  }
  trainGroup.traverse((o) => {
    o.userData.noMerge = true;
  });
  const trainState = { s: -60 };
  ctx.updatables.push({
    update(dt, elapsed) {
      // 40 秒周期で通過（見えない時間もある）
      const cycle = 58;
      const t = (elapsed + 12) % cycle;
      const travel = t * 11.5; // m/s
      trainState.s = travel - 80;
      if (trainState.s < -10 || trainState.s > 390) {
        trainGroup.visible = false;
      } else {
        trainGroup.visible = true;
        const clampedS = Math.max(0, Math.min(total, trainState.s));
        const sample = sampleSkywalkByS(clampedS);
        const nx = -sample.tz;
        const nz = sample.tx;
        trainGroup.position.set(sample.x + nx * 10.5, -0.35, sample.z + nz * 10.5);
        trainGroup.rotation.y = Math.atan2(sample.tx, sample.tz);
      }
    },
  });

  // ---------- 終点のエスカレーター（スカイウォーク → 地上） ----------
  const escPts: Vec2[] = [
    { x: ESC_B.x1, z: ESC_B.z1 },
    { x: ESC_B.x2, z: ESC_B.z2 },
  ];
  const escLen = Math.hypot(ESC_B.x2 - ESC_B.x1, ESC_B.z2 - ESC_B.z1);
  const escDir = new THREE.Vector2(ESC_B.x2 - ESC_B.x1, ESC_B.z2 - ESC_B.z1).normalize();
  const escRight = new THREE.Vector2(-escDir.y, escDir.x);
  const escLeft = new THREE.Vector2(escDir.y, -escDir.x);
  addRibbon(scene, {
    material: mats.concreteDark,
    points: escPts,
    halfW: ESC_B.halfW,
    y: (s, tot) => ESC_B.y1 + ((ESC_B.y2 - ESC_B.y1) * s) / tot,
    vScale: 3,
    name: 'esc-b-floor',
  });
  // ステップ
  const stepCount = 40;
  const stepItems: { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rotY?: number }[] = [];
  for (let i = 0; i < stepCount; i++) {
    const f = (i + 0.5) / stepCount;
    const s = f * escLen;
    const cx = ESC_B.x1 + escDir.x * s;
    const cz = ESC_B.z1 + escDir.y * s;
    const cy = ESC_B.y1 + ((ESC_B.y2 - ESC_B.y1) * s) / escLen;
    stepItems.push({ x: cx, y: cy + 0.03, z: cz, sx: ESC_B.halfW * 2 - 0.3, sy: 0.14, sz: 0.45, rotY: -Math.atan2(escDir.y, escDir.x) });
  }
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, stepItems, 'esc-b-steps');
  // ガラスと手すり・側壁コリダー
  for (const side of [1, -1]) {
    const off = side * (ESC_B.halfW + 0.15);
    const o = side > 0 ? escLeft : escRight;
    const pts2 = [
      { x: ESC_B.x1 + o.x * off, z: ESC_B.z1 + o.y * off },
      { x: ESC_B.x2 + o.x * off, z: ESC_B.z2 + o.y * off },
    ];
    addWallRibbon(scene, {
      material: mats.glassTint,
      points: pts2,
      offset: 0,
      height: 1.05,
      y: (s, tot) => ESC_B.y1 + ((ESC_B.y2 - ESC_B.y1) * s) / tot + 0.2,
      name: 'esc-b-glass',
    });
    addWallRibbon(scene, {
      material: mats.metalDark,
      points: pts2,
      offset: 0,
      height: 0.12,
      y: (s, tot) => ESC_B.y1 + ((ESC_B.y2 - ESC_B.y1) * s) / tot + 1.25,
      name: 'esc-b-handrail',
    });
    collision.addWall(pts2[0].x, pts2[0].z, pts2[1].x, pts2[1].z, 'esc-b-side');
  }
  // 上端の継ぎ目を塞ぐ + 床パッチ
  const topOffsets = [
    { x: ESC_B.x1 + escLeft.x * (ESC_B.halfW + 0.15), z: ESC_B.z1 + escLeft.y * (ESC_B.halfW + 0.15) },
    { x: ESC_B.x1 + escRight.x * (ESC_B.halfW + 0.15), z: ESC_B.z1 + escRight.y * (ESC_B.halfW + 0.15) },
  ];
  const pEnd = sampleSkywalkByS(total);
  const skyEndLeft = { x: pEnd.x - pEnd.tz * (SKYWALK_HALF_W + 0.08), z: pEnd.z + pEnd.tx * (SKYWALK_HALF_W + 0.08) };
  const skyEndRight = { x: pEnd.x + pEnd.tz * (SKYWALK_HALF_W + 0.08), z: pEnd.z - pEnd.tx * (SKYWALK_HALF_W + 0.08) };
  collision.addWall(skyEndLeft.x, skyEndLeft.z, topOffsets[1].x, topOffsets[1].z, 'skywalk-esc-seal-l');
  collision.addWall(skyEndRight.x, skyEndRight.z, topOffsets[0].x, topOffsets[0].z, 'skywalk-esc-seal-r');
  addPlane(scene, mats.diamondFloor, 8.6, 8.6, ESC_B.x1 + 0.4, SKYWALK_Y + 0.002, ESC_B.z1 + 0.6, 0, -Math.PI / 2, 'skywalk-end-patch');
  // エスカレーターの屋根（外装）
  addBox(scene, { material: mats.metalDark, cx: (ESC_B.x1 + ESC_B.x2) / 2, cz: (ESC_B.z1 + ESC_B.z2) / 2 + 0.6, sx: 5.2, sy: 2.6, sz: 24, y0: 6.4, y1: 9.0, rotY: 0, name: 'esc-b-canopy' });
  // 終点の頭上サイン（地上から見上げる・進行方向の先）
  addSign(
    scene,
    mats.sign_gardenPlace,
    5.4,
    1.35,
    ESC_B.x2 - escDir.x * 1.2,
    3.4,
    ESC_B.z2 - escDir.y * 1.2,
    Math.atan2(-escDir.x, -escDir.y),
    'sign-garden-place-exit',
  );
  // 地面の着地パッド（スカイウォーク終点の歩道）
  addPlane(scene, createPlaneMat(ctx.tex.stonePaving, 7, 5, { roughness: 0.88 }), 14, 10, ESC_B.x2 + 1.0, 0.004, ESC_B.z2 - 0.5, 0, -Math.PI / 2, 'skywalk-landing');
  // 着地地点の灯り
  ctx.addSparkle(ESC_B.x2, 2.8, ESC_B.z2);
  // 着地地点の街灯風ポスト
  addBox(scene, { material: mats.metalDark, cx: ESC_B.x2 + 4.6, cz: ESC_B.z2 - 1.6, sx: 0.14, sz: 0.14, y0: 0, y1: 4.1, name: 'skywalk-lamp-post' });
  addBox(scene, { material: mats.glowSoft, cx: ESC_B.x2 + 4.6, cz: ESC_B.z2 - 1.6, sx: 0.42, sy: 0.42, sz: 0.42, y0: 4.0, y1: 4.45, name: 'skywalk-lamp-head' });
  void rng;
}

/** スカイウォークの中心線に沿った座標・接線を返す（s は先頭からの距離） */
const skyCache = (() => {
  const lengths: number[] = [];
  for (let i = 0; i < SKYWALK_POINTS.length - 1; i++) {
    lengths.push(Math.hypot(SKYWALK_POINTS[i + 1].x - SKYWALK_POINTS[i].x, SKYWALK_POINTS[i + 1].z - SKYWALK_POINTS[i].z));
  }
  const total = lengths.reduce((a, b) => a + b, 0);
  return { lengths, total };
})();

function sampleSkywalkByS(s: number): { x: number; z: number; tx: number; tz: number } {
  let remaining = Math.max(0, Math.min(skyCache.total, s));
  for (let i = 0; i < SKYWALK_POINTS.length - 1; i++) {
    const len = skyCache.lengths[i];
    if (remaining <= len || i === SKYWALK_POINTS.length - 2) {
      const a = SKYWALK_POINTS[i];
      const b = SKYWALK_POINTS[i + 1];
      const tx = (b.x - a.x) / len;
      const tz = (b.z - a.z) / len;
      return { x: a.x + tx * remaining, z: a.z + tz * remaining, tx, tz };
    }
    remaining -= len;
  }
  return { x: 0, z: 0, tx: 0, tz: 1 };
}
