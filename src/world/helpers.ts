import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import type { Vec2 } from './layout';

export interface BoxOpts {
  material: THREE.Material;
  cx: number;
  cz: number;
  sx: number;
  sz: number;
  y0: number;
  y1: number;
  /** 互換用のダミー（高さは y1-y0 から算出） */
  sy?: number;
  rotY?: number;
  name?: string;
}

/** Y 方向の範囲を指定して箱を置く（中心は自動計算） */
export function addBox(scene: THREE.Object3D, opts: BoxOpts): THREE.Mesh {
  const h = opts.y1 - opts.y0;
  const geo = new THREE.BoxGeometry(opts.sx, h, opts.sz);
  const mesh = new THREE.Mesh(geo, opts.material);
  mesh.position.set(opts.cx, opts.y0 + h / 2, opts.cz);
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  mesh.name = opts.name ?? 'box';
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  return mesh;
}

export function addPlane(
  scene: THREE.Object3D,
  material: THREE.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  rotX = 0,
  name = 'plane',
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, 0, 'YXZ');
  mesh.name = name;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  return mesh;
}

/** サイン（MeshBasic テクスチャ）を向き指定で置く。rotY は平面の法線が +Z から回転した角度 */
export function addSign(
  scene: THREE.Object3D,
  material: THREE.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
  name = 'sign',
): THREE.Mesh {
  return addPlane(scene, material, w, h, x, y, z, rotY, 0, name);
}

/** 平行移動した点列（マイター補正） */
export function offsetPoints(points: Vec2[], offset: number): Vec2[] {
  const out: Vec2[] = [];
  const n = points.length;
  const segN: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].x - points[i].x;
    const dz = points[i + 1].z - points[i].z;
    const l = Math.hypot(dx, dz) || 1e-6;
    // 右法線
    segN.push({ x: -dz / l, z: dx / l });
  }
  for (let i = 0; i < n; i++) {
    let nx: number;
    let nz: number;
    if (i === 0) {
      nx = segN[0].x;
      nz = segN[0].z;
    } else if (i === n - 1) {
      nx = segN[n - 2].x;
      nz = segN[n - 2].z;
    } else {
      const a = segN[i - 1];
      const b = segN[i];
      nx = a.x + b.x;
      nz = a.z + b.z;
      const l = Math.hypot(nx, nz) || 1e-6;
      nx /= l;
      nz /= l;
      // マイター長の補正
      const dot = nx * b.x + nz * b.z;
      const scale = dot > 0.2 ? 1 / dot : 1;
      out.push({ x: points[i].x + nx * offset * scale, z: points[i].z + nz * offset * scale });
      continue;
    }
    out.push({ x: points[i].x + nx * offset, z: points[i].z + nz * offset });
  }
  return out;
}

export interface RibbonOpts {
  material: THREE.Material;
  points: Vec2[];
  halfW: number;
  y: (s: number, total: number) => number;
  vScale?: number;
  name?: string;
  uvAcross?: number;
  side?: THREE.Side;
}

