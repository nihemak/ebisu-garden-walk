import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, addSign, addWallRibbon, type InstanceItem } from './helpers';
import {
  B1_Y,
  CENTER,
  CENTER_COURT,
  CENTER_OPENING_HOLE,
  CENTER_SE_STAIRS,
  GARDEN_PRECINCT,
  GARDEN_Y,
  RAMP,
  SLOPE_EDGE_LAT,
  SLOPE_HALF_W,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign, createPlaneMat } from './garden_common';
import { addChordBox, addLightPool, addLitWindows, sharedMat, sharedSnowMat } from './garden_util';
import { addModelInstances, sampleAssetVertices, type ModelTransform } from './models';
import { createRng } from './rng';

const G = GARDEN_Y;
const B1 = B1_Y;
const SPRING = G + 4.7; // 大屋根のスプリングライン（B1 から約 9.5m 上）
const VAULT_RISE = 9.2;
const HALF_W = 16.25;
const slopeYawPlaza = -Math.PI / 4; // ローカル X を軸（南東）、ローカル Z を南西へ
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

/**
 * R8.6: 大屋根用のガラスシェーダー。
 * 透明な青緑のガラス本体に、フレネル反射・夜の街の映り込み・汚れ・雨筋・霜・弱いスペキュラを重ねる。
 * premultipliedAlpha で「背景を trans の割合で透過しつつ、反射は加算する」ガラスの見え方にする。
 */
