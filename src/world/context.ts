import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import type { WorldTextures } from './materials';
import type { HeroModels } from './models';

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
  /** Blender で生成した GLB ヒーローアセット（植物・小物・フィリグリー） */
  models: HeroModels;
  updatables: Updatable[];
  /** 金色のイルミネーション（Points で一括描画） */
  goldPoints: number[];
  /** 白〜淡金のきらめき（Points で一括描画） */
  sparklePoints: number[];
  /** 赤系のアクセント（ツリーのオーナメントや赤い灯り） */
  redPoints: number[];
  pointLights: PointLightEntry[];
  addPointLight(light: THREE.PointLight, night: number, dusk?: number): THREE.PointLight;
  addGold(x: number, y: number, z: number): void;
  addSparkle(x: number, y: number, z: number): void;
  addRed(x: number, y: number, z: number): void;
}
