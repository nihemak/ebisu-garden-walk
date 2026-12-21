import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createRng } from './rng';
import { makeFirCardTexture, makePlatanusCardTexture, makeShrubCardTexture } from './textures';
import coniferUrl from '../assets/models/conifer_tree.glb?url';
import coniferLowUrl from '../assets/models/conifer_tree_low.glb?url';
import platanusUrl from '../assets/models/platanus_gold.glb?url';
import platanusLowUrl from '../assets/models/platanus_gold_low.glb?url';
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
  coniferLow: ModelAsset;
  platanus: ModelAsset;
  platanusLow: ModelAsset;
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
  /** 葉カード用テクスチャ（透過 + アルファテスト + 両面） */
  mapKey?: 'fir' | 'platanus' | 'shrub';
  alphaTest?: number;
  wind?: boolean;
}

interface CardTextures {
  fir: THREE.CanvasTexture;
  platanus: THREE.CanvasTexture;
  shrub: THREE.CanvasTexture;
}

/** 葉の揺れ用の共有ユニフォーム（world.update が毎フレーム更新する） */
export const WIND_TIME = { value: 0 };

/** Blender で付けたマテリアル名ごとに、夜のシーン向けの質感・発光を調整する */
const MATERIAL_TUNES: Record<string, MaterialTune> = {
  bark: { color: '#4a3625', roughness: 0.94, metalness: 0.0, emissive: '#150d06', emissiveIntensity: 0.2 },
  fir_dark: { color: '#1f3d26', roughness: 0.92, metalness: 0.0, emissive: '#0a1c11', emissiveIntensity: 0.24 },
  fir_light: { color: '#376032', roughness: 0.9, metalness: 0.0, emissive: '#142b16', emissiveIntensity: 0.34 },
  leaves_gold: { color: '#8a580f', roughness: 0.8, metalness: 0.02, emissive: '#3a2006', emissiveIntensity: 0.14 },
  leaves_amber: { color: '#a26c18', roughness: 0.8, metalness: 0.02, emissive: '#462909', emissiveIntensity: 0.16 },
  leaves_deep: { color: '#3d2a0a', roughness: 0.88, metalness: 0.0, emissive: '#150c02', emissiveIntensity: 0.08 },
  // R5: 葉カード（透過テクスチャ + アルファテスト）
  // R8.7 試作B: 1024px の針葉カードに合わせ、深い緑〜若枝の明るい緑のコントラストを出す
  fir_card_dark: { color: '#526f50', roughness: 0.86, metalness: 0.0, emissive: '#08170c', emissiveIntensity: 0.14, mapKey: 'fir', alphaTest: 0.34, wind: true },
  fir_card_light: { color: '#90a67e', roughness: 0.82, metalness: 0.0, emissive: '#102014', emissiveIntensity: 0.17, mapKey: 'fir', alphaTest: 0.34, wind: true },
  leaf_card_gold: { color: '#e6c27a', roughness: 0.82, metalness: 0.0, emissive: '#3f2408', emissiveIntensity: 0.22, mapKey: 'platanus', alphaTest: 0.4, wind: true },
  leaf_card_amber: { color: '#f0d49c', roughness: 0.8, metalness: 0.0, emissive: '#4a2d0c', emissiveIntensity: 0.26, mapKey: 'platanus', alphaTest: 0.4, wind: true },
  leaf_card_deep: { color: '#8c7652', roughness: 0.86, metalness: 0.0, emissive: '#231607', emissiveIntensity: 0.14, mapKey: 'platanus', alphaTest: 0.4, wind: true },
  plant_card_dark: { color: '#9eb098', roughness: 0.88, metalness: 0.0, emissive: '#0c1d10', emissiveIntensity: 0.28, mapKey: 'shrub', alphaTest: 0.38, wind: true },
  plant_card_light: { color: '#e4efdc', roughness: 0.86, metalness: 0.0, emissive: '#162b18', emissiveIntensity: 0.34, mapKey: 'shrub', alphaTest: 0.38, wind: true },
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

function applyWind(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND_TIME;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float wphase = position.x * 0.37 + position.z * 0.29 + position.y * 0.45;
      float wsway = sin(uWindTime * 1.3 + wphase) * 0.032 + sin(uWindTime * 2.1 + wphase * 1.7) * 0.014;
      transformed.x += wsway;
      transformed.z += wsway * 0.6;
      transformed.y += sin(uWindTime * 1.7 + wphase * 1.3) * 0.016;`,
    );
  };
  mat.customProgramCacheKey = () => 'leaf-wind-v1';
}

function tuneMaterial(mat: THREE.MeshStandardMaterial, cards: CardTextures): void {
  const tune = MATERIAL_TUNES[mat.name];
  if (!tune) return;
  if (tune.color) mat.color.set(tune.color);
  if (tune.roughness !== undefined) mat.roughness = tune.roughness;
  if (tune.metalness !== undefined) mat.metalness = tune.metalness;
  if (tune.emissive) mat.emissive.set(tune.emissive);
  if (tune.emissiveIntensity !== undefined) mat.emissiveIntensity = tune.emissiveIntensity;
  if (tune.mapKey) {
    mat.map = cards[tune.mapKey];
    mat.transparent = false;
    mat.alphaTest = tune.alphaTest ?? 0.4;
    mat.depthWrite = true;
    mat.side = THREE.DoubleSide;
  } else {
    mat.side = THREE.FrontSide;
  }
  if (tune.wind) applyWind(mat);
  mat.needsUpdate = true;
}

async function loadAsset(url: string, label: string, cards: CardTextures): Promise<ModelAsset> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  const parts: ModelPart[] = [];
  gltf.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rawMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const mat = rawMat as THREE.MeshStandardMaterial;
    if (!mat || !('isMeshStandardMaterial' in mat)) return;
    tuneMaterial(mat, cards);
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
  const cards: CardTextures = {
    fir: makeFirCardTexture(),
    platanus: makePlatanusCardTexture(),
    shrub: makeShrubCardTexture(),
  };
  const [conifer, coniferLow, platanus, platanusLow, bench, lamp, pottedPlant, filigree] = await Promise.all([
    loadAsset(coniferUrl, 'conifer_tree', cards),
    loadAsset(coniferLowUrl, 'conifer_tree_low', cards),
    loadAsset(platanusUrl, 'platanus_gold', cards),
    loadAsset(platanusLowUrl, 'platanus_gold_low', cards),
    loadAsset(benchUrl, 'bench', cards),
    loadAsset(lampUrl, 'lamp_post', cards),
    loadAsset(pottedPlantUrl, 'potted_plant', cards),
    loadAsset(filigreeUrl, 'chandelier_filigree', cards),
  ]);
  return { conifer, coniferLow, platanus, platanusLow, bench, lamp, pottedPlant, filigree };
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
  opts: {
    radialCenter?: { x: number; z: number };
    radialOffset?: number;
    yOffset?: number;
    minY?: number;
    maxY?: number;
    /** 葉カードの透過部分（四隅）を避けるため、UV の楕円内だけをサンプリングする */
    uvEllipse?: boolean;
  } = {},
): number[] {
  const mat4 = makeMatrix(transform);
  const triPos: number[] = [];
  const triUv: number[] = [];
  const cum: number[] = [];
  let totalArea = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (const part of asset.parts) {
    if (!materialNames.includes(part.material.name)) continue;
    const pos = part.geometry.getAttribute('position');
    if (!pos) continue;
    const uv = part.geometry.getAttribute('uv');
    const idx = part.geometry.getIndex();
    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let t = 0; t < triCount; t++) {
      const ia = idx ? idx.getX(t * 3) : t * 3;
      const ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(mat4);
      b.fromBufferAttribute(pos, ib).applyMatrix4(mat4);
      c.fromBufferAttribute(pos, ic).applyMatrix4(mat4);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      const area = ab.cross(ac).length() * 0.5;
      if (!(area > 1e-9)) continue;
      triPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      if (uv) {
        triUv.push(uv.getX(ia), uv.getY(ia), uv.getX(ib), uv.getY(ib), uv.getX(ic), uv.getY(ic));
      } else {
        triUv.push(0, 0, 1, 0, 0.5, 1);
      }
      totalArea += area;
      cum.push(totalArea);
    }
  }
  const triN = cum.length;
  const out: number[] = [];
  if (triN === 0) return out;
  const rng = createRng(seed);
  const target = Math.max(1, count);
  let attempts = 0;
  const maxAttempts = target * 12;
  while (out.length < target * 3 && attempts < maxAttempts) {
    attempts++;
    const r = rng.next() * totalArea;
    // binary search cum
    let lo = 0;
    let hi = triN - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const ti = lo;
    const u1 = rng.next();
    const u2 = rng.next();
    const s1 = Math.sqrt(u1);
    const w0 = 1 - s1;
    const w1 = s1 * u2;
    const w2 = s1 * (1 - u2);
    const p = ti * 9;
    const x = triPos[p] * w0 + triPos[p + 3] * w1 + triPos[p + 6] * w2;
    const y = triPos[p + 1] * w0 + triPos[p + 4] * w1 + triPos[p + 7] * w2;
    const z = triPos[p + 2] * w0 + triPos[p + 5] * w1 + triPos[p + 8] * w2;
    if (opts.uvEllipse) {
      const q = ti * 6;
      const uu = triUv[q] * w0 + triUv[q + 2] * w1 + triUv[q + 4] * w2;
      const vv = triUv[q + 1] * w0 + triUv[q + 3] * w1 + triUv[q + 5] * w2;
      const dx = (uu - 0.5) / 0.44;
      const dy = (vv - 0.5) / 0.46;
      if (dx * dx + dy * dy > 1) continue;
    }
    if (opts.minY !== undefined && y < opts.minY) continue;
    if (opts.maxY !== undefined && y > opts.maxY) continue;
    let ox = x;
    let oz = z;
    if (opts.radialCenter) {
      const dx = x - opts.radialCenter.x;
      const dz = z - opts.radialCenter.z;
      const dl = Math.hypot(dx, dz) || 1;
      const off = opts.radialOffset ?? 0.06;
      ox += (dx / dl) * off * rng.range(0.7, 1.25);
      oz += (dz / dl) * off * rng.range(0.7, 1.25);
    }
    out.push(ox, y + (opts.yOffset ?? 0) + rng.range(-0.035, 0.035), oz);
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
