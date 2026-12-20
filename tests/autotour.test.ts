import { describe, expect, it } from 'vitest';
import { AUTO_TOUR_WAYPOINTS, nearestWaypointIndex, normalizeAngle, yawToPoint } from '../src/player/autotour';
import { areaInfoAt, floorHeightAt } from '../src/world/layout';
import { CORE_CAROL_IDS, carolForArea } from '../src/audio/carols';

describe('autotour: オート散策の巡回ルート', () => {
  it('ウェイポイントは有限座標で、最後はスタート地点に戻る閉ループ', () => {
    expect(AUTO_TOUR_WAYPOINTS.length).toBeGreaterThanOrEqual(90);
    for (const p of AUTO_TOUR_WAYPOINTS) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(p.x).toBeGreaterThan(260);
      expect(p.x).toBeLessThan(560);
      expect(p.z).toBeGreaterThan(380);
      expect(p.z).toBeLessThan(710);
    }
    const last = AUTO_TOUR_WAYPOINTS[AUTO_TOUR_WAYPOINTS.length - 1];
    expect(last.x).toBeCloseTo(388.5, 1);
    expect(last.z).toBeCloseTo(511.8, 1);
    // 隣り合うウェイポイントが離れすぎない（自動歩行で追従できる間隔）
    for (let i = 0; i < AUTO_TOUR_WAYPOINTS.length; i++) {
      const a = AUTO_TOUR_WAYPOINTS[i];
      const b = AUTO_TOUR_WAYPOINTS[(i + 1) % AUTO_TOUR_WAYPOINTS.length];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      expect(d).toBeGreaterThan(0.5);
      expect(d).toBeLessThan(45);
    }
  });

  it('ルートはゾーン A〜G と定番 4 曲すべての場所を通る', () => {
    const zones = new Set<string>();
    const carols = new Set<string>();
    for (const p of AUTO_TOUR_WAYPOINTS) {
      const floor = floorHeightAt(p.x, p.z);
      expect(Number.isFinite(floor)).toBe(true);
      const info = areaInfoAt(p.x, p.z, floor);
      zones.add(info.zone);
      carols.add(carolForArea(info.name, info.zone).id);
    }
    for (const z of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) expect(zones.has(z)).toBe(true);
    expect(carols.size).toBe(CORE_CAROL_IDS.length);
    for (const id of CORE_CAROL_IDS) expect(carols.has(id)).toBe(true);
  });

  it('nearestWaypointIndex は現在地に最も近い点を返す', () => {
    expect(nearestWaypointIndex(388.5, 511.8)).toBe(AUTO_TOUR_WAYPOINTS.length - 1);
    // 時計広場北のウェイポイント付近
    const idx = nearestWaypointIndex(281.6, 466.1);
    const p = AUTO_TOUR_WAYPOINTS[idx];
    expect(Math.hypot(p.x - 281.5, p.z - 466.0)).toBeLessThan(1.5);
  });

  it('normalizeAngle と yawToPoint はワールドの向き（0=北, +90°=東）に合う', () => {
    expect(Math.abs(normalizeAngle(Math.PI * 3))).toBeCloseTo(Math.PI, 5);
    expect(Math.abs(normalizeAngle(-Math.PI * 3))).toBeCloseTo(Math.PI, 5);
    expect(normalizeAngle(0.4)).toBeCloseTo(0.4, 6);

    // 北（-Z）へ進む向きは yaw=0
    expect(yawToPoint(0, 0, 0, -10)).toBeCloseTo(0, 5);
    // 東（+X）へ進む向きは yaw=+90°
    expect(yawToPoint(0, 0, 10, 0)).toBeCloseTo(Math.PI / 2, 5);
    // 南（+Z）へ進む向きは yaw=π
    expect(Math.abs(yawToPoint(0, 0, 0, 10))).toBeCloseTo(Math.PI, 5);
  });
});
