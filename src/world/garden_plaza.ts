import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, addSign, addWallRibbon, type InstanceItem } from './helpers';
import {
  B1_Y,
  CENTER,
  CENTER_COURT,
  CENTER_OPENING_HOLE,
  GARDEN_PRECINCT,
  GARDEN_Y,
  RAMP,
  SLOPE_HALF_W,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign, createPlaneMat } from './garden_common';
import { addLightPool, addLitWindows } from './garden_util';
import { addModelInstances, type ModelTransform } from './models';
import { createRng } from './rng';

const G = GARDEN_Y;
const B1 = B1_Y;
const SPRING = G + 4.7; // 大屋根のスプリングライン（B1 から約 9.5m 上）
const VAULT_RISE = 9.2;
const HALF_W = 16.25;
const COURT_W = CENTER_COURT[0];
const COURT_N = CENTER_COURT[1];
const COURT_E = CENTER_COURT[2];
const COURT_S = CENTER_COURT[3];

function mid(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}
function norm(x: number, z: number): Vec2 {
  const l = Math.hypot(x, z) || 1e-6;
  return { x: x / l, z: z / l };
}
function archY(t: number): number {
  const k = Math.max(0, 1 - (t / HALF_W) * (t / HALF_W));
  return SPRING + VAULT_RISE * Math.sqrt(k);
}

