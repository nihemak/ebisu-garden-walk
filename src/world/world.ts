import * as THREE from 'three';
import { CollisionWorld } from './collision';
import { createWorldMaterials, createWorldTextures } from './materials';
import type { PointLightEntry, Updatable, WorldContext } from './context';
import { addPoints } from './helpers';
import { GardenProps } from './garden_common';
import { buildGardenApproach } from './garden_approach';
import { buildGardenPlaza } from './garden_plaza';
import { buildGardenFacilities } from './garden_facilities';
import { buildGardenStreet } from './garden_street';
import { buildGardenFinale } from './garden_finale';
import { createRng } from './rng';
import { mergeStaticMeshes } from './merge';
import { WIND_TIME, type HeroModels } from './models';

export type TimeOfDay = 'night' | 'dusk';

export interface World {
  scene: THREE.Scene;
  collision: CollisionWorld;
  updatables: Updatable[];
  setTimeOfDay(mode: TimeOfDay): void;
  getPointLightCount(): number;
  update(dt: number, elapsed: number): void;
  stats: {
    goldPoints: number;
    sparklePoints: number;
    redPoints: number;
    pointLights: number;
    updatables: number;
  };
}

const MAX_POINT_LIGHTS = 22; // R8: 屋外の映え位置の追加照明とロビー照明を両立するため 18 → 22

