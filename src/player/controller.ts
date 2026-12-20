import type { CollisionWorld } from '../world/collision';
import { EYE_HEIGHT, areaInfoAt, floorHeightAt, type AreaInfo, type ZoneId } from '../world/layout';

export interface InputState {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  turnLeft: boolean;
  turnRight: boolean;
  lookUp: boolean;
  lookDown: boolean;
  sprint: boolean;
  standStill: boolean;
  /** マウス移動量（ピクセル） */
  mouseDX: number;
  mouseDY: number;
  /** タッチジョイスティックなどのアナログ移動量（右が +X、前が +Y、長さ 0..1） */
  moveX: number;
  moveY: number;
}

export interface PlayerSettings {
  sensitivity: number;
  fov: number;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  eyeY: number;
  yaw: number;
  pitch: number;
  floorY: number;
  zone: ZoneId;
  area: AreaInfo;
  moving: boolean;
  speed: number;
}

export const WALK_SPEED = 1.45;
export const SPRINT_SPEED = 2.35;
const YAW_TURN_SPEED = 1.9; // rad/s for Q/E
const PITCH_TURN_SPEED = 1.25;
const PITCH_MIN = (-70 * Math.PI) / 180;
const PITCH_MAX = (75 * Math.PI) / 180;

/** 一人称プレイヤー（Pointer Lock、WASD/矢印、マウス視点、当たり判定、床高追従、動く歩道） */
export class PlayerController {
  x: number;
  z: number;
  yaw: number; // radians. 0 = -Z（北）, +90° = +X（東）
  pitch = 0;
  floorY = 0;
  /** 検証用の旋回速度スケール（既定 1。時間スケールを上げる踏破テストで旋回の粗さを抑える） */
  turnSpeedScale = 1;
  private vx = 0;
  private vz = 0;
  private bobPhase = 0;
  private bobAmp = 0;
  private stepAccum = 0;
  private readonly collision: CollisionWorld;
  onFootstep?: (snapshot: PlayerSnapshot) => void;

  constructor(collision: CollisionWorld, startX = 0, startZ = 1.2, startYawDeg = 118) {
    this.collision = collision;
    this.x = startX;
    this.z = startZ;
    this.yaw = (startYawDeg * Math.PI) / 180;
    this.floorY = floorHeightAt(this.x, this.z);
  }

  reset(x: number, z: number, yawDeg: number, pitchDeg = 0): void {
    this.x = x;
    this.z = z;
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = (pitchDeg * Math.PI) / 180;
    this.vx = 0;
    this.vz = 0;
    this.bobPhase = 0;
    this.bobAmp = 0;
    this.stepAccum = 0;
    this.floorY = floorHeightAt(x, z);
  }

  setPose(x: number, z: number, yawDeg: number, pitchDeg = 0): void {
    this.x = x;
    this.z = z;
    this.yaw = (yawDeg * Math.PI) / 180;
    this.pitch = (pitchDeg * Math.PI) / 180;
    this.vx = 0;
    this.vz = 0;
    this.floorY = floorHeightAt(x, z);
  }

  /** 視点の向きからワールド座標の前後・左右を計算するユーティリティ */
  private static forward(yaw: number): [number, number] {
    return [Math.sin(yaw), -Math.cos(yaw)];
  }

  private static right(yaw: number): [number, number] {
    return [Math.cos(yaw), Math.sin(yaw)];
  }

  get eyeY(): number {
    return this.floorY + EYE_HEIGHT + Math.sin(this.bobPhase) * this.bobAmp * 0.032;
  }

  snapshot(): PlayerSnapshot {
    const area = areaInfoAt(this.x, this.z, this.floorY);
    const moving = Math.abs(this.vx) + Math.abs(this.vz) > 0.12;
    return {
      x: this.x,
      y: this.floorY,
      z: this.z,
      eyeY: this.eyeY,
      yaw: this.yaw,
      pitch: this.pitch,
      floorY: this.floorY,
      zone: area.zone,
      area,
      moving,
      speed: Math.hypot(this.vx, this.vz),
    };
  }

