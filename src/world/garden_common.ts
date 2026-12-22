import * as THREE from 'three';
import type { WorldContext } from './context';
import type { CollisionWorld } from './collision';
import { addInstances, addPlane, addSign, type InstanceItem } from './helpers';
import { createRng, type Rng } from './rng';
import { addModelInstances, makeSpiralLights, sampleAssetVertices, type ModelTransform } from './models';
import { addContactShadow, markLowHide, sharedMat, sharedSnowMat } from './garden_util';

export function createPlaneMat(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
  opts: { roughness?: number; metalness?: number; color?: string; basic?: boolean; side?: THREE.Side } = {},
): THREE.Material {
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  if (opts.basic) {
    return new THREE.MeshBasicMaterial({ map: t, color: opts.color ?? '#ffffff', side: opts.side ?? THREE.FrontSide });
  }
  return new THREE.MeshStandardMaterial({
    map: t,
    color: opts.color ?? '#ffffff',
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
}

export interface TreeOpts {
  x: number;
  z: number;
  baseY?: number;
  height: number;
  style?: 'evergreen' | 'platanus';
  lights?: number;
  seed?: number;
  leafScale?: number;
  /** プラタナスの詳細度（既定 low。焦点エリアの並木は high を使う） */
  detail?: 'high' | 'low';
  /** 根元の植え込み（箱）を置くか。B1 の丸プランター用に false も選べる */
  baseCover?: boolean;
  /** 接地影の一辺の長さ（m）。0 で接地影なし（坂道の傾斜地の木など） */
  contactShadow?: number;
}

export interface HutOpts {
  x: number;
  z: number;
  rotY: number;
  shopKey: string;
  width?: number;
  depth?: number;
  height?: number;
  baseY?: number;
  roofHeight?: number;
  collider?: boolean;
  /** R8.15: 'tent' は白い山型テント（時計広場のマルシェ）。既定は従来の木の小屋 */
  style?: 'hut' | 'tent';
}

export interface LampOpts {
  x: number;
  z: number;
  baseY?: number;
  height?: number;
  arm?: boolean;
}

/**
 * ガーデンプレイス内の反復オブジェクト（並木・生垣・街灯・ベンチ・植栽・マルシェ小屋・人々）を
 * インスタンスにまとめて描画するビルダー。1 種類あたり 1 ドローコールに抑える。
 */
export class GardenProps {
  private cookie: Rng = createRng(4242);
  private trunks: InstanceItem[] = [];
  private evergreens: InstanceItem[] = [];
  private goldenLeaves: InstanceItem[] = [];
  private hedges: InstanceItem[] = [];
  private planters: InstanceItem[] = [];
  private topiaries: InstanceItem[] = [];
  private topiaryPots: InstanceItem[] = [];
  private lampPoles: InstanceItem[] = [];
  private lampGlobes: InstanceItem[] = [];
  private lampArms: InstanceItem[] = [];
  private benchSeats: InstanceItem[] = [];
  private benchLegs: InstanceItem[] = [];
  private bodies: InstanceItem[] = [];
  private heads: InstanceItem[] = [];
  private legs: InstanceItem[] = [];
  private hutBodies: InstanceItem[] = [];
  private hutTentBodies: InstanceItem[] = [];
  private hutTentBands: InstanceItem[] = [];
  private hutTentPosts: InstanceItem[] = [];
  private hutRoofs: InstanceItem[] = [];
  private hutCounters: InstanceItem[] = [];
  private hutTimbers: InstanceItem[] = [];
  private hutAwnings: InstanceItem[] = [];
  private hutValances: InstanceItem[] = [];
  private hutShelves: InstanceItem[] = [];
  private hutLanterns: InstanceItem[] = [];
  private hutWreaths: InstanceItem[] = [];
  private hutCrates: InstanceItem[] = [];
  private hutGoods: InstanceItem[] = [];
  private hutSnowCaps: InstanceItem[] = [];
  private hutWindows: { material: THREE.Material; x: number; y: number; z: number; w: number; h: number; rotY: number }[] = [];
  private modelPlatanus: { x: number; z: number; baseY: number; height: number; rotY: number; seed: number; lights: number; leafScale: number; detail: 'high' | 'low'; contactShadow?: number }[] = [];
  private modelBenches: ModelTransform[] = [];
  private modelLamps: ModelTransform[] = [];
  private modelPots: ModelTransform[] = [];
  private readonly ctx: WorldContext;
  private readonly collision: CollisionWorld;

  constructor(ctx: WorldContext) {
    this.ctx = ctx;
    this.collision = ctx.collision;
  }

  /** イルミネーションの並木（常緑 or ゴールドのプラタナス）。プラタナスは Blender 製 GLB を使う */
  addTree(opts: TreeOpts): void {
    const seed = opts.seed ?? Math.floor(this.cookie.range(1, 1e6));
    const rng = createRng(seed);
    const baseY = opts.baseY ?? 0;
    const style = opts.style ?? 'evergreen';
    const h = opts.height;
    const leafScale = opts.leafScale ?? 1;
    const platanusModel = this.ctx.models?.platanus;
    if (style === 'platanus' && platanusModel) {
      this.modelPlatanus.push({
        x: opts.x,
        z: opts.z,
        baseY,
        height: h,
        rotY: rng.range(0, Math.PI * 2),
        seed,
        lights: opts.lights ?? 70,
        leafScale,
        detail: opts.detail ?? 'low',
        contactShadow: opts.contactShadow,
      });
      if (opts.baseCover !== false) {
        this.hedges.push({ x: opts.x, y: baseY + 0.26, z: opts.z, sx: 1.5 * leafScale, sy: 0.45, sz: 1.5 * leafScale });
      }
      return;
    }
    const trunkH = h * (style === 'platanus' ? 0.5 : 0.4);
    const trunkR = 0.16 + h * 0.022;
    this.trunks.push({ x: opts.x, y: baseY + trunkH / 2, z: opts.z, sx: trunkR, sy: trunkH, sz: trunkR });
    // 枝先の葉の塊（7〜8 個でふっくらと重ねる）
    const blobs = style === 'platanus' ? 8 : 7;
    const canopyCenterY = baseY + trunkH + h * 0.26;
    const canopyR = h * (style === 'platanus' ? 0.3 : 0.26) * leafScale;
    for (let i = 0; i < blobs; i++) {
      const ang = (i / blobs) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const rr = i === 0 ? 0 : canopyR * rng.range(0.4, 0.78);
      const bx = opts.x + Math.cos(ang) * rr;
      const bz = opts.z + Math.sin(ang) * rr;
      const by = canopyCenterY + (i === 0 ? 0 : rng.range(-0.55, 0.65) * canopyR);
      const sc = canopyR * (i === 0 ? 1 : rng.range(0.48, 0.78));
      const tint =
        style === 'platanus'
          ? rng.pick(['#a67c3a', '#b99044', '#8f6b32', '#c9a050', '#8a6a2f'])
          : rng.pick(['#234432', '#2b533b', '#1c3a29', '#315c40', '#1f3d2b']);
      const item: InstanceItem = { x: bx, y: by, z: bz, sx: sc, sy: sc * rng.range(0.74, 0.96), sz: sc, color: tint };
      if (style === 'platanus') this.goldenLeaves.push(item);
      else this.evergreens.push(item);
    }
    // 根元の植え込み
    this.hedges.push({ x: opts.x, y: baseY + 0.28, z: opts.z, sx: 1.6 * leafScale, sy: 0.55, sz: 1.6 * leafScale });
    // 金色のイルミネーション（幹にらせん＋葉の塊の表面に沿って配置）
    // ※葉の内側に置くと葉に隠れて見えなくなるため、葉の表面すぐ外側に置く
    const blobCenters: { x: number; y: number; z: number; r: number }[] = [];
    {
      let bi = 0;
      // addTree 前半で作った葉の塊と同じ乱数系列を再現できないため、代表的な球面に配置する
      for (let i = 0; i < blobs; i++) {
        const ang = (i / blobs) * Math.PI * 2 + 0.3;
        const rr = i === 0 ? 0 : canopyR * 0.62;
        const sc = canopyR * (i === 0 ? 1 : 0.72);
        blobCenters.push({ x: opts.x + Math.cos(ang) * rr, y: canopyCenterY + (i === 0 ? 0.15 : -0.1) * canopyR, z: opts.z + Math.sin(ang) * rr, r: sc });
        bi++;
      }
    }
    const lights = opts.lights ?? 70;
    if (lights > 0) {
      const trunkLights = Math.round(lights * 0.22);
      for (let i = 0; i < trunkLights; i++) {
        const t = i / Math.max(1, trunkLights - 1);
        const y = baseY + 0.5 + t * (trunkH + h * 0.18);
        const ang = t * Math.PI * 7 + this.cookie.range(0, 0.5);
        const r = trunkR + 0.12 + (1 - t) * 0.1;
        this.ctx.addGold(opts.x + Math.cos(ang) * r, y, opts.z + Math.sin(ang) * r);
        if (i % 4 === 0) this.ctx.addSparkle(opts.x + Math.cos(ang) * r, y, opts.z + Math.sin(ang) * r);
      }
      const canopyLights = lights - trunkLights;
      for (let i = 0; i < canopyLights; i++) {
        const b = blobCenters[i % blobCenters.length];
        const theta = rng.range(0, Math.PI * 2);
        const phi = Math.acos(2 * rng.next() - 1);
        // 葉の表面のすぐ外側（やや外側にばらつかせる）
        const rr = b.r * rng.range(1.0, 1.16);
        const dx = Math.sin(phi) * Math.cos(theta) * rr;
        const dz = Math.sin(phi) * Math.sin(theta) * rr;
        const dy = Math.cos(phi) * rr * 0.9;
        const px = b.x + dx;
        const py = b.y + dy;
        const pz = b.z + dz;
        this.ctx.addGold(px, py, pz);
        if (rng.chance(0.16)) this.ctx.addSparkle(px, py, pz);
      }
    }
  }

  /** 生垣・低い壁の植え込み（線分に沿って 1 箱） */
  addHedgeLine(x1: number, z1: number, x2: number, z2: number, depth = 1.0, height = 1.0, baseY = 0, withCollider = true, planter = true): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1e-6;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const rotY = -Math.atan2(dz, dx);
    this.hedges.push({ x: cx, y: baseY + height / 2 + 0.25, z: cz, sx: len, sy: height, sz: depth, rotY });
    if (planter) {
      this.planters.push({ x: cx, y: baseY + 0.16, z: cz, sx: len + 0.25, sy: 0.32, sz: depth + 0.25, rotY });
    }
    if (withCollider) {
      this.collision.addWall(x1, z1, x2, z2, 'hedge');
    }
  }

  addHedgeBox(cx: number, cz: number, sx: number, sz: number, height = 0.9, baseY = 0, withCollider = true, planter = true): void {
    this.hedges.push({ x: cx, y: baseY + height / 2 + 0.25, z: cz, sx, sy: height, sz });
    if (planter) this.planters.push({ x: cx, y: baseY + 0.16, z: cz, sx: sx + 0.25, sy: 0.32, sz: sz + 0.25 });
    if (withCollider) this.collision.addBoxCenter(cx, cz, sx, sz, 'hedge');
  }

  addPlanterBox(cx: number, cz: number, sx: number, sz: number, height = 0.6, baseY = 0): void {
    this.planters.push({ x: cx, y: baseY + height / 2, z: cz, sx, sy: height, sz });
  }

  addTopiary(x: number, z: number, baseY = 0, height = 1.8): void {
    if (this.ctx.models?.pottedPlant) {
      this.addPottedPlant(x, z, baseY, height / 1.42, (x * 1.7 + z * 0.9) % (Math.PI * 2));
      return;
    }
    this.topiaryPots.push({ x, y: baseY + 0.28, z, sx: 0.55, sy: 0.56, sz: 0.55 });
    this.topiaries.push({ x, y: baseY + 0.5 + height / 2, z, sx: 0.62, sy: height, sz: 0.62 });
  }

  /** テラコッタの植木鉢＋植栽（Blender 製 GLB） */
  addPottedPlant(x: number, z: number, baseY = 0, scale = 1, rotY = 0): void {
    this.modelPots.push({ x, y: baseY, z, rotY, scale });
    addContactShadow(this.ctx.scene, this.ctx.tex.glow, x, baseY + 0.032, z, 1.05 * scale, 1.05 * scale, 0.3);
    this.ctx.addSparkle(x, baseY + 1.12 * scale, z);
  }

  addLamp(opts: LampOpts): void {
    const baseY = opts.baseY ?? 0;
    const h = opts.height ?? 4.1;
    if (this.ctx.models?.lamp) {
      // モデルのガラス球中心が高さ 4.52m の位置にあるため、globe が baseY + h + 0.12 に来るようスケールする
      const scale = (h + 0.12) / 4.52;
      const rotY = ((opts.x * 1.31 + opts.z * 0.77) % 1) * Math.PI * 2;
      this.modelLamps.push({ x: opts.x, y: baseY, z: opts.z, rotY, scale });
      if (opts.arm) this.ctx.addSparkle(opts.x + 0.38, baseY + h - 0.45, opts.z);
      this.ctx.addSparkle(opts.x, baseY + h + 0.12, opts.z);
      return;
    }
    this.lampPoles.push({ x: opts.x, y: baseY + h / 2, z: opts.z, sx: 0.075, sy: h, sz: 0.075 });
    this.lampGlobes.push({ x: opts.x, y: baseY + h + 0.12, z: opts.z, sx: 0.3, sy: 0.34, sz: 0.3 });
    if (opts.arm) {
      this.lampArms.push({ x: opts.x, y: baseY + h - 0.35, z: opts.z, sx: 0.7, sy: 0.06, sz: 0.06 });
      this.ctx.addSparkle(opts.x + 0.38, baseY + h - 0.45, opts.z);
    }
    this.ctx.addSparkle(opts.x, baseY + h + 0.12, opts.z);
  }

  addBench(x: number, z: number, rotY = 0, baseY = 0): void {
    if (this.ctx.models?.bench) {
      this.modelBenches.push({ x, y: baseY, z, rotY, scale: 1 });
      addContactShadow(this.ctx.scene, this.ctx.tex.glow, x, baseY + 0.035, z, 2.35, 1.0, 0.28, rotY);
      return;
    }
    this.benchSeats.push({ x, y: baseY + 0.46, z, sx: 1.9, sy: 0.1, sz: 0.52, rotY });
    for (const off of [-0.72, 0.72]) {
      const dx = Math.cos(rotY) * off;
      const dz = -Math.sin(rotY) * off;
      this.benchLegs.push({ x: x + dx, y: baseY + 0.22, z: z + dz, sx: 0.1, sy: 0.44, sz: 0.46, rotY });
    }
  }

  addPerson(x: number, z: number, baseY = 0, scale = 1): void {
    const rng = this.cookie;
    const h = rng.range(1.55, 1.78) * scale;
    const coat = rng.pick(['#252a33', '#3a2e29', '#2c3831', '#3e3330', '#1f242c', '#4a3b30', '#5a4030', '#2a2f3a']);
    this.bodies.push({ x, y: baseY + h * 0.42, z, sx: 0.42 * scale, sy: h * 0.82, sz: 0.32 * scale, color: coat });
    this.heads.push({ x, y: baseY + h * 0.9, z, sx: 0.24 * scale, sy: 0.27 * scale, sz: 0.24 * scale, color: rng.pick(['#caa88a', '#b89578', '#dabda2']) });
    this.legs.push({ x, y: baseY + h * 0.22, z, sx: 0.32 * scale, sy: h * 0.44, sz: 0.26 * scale, color: '#22262c' });
  }

  /** 木製のマルシェ小屋（創作の店） */
  addHut(ctx: WorldContext, opts: HutOpts): void {
    const rng = this.cookie;
    const width = opts.width ?? 2.8;
    const depth = opts.depth ?? 2.4;
    const h = opts.height ?? 2.3;
    const baseY = opts.baseY ?? 0;
    const tent = opts.style === 'tent';
    const roofH = opts.roofHeight ?? (tent ? 1.65 : 1.15);
    const roofScale = tent ? 0.94 : 0.82;
    if (tent) {
      // 白い山型テント（パゴダ型）: 白い布の壁＋張り出した屋根の軒＋白い柱
      this.hutTentBodies.push({ x: opts.x, y: baseY + h / 2, z: opts.z, sx: width, sy: h, sz: depth, rotY: opts.rotY });
      this.hutTentBands.push({ x: opts.x, y: baseY + h + 0.07, z: opts.z, sx: width + 0.18, sy: 0.14, sz: depth + 0.18, rotY: opts.rotY });
    } else {
      this.hutBodies.push({ x: opts.x, y: baseY + h / 2, z: opts.z, sx: width, sy: h, sz: depth, rotY: opts.rotY });
      this.hutCounters.push({ x: opts.x, y: baseY + h + 0.06, z: opts.z, sx: width + 0.5, sy: 0.14, sz: depth + 0.5, rotY: opts.rotY });
    }
    this.hutRoofs.push({ x: opts.x, y: baseY + h + 0.14 + roofH / 2, z: opts.z, sx: width * roofScale, sy: roofH, sz: depth * roofScale, rotY: opts.rotY });
    // R5: 白いテント屋根の上側に雪の帽子を重ねる（頂点は同じ、上から 5 割を雪で覆う）
    this.hutSnowCaps.push({ x: opts.x, y: baseY + h + 0.14 + roofH * 0.75, z: opts.z, sx: width * roofScale * 0.56, sy: roofH * 0.52, sz: depth * roofScale * 0.56, rotY: opts.rotY });
    // 正面の窓（店先テクスチャ）
    const nx = Math.sin(opts.rotY);
    const nz = Math.cos(opts.rotY);
    const tx = Math.cos(opts.rotY);
    const tz = -Math.sin(opts.rotY);
    const frontDist = depth / 2 + 0.03;
    const winX = opts.x + nx * frontDist;
    const winZ = opts.z + nz * frontDist;
    const mat = ctx.mats[`shop_${opts.shopKey}`] ?? ctx.mats.shop_lumi;
    this.hutWindows.push({ material: mat, x: winX, y: baseY + h * 0.52, z: winZ, w: width * 0.84, h: h * 0.58, rotY: opts.rotY });
    // 木骨の柱（正面の左右）と店先のカウンター棚
    for (const side of [-1, 1]) {
      const along = side * (width / 2 - 0.12);
      const post = { x: opts.x + tx * along + nx * (frontDist + 0.02), y: baseY + h * 0.5, z: opts.z + tz * along + nz * (frontDist + 0.02), sx: 0.16, rotY: opts.rotY };
      if (tent) this.hutTentPosts.push({ ...post, sx: 0.1, sy: h, sz: 0.1 });
      else this.hutTimbers.push({ ...post, sx: 0.16, sy: h, sz: 0.16 });
    }
    this.hutShelves.push({ x: opts.x + nx * (frontDist + 0.2), y: baseY + h * 0.24, z: opts.z + nz * (frontDist + 0.2), sx: width * 0.9, sy: 0.12, sz: 0.42, rotY: opts.rotY });
    if (!tent) {
      // 縞の日除け（クリームのオーニング＋緑の垂れ飾り）— 山型テントでは屋根の軒が庇になる
      this.hutAwnings.push({ x: opts.x + nx * (frontDist + 0.4), y: baseY + h * 0.85, z: opts.z + nz * (frontDist + 0.4), sx: width * 0.96, sy: 0.1, sz: 0.75, rotY: opts.rotY });
      this.hutValances.push({ x: opts.x + nx * (frontDist + 0.78), y: baseY + h * 0.85 - 0.16, z: opts.z + nz * (frontDist + 0.78), sx: width * 0.96, sy: 0.28, sz: 0.06, rotY: opts.rotY });
    }
    // 正面を照らす暖色のランタン 2 灯と日除けの電飾
    const lanternOut = tent ? frontDist + 0.3 : frontDist + 0.62;
    for (const side of [-1, 1]) {
      const along = side * (width / 2 - 0.42);
      const lx = opts.x + tx * along + nx * lanternOut;
      const lz = opts.z + tz * along + nz * lanternOut;
      this.hutLanterns.push({ x: lx, y: baseY + h * 0.8, z: lz, sx: 0.11, sy: 0.14, sz: 0.11 });
      this.ctx.addSparkle(lx, baseY + h * 0.8, lz);
    }
    for (let k = 0; k < 7; k++) {
      const along = (k / 6 - 0.5) * width * 0.92;
      const px = opts.x + tx * along + nx * (frontDist + 0.8);
      const pz = opts.z + tz * along + nz * (frontDist + 0.8);
      this.ctx.addGold(px, baseY + h * 0.84, pz);
    }
    // R5: リース（日除けの垂れ飾りの中央）とカウンター上の木箱・商品
    {
      const wreathOut = tent ? frontDist + 0.05 : frontDist + 0.83;
      const wreathY = tent ? baseY + h - 0.2 : baseY + h * 0.84 - 0.16;
      const wx = opts.x + nx * wreathOut;
      const wz = opts.z + nz * wreathOut;
      this.hutWreaths.push({ x: wx, y: wreathY, z: wz, sx: 0.13, sy: 0.13, sz: 0.13, rotY: opts.rotY });
      // 小さな赤い実と金の粒をリースに添える
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        this.ctx.addGold(wx + tx * Math.cos(a) * 0.13, wreathY + Math.sin(a) * 0.13, wz + tz * Math.cos(a) * 0.13);
      }
      // 棚の上の木箱 2 個と商品（瓶・缶・箱）
      const shelfY = baseY + h * 0.24 + 0.14;
      const shelfZ = frontDist + 0.28;
      for (const side of [-1, 1]) {
        const lx = side * width * 0.28;
        this.hutCrates.push({
          x: opts.x + tx * lx + nx * shelfZ,
          y: shelfY + 0.11,
          z: opts.z + tz * lx + nz * shelfZ,
          sx: rng.range(0.24, 0.36),
          sy: rng.range(0.16, 0.22),
          sz: 0.28,
          rotY: opts.rotY,
          color: rng.pick(['#7a4a28', '#6a3e20', '#8a5a32']),
        });
      }
      for (let k = 0; k < 7; k++) {
        const lx = (k / 6 - 0.5) * width * 0.74 + rng.range(-0.08, 0.08);
        const isBottle = k % 2 === 0;
        this.hutGoods.push({
          x: opts.x + tx * lx + nx * (shelfZ + (isBottle ? 0.02 : -0.02)),
          y: shelfY + (isBottle ? 0.2 : 0.1),
          z: opts.z + tz * lx + nz * (shelfZ + 0.02),
          sx: isBottle ? 0.055 : 0.09,
          sy: isBottle ? 0.26 : 0.14,
          sz: isBottle ? 0.055 : 0.09,
          rotY: opts.rotY,
          color: rng.pick(['#c0392b', '#d4a545', '#3f7a4c', '#f1e2c0', '#8b3a3a', '#e0b060']),
        });
      }
    }
    // 屋根の縁に沿った金色の電飾
    for (const side of [-1, 1]) {
      const along = side * (width * 0.46);
      const tx = Math.cos(opts.rotY) * along;
      const tz = -Math.sin(opts.rotY) * along;
      for (let k = 0; k < 5; k++) {
        const f = (k / 4 - 0.5) * (depth * 0.95);
        this.ctx.addGold(opts.x + tx + nx * f, baseY + h + 0.18 + roofH * 0.35, opts.z + tz + nz * f);
      }
    }
    // カウンター上の小さな灯り
    this.ctx.addSparkle(opts.x + nx * (frontDist + 0.3), baseY + h * 0.8, opts.z + nz * (frontDist + 0.3));
    addContactShadow(ctx.scene, ctx.tex.glow, opts.x + nx * 0.2, baseY + 0.03, opts.z + nz * 0.2, width + 1.9, depth + 1.9, 0.34, opts.rotY);
    if (opts.collider !== false) {
      // 軸対称に近い配置なので AABB で近似（回転が 0 か ±90° の想定）
      const halfA = Math.max(width, depth) / 2 + 0.1;
      const halfB = Math.min(width, depth) / 2 + 0.1;
      this.collision.addBox(opts.x - halfA, opts.x + halfA, opts.z - halfB, opts.z + halfB, 'market-hut');
    }
  }

  /** インスタンスを構築してシーンに追加 */
  flush(scene: THREE.Object3D): void {
    const mats = this.ctx.mats;
    const models = this.ctx.models;
    // ---- Blender 製 GLB アセット（プラタナス・ベンチ・街灯・植木鉢） ----
    if (models) {
      // ゴールドのプラタナス並木（葉の頂点から電飾を採取し、幹にらせんの電球を巻く）
      if (this.modelPlatanus.length > 0 && models.platanus) {
        const highTransforms: ModelTransform[] = [];
        const lowTransforms: ModelTransform[] = [];
        for (let ti = 0; ti < this.modelPlatanus.length; ti++) {
          const t = this.modelPlatanus[ti];
          const scale = (t.height / 7.64) * t.leafScale;
          const tr: ModelTransform = { x: t.x, y: t.baseY, z: t.z, rotY: t.rotY, scale };
          // R5: 足元に柔らかい接地影を落とす（坂道の傾斜地の木は 0 で無効）
          const shadowSize = t.contactShadow ?? 4.4 * scale;
          if (shadowSize > 0) {
            addContactShadow(scene, this.ctx.tex.glow, t.x, t.baseY + 0.04, t.z, shadowSize, shadowSize, 0.24);
          }
          const asset = t.detail === 'high' ? models.platanus : models.platanusLow ?? models.platanus;
          if (t.detail === 'high') highTransforms.push(tr);
          else lowTransforms.push(tr);
          // 葉カードの表面に沿った暖色の電飾（透過部分を避けて採取する）
          const leafCount = Math.max(130, Math.round(t.lights * 4.2));
          const pts = sampleAssetVertices(
            asset,
            ['leaf_card_gold', 'leaf_card_amber', 'leaf_card_deep'],
            tr,
            leafCount,
            t.seed * 17 + 3,
            { radialCenter: { x: t.x, z: t.z }, radialOffset: 0.09 * scale, yOffset: 0.0, uvEllipse: true },
          );
          const gp = this.ctx.goldPoints;
          const sp = this.ctx.sparklePoints;
          for (let i = 0; i < pts.length; i += 3) {
            gp.push(pts[i], pts[i + 1], pts[i + 2]);
            if ((i / 3) % 7 === 0) sp.push(pts[i], pts[i + 1] + 0.03, pts[i + 2]);
          }
          // 幹をらせん状に巻く電飾（根元から枝分かれ付近まで）
          const trunkH = t.height * 0.56;
          const spiral = makeSpiralLights(
            t.x,
            t.z,
            t.baseY,
            trunkH,
            (u) => 0.24 * scale * (1 - 0.82 * u) + 0.10 * scale + 0.08 * u * scale,
            Math.round(120 * scale),
            t.seed * 23 + 9,
            6,
          );
          for (let i = 0; i < spiral.length; i += 3) {
            gp.push(spiral[i], spiral[i + 1], spiral[i + 2]);
            if ((i / 3) % 5 === 0) sp.push(spiral[i], spiral[i + 1] + 0.02, spiral[i + 2]);
          }
        }
        if (highTransforms.length > 0) addModelInstances(scene, models.platanus, highTransforms, 'platanus-model-high');
        if (lowTransforms.length > 0) addModelInstances(scene, models.platanusLow ?? models.platanus, lowTransforms, 'platanus-model-low');
      }
      if (this.modelBenches.length > 0) {
        addModelInstances(scene, models.bench, this.modelBenches, 'bench-model');
      }
      if (this.modelLamps.length > 0) {
        addModelInstances(scene, models.lamp, this.modelLamps, 'lamp-model');
      }
      if (this.modelPots.length > 0) {
        addModelInstances(scene, models.pottedPlant, this.modelPots, 'potted-plant-model');
      }
    }
    const instColor = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    const leafEverMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, emissive: '#1b3324', emissiveIntensity: 0.6 });
    const leafGoldMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, emissive: '#3a2a12', emissiveIntensity: 0.65 });
    // 幹
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    addInstances(scene, cyl, mats.trunk, this.trunks, 'garden-trunks');
    // 葉（常緑・プラタナス）
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    addInstances(scene, blobGeo, leafEverMat, this.evergreens, 'garden-evergreens');
    addInstances(scene, blobGeo, leafGoldMat, this.goldenLeaves, 'garden-platanus-leaves');
    // 生垣・植栽
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    addInstances(scene, boxGeo, mats.foliageLit, this.hedges, 'garden-hedges');
    // R8.20: 植栽枡はローズ石へ統一
    addInstances(scene, boxGeo, mats.b5RoseStone, this.planters, 'garden-planters');
    const cone = new THREE.ConeGeometry(1, 1, 10);
    addInstances(scene, cone, mats.foliage, this.topiaries, 'garden-topiaries');
    addInstances(scene, cyl, mats.b5RoseStone, this.topiaryPots, 'garden-topiary-pots');
    // 街灯
    addInstances(scene, cyl, mats.metalDark, this.lampPoles, 'garden-lamp-poles');
    addInstances(scene, new THREE.SphereGeometry(1, 12, 8), mats.glowSoft, this.lampGlobes, 'garden-lamp-globes');
    addInstances(scene, boxGeo, mats.metalDark, this.lampArms, 'garden-lamp-arms');
    // ベンチ（R8.20: クリーム石の座面＋青緑の脚へ統一）
    addInstances(scene, boxGeo, mats.b5CreamTrim, this.benchSeats, 'garden-bench-seats');
    addInstances(scene, boxGeo, mats.b5TealSteel, this.benchLegs, 'garden-bench-legs');
    // R8.20: 植栽枡とベンチに積もる雪帽子（1 回のインスタンス描画。低画質では省略）
    {
      const snowCaps: InstanceItem[] = [];
      for (const hg of this.hedges) {
        const w = (hg.sx ?? 1) * 0.47;
        const d = (hg.sz ?? 1) * 0.47;
        if (w < 0.08 || d < 0.08) continue;
        snowCaps.push({ x: hg.x, y: (hg.y ?? 0) + (hg.sy ?? 0.5) * 0.5 + 0.02, z: hg.z, sx: w, sy: 0.05, sz: d, rotY: hg.rotY ?? 0 });
      }
      for (const bs of this.benchSeats) {
        snowCaps.push({ x: bs.x, y: bs.y + (bs.sy ?? 0.1) * 0.5 + 0.02, z: bs.z, sx: (bs.sx ?? 1.9) * 0.45, sy: 0.05, sz: (bs.sz ?? 0.52) * 0.42, rotY: bs.rotY ?? 0 });
      }
      for (const mb of this.modelBenches) {
        const rot = mb.rotY ?? 0;
        const c = Math.cos(rot);
        const sn = Math.sin(rot);
        for (const off of [-0.4, 0.4]) {
          snowCaps.push({ x: mb.x + c * off, y: (mb.y ?? 0) + 0.56, z: mb.z - sn * off, sx: 0.42, sy: 0.055, sz: 0.2, rotY: rot });
        }
      }
      if (snowCaps.length > 0) {
        const snowLow = markLowHide(sharedSnowMat().clone());
        addInstances(scene, new THREE.SphereGeometry(1, 8, 5), snowLow, snowCaps, 'street-snow-caps');
      }
    }
    // 人々
    addInstances(scene, new THREE.CylinderGeometry(0.5, 0.62, 1, 8), instColor, this.bodies, 'garden-people-bodies');
    addInstances(scene, new THREE.SphereGeometry(0.5, 10, 8), instColor, this.heads, 'garden-people-heads');
    addInstances(scene, boxGeo, instColor, this.legs, 'garden-people-legs');
    // マルシェ小屋
    addInstances(scene, boxGeo, mats.wood, this.hutBodies, 'market-hut-bodies');
    addInstances(scene, boxGeo, mats.woodDark, this.hutCounters, 'market-hut-counters');
    const roofGeo = new THREE.ConeGeometry(1, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    const tentMat = sharedMat('marketTentWhite', () =>
      new THREE.MeshStandardMaterial({ color: '#f2ead8', roughness: 0.82, emissive: '#857656', emissiveIntensity: 0.55 }),
    ) as THREE.Material;
    const tentCanvasMat = sharedMat('marketTentCanvas', () =>
      new THREE.MeshStandardMaterial({ color: '#ece3cf', roughness: 0.88, emissive: '#7d6c50', emissiveIntensity: 0.5 }),
    ) as THREE.Material;
    addInstances(scene, boxGeo, tentCanvasMat, this.hutTentBodies, 'market-tent-bodies');
    addInstances(scene, boxGeo, mats.creamStone, this.hutTentBands, 'market-tent-eave-bands');
    addInstances(scene, boxGeo, mats.creamStone, this.hutTentPosts, 'market-tent-posts');
    addInstances(scene, roofGeo, tentMat, this.hutRoofs, 'market-hut-roofs');
    addInstances(scene, roofGeo, sharedSnowMat(), this.hutSnowCaps, 'market-hut-roof-snow');
    addInstances(scene, boxGeo, mats.woodDark, this.hutTimbers, 'market-hut-timbers');
    addInstances(scene, boxGeo, mats.creamStone, this.hutAwnings, 'market-hut-awnings');
    addInstances(scene, boxGeo, mats.tealMetal, this.hutValances, 'market-hut-valances');
    addInstances(scene, boxGeo, mats.woodDark, this.hutShelves, 'market-hut-shelves');
    addInstances(scene, new THREE.SphereGeometry(1, 10, 8), mats.glowSoft, this.hutLanterns, 'market-hut-lanterns');
    addInstances(scene, new THREE.TorusGeometry(1, 0.2, 6, 14), mats.foliageLit, this.hutWreaths, 'market-hut-wreaths');
    const goodsMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.08 });
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), goodsMat, this.hutCrates, 'market-hut-crates');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 8), goodsMat, this.hutGoods, 'market-hut-goods');
    for (let i = 0; i < this.hutWindows.length; i++) {
      const w = this.hutWindows[i];
      addPlane(scene, w.material, w.w, w.h, w.x, w.y, w.z, w.rotY, 0, `market-hut-window-${i}`);
    }
  }
}

/** ガーデンプレイス内のサインを配置する小さなヘルパー */
export function addGardenSign(
  ctx: WorldContext,
  key: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
): void {
  const mat = ctx.mats[`sign_${key}`];
  if (mat) addSign(ctx.scene, mat, w, h, x, y, z, rotY, `sign-${key}`);
}
