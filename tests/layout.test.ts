import { describe, expect, it } from 'vitest';
import {
  ATRE,
  CENTER,
  CLOCK_PLAZA,
  ESC_A,
  ESC_B,
  HERO_VIEWS,
  PLATANUS_POINTS,
  SLOPE_POINTS,
  TREE,
  areaInfoAt,
  conveyorAt,
  floorHeightAt,
  roadCenterZ,
  samplePlatanus,
  sampleSkywalk,
  sampleSlope,
} from '../src/world/layout';

describe('layout: ルートと床高', () => {
  it('出発点は 1 番出口の地上（y=0）で Zone A', () => {
    expect(floorHeightAt(0, 1.2)).toBeCloseTo(0, 5);
    expect(areaInfoAt(0, 1.2, 0).zone).toBe('A');
  });

  it('1 番出口 → 3階エスカレーターで y=0 から y=12 へ上がる', () => {
    expect(floorHeightAt(ESC_A.x1, ESC_A.z1)).toBeCloseTo(0, 4);
    expect(floorHeightAt(ESC_A.x2, ESC_A.z2)).toBeCloseTo(12, 4);
    const midX = (ESC_A.x1 + ESC_A.x2) / 2;
    const midZ = (ESC_A.z1 + ESC_A.z2) / 2;
    expect(floorHeightAt(midX, midZ)).toBeGreaterThan(4);
    expect(floorHeightAt(midX, midZ)).toBeLessThan(8);
  });

  it('アトレ3階の通路とスカイウォークは 3 階（y=12）', () => {
    expect(floorHeightAt(ATRE.x1 + 40, ATRE.z1 + 60)).toBeCloseTo(12, 4);
    const sw = sampleSkywalk(204, 305);
    expect(sw.distance).toBeLessThan(0.1);
    expect(floorHeightAt(204, 305)).toBeCloseTo(12, 4);
    expect(areaInfoAt(204, 305, 12).zone).toBe('D');
  });

  it('スカイウォークは約 350m 前後、終点は約 (270, 449)', () => {
    const sw = sampleSkywalk(270, 449);
    expect(sw.total).toBeGreaterThan(320);
    expect(sw.total).toBeLessThan(380);
    expect(sw.distance).toBeLessThan(0.5);
  });

  it('終点エスカレーターで地上（y=0）へ降り、交差点からガーデンプレイスへ入る', () => {
    expect(floorHeightAt(ESC_B.x2, ESC_B.z2)).toBeCloseTo(0, 3);
    expect(floorHeightAt(322, 508)).toBeCloseTo(0, 4);
    expect(areaInfoAt(322, 508, 0).name).toContain('時計広場');
  });

  it('坂道のプロムナードは時計広場 y=0 からセンター広場 y=-4 へ下る', () => {
    const start = sampleSlope(SLOPE_POINTS[0].x, SLOPE_POINTS[0].z);
    expect(start.distance).toBeLessThan(0.2);
    expect(floorHeightAt(SLOPE_POINTS[0].x, SLOPE_POINTS[0].z)).toBeCloseTo(0, 4);
    const end = sampleSlope(SLOPE_POINTS[SLOPE_POINTS.length - 1].x, SLOPE_POINTS[SLOPE_POINTS.length - 1].z);
    expect(end.distance).toBeLessThan(0.2);
    expect(floorHeightAt(SLOPE_POINTS[SLOPE_POINTS.length - 1].x, SLOPE_POINTS[SLOPE_POINTS.length - 1].z)).toBeCloseTo(-4, 4);
  });

  it('センター広場は B1 相当（y=-4）で、スロープでプラタナス通りへ上がる', () => {
    expect(floorHeightAt((CENTER.xMin + CENTER.xMax) / 2, (CENTER.zMin + CENTER.zMax) / 2)).toBeCloseTo(-4, 4);
    expect(floorHeightAt(412, 574)).toBeCloseTo(-4, 4);
    expect(floorHeightAt(434, 574)).toBeCloseTo(0, 4);
    expect(areaInfoAt(380, 575, -4).name).toBe('センター広場');
  });

  it('プラタナス通りは地上 y=0', () => {
    const p = PLATANUS_POINTS[1];
    expect(samplePlatanus(p.x, p.z).distance).toBeLessThan(0.1);
    expect(floorHeightAt(p.x, p.z)).toBeCloseTo(0, 4);
    expect(areaInfoAt(p.x, p.z, 0).zone).toBe('F');
  });

  it('タワー1階ロビー（Zone G）は地上 y=0', () => {
    expect(floorHeightAt(439, 614)).toBeCloseTo(0, 4);
    expect(areaInfoAt(439, 614, 0).zone).toBe('G');
  });

  it('くすのき通りは西から東へ緩やかに北へ曲がる', () => {
    expect(roadCenterZ(250)).toBeCloseTo(487, 1);
    expect(roadCenterZ(560)).toBeCloseTo(412, 1);
    expect(roadCenterZ(400)).toBeLessThan(roadCenterZ(300));
  });
});

