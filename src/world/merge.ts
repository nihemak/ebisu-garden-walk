import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SKIP_NAMES = new Set(['sky-dome', 'stars', 'moon', 'moonHalo', 'tower-aviation-beacon']);
const SKIP_PREFIXES = ['city-building', 'skyline-', 'background-'];

function normalizedGeometry(srcIn: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry | null {
  const src = srcIn.index ? srcIn.toNonIndexed() : srcIn.clone();
  src.applyMatrix4(matrix);
  const pos = src.getAttribute('position');
  if (!pos) {
    src.dispose();
    return null;
  }
  let normal = src.getAttribute('normal');
  if (!normal) {
    src.computeVertexNormals();
    normal = src.getAttribute('normal');
  }
  const uv = src.getAttribute('uv');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', pos);
  if (normal) g.setAttribute('normal', normal);
  g.setAttribute('uv', uv ?? new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2));
  return g;
}

/**
 * 静的な Mesh と InstancedMesh（インスタンスカラーなし）をマテリアル単位で 1 メッシュに統合し、
 * ドローコールを削減する。
 * - インスタンスカラー付き InstancedMesh（色付きの並木・人・オーナメント等）は個別のまま残す
 * - アニメーション対象（userData.noMerge）/ 空・星・月 / 低画質で隠す背景は除外
 */
export function mergeStaticMeshes(scene: THREE.Scene): { before: number; after: number; mergedGroups: number } {
  scene.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const removals: THREE.Object3D[] = [];
  let before = 0;

  const addGeom = (mat: THREE.Material, geom: THREE.BufferGeometry): void => {
    let list = buckets.get(mat);
    if (!list) {
      list = [];
      buckets.set(mat, list);
    }
    list.push(geom);
  };

  const shouldSkip = (obj: THREE.Object3D): boolean => {
    if (obj.userData.noMerge === true) return true;
    if (SKIP_NAMES.has(obj.name)) return true;
    if (SKIP_PREFIXES.some((p) => obj.name.startsWith(p))) return true;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData.noMerge === true) return true;
      cur = cur.parent;
    }
    return false;
  };

  const regular: THREE.Mesh[] = [];
  const instanced: THREE.InstancedMesh[] = [];
  scene.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      instanced.push(obj);
    } else if (obj instanceof THREE.Mesh) {
      regular.push(obj);
    }
  });

  for (const mesh of regular) {
    before++;
    if (shouldSkip(mesh)) continue;
    if (Array.isArray(mesh.material)) continue;
    const mat = mesh.material as THREE.Material;
    if (mat.userData?.noMerge === true) continue;
    const g = normalizedGeometry(mesh.geometry, mesh.matrixWorld);
    if (g) {
      addGeom(mat, g);
      removals.push(mesh);
    }
  }

  for (const im of instanced) {
    before++;
    if (shouldSkip(im)) continue;
    if (Array.isArray(im.material)) continue;
    // インスタンスカラー付きは個別に残す（色を維持するため）
    if (im.instanceColor) continue;
    const mat = im.material as THREE.Material;
    if (mat.userData?.noMerge === true) continue;
    const base = im.geometry.index ? im.geometry.toNonIndexed() : im.geometry;
    const count = im.count;
    const instMat = new THREE.Matrix4();
    const worldMat = new THREE.Matrix4();
    let added = 0;
    for (let i = 0; i < count; i++) {
      const arr = im.instanceMatrix.array as ArrayLike<number>;
      instMat.fromArray(arr as unknown as number[], i * 16);
      worldMat.multiplyMatrices(im.matrixWorld, instMat);
      const g = normalizedGeometry(base, worldMat);
      if (g) {
        addGeom(mat, g);
        added++;
      }
    }
    if (added > 0) removals.push(im);
    if (base !== im.geometry) base.dispose();
  }

  let afterUntouched = 0;
  let mergedGroups = 0;
  for (const [mat, geoms] of buckets) {
    if (geoms.length === 0) continue;
    const merged = mergeGeometries(geoms, false);
    if (!merged) {
      for (const g of geoms) g.dispose();
      continue;
    }
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedMesh.name = `merged-${mat.name || mat.type}-${++mergedGroups}`;
    mergedMesh.matrixAutoUpdate = false;
    mergedMesh.updateMatrix();
    scene.add(mergedMesh);
    for (const g of geoms) g.dispose();
    afterUntouched++;
  }
  for (const obj of removals) obj.removeFromParent();
  // 統合しなかった Mesh / InstancedMesh を数える
  let remaining = 0;
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) remaining++;
  });
  return { before, after: remaining, mergedGroups };
}

/** ワールド内の Mesh 数を数える（デバッグ用） */
export function countMeshes(scene: THREE.Scene): number {
  let n = 0;
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) n++;
  });
  return n;
}
