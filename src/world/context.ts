import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import type { WorldTextures } from './materials';

export interface Updatable {
  update(dt: number, elapsed: number): void;
}

export interface PointLightEntry {
  light: THREE.PointLight;
  night: number;
  dusk: number;
}

export interface WorldContext {
  scene: THREE.Scene;
  collision: CollisionWorld;
  mats: Record<string, THREE.Material>;
  tex: WorldTextures;
  updatables: Updatable[];
  /** 金色のイルミネーション（Points で一括描画） */
  goldPoints: number[];
  /** 白〜淡金のきらめき（Points で一括描画） */
  sparklePoints: number[];
  /** 赤系のアクセント（ツリーのオーナメントや赤い灯り） */
  redPoints: number[];
  pointLights: PointLightEntry[];
  /** 動く歩道ベルトのテクスチャスクロール */
  beltMaterials: { material: THREE.MeshStandardMaterial; speed: number; scale: number }[];
  addPointLight(light: THREE.PointLight, night: number, dusk?: number): THREE.PointLight;
  addGold(x: number, y: number, z: number): void;
  addSparkle(x: number, y: number, z: number): void;
  addRed(x: number, y: number, z: number): void;
}
