import { describe, expect, it } from 'vitest';
import {
  B1_Y,
  CENTER_COURT,
  CENTER_PLAZA_BLDG,
  CENTER_PLAZA_PENTHOUSE,
  GARDEN_Y,
  HERO_VIEWS,
  LOBBY,
  PLATANUS_POINTS,
  RAMP,
  SLOPE_HALF_W,
  SLOPE_POINTS,
  START,
  TERRACE1,
  TOWER,
  TREE,
  WESTIN,
  areaInfoAt,
  floorHeightAt,
  pointAtS,
  pointInPolygon,
  roadCenterZ,
  samplePlatanus,
  samplePromenade,
  sampleSlope,
} from '../src/world/layout';

describe('layout: 高さと順路（R3 ガーデンプレイス直行）', () => {
  it('R7: 出発点は坂道の下側（Zone D）で、ツリー・坂道・ケースが一直線の軸にある', () => {
    const startFloor = floorHeightAt(START.x, START.z);
    expect(startFloor).toBeCloseTo(START.y, 4);
    expect(startFloor).toBeLessThan(GARDEN_Y);
    expect(startFloor).toBeGreaterThan(B1_Y);
    const info = areaInfoAt(START.x, START.z, startFloor);
    expect(info.zone).toBe('D');
    expect(info.name).toContain('坂道のプロムナード');
    // 坂道の下側（B1 側の終点から約 5m 上）から北西のツリーを見上げる
    const end = SLOPE_POINTS[SLOPE_POINTS.length - 1];
    expect(Math.hypot(START.x - end.x, START.z - end.z)).toBeGreaterThan(4.5);
    expect(Math.hypot(START.x - end.x, START.z - end.z)).toBeLessThan(5.5);
    expect(START.yaw).toBe(315);
    // 新ツリー・坂道の中心線・センター広場の中心が一直線 z = x + 123.3 に載る
    expect(TREE.z - TREE.x).toBeCloseTo(123.3, 2);
    expect(TREE.x).toBeCloseTo(350.7, 1);
    for (const p of SLOPE_POINTS) expect(p.z - p.x).toBeCloseTo(123.3, 2);
    expect(CENTER_COURT[0].x).toBeGreaterThan(0);
    // 軸の延長上にツリーがあり、坂道の上端から北西へ約 12m の位置
    const s0 = SLOPE_POINTS[0];
    expect(Math.hypot(TREE.x - s0.x, TREE.z - s0.z)).toBeGreaterThan(11);
    expect(Math.hypot(TREE.x - s0.x, TREE.z - s0.z)).toBeLessThan(14);
    // R7: 坂道は幅 12m（SLOPE_HALF_W = 6.0）・全長 46.4m に延長
    expect(SLOPE_HALF_W).toBeCloseTo(6.0, 2);
    const total = SLOPE_POINTS.reduce((acc, p, i) => (i === 0 ? acc : acc + Math.hypot(p.x - SLOPE_POINTS[i - 1].x, p.z - SLOPE_POINTS[i - 1].z)), 0);
    expect(total).toBeGreaterThan(46);
    expect(total).toBeLessThan(47);
  });

  it('北入口 → 時計広場 → エントランスパビリオンは地上レベルでつながる', () => {
    expect(floorHeightAt(277.5, 465)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(277.5, 465, GARDEN_Y).zone).toBe('A');
    expect(floorHeightAt(340, 492)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(TREE.x - 10, TREE.z, GARDEN_Y).name).toContain('時計広場');
    expect(areaInfoAt(TREE.x - 10, TREE.z, GARDEN_Y).zone).toBe('B');
    expect(areaInfoAt(296, 482, GARDEN_Y).name).toContain('エントランスパビリオン');
    expect(areaInfoAt(296, 482, GARDEN_Y).zone).toBe('A');
    // サッポロ広場・周辺も同じ高台の地上レベルでつながる
    expect(floorHeightAt(450, 410)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(524, 418)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(531, 432, GARDEN_Y).name).toBe('サッポロ広場');
    expect(areaInfoAt(531, 432, GARDEN_Y).zone).toBe('C');
    // サッポロ広場〜テラス弐番館東側はプラタナス通りとして判定される
    expect(areaInfoAt(529, 540, GARDEN_Y).name).toContain('プラタナス通り');
    expect(areaInfoAt(529, 540, GARDEN_Y).zone).toBe('F');
  });

  it('坂道のプロムナードは時計広場 GARDEN_Y からセンター広場 B1_Y へ下る（Zone D）', () => {
    const start = SLOPE_POINTS[0];
    const end = SLOPE_POINTS[SLOPE_POINTS.length - 1];
    expect(sampleSlope(start.x, start.z).distance).toBeLessThan(0.2);
    expect(floorHeightAt(start.x, start.z)).toBeCloseTo(GARDEN_Y, 3);
    expect(sampleSlope(end.x, end.z).distance).toBeLessThan(0.2);
    expect(floorHeightAt(end.x, end.z)).toBeCloseTo(B1_Y, 3);
    const mid = pointAtS(SLOPE_POINTS, sampleSlope(0, 0).total * 0.5);
    expect(floorHeightAt(mid.x, mid.z)).toBeCloseTo((GARDEN_Y + B1_Y) / 2, 2);
    const midInfo = areaInfoAt(mid.x, mid.z, floorHeightAt(mid.x, mid.z));
    expect(midInfo.zone).toBe('D');
    expect(midInfo.name).toContain('坂道のプロムナード');
    expect(SLOPE_HALF_W).toBeGreaterThan(2);
  });

  it('センター広場は B1_Y のガラス大屋根の下（Zone E）で、スロープでシャトー広場の地上へ上がる', () => {
    expect(B1_Y).toBeCloseTo(GARDEN_Y - 4.8, 5);
    expect(pointInPolygon(405.5, 528.8, CENTER_COURT)).toBe(true);
    expect(floorHeightAt(405.5, 528.8)).toBeCloseTo(B1_Y, 4);
    expect(floorHeightAt(393, 526)).toBeCloseTo(B1_Y, 4);
    expect(areaInfoAt(405.5, 528.8, B1_Y).zone).toBe('E');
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
    expect(areaInfoAt(480, 580, GARDEN_Y).zone).toBe('F');
  });

  it('プラタナス通りは地上で、並木道として判定される', () => {
    expect(samplePlatanus(546.4, 484).distance).toBeLessThan(0.1);
    expect(samplePlatanus(546.4, 484).total).toBeGreaterThan(220);
    expect(PLATANUS_POINTS.length).toBeGreaterThan(12);
    expect(floorHeightAt(540.5, 535.3)).toBeCloseTo(GARDEN_Y, 4);
    expect(floorHeightAt(495.7, 619.6)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(477, 629, GARDEN_Y).name).toContain('プラタナス通り');
  });

  it('タワー1階ロビー（Zone G）は地上レベルと同じ高さ', () => {
    expect(floorHeightAt(362, 535)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(362, 535, GARDEN_Y).zone).toBe('G');
    expect(areaInfoAt(362, 535, GARDEN_Y).name).toContain('タワー1階');
    expect(pointInPolygon(LOBBY.xMin + 2, LOBBY.zMin + 2, CENTER_COURT)).toBe(false);
  });

  it('北入口プロムナードと外周フェンスは歩ける範囲にある', () => {
    expect(samplePromenade(277.5, 465).distance).toBeLessThan(0.1);
    expect(floorHeightAt(301, 522)).toBeCloseTo(GARDEN_Y, 4);
    expect(areaInfoAt(301, 522, GARDEN_Y).zone).toBe('B');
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
    expect(GARDEN_Y).toBeGreaterThan(B1_Y);
  });
});