/** Zone F3: ガーデンプレイス全体の舗装（坂道・センター広場の開口部付き）とセンター広場 B1・大屋根・シャンデリア */
export function buildGardenPlaza(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(4404);

  // ============================================================
  // ガーデンプレイス全体の赤レンガ舗装（外周形状から坂道・センター広場の T 字開口をくり抜く）
  // ============================================================
  {
    const shape = new THREE.Shape();
    shape.moveTo(GARDEN_PRECINCT[0].x, -GARDEN_PRECINCT[0].z);
    for (let i = 1; i < GARDEN_PRECINCT.length; i++) shape.lineTo(GARDEN_PRECINCT[i].x, -GARDEN_PRECINCT[i].z);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(CENTER_OPENING_HOLE[0].x, -CENTER_OPENING_HOLE[0].z);
    for (let i = 1; i < CENTER_OPENING_HOLE.length; i++) hole.lineTo(CENTER_OPENING_HOLE[i].x, -CENTER_OPENING_HOLE[i].z);
    hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const pavingTex = tex.brickPaving.clone();
    pavingTex.wrapS = THREE.RepeatWrapping;
    pavingTex.wrapT = THREE.RepeatWrapping;
    pavingTex.repeat.set(0.24, 0.24);
    pavingTex.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: pavingTex,
      color: '#cfae8f',
      roughness: 0.58,
      metalness: 0.06,
      emissive: '#31190b',
      emissiveIntensity: 0.24,
    });
    const apron = new THREE.Mesh(geo, mat);
    apron.position.y = G + 0.004;
    apron.name = 'garden-apron-paving';
    scene.add(apron);
  }

  // ============================================================
  // センター広場（B1）の床と意匠
  // ============================================================
  {
    const shape = new THREE.Shape();
    shape.moveTo(COURT_W.x, -COURT_W.z);
    for (const p of [COURT_N, COURT_E, COURT_S]) shape.lineTo(p.x, -p.z);
    shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const floorTex = tex.stonePaving.clone();
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(0.42, 0.42);
    floorTex.needsUpdate = true;
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, color: '#f0e3c9', roughness: 0.55, metalness: 0.08, emissive: '#5c452b', emissiveIntensity: 0.25 });
    const floor = new THREE.Mesh(geo, floorMat);
    floor.position.y = B1 + 0.02;
    floor.name = 'center-court-floor';
    scene.add(floor);
    // シャンデリア中心の円形の台座と真鍮のリング
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.5, 0.18, 40), mats.creamStone);
    dais.position.set(CENTER.cx, B1 + 0.11, CENTER.cz);
    scene.add(dais);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.55, 4.95, 48), mats.glowGold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(CENTER.cx, B1 + 0.19, CENTER.cz);
    scene.add(ring);
    const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.04, 40), new THREE.MeshStandardMaterial({ color: '#2f3b3a', roughness: 0.3, metalness: 0.35, emissive: '#1d2a29', emissiveIntensity: 0.55 }));
    daisTop.position.set(CENTER.cx, B1 + 0.22, CENTER.cz);
    scene.add(daisTop);
    // 床の放射状の模様（真鍮の細いライン）
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      addBox(scene, { material: mats.metalBrass, cx: CENTER.cx + Math.cos(a) * 9.2, cz: CENTER.cz + Math.sin(a) * 9.2, sx: 8.2, sy: 0.02, sz: 0.08, y0: B1 + 0.05, y1: B1 + 0.07, rotY: -a, name: 'court-inlay-line' });
    }
  }

  // ============================================================
  // 大屋根の軸と両サイドのアーケード（B1 店先 + 上階の窓）
  // ============================================================
  const M_NW = mid(COURT_W, COURT_N); // (389.2, 512.3)
  const M_SE = mid(COURT_E, COURT_S); // (421.35, 544.4)
  const axis = norm(M_SE.x - M_NW.x, M_SE.z - M_NW.z); // 北西 → 南東（約 45°）
  const qn = { x: axis.z, z: -axis.x }; // 北東向きの法線（SW 側 → NE 側）
  const vaultLen = Math.hypot(M_SE.x - M_NW.x, M_SE.z - M_NW.z);

  // 店先のバリエーション（すべて創作の店名テクスチャ）
  const shopKeys = ['aoi', 'lumi', 'pan', 'flower', 'mimosa', 'kasa', 'record', 'hinata', 'studio', 'wineShop', 'toy', 'flower2'];
  const arcadeFrames: InstanceItem[] = [];
  const arcadePlanters: InstanceItem[] = [];
  const arcadeGreens: InstanceItem[] = [];
  const arcadeLamps: InstanceItem[] = [];
  const addShopRow = (a: Vec2, b: Vec2, nx: number, nz: number, count: number, startIdx: number, baseY: number, height: number): void => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1e-6;
    const tx = dx / len;
    const tz = dz / len;
    const margin = 1.25;
    const bay = (len - margin * 2) / count;
    const nl = Math.hypot(nx, nz) || 1;
    const rotY = Math.atan2(nx / nl, nz / nl);
    for (let i = 0; i < count; i++) {
      const d = margin + bay * (i + 0.5);
      const px = a.x + tx * d + nx * 0.1;
      const pz = a.z + tz * d + nz * 0.1;
      const mat = mats[`shop_${shopKeys[(startIdx + i) % shopKeys.length]}`];
      const w = bay * 0.82;
      const beamRot = -Math.atan2(tz, tx);
      addPlane(scene, mat, w, height, px, baseY + height * 0.5, pz, rotY, 0, `court-shop-${i}`);
      // 店先の上の小さな庇（真鍮）
      addBox(scene, { material: mats.metalBrass, cx: a.x + tx * d + nx * 0.28, cz: a.z + tz * d + nz * 0.28, sx: w + 0.25, sy: 0.1, sz: 0.55, y0: baseY + height + 0.05, y1: baseY + height + 0.15, rotY: beamRot, name: 'court-shop-awning' });
      // 木調の縦枠とまぐさ（店先に奥行きを出す）
      for (const off of [-(w / 2 + 0.1), w / 2 + 0.1]) {
        arcadeFrames.push({ x: px + tx * off + nx * 0.14, y: baseY + height * 0.5 + 0.12, z: pz + tz * off + nz * 0.14, sx: 0.2, sy: height + 0.24, sz: 0.26, rotY: beamRot });
      }
      arcadeFrames.push({ x: px + nx * 0.14, y: baseY + height + 0.2, z: pz + nz * 0.14, sx: w + 0.4, sy: 0.2, sz: 0.26, rotY: beamRot });
      // 店内の暖色ランプ 2 灯（ガラス越しの灯り）
      for (const off of [-w * 0.3, w * 0.3]) {
        arcadeLamps.push({ x: px + tx * off + nx * 0.32, y: baseY + height * 0.78, z: pz + tz * off + nz * 0.32, sx: 0.11, sy: 0.11, sz: 0.11 });
      }
      // 1 軒おきに店先の植栽プランターと小花の灯り
      if (i % 2 === 0) {
        const lx = a.x + tx * d + nx * 0.56;
        const lz = a.z + tz * d + nz * 0.56;
        arcadePlanters.push({ x: lx, y: baseY + 0.2, z: lz, sx: w * 0.62, sy: 0.4, sz: 0.55, rotY: beamRot });
        arcadeGreens.push({ x: lx, y: baseY + 0.6, z: lz, sx: w * 0.55, sy: 0.42, sz: 0.42, rotY: beamRot });
        for (let k = 0; k < 5; k++) ctx.addGold(lx + tx * (k - 2) * w * 0.1, baseY + 0.86, lz + tz * (k - 2) * w * 0.1);
      }
      // 3 軒おきにテラコッタの植木鉢（Blender 製モデル）を店先の脇に置く
      if (i % 3 === 1) {
        const pxp = a.x + tx * d + nx * 0.86;
        const pzp = a.z + tz * d + nz * 0.86;
        props.addPottedPlant(pxp, pzp, B1, 0.82 + (i % 2) * 0.08, i * 1.3 + startIdx);
      }
      // 店先の上のガーランド（金色の粒を連続して垂らす）
      for (let k = 0; k <= 8; k++) {
        const gd = margin + bay * (i + k / 8);
        const gy = baseY + height + 0.32 + Math.sin((k / 8) * Math.PI) * 0.12;
        ctx.addGold(a.x + tx * gd + nx * 0.38, gy, a.z + tz * gd + nz * 0.38);
        if (k % 4 === 0) ctx.addSparkle(a.x + tx * gd + nx * 0.4, gy, a.z + tz * gd + nz * 0.4);
      }
    }
  };

  // 南西側（タワー基壇側）: W → S、内側（北東）を向く
  {
    const nx = qn.x;
    const nz = qn.z;
    // 下層の石の壁
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_W, COURT_S], offset: 0.12, height: SPRING - B1, y: () => B1, name: 'court-sw-wall' });
    // 上層の壁（窓の背景）
    addWallRibbon(scene, { material: new THREE.MeshStandardMaterial({ color: '#b9a17f', roughness: 0.82, side: THREE.DoubleSide, emissive: '#46341f', emissiveIntensity: 0.2 }), points: [COURT_W, COURT_S], offset: 0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-sw-upper-wall' });
    addShopRow(COURT_W, COURT_S, nx, nz, 9, 0, B1 + 0.25, 3.9);
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: B1 + 7.05, height: 2.5, count: 10, material: mats.glowWarm, margin: 1.3, offset: 0.16, aspect: 1.05, name: 'court-sw-upper-windows' });
    // 上層窓の格子（縦桟）
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: B1 + 7.05, height: 2.7, count: 10, material: mats.creamStone, margin: 1.24, offset: 0.1, aspect: 0.92, name: 'court-sw-upper-frames' });
    // 連続した発光の帯（階間のコーブ）
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: B1 + 4.42, height: 0.16, count: 18, material: mats.glowSoft, margin: 0.7, offset: 0.34, aspect: 99, name: 'court-sw-cove' });
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: SPRING - 0.45, height: 0.14, count: 18, material: mats.glowWarm, margin: 0.7, offset: 0.3, aspect: 99, name: 'court-sw-spring-light' });
  }
  // 北東側（センタープラザ側）: N → E、内側（南西）を向く
  {
    const nx = -qn.x;
    const nz = -qn.z;
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_N, COURT_E], offset: -0.12, height: SPRING - B1, y: () => B1, name: 'court-ne-wall' });
    addWallRibbon(scene, { material: new THREE.MeshStandardMaterial({ color: '#bca481', roughness: 0.82, side: THREE.DoubleSide, emissive: '#48361f', emissiveIntensity: 0.2 }), points: [COURT_N, COURT_E], offset: -0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-ne-upper-wall' });
    addShopRow(COURT_N, COURT_E, nx, nz, 9, 5, B1 + 0.25, 3.9);
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: B1 + 7.05, height: 2.5, count: 10, material: mats.glowWarm, margin: 1.3, offset: 0.16, aspect: 1.05, name: 'court-ne-upper-windows' });
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: B1 + 7.05, height: 2.7, count: 10, material: mats.creamStone, margin: 1.24, offset: 0.1, aspect: 0.92, name: 'court-ne-upper-frames' });
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: B1 + 4.42, height: 0.16, count: 18, material: mats.glowSoft, margin: 0.7, offset: 0.34, aspect: 99, name: 'court-ne-cove' });
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: SPRING - 0.45, height: 0.14, count: 18, material: mats.glowWarm, margin: 0.7, offset: 0.3, aspect: 99, name: 'court-ne-spring-light' });
  }
  // 店先の木枠・植栽・暖色ランプ（インスタンスでまとめて描画）
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, arcadeFrames, 'court-shop-frames');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, arcadePlanters, 'court-shop-planters');
  addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, arcadeGreens, 'court-shop-greens');
  addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowWarm, arcadeLamps, 'court-shop-lamps');

  // 上階窓の木調の格子（縦桟と横桟。窓にリズムと奥行きを出す）
  {
    const mullions: InstanceItem[] = [];
    for (const [a, b, nx, nz] of [
      [COURT_W, COURT_S, qn.x, qn.z],
      [COURT_N, COURT_E, -qn.x, -qn.z],
    ] as [Vec2, Vec2, number, number][]) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1e-6;
      const tx = dx / len;
      const tz = dz / len;
      const rot = -Math.atan2(tz, tx);
      const margin = 1.3;
      const count = 10;
      const bay = (len - margin * 2) / count;
      for (let i = 0; i < count; i++) {
        const d = margin + bay * (i + 0.5);
        const cx = a.x + tx * d + nx * 0.22;
        const cz = a.z + tz * d + nz * 0.22;
        for (const dy of [-0.85, 0, 0.85]) {
          mullions.push({ x: cx, y: B1 + 7.05 + dy, z: cz, sx: bay * 0.82, sy: 0.08, sz: 0.1, rotY: rot });
        }
        for (const off of [-bay * 0.28, 0, bay * 0.28]) {
          mullions.push({ x: cx + tx * off, y: B1 + 7.05, z: cz + tz * off, sx: 0.09, sy: 2.6, sz: 0.1, rotY: rot });
        }
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, mullions, 'court-window-mullions');
  }

  // 柱（両サイドの店先の間に立つ石のピラスター）
  {
    const pillars: InstanceItem[] = [];
    for (const [a, b] of [
      [COURT_W, COURT_S],
      [COURT_N, COURT_E],
    ] as [Vec2, Vec2][]) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const sides = a === COURT_W ? [1, -1] : [1, -1];
      for (const side of sides) {
        const nx = -tz * side;
        const nz = tx * side;
        const inward = a === COURT_W ? 1 : -1;
        for (let k = 0; k <= 9; k++) {
          const d = 1.25 + ((len - 2.5) / 9) * k;
          pillars.push({
            x: a.x + tx * d + nx * inward * 0.3,
            y: (B1 + SPRING) / 2,
            z: a.z + tz * d + nz * inward * 0.3,
            sx: 0.5,
            sy: SPRING - B1,
            sz: 0.55,
          });
        }
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, pillars, 'court-pilasters');
  }

  // ============================================================
  // ガラスの大屋根（半楕円のバレルヴォールト）と鉄骨のリブ
  // ============================================================
  const archSegs = 18;
  const lenSegs = 12;
  {
    // ガラス面
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= lenSegs; i++) {
      const s = (i / lenSegs) * vaultLen;
      for (let j = 0; j <= archSegs; j++) {
        const t = -HALF_W + (j / archSegs) * HALF_W * 2;
        const y = archY(t) + 0.06;
        positions.push(M_NW.x + axis.x * s + qn.x * t, y, M_NW.z + axis.z * s + qn.z * t);
        uvs.push((s / vaultLen) * 3, j / archSegs);
      }
    }
    const row = archSegs + 1;
    for (let i = 0; i < lenSegs; i++) {
      for (let j = 0; j < archSegs; j++) {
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
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bfe3f1',
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
      emissive: '#6a98b4',
      emissiveIntensity: 0.5,
    });
    const vault = new THREE.Mesh(geo, glassMat);
    vault.name = 'center-plaza-vault-glass';
    scene.add(vault);
  }
  // 鉄骨のリブ（アーチ）とパーテン（縦のつなぎ材）
  const ribMat = new THREE.MeshStandardMaterial({ color: '#275245', roughness: 0.45, metalness: 0.55, emissive: '#14342b', emissiveIntensity: 0.55 });
  {
    // 2 点間を結ぶ角材（ローカル X 軸を線分方向へクォータニオンで合わせる）。リブとパーテンで共用
    const fromX = new THREE.Vector3(1, 0, 0);
    const addChord = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, thick: number, tall: number, name: string): void => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-4) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, tall, thick), ribMat);
      mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      mesh.quaternion.setFromUnitVectors(fromX, new THREE.Vector3(dx / len, dy / len, dz / len));
      mesh.scale.set(len, 1, 1);
      mesh.name = name;
      scene.add(mesh);
    };
    const ribCount = 10;
    for (let i = 0; i < ribCount; i++) {
      const s = (i / (ribCount - 1)) * vaultLen;
      for (let j = 0; j < archSegs; j++) {
        const t0 = -HALF_W + (j / archSegs) * HALF_W * 2;
        const t1 = -HALF_W + ((j + 1) / archSegs) * HALF_W * 2;
        const y0 = archY(t0) + 0.16;
        const y1 = archY(t1) + 0.16;
        addChord(
          M_NW.x + axis.x * s + qn.x * t0, y0, M_NW.z + axis.z * s + qn.z * t0,
          M_NW.x + axis.x * s + qn.x * t1, y1, M_NW.z + axis.z * s + qn.z * t1,
          0.26, 0.32, 'center-vault-rib',
        );
      }
    }
    // 縦のつなぎ材（5 本のパーテン。アーチに沿って分割した弦でつなぐ）
    for (const frac of [-0.82, -0.5, 0, 0.5, 0.82]) {
      const t = frac * HALF_W;
      const y = archY(t) + 0.17;
      for (let i = 0; i < ribCount - 1; i++) {
        const s0 = (i / (ribCount - 1)) * vaultLen;
        const s1 = ((i + 1) / (ribCount - 1)) * vaultLen;
        addChord(
          M_NW.x + axis.x * s0 + qn.x * t, y, M_NW.z + axis.z * s0 + qn.z * t,
          M_NW.x + axis.x * s1 + qn.x * t, y, M_NW.z + axis.z * s1 + qn.z * t,
          0.22, 0.24, 'center-vault-purlin',
        );
      }
    }
    // リブに沿った金色の電飾（大屋根の骨格をなぞる）
    for (let i = 0; i < ribCount; i++) {
      const s = (i / (ribCount - 1)) * vaultLen;
      for (let j = 0; j <= 24; j++) {
        const t = -HALF_W + (j / 24) * HALF_W * 2;
        ctx.addGold(M_NW.x + axis.x * s + qn.x * t, archY(t) + 0.48, M_NW.z + axis.z * s + qn.z * t);
        if (j % 6 === 0) ctx.addSparkle(M_NW.x + axis.x * s + qn.x * t, archY(t) + 0.52, M_NW.z + axis.z * s + qn.z * t);
      }
    }
    // 棟に沿った電飾
    for (let i = 0; i <= 60; i++) {
      const s = (i / 60) * vaultLen;
      ctx.addSparkle(M_NW.x + axis.x * s, SPRING + VAULT_RISE + 0.55, M_NW.z + axis.z * s);
    }
    // パーリン（縦のつなぎ材）に沿った金色の電飾と、屋根のガラス面を流れるきらめき
    for (const frac of [-0.82, -0.5, 0, 0.5, 0.82]) {
      const t = frac * HALF_W;
      const y = archY(t) + 0.24;
      for (let i = 0; i <= 44; i++) {
        const s = (i / 44) * vaultLen;
        ctx.addGold(M_NW.x + axis.x * s + qn.x * t, y, M_NW.z + axis.z * s + qn.z * t);
        if (i % 8 === 0) ctx.addSparkle(M_NW.x + axis.x * s + qn.x * t, y + 0.04, M_NW.z + axis.z * s + qn.z * t);
      }
    }
    // ガラス屋根の内側に吊るされた光の粒（控えめな天井イルミネーション）
    for (let i = 0; i < 72; i++) {
      const s = (i / 72) * vaultLen;
      const t = (Math.sin(i * 12.9898) * 0.5 + Math.cos(i * 7.23) * 0.5) * HALF_W * 0.9;
      ctx.addSparkle(M_NW.x + axis.x * s + qn.x * t, archY(t) - 0.5 - (i % 3) * 0.35, M_NW.z + axis.z * s + qn.z * t);
    }
  }

  // ガラスの妻壁（北西端と南東端）: 中央に坂道 / スロープの入口開口を空けたアーチ壁
  const glassEndMat = new THREE.MeshStandardMaterial({
    color: '#7fa9b0',
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
    emissive: '#3a6d77',
    emissiveIntensity: 0.36,
  });
  const addEndWall = (center: Vec2, openHalf: number, openingBottom: number, openingTop: number, stoneBottom: boolean): void => {
    const wdir = { x: qn.x, z: qn.z };
    const addPiece = (t0: number, t1: number, bottomAt: (t: number) => number): void => {
      const steps = 18;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = t0 + ((t1 - t0) * i) / steps;
        const x = center.x + wdir.x * t;
        const z = center.z + wdir.z * t;
        pos.push(x, bottomAt(t), z, x, archY(t), z);
      }
      for (let i = 0; i < steps; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, glassEndMat);
      m.name = 'center-vault-end-glass';
      scene.add(m);
    };
    // 開口の左右とまぐさの上をガラスで塞ぐ
    addPiece(-HALF_W, -openHalf, () => openingTop);
    addPiece(openHalf, HALF_W, () => openingTop);
    addPiece(-openHalf, openHalf, () => openingTop);
    // 開口の左右の柱（下からアーチまで）とまぐさ
    for (const sgn of [-1, 1]) {
      const t = sgn * openHalf;
      const x = center.x + wdir.x * t;
      const z = center.z + wdir.z * t;
      const midY = (openingTop + archY(t)) / 2;
      addBox(scene, { material: ribMat, cx: x, cz: z, sx: 0.36, sz: 0.42, y0: midY - (archY(t) - openingTop) / 2, y1: archY(t), name: 'center-vault-portal-post-upper' });
      addBox(scene, { material: ribMat, cx: x, cz: z, sx: 0.36, sz: 0.42, y0: openingBottom, y1: openingTop, name: 'center-vault-portal-post' });
    }
    addBox(scene, { material: ribMat, cx: center.x, cz: center.z, sx: openHalf * 2 + 0.5, sy: 0.26, sz: 0.42, y0: openingTop - 0.13, y1: openingTop + 0.13, rotY: Math.atan2(wdir.z, wdir.x), name: 'center-vault-portal-lintel' });
    // 妻壁の外周アーチリブ（線分に沿った箱をクォータニオンで配置）
    const segGeo = new THREE.BoxGeometry(1, 0.34, 0.5);
    const fromX = new THREE.Vector3(1, 0, 0);
    for (let j = 0; j < archSegs; j++) {
      const t0 = -HALF_W + (j / archSegs) * HALF_W * 2;
      const t1 = -HALF_W + ((j + 1) / archSegs) * HALF_W * 2;
      const y0 = archY(t0) + 0.08;
      const y1 = archY(t1) + 0.08;
      const x0 = center.x + wdir.x * t0;
      const z0 = center.z + wdir.z * t0;
      const x1 = center.x + wdir.x * t1;
      const z1 = center.z + wdir.z * t1;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dz = z1 - z0;
      const segLen = Math.hypot(dx, dy, dz);
      const mesh = new THREE.Mesh(segGeo, ribMat);
      mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      mesh.quaternion.setFromUnitVectors(fromX, new THREE.Vector3(dx / segLen, dy / segLen, dz / segLen));
      mesh.scale.set(segLen + 0.15, 1, 1);
      mesh.name = 'center-vault-end-rib';
      scene.add(mesh);
    }
    // 地上からせり上がる下部の石壁（坂道・スロープの開口を除く）
    if (stoneBottom) {
      const left = { x: center.x - wdir.x * openHalf, z: center.z - wdir.z * openHalf };
      const right = { x: center.x + wdir.x * openHalf, z: center.z + wdir.z * openHalf };
      addWallRibbon(scene, { material: mats.stoneLight, points: [COURT_W, left], offset: 0, height: Math.max(0.2, openingBottom - B1 + 0.4), y: () => B1, name: 'court-end-retaining-wall' });
      addWallRibbon(scene, { material: mats.stoneLight, points: [right, COURT_N], offset: 0, height: Math.max(0.2, openingBottom - B1 + 0.4), y: () => B1, name: 'court-end-retaining-wall' });
    }
  };

  // 北西端（時計広場側）: 幅 6.8m の坂道開口、下端は地上高、まぐさは地上 +5.2m
  addEndWall(M_NW, 3.4, G - 0.3, G + 5.2, true);
  // 南東端（シャトー広場側）: 幅 6.4m のスロープ開口、下端は B1、まぐさは B1 + 5.6m
  addEndWall(M_SE, 3.2, B1, B1 + 5.6, false);

  // ============================================================
  // バカラ風シャンデリアとアルミ・ガラスのショーケース（6m 角・高さ 10m）
  // ============================================================
  const bx = CENTER.cx;
  const bz = CENTER.cz;
  const caseHalf = 3.0;
  const caseTop = B1 + 10.0;
  const bronze = new THREE.MeshStandardMaterial({ color: '#8a663c', roughness: 0.32, metalness: 0.72, emissive: '#3d2a12', emissiveIntensity: 0.55 });
  const bronzeLight = new THREE.MeshStandardMaterial({ color: '#c39a5c', roughness: 0.3, metalness: 0.68, emissive: '#6a4a1c', emissiveIntensity: 0.6 });
  {
    // 4 本の支柱と上下面のフレーム
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addBox(scene, { material: bronze, cx: bx + sx * caseHalf, cz: bz + sz * caseHalf, sx: 0.26, sz: 0.26, y0: B1 + 0.2, y1: caseTop + 0.25, name: 'chandelier-case-post' });
      }
    }
    for (const y of [B1 + 0.35, B1 + 4.0, B1 + 7.0, caseTop + 0.1]) {
      addBox(scene, { material: bronze, cx: bx, cz: bz - caseHalf, sx: caseHalf * 2 + 0.28, sy: 0.2, sz: 0.2, y0: y, y1: y + 0.2, name: 'chandelier-case-beam' });
      addBox(scene, { material: bronze, cx: bx, cz: bz + caseHalf, sx: caseHalf * 2 + 0.28, sy: 0.2, sz: 0.2, y0: y, y1: y + 0.2, name: 'chandelier-case-beam' });
      addBox(scene, { material: bronze, cx: bx - caseHalf, cz: bz, sx: 0.2, sy: 0.2, sz: caseHalf * 2 + 0.28, y0: y, y1: y + 0.2, name: 'chandelier-case-beam' });
      addBox(scene, { material: bronze, cx: bx + caseHalf, cz: bz, sx: 0.2, sy: 0.2, sz: caseHalf * 2 + 0.28, y0: y, y1: y + 0.2, name: 'chandelier-case-beam' });
    }
    // 上ぶた（真鍮の枠とガラス）
    addBox(scene, { material: bronze, cx: bx, cz: bz, sx: caseHalf * 2 + 0.5, sy: 0.16, sz: caseHalf * 2 + 0.5, y0: caseTop + 0.25, y1: caseTop + 0.41, name: 'chandelier-case-top' });
    addPlane(scene, mats.glassTint, caseHalf * 2 - 0.1, caseHalf * 2 - 0.1, bx, caseTop + 0.43, bz, 0, -Math.PI / 2, 'chandelier-case-skylight');
    // 4 面のガラス（わずかに青みのある透明ガラス）
    const caseGlass = new THREE.MeshStandardMaterial({ color: '#bcd8ea', roughness: 0.06, metalness: 0.12, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, emissive: '#5d7f97', emissiveIntensity: 0.4 });
    addPlane(scene, caseGlass, caseHalf * 2 - 0.2, caseTop - B1 - 0.5, bx, (B1 + 0.45 + caseTop + 0.25) / 2, bz - caseHalf, 0, 0, 'chandelier-case-glass-n');
    addPlane(scene, caseGlass, caseHalf * 2 - 0.2, caseTop - B1 - 0.5, bx, (B1 + 0.45 + caseTop + 0.25) / 2, bz + caseHalf, Math.PI, 0, 'chandelier-case-glass-s');
    addPlane(scene, caseGlass, caseHalf * 2 - 0.2, caseTop - B1 - 0.5, bx - caseHalf, (B1 + 0.45 + caseTop + 0.25) / 2, bz, -Math.PI / 2, 0, 'chandelier-case-glass-w');
    addPlane(scene, caseGlass, caseHalf * 2 - 0.2, caseTop - B1 - 0.5, bx + caseHalf, (B1 + 0.45 + caseTop + 0.25) / 2, bz, Math.PI / 2, 0, 'chandelier-case-glass-e');
    // ガラス面の細い縦桟（各面 2 本ずつ）
    for (const off of [-1.0, 1.0]) {
      for (const face of [-1, 1]) {
        addBox(scene, { material: bronzeLight, cx: bx + off, cz: bz + face * caseHalf, sx: 0.08, sy: caseTop - B1 - 0.4, sz: 0.08, y0: B1 + 0.45, y1: caseTop + 0.15, name: 'chandelier-case-mullion' });
        addBox(scene, { material: bronzeLight, cx: bx + face * caseHalf, cz: bz + off, sx: 0.08, sz: 0.08, y0: B1 + 0.45, y1: caseTop + 0.15, name: 'chandelier-case-mullion' });
      }
    }
  }
  // 白いフィリグリー（透かし細工）のアーチパネル（Blender 製 GLB。参考映像の白い籠のようなケース演出）
  if (ctx.models?.filigree) {
    const fy = B1 + 0.28;
    const panels: ModelTransform[] = [
      { x: bx, y: fy, z: bz - caseHalf - 0.16, rotY: 0, scale: 1 },
      { x: bx, y: fy, z: bz + caseHalf + 0.16, rotY: Math.PI, scale: 1 },
      { x: bx + caseHalf + 0.16, y: fy, z: bz, rotY: Math.PI / 2, scale: 1 },
      { x: bx - caseHalf - 0.16, y: fy, z: bz, rotY: -Math.PI / 2, scale: 1 },
    ];
    addModelInstances(scene, ctx.models.filigree, panels, 'chandelier-filigree');
  }

  // シャンデリア本体（高さ約 5m、250 灯の灯り、8,500 ピースを思わせるクリスタル）
  {
    const topY = caseTop - 0.35; // 19.95
    // 吊り下げの支柱
    addBox(scene, { material: bronze, cx: bx, cz: bz, sx: 0.14, sz: 0.14, y0: topY - 2.6, y1: topY, name: 'chandelier-stem' });
    const tiers = [
      { y: topY - 0.85, r: 2.32, n: 48 },
      { y: topY - 1.5, r: 2.2, n: 50 },
      { y: topY - 2.15, r: 2.04, n: 48 },
      { y: topY - 2.8, r: 1.86, n: 46 },
      { y: topY - 3.4, r: 1.64, n: 42 },
      { y: topY - 3.98, r: 1.4, n: 38 },
      { y: topY - 4.52, r: 1.14, n: 34 },
      { y: topY - 5.02, r: 0.86, n: 28 },
      { y: topY - 5.46, r: 0.56, n: 22 },
      { y: topY - 5.86, r: 0.3, n: 14 },
    ];
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.06, metalness: 0.25, emissive: '#e6f1ff', emissiveIntensity: 1.45 });
    const crystalWarmMat = new THREE.MeshStandardMaterial({ color: '#fff4de', roughness: 0.08, metalness: 0.2, emissive: '#ffe6bd', emissiveIntensity: 1.3 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
    bulbMat.color.multiplyScalar(1.15);
    const crystalItems: InstanceItem[] = [];
    const crystalWarmItems: InstanceItem[] = [];
    const bulbs: InstanceItem[] = [];
    let bulbCount = 0;
    for (let ti = 0; ti < tiers.length; ti++) {
      const t = tiers[ti];
      // 真鍮のリング
      const torus = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.045, 6, 36), bronzeLight);
      torus.rotation.x = Math.PI / 2;
      torus.position.set(bx, t.y, bz);
      scene.add(torus);
      // 内側のリング（一段下に小さく重ねて密度を出す）
      if (ti < 7) {
        const inner = new THREE.Mesh(new THREE.TorusGeometry(t.r * 0.62, 0.03, 5, 28), bronzeLight);
        inner.rotation.x = Math.PI / 2;
        inner.position.set(bx, t.y - 0.24, bz);
        scene.add(inner);
      }
      // クリスタルの垂れ（外側の房＋内側の房）
      for (let i = 0; i < t.n; i++) {
        const a = (i / t.n) * Math.PI * 2 + (t.r % 0.3);
        const px = bx + Math.cos(a) * t.r;
        const pz = bz + Math.sin(a) * t.r;
        const warm = (i + ti) % 3 === 0;
        const arr = warm ? crystalWarmItems : crystalItems;
        arr.push({ x: px, y: t.y - 0.3, z: pz, sx: 0.105, sy: 0.46, sz: 0.105, rotY: -a });
        arr.push({ x: px, y: t.y + 0.13, z: pz, sx: 0.085, sy: 0.3, sz: 0.085, rotY: -a });
        // 垂れ下がるビーズの房（リングから 2 粒）
        arr.push({ x: px, y: t.y - 0.68, z: pz, sx: 0.065, sy: 0.26, sz: 0.065, rotY: -a });
        if (i % 2 === 0) arr.push({ x: px, y: t.y - 0.97, z: pz, sx: 0.048, sy: 0.2, sz: 0.048, rotY: -a });
        if (ti < 7) {
          const ai = a + 0.15;
          const ir = t.r * 0.62;
          crystalItems.push({ x: bx + Math.cos(ai) * ir, y: t.y - 0.5, z: bz + Math.sin(ai) * ir, sx: 0.075, sy: 0.32, sz: 0.075, rotY: -ai });
        }
        // 灯り（250 灯を超える数の暖色電球を配置）
        if (bulbCount < 330 && i % 2 === 0) {
          bulbs.push({ x: bx + Math.cos(a) * (t.r + 0.14), y: t.y + 0.24, z: bz + Math.sin(a) * (t.r + 0.14), sx: 0.14, sy: 0.19, sz: 0.14 });
          if (i % 4 === 0) ctx.addSparkle(bx + Math.cos(a) * (t.r + 0.2), t.y + 0.26, bz + Math.sin(a) * (t.r + 0.2));
          bulbCount++;
        }
      }
    }
    // 中心のクリスタルカスケード（8 本の縦の房）
    for (let sp = 0; sp < 8; sp++) {
      const a = (sp / 8) * Math.PI * 2 + 0.3;
      for (let k = 0; k < 9; k++) {
        const y = topY - 1.3 - k * 0.5;
        const rr = 0.55 + Math.sin(k * 0.7) * 0.28;
        crystalItems.push({ x: bx + Math.cos(a) * rr, y, z: bz + Math.sin(a) * rr, sx: 0.07, sy: 0.26, sz: 0.07, rotY: -a });
      }
    }
    // 中心の大きなクリスタルと灯り
    crystalItems.push({ x: bx, y: topY - 3.1, z: bz, sx: 0.62, sy: 1.15, sz: 0.62 });
    crystalWarmItems.push({ x: bx, y: topY - 2.2, z: bz, sx: 0.38, sy: 0.55, sz: 0.38 });
    crystalWarmItems.push({ x: bx, y: topY - 4.3, z: bz, sx: 0.32, sy: 0.48, sz: 0.32 });
    for (let k = 0; k < 6; k++) {
      bulbs.push({ x: bx, y: topY - 2.05 - k * 0.62, z: bz, sx: 0.28 - k * 0.02, sy: 0.28 - k * 0.02, sz: 0.28 - k * 0.02 });
    }
    addInstances(scene, new THREE.OctahedronGeometry(1, 0), crystalMat, crystalItems, 'chandelier-crystals');
    addInstances(scene, new THREE.OctahedronGeometry(1, 0), crystalWarmMat, crystalWarmItems, 'chandelier-crystals-warm');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 6), bulbMat, bulbs, 'chandelier-bulbs');
    // ケース上部のハロー（柔らかな光の膜）
    const haloMat = new THREE.MeshBasicMaterial({ color: '#ffe7ba', transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(2.5, 16, 12), haloMat);
    halo.position.set(bx, topY - 2.8, bz);
    halo.name = 'chandelier-halo';
    scene.add(halo);
    // ケース内部の補助灯（暖色のグロー）
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.addGold(bx + Math.cos(a) * 2.75, caseTop - 0.5, bz + Math.sin(a) * 2.75);
    }
  }
  // 足元の光だまり（シャンデリアの照り返しを控えめに）
  addLightPool(scene, tex.glow, bx, B1 + 0.075, bz, 22, 22, '#ffcc88', 0.045);
  // センター広場の点光源（シャンデリアとアーケード）
  {
    const cl = new THREE.PointLight('#ffe0b0', 420, 54, 1.44);
    cl.position.set(bx, B1 + 7.6, bz);
    scene.add(cl);
    ctx.addPointLight(cl, 420, 285);
    const cl2 = new THREE.PointLight('#ffe6c0', 170, 40, 1.56);
    cl2.position.set(M_NW.x + axis.x * 10, B1 + 4.5, M_NW.z + axis.z * 10);
    scene.add(cl2);
    ctx.addPointLight(cl2, 170, 118);
    const cl3 = new THREE.PointLight('#ffd9a8', 140, 36, 1.55);
    cl3.position.set(M_SE.x - axis.x * 9, B1 + 3.6, M_SE.z - axis.z * 9);
    scene.add(cl3);
    ctx.addPointLight(cl3, 140, 100);
  }
  // センター広場のサイン（北西端のアーチ開口の上部）
  addGardenSign(ctx, 'centerPlaza', 5.6, 1.4, M_NW.x + axis.x * 0.45, G + 6.2, M_NW.z + axis.z * 0.45, Math.atan2(-axis.x, -axis.z));

  // ============================================================
  // 坂道とスロープの開口を囲うコライダー（B1 の壁・開口の仕切り）
  // ============================================================
  {
    // NW 辺: W → P_b（開口西端）と P_a（開口東端）→ N
    const wn = norm(COURT_N.x - COURT_W.x, COURT_N.z - COURT_W.z);
    const Pb = { x: M_NW.x - wn.x * 3.4, z: M_NW.z - wn.z * 3.4 };
    const Pa = { x: M_NW.x + wn.x * 3.4, z: M_NW.z + wn.z * 3.4 };
    collision.addWall(COURT_W.x, COURT_W.z, Pb.x, Pb.z, 'court-nw-wall-a');
    collision.addWall(Pa.x, Pa.z, COURT_N.x, COURT_N.z, 'court-nw-wall-b');
    // SE 辺: E → Q2（開口北東端）と Q1（開口南西端）→ S
    const es = norm(COURT_S.x - COURT_E.x, COURT_S.z - COURT_E.z);
    const Q2 = { x: M_SE.x - es.x * 3.2, z: M_SE.z - es.z * 3.2 };
    const Q1 = { x: M_SE.x + es.x * 3.2, z: M_SE.z + es.z * 3.2 };
    collision.addWall(COURT_E.x, COURT_E.z, Q2.x, Q2.z, 'court-se-wall-a');
    collision.addWall(Q1.x, Q1.z, COURT_S.x, COURT_S.z, 'court-se-wall-b');
    // 長辺（アーケードの店先前をふさぐ）
    collision.addWall(COURT_W.x, COURT_W.z, COURT_S.x, COURT_S.z, 'court-sw-wall');
    collision.addWall(COURT_N.x, COURT_N.z, COURT_E.x, COURT_E.z, 'court-ne-wall');
  }

  // ============================================================
  // センター広場 B1 → シャトー広場へ上がるスロープ（RAMP）
  // ============================================================
  {
    const rampPts: Vec2[] = [
      { x: RAMP.x1, z: RAMP.z1 },
      { x: RAMP.x2, z: RAMP.z2 },
    ];
    const rampLen = Math.hypot(RAMP.x2 - RAMP.x1, RAMP.z2 - RAMP.z1);
    const rdir = norm(RAMP.x2 - RAMP.x1, RAMP.z2 - RAMP.z1);
    const rright = { x: -rdir.z, z: rdir.x };
    const rampY = (s: number, total: number): number => RAMP.y1 + ((RAMP.y2 - RAMP.y1) * s) / Math.max(1e-6, total);
    const rampTex = tex.brickPaving.clone();
    rampTex.wrapS = THREE.RepeatWrapping;
    rampTex.wrapT = THREE.RepeatWrapping;
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, color: '#cfae8f', roughness: 0.58, metalness: 0.06, emissive: '#31190b', emissiveIntensity: 0.24 });
    addRibbon(scene, { material: rampMat, points: rampPts, halfW: RAMP.halfW, y: rampY, vScale: 3, uvAcross: 2, name: 'ramp-floor' });
    // 両側の低い石壁と真鍮の手すり
    for (const side of [1, -1]) {
      const off = side * (RAMP.halfW + 0.25);
      addWallRibbon(scene, { material: mats.stoneLight, points: rampPts, offset: off, height: 0.75, y: (s, total) => rampY(s, total) - 0.02, name: 'ramp-low-wall' });
      addWallRibbon(scene, { material: mats.metalBrass, points: rampPts, offset: off, height: 0.08, y: (s, total) => rampY(s, total) + 0.82, name: 'ramp-handrail' });
      collision.addWall(
        RAMP.x1 + rright.x * off,
        RAMP.z1 + rright.z * off,
        RAMP.x2 + rright.x * off,
        RAMP.z2 + rright.z * off,
        'ramp-side-wall',
      );
      // 壁の上を流れる金色の電飾
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const px = RAMP.x1 + (RAMP.x2 - RAMP.x1) * t + rright.x * off;
        const pz = RAMP.z1 + (RAMP.z2 - RAMP.z1) * t + rright.z * off;
        const py = RAMP.y1 + (RAMP.y2 - RAMP.y1) * t + 0.92;
        ctx.addGold(px, py, pz);
        if (i % 7 === 0) ctx.addSparkle(px, py, pz);
      }
    }
    // スロープの街灯（左右 2 本ずつ）
    for (const s of [0.32, 0.72]) {
      const px = RAMP.x1 + rdir.x * rampLen * s;
      const pz = RAMP.z1 + rdir.z * rampLen * s;
      const py = RAMP.y1 + (RAMP.y2 - RAMP.y1) * s;
      const lx = px + rright.x * (RAMP.halfW + 0.85);
      const lz = pz + rright.z * (RAMP.halfW + 0.85);
      props.addLamp({ x: lx, z: lz, baseY: py - 0.1, height: 4.2 });
      addBox(scene, { material: mats.metalDark, cx: px - rright.x * (RAMP.halfW + 0.85), cz: pz - rright.z * (RAMP.halfW + 0.85), sx: 0.1, sz: 0.1, y0: py, y1: py + 4.2 });
      addBox(scene, { material: mats.glowSoft, cx: px - rright.x * (RAMP.halfW + 0.85), cz: pz - rright.z * (RAMP.halfW + 0.85), sx: 0.34, sy: 0.34, sz: 0.34, y0: py + 4.2, y1: py + 4.54 });
    }
    // スロープ入口の明るい門柱（シャトー広場側）
    {
      for (const side of [1, -1]) {
        const px = RAMP.x2 + rright.x * side * (RAMP.halfW + 0.55);
        const pz = RAMP.z2 + rright.z * side * (RAMP.halfW + 0.55);
        addBox(scene, { material: mats.creamStone, cx: px, cz: pz, sx: 0.55, sz: 0.55, y0: G, y1: G + 3.4 });
        addBox(scene, { material: mats.glowSoft, cx: px, cz: pz, sx: 0.42, sy: 0.42, sz: 0.42, y0: G + 3.45, y1: G + 3.87 });
        ctx.addSparkle(px, G + 3.66, pz);
      }
      addGardenSign(ctx, 'chateauPlaza', 4.6, 1.15, RAMP.x2 + 0.4, G + 3.3, RAMP.z2 + 0.4, Math.atan2(-rdir.x, -rdir.z));
    }
    const rl = new THREE.PointLight('#ffd6a4', 360, 40, 1.45);
    rl.position.set(RAMP.x1 + (RAMP.x2 - RAMP.x1) * 0.45, RAMP.y1 + 3.6, RAMP.z1 + (RAMP.z2 - RAMP.z1) * 0.45);
    scene.add(rl);
    ctx.addPointLight(rl, 360, 250);
  }

  // 未使用変数の抑制と乱数の消費
  void SLOPE_HALF_W;
  void rng;
}
