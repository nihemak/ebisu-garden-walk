import { describe, expect, it } from 'vitest';
import {
  ATRE,
  B1_Y,
  CENTER_COURT,
  DECK_Y,
  ESC_A,
  GARDEN_Y,
  HERO_VIEWS,
  PLATANUS_POINTS,
  RAMP,
  SLOPE_HALF_W,
  SLOPE_POINTS,
  START,
  SKYWALK_POINTS,
  TERRACE1,
  TOWER,
  TREE,
  WESTIN,
  areaInfoAt,
  conveyorAt,
  floorHeightAt,
  pointInPolygon,
  pointAtS,
  roadCenterZ,
  samplePlatanus,
  sampleSkywalk,
  sampleSlope,
} from '../src/world/layout';

describe('layout: 高さと順路', () => {
  it('出発点は 1 番出口の地上（y=0）で Zone A', () => {
    expect(floorHeightAt(START.x, START.z)).toBeCloseTo(0, 5);
    expect(areaInfoAt(START.x, START.z, 0).zone).toBe('A');
  });

  it('1 番出口 → 3階エスカレーターで y=0 から DECK_Y(15.2) へ上がる', () => {
    expect(DECK_Y).toBeCloseTo(15.2, 5);
    expect(floorHeightAt(ESC_A.x1, ESC_A.z1)).toBeCloseTo(0, 4);
    expect(floorHeightAt(ESC_A.x2, ESC_A.z2)).toBeCloseTo(DECK_Y, 4);
    const midX = (ESC_A.x1 + ESC_A.x2) / 2;
    const midZ = (ESC_A.z1 + ESC_A.z2) / 2;
    const mid = floorHeightAt(midX, midZ);
    expect(mid).toBeGreaterThan(DECK_Y * 0.45);
    expect(mid).toBeLessThan(DECK_Y * 0.55);
    expect(areaInfoAt(midX, midZ, mid).zone).toBe('A');
  });

  it('アトレ 3 階の通路は DECK_Y で、通路に沿って B → C と進む', () => {
    const dx = ATRE.x2 - ATRE.x1;
    const dz = ATRE.z2 - ATRE.z1;
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const pB = { x: ATRE.x1 + ux * len * 0.4, z: ATRE.z1 + uz * len * 0.4 };
    expect(floorHeightAt(pB.x, pB.z)).toBeCloseTo(DECK_Y, 4);
    expect(areaInfoAt(pB.x, pB.z, DECK_Y).zone).toBe('B');
    const pC = { x: ATRE.x1 + ux * len * 0.86, z: ATRE.z1 + uz * len * 0.86 };
    expect(areaInfoAt(pC.x, pC.z, DECK_Y).zone).toBe('C');
  });

  it('スカイウォークは OSM 線形に沿った約 353m。折れ曲がり地点も通る', () => {
    const total = sampleSkywalk(0, 0).total;
    expect(total).toBeGreaterThan(335);
    expect(total).toBeLessThan(370);
    expect(SKYWALK_POINTS).toHaveLength(5);
    // 入口・折れ曲がり・終点
    expect(sampleSkywalk(115.8, 152.7).distance).toBeLessThan(0.2);
    expect(sampleSkywalk(186.0, 312.8).distance).toBeLessThan(0.2);
    expect(sampleSkywalk(204.0, 305.1).distance).toBeLessThan(0.2);
    expect(sampleSkywalk(269.4, 448.6).distance).toBeLessThan(0.2);
    expect(floorHeightAt(186, 312.8)).toBeCloseTo(DECK_Y, 4);
    expect(floorHeightAt(226, 356)).toBeCloseTo(DECK_Y, 4);
    expect(areaInfoAt(204.0, 305.1, DECK_Y).zone).toBe('D');
    expect(areaInfoAt(121.0, 164.6, DECK_Y).zone).toBe('D');
  });

  it('スカイウォーク終点はガーデンプレイスと同じ高さで着き、北入口から時計広場へ入る', () => {
    expect(floorHeightAt(269.4, 448.6)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(273.6, 457.5)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(277.5, 465)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(277.5, 465, GARDEN_Y).zone).toBe('E');
    expect(floorHeightAt(330, 498)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(TREE.x - 10, TREE.z, GARDEN_Y).name).toContain('時計広場');
    expect(areaInfoAt(296, 482, GARDEN_Y).name).toContain('エントランスパビリオン');
    // 北側のくすのき通り沿い〜サッポロ広場（z<438）も同じ高台の地上レベルでつながる
    expect(floorHeightAt(450, 410)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(524, 418)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(531, 432, GARDEN_Y).name).toBe('サッポロ広場');
    // サッポロ広場〜テラス弐番館東側はプラタナス通りとして判定される
    expect(areaInfoAt(529, 540, GARDEN_Y).name).toContain('プラタナス通り');
  });

  it('坂道のプロムナードは時計広場 GARDEN_Y からセンター広場 B1_Y へ下る', () => {
    const start = SLOPE_POINTS[0];
    const end = SLOPE_POINTS[SLOPE_POINTS.length - 1];
    expect(sampleSlope(start.x, start.z).distance).toBeLessThan(0.2);
    expect(floorHeightAt(start.x, start.z)).toBeCloseTo(GARDEN_Y, 3);
    expect(sampleSlope(end.x, end.z).distance).toBeLessThan(0.2);
    expect(floorHeightAt(end.x, end.z)).toBeCloseTo(B1_Y, 3);
    const mid = pointAtS(SLOPE_POINTS, sampleSlope(0, 0).total * 0.5);
    expect(floorHeightAt(mid.x, mid.z)).toBeCloseTo((GARDEN_Y + B1_Y) / 2, 2);
    expect(areaInfoAt(mid.x, mid.z, floorHeightAt(mid.x, mid.z)).name).toContain('坂道のプロムナード');
    expect(SLOPE_HALF_W).toBeGreaterThan(2);
  });

  it('センター広場は B1_Y のガラス大屋根の下で、スロープでシャトー広場の地上へ上がる', () => {
    expect(B1_Y).toBeCloseTo(GARDEN_Y - 4.8, 5);
    expect(pointInPolygon(405.5, 528.8, CENTER_COURT)).toBe(true);
    expect(floorHeightAt(405.5, 528.8)).toBeCloseTo(B1_Y, 4);
    expect(floorHeightAt(393, 526)).toBeCloseTo(B1_Y, 4);
    expect(areaInfoAt(405.5, 528.8, B1_Y).name).toBe('センター広場');
    // スロープ
    expect(floorHeightAt(RAMP.x1, RAMP.z1)).toBeCloseTo(B1_Y, 3);
    expect(floorHeightAt(RAMP.x2, RAMP.z2)).toBeCloseTo(GARDEN_Y, 3);
    const rmid = { x: (RAMP.x1 + RAMP.x2) / 2, z: (RAMP.z1 + RAMP.z2) / 2 };
    const ry = floorHeightAt(rmid.x, rmid.z);
    expect(ry).toBeGreaterThan(B1_Y + 1.5);
    expect(ry).toBeLessThan(GARDEN_Y - 1.5);
    expect(floorHeightAt(480, 585)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(480, 580, GARDEN_Y).name).toContain('シャトー広場');
  });

  it('プラタナス通りは地上で、並木道として判定される', () => {
    expect(samplePlatanus(546.4, 484).distance).toBeLessThan(0.1);
    expect(samplePlatanus(546.4, 484).total).toBeGreaterThan(220);
    expect(PLATANUS_POINTS.length).toBeGreaterThan(12);
    expect(floorHeightAt(540.5, 535.3)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(495.7, 619.6)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(477, 629, GARDEN_Y).name).toContain('プラタナス通り');
  });

  it('タワー1階ロビー（Zone G）は地上レベル DECK_Y と同じ高さ', () => {
    expect(floorHeightAt(362, 535)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(362, 535, GARDEN_Y).zone).toBe('G');
    expect(areaInfoAt(362, 535, GARDEN_Y).name).toContain('タワー1階');
  });

  it('くすのき通りは西から東へ北へ曲がる', () => {
    expect(roadCenterZ(271.2)).toBeCloseTo(459.4, 1);
    expect(roadCenterZ(539)).toBeCloseTo(386.3, 1);
    expect(roadCenterZ(400)).toBeLessThan(roadCenterZ(300));
    expect(roadCenterZ(350)).toBeGreaterThan(roadCenterZ(450));
  });

  it('主要な高さ・寸法は公式・OSM の確認値に合わせてある', () => {
    expect(TOWER.height).toBe(167);
    expect(WESTIN.height).toBeCloseTo(89.9, 1);
    expect(TERRACE1.height).toBeCloseTo(107.97, 2);
    expect(SKYWALK_POINTS[0].x).toBeCloseTo(115.8, 1);
    expect(GARDEN_Y).toBeGreaterThan(B1_Y);
  });
});

