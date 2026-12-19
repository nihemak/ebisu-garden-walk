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
import { addLitWindows } from './garden_util';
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
      color: '#e9cdb4',
      roughness: 0.88,
      emissive: '#452614',
      emissiveIntensity: 0.3,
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
    }
  };

  // 南西側（タワー基壇側）: W → S、内側（北東）を向く
  {
    const nx = qn.x;
    const nz = qn.z;
    // 下層の石の壁
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_W, COURT_S], offset: 0.12, height: SPRING - B1, y: () => B1, name: 'court-sw-wall' });
    // 上層の壁（窓の背景）
    addWallRibbon(scene, { material: new THREE.MeshStandardMaterial({ color: '#e5d2b4', roughness: 0.8, side: THREE.DoubleSide, emissive: '#5a452b', emissiveIntensity: 0.3 }), points: [COURT_W, COURT_S], offset: 0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-sw-upper-wall' });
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
    addWallRibbon(scene, { material: new THREE.MeshStandardMaterial({ color: '#e7d4b6', roughness: 0.8, side: THREE.DoubleSide, emissive: '#5c472d', emissiveIntensity: 0.3 }), points: [COURT_N, COURT_E], offset: -0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-ne-upper-wall' });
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
      opacity: 0.34,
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
  }

  // ガラスの妻壁（北西端と南東端）: 中央に坂道 / スロープの入口開口を空けたアーチ壁
  const glassEndMat = new THREE.MeshStandardMaterial({
    color: '#cde9f4',
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    emissive: '#78a9c4',
    emissiveIntensity: 0.65,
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
  // シャンデリア本体（高さ約 5m、250 灯の灯り、8,500 ピースを思わせるクリスタル）
  {
    const topY = caseTop - 0.35; // 19.95
    // 吊り下げの支柱
    addBox(scene, { material: bronze, cx: bx, cz: bz, sx: 0.14, sz: 0.14, y0: topY - 2.6, y1: topY, name: 'chandelier-stem' });
    const tiers = [
      { y: topY - 1.1, r: 2.2, n: 48 },
      { y: topY - 1.9, r: 2.05, n: 50 },
      { y: topY - 2.7, r: 1.8, n: 46 },
      { y: topY - 3.45, r: 1.48, n: 42 },
      { y: topY - 4.15, r: 1.12, n: 36 },
      { y: topY - 4.8, r: 0.76, n: 28 },
      { y: topY - 5.35, r: 0.4, n: 18 },
    ];
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.2, emissive: '#dcecff', emissiveIntensity: 2.3 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff1cf' });
    const crystalItems: InstanceItem[] = [];
    const bulbs: InstanceItem[] = [];
    let bulbCount = 0;
    for (const t of tiers) {
      // 真鍮のリング
      const torus = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.045, 6, 36), bronzeLight);
      torus.rotation.x = Math.PI / 2;
      torus.position.set(bx, t.y, bz);
      scene.add(torus);
      // クリスタルの垂れ（上下 2 段の房）
      for (let i = 0; i < t.n; i++) {
        const a = (i / t.n) * Math.PI * 2 + (t.r % 0.3);
        const px = bx + Math.cos(a) * t.r;
        const pz = bz + Math.sin(a) * t.r;
        crystalItems.push({ x: px, y: t.y - 0.26, z: pz, sx: 0.11, sy: 0.44, sz: 0.11, rotY: -a });
        crystalItems.push({ x: px, y: t.y + 0.14, z: pz, sx: 0.09, sy: 0.3, sz: 0.09, rotY: -a });
        // 灯り（250 灯に届くよう配置）
        if (bulbCount < 250 && i % 2 === 0) {
          bulbs.push({ x: bx + Math.cos(a) * (t.r + 0.14), y: t.y + 0.24, z: bz + Math.sin(a) * (t.r + 0.14), sx: 0.15, sy: 0.2, sz: 0.15 });
          if (i % 4 === 0) ctx.addSparkle(bx + Math.cos(a) * (t.r + 0.2), t.y + 0.26, bz + Math.sin(a) * (t.r + 0.2));
          bulbCount++;
        }
      }
    }
    // 中心の大きなクリスタルと灯り
    crystalItems.push({ x: bx, y: topY - 3.1, z: bz, sx: 0.7, sy: 1.1, sz: 0.7 });
    bulbs.push({ x: bx, y: topY - 2.4, z: bz, sx: 0.4, sy: 0.4, sz: 0.4 });
    bulbs.push({ x: bx, y: topY - 3.9, z: bz, sx: 0.34, sy: 0.34, sz: 0.34 });
    bulbs.push({ x: bx, y: topY - 5.15, z: bz, sx: 0.3, sy: 0.3, sz: 0.3 });
    addInstances(scene, new THREE.OctahedronGeometry(1, 0), crystalMat, crystalItems, 'chandelier-crystals');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 6), bulbMat, bulbs, 'chandelier-bulbs');
    // ケース上部のハロー（柔らかな光の膜）
    const halo = new THREE.Mesh(new THREE.SphereGeometry(2.7, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffe7ba', transparent: true, opacity: 0.16, depthWrite: false }));
    halo.position.set(bx, topY - 2.8, bz);
    halo.name = 'chandelier-halo';
    scene.add(halo);
    // ケース内部の補助灯（暖色のグロー）
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.addGold(bx + Math.cos(a) * 2.75, caseTop - 0.5, bz + Math.sin(a) * 2.75);
    }
  }
  // センター広場の点光源（シャンデリアとアーケード）
  {
    const cl = new THREE.PointLight('#ffe0b0', 580, 58, 1.38);
    cl.position.set(bx, B1 + 6.5, bz);
    scene.add(cl);
    ctx.addPointLight(cl, 580, 400);
    const cl2 = new THREE.PointLight('#ffe6c0', 220, 40, 1.52);
    cl2.position.set(M_NW.x + axis.x * 10, B1 + 4.5, M_NW.z + axis.z * 10);
    scene.add(cl2);
    ctx.addPointLight(cl2, 220, 150);
    const cl3 = new THREE.PointLight('#ffd9a8', 165, 36, 1.52);
    cl3.position.set(M_SE.x - axis.x * 9, B1 + 3.6, M_SE.z - axis.z * 9);
    scene.add(cl3);
    ctx.addPointLight(cl3, 165, 115);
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
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, color: '#ffe8ce', roughness: 0.85, emissive: '#5c3a20', emissiveIntensity: 0.42 });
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
