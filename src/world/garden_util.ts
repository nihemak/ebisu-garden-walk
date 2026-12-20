import * as THREE from 'three';
import type { CollisionWorld } from './collision';
import type { Vec2 } from './layout';

/** 多角形の外周に壁コライダーを追加する（凹多角形も可） */
export function addPolygonColliders(collision: CollisionWorld, pts: Vec2[], tag: string): void {
  collision.addPolygon(pts, tag, true);
}

/** 2 点間の距離 */
export function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** 線分 a→b の左法線（進行方向に対して左。ベクトルは正規化済み） */
export function leftNormal(ax: number, az: number, bx: number, bz: number): Vec2 {
  const dx = bx - ax;
  const dz = bz - az;
  const l = Math.hypot(dx, dz) || 1e-6;
  return { x: dz / l, z: -dx / l };
}

/** 線分 a→b の右法線 */
export function rightNormal(ax: number, az: number, bx: number, bz: number): Vec2 {
  const n = leftNormal(ax, az, bx, bz);
  return { x: -n.x, z: -n.z };
}

/** 多角形の重心（単純平均） */
export function polyCenter(pts: Vec2[]): Vec2 {
  let sx = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p.x;
    sz += p.z;
  }
  return { x: sx / pts.length, z: sz / pts.length };
}

/**
 * ファサード用の自己発光マテリアル。同じテクスチャ・色の組み合わせは 1 つのマテリアルを共有し、
 * 繰り返し回数はジオメトリ側の UV スケール（uvScale）で与える（描画コール削減のため）。
 */
const facadeCache = new Map<string, THREE.MeshBasicMaterial>();
export function makeFacadeMat(
  tex: THREE.Texture,
  opts: { tint?: string; side?: THREE.Side; transparent?: boolean; opacity?: number; depthWrite?: boolean } = {},
): THREE.MeshBasicMaterial {
  const key = `${tex.uuid}|${opts.tint ?? '#ffffff'}|${opts.transparent ?? false}|${opts.opacity ?? 1}`;
  const cached = facadeCache.get(key);
  if (cached) return cached;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  const m = new THREE.MeshBasicMaterial({
    map: tex,
    color: opts.tint ?? '#ffffff',
    side: opts.side ?? THREE.DoubleSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
  });
  facadeCache.set(key, m);
  return m;
}

/** 箱型のファサード建物（UV を uvScale 倍して共有ファサードマテリアルを使う） */
export function addFacadeBlock(
  scene: THREE.Object3D,
  o: { cx: number; cz: number; sx: number; sz: number; y0: number; y1: number; rotY?: number; material: THREE.Material; uvScale?: [number, number]; name?: string },
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(o.sx, o.y1 - o.y0, o.sz);
  const uv = geo.getAttribute('uv');
  if (uv && o.uvScale) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * o.uvScale[0], uv.getY(i) * o.uvScale[1]);
    }
    uv.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(geo, o.material);
  mesh.position.set(o.cx, (o.y0 + o.y1) / 2, o.cz);
  mesh.rotation.y = o.rotY ?? 0;
  mesh.name = o.name ?? 'block';
  scene.add(mesh);
  return mesh;
}

/** 共有マテリアルのキャッシュ（同じキーのマテリアルを 1 つだけ作る） */
const sharedMats = new Map<string, THREE.Material>();
export function sharedMat(key: string, make: () => THREE.Material): THREE.Material {
  const m = sharedMats.get(key);
  if (m) return m;
  const made = make();
  sharedMats.set(key, made);
  return made;
}

export interface PrismOpts {
  /** 平面多角形（x,z） */
  pts: Vec2[];
  y0: number;
  y1: number;
  /** 側面マテリアル */
  side: THREE.Material;
  /** 上ぶた（屋根）マテリアル */
  top: THREE.Material;
  /** 側面の水平 UV の 1 繰り返しあたりの距離（m） */
  uScale?: number;
  /** 屋根の高さ（上ぶたの y） */
  capY?: number;
  name?: string;
  /** 上ぶたを張るか */
  topCap?: boolean;
  /** ファサードテクスチャの繰り返し回数 [横, 縦] */
  uvScale?: [number, number];
}