/** ポリラインに沿った床・天井の帯を作る */
export function addRibbon(scene: THREE.Object3D, opts: RibbonOpts): THREE.Mesh {
  const { points, halfW, y } = opts;
  const left = offsetPoints(points, halfW);
  const right = offsetPoints(points, -halfW);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const vScale = opts.vScale ?? 4;
  // 累積距離
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const total = cum[cum.length - 1] || 1;
  for (let i = 0; i < points.length; i++) {
    const yy = y(cum[i], total);
    positions.push(left[i].x, yy, left[i].z);
    positions.push(right[i].x, yy, right[i].z);
    uvs.push(0, cum[i] / vScale);
    uvs.push(opts.uvAcross ?? 1, cum[i] / vScale);
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // 上向き法線（+Y）になる巻き順
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // マテリアルは共有し、side の上書きがあるときだけ複製する（描画コール削減のため）
  let mat = opts.material;
  if (opts.side) {
    mat = opts.material.clone();
    mat.side = opts.side;
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = opts.name ?? 'ribbon';
  scene.add(mesh);
  return mesh;
}

export interface WallRibbonOpts {
  material: THREE.Material;
  points: Vec2[];
  offset: number;
  height: number;
  y: (s: number, total: number) => number;
  name?: string;
}

/** ポリラインを offset した位置に高さ height の壁を作る（片面・両面はマテリアル次第） */
export function addWallRibbon(scene: THREE.Object3D, opts: WallRibbonOpts): THREE.Mesh {
  const pts = offsetPoints(opts.points, opts.offset);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  }
  const total = cum[cum.length - 1] || 1;
  for (let i = 0; i < pts.length; i++) {
    const yy = opts.y(cum[i], total);
    positions.push(pts[i].x, yy, pts[i].z);
    positions.push(pts[i].x, yy + opts.height, pts[i].z);
    uvs.push(cum[i] / 4, 0);
    uvs.push(cum[i] / 4, opts.height / 4);
  }
  for (let i = 0; i < pts.length - 1; i++) {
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
  const mesh = new THREE.Mesh(geo, opts.material);
  mesh.name = opts.name ?? 'wall-ribbon';
  scene.add(mesh);
  return mesh;
}

/** コリドーの左右に壁コライダーを追加（startTrim/endTrim で端を空けられる） */
export function addCorridorColliders(
  collision: CollisionWorld,
  points: Vec2[],
  halfW: number,
  opts: { startTrim?: number; endTrim?: number; tag?: string } = {},
): void {
  const left = offsetPoints(points, halfW);
  const right = offsetPoints(points, -halfW);
  for (let i = 0; i < points.length - 1; i++) {
    const segLen = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    const trimStart = i === 0 ? (opts.startTrim ?? 0) : 0;
    const trimEnd = i === points.length - 2 ? (opts.endTrim ?? 0) : 0;
    if (segLen - trimStart - trimEnd <= 0.1) continue;
    const dirx = (points[i + 1].x - points[i].x) / segLen;
    const dirz = (points[i + 1].z - points[i].z) / segLen;
    const ax = left[i].x + dirx * trimStart;
    const az = left[i].z + dirz * trimStart;
    const bx = left[i + 1].x - dirx * trimEnd;
    const bz = left[i + 1].z - dirz * trimEnd;
    collision.addWall(ax, az, bx, bz, opts.tag);
    const cx = right[i].x + dirx * trimStart;
    const cz = right[i].z + dirz * trimStart;
    const dx = right[i + 1].x - dirx * trimEnd;
    const dz = right[i + 1].z - dirz * trimEnd;
    collision.addWall(cx, cz, dx, dz, opts.tag);
  }
}

export interface InstanceItem {
  x: number;
  y: number;
  z: number;
  sx?: number;
  sy?: number;
  sz?: number;
  rotY?: number;
  rx?: number;
  rz?: number;
  color?: number | string;
}

export function addInstances(
  scene: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: InstanceItem[],
  name = 'instances',
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(it.rx ?? 0, it.rotY ?? 0, it.rz ?? 0);
    dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (it.color !== undefined) {
      color.set(it.color as THREE.ColorRepresentation);
      mesh.setColorAt(i, color);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

export function addPoints(
  scene: THREE.Object3D,
  positions: Float32Array | number[],
  material: THREE.PointsMaterial,
  name = 'points',
): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const arr = positions instanceof Float32Array ? positions : new Float32Array(positions);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  geo.computeBoundingSphere();
  const pts = new THREE.Points(geo, material);
  pts.name = name;
  scene.add(pts);
  return pts;
}

/** 四角形（両面）の面ジオメトリを複数まとめて 1 メッシュにする簡易ビルダー */
export class QuadBatch {
  private positions: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  quad(a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], uv?: [number, number, number, number, number, number, number, number]): void {
    const base = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    const u = uv ?? [0, 0, 1, 0, 1, 1, 0, 1];
    this.uvs.push(u[0], u[1], u[2], u[3], u[4], u[5], u[6], u[7]);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  build(scene: THREE.Object3D, material: THREE.Material, name = 'quads'): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  }
}

export function quadsToBatch(
  quads: { a: [number, number, number]; b: [number, number, number]; c: [number, number, number]; d: [number, number, number] }[],
): QuadBatch {
  const batch = new QuadBatch();
  for (const q of quads) batch.quad(q.a, q.b, q.c, q.d);
  return batch;
}

/** 四角錐の屋根（寄棟・ピラミッド屋根）。halfX/halfZ は平面の半分の幅、baseY が軒の高さ */
export function addPyramidRoof(
  scene: THREE.Object3D,
  material: THREE.Material,
  cx: number,
  cz: number,
  halfX: number,
  halfZ: number,
  baseY: number,
  height: number,
  rotY = 0,
  name = 'pyramid-roof',
): THREE.Mesh {
  const geo = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1);
  geo.rotateY(Math.PI / 4);
  const mesh = new THREE.Mesh(geo, material);
  mesh.scale.set(halfX, height, halfZ);
  mesh.position.set(cx, baseY + height / 2, cz);
  if (rotY) mesh.rotation.y = rotY;
  mesh.name = name;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  return mesh;
}