describe('layout: 動く歩道とエスカレーター', () => {
  it('動く歩道の進行方向レーン（lateral +0.8）は前進、降りると止まる', () => {
    // スカイウォーク中点付近の中心線 (182, 267.5)、接線 (0.506, 0.862)、右法線 (-0.862, 0.506)
    const cx = 182;
    const cz = 267.5;
    const nx = -0.862;
    const nz = 0.506;
    const fx = cx + nx * 0.8;
    const fz = cz + nz * 0.8;
    const forward = conveyorAt(fx, fz);
    expect(forward.onBelt).toBe(true);
    expect(forward.kind).toBe('beltForward');
    expect(forward.vx).toBeGreaterThan(0);
    expect(forward.vz).toBeGreaterThan(0);
    // 歩行帯（lateral +2.6）では自動搬送されない
    const walk = conveyorAt(cx + nx * 2.6, cz + nz * 2.6);
    expect(walk.kind).toBeNull();
    expect(walk.onBelt).toBe(false);
  });

  it('動く歩道の復路レーン（lateral -0.8）は駅方向へ進む', () => {
    const cx = 182;
    const cz = 267.5;
    const nx = -0.862;
    const nz = 0.506;
    const back = conveyorAt(cx - nx * 0.8, cz - nz * 0.8);
    expect(back.onBelt).toBe(true);
    expect(back.kind).toBe('beltBackward');
    expect(back.vx).toBeLessThan(0);
    expect(back.vz).toBeLessThan(0);
  });

  it('エスカレーターは上り・下りとも自動搬送される', () => {
    const a = conveyorAt(18, 13);
    expect(a.kind).toBe('escalatorA');
    expect(a.vx).toBeGreaterThan(0);
    expect(a.vz).toBeGreaterThan(0);
    const b = conveyorAt((ESC_B.x1 + ESC_B.x2) / 2, (ESC_B.z1 + ESC_B.z2) / 2);
    expect(b.kind).toBe('escalatorB');
  });
});

describe('layout: ヒーロービューとエリア', () => {
  it('ヒーロービューは 11 箇所以上あり、各視点の座標が範囲内', () => {
    expect(HERO_VIEWS.length).toBeGreaterThanOrEqual(11);
    for (const v of HERO_VIEWS) {
      expect(Number.isFinite(v.x + v.y + v.z + v.yaw + v.pitch + v.fov)).toBe(true);
      expect(v.fov).toBeGreaterThanOrEqual(55);
      expect(v.fov).toBeLessThanOrEqual(95);
    }
  });

  it('主要エリア名が返る', () => {
    expect(areaInfoAt(TREE.x, TREE.z, 0).zone).toBe('F');
    expect(areaInfoAt(315, 505, 0).name).toContain('時計広場');
    expect(areaInfoAt(383, 575, -4).name).toBe('センター広場');
    expect(areaInfoAt(116, 152, 12).zone).toBe('D');
    expect(areaInfoAt(50, 55, 12).zone).toBe('B');
    expect(areaInfoAt(104, 132, 12).zone).toBe('C');
    expect(CLOCK_PLAZA.xMin).toBeLessThan(CLOCK_PLAZA.xMax);
  });
});