/**
 * 任意の平面多角形を押し出して角柱を作る（側面は連続した UV でファサードを貼れる）。
 * 上ぶたは THREE.Shape の三角形分割で作成する（凹多角形にも対応）。
 */
export function addPrism(scene: THREE.Object3D, opts: PrismOpts): THREE.Mesh {
  const { pts, y0, y1, side, top } = opts;
  const n = pts.length;
  const uScale = opts.uScale ?? 22;
  const us = opts.uvScale ?? [1, 1];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // 累積距離で u を決める（角ごとにファサードの切れ目が出ないよう外周で連続させる）
  let cum = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const u0 = cum / uScale;
    const u1 = (cum + len) / uScale;
    const base = positions.length / 3;
    positions.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y1, a.z);
    uvs.push(u0 * us[0], 0, u1 * us[0], 0, u1 * us[0], us[1], u0 * us[0], us[1]);
    // 両面表示を前提にした巻き順（表面積さえ正しければ良い）
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    cum += len;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const wallMat = side.clone();
  wallMat.side = THREE.DoubleSide;
  const wallMesh = new THREE.Mesh(geo, wallMat);
  wallMesh.name = opts.name ?? 'prism-wall';
  scene.add(wallMesh);

  if (opts.topCap !== false) {
    const shape = new THREE.Shape();
    shape.moveTo(pts[0].x, -pts[0].z);
    for (let i = 1; i < n; i++) shape.lineTo(pts[i].x, -pts[i].z);
    shape.closePath();
    const capGeo = new THREE.ShapeGeometry(shape);
    capGeo.rotateX(-Math.PI / 2);
    capGeo.translate(0, opts.capY ?? y1, 0);
    const capMesh = new THREE.Mesh(capGeo, top);
    capMesh.name = `${opts.name ?? 'prism'}-roof`;
    scene.add(capMesh);
  }
  return wallMesh;
}

/** 多角形の屋根（上ぶたのみ）を別マテリアルで追加する */
export function addCap(scene: THREE.Object3D, pts: Vec2[], y: number, material: THREE.Material, name = 'roof-cap'): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0].x, -pts[0].z);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, -pts[i].z);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  scene.add(mesh);
  return mesh;
}

export interface LitWindowOpts {
  a: Vec2;
  b: Vec2;
  /** 面する法線（正規化前で可） */
  nx: number;
  nz: number;
  y: number;
  height: number;
  count: number;
  material: THREE.Material;
  /** 窓ごとに素材を切り替える場合のリスト（指定時は material より優先） */
  materials?: THREE.Material[];
  /** 窓の縦横比（幅 / 高さ） */
  aspect?: number;
  /** 端からの余白（m） */
  margin?: number;
  /** 法線方向のオフセット（壁からの距離） */
  offset?: number;
  name?: string;
}

/** 線分 a→b に沿って、指定した向きの店先・窓の平面を並べる（夜の明るい窓辺） */
export function addLitWindows(scene: THREE.Object3D, opts: LitWindowOpts): void {
  const { a, b, y, height, count, material } = opts;
  const materialList = opts.materials && opts.materials.length > 0 ? opts.materials : null;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1e-6;
  const tx = dx / len;
  const tz = dz / len;
  const nl = Math.hypot(opts.nx, opts.nz) || 1;
  const nx = opts.nx / nl;
  const nz = opts.nz / nl;
  const rotY = Math.atan2(nx, nz);
  const margin = opts.margin ?? 1.0;
  const span = Math.max(0.1, len - margin * 2);
  const w = span / count;
  const winW = w * 0.82;
  const winH = height;
  const off = opts.offset ?? 0.06;
  const aspect = opts.aspect ?? 1.15;
  const hh = Math.min(winH, winW * aspect);
  for (let i = 0; i < count; i++) {
    const d = margin + w * (i + 0.5);
    const px = a.x + tx * d + nx * off;
    const pz = a.z + tz * d + nz * off;
    const geo = new THREE.PlaneGeometry(winW, hh);
    const mesh = new THREE.Mesh(geo, materialList ? materialList[i % materialList.length] : material);
    mesh.position.set(px, y, pz);
    mesh.rotation.y = rotY;
    mesh.name = opts.name ?? 'lit-window';
    mesh.renderOrder = 1;
    scene.add(mesh);
  }
}

