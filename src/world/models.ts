import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createRng } from './rng';
import coniferUrl from '../assets/models/conifer_tree.glb?url';
import platanusUrl from '../assets/models/platanus_gold.glb?url';
import benchUrl from '../assets/models/bench.glb?url';
import lampUrl from '../assets/models/lamp_post.glb?url';
import pottedPlantUrl from '../assets/models/potted_plant.glb?url';
import filigreeUrl from '../assets/models/chandelier_filigree.glb?url';

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface ModelAsset {
  parts: ModelPart[];
}

export interface HeroModels {
  conifer: ModelAsset;
  platanus: ModelAsset;
  bench: ModelAsset;
  lamp: ModelAsset;
  pottedPlant: ModelAsset;
  filigree: ModelAsset;
}

export interface ModelTransform {
  x: number;
  y: number;
  z: number;
  rotY?: number;
  scale?: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

interface MaterialTune {
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
}

/** Blender で付けたマテリアル名ごとに、夜のシーン向けの質感・発光を調整する */
const MATERIAL_TUNES: Record<string, MaterialTune> = {
  bark: { color: '#4a3625', roughness: 0.94, metalness: 0.0, emissive: '#150d06', emissiveIntensity: 0.2 },
  fir_dark: { color: '#1f3d26', roughness: 0.92, metalness: 0.0, emissive: '#0a1c11', emissiveIntensity: 0.24 },
  fir_light: { color: '#376032', roughness: 0.9, metalness: 0.0, emissive: '#142b16', emissiveIntensity: 0.34 },
  leaves_gold: { color: '#8a580f', roughness: 0.8, metalness: 0.02, emissive: '#3a2006', emissiveIntensity: 0.14 },
  leaves_amber: { color: '#a26c18', roughness: 0.8, metalness: 0.02, emissive: '#462909', emissiveIntensity: 0.16 },
  leaves_deep: { color: '#3d2a0a', roughness: 0.88, metalness: 0.0, emissive: '#150c02', emissiveIntensity: 0.08 },
  bench_slat: { color: '#efe6d2', roughness: 0.56, metalness: 0.02, emissive: '#5c5038', emissiveIntensity: 0.35 },
  bench_frame: { color: '#1f5a5e', roughness: 0.42, metalness: 0.5, emissive: '#0d2f33', emissiveIntensity: 0.5 },
  lamp_metal: { color: '#202a2c', roughness: 0.4, metalness: 0.68, emissive: '#0d1517', emissiveIntensity: 0.35 },
  lamp_globe: { color: '#fff0cf', roughness: 0.2, metalness: 0.0, emissive: '#ffdca2', emissiveIntensity: 2.8 },
  terracotta: { color: '#b9603c', roughness: 0.86, metalness: 0.0, emissive: '#5a2814', emissiveIntensity: 0.38 },
  soil: { color: '#3a2a1e', roughness: 0.98, metalness: 0.0, emissive: '#140d08', emissiveIntensity: 0.2 },
  stem: { color: '#4d3b26', roughness: 0.9, metalness: 0.0, emissive: '#1c1209', emissiveIntensity: 0.25 },
  plant_dark: { color: '#2a5730', roughness: 0.9, metalness: 0.0, emissive: '#122c18', emissiveIntensity: 0.45 },
  plant_light: { color: '#4e7d3c', roughness: 0.88, metalness: 0.0, emissive: '#223f1c', emissiveIntensity: 0.55 },
  plant_blossom: { color: '#f4d68e', roughness: 0.6, metalness: 0.0, emissive: '#ffcf78', emissiveIntensity: 1.1 },
  filigree_white: { color: '#d8d0ba', roughness: 0.32, metalness: 0.52, emissive: '#655d4a', emissiveIntensity: 0.22 },
};

function tuneMaterial(mat: THREE.MeshStandardMaterial): void {
  const tune = MATERIAL_TUNES[mat.name];
  if (!tune) return;
  if (tune.color) mat.color.set(tune.color);
  if (tune.roughness !== undefined) mat.roughness = tune.roughness;
  if (tune.metalness !== undefined) mat.metalness = tune.metalness;
  if (tune.emissive) mat.emissive.set(tune.emissive);
  if (tune.emissiveIntensity !== undefined) mat.emissiveIntensity = tune.emissiveIntensity;
  mat.side = THREE.FrontSide;
  mat.needsUpdate = true;
}

async function loadAsset(url: string, label: string): Promise<ModelAsset> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  gltf.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const mat = rawMat as THREE.MeshStandardMaterial;
    if (!mat || !('isMeshStandardMaterial' in mat)) return;
    tuneMaterial(mat);
    const geometry = obj.geometry.clone();
    geometry.applyMatrix4(obj.matrixWorld);
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    parts.push({ geometry, material: mat });
  });
  if (parts.length === 0) {
    throw new Error(`GLB asset has no mesh: ${label}`);
  }
  return { parts };
}

