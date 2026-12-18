/**
 * 2D の当たり判定（円 vs AABB / 線分）。
 * プレイヤーは半径 radius の円柱として x-z 平面上で衝突解決する。
 */

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface WallSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  tag?: string;
}

export interface ResolveResult {
  x: number;
  z: number;
  hit: boolean;
}

export class CollisionWorld {
  readonly boxes: AABB[] = [];
  readonly walls: WallSegment[] = [];
  readonly playerRadius = 0.34;

  addBox(minX: number, maxX: number, minZ: number, maxZ: number, tag?: string): void {
    this.boxes.push({ minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), tag });
  }

  addBoxCenter(cx: number, cz: number, sx: number, sz: number, tag?: string): void {
    this.addBox(cx - sx / 2, cx + sx / 2, cz - sz / 2, cz + sz / 2, tag);
  }

  addWall(x1: number, z1: number, x2: number, z2: number, tag?: string): void {
    this.walls.push({ x1, z1, x2, z2, tag });
  }

  /** 線分から左右に offset ずらした壁（コリドー用） */
  addOffsetWall(x1: number, z1: number, x2: number, z2: number, offset: number, tag?: string): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1e-6;
    const tx = dx / len;
    const tz = dz / len;
    // 右法線 (-tz, tx)
    const nx = -tz;
    const nz = tx;
    this.addWall(x1 + nx * offset, z1 + nz * offset, x2 + nx * offset, z2 + nz * offset, tag);
  }

  /** 多角形の外周に沿って壁を追加（建物の平面コライダー用。凹多角形も扱える） */
  addPolygon(points: { x: number; z: number }[], tag?: string, closed = true): void {
    const n = points.length;
    const limit = closed ? n : n - 1;
    for (let i = 0; i < limit; i++) {
      const a = points[i];
      const b = points[(i + 1) % n];
      this.addWall(a.x, a.z, b.x, b.z, tag);
    }
  }

  /** ポリラインに沿った左右の壁を追加 */
  addPolylineWalls(points: { x: number; z: number }[], halfW: number, tag?: string): void {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      this.addOffsetWall(a.x, a.z, b.x, b.z, halfW, tag);
      this.addOffsetWall(a.x, a.z, b.x, b.z, -halfW, tag);
    }
  }

  /** 円を全てのコライダーから押し出す（反復あり） */
  resolve(x: number, z: number, radius = this.playerRadius): ResolveResult {
    let px = x;
    let pz = z;
    let hit = false;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      // AABB
      for (const b of this.boxes) {
        const cx = Math.max(b.minX, Math.min(px, b.maxX));
        const cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
        let dx = px - cx;
        let dz = pz - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const push = radius - d;
            px += (dx / d) * push;
            pz += (dz / d) * push;
          } else {
            // 中心が箱の内部: 最も近い面へ押し出す
            const left = px - b.minX;
            const right = b.maxX - px;
            const top = pz - b.minZ;
            const bottom = b.maxZ - pz;
            const m = Math.min(left, right, top, bottom);
            if (m === left) px = b.minX - radius;
            else if (m === right) px = b.maxX + radius;
            else if (m === top) pz = b.minZ - radius;
            else pz = b.maxZ + radius;
          }
          moved = true;
          hit = true;
        }
      }
      // 壁
      for (const w of this.walls) {
        const dx = w.x2 - w.x1;
        const dz = w.z2 - w.z1;
        const len2 = dx * dx + dz * dz || 1e-9;
        let t = ((px - w.x1) * dx + (pz - w.z1) * dz) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = w.x1 + dx * t;
        const qz = w.z1 + dz * t;
        let vx = px - qx;
        let vz = pz - qz;
        const d2 = vx * vx + vz * vz;
        if (d2 < radius * radius) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            const push = radius - d;
            px += (vx / d) * push;
            pz += (vz / d) * push;
          } else {
            // 線上にちょうど重なった場合は法線方向へ
            const len = Math.sqrt(len2);
            const nx = -dz / len;
            const nz = dx / len;
            px += nx * radius;
            pz += nz * radius;
          }
          moved = true;
          hit = true;
        }
      }
      if (!moved) break;
    }
    return { x: px, z: pz, hit };
  }

  /** 点が歩行可能なコライダー外かどうか（デバッグ用） */
  isFree(x: number, z: number, radius = this.playerRadius): boolean {
    for (const b of this.boxes) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius * radius) return false;
    }
    return true;
  }
}