describe('layout: ガーデンプレイスのゾーン A〜G', () => {
  it('A〜G のすべてのゾーンに判定できる代表地点がある', () => {
    expect(areaInfoAt(282.5, 473.5, GARDEN_Y).zone).toBe('A'); // 北入口
    expect(areaInfoAt(340, 492, GARDEN_Y).zone).toBe('B'); // 時計広場
    expect(areaInfoAt(520, 430, GARDEN_Y).zone).toBe('C'); // サッポロ広場
    const slopeMid = pointAtS(SLOPE_POINTS, sampleSlope(0, 0).total * 0.5);
    expect(areaInfoAt(slopeMid.x, slopeMid.z, floorHeightAt(slopeMid.x, slopeMid.z)).zone).toBe('D'); // 坂道
    expect(areaInfoAt(405.5, 528.8, B1_Y).zone).toBe('E'); // センター広場 B1
    expect(areaInfoAt(495, 574.5, GARDEN_Y).zone).toBe('F'); // シャトー広場
    expect(areaInfoAt(362, 535, GARDEN_Y).zone).toBe('G'); // タワー1階ロビー
  });

  it('主要エリア名が返る', () => {
    expect(areaInfoAt(520, 430, GARDEN_Y).name).toContain('サッポロ広場');
    expect(areaInfoAt(470, 578, GARDEN_Y).name).toContain('シャトー広場');
    expect(areaInfoAt(365, 648, GARDEN_Y).name).toContain('BRICK END');
    expect(areaInfoAt(420, 620, GARDEN_Y).name).toContain('ガーデンホール');
  });
});