describe('layout: 動く歩道とエスカレーター', () => {
  it('動く歩道の進行方向レーン（右法線 +1.8m）は前進、中央の歩行帯では動かない', () => {
    const p = pointAtS(SKYWALK_POINTS, 80);
    const nx = -p.tz;
    const nz = p.tx;
    const forward = conveyorAt(p.x + nx * 1.8, p.z + nz * 1.8);
    expect(forward.onBelt).toBe(true);
    expect(forward.kind).toBe('beltForward');
    expect(forward.vx).toBeGreaterThan(0);
    expect(forward.vz).toBeGreaterThan(0);
    const walk = conveyorAt(p.x + nx * 0.0, p.z + nz * 0.0);
    expect(walk.kind).toBeNull();
    expect(walk.onBelt).toBe(false);
  });

  it('動く歩道の復路レーン（右法線 -1.8m）は駅方向へ進む', () => {
    const p = pointAtS(SKYWALK_POINTS, 80);
    const nx = -p.tz;
    const nz = p.tx;
    const back = conveyorAt(p.x - nx * 1.8, p.z - nz * 1.8);
    expect(back.onBelt).toBe(true);
    expect(back.kind).toBe('beltBackward');
    expect(back.vx).toBeLessThan(0);
    expect(back.vz).toBeLessThan(0);
  });

  it('折れ曲がり後の区間でも動く歩道は前進方向に搬送する', () => {
    const p = pointAtS(SKYWALK_POINTS, 250);
    const nx = -p.tz;
    const nz = p.tx;
    const forward = conveyorAt(p.x + nx * 1.8, p.z + nz * 1.8);
    expect(forward.kind).toBe('beltForward');
    expect(forward.vx).toBeGreaterThan(0.25);
    expect(forward.vz).toBeGreaterThan(0.5);
  });

  it('3 階へ上がるエスカレーターは上り方向へ自動搬送される', () => {
    const a = conveyorAt((ESC_A.x1 + ESC_A.x2) / 2, (ESC_A.z1 + ESC_A.z2) / 2);
    expect(a.kind).toBe('escalatorA');
    expect(a.vx).toBeGreaterThan(0);
    expect(a.vz).toBeGreaterThan(0);
  });
});

