import * as THREE from 'three';
import type { WorldContext } from './context';
import type { CollisionWorld } from './collision';
import { addInstances, addPlane, addSign, type InstanceItem } from './helpers';
import { createRng, type Rng } from './rng';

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
  private hutRoofs: InstanceItem[] = [];
  private hutCounters: InstanceItem[] = [];
  private hutWindows: { material: THREE.Material; x: number; y: number; z: number; w: number; h: number; rotY: number }[] = [];
  private readonly ctx: WorldContext;
  private readonly collision: CollisionWorld;

  constructor(ctx: WorldContext) {
    this.ctx = ctx;
    this.collision = ctx.collision;
  }

  /** イルミネーションの並木（常緑 or プラタナス風） */
  addTree(opts: TreeOpts): void {
    const rng = createRng(opts.seed ?? Math.floor(this.cookie.range(1, 1e6)));
    const baseY = opts.baseY ?? 0;
    const style = opts.style ?? 'evergreen';
    const h = opts.height;
    const leafScale = opts.leafScale ?? 1;
    const trunkH = h * (style === 'platanus' ? 0.5 : 0.4);
    const trunkR = 0.16 + h * 0.022;
    this.trunks.push({ x: opts.x, y: baseY + trunkH / 2, z: opts.z, sx: trunkR, sy: trunkH, sz: trunkR });
    // 枝先の葉の塊（3〜5 個）
    const blobs = style === 'platanus' ? 4 : 3;
    const canopyCenterY = baseY + trunkH + h * 0.24;
    const canopyR = h * (style === 'platanus' ? 0.3 : 0.25) * leafScale;
    for (let i = 0; i < blobs; i++) {
      const ang = (i / blobs) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const rr = i === 0 ? 0 : canopyR * rng.range(0.45, 0.7);
      const bx = opts.x + Math.cos(ang) * rr;
      const bz = opts.z + Math.sin(ang) * rr;
      const by = canopyCenterY + (i === 0 ? 0 : rng.range(-0.3, 0.5) * canopyR);
      const sc = canopyR * (i === 0 ? 1 : rng.range(0.62, 0.85));
      const tint =
        style === 'platanus'
          ? rng.pick(['#8f6b32', '#a47a38', '#7c5a2b', '#b38842'])
          : rng.pick(['#1e3a29', '#244631', '#193222', '#2a4c34']);
      const item: InstanceItem = { x: bx, y: by, z: bz, sx: sc, sy: sc * rng.range(0.78, 1.0), sz: sc, color: tint };
      if (style === 'platanus') this.goldenLeaves.push(item);
      else this.evergreens.push(item);
    }
    // 根元の植え込み
    this.hedges.push({ x: opts.x, y: baseY + 0.28, z: opts.z, sx: 1.6 * leafScale, sy: 0.55, sz: 1.6 * leafScale });
    // 金色のイルミネーション（幹にらせん＋樹冠に分布）
    const lights = opts.lights ?? 70;
    if (lights > 0) {
      const trunkLights = Math.round(lights * 0.28);
      for (let i = 0; i < trunkLights; i++) {
        const t = i / Math.max(1, trunkLights - 1);
        const y = baseY + 0.5 + t * (trunkH + h * 0.22);
        const ang = t * Math.PI * 7 + this.cookie.range(0, 0.5);
        const r = trunkR + 0.1 + (1 - t) * 0.12;
        this.ctx.addGold(opts.x + Math.cos(ang) * r, y, opts.z + Math.sin(ang) * r);
      }
      const canopyLights = lights - trunkLights;
      for (let i = 0; i < canopyLights; i++) {
        const u = rng.next();
        const v = rng.next();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const rr = canopyR * 0.9 * Math.pow(rng.next(), 0.45);
        const dx = Math.sin(phi) * Math.cos(theta) * rr;
        const dz = Math.sin(phi) * Math.sin(theta) * rr;
        const dy = Math.cos(phi) * rr * 0.85;
        this.ctx.addGold(opts.x + dx, canopyCenterY + dy, opts.z + dz);
        if (rng.chance(0.14)) this.ctx.addSparkle(opts.x + dx, canopyCenterY + dy, opts.z + dz);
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
    this.topiaryPots.push({ x, y: baseY + 0.28, z, sx: 0.55, sy: 0.56, sz: 0.55 });
    this.topiaries.push({ x, y: baseY + 0.5 + height / 2, z, sx: 0.62, sy: height, sz: 0.62 });
  }

  addLamp(opts: LampOpts): void {
    const baseY = opts.baseY ?? 0;
    const h = opts.height ?? 4.1;
    this.lampPoles.push({ x: opts.x, y: baseY + h / 2, z: opts.z, sx: 0.075, sy: h, sz: 0.075 });
    this.lampGlobes.push({ x: opts.x, y: baseY + h + 0.12, z: opts.z, sx: 0.3, sy: 0.34, sz: 0.3 });
    if (opts.arm) {
      this.lampArms.push({ x: opts.x, y: baseY + h - 0.35, z: opts.z, sx: 0.7, sy: 0.06, sz: 0.06 });
      this.ctx.addSparkle(opts.x + 0.38, baseY + h - 0.45, opts.z);
    }
    this.ctx.addSparkle(opts.x, baseY + h + 0.12, opts.z);
  }

  addBench(x: number, z: number, rotY = 0, baseY = 0): void {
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
    const width = opts.width ?? 2.8;
    const depth = opts.depth ?? 2.4;
    const h = opts.height ?? 2.3;
    const baseY = opts.baseY ?? 0;
    const roofH = opts.roofHeight ?? 1.15;
    this.hutBodies.push({ x: opts.x, y: baseY + h / 2, z: opts.z, sx: width, sy: h, sz: depth, rotY: opts.rotY });
    this.hutCounters.push({ x: opts.x, y: baseY + h + 0.06, z: opts.z, sx: width + 0.5, sy: 0.14, sz: depth + 0.5, rotY: opts.rotY });
    this.hutRoofs.push({ x: opts.x, y: baseY + h + 0.14 + roofH / 2, z: opts.z, sx: width * 0.82, sy: roofH, sz: depth * 0.82, rotY: opts.rotY });
    // 正面の窓（店先テクスチャ）
    const nx = Math.sin(opts.rotY);
    const nz = Math.cos(opts.rotY);
    const frontDist = depth / 2 + 0.03;
    const winX = opts.x + nx * frontDist;
    const winZ = opts.z + nz * frontDist;
    const mat = ctx.mats[`shop_${opts.shopKey}`] ?? ctx.mats.shop_lumi;
    this.hutWindows.push({ material: mat, x: winX, y: baseY + h * 0.56, z: winZ, w: width * 0.84, h: h * 0.68, rotY: opts.rotY });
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
    const instColor = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    // 幹
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    addInstances(scene, cyl, mats.trunk, this.trunks, 'garden-trunks');
    // 葉（常緑・プラタナス）
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    addInstances(scene, blobGeo, instColor, this.evergreens, 'garden-evergreens');
    addInstances(scene, blobGeo, instColor, this.goldenLeaves, 'garden-platanus-leaves');
    // 生垣・植栽
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    addInstances(scene, boxGeo, mats.foliageLit, this.hedges, 'garden-hedges');
    addInstances(scene, boxGeo, mats.stoneDark, this.planters, 'garden-planters');
    const cone = new THREE.ConeGeometry(1, 1, 10);
    addInstances(scene, cone, mats.foliage, this.topiaries, 'garden-topiaries');
    addInstances(scene, cyl, mats.stoneDark, this.topiaryPots, 'garden-topiary-pots');
    // 街灯
    addInstances(scene, cyl, mats.metalDark, this.lampPoles, 'garden-lamp-poles');
    addInstances(scene, new THREE.SphereGeometry(1, 12, 8), mats.glowSoft, this.lampGlobes, 'garden-lamp-globes');
    addInstances(scene, boxGeo, mats.metalDark, this.lampArms, 'garden-lamp-arms');
    // ベンチ
    addInstances(scene, boxGeo, mats.wood, this.benchSeats, 'garden-bench-seats');
    addInstances(scene, boxGeo, mats.metalDark, this.benchLegs, 'garden-bench-legs');
    // 人々
    addInstances(scene, new THREE.CylinderGeometry(0.5, 0.62, 1, 8), instColor, this.bodies, 'garden-people-bodies');
    addInstances(scene, new THREE.SphereGeometry(0.5, 10, 8), instColor, this.heads, 'garden-people-heads');
    addInstances(scene, boxGeo, instColor, this.legs, 'garden-people-legs');
    // マルシェ小屋
    addInstances(scene, boxGeo, mats.wood, this.hutBodies, 'market-hut-bodies');
    addInstances(scene, boxGeo, mats.woodDark, this.hutCounters, 'market-hut-counters');
    const roofGeo = new THREE.ConeGeometry(1, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    addInstances(scene, roofGeo, mats.roofRed, this.hutRoofs, 'market-hut-roofs');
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