describe('layout: R8.27 センタープラザ上階のセットバック', () => {
  const shoelace = (pts: { x: number; z: number }[]): number =>
    Math.abs(pts.reduce((acc, p, i) => acc + p.x * pts[(i + 1) % pts.length].z - pts[(i + 1) % pts.length].x * p.z, 0)) / 2;

  it('ペントハウスは元の平面の内側に収まり、ドーム位置と屋上テラスの植栽位置を含む', () => {
    for (let i = 0; i < CENTER_PLAZA_PENTHOUSE.length; i++) {
      const a = CENTER_PLAZA_PENTHOUSE[i];
      const b = CENTER_PLAZA_PENTHOUSE[(i + 1) % CENTER_PLAZA_PENTHOUSE.length];
      expect(pointInPolygon(a.x, a.z, CENTER_PLAZA_BLDG)).toBe(true);
      expect(pointInPolygon((a.x + b.x) / 2, (a.z + b.z) / 2, CENTER_PLAZA_BLDG)).toBe(true);
    }
    // 既存のドーム位置 (386, 462.5) はペントハウスの屋根に載る
    expect(pointInPolygon(386, 462.5, CENTER_PLAZA_PENTHOUSE)).toBe(true);
    // セットバックで生まれる屋上テラスの植栽位置は元の平面の内側かつペントハウスの外側
    for (const [x, z] of [[505.5, 540.0], [490.5, 558.0], [443.0, 532.0]] as [number, number][]) {
      expect(pointInPolygon(x, z, CENTER_PLAZA_BLDG)).toBe(true);
      expect(pointInPolygon(x, z, CENTER_PLAZA_PENTHOUSE)).toBe(false);
    }
    expect(shoelace(CENTER_PLAZA_PENTHOUSE)).toBeLessThan(shoelace(CENTER_PLAZA_BLDG) * 0.75);
  });
});

describe('layout: ヒーロービュー', () => {
  it('ヒーロービューは 11 箇所あり、各視点の座標が範囲内', () => {
    expect(HERO_VIEWS).toHaveLength(11);
    for (const v of HERO_VIEWS) {
      expect(Number.isFinite(v.x + v.y + v.z + v.yaw + v.pitch + v.fov)).toBe(true);
      expect(v.fov).toBeGreaterThanOrEqual(55);
      expect(v.fov).toBeLessThanOrEqual(95);
      expect(v.y).toBeGreaterThan(1);
    }
    // 1 番は北入口、5 番はセンター広場の B1 目線、10 番はプラタナス通り越しのタワー
    expect(HERO_VIEWS[0].name).toContain('北入口');
    expect(HERO_VIEWS[4].y).toBeCloseTo(B1_Y + 1.6, 2);
    expect(HERO_VIEWS[9].name).toContain('プラタナス通り');
    // 駅・スカイウォークのビューは含まない
    expect(HERO_VIEWS.some((v) => v.name.includes('スカイウォーク') || v.name.includes('アトレ'))).toBe(false);
  });
});