describe('layout: ヒーロービューとエリア', () => {
  it('ヒーロービューは 11 箇所あり、各視点の座標が範囲内', () => {
    expect(HERO_VIEWS.length).toBeGreaterThanOrEqual(11);
    for (const v of HERO_VIEWS) {
      expect(Number.isFinite(v.x + v.y + v.z + v.yaw + v.pitch + v.fov)).toBe(true);
      expect(v.fov).toBeGreaterThanOrEqual(55);
      expect(v.fov).toBeLessThanOrEqual(95);
      expect(v.y).toBeGreaterThan(1);
    }
    // 9 番はセンター広場の B1 目線
    expect(HERO_VIEWS[8].y).toBeCloseTo(B1_Y + 1.6, 2);
    // 11 番はプラタナス通り越しのタワー
    expect(HERO_VIEWS[10].name).toContain('プラタナス通り');
  });

  it('主要エリア名が返る', () => {
    expect(areaInfoAt(301, 522, GARDEN_Y).zone).toBe('F');
    expect(areaInfoAt(520, 430, GARDEN_Y).name).toContain('サッポロ広場');
    expect(areaInfoAt(470, 578, GARDEN_Y).name).toContain('シャトー広場');
    expect(areaInfoAt(365, 648, GARDEN_Y).name).toContain('BRICK END');
    expect(areaInfoAt(420, 620, GARDEN_Y).name).toContain('ガーデンホール');
    expect(areaInfoAt(58, 55, DECK_Y).zone).toBe('B');
    expect(areaInfoAt(100, 130, DECK_Y).zone).toBe('C');
    expect(areaInfoAt(121, 164.6, DECK_Y).zone).toBe('D');
  });
});