/** GLB ヒーローアセットをすべて読み込む（実行時はローカル同梱ファイルのみ） */
export async function loadHeroModels(): Promise<HeroModels> {
  const [conifer, platanus, bench, lamp, pottedPlant, filigree] = await Promise.all([
    loadAsset(coniferUrl, 'conifer_tree'),
    loadAsset(platanusUrl, 'platanus_gold'),
    loadAsset(benchUrl, 'bench'),
    loadAsset(lampUrl, 'lamp_post'),
    loadAsset(pottedPlantUrl, 'potted_plant'),
    loadAsset(filigreeUrl, 'chandelier_filigree'),
  ]);
  return { conifer, platanus, bench, lamp, pottedPlant, filigree };
}

function makeMatrix(t: ModelTransform, out = new THREE.Matrix4()): THREE.Matrix4 {
  const pos = new THREE.Vector3(t.x, t.y, t.z);
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.rotY ?? 0, 0));
  const s = t.scale ?? 1;
  const scale = new THREE.Vector3(t.sx ?? s, t.sy ?? s, t.sz ?? s);
  return out.compose(pos, quat, scale);
}

/** モデルのマテリアルごとに InstancedMesh を追加する（後段の mergeStaticMeshes で素材単位に統合される） */
export function addModelInstances(
  scene: THREE.Object3D,
  asset: ModelAsset,
  transforms: ModelTransform[],
  namePrefix: string,
): void {
  if (transforms.length === 0) return;
  for (let pi = 0; pi < asset.parts.length; pi++) {
    const part = asset.parts[pi];
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
    mesh.name = `${namePrefix}-${part.material.name || pi}`;
    mesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    for (let i = 0; i < transforms.length; i++) {
      makeMatrix(transforms[i], m);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

/**
 * モデルの指定マテリアル（葉など）の頂点から、インスタンス上のワールド座標をサンプリングする。
 * 電飾の粒を「葉の表面」に沿って置くために使う。
 */
export function sampleAssetVertices(
  asset: ModelAsset,
  materialNames: string[],
  transform: ModelTransform,
  count: number,
  seed: number,
  opts: { radialCenter?: { x: number; z: number }; radialOffset?: number; yOffset?: number; minY?: number; maxY?: number } = {},
): number[] {
  const mat4 = makeMatrix(transform);
  const candidates: number[] = [];
  const v = new THREE.Vector3();
  for (const part of asset.parts) {
    if (!materialNames.includes(part.material.name)) continue;
    const pos = part.geometry.getAttribute('position');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat4);
      if (opts.minY !== undefined && v.y < opts.minY) continue;
      if (opts.maxY !== undefined && v.y > opts.maxY) continue;
      candidates.push(v.x, v.y, v.z);
    }
  }
  const total = candidates.length / 3;
  if (total === 0) return [];
  const rng = createRng(seed);
  const out: number[] = [];
  const n = Math.max(1, count);
  for (let k = 0; k < n; k++) {
    const idx = Math.floor(rng.next() * total);
    let x = candidates[idx * 3];
    let y = candidates[idx * 3 + 1];
    let z = candidates[idx * 3 + 2];
    if (opts.radialCenter) {
      const dx = x - opts.radialCenter.x;
      const dz = z - opts.radialCenter.z;
      const dl = Math.hypot(dx, dz) || 1;
      const off = opts.radialOffset ?? 0.06;
      x += (dx / dl) * off * rng.range(0.7, 1.25);
      z += (dz / dl) * off * rng.range(0.7, 1.25);
    }
    y += opts.yOffset ?? rng.range(-0.06, 0.06);
    out.push(x, y, z);
  }
  return out;
}

/** モデルの中から指定マテリアルの頂点を使い、木の周囲をらせん状に巻く電飾の座標を作る */
export function makeSpiralLights(
  cx: number,
  cz: number,
  baseY: number,
  height: number,
  radiusAt: (t: number) => number,
  count: number,
  seed: number,
  turns = 7,
): number[] {
  const rng = createRng(seed);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.3) / count;
    const y = baseY + 0.35 + t * (height - 0.5) + rng.range(-0.05, 0.05);
    const a = t * turns * Math.PI * 2 + rng.range(-0.12, 0.12);
    const r = radiusAt(t) * rng.range(0.92, 1.08);
    out.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
  }
  return out;
}
