import { describe, expect, it } from 'vitest';
import { START } from '../src/world/layout';
import {
  DEFAULT_START_ID,
  RANDOM_START_ID,
  START_LOCATIONS,
  getStartLocation,
  isStartSelection,
  pickStartLocation,
} from '../src/player/start-locations';

describe('start-locations: 開始場所の選択とおまかせ抽選', () => {
  it('15か所の候補があり、IDが重複せず座標・向きが有限', () => {
    expect(START_LOCATIONS).toHaveLength(15);
    expect(new Set(START_LOCATIONS.map((location) => location.id)).size).toBe(15);
    for (const location of START_LOCATIONS) {
      expect(Number.isFinite(location.x)).toBe(true);
      expect(Number.isFinite(location.z)).toBe(true);
      expect(Number.isFinite(location.yaw)).toBe(true);
      expect(Number.isFinite(location.pitch)).toBe(true);
      expect(location.label.length).toBeGreaterThan(0);
    }
  });

  it('既定の「坂道の下（標準）」は START の座標・向きと一致する', () => {
    const location = getStartLocation(DEFAULT_START_ID);
    expect(location.label).toBe('坂道の下（標準）');
    expect(location.x).toBeCloseTo(START.x, 6);
    expect(location.z).toBeCloseTo(START.z, 6);
    expect(location.yaw).toBe(START.yaw);
    expect(location.pitch).toBe(START.pitch);
  });

  it('具体的な場所を選ぶとその場所を返し、不正なIDは既定へフォールバックする', () => {
    const clock = pickStartLocation('clock-plaza');
    expect(clock.id).toBe('clock-plaza');
    expect(clock.x).toBeCloseTo(342, 6);
    expect(clock.z).toBeCloseTo(484, 6);

    const fallback = getStartLocation('unknown-place');
    expect(fallback.id).toBe(DEFAULT_START_ID);
  });

  it('おまかせ抽選は候補内に収まり、直前と同じ場所を避ける', () => {
    const ids = START_LOCATIONS.map((location) => location.id);
    const first = pickStartLocation(RANDOM_START_ID, null, () => 0);
    const last = pickStartLocation(RANDOM_START_ID, null, () => 0.999999);
    expect(ids).toContain(first.id);
    expect(ids).toContain(last.id);

    const afterClockFirst = pickStartLocation(RANDOM_START_ID, 'clock-plaza', () => 0);
    const afterClockLast = pickStartLocation(RANDOM_START_ID, 'clock-plaza', () => 0.999999);
    expect(afterClockFirst.id).not.toBe('clock-plaza');
    expect(afterClockLast.id).not.toBe('clock-plaza');

    const afterSlopeLast = pickStartLocation(RANDOM_START_ID, 'slope-bottom', () => 0.999999);
    expect(afterSlopeLast.id).not.toBe('slope-bottom');
  });

  it('isStartSelection は15か所とおまかせだけを有効と判定する', () => {
    expect(isStartSelection(DEFAULT_START_ID)).toBe(true);
    expect(isStartSelection(RANDOM_START_ID)).toBe(true);
    expect(isStartSelection('clock-plaza')).toBe(true);
    expect(isStartSelection('unknown-place')).toBe(false);
    expect(isStartSelection('')).toBe(false);
  });
});