export function createWorld(scene: THREE.Scene, models: HeroModels): World {
  const tex = createWorldTextures();
  const mats = createWorldMaterials(tex);
  const collision = new CollisionWorld();
  const updatables: Updatable[] = [];
  const pointLights: PointLightEntry[] = [];
  const goldPoints: number[] = [];
  const sparklePoints: number[] = [];
  const redPoints: number[] = [];

  const addPointLight = (light: THREE.PointLight, night: number, dusk = night * 0.6): THREE.PointLight => {
    pointLights.push({ light, night, dusk });
    return light;
  };

  const ctx: WorldContext = {
    scene,
    collision,
    mats,
    tex,
    models,
    updatables,
    goldPoints,
    sparklePoints,
    redPoints,
    pointLights,
    addPointLight,
    addGold: (x, y, z) => goldPoints.push(x, y, z),
    addSparkle: (x, y, z) => sparklePoints.push(x, y, z),
    addRed: (x, y, z) => redPoints.push(x, y, z),
  };

  // ---------- シェーダースカイ ----------
  const skyUniforms = {
    topColor: { value: new THREE.Color('#040817') },
    horizonColor: { value: new THREE.Color('#16233c') },
    glowColor: { value: new THREE.Color('#40301f') },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        float t = smoothstep(-0.05, 0.62, h);
        vec3 col = mix(horizonColor, topColor, t);
        // 地平線の街明かり（西〜南方向に淡く）
        float glow = pow(max(0.0, 1.0 - abs(h) * 3.2), 3.0) * (0.35 + 0.65 * max(0.0, d.x * 0.4 - d.z * 0.6));
        col += glowColor * glow;
        // 天頂のわずかな青み
        col += vec3(0.01, 0.02, 0.05) * smoothstep(0.3, 1.0, h);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 16), skyMat);
  skyDome.name = 'sky-dome';
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 星（Points、夜のみ強く）
  const rngStars = createRng(9911);
  const starPositions: number[] = [];
  for (let i = 0; i < 900; i++) {
    const theta = rngStars.range(0, Math.PI * 2);
    const phi = rngStars.range(0.06, Math.PI * 0.46);
    const r = 1000;
    starPositions.push(Math.cos(theta) * Math.cos(phi) * r, Math.sin(phi) * r, Math.sin(theta) * Math.cos(phi) * r);
  }
  const starMat = new THREE.PointsMaterial({
    map: tex.dot,
    size: 1.9,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.85,
    color: '#d7e4ff',
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const stars = addPoints(scene, starPositions, starMat, 'stars');
  stars.frustumCulled = false;

  // 月（控えめな光の円盤）
  const moon = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.MeshBasicMaterial({ color: '#e6edf8', fog: false }));
  moon.position.set(-240, 360, -620);
  moon.name = 'moon';
  scene.add(moon);
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex.glow, color: '#cfe0ff', transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }),
  );
  moonHalo.scale.set(110, 110, 1);
  moonHalo.position.copy(moon.position);
  scene.add(moonHalo);

  // ---------- 基本ライト ----------
  // 夜でも「街全体が灯りに包まれている」明るさにするため、半球光と月明かりを底上げする
  const hemi = new THREE.HemisphereLight('#93a9d6', '#4d3a2a', 1.28);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight('#b9cdff', 0.82);
  moonLight.position.set(-180, 320, 240);
  scene.add(moonLight);
  // 弱いながら全体を底上げする環境光（館内・路地のつぶれを防ぐ）
  const ambient = new THREE.AmbientLight('#9fb2d4', 0.34);
  scene.add(ambient);

  // ---------- ワールド構築（R3: ガーデンプレイス直行。駅・アトレ・スカイウォークは休止） ----------
  const props = new GardenProps(ctx);
  buildGardenApproach(ctx, props);
  buildGardenPlaza(ctx, props);
  buildGardenFacilities(ctx, props);
  buildGardenStreet(ctx, props);
  buildGardenFinale(ctx, props);
  props.flush(scene);

  // ---------- 静的なメッシュをマテリアル単位で統合し、ドローコールを削減 ----------
  mergeStaticMeshes(scene);

  // ---------- R8.8: 時間帯で環境マップ（夜／夕方）を切り替える対象を集める ----------
  const envMaterials: { envMap: THREE.Texture | null; needsUpdate: boolean }[] = [];
  const envShaders: THREE.ShaderMaterial[] = [];
  {
    const seen = new Set<THREE.Material>();
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const raw = obj.material;
      const list = Array.isArray(raw) ? raw : [raw];
      for (const mat of list) {
        if (!mat || seen.has(mat)) continue;
        seen.add(mat);
        if (mat instanceof THREE.ShaderMaterial) {
          const uEnv = mat.uniforms?.uEnv as { value?: THREE.Texture } | undefined;
          if (uEnv && uEnv.value === tex.nightEnv) envShaders.push(mat);
        } else {
          const maybe = mat as THREE.Material & { envMap?: THREE.Texture | null };
          if (maybe.envMap === tex.nightEnv) envMaterials.push(maybe as { envMap: THREE.Texture | null; needsUpdate: boolean });
        }
      }
    });
  }
  let currentEnvMode: TimeOfDay | null = null;

  // ---------- 点光源の数を予算内に絞る（上位のみ有効化） ----------
  pointLights.sort((a, b) => Math.max(b.night, b.dusk) - Math.max(a.night, a.dusk));
  const activeLights = pointLights.slice(0, MAX_POINT_LIGHTS);
  for (const p of pointLights) {
    if (!activeLights.includes(p)) {
      p.light.intensity = 0;
      p.light.visible = false;
      if (p.light.parent) p.light.parent.remove(p.light);
    }
  }

  // ---------- イルミネーション（Points 一括描画） ----------
  const makeGlowMat = (color: string, size: number, boost: number): THREE.PointsMaterial => {
    const mat = new THREE.PointsMaterial({
      map: tex.glow,
      size,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color,
      toneMapped: false,
    });
    // HDR 値に持ち上げて選択的ブルームのしきい値（1.0）を確実に超えさせる
    mat.color.multiplyScalar(boost);
    return mat;
  };
  const goldMat = makeGlowMat('#ffc56b', 0.28, 1.28);
  const sparkleMat = makeGlowMat('#fff2d2', 0.4, 2.05);
  const redMat = makeGlowMat('#ff6a4a', 0.38, 2.0);
  const goldCloud = addPoints(scene, goldPoints, goldMat, 'illumination-gold');
  const sparkleCloud = addPoints(scene, sparklePoints, sparkleMat, 'illumination-sparkle');
  const redCloud = addPoints(scene, redPoints, redMat, 'illumination-red');
  for (const p of [goldCloud, sparkleCloud, redCloud]) {
    p.frustumCulled = false;
    p.renderOrder = 2;
  }

  // 光の粒の控えめな瞬き
  updatables.push({
    update(_dt, elapsed) {
      goldMat.opacity = 0.86 + 0.1 * Math.sin(elapsed * 1.7);
      sparkleMat.opacity = 0.8 + 0.16 * Math.sin(elapsed * 2.4 + 0.8);
      redMat.opacity = 0.8 + 0.14 * Math.sin(elapsed * 1.1 + 1.7);
    },
  });

  // ---------- フォグ・背景 ----------
  const backgroundColor = new THREE.Color('#0b1732');
  scene.background = backgroundColor;
  // 霧は薄めにして、夜でも建物のファサードや窓明かりがくっきり見えるようにする
  const fog = new THREE.FogExp2('#152440', 0.00095);
  scene.fog = fog;

  function setTimeOfDay(mode: TimeOfDay): void {
    if (currentEnvMode !== mode) {
      const env = mode === 'dusk' ? tex.duskEnv : tex.nightEnv;
      for (const mat of envMaterials) {
        mat.envMap = env;
        mat.needsUpdate = true;
      }
      for (const mat of envShaders) {
        const uEnv = mat.uniforms?.uEnv as { value?: THREE.Texture } | undefined;
        if (uEnv) uEnv.value = env;
      }
      currentEnvMode = mode;
    }
    if (mode === 'dusk') {
      skyUniforms.topColor.value.set('#243a66');
      skyUniforms.horizonColor.value.set('#e89a62');
      skyUniforms.glowColor.value.set('#ffc07a');
      fog.color.set('#5a3e48');
      fog.density = 0.0009;
      hemi.color.set('#cfd8ef');
      hemi.groundColor.set('#7d5638');
      hemi.intensity = 1.45;
      ambient.color.set('#e6c8b0');
      ambient.intensity = 0.32;
      moonLight.color.set('#ffc58e');
      moonLight.intensity = 1.35;
      moonLight.position.set(-260, 120, 200);
      starMat.opacity = 0.08;
      stars.visible = false;
      moon.visible = false;
      moonHalo.visible = false;
      backgroundColor.set('#342a48');
      goldMat.opacity = 0.65;
      sparkleMat.opacity = 0.55;
      for (const p of activeLights) p.light.intensity = p.dusk;
    } else {
      skyUniforms.topColor.value.set('#0c1836');
      skyUniforms.horizonColor.value.set('#2a4272');
      skyUniforms.glowColor.value.set('#6a5238');
      fog.color.set('#152440');
      fog.density = 0.00095;
      hemi.color.set('#9cb0dc');
      hemi.groundColor.set('#503c2b');
      hemi.intensity = 1.24;
      ambient.color.set('#a3b6d8');
      ambient.intensity = 0.34;
      moonLight.color.set('#bfd2ff');
      moonLight.intensity = 0.85;
      moonLight.position.set(-180, 320, 240);
      stars.visible = true;
      starMat.opacity = 0.85;
      moon.visible = true;
      moonHalo.visible = true;
      backgroundColor.set('#0b1732');
      for (const p of activeLights) p.light.intensity = p.night;
    }
  }
  setTimeOfDay('night');

  return {
    scene,
    collision,
    updatables,
    setTimeOfDay,
    getPointLightCount: () => activeLights.length,
    update(dt, elapsed) {
      WIND_TIME.value = elapsed;
      for (const u of updatables) u.update(dt, elapsed);
    },
    stats: {
      goldPoints: goldPoints.length / 3,
      sparklePoints: sparklePoints.length / 3,
      redPoints: redPoints.length / 3,
      pointLights: activeLights.length,
      updatables: updatables.length,
    },
  };
}