  update(dt: number, input: InputState, settings: PlayerSettings): void {
    const clampedDt = Math.max(0, Math.min(0.1, dt));

    // ---- 視点（マウス + Q/E/R/F） ----
    const sens = 0.0021 * settings.sensitivity;
    if (input.mouseDX !== 0 || input.mouseDY !== 0) {
      this.yaw += input.mouseDX * sens;
      this.pitch -= input.mouseDY * sens;
    }
    const turnScale = Math.max(0.05, this.turnSpeedScale);
    if (input.turnLeft) this.yaw -= YAW_TURN_SPEED * turnScale * clampedDt;
    if (input.turnRight) this.yaw += YAW_TURN_SPEED * turnScale * clampedDt;
    if (input.lookUp) this.pitch += PITCH_TURN_SPEED * turnScale * clampedDt;
    if (input.lookDown) this.pitch -= PITCH_TURN_SPEED * turnScale * clampedDt;
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch));
    // yaw を -π..π に正規化
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    // ---- 移動入力 ----
    const [fx, fz] = PlayerController.forward(this.yaw);
    const [rx, rz] = PlayerController.right(this.yaw);
    let mx = 0;
    let mz = 0;
    if (!input.standStill) {
      // キーボード入力（複数キーは正規化して速さ 1 に揃える）
      let kx = 0;
      let kz = 0;
      if (input.forward) {
        kx += fx;
        kz += fz;
      }
      if (input.back) {
        kx -= fx;
        kz -= fz;
      }
      if (input.right) {
        kx += rx;
        kz += rz;
      }
      if (input.left) {
        kx -= rx;
        kz -= rz;
      }
      const kMag = Math.hypot(kx, kz);
      if (kMag > 1) {
        kx /= kMag;
        kz /= kMag;
      }
      // アナログスティック（倒した量に応じて速さを変える）
      let ax = Math.max(-1, Math.min(1, input.moveX || 0));
      let ay = Math.max(-1, Math.min(1, input.moveY || 0));
      const aMagRaw = Math.hypot(ax, ay);
      if (aMagRaw > 1) {
        ax /= aMagRaw;
        ay /= aMagRaw;
      }
      mx = kx + rx * ax + fx * ay;
      mz = kz + rz * ax + fz * ay;
    }
    const rawMag = Math.hypot(mx, mz);
    const mag = Math.min(1, rawMag);
    const targetSpeed = input.sprint && !input.standStill ? SPRINT_SPEED : WALK_SPEED;
    let tx = 0;
    let tz = 0;
    if (rawMag > 0.001) {
      // 方向は正規化し、速さは倒した量（mag）に比例させる
      tx = (mx / rawMag) * targetSpeed * mag;
      tz = (mz / rawMag) * targetSpeed * mag;
    }
    // 加速・減速（なめらかな歩き心地）
    const accel = 1 - Math.exp(-11 * clampedDt);
    this.vx += (tx - this.vx) * accel;
    this.vz += (tz - this.vz) * accel;
    if (Math.abs(this.vx) < 0.005) this.vx = 0;
    if (Math.abs(this.vz) < 0.005) this.vz = 0;

    // ---- 衝突解決と床高チェック ----
    const prevFloor = this.floorY;
    let nx = this.x + this.vx * clampedDt;
    let nz = this.z + this.vz * clampedDt;
    const resolved = this.collision.resolve(nx, nz);
    nx = resolved.x;
    nz = resolved.z;

    const nextFloor = floorHeightAt(nx, nz);
    // 急な段差ジャンプ（歩行不可の段差）は移動をキャンセル
    if (Math.abs(nextFloor - prevFloor) > 1.1) {
      nx = this.x;
      nz = this.z;
    }
    const dx = nx - this.x;
    const dz = nz - this.z;
    this.x = nx;
    this.z = nz;
    this.floorY = floorHeightAt(this.x, this.z);

    // ---- 頭の揺れ・足音 ----
    const walked = Math.hypot(dx, dz);
    const actualSpeed = walked / Math.max(0.0001, clampedDt);
    const stepActive = actualSpeed > 0.15;
    if (stepActive) {
      this.bobPhase += walked * 4.2;
      this.bobAmp += (Math.min(1, actualSpeed / WALK_SPEED) - this.bobAmp) * Math.min(1, clampedDt * 8);
      this.stepAccum += walked;
      const stride = 1.05;
      if (this.stepAccum >= stride) {
        this.stepAccum = 0;
        this.onFootstep?.(this.snapshot());
      }
    } else {
      this.bobAmp += (0 - this.bobAmp) * Math.min(1, clampedDt * 6);
      this.stepAccum = Math.min(this.stepAccum, 0.6);
    }
  }
}