/** 回転した箱（足元の中心 cx,cz・幅 sx（ローカル x）・奥行 sz（ローカル z）・回転 rotY）を地面から立てる */
export function addBlock(
  scene: THREE.Object3D,
  o: { cx: number; cz: number; sx: number; sz: number; y0: number; y1: number; rotY?: number; material: THREE.Material; name?: string },
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(o.sx, o.y1 - o.y0, o.sz);
  const mesh = new THREE.Mesh(geo, o.material);
  mesh.position.set(o.cx, (o.y0 + o.y1) / 2, o.cz);
  mesh.rotation.y = o.rotY ?? 0;
  mesh.name = o.name ?? 'block';
  scene.add(mesh);
  return mesh;
}

/** 多角形の簡易な面積 */
export function polyArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.z - b.x * a.z;
  }
  return Math.abs(s) / 2;
}

/** 低画質モードで非表示にするマテリアル（applyQuality が material.userData.lowHide を参照する） */
export function markLowHide<T extends THREE.Material>(m: T): T {
  m.userData.lowHide = true;
  return m;
}

/** 雪の共有マテリアル（低画質では非表示） */
export function sharedSnowMat(): THREE.MeshStandardMaterial {
  return sharedMat('snowPile', () =>
    markLowHide(new THREE.MeshStandardMaterial({ color: '#f2f5fb', roughness: 0.95, emissive: '#6b7280', emissiveIntensity: 0.36 })),
  ) as THREE.MeshStandardMaterial;
}

/**
 * 舗装の共有マテリアル。テクスチャは Repeat 前提で、繰り返しはジオメトリの UV 側で与える。
 * - brickWarm: 赤レンガの明るい舗装（プロムナード・坂道・時計広場）
 * - stoneIvory: アイボリーの石畳（シャトー広場・舗装の上書き）
 */
export function sharedPavingMat(tex: THREE.Texture, kind: 'brickWarm' | 'stoneIvory'): THREE.MeshStandardMaterial {
  return sharedMat(`paving:${kind}:${tex.uuid}`, () => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    if (kind === 'brickWarm') {
      return new THREE.MeshStandardMaterial({ map: tex, color: '#c3ab94', roughness: 0.78, metalness: 0.04, emissive: '#2a1c14', emissiveIntensity: 0.2 });
    }
    return new THREE.MeshStandardMaterial({ map: tex, color: '#c4ad92', roughness: 0.76, metalness: 0.02, emissive: '#372a1c', emissiveIntensity: 0.16 });
  }) as THREE.MeshStandardMaterial;
}

/** 平面の舗装（UV を repeatX/repeatY 倍して共有の舗装マテリアルを使う） */
export function addPavingPlane(
  scene: THREE.Object3D,
  material: THREE.Material,
  w: number,
  d: number,
  x: number,
  y: number,
  z: number,
  repeatX: number,
  repeatY: number,
  name: string,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, d);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
  uv.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = name;
  scene.add(mesh);
  return mesh;
}

/**
 * ポリラインに沿って、オフセット offA（高さ yA）とオフセット offB（高さ yB）を結ぶ帯（傾斜した天井・屋根面）を作る。
 * pts の頂点ごとにマイター補正された左右オフセットを使うので、折れ曲がりにも追従する。
 */