function createVaultGlassMaterial(
  env: THREE.Texture,
  map: THREE.Texture,
  tint: string,
  reflect = 1.0,
  opacity = 0.3,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uEnv: { value: env },
      uTint: { value: new THREE.Color(tint) },
      uReflect: { value: reflect },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    premultipliedAlpha: true,
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform sampler2D uEnv;
      uniform vec3 uTint;
      uniform float uReflect;
      uniform float uOpacity;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      const float PI = 3.14159265359;
      vec2 equirectUv(vec3 dir) {
        float u = atan(dir.z, dir.x) / (2.0 * PI) + 0.5;
        float v = asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5;
        return vec2(u, v);
      }
      // 反射をわずかにぼかす（ガラスの粗さ・油膜・雨筋の広がりを表現）
      vec3 sampleEnv(vec3 dir) {
        vec2 uv = equirectUv(dir);
        vec3 c = texture2D(uEnv, uv).rgb * 0.4;
        c += texture2D(uEnv, uv + vec2(0.010, 0.004)).rgb * 0.15;
        c += texture2D(uEnv, uv + vec2(-0.010, 0.004)).rgb * 0.15;
        c += texture2D(uEnv, uv + vec2(0.004, -0.010)).rgb * 0.15;
        c += texture2D(uEnv, uv + vec2(-0.004, -0.010)).rgb * 0.15;
        return c;
      }
      void main() {
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 dirtTex = texture2D(uMap, vUv).rgb;
        float lum = dot(dirtTex, vec3(0.299, 0.587, 0.114));
        float dirt = clamp(1.0 - lum, 0.0, 1.0);
        float frost = smoothstep(0.86, 0.98, lum);
        // ガラスの微妙な反り・雨筋で映り込みを少し揺らす
        float rip = sin(vUv.x * 43.0 + vUv.y * 17.0) * 0.006 + sin(vUv.x * 19.0 - vUv.y * 31.0) * 0.004;
        vec3 n2 = normalize(N + vec3(rip, rip * 0.6, rip * 0.3));
        vec3 R = reflect(-V, n2);
        R.y = max(R.y, 0.06);
        vec3 env = sampleEnv(R);
        float cosT = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.035 + 0.965 * pow(1.0 - cosT, 5.0);
        // 上空ほど明るい青空が透けるよう、ガラス本体の色に高さ方向のグラデーションを付ける
        float skyT = clamp((vWorldPos.y - 18.5) / 11.0, 0.0, 1.0);
        vec3 body = uTint * mix(0.7, 1.16, lum) * mix(0.84, 1.2, skyT);
        float trans = clamp(uOpacity + dirt * 0.08 + fres * 0.1, 0.16, 0.86);
        vec3 refl = env * (0.28 + 0.62 * fres) * mix(1.0, 0.84, dirt) * uReflect;
        refl += vec3(0.16, 0.22, 0.28) * frost * 0.5;
        // 空の青をうっすら乗せる（街の窓の映り込みに頼らない透明感）
        refl += vec3(0.1, 0.19, 0.27) * (0.22 + 0.4 * skyT) * (0.35 + 0.65 * fres);
        vec3 H = normalize(V + normalize(vec3(-0.35, 0.85, 0.38)));
        refl += vec3(0.52, 0.64, 0.82) * pow(max(dot(n2, H), 0.0), 160.0) * 0.32;
        vec3 col = body * trans + refl;
        gl_FragColor = vec4(col, trans);
      }
    `,
  });
}

/** Zone F3: ガーデンプレイス全体の舗装（坂道・センター広場の開口部付き）とセンター広場 B1・大屋根・シャンデリア */
export function buildGardenPlaza(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(4404);
  // R5: センター広場 B1 の壁に石積みのテクスチャを付け、単調なクリーム色の面をなくす
  const courtStoneTex = tex.stoneBlock.clone();
  courtStoneTex.wrapS = THREE.RepeatWrapping;
  courtStoneTex.wrapT = THREE.RepeatWrapping;
  courtStoneTex.repeat.set(1, 1);
  courtStoneTex.needsUpdate = true;
  const courtWallMat = new THREE.MeshStandardMaterial({
    map: courtStoneTex,
    color: '#c98d7f',
    roughness: 0.86,
    emissive: '#3a211c',
    emissiveIntensity: 0.26,
    side: THREE.DoubleSide,
  });
  const courtUpperWallMat = new THREE.MeshStandardMaterial({
    map: courtStoneTex,
    color: '#d4a496',
    roughness: 0.84,
    emissive: '#3a2420',
    emissiveIntensity: 0.22,
    side: THREE.DoubleSide,
  });
  // R8.18: ローズ／ピンク石の柱・ロッジア・緑の日除け・市松床の素材
  const courtRoseTex = tex.stoneBlock.clone();
  courtRoseTex.wrapS = THREE.RepeatWrapping;
  courtRoseTex.wrapT = THREE.RepeatWrapping;
  courtRoseTex.repeat.set(2.0, 7.0);
  courtRoseTex.needsUpdate = true;
  const courtPinkColumnMat = sharedMat('courtPinkColumn', () =>
    new THREE.MeshStandardMaterial({
      map: courtRoseTex,
      color: '#d39285',
      roughness: 0.62,
      metalness: 0.04,
      emissive: '#3d201c',
      emissiveIntensity: 0.34,
      envMap: tex.nightEnv,
      envMapIntensity: 0.18,
    }),
  ) as THREE.Material;
  const courtLoggiaStoneMat = sharedMat('courtLoggiaStone', () => {
    const t = tex.stoneBlock.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.4, 1.4);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({
      map: t,
      color: '#dcb4a4',
      roughness: 0.78,
      metalness: 0.03,
      emissive: '#3e2a22',
      emissiveIntensity: 0.28,
    });
  }) as THREE.Material;
  const courtAwningMat = sharedMat('courtGreenAwning', () =>
    new THREE.MeshStandardMaterial({
      color: '#1f5a4a',
      roughness: 0.58,
      metalness: 0.08,
      emissive: '#0b2a22',
      emissiveIntensity: 0.5,
      side: THREE.DoubleSide,
    }),
  ) as THREE.Material;
  const courtLoggiaGlassMat = sharedMat('courtLoggiaGlass', () =>
    new THREE.MeshStandardMaterial({
      color: '#b4d7e6',
      roughness: 0.08,
      metalness: 0.28,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMap: tex.nightEnv,
      envMapIntensity: 0.75,
    }),
  ) as THREE.Material;
  const courtCheckerMat = sharedMat('courtCheckerFloor', () =>
    new THREE.MeshStandardMaterial({
      map: tex.checkerTile,
      color: '#f4f1ea',
      roughness: 0.46,
      metalness: 0.1,
      emissive: '#2e2a24',
      emissiveIntensity: 0.26,
      envMap: tex.nightEnv,
      envMapIntensity: 0.25,
    }),
  ) as THREE.Material;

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
      color: '#c6ad95',
      roughness: 0.62,
      metalness: 0.05,
      emissive: '#2a1b13',
      emissiveIntensity: 0.2,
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
    const floorNormal = tex.stonePavingNormal.clone();
    floorNormal.wrapS = THREE.RepeatWrapping;
    floorNormal.wrapT = THREE.RepeatWrapping;
    floorNormal.repeat.set(0.42, 0.42);
    floorNormal.needsUpdate = true;
    const floorRough = tex.stonePavingRoughness.clone();
    floorRough.wrapS = THREE.RepeatWrapping;
    floorRough.wrapT = THREE.RepeatWrapping;
    floorRough.repeat.set(0.42, 0.42);
    floorRough.needsUpdate = true;
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      normalMap: floorNormal,
      roughnessMap: floorRough,
      color: '#d2ad97',
      roughness: 1.0,
      metalness: 0.08,
      normalScale: new THREE.Vector2(0.72, 0.72),
      envMap: tex.nightEnv,
      envMapIntensity: 0.5,
      emissive: '#4a2e24',
      emissiveIntensity: 0.13,
    });
    const floor = new THREE.Mesh(geo, floorMat);
    floor.position.y = B1 + 0.02;
    floor.name = 'center-court-floor';
    scene.add(floor);
    // R6: シャンデリア中心の 2 段の円形台座と真鍮のリング
    const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.0, 0.12, 48), courtLoggiaStoneMat);
    dais1.position.set(CENTER.cx, B1 + 0.08, CENTER.cz);
    dais1.name = 'chandelier-dais-lower';
    scene.add(dais1);
    const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.42, 0.12, 48), courtLoggiaStoneMat);
    dais2.position.set(CENTER.cx, B1 + 0.2, CENTER.cz);
    dais2.name = 'chandelier-dais-upper';
    scene.add(dais2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.36, 4.5, 48), mats.glowGold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(CENTER.cx, B1 + 0.265, CENTER.cz);
    scene.add(ring);
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(5.05, 5.25, 64), mats.glowGold);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.set(CENTER.cx, B1 + 0.035, CENTER.cz);
    outerRing.name = 'chandelier-dais-floor-ring';
    scene.add(outerRing);
    const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.0, 0.04, 40), new THREE.MeshStandardMaterial({ color: '#2f3b3a', roughness: 0.3, metalness: 0.35, emissive: '#1d2a29', emissiveIntensity: 0.55 }));
    daisTop.position.set(CENTER.cx, B1 + 0.28, CENTER.cz);
    scene.add(daisTop);
    // 床の放射状の模様（真鍮の細いライン）
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      addBox(scene, { material: mats.metalBrass, cx: CENTER.cx + Math.cos(a) * 9.2, cz: CENTER.cz + Math.sin(a) * 9.2, sx: 8.2, sy: 0.02, sz: 0.08, y0: B1 + 0.05, y1: B1 + 0.07, rotY: -a, name: 'court-inlay-line' });
    }
    // R5: 床の同心リングと外側の縁取り（象嵌の密度を上げる）
    for (const [rIn, rOut, c] of [[7.35, 7.5, '#b08a4a'], [11.9, 12.05, '#b08a4a'], [15.4, 15.55, '#b77c6f']] as [number, number, string][]) {
      const ringMat = sharedMat('courtFloorRing:' + c, () =>
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.65, emissive: c, emissiveIntensity: 0.25, side: THREE.DoubleSide }),
      ) as THREE.Material;
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 72), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(CENTER.cx, B1 + 0.06, CENTER.cz);
      ringMesh.name = 'court-floor-ring';
      scene.add(ringMesh);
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
  const arcadeValances: InstanceItem[] = [];
  const arcadePlanters: InstanceItem[] = [];
  const arcadeGreens: InstanceItem[] = [];
  const arcadeLamps: InstanceItem[] = [];
  const arcadeTables: InstanceItem[] = [];
  const arcadeGoods: InstanceItem[] = [];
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
      const shopKey = shopKeys[(startIdx + i) % shopKeys.length];
      const baseShopMat = mats[`shop_${shopKey}`] as THREE.MeshBasicMaterial;
      const mat = sharedMat(`courtShop:${shopKey}`, () => {
        const m = baseShopMat.clone();
        m.color.set('#ffe6d4');
        return m;
      }) as THREE.Material;
      const w = bay * 0.82;
      const beamRot = -Math.atan2(tz, tx);
      addPlane(scene, mat, w, height, px, baseY + height * 0.5, pz, rotY, 0, `court-shop-${i}`);
      // R8.18: 店先の上の深緑の日除け（参考の緑のオーニング）と垂れ飾り
      addBox(scene, { material: courtAwningMat, cx: a.x + tx * d + nx * 0.36, cz: a.z + tz * d + nz * 0.36, sx: w + 0.25, sy: 0.1, sz: 0.82, y0: baseY + height + 0.05, y1: baseY + height + 0.15, rotY: beamRot, name: 'court-shop-awning' });
      arcadeValances.push({ x: a.x + tx * d + nx * 0.76, y: baseY + height - 0.005, z: a.z + tz * d + nz * 0.76, sx: w + 0.18, sy: 0.15, sz: 0.05, rotY: beamRot });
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
      // R5: 店先のディスプレイテーブルと商品（1 軒おき。植栽プランターと交互に置く）
      if (i % 2 === 1) {
        const txp = a.x + tx * d + nx * 0.52;
        const tzp = a.z + tz * d + nz * 0.52;
        arcadeTables.push({ x: txp, y: baseY + 0.42, z: tzp, sx: w * 0.52, sy: 0.54, sz: 0.5, rotY: beamRot });
        const goodsColors = ['#b3382f', '#d4a545', '#3e7254', '#f0e2c4', '#8b3a3a', '#557a9c'];
        for (let k = 0; k < 5; k++) {
          const off = (k - 2) * w * 0.09;
          const isBottle = k % 2 === 0;
          arcadeGoods.push({
            x: txp + tx * off + nx * (k % 2 === 0 ? 0.04 : -0.04),
            y: baseY + 0.7 + (isBottle ? 0.16 : 0.12),
            z: tzp + tz * off + nz * (k % 2 === 0 ? 0.04 : -0.04),
            sx: isBottle ? 0.055 : 0.14,
            sy: isBottle ? 0.28 : 0.2,
            sz: isBottle ? 0.055 : 0.11,
            rotY: beamRot,
            color: goodsColors[(i + k) % goodsColors.length],
          });
        }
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
    // 下層の石の壁（石積みテクスチャ）
    addWallRibbon(scene, { material: courtWallMat, points: [COURT_W, COURT_S], offset: 0.12, height: SPRING - B1, y: () => B1, name: 'court-sw-wall' });
    // 上層の壁（窓の背景。落ち着いた石積み）
    addWallRibbon(scene, { material: courtUpperWallMat, points: [COURT_W, COURT_S], offset: 0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-sw-upper-wall' });
    addShopRow(COURT_W, COURT_S, nx, nz, 9, 0, B1 + 0.25, 3.9);
    // R5: 窓は室内の奥行きを描いたテクスチャに差し替え、窓ごとに表情を変える
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: B1 + 7.05, height: 2.5, count: 10, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowWarm2, mats.windowCool, mats.windowWarm2, mats.windowDim], margin: 1.3, offset: 0.16, aspect: 1.05, name: 'court-sw-upper-windows' });
    // 連続した発光の帯（階間のコーブ）と石のコーニス帯
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_W, COURT_S], offset: 0.26, height: 0.16, y: () => B1 + 4.58, name: 'court-sw-cornice-band' });
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_W, COURT_S], offset: 0.24, height: 0.18, y: () => SPRING - 0.82, name: 'court-sw-top-cornice' });
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: B1 + 4.42, height: 0.16, count: 18, material: mats.glowSoft, margin: 0.7, offset: 0.34, aspect: 99, name: 'court-sw-cove' });
    addLitWindows(scene, { a: COURT_W, b: COURT_S, nx, nz, y: SPRING - 0.45, height: 0.14, count: 18, material: mats.glowWarm, margin: 0.7, offset: 0.3, aspect: 99, name: 'court-sw-spring-light' });
  }
  // 北東側（センタープラザ側）: N → E、内側（南西）を向く
  {
    const nx = -qn.x;
    const nz = -qn.z;
    addWallRibbon(scene, { material: courtWallMat, points: [COURT_N, COURT_E], offset: -0.12, height: SPRING - B1, y: () => B1, name: 'court-ne-wall' });
    addWallRibbon(scene, { material: courtUpperWallMat, points: [COURT_N, COURT_E], offset: -0.05, height: SPRING - B1 - 4.6, y: () => B1 + 4.6, name: 'court-ne-upper-wall' });
    addShopRow(COURT_N, COURT_E, nx, nz, 9, 5, B1 + 0.25, 3.9);
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: B1 + 7.05, height: 2.5, count: 10, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowCool, mats.windowWarm, mats.windowDim, mats.windowWarm2], margin: 1.3, offset: 0.16, aspect: 1.05, name: 'court-ne-upper-windows' });
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_N, COURT_E], offset: -0.26, height: 0.16, y: () => B1 + 4.58, name: 'court-ne-cornice-band' });
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_N, COURT_E], offset: -0.24, height: 0.18, y: () => SPRING - 0.82, name: 'court-ne-top-cornice' });
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: B1 + 4.42, height: 0.16, count: 18, material: mats.glowSoft, margin: 0.7, offset: 0.34, aspect: 99, name: 'court-ne-cove' });
    addLitWindows(scene, { a: COURT_N, b: COURT_E, nx, nz, y: SPRING - 0.45, height: 0.14, count: 18, material: mats.glowWarm, margin: 0.7, offset: 0.3, aspect: 99, name: 'court-ne-spring-light' });
  }
  // R5: 南東端のスロープ開口の左右を石壁＋店先 2 軒ずつで塞ぐ（外の地面裏の青い空隙を解消）
  {
    const left = { x: M_SE.x - qn.x * 3.2, z: M_SE.z - qn.z * 3.2 };
    const right = { x: M_SE.x + qn.x * 3.2, z: M_SE.z + qn.z * 3.2 };
    const openingTop = B1 + 5.6;
    addWallRibbon(scene, { material: courtWallMat, points: [COURT_S, left], offset: 0, height: openingTop - B1, y: () => B1, name: 'court-se-end-wall-a' });
    addWallRibbon(scene, { material: courtWallMat, points: [right, COURT_E], offset: 0, height: openingTop - B1, y: () => B1, name: 'court-se-end-wall-b' });
    const t1 = norm(left.x - COURT_S.x, left.z - COURT_S.z);
    const n1 = { x: t1.z, z: -t1.x };
    addShopRow(COURT_S, left, n1.x, n1.z, 2, 3, B1 + 0.25, 3.9);
    const t2 = norm(COURT_E.x - right.x, COURT_E.z - right.z);
    const n2 = { x: t2.z, z: -t2.x };
    addShopRow(right, COURT_E, n2.x, n2.z, 2, 7, B1 + 0.25, 3.9);
    addWallRibbon(scene, { material: mats.creamStone, points: [COURT_S, left], offset: 0.24, height: 0.18, y: () => openingTop - 0.42, name: 'court-se-end-cornice-a' });
    addWallRibbon(scene, { material: mats.creamStone, points: [right, COURT_E], offset: 0.24, height: 0.18, y: () => openingTop - 0.42, name: 'court-se-end-cornice-b' });
    addLitWindows(scene, { a: COURT_S, b: left, nx: n1.x, nz: n1.z, y: B1 + 4.36, height: 0.14, count: 7, material: mats.glowSoft, margin: 0.5, offset: 0.3, aspect: 99, name: 'court-se-end-cove-a' });
    addLitWindows(scene, { a: right, b: COURT_E, nx: n2.x, nz: n2.z, y: B1 + 4.36, height: 0.14, count: 7, material: mats.glowSoft, margin: 0.5, offset: 0.3, aspect: 99, name: 'court-se-end-cove-b' });
  }

  // 店先の木枠・植栽・暖色ランプ（インスタンスでまとめて描画）
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, arcadeFrames, 'court-shop-frames');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), courtAwningMat, arcadeValances, 'court-shop-valances');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, arcadePlanters, 'court-shop-planters');
  addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, arcadeGreens, 'court-shop-greens');
  addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowWarm, arcadeLamps, 'court-shop-lamps');
  addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, arcadeTables, 'court-shop-display-tables');
  {
    const goodsMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48, metalness: 0.08 });
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 8), goodsMat, arcadeGoods, 'court-shop-goods');
  }
  // R5: 上階窓の間の壁に付けるスコーン灯（左右の壁に 5 灯ずつ）
  {
    const sconceArms: InstanceItem[] = [];
    const sconceGlobes: InstanceItem[] = [];
    for (const [a, b, nx, nz] of [
      [COURT_W, COURT_S, qn.x, qn.z],
      [COURT_N, COURT_E, -qn.x, -qn.z],
    ] as [Vec2, Vec2, number, number][]) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1e-6;
      const tx = dx / len;
      const tz = dz / len;
      const bay = (len - 2.6) / 10;
      for (let k = 1; k < 10; k += 2) {
        const d = 1.3 + bay * k;
        const px = a.x + tx * d + nx * 0.34;
        const pz = a.z + tz * d + nz * 0.34;
        sconceArms.push({ x: px - nx * 0.12, y: B1 + 5.25, z: pz - nz * 0.12, sx: 0.24, sy: 0.06, sz: 0.3, rotY: Math.atan2(-tz, tx) });
        sconceGlobes.push({ x: px + nx * 0.04, y: B1 + 5.25, z: pz + nz * 0.04, sx: 0.11, sy: 0.16, sz: 0.11 });
        ctx.addSparkle(px + nx * 0.06, B1 + 5.27, pz + nz * 0.06);
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, sconceArms, 'court-sconce-arms');
    addInstances(scene, new THREE.SphereGeometry(1, 8, 6), mats.glowWarm, sconceGlobes, 'court-sconce-globes');
  }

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

  // R8.18: 両サイドの店先の間に立つ、ローズ／ピンク石の丸柱（柱頭・台座はクリーム石）
  {
    const columns: InstanceItem[] = [];
    const pillarCaps: InstanceItem[] = [];
    const pillarBases: InstanceItem[] = [];
    const leftSE = { x: M_SE.x - qn.x * 3.2, z: M_SE.z - qn.z * 3.2 };
    const rightSE = { x: M_SE.x + qn.x * 3.2, z: M_SE.z + qn.z * 3.2 };
    const spanSpecs: [Vec2, Vec2, number, number, number][] = [
      [COURT_W, COURT_S, 9, SPRING - B1, SPRING],
      [COURT_N, COURT_E, 9, SPRING - B1, SPRING],
      [COURT_S, leftSE, 4, 5.6, B1 + 5.6],
      [rightSE, COURT_E, 4, 5.6, B1 + 5.6],
    ];
    for (const [a, b, segs, colH, colTop] of spanSpecs) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const sgn = -tz * (CENTER.cx - mx) + tx * (CENTER.cz - mz) >= 0 ? 1 : -1;
      const nx = -tz * sgn;
      const nz = tx * sgn;
      for (let k = 0; k <= segs; k++) {
        const d = Math.min(len - 0.5, Math.max(0.5, 1.25 + ((len - 2.5) / segs) * k));
        const px = a.x + tx * d + nx * 0.38;
        const pz = a.z + tz * d + nz * 0.38;
        columns.push({ x: px, y: B1 + colH / 2, z: pz, sx: 0.84, sy: colH, sz: 0.84 });
        pillarCaps.push({ x: px, y: colTop - 0.17, z: pz, sx: 1.04, sy: 0.32, sz: 1.04 });
        pillarCaps.push({ x: px, y: B1 + 4.56, z: pz, sx: 0.96, sy: 0.18, sz: 0.96 });
        pillarBases.push({ x: px, y: B1 + 0.17, z: pz, sx: 1.08, sy: 0.32, sz: 1.08 });
      }
    }
    addInstances(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 16), courtPinkColumnMat, columns, 'court-pilasters');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, pillarCaps, 'court-pilaster-caps');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.stoneDark, pillarBases, 'court-pilaster-bases');
  }

  // ============================================================
  // R8.18: 上階ロッジア（ローズ石の床・ガラス手すり・白い球状街灯）と黒白市松の床
  // ============================================================
  {
    const loggiaPosts: InstanceItem[] = [];
    const loggiaPostCaps: InstanceItem[] = [];
    const loggiaGlassItems: InstanceItem[] = [];
    const loggiaLampBases: InstanceItem[] = [];
    const loggiaLamps: InstanceItem[] = [];
    const loggiaCove: InstanceItem[] = [];
    const loggiaPlanters: InstanceItem[] = [];
    const loggiaGreens: InstanceItem[] = [];
    const loggiaSpans: [Vec2, Vec2, number, number][] = [
      [COURT_W, COURT_S, qn.x, qn.z],
      [COURT_N, COURT_E, -qn.x, -qn.z],
    ];
    for (const [a, b, nx, nz] of loggiaSpans) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const rot = -Math.atan2(tz, tx);
      // 床スラブ（壁から内側へ 1.24m 張り出す）とクリーム石の縁
      const slab = { x: mid.x + nx * 0.62, z: mid.z + nz * 0.62 };
      addBox(scene, { material: courtLoggiaStoneMat, cx: slab.x, cz: slab.z, sx: len, sz: 1.24, y0: G - 0.28, y1: G + 0.06, rotY: rot, name: 'court-loggia-slab' });
      const fascia = { x: mid.x + nx * 1.26, z: mid.z + nz * 1.26 };
      addBox(scene, { material: mats.creamStone, cx: fascia.x, cz: fascia.z, sx: len + 0.06, sz: 0.14, y0: G - 0.34, y1: G + 0.08, rotY: rot, name: 'court-loggia-fascia' });
      // 親柱・ガラス手すり・手摺
      const bayLen = (len - 2.3) / 9;
      const railOut = 1.14;
      const dAt = (k: number): number => 1.15 + bayLen * k;
      for (let k = 0; k <= 9; k++) {
        const d = dAt(k);
        const px = a.x + tx * d + nx * railOut;
        const pz = a.z + tz * d + nz * railOut;
        // ピンク石の丸柱（台座付き）＋クリーム石の柱頭（R8.39: 太い柱へ）
        loggiaPosts.push({ x: px, y: G + 0.64, z: pz, sx: 0.7, sy: 1.18, sz: 0.7 });
        loggiaPostCaps.push({ x: px, y: G + 0.07, z: pz, sx: 0.86, sy: 0.14, sz: 0.86 });
        loggiaPostCaps.push({ x: px, y: G + 1.28, z: pz, sx: 0.9, sy: 0.12, sz: 0.9 });
        // R8.39: すべての柱頭に白い球状街灯を載せ、柱間の真下に吊り下げ球灯を足す
        loggiaLampBases.push({ x: px, y: G + 1.47, z: pz, sx: 0.36, sy: 0.26, sz: 0.36, rotY: rot });
        loggiaLamps.push({ x: px, y: G + 1.8, z: pz, sx: 0.46, sy: 0.46, sz: 0.46 });
        ctx.addSparkle(px, G + 1.8, pz);
        if (k < 9) {
          const gc = { x: a.x + tx * (d + bayLen / 2) + nx * railOut, z: a.z + tz * (d + bayLen / 2) + nz * railOut };
          loggiaGlassItems.push({ x: gc.x, y: G + 0.66, z: gc.z, sx: bayLen - 0.56, sy: 0.95, sz: 0.035, rotY: rot });
          const hang = { x: a.x + tx * (d + bayLen / 2) + nx * 0.66, z: a.z + tz * (d + bayLen / 2) + nz * 0.66 };
          loggiaLamps.push({ x: hang.x, y: G - 0.62, z: hang.z, sx: 0.4, sy: 0.4, sz: 0.4 });
          if (k % 3 === 0) ctx.addSparkle(hang.x, G - 0.64, hang.z);
        }
      }
      const rail = { x: mid.x + nx * railOut, z: mid.z + nz * railOut };
      addBox(scene, { material: mats.metalDark, cx: rail.x, cz: rail.z, sx: len, sy: 0.07, sz: 0.08, y0: G + 1.15, y1: G + 1.22, rotY: rot, name: 'court-loggia-handrail' });
      addBox(scene, { material: mats.metalDark, cx: rail.x, cz: rail.z, sx: len, sy: 0.05, sz: 0.06, y0: G + 0.24, y1: G + 0.29, rotY: rot, name: 'court-loggia-lower-rail' });
      // R8.39: スラブのコーブ灯と、手すり内側のローズ石プランター（3 ベイおき）
      const coveC = { x: mid.x + nx * 0.66, z: mid.z + nz * 0.66 };
      loggiaCove.push({ x: coveC.x, y: G - 0.36, z: coveC.z, sx: len - 1.2, sy: 0.06, sz: 0.09, rotY: rot });
      for (const k of [1, 4, 7]) {
        const d = dAt(k) + bayLen / 2;
        const pc = { x: a.x + tx * d + nx * 0.86, z: a.z + tz * d + nz * 0.86 };
        loggiaPlanters.push({ x: pc.x, y: G + 0.23, z: pc.z, sx: bayLen * 0.58, sy: 0.34, sz: 0.36, rotY: rot });
        loggiaGreens.push({ x: pc.x, y: G + 0.55, z: pc.z, sx: bayLen * 0.52, sy: 0.32, sz: 0.42, rotY: rot });
        for (let q = -1; q <= 1; q++) {
          const gx = pc.x + tx * q * bayLen * 0.18;
          const gz = pc.z + tz * q * bayLen * 0.18;
          ctx.addGold(gx, G + 0.74, gz);
          if (q === 0) ctx.addSparkle(gx, G + 0.76, gz);
        }
      }
    }
    const loggiaBox = new THREE.BoxGeometry(1, 1, 1);
    addInstances(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 12), courtPinkColumnMat, loggiaPosts, 'court-loggia-posts');
    addInstances(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 12), mats.creamStone, loggiaPostCaps, 'court-loggia-post-caps');
    addInstances(scene, loggiaBox, courtLoggiaGlassMat, loggiaGlassItems, 'court-loggia-glass');
    addInstances(scene, loggiaBox, mats.metalDark, loggiaLampBases, 'court-loggia-lamp-bases');
    addInstances(scene, new THREE.SphereGeometry(0.5, 14, 10), mats.glowWhite, loggiaLamps, 'court-loggia-globes');
    addInstances(scene, loggiaBox, courtLoggiaStoneMat, loggiaPlanters, 'court-loggia-planters');
    addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, loggiaGreens, 'court-loggia-greens');
    addInstances(scene, loggiaBox, mats.glowWarm, loggiaCove, 'court-loggia-cove');

    // 黒白市松の床（北東側・南東寄り）。既存の床の上に薄く重ねるだけで当たり判定はない
    const nSW = { x: -axis.z, z: axis.x };
    const onCourt = (sAx: number, lat: number): { x: number; z: number } => ({
      x: CENTER.cx + axis.x * sAx + nSW.x * lat,
      z: CENTER.cz + axis.z * sAx + nSW.z * lat,
    });
    const checkerC = onCourt(14.8, -8.8);
    addBox(scene, { material: courtCheckerMat, cx: checkerC.x, cz: checkerC.z, sx: 8.7, sz: 5.8, y0: B1 + 0.035, y1: B1 + 0.055, rotY: slopeYawPlaza, name: 'court-checker-floor' });
    // 真鍮の細い縁取り
    for (const latOff of [-2.97, 2.97]) {
      const e = onCourt(14.8, -8.8 + latOff);
      addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 8.86, sy: 0.012, sz: 0.07, y0: B1 + 0.056, y1: B1 + 0.068, rotY: slopeYawPlaza, name: 'court-checker-trim' });
    }
    for (const sOff of [-4.42, 4.42]) {
      const e = onCourt(14.8 + sOff, -8.8);
      addBox(scene, { material: mats.metalBrass, cx: e.x, cz: e.z, sx: 5.96, sy: 0.012, sz: 0.07, y0: B1 + 0.056, y1: B1 + 0.068, rotY: slopeYawPlaza + Math.PI / 2, name: 'court-checker-trim' });
    }
  }

  // ============================================================
  // ガラスの大屋根（半楕円のバレルヴォールト）と鉄骨のリブ
  // ============================================================
  const archSegs = 24;
  const lenSegs = 14;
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
    // R8.41 (E-02): 青緑の色味と映り込みをわずかに明るく（夜空の暗さとのバランスは維持）
    const glassMat = createVaultGlassMaterial(tex.vaultSky, tex.vaultGlass, '#3a8794', 0.52, 0.46);
    const vault = new THREE.Mesh(geo, glassMat);
    vault.name = 'center-plaza-vault-glass';
    scene.add(vault);

    // R8.17: ガラスのすぐ外側に夜空の下地を敷き、背景のビル窓が屋根いっぱいに透けて見える
    // 「密閉トンネル」感をなくす（端の開口はふさがない）。
    {
      const skyPos: number[] = [];
      const skyUvs: number[] = [];
      const skyIdx: number[] = [];
      const skyRows = archSegs + 1;
      const skyLen = lenSegs + 2;
      for (let i = 0; i <= skyLen; i++) {
        const s = (i / skyLen) * vaultLen;
        for (let j = 0; j <= archSegs; j++) {
          const t = (-HALF_W + (j / archSegs) * HALF_W * 2) * 1.012;
          const y = archY(t) + 0.24;
          skyPos.push(M_NW.x + axis.x * s + qn.x * t, y, M_NW.z + axis.z * s + qn.z * t);
          skyUvs.push(s / vaultLen, j / archSegs);
        }
      }
      for (let i = 0; i < skyLen; i++) {
        for (let j = 0; j < archSegs; j++) {
          const a = i * skyRows + j;
          const b = a + 1;
          const c = a + skyRows;
          const d = c + 1;
          skyIdx.push(a, c, b, b, c, d);
        }
      }
      const skyGeo = new THREE.BufferGeometry();
      skyGeo.setAttribute('position', new THREE.Float32BufferAttribute(skyPos, 3));
      skyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(skyUvs, 2));
      skyGeo.setIndex(skyIdx);
      skyGeo.computeVertexNormals();
      const skyMat = new THREE.MeshBasicMaterial({ map: tex.vaultRoofSky, side: THREE.DoubleSide, fog: false });
      const skyLining = new THREE.Mesh(skyGeo, skyMat);
      skyLining.name = 'center-plaza-vault-sky-lining';
      scene.add(skyLining);
    }
  }
  // 鉄骨のリブ（アーチ）とパーリン（縦のつなぎ材）。R8.41 (E-02) で深緑を濃く、本数と断面を増やした
  const ribMat = new THREE.MeshStandardMaterial({ color: '#173f35', roughness: 0.38, metalness: 0.62, emissive: '#0c2b24', emissiveIntensity: 0.6 });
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
    const ribCount = 16;
    for (let i = 0; i < ribCount; i++) {
      const s = (i / (ribCount - 1)) * vaultLen;
      for (let j = 0; j < archSegs; j++) {
        const t0 = -HALF_W + (j / archSegs) * HALF_W * 2;
        const t1 = -HALF_W + ((j + 1) / archSegs) * HALF_W * 2;
        const y0 = archY(t0) + 0.18;
        const y1 = archY(t1) + 0.18;
        addChord(
          M_NW.x + axis.x * s + qn.x * t0, y0, M_NW.z + axis.z * s + qn.z * t0,
          M_NW.x + axis.x * s + qn.x * t1, y1, M_NW.z + axis.z * s + qn.z * t1,
          0.32, 0.42, 'center-vault-rib',
        );
      }
    }
    // 主リブの間に細い中間リブ（R8.41 で本数・断面を増やし、細かいガラス格子に寄せる）
    for (let i = 0; i < ribCount - 1; i++) {
      const s = ((i + 0.5) / (ribCount - 1)) * vaultLen;
      for (let j = 0; j < archSegs; j++) {
        const t0 = -HALF_W + (j / archSegs) * HALF_W * 2;
        const t1 = -HALF_W + ((j + 1) / archSegs) * HALF_W * 2;
        const y0 = archY(t0) + 0.15;
        const y1 = archY(t1) + 0.15;
        addChord(
          M_NW.x + axis.x * s + qn.x * t0, y0, M_NW.z + axis.z * s + qn.z * t0,
          M_NW.x + axis.x * s + qn.x * t1, y1, M_NW.z + axis.z * s + qn.z * t1,
          0.1, 0.14, 'center-vault-subrib',
        );
      }
    }
    // 縦のつなぎ材（パーリン）。R8.41 で主17本＋中間16本（約0.93m間隔）へ高密度化
    const mainPurlinFracs = Array.from({ length: 17 }, (_, i) => -0.92 + (1.84 * i) / 16);
    const thinPurlinFracs = Array.from({ length: 16 }, (_, i) => -0.92 + 0.0575 + (1.84 * i) / 15);
    for (const frac of mainPurlinFracs) {
      const t = frac * HALF_W;
      const y = archY(t) + 0.19;
      for (let i = 0; i < ribCount - 1; i++) {
        const s0 = (i / (ribCount - 1)) * vaultLen;
        const s1 = ((i + 1) / (ribCount - 1)) * vaultLen;
        addChord(
          M_NW.x + axis.x * s0 + qn.x * t, y, M_NW.z + axis.z * s0 + qn.z * t,
          M_NW.x + axis.x * s1 + qn.x * t, y, M_NW.z + axis.z * s1 + qn.z * t,
          0.24, 0.3, 'center-vault-purlin',
        );
      }
    }
    // 中間の細いパーリン（ガラス面の格子をさらに細かく）
    for (const frac of thinPurlinFracs) {
      const t = frac * HALF_W;
      const y = archY(t) + 0.13;
      for (let i = 0; i < ribCount - 1; i++) {
        const s0 = (i / (ribCount - 1)) * vaultLen;
        const s1 = ((i + 1) / (ribCount - 1)) * vaultLen;
        addChord(
          M_NW.x + axis.x * s0 + qn.x * t, y, M_NW.z + axis.z * s0 + qn.z * t,
          M_NW.x + axis.x * s1 + qn.x * t, y, M_NW.z + axis.z * s1 + qn.z * t,
          0.09, 0.12, 'center-vault-purlin-thin',
        );
      }
    }
    // R8.23: スプリングライン（両サイドの壁際）に沿う深緑の鉄骨トラス（弦材・垂直材・斜材）
    {
      const tEdge = HALF_W - 0.28;
      const yBot = SPRING + 0.22;
      const yTop = SPRING + 0.86;
      const P = (s: number, t: number, y: number): { x: number; y: number; z: number } => ({
        x: M_NW.x + axis.x * s + qn.x * t,
        y,
        z: M_NW.z + axis.z * s + qn.z * t,
      });
      for (const side of [-1, 1]) {
        const t = side * tEdge;
        for (let i = 0; i < ribCount - 1; i++) {
          const s0 = (i / (ribCount - 1)) * vaultLen;
          const s1 = ((i + 1) / (ribCount - 1)) * vaultLen;
          addChordBox(scene, P(s0, t, yBot), P(s1, t, yBot), 0.16, 0.2, ribMat, 'center-vault-edge-truss');
          addChordBox(scene, P(s0, t, yTop), P(s1, t, yTop), 0.16, 0.2, ribMat, 'center-vault-edge-truss');
          if (i % 2 === 0) addChordBox(scene, P(s0, t, yBot), P(s1, t, yTop), 0.09, 0.12, ribMat, 'center-vault-edge-truss');
          else addChordBox(scene, P(s0, t, yTop), P(s1, t, yBot), 0.09, 0.12, ribMat, 'center-vault-edge-truss');
        }
        for (let i = 0; i < ribCount; i++) {
          const s = (i / (ribCount - 1)) * vaultLen;
          addChordBox(scene, P(s, t, yBot), P(s, t, yTop), 0.11, 0.14, ribMat, 'center-vault-edge-truss');
        }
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
      for (let i = 0; i <= 48; i++) {
        const s = (i / 48) * vaultLen;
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
  const glassEndMat = createVaultGlassMaterial(tex.vaultSky, tex.vaultGlass, '#357f8c', 0.47, 0.43);
  const addEndRib = (center: Vec2): void => {
    const wdir = { x: qn.x, z: qn.z };
    const segGeo = new THREE.BoxGeometry(1, 0.34, 0.5);
    const fromX = new THREE.Vector3(1, 0, 0);
    const isNW = Math.abs(center.x - M_NW.x) < 0.01 && Math.abs(center.z - M_NW.z) < 0.01;
    const inward = isNW ? axis : { x: -axis.x, z: -axis.z };
    // R8.23: アーチ端を二重リブ＋横材のトラスにして、参考の立体的なアーチ口に寄せる
    for (const off of [0, 0.58]) {
      const cx = center.x + inward.x * off;
      const cz = center.z + inward.z * off;
      for (let j = 0; j < archSegs; j++) {
        const t0 = -HALF_W + (j / archSegs) * HALF_W * 2;
        const t1 = -HALF_W + ((j + 1) / archSegs) * HALF_W * 2;
        const y0 = archY(t0) + 0.08;
        const y1 = archY(t1) + 0.08;
        const x0 = cx + wdir.x * t0;
        const z0 = cz + wdir.z * t0;
        const x1 = cx + wdir.x * t1;
        const z1 = cz + wdir.z * t1;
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
    }
    for (let j = 0; j <= archSegs; j += 3) {
      const t = -HALF_W + (j / archSegs) * HALF_W * 2;
      const y = archY(t) + 0.08;
      const x0 = center.x + wdir.x * t;
      const z0 = center.z + wdir.z * t;
      addChordBox(scene, { x: x0, y, z: z0 }, { x: x0 + inward.x * 0.58, y, z: z0 + inward.z * 0.58 }, 0.12, 0.2, ribMat, 'center-vault-end-truss');
    }
  };
  const addEndWall = (center: Vec2, openHalf: number, openingBottom: number, openingTop: number): void => {
    const wdir = { x: qn.x, z: qn.z };
    const addPiece = (t0: number, t1: number, bottomAt: (t: number) => number): void => {
      const steps = archSegs;
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = t0 + ((t1 - t0) * i) / steps;
        const x = center.x + wdir.x * t;
        const z = center.z + wdir.z * t;
        const yb = bottomAt(t);
        const yt = archY(t);
        pos.push(x, yb, z, x, yt, z);
        const u = ((t + HALF_W) / (2 * HALF_W)) * 3;
        uvs.push(u, Math.max(0, Math.min(1, (yb - SPRING) / VAULT_RISE)), u, Math.max(0, Math.min(1, (yt - SPRING) / VAULT_RISE)));
      }
      for (let i = 0; i < steps; i++) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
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
    addEndRib(center);
  };

  // R6/R7: 北西端（坂道側）はガラス妻壁を撤去し、坂道の幅に合わせた大きな開口アーチにする（空と坂道を見通す）
  {
    const openHalfNW = SLOPE_EDGE_LAT; // R7: ±8.95m（R6 の ±7.95m から拡張）
    const leftNW = { x: M_NW.x - qn.x * openHalfNW, z: M_NW.z - qn.z * openHalfNW };
    const rightNW = { x: M_NW.x + qn.x * openHalfNW, z: M_NW.z + qn.z * openHalfNW };
    addEndRib(M_NW);
    // R8.41 (E-01): 北西端のルネット（スプリングライン〜アーチ頂部）に扇形のガラス面と細かい格子を追加。
    // 下の坂道開口（±8.95m）はそのまま空けて、歩行動線を維持する。
    {
      const steps = archSegs;
      const fPos: number[] = [];
      const fUv: number[] = [];
      const fIdx: number[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = -HALF_W + (i / steps) * HALF_W * 2;
        const x = M_NW.x + qn.x * t;
        const z = M_NW.z + qn.z * t;
        const yt = archY(t) - 0.02;
        const u = ((t + HALF_W) / (2 * HALF_W)) * 3;
        fPos.push(x, SPRING, z, x, yt, z);
        fUv.push(u, 0, u, 1);
      }
      for (let i = 0; i < steps; i++) {
        const a = i * 2;
        fIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
      fGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
      fGeo.setIndex(fIdx);
      fGeo.computeVertexNormals();
      const fan = new THREE.Mesh(fGeo, glassEndMat);
      fan.name = 'center-vault-nw-fan-glass';
      scene.add(fan);
      // 縦のマリオン（直線）とアーチに沿う曲がりパーリン（扇形の格子）
      const mullionItems: InstanceItem[] = [];
      const mullionN = 21;
      for (let i = 0; i <= mullionN; i++) {
        const t = -HALF_W + 0.65 + ((2 * HALF_W - 1.3) * i) / mullionN;
        const h = archY(t) - SPRING - 0.12;
        if (h < 0.35) continue;
        mullionItems.push({ x: M_NW.x + qn.x * t, y: SPRING + h / 2, z: M_NW.z + qn.z * t, sx: 0.11, sy: h, sz: 0.12 });
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), ribMat, mullionItems, 'center-vault-nw-fan-mullions');
      for (const f of [0.16, 0.34, 0.52, 0.7, 0.86]) {
        const y = SPRING + f * VAULT_RISE;
        const tMax = HALF_W * Math.sqrt(Math.max(0, 1 - f * f));
        const segN = 14;
        for (let k = 0; k < segN; k++) {
          const t0 = -tMax + (2 * tMax * k) / segN;
          const t1 = -tMax + (2 * tMax * (k + 1)) / segN;
          addChordBox(
            scene,
            { x: M_NW.x + qn.x * t0, y, z: M_NW.z + qn.z * t0 },
            { x: M_NW.x + qn.x * t1, y, z: M_NW.z + qn.z * t1 },
            0.08,
            0.11,
            ribMat,
            'center-vault-nw-fan-purlin',
          );
        }
      }
      // スプリングラインの水平梁
      addChordBox(
        scene,
        { x: M_NW.x - qn.x * HALF_W, y: SPRING + 0.06, z: M_NW.z - qn.z * HALF_W },
        { x: M_NW.x + qn.x * HALF_W, y: SPRING + 0.06, z: M_NW.z + qn.z * HALF_W },
        0.2,
        0.28,
        ribMat,
        'center-vault-nw-fan-spring-beam',
      );
      // 扇形の縁に沿う控えめな電飾
      for (let i = 0; i <= 12; i++) {
        const t = -HALF_W + (i / 12) * HALF_W * 2;
        ctx.addGold(M_NW.x + qn.x * t, archY(t) - 0.15, M_NW.z + qn.z * t);
        if (i % 4 === 0) ctx.addSparkle(M_NW.x + qn.x * t, archY(t) - 0.1, M_NW.z + qn.z * t);
      }
    }
    // 左右の壁（B1 床から支持点 SPRING まで）。石積み＋店先 1 軒ずつ＋上階窓
    const nwSpans: [Vec2, Vec2, string, string][] = [
      [COURT_W, leftNW, 'a', 'wineShop'],
      [rightNW, COURT_N, 'b', 'toy'],
    ];
    for (const [a, b, tag, shopKey] of nwSpans) {
      addWallRibbon(scene, { material: courtWallMat, points: [a, b], offset: 0, height: SPRING - B1, y: () => B1, name: `court-nw-wall-${tag}` });
      addWallRibbon(scene, { material: mats.creamStone, points: [a, b], offset: 0.06, height: 0.2, y: () => SPRING - 0.3, name: `court-nw-cornice-${tag}` });
      addWallRibbon(scene, { material: mats.creamStone, points: [a, b], offset: 0.06, height: 0.18, y: () => B1 + 4.58, name: `court-nw-cornice-mid-${tag}` });
      addLitWindows(scene, { a, b, nx: axis.x, nz: axis.z, y: B1 + 3.78, height: 0.14, count: 5, material: mats.glowSoft, margin: 0.6, offset: 0.3, aspect: 99, name: `court-nw-cove-${tag}` });
      addLitWindows(scene, { a, b, nx: axis.x, nz: axis.z, y: B1 + 6.4, height: 2.0, count: 2, materials: [mats.windowWarm, mats.windowWarm2], material: mats.windowWarm, margin: 1.4, offset: 0.16, aspect: 1.05, name: `court-nw-upper-windows-${tag}` });
      // 店先（1 階）＋木の枠・まぐさ
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      const tanX = (b.x - a.x) / Math.hypot(b.x - a.x, b.z - a.z);
      const tanZ = (b.z - a.z) / Math.hypot(b.x - a.x, b.z - a.z);
      const rotWall = Math.atan2(axis.x, axis.z);
      const sp = { x: mid.x + axis.x * 0.12, z: mid.z + axis.z * 0.12 };
      addPlane(scene, mats[`shop_${shopKey}`], 3.5, 3.0, sp.x, B1 + 0.28 + 1.5, sp.z, rotWall, 0, `court-nw-shopfront-${tag}`);
      const wallRotBox = Math.atan2(-tanZ, tanX); // ローカル X を壁の接線方向へ（Z+ は法線方向）
      for (const off of [-1.9, 1.9]) {
        const fp = { x: mid.x + tanX * off + axis.x * 0.08, z: mid.z + tanZ * off + axis.z * 0.08 };
        addBox(scene, { material: mats.woodDark, cx: fp.x, cz: fp.z, sx: 0.18, sz: 0.16, y0: B1 + 0.05, y1: B1 + 3.45, rotY: wallRotBox, name: 'court-nw-shop-post' });
      }
      const lp = { x: mid.x + axis.x * 0.08, z: mid.z + axis.z * 0.08 };
      addBox(scene, { material: mats.woodDark, cx: lp.x, cz: lp.z, sx: 4.0, sz: 0.16, y0: B1 + 3.42, y1: B1 + 3.64, rotY: wallRotBox, name: 'court-nw-shop-lintel' });
      // 柱（ピラスター）を左右の端に
      for (const [px0, pz0] of [[a.x, a.z], [b.x, b.z]] as [number, number][]) {
        const ph = { x: px0 + (b.x - a.x) * 0.0 + axis.x * 0.1, z: pz0 + axis.z * 0.1 };
        addBox(scene, { material: courtPinkColumnMat, cx: ph.x, cz: ph.z, sx: 0.5, sy: 0.5, sz: 0.56, y0: B1, y1: SPRING - 0.32, rotY: wallRotBox, name: 'court-nw-pilaster' });
        addBox(scene, { material: mats.creamStone, cx: ph.x, cz: ph.z, sx: 0.66, sy: 0.66, sz: 0.7, y0: B1, y1: B1 + 0.3, rotY: wallRotBox, name: 'court-nw-pilaster-base' });
        addBox(scene, { material: mats.creamStone, cx: ph.x, cz: ph.z, sx: 0.64, sy: 0.64, sz: 0.68, y0: SPRING - 0.62, y1: SPRING - 0.34, rotY: wallRotBox, name: 'court-nw-pilaster-cap' });
      }
    }
    // CENTER PLAZA サインは開いたアーチの中央に吊るす（鉄骨の吊り材付き）
    {
      const signY = G + 6.6;
      const signW = 4.6;
      const signH = 1.15;
      const sx = M_NW.x + axis.x * 0.5;
      const sz = M_NW.z + axis.z * 0.5;
      const signRot = Math.atan2(-axis.x, -axis.z);
      addGardenSign(ctx, 'centerPlaza', signW, signH, sx, signY, sz, signRot);
      for (const t of [-1.8, 1.8]) {
        const topX = M_NW.x + qn.x * t;
        const topZ = M_NW.z + qn.z * t;
        const archTop = archY(t) + 0.05;
        const topSign = { x: sx + qn.x * t, y: signY + signH / 2 + 0.05, z: sz + qn.z * t };
        addChordBox(scene, { x: topX, y: archTop, z: topZ }, topSign, 0.07, 0.09, ribMat, 'center-plaza-sign-hanger');
      }
      addBox(scene, { material: mats.glassDark, cx: sx, cz: sz, sx: signW + 0.2, sz: 0.08, y0: signY - signH / 2 - 0.08, y1: signY + signH / 2 + 0.08, rotY: signRot, name: 'center-plaza-sign-backing' });
    }
  }
  // 南東端（シャトー広場側）: 幅 6.4m のスロープ開口、下端は B1、まぐさは B1 + 5.6m
  addEndWall(M_SE, 3.2, B1, B1 + 5.6);

  // ============================================================
  // バカラ風シャンデリアとアルミ・ガラスのショーケース（6m 角・高さ 10m）
  // ============================================================
  const bx = CENTER.cx;
  const bz = CENTER.cz;
  const caseHalf = 3.0;
  const caseTop = B1 + 10.0;
  // R7: ケース一式を中心まわりに +45°（π/4）回転し、北西の 1 面を坂道の軸に正対させる
  // （アーケードの長辺・ベンチ・ステップも坂道の軸に沿っているため、ケースも同じ向きに揃う）
  const CASE_ROT = Math.PI / 4;
  const caseCos = Math.cos(CASE_ROT);
  const caseSin = Math.sin(CASE_ROT);
  const caseXZ = (lx: number, lz: number): { x: number; z: number } => ({
    x: bx + lx * caseCos + lz * caseSin,
    z: bz - lx * caseSin + lz * caseCos,
  });
  const caseRot = (rotY: number): number => rotY + CASE_ROT;
  // R8.18: 暗いブロンズ／黒緑の細フレーム（参考のバカラのガラスケースに合わせる）
  const bronze = new THREE.MeshStandardMaterial({ color: '#18262a', roughness: 0.32, metalness: 0.78, emissive: '#0b1518', emissiveIntensity: 0.5 });
  const bronzeLight = new THREE.MeshStandardMaterial({ color: '#30464c', roughness: 0.3, metalness: 0.72, emissive: '#142326', emissiveIntensity: 0.5 });
  {
    // 4 本の支柱と上下面のフレーム
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = caseXZ(sx * caseHalf, sz * caseHalf);
        addBox(scene, { material: bronze, cx: post.x, cz: post.z, sx: 0.26, sz: 0.26, y0: B1 + 0.2, y1: caseTop + 0.25, rotY: CASE_ROT, name: 'chandelier-case-post' });
      }
    }
    const beamLen = caseHalf * 2 + 0.28;
    for (const y of [B1 + 0.35, B1 + 4.0, B1 + 7.0, caseTop + 0.1]) {
      for (const [lx, lz, sx, sz] of [
        [0, -caseHalf, beamLen, 0.2],
        [0, caseHalf, beamLen, 0.2],
        [-caseHalf, 0, 0.2, beamLen],
        [caseHalf, 0, 0.2, beamLen],
      ] as [number, number, number, number][]) {
        const beam = caseXZ(lx, lz);
        addBox(scene, { material: bronze, cx: beam.x, cz: beam.z, sx, sy: 0.2, sz, y0: y, y1: y + 0.2, rotY: caseRot(0), name: 'chandelier-case-beam' });
      }
    }
    // 上ぶた（真鍮の枠とガラス）
    addBox(scene, { material: bronze, cx: bx, cz: bz, sx: caseHalf * 2 + 0.5, sy: 0.16, sz: caseHalf * 2 + 0.5, y0: caseTop + 0.25, y1: caseTop + 0.41, rotY: CASE_ROT, name: 'chandelier-case-top' });
    addPlane(scene, mats.glassTint, caseHalf * 2 - 0.1, caseHalf * 2 - 0.1, bx, caseTop + 0.43, bz, CASE_ROT, -Math.PI / 2, 'chandelier-case-skylight');
    // 4 面のガラス（わずかに青みのある透明ガラス）
    const caseGlass = new THREE.MeshStandardMaterial({ color: '#bcd8ea', roughness: 0.06, metalness: 0.12, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, emissive: '#5d7f97', emissiveIntensity: 0.4 });
    const glassMidY = (B1 + 0.45 + caseTop + 0.25) / 2;
    for (const [lx, lz, oldRot, nm] of [
      [0, -caseHalf, 0, 'chandelier-case-glass-n'],
      [0, caseHalf, Math.PI, 'chandelier-case-glass-s'],
      [-caseHalf, 0, -Math.PI / 2, 'chandelier-case-glass-w'],
      [caseHalf, 0, Math.PI / 2, 'chandelier-case-glass-e'],
    ] as [number, number, number, string][]) {
      const gp = caseXZ(lx, lz);
      addPlane(scene, caseGlass, caseHalf * 2 - 0.2, caseTop - B1 - 0.5, gp.x, glassMidY, gp.z, caseRot(oldRot), 0, nm);
    }
    // ガラス面の細い縦桟（各面 2 本ずつ）
    for (const off of [-1.0, 1.0]) {
      for (const face of [-1, 1]) {
        const m1 = caseXZ(off, face * caseHalf);
        addBox(scene, { material: bronzeLight, cx: m1.x, cz: m1.z, sx: 0.08, sy: caseTop - B1 - 0.4, sz: 0.08, y0: B1 + 0.45, y1: caseTop + 0.15, rotY: CASE_ROT, name: 'chandelier-case-mullion' });
        const m2 = caseXZ(face * caseHalf, off);
        addBox(scene, { material: bronzeLight, cx: m2.x, cz: m2.z, sx: 0.08, sy: caseTop - B1 - 0.4, sz: 0.08, y0: B1 + 0.45, y1: caseTop + 0.15, rotY: CASE_ROT, name: 'chandelier-case-mullion' });
      }
    }
    // 回転したケース本体（台座 6.85m 角＋余裕）の当たり判定
    {
      const collHalf = 3.55;
      const swN = { x: -axis.z, z: axis.x }; // 南西向き
      const pad = (sx: number, sz: number): Vec2 => ({
        x: bx + axis.x * (sx * collHalf) + swN.x * (sz * collHalf),
        z: bz + axis.z * (sx * collHalf) + swN.z * (sz * collHalf),
      });
      collision.addPolygon([pad(-1, -1), pad(1, -1), pad(1, 1), pad(-1, 1)], 'chandelier-case', true);
    }
  }
  // R5/R7: シャンデリアケースの段付き台座・真鍮の縁・角の植木鉢と電飾（R7 でケースと一緒に 45° 回転）
  {
    addBox(scene, { material: mats.stoneDark, cx: bx, cz: bz, sx: 6.85, sz: 6.85, y0: B1, y1: B1 + 0.16, rotY: CASE_ROT, name: 'chandelier-case-base-low' });
    addBox(scene, { material: mats.creamStone, cx: bx, cz: bz, sx: 6.45, sz: 6.45, y0: B1 + 0.16, y1: B1 + 0.3, rotY: CASE_ROT, name: 'chandelier-case-base-high' });
    for (const [ox, oz, sw, sd] of [
      [0, -3.19, 6.5, 0.1],
      [0, 3.19, 6.5, 0.1],
      [-3.19, 0, 0.1, 6.5],
      [3.19, 0, 0.1, 6.5],
    ] as [number, number, number, number][]) {
      const tp = caseXZ(ox, oz);
      addBox(scene, { material: mats.metalBrass, cx: tp.x, cz: tp.z, sx: sw, sy: 0.1, sz: sd, y0: B1 + 0.22, y1: B1 + 0.32, rotY: CASE_ROT, name: 'chandelier-case-base-trim' });
    }
    // ケース周囲の角にテラコッタの植木鉢（クリスタルの白との対比に緑を添える）
    for (const [sx, sz, ang] of [[-4.5, -4.5, 0.3], [4.5, -4.5, 1.4], [4.5, 4.5, 2.5], [-4.5, 4.5, 3.7]] as [number, number, number][]) {
      const pp = caseXZ(sx, sz);
      props.addPottedPlant(pp.x, pp.z, B1, 0.95, ang + CASE_ROT);
    }
    // フィリグリーのアーチ頂部にきらめき
    for (let e = 0; e < 4; e++) {
      const a = CASE_ROT + (e * Math.PI) / 2;
      for (let k = -2; k <= 2; k++) {
        const t = k * 0.5;
        const px = bx + Math.cos(a) * (3.12 - Math.abs(t) * 0.6) - Math.sin(a) * t;
        const pz = bz + Math.sin(a) * (3.12 - Math.abs(t) * 0.6) + Math.cos(a) * t;
        ctx.addSparkle(px, B1 + 9.5 - Math.abs(t) * 0.5, pz);
      }
    }
  }

  // R5: 店先のメニュー立看板（木のスタンド＋クリームのボード＋文字風の帯）と総合案内板
  {
    for (const [a, b, n, idxs] of [
      [COURT_W, COURT_S, qn, [1, 4, 7]],
      [COURT_N, COURT_E, { x: -qn.x, z: -qn.z }, [1, 4, 7]],
    ] as [Vec2, Vec2, { x: number; z: number }, number[]][]) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1e-6;
      const tx = dx / len;
      const tz = dz / len;
      const bay = (len - 2.5) / 9;
      const rotY = Math.atan2(n.x, n.z);
      for (const i of idxs) {
        const d = 1.25 + bay * (i + 0.5) + bay * 0.3;
        const px = a.x + tx * d + n.x * 1.15;
        const pz = a.z + tz * d + n.z * 1.15;
        addBox(scene, { material: mats.woodDark, cx: px, cz: pz, sx: 0.56, sy: 1.0, sz: 0.08, y0: B1 + 0.02, y1: B1 + 1.02, rotY, name: 'court-menu-stand' });
        addBox(scene, { material: mats.creamStone, cx: px + n.x * 0.06, cz: pz + n.z * 0.06, sx: 0.47, sy: 0.56, sz: 0.03, y0: B1 + 0.5, y1: B1 + 1.06, rotY, name: 'court-menu-board' });
        for (let q = 0; q < 4; q++) {
          addBox(scene, { material: mats.woodDark, cx: px + n.x * 0.085, cz: pz + n.z * 0.085, sx: 0.32 - (q % 2) * 0.06, sy: 0.035, sz: 0.012, y0: B1 + 0.91 - q * 0.11, y1: B1 + 0.945 - q * 0.11, rotY, name: 'court-menu-line' });
        }
        collision.addBoxCenter(px, pz, 0.5, 0.5, 'menu-stand');
      }
    }
    // シャンデリアケースの説明板（真鍮の支柱と黒いパネル。R7: 回転後も北西の案内動線に正対する位置へ）
    {
      const swN = { x: -axis.z, z: axis.x };
      const plaqueS = -4.75;
      const plaqueLat = 2.25;
      const px = bx + axis.x * plaqueS + swN.x * plaqueLat;
      const pz = bz + axis.z * plaqueS + swN.z * plaqueLat;
      const rotY = Math.atan2(-axis.x, -axis.z); // 法線を北西（坂道側）へ
      for (const off of [-0.85, 0.85]) {
        addBox(scene, { material: mats.metalBrass, cx: px + Math.cos(rotY) * off, cz: pz - Math.sin(rotY) * off, sx: 0.08, sy: 0.08, sz: 0.08, y0: B1, y1: B1 + 1.32, rotY, name: 'case-plaque-post' });
      }
      addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 2.05, sy: 0.62, sz: 0.06, y0: B1 + 1.24, y1: B1 + 1.86, rotY, name: 'case-plaque-frame' });
      addGardenSign(ctx, 'casePlaque', 1.9, 0.5, px + Math.sin(rotY) * 0.04, B1 + 1.55, pz + Math.cos(rotY) * 0.04, rotY);
      collision.addBoxCenter(px, pz, 0.5, 0.5, 'case-plaque');
    }
    // B1 総合案内板（R6: 北西端の開いたアーチを避け、北東側の壁の上階窓の上へ移設）
    {
      const nx = axis.x;
      const nz = axis.z;
      const t = 12.4;
      const px = M_NW.x + qn.x * t + nx * 0.12;
      const pz = M_NW.z + qn.z * t + nz * 0.12;
      const rotY = Math.atan2(nx, nz);
      addBox(scene, { material: mats.metalBrass, cx: px - nx * 0.06, cz: pz - nz * 0.06, sx: 2.42, sy: 0.62, sz: 0.08, y0: B1 + 7.24, y1: B1 + 7.86, rotY, name: 'b1-directory-frame' });
      addGardenSign(ctx, 'b1Directory', 2.26, 0.5, px + nx * 0.03, B1 + 7.55, pz + nz * 0.03, rotY);
    }
  }

  // R6: 大屋根の下の金色の樹木の列・飾りツリー・休憩ステップ・ベンチ・発光ボラード
  {
    const nSW = { x: -axis.z, z: axis.x };
    const at = (sAx: number, lat: number): { x: number; z: number } => ({
      x: CENTER.cx + axis.x * sAx + nSW.x * lat,
      z: CENTER.cz + axis.z * sAx + nSW.z * lat,
    });
    // 金色の樹木（南西側 6 本・北東側 5 本）。簡略版モデル＋少なめの電飾で軽く保つ
    {
      const pitMat = sharedMat('courtTreePlanter', () => new THREE.MeshStandardMaterial({ color: '#3a3731', roughness: 0.86, metalness: 0.08, emissive: '#16120d', emissiveIntensity: 0.22 })) as THREE.Material;
      const b1Trees: [number, number][] = [
        [-12.5, 13.4], [-6.0, 13.4], [0.5, 13.4], [7.0, 13.4], [13.5, 13.4], [19.5, 13.4],
        [-12.5, -13.4], [-6.0, -13.4], [0.5, -13.4], [7.0, -13.4], [13.5, -13.4],
      ];
      for (let i = 0; i < b1Trees.length; i++) {
        const [sAx, lat] = b1Trees[i];
        const w = at(sAx, lat);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.46, 16), pitMat);
        pot.position.set(w.x, B1 + 0.24, w.z);
        pot.name = 'court-tree-planter';
        scene.add(pot);
        const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 16), mats.foliageLit);
        soil.position.set(w.x, B1 + 0.47, w.z);
        scene.add(soil);
        const treeH = 4.4 + (i % 3) * 0.38;
        props.addTree({ x: w.x, z: w.z, baseY: B1 + 0.42, height: treeH, style: 'platanus', lights: 44, seed: 7100 + i * 13, leafScale: 0.9, detail: 'low', baseCover: false, contactShadow: 1.9 });
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + i * 0.7;
          const lx = w.x + Math.cos(a) * 0.78;
          const lz = w.z + Math.sin(a) * 0.78;
          const spot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), mats.glowWarm);
          spot.position.set(lx, B1 + 0.045, lz);
          spot.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
          spot.name = 'court-tree-uplight';
          scene.add(spot);
          ctx.addSparkle(lx, B1 + 0.08, lz);
        }
        collision.addBoxCenter(w.x, w.z, 1.25, 1.25, 'court-tree');
      }
    }
    // 飾りツリー（高さ約 4.6m・赤い台座と白い柵・オーナメント・星）: 坂道を降りて右側の入口付近
    {
      const w = at(-18.5, 12.8);
      const conifer = ctx.models?.coniferLow ?? ctx.models?.conifer;
      const treeH = 4.6;
      const scale = treeH / 11.4;
      const redMat = sharedMat('courtDecorTreeRed', () => new THREE.MeshStandardMaterial({ color: '#8c1d22', roughness: 0.85, emissive: '#3a0a0e', emissiveIntensity: 0.5, side: THREE.DoubleSide })) as THREE.Material;
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.34, 24, 1, true), redMat);
      skirt.position.set(w.x, B1 + 0.2, w.z);
      skirt.name = 'court-decor-tree-skirt';
      scene.add(skirt);
      const snowItems2: InstanceItem[] = [];
      const rng2 = createRng(7511);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        snowItems2.push({ x: w.x + Math.cos(a) * 1.32, y: B1 + 0.1, z: w.z + Math.sin(a) * 1.32, sx: rng2.range(0.3, 0.55), sy: rng2.range(0.1, 0.18), sz: rng2.range(0.3, 0.55), rotY: rng2.range(0, 3) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems2, 'court-decor-tree-snow');
      if (conifer) {
        const tr: ModelTransform = { x: w.x, y: B1 + 0.3, z: w.z, rotY: 0.5, scale };
        addModelInstances(scene, conifer, [tr], 'court-decor-tree-model');
        const pts = sampleAssetVertices(conifer, ['fir_card_dark', 'fir_card_light'], tr, 380, 7520, { radialCenter: { x: w.x, z: w.z }, radialOffset: 0.08, yOffset: 0.03, minY: B1 + 1.1, maxY: B1 + 4.6, uvEllipse: true });
        for (let i = 0; i < pts.length; i += 3) {
          ctx.addGold(pts[i], pts[i + 1], pts[i + 2]);
          if ((i / 3) % 5 === 0) ctx.addSparkle(pts[i], pts[i + 1] + 0.02, pts[i + 2]);
        }
        const ornPalette = ['#d33a2c', '#e7b75c', '#f1d59a', '#b0251e', '#fff2d8'];
        const ornMat = sharedMat('courtDecorOrnament', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.24, metalness: 0.4, emissive: '#3a160c', emissiveIntensity: 0.7 })) as THREE.Material;
        const sample = sampleAssetVertices(conifer, ['fir_card_dark', 'fir_card_light'], tr, 90, 7521, { radialCenter: { x: w.x, z: w.z }, radialOffset: 0.12, yOffset: 0.0, minY: B1 + 1.2, maxY: B1 + 4.4, uvEllipse: true });
        const orn: InstanceItem[] = [];
        for (let k = 0; k < 48; k++) {
          const x = sample[k * 6];
          const y = sample[k * 6 + 1];
          const z = sample[k * 6 + 2];
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
          const sz = 0.07 + (k % 3) * 0.02;
          orn.push({ x, y, z, sx: sz, sy: sz, sz, color: ornPalette[k % ornPalette.length] });
        }
        addInstances(scene, new THREE.SphereGeometry(0.5, 8, 6), ornMat, orn, 'court-decor-tree-ornaments');
        const topY = B1 + 0.3 + treeH + 0.25;
        const starMat = new THREE.MeshBasicMaterial({ color: '#fff1c2' });
        starMat.color.multiplyScalar(1.2);
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), starMat);
        star.scale.set(1, 1.5, 1);
        star.position.set(w.x, topY, w.z);
        star.name = 'court-decor-tree-star';
        scene.add(star);
        ctx.addSparkle(w.x, topY + 0.1, w.z);
      }
      const picketMat = sharedMat('courtDecorTreeFence', () => new THREE.MeshStandardMaterial({ color: '#f2ecdf', roughness: 0.6, metalness: 0.05, emissive: '#6a6252', emissiveIntensity: 0.35 })) as THREE.Material;
      const fenceR = 1.72;
      const postN = 12;
      for (let k = 0; k < postN; k++) {
        const a = (k / postN) * Math.PI * 2;
        const px = w.x + Math.cos(a) * fenceR;
        const pz = w.z + Math.sin(a) * fenceR;
        addBox(scene, { material: picketMat, cx: px, cz: pz, sx: 0.07, sy: 0.62, sz: 0.07, y0: B1, y1: B1 + 0.62, rotY: -a, name: 'court-decor-tree-picket' });
        const b = ((k + 1) / postN) * Math.PI * 2;
        const qx = w.x + Math.cos(b) * fenceR;
        const qz = w.z + Math.sin(b) * fenceR;
        addChordBox(scene, { x: px, y: B1 + 0.5, z: pz }, { x: qx, y: B1 + 0.5, z: qz }, 0.05, 0.08, picketMat, 'court-decor-tree-rail');
        addChordBox(scene, { x: px, y: B1 + 0.2, z: pz }, { x: qx, y: B1 + 0.2, z: qz }, 0.04, 0.06, picketMat, 'court-decor-tree-rail');
      }
      collision.addBoxCenter(w.x, w.z, 3.6, 3.6, 'court-decor-tree');
    }
    // 休憩できる 3 段の石ステップ（北東側の南東寄り）
    {
      const stepLats: [number, number][] = [[-14.18, 0.16], [-14.92, 0.3], [-15.66, 0.44]];
      const stepMat = sharedMat('courtStepStone', () => {
        const t = tex.stoneBlock.clone();
        t.wrapS = THREE.RepeatWrapping;
        t.wrapT = THREE.RepeatWrapping;
        t.needsUpdate = true;
        return new THREE.MeshStandardMaterial({ map: t, color: '#e2d3b6', roughness: 0.72, metalness: 0.04, emissive: '#493b28', emissiveIntensity: 0.28 });
      }) as THREE.Material;
      for (const [lat, h] of stepLats) {
        const c = at(18.0, lat);
        addBox(scene, { material: stepMat, cx: c.x, cz: c.z, sx: 5.9, sz: 0.76, y0: B1, y1: B1 + h, rotY: slopeYawPlaza, name: 'court-rest-step' });
        // 縁の真鍮ライン
        const edge = at(18.0, lat + 0.36);
        addBox(scene, { material: mats.metalBrass, cx: edge.x, cz: edge.z, sx: 5.9, sz: 0.05, y0: B1 + h - 0.02, y1: B1 + h + 0.025, rotY: slopeYawPlaza, name: 'court-rest-step-trim' });
      }
      // R8.39: 軸に沿った実寸の外周ポリゴンへ（旧 5.6m 角の軸平行箱は北東階段の外縁に食い込んでいた）
      collision.addPolygon([at(15.05, -13.8), at(20.95, -13.8), at(20.95, -16.04), at(15.05, -16.04)], 'court-rest-steps', true);
    }
    // ケース台座の北東側にベンチ 3 台（ケース中心を向く）
    {
      const benchCoords: [number, number][] = [[-5.5, -6.6], [0, -7.0], [5.5, -6.6]];
      for (const [sAx, lat] of benchCoords) {
        const w = at(sAx, lat);
        const rotY = Math.atan2(CENTER.cx - w.x, CENTER.cz - w.z);
        props.addBench(w.x, w.z, rotY, B1);
        collision.addBoxCenter(w.x, w.z, 1.4, 1.4, 'court-bench');
      }
    }
    // 発光ボラード 6 灯（台座のまわり・動線を避けて配置）
    {
      const postItems: InstanceItem[] = [];
      const globeItems: InstanceItem[] = [];
      const ringPts: [number, number][] = [[-7.4, 0], [-4.2, -6.2], [0, -7.6], [4.2, -6.2], [7.4, 0]];
      for (const [sAx, lat] of ringPts) {
        const w = at(sAx, lat);
        postItems.push({ x: w.x, y: B1 + 0.42, z: w.z, sx: 0.07, sy: 0.84, sz: 0.07 });
        globeItems.push({ x: w.x, y: B1 + 0.92, z: w.z, sx: 0.15, sy: 0.17, sz: 0.15 });
        ctx.addSparkle(w.x, B1 + 0.96, w.z);
        collision.addBoxCenter(w.x, w.z, 0.3, 0.3, 'court-bollard');
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalBrass, postItems, 'court-bollards');
      addInstances(scene, new THREE.SphereGeometry(1, 10, 8), mats.glowWarm, globeItems, 'court-bollard-globes');
    }
  }

  // ============================================================
  // R8.25: 中庭の大木プランターとベンチ、南東端のピンク石テラス・球状街灯・スカイライト
  // ============================================================
  {
    const nSW = { x: -axis.z, z: axis.x };
    const at = (sAx: number, lat: number): { x: number; z: number } => ({
      x: CENTER.cx + axis.x * sAx + nSW.x * lat,
      z: CENTER.cz + axis.z * sAx + nSW.z * lat,
    });
    const courtSoilMat = sharedMat('courtCourtyardSoil', () =>
      new THREE.MeshStandardMaterial({ color: '#342c23', roughness: 0.95, metalness: 0.02, emissive: '#120e09', emissiveIntensity: 0.2 }),
    ) as THREE.Material;

    // 大木を植えたローズ石のプランター 3 基＋そばのベンチ（北東側 2・南西側 1。既存の動線と金色の樹木を避ける）
    {
      const treeDefs: { sAx: number; lat: number; height: number; seed: number; bench: { sAx: number; lat: number } }[] = [
        { sAx: -12.5, lat: -8.2, height: 5.6, seed: 8301, bench: { sAx: -9.6, lat: -8.3 } },
        { sAx: 8.8, lat: -10.1, height: 5.5, seed: 8317, bench: { sAx: 11.2, lat: -8.3 } },
        { sAx: -14.4, lat: 9.4, height: 5.2, seed: 8331, bench: { sAx: -15.7, lat: 7.4 } },
        // R8.44 (E-04): 中庭の大木プランターとベンチを2基追加（既存順路・金色の樹木・両サイド階段を避ける）
        { sAx: -2.8, lat: -10.4, height: 5.4, seed: 8341, bench: { sAx: -5.4, lat: -10.8 } },
        { sAx: -6.8, lat: 8.8, height: 5.2, seed: 8342, bench: { sAx: -4.6, lat: 7.4 } },
      ];
      for (const d of treeDefs) {
        const w = at(d.sAx, d.lat);
        addBox(scene, { material: mats.b5RoseStone, cx: w.x, cz: w.z, sx: 1.95, sz: 1.95, y0: B1, y1: B1 + 0.58, rotY: slopeYawPlaza, name: 'court-courtyard-planter' });
        addBox(scene, { material: mats.b5CreamTrim, cx: w.x, cz: w.z, sx: 2.1, sz: 2.1, y0: B1 + 0.46, y1: B1 + 0.62, rotY: slopeYawPlaza, name: 'court-courtyard-planter-cap' });
        addBox(scene, { material: courtSoilMat, cx: w.x, cz: w.z, sx: 1.66, sz: 1.66, y0: B1 + 0.6, y1: B1 + 0.66, rotY: slopeYawPlaza, name: 'court-courtyard-planter-soil' });
        props.addTree({
          x: w.x,
          z: w.z,
          baseY: B1 + 0.62,
          height: d.height,
          style: 'evergreen',
          lights: 28,
          seed: d.seed,
          leafScale: 1.02,
          baseCover: false,
          contactShadow: 2.3,
        });
        collision.addBoxCenter(w.x, w.z, 2.1, 2.1, 'court-courtyard-planter');
        const b = at(d.bench.sAx, d.bench.lat);
        const rotY = Math.atan2(w.x - b.x, w.z - b.z);
        props.addBench(b.x, b.z, rotY, B1);
        collision.addBoxCenter(b.x, b.z, 1.4, 1.4, 'court-courtyard-bench');
      }
    }

    // R8.39 (E-03): 南東端スロープ開口の両サイド（北東・南西）に広い階段・踊り場・多層アーケード・
    // スカイライト庇・白い球状街灯を整える。階段は滑らかに歩いて上れる（当たり判定は両脇の手すり壁・柱・球灯）。
    {
      const stairGranite: InstanceItem[] = [];
      const stairCream: InstanceItem[] = [];
      const stairColumns: InstanceItem[] = [];
      const stairGreen: InstanceItem[] = [];
      const stairDark: InstanceItem[] = [];
      const stairGlobes: InstanceItem[] = [];
      const stairGlow: InstanceItem[] = [];
      const friezeMat = sharedMat('courtFriezeGreen', () =>
        new THREE.MeshStandardMaterial({
          color: '#3f705c', roughness: 0.46, metalness: 0.18, emissive: '#163026', emissiveIntensity: 0.45,
          envMap: tex.nightEnv, envMapIntensity: 0.45,
        }),
      ) as THREE.Material;
      const S_END = 22.15;
      const cheekW = 0.42;
      const rot = slopeYawPlaza;
      for (const st of CENTER_SE_STAIRS) {
        const { latMin, latMax, sStart, steps, run, rise, key } = st;
        const latCenter = (latMin + latMax) / 2;
        const latWidth = latMax - latMin;
        const H = steps * rise;
        const boxAt = (arr: InstanceItem[], s: number, lat: number, y: number, sx: number, sy: number, sz: number): void => {
          const p = at(s, lat);
          arr.push({ x: p.x, y, z: p.z, sx, sy, sz, rotY: rot });
        };
        // 段・段鼻・段状の手すり壁（ピンク石＋クリーム石の笠）・暗色メタルのステップ手すり
        for (let k = 0; k < steps; k++) {
          const front = sStart + k * run;
          const h = (k + 1) * rise;
          boxAt(stairGranite, front + run / 2, latCenter, B1 + h / 2, run + 0.01, h, latWidth);
          boxAt(stairCream, front + 0.025, latCenter, B1 + h, 0.05, 0.04, latWidth);
          for (const edge of [latMin - cheekW / 2, latMax + cheekW / 2]) {
            boxAt(stairGranite, front + run / 2, edge, B1 + (h + 0.55) / 2, run + 0.012, h + 0.55, cheekW);
            boxAt(stairCream, front + run / 2, edge, B1 + h + 0.58, run + 0.03, 0.06, cheekW + 0.06);
            const railY = B1 + h + 1.0;
            boxAt(stairDark, front + run / 2, edge, railY, run + 0.02, 0.05, 0.055);
            if (k % 2 === 0) boxAt(stairDark, front + 0.04, edge, railY - 0.22, 0.05, 0.5, 0.05);
          }
        }
        // 踊り場
        const landingStart = sStart + steps * run;
        const landingDepth = S_END - landingStart;
        if (landingDepth > 0.05) {
          boxAt(stairGranite, (landingStart + S_END) / 2, latCenter, B1 + H / 2, landingDepth, H, latWidth);
          boxAt(stairCream, landingStart + 0.025, latCenter, B1 + H, 0.05, 0.04, latWidth);
          for (const edge of [latMin - cheekW / 2, latMax + cheekW / 2]) {
            boxAt(stairGranite, (landingStart + S_END) / 2, edge, B1 + (H + 0.55) / 2, landingDepth + 0.01, H + 0.55, cheekW);
            boxAt(stairCream, (landingStart + S_END) / 2, edge, B1 + H + 0.58, landingDepth + 0.03, 0.06, cheekW + 0.06);
            boxAt(stairDark, (landingStart + S_END) / 2, edge, B1 + H + 1.0, landingDepth, 0.05, 0.055);
            boxAt(stairDark, landingStart + 0.04, edge, B1 + H + 0.78, 0.05, 0.5, 0.05);
          }
        }
        // 両脇の手すり壁の当たり判定（既存 smoke 用に NE は court-se-terrace のタグを残す）
        const wallTag = key === 'ne' ? 'court-se-terrace' : 'court-se-terrace-sw';
        for (const edge of [latMin, latMax]) {
          const a = at(sStart - 0.1, edge);
          const b = at(S_END, edge);
          collision.addWall(a.x, a.z, b.x, b.z, wallTag);
        }
        // 柱・梁・緑青の帯・コーブ（多層アーケードの正面）
        const arcS = S_END - 0.22;
        for (const lat of [latMin + 0.5, latCenter, latMax - 0.5]) {
          const p = at(arcS, lat);
          stairColumns.push({ x: p.x, y: B1 + (H + 4.85) / 2, z: p.z, sx: 0.72, sy: 4.85 - H, sz: 0.72 });
          boxAt(stairCream, arcS, lat, B1 + H + 0.12, 0.9, 0.24, 0.9);
          boxAt(stairCream, arcS, lat, B1 + 4.78, 0.9, 0.2, 0.9);
          collision.addBoxCenter(p.x, p.z, 0.82, 0.82, 'court-se-arcade-column');
        }
        boxAt(stairGranite, arcS, latCenter, B1 + 5.06, 0.7, 0.42, latWidth + 0.5);
        boxAt(stairCream, arcS, latCenter, B1 + 5.39, 0.86, 0.24, latWidth + 0.72);
        const arcF = at(arcS - 0.36, latCenter);
        stairGreen.push({ x: arcF.x, y: B1 + 5.08, z: arcF.z, sx: 0.05, sy: 0.24, sz: latWidth + 0.2, rotY: rot });
        stairGlow.push({ x: arcF.x, y: B1 + 4.7, z: arcF.z, sx: 0.05, sy: 0.06, sz: latWidth - 0.5, rotY: rot });
        // 手すり壁の上と踊り場奥の白い球状街灯
        const globeSpots: [number, number, number][] = [
          [sStart + 0.12, latMin - cheekW / 2, B1 + rise + 0.55],
          [sStart + 0.12, latMax + cheekW / 2, B1 + rise + 0.55],
          [landingStart + 0.18, latMin - cheekW / 2, B1 + H + 0.55],
          [landingStart + 0.18, latMax + cheekW / 2, B1 + H + 0.55],
        ];
        for (const [s, lat, baseY] of globeSpots) {
          boxAt(stairGranite, s, lat, baseY + 0.15, 0.26, 0.3, 0.26);
          const p = at(s, lat);
          stairGlobes.push({ x: p.x, y: baseY + 0.47, z: p.z, sx: 0.38, sy: 0.38, sz: 0.38 });
          ctx.addSparkle(p.x, baseY + 0.48, p.z);
        }
        for (const lat of [latMin + 0.95, latCenter, latMax - 0.95]) {
          const p = at(S_END - 0.28, lat);
          boxAt(stairGranite, S_END - 0.28, lat, B1 + H + 0.22, 0.18, 0.44, 0.18);
          stairGlobes.push({ x: p.x, y: B1 + H + 0.56, z: p.z, sx: 0.3, sy: 0.3, sz: 0.3 });
          ctx.addSparkle(p.x, B1 + H + 0.58, p.z);
          collision.addBoxCenter(p.x, p.z, 0.26, 0.26, 'court-se-globe-small');
        }
        // 白い格子スカイライトのキャノピー（既存 lobbySkylight を再利用。踊り場の頭上に十分な高さを取る）
        const skS = key === 'ne' ? 20.75 : 20.8;
        const skWidth = key === 'ne' ? 6.6 : 6.0;
        const skY = B1 + 3.98;
        const skC = at(skS, latCenter);
        addPlane(scene, mats.lobbySkylight, skWidth, 2.9, skC.x, skY, skC.z, Math.PI / 4, Math.PI / 2, `court-se-skylight-${key}`);
        for (const ds of [-1.42, 1.42]) boxAt(stairGranite, skS + ds, latCenter, skY, 0.14, 0.18, skWidth + 0.16);
        for (const dl of [-skWidth / 2 + 0.08, skWidth / 2 - 0.08]) boxAt(stairGranite, skS, latCenter + dl, skY, 2.98, 0.18, 0.14);
        for (const ds of [-1.26, 1.26]) {
          for (const dl of [-(skWidth / 2 - 0.22), skWidth / 2 - 0.22]) {
            const p = at(skS + ds, latCenter + dl);
            boxAt(stairGranite, skS + ds, latCenter + dl, (B1 + skY - 0.09) / 2, 0.24, skY - 0.09 - B1, 0.24);
            boxAt(stairCream, skS + ds, latCenter + dl, B1 + 0.1, 0.34, 0.2, 0.34);
            collision.addBoxCenter(p.x, p.z, 0.34, 0.34, 'court-se-skylight-post');
          }
        }
        // 金色の電飾（梁の前面と階段の縁）
        const nL = Math.round(latWidth / 0.95);
        for (let i = 0; i <= nL; i++) {
          const p = at(arcS - 0.42, latMin + (latWidth * i) / nL);
          ctx.addGold(p.x, B1 + 5.22, p.z);
          if (i % 4 === 0) ctx.addSparkle(p.x, B1 + 5.24, p.z);
        }
        for (const edge of [latMin - cheekW, latMax + cheekW]) {
          for (let i = 0; i <= steps; i++) {
            const p = at(sStart + i * run, edge);
            ctx.addGold(p.x, B1 + i * rise + 0.7, p.z);
          }
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b22PinkGranite, stairGranite, 'court-se-stairs-granite');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, stairCream, 'court-se-stairs-cream');
      addInstances(scene, new THREE.CylinderGeometry(0.5, 0.5, 1, 16), courtPinkColumnMat, stairColumns, 'court-se-arcade-columns');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), friezeMat, stairGreen, 'court-se-frieze');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, stairDark, 'court-se-stair-rails');
      addInstances(scene, new THREE.SphereGeometry(0.5, 14, 10), mats.glowWhite, stairGlobes, 'court-se-stair-globes');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, stairGlow, 'court-se-stair-cove');
    }

    // スロープ開口をローズ花崗岩のポータルで縁取り、両脇に白い球状街灯の柱を立てる
    {
      const portalS = 22.0;
      for (const side of [-1, 1]) {
        const lat = side * 3.62;
        const p = at(portalS, lat);
        addBox(scene, { material: mats.b22PinkGranite, cx: p.x, cz: p.z, sx: 0.56, sz: 0.58, y0: B1, y1: B1 + 5.5, rotY: slopeYawPlaza, name: 'court-se-portal-pilaster' });
        addBox(scene, { material: mats.creamStone, cx: p.x, cz: p.z, sx: 0.74, sz: 0.74, y0: B1, y1: B1 + 0.32, rotY: slopeYawPlaza, name: 'court-se-portal-pilaster-base' });
        addBox(scene, { material: mats.creamStone, cx: p.x, cz: p.z, sx: 0.72, sz: 0.72, y0: B1 + 5.24, y1: B1 + 5.52, rotY: slopeYawPlaza, name: 'court-se-portal-pilaster-cap' });
      }
      const lintel = at(portalS, 0);
      addBox(scene, { material: mats.b22PinkGranite, cx: lintel.x, cz: lintel.z, sx: 0.6, sz: 7.9, y0: B1 + 5.78, y1: B1 + 6.2, rotY: slopeYawPlaza, name: 'court-se-portal-lintel' });
      addBox(scene, { material: mats.creamStone, cx: lintel.x, cz: lintel.z, sx: 0.72, sz: 8.12, y0: B1 + 6.16, y1: B1 + 6.34, rotY: slopeYawPlaza, name: 'court-se-portal-cornice' });
      // 白い球状街灯の柱 2 本（開口の左右。動線の外側）
      for (const side of [-1, 1]) {
        const p = at(21.45, side * 4.85);
        addBox(scene, { material: mats.b22PinkGranite, cx: p.x, cz: p.z, sx: 0.48, sz: 0.48, y0: B1, y1: B1 + 0.92, rotY: slopeYawPlaza, name: 'court-se-globe-pedestal' });
        addBox(scene, { material: mats.b22PinkGranite, cx: p.x, cz: p.z, sx: 0.24, sz: 0.24, y0: B1 + 0.92, y1: B1 + 2.52, rotY: slopeYawPlaza, name: 'court-se-globe-post' });
        addBox(scene, { material: mats.b5CreamTrim, cx: p.x, cz: p.z, sx: 0.36, sz: 0.36, y0: B1 + 2.46, y1: B1 + 2.6, rotY: slopeYawPlaza, name: 'court-se-globe-collar' });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), mats.glowWhite);
        globe.position.set(p.x, B1 + 2.84, p.z);
        globe.name = 'court-se-globe';
        scene.add(globe);
        ctx.addSparkle(p.x, B1 + 2.86, p.z);
        collision.addBoxCenter(p.x, p.z, 0.56, 0.56, 'court-se-globe-post');
      }
    }
  }

  // 白いフィリグリー（透かし細工）のアーチパネル（Blender 製 GLB。参考映像の白い籠のようなケース演出）
  if (ctx.models?.filigree) {
    const fy = B1 + 0.28;
    const panelDefs: [number, number, number][] = [
      [0, -caseHalf - 0.16, 0],
      [0, caseHalf + 0.16, Math.PI],
      [caseHalf + 0.16, 0, Math.PI / 2],
      [-caseHalf - 0.16, 0, -Math.PI / 2],
    ];
    const panels: ModelTransform[] = panelDefs.map(([lx, lz, oldRot]) => {
      const p = caseXZ(lx, lz);
      return { x: p.x, y: fy, z: p.z, rotY: caseRot(oldRot), scale: 1 };
    });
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
    // NW 辺: W → P_b（坂道開口の南西端）と P_a（坂道開口の北東端）→ N（R7: 開口を ±8.95m に拡張）
    const Pb = { x: M_NW.x - qn.x * SLOPE_EDGE_LAT, z: M_NW.z - qn.z * SLOPE_EDGE_LAT };
    const Pa = { x: M_NW.x + qn.x * SLOPE_EDGE_LAT, z: M_NW.z + qn.z * SLOPE_EDGE_LAT };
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
    const rampMat = new THREE.MeshStandardMaterial({ map: rampTex, color: '#c6ad95', roughness: 0.62, metalness: 0.05, emissive: '#2a1b13', emissiveIntensity: 0.2 });
    // R5: 床を低壁の外側まで少し広げ、床端と低壁の間の青い隙間をなくす
    addRibbon(scene, { material: rampMat, points: rampPts, halfW: RAMP.halfW + 0.28, y: rampY, vScale: 3, uvAcross: 2, name: 'ramp-floor' });
    // R5: スロープ両脇を地上高 G まで立ち上がる石積みの擁壁にし、地面裏の空隙（青い抜け）を塞ぐ
    {
      const trenchOff = RAMP.halfW + 0.6; // = 3.2m（開口の縁と一致）
      const stations = 10;
      for (const side of [1, -1]) {
        const off = side * trenchOff;
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i <= stations; i++) {
          const t = i / stations;
          const x = RAMP.x1 + (RAMP.x2 - RAMP.x1) * t + rright.x * off;
          const z = RAMP.z1 + (RAMP.z2 - RAMP.z1) * t + rright.z * off;
          const bottom = rampY(t, 1) - 0.1;
          const top = G + 0.04;
          pos.push(x, bottom, z, x, top, z);
          uv.push((t * rampLen) / 4, (top - bottom) / 4, (t * rampLen) / 4, 0);
          if (i < stations) {
            const a = i * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, courtWallMat);
        m.name = 'ramp-retaining-wall';
        scene.add(m);
        // 擁壁の頂部に沿う笠石と電飾（開口から見たときに連続した光の縁を作る）
        addWallRibbon(scene, { material: mats.creamStone, points: rampPts, offset: off, height: 0.16, y: () => G - 0.1, name: 'ramp-retaining-cap' });
        for (let i = 0; i <= 26; i++) {
          const t = i / 26;
          const x = RAMP.x1 + (RAMP.x2 - RAMP.x1) * t + rright.x * off;
          const z = RAMP.z1 + (RAMP.z2 - RAMP.z1) * t + rright.z * off;
          ctx.addGold(x, G + 0.2, z);
          if (i % 9 === 0) ctx.addSparkle(x, G + 0.24, z);
        }
      }
    }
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