export function addBandStrip(
  scene: THREE.Object3D,
  pts: Vec2[],
  offA: number,
  yA: number,
  offB: number,
  yB: number,
  material: THREE.Material,
  name: string,
  uvScaleV = 4,
): THREE.Mesh {
  const A = offsetPolyline(pts, offA);
  const B = offsetPolyline(pts, offB);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let cum = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) cum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    positions.push(A[i].x, yA, A[i].z, B[i].x, yB, B[i].z);
    uvs.push(0, cum / uvScaleV, 1, cum / uvScaleV);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  scene.add(mesh);
  return mesh;
}

/** 左（進行方向に対して左）へ offset だけずらしたポリライン（マイター補正つき） */
export function offsetPolyline(pts: Vec2[], offset: number): Vec2[] {
  const n = pts.length;
  const segs: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1].x - pts[i].x;
    const dz = pts[i + 1].z - pts[i].z;
    const l = Math.hypot(dx, dz) || 1e-6;
    segs.push({ x: dz / l, z: -dx / l }); // 左法線
  }
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) out.push({ x: pts[0].x + segs[0].x * offset, z: pts[0].z + segs[0].z * offset });
    else if (i === n - 1) out.push({ x: pts[n - 1].x + segs[n - 2].x * offset, z: pts[n - 1].z + segs[n - 2].z * offset });
    else {
      const a = segs[i - 1];
      const b = segs[i];
      let nx = a.x + b.x;
      let nz = a.z + b.z;
      const l = Math.hypot(nx, nz) || 1e-6;
      nx /= l;
      nz /= l;
      const dot = nx * b.x + nz * b.z;
      const scale = dot > 0.2 ? 1 / dot : 1;
      out.push({ x: pts[i].x + nx * offset * scale, z: pts[i].z + nz * offset * scale });
    }
  }
  return out;
}

/** 2 点間を結ぶ角材をクォータニオンで配置する（天井のリブ・垂木・梁用） */
export function addChordBox(
  scene: THREE.Object3D,
  p0: { x: number; y: number; z: number },
  p1: { x: number; y: number; z: number },
  thick: number,
  tall: number,
  material: THREE.Material,
  name = 'chord',
): THREE.Mesh | null {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return null;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, tall, thick), material);
  mesh.position.set((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
  mesh.scale.set(len, 1, 1);
  mesh.name = name;
  scene.add(mesh);
  return mesh;
}


/** 足元の舗装に落ちる暖色の光だまり（加算合成の平面。ブルームと併用して夜の濡れた照り返しを演出） */
export function addLightPool(
  scene: THREE.Object3D,
  glowTex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  color: string,
  opacity = 0.28,
  rotY = 0,
): THREE.Mesh {
  const mat = sharedMat(`lightPool:${color}:${opacity}:${glowTex.uuid}`, () =>
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  ) as THREE.MeshBasicMaterial;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(-Math.PI / 2, rotY, 0, 'YXZ');
  mesh.renderOrder = 2;
  mesh.name = 'light-pool';
  scene.add(mesh);
  return mesh;
}


/** オブジェクトの足元に落ちる柔らかい接地影（黒い放射グラデーションの平面。材質を共有してマージされる） */
export function addContactShadow(
  scene: THREE.Object3D,
  glowTex: THREE.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  opacity = 0.28,
  rotY = 0,
): THREE.Mesh {
  const mat = sharedMat(`contactShadow:${opacity}:${glowTex.uuid}`, () =>
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: '#000000',
      transparent: true,
      opacity,
      depthWrite: false,
      toneMapped: false,
    }),
  ) as THREE.MeshBasicMaterial;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(-Math.PI / 2, rotY, 0, 'YXZ');
  mesh.renderOrder = 1;
  mesh.name = 'contact-shadow';
  scene.add(mesh);
  return mesh;
}
