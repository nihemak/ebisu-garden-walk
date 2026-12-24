/**
 * ワールドの座標・順路・床高・ゾーン判定（docs/MAP.md / docs/ROUTE.md と対応）。
 *
 * 1 単位 = 1m。原点 = 日比谷線 恵比寿駅 1 番出口の地上地点（標高約 15.2m）。
 * +X = 東、+Z = 南、+Y = 上。
 *
 * 再構築（R1）の座標は OpenStreetMap（ODbL, bbox 139.7075,35.6400,139.7185,35.6482）の
 * 建物外形・歩道・道路線形を局所座標へ換算し、公式アクセスマップ・
 * 公式バリアフリー経路・現地の公開静止画で確認した配置をもとにしている。
 *
 * R3（2026-12-19）: 駅・アトレ・スカイウォークを休止し、北入口ゲート手前から
 * ガーデンプレイス内のみを歩く直行構成へ変更。原点・ガーデン屋外の座標は R1 のまま。
 *
 * 高さ（GSI 標高 API の実測値をもとにした相対高）:
 *   1 番出口前の街路      y = 0       （標高 15.2m）
 *   アトレ 3 階・JR 東口・スカイウォーク・ガーデンプレイス地上 y = +15.2（標高約 30.4m）
 *   センター広場（B1）    y = +10.4   （地上から 4.8m 下）
 * ガーデンプレイスは高台（標高約 30m）にあり、スカイウォークは上り勾配の先で
 * ほぼ地上高に着く。旧版のように終点で 12m 降りる必要はない。
 */

export type ZoneId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';

export interface Vec2 {
  x: number;
  z: number;
}

export interface PolylineSample {
  /** 近い線分上の点 */
  px: number;
  pz: number;
  /** 全体の道のりに沿った距離 s（先頭からの累積） */
  s: number;
  /** 全長 */
  total: number;
  /** 線分の単位接線（進行方向） */
  tx: number;
  tz: number;
  /** 進行方向に対する右側を正とする符号付き横距離 */
  lateral: number;
  distance: number;
}

export const EYE_HEIGHT = 1.6;
export const GARDEN_Y = 15.2;
export const B1_Y = 10.4;

/** 北入口 → 横断歩道 → 北西ゲート（くすのき通り側）。R3 では北入口手前がスタート地点 */
export const NORTH_GATE: Vec2 = { x: 277.5, z: 465.0 };
export const CROSSING_POINTS: Vec2[] = [
  { x: 269.4, z: 448.6 },
  { x: 273.6, z: 457.5 },
  { x: 277.5, z: 465.0 },
];

/** くすのき通り（西端の恵比寿南橋方面から北東へ。OSM way 92249574 の線形） */
export const KUSUNOKI_POINTS: Vec2[] = [
  { x: 271.2, z: 459.4 },
  { x: 283.0, z: 454.0 },
  { x: 294.0, z: 449.5 },
  { x: 341.0, z: 427.0 },
  { x: 385.0, z: 409.0 },
  { x: 426.0, z: 397.5 },
  { x: 449.0, z: 394.5 },
  { x: 539.0, z: 386.3 },
];
export const KUSUNOKI_HALF_W = 4.6;

/** 北入口 → JR 線路沿いの西プロムナード（北西 → 南東。 museum/Brick End 前まで） */
export const PROMENADE_POINTS: Vec2[] = [
  { x: 277.5, z: 465.0 },
  { x: 286.0, z: 487.0 },
  { x: 301.0, z: 522.0 },
  { x: 315.0, z: 564.0 },
  { x: 324.0, z: 590.0 },
  { x: 331.0, z: 612.0 },
  { x: 340.0, z: 632.0 },
  { x: 346.0, z: 650.0 },
  { x: 356.0, z: 672.0 },
  { x: 364.0, z: 690.0 },
];
export const PROMENADE_HALF_W = 2.7;

/** ガーデンプレイスの歩行可能な外周（時計回り。最後の辺 gateEast→gateWest が北入口の開口） */
export const GARDEN_PRECINCT: Vec2[] = [
  { x: 271.5, z: 463.5 },
  { x: 276.0, z: 476.0 },
  { x: 292.0, z: 522.0 },
  { x: 310.0, z: 577.0 },
  { x: 334.0, z: 630.0 },
  { x: 362.0, z: 696.0 },
  { x: 386.0, z: 686.0 },
  { x: 405.0, z: 678.0 },
  { x: 434.1, z: 661.1 },
  { x: 449.3, z: 653.0 },
  { x: 468.0, z: 638.6 },
  { x: 491.6, z: 615.8 },
  { x: 503.8, z: 601.4 },
  { x: 504.9, z: 599.9 },
  { x: 511.8, z: 589.6 },
  { x: 517.7, z: 580.8 },
  { x: 526.9, z: 560.5 },
  { x: 535.1, z: 533.8 },
  { x: 536.6, z: 528.0 },
  { x: 538.4, z: 519.6 },
  { x: 539.7, z: 511.4 },
  { x: 540.8, z: 497.8 },
  { x: 540.8, z: 484.0 },
  { x: 540.8, z: 469.5 },
  { x: 540.0, z: 440.0 },
  { x: 539.7, z: 391.9 },
  { x: 449.6, z: 400.1 },
  { x: 427.1, z: 403.0 },
  { x: 386.8, z: 414.3 },
  { x: 343.3, z: 432.1 },
  { x: 296.3, z: 454.6 },
  { x: 284.5, z: 459.8 },
];

/** 時計広場（エントランスパビリオン前〜坂道入口） */
export const CLOCK_PLAZA = { xMin: 300, xMax: 398, zMin: 452, zMax: 532 }; // R8.15: 北端に移したマルシェ列と背後の並木（z≈453〜460）を含める
export const TREE = { x: 350.7, z: 474.0 }; // R7: 坂道の上端を北西へ 4m 延ばしたのに合わせ、軸（z = x + 123.3）上を北西へ移設

/** エントランスパビリオン（OSM way 93182041、高さ約 14.7m の時計塔付きパビリオン） */
export const PAVILION_POLY: Vec2[] = [
  { x: 285.0, z: 477.0 },
  { x: 300.0, z: 471.0 },
  { x: 307.0, z: 486.0 },
  { x: 292.0, z: 493.0 },
];
export const PAVILION = { xMin: 285, xMax: 307, zMin: 471, zMax: 493 };

/** ブルーノート・プレイス（OSM way 93182035 の北東側。ダイニング棟・2 階建て相当） */
export const BLUE_NOTE_POLY: Vec2[] = [
  { x: 328.2, z: 486.2 },
  { x: 354.2, z: 512.1 },
  { x: 346.2, z: 520.0 },
  { x: 346.5, z: 524.4 },
  { x: 322.9, z: 547.8 },
  { x: 307.8, z: 532.7 },
  { x: 309.0, z: 531.6 },
  { x: 314.3, z: 496.7 },
  { x: 320.0, z: 494.0 },
];

/** グラススクエア（ブルーノート・プレイスの南西隣。ガラス屋根のアトリウム） */
export const GLASS_SQUARE = { xMin: 318, xMax: 331, zMin: 532, zMax: 546 };
export const GLASS_SQUARE_POLY: Vec2[] = [
  { x: 318.0, z: 532.0 },
  { x: 331.0, z: 531.0 },
  { x: 331.5, z: 546.0 },
  { x: 318.5, z: 546.5 },
];

/** センタープラザ（旧三越。OSM way 343173486 を簡略化。北西〜南東の長い商業棟） */
export const CENTER_PLAZA_BLDG: Vec2[] = [
  { x: 366.8, z: 465.3 },
  { x: 390.5, z: 443.8 },
  { x: 408.5, z: 449.0 },
  { x: 439.0, z: 480.0 },
  { x: 436.9, z: 482.7 },
  { x: 456.8, z: 497.0 },
  { x: 469.6, z: 509.6 },
  { x: 495.5, z: 509.6 },
  { x: 501.5, z: 515.5 },
  { x: 501.5, z: 521.8 },
  { x: 507.5, z: 521.8 },
  { x: 507.5, z: 528.5 },
  { x: 513.9, z: 528.5 },
  { x: 513.9, z: 532.0 },
  { x: 516.9, z: 532.0 },
  { x: 516.9, z: 563.7 },
  { x: 505.3, z: 563.7 },
  { x: 505.3, z: 568.8 },
  { x: 479.4, z: 568.8 },
  { x: 455.9, z: 545.4 },
  { x: 459.3, z: 542.0 },
  { x: 427.4, z: 527.6 },
  { x: 401.3, z: 501.7 },
  { x: 397.9, z: 505.0 },
  { x: 387.9, z: 495.1 },
  { x: 390.9, z: 492.1 },
  { x: 366.8, z: 470.6 },
];

/**
 * R8.27: センタープラザ上階のセットバックしたペントハウス（G+18.2〜G+21.0）の平面。
 * CENTER_PLAZA_BLDG の内側に約4m以上のテラス帯を残し、北西のドーム位置 (386, 462.5) を含む。
 */
export const CENTER_PLAZA_PENTHOUSE: Vec2[] = [
  { x: 371.5, z: 467.2 },
  { x: 391.7, z: 448.8 },
  { x: 406.1, z: 453.0 },
  { x: 435.5, z: 488.0 },
  { x: 453.0, z: 502.0 },
  { x: 468.0, z: 514.0 },
  { x: 491.5, z: 514.0 },
  { x: 491.5, z: 549.5 },
  { x: 480.0, z: 549.5 },
  { x: 456.5, z: 530.5 },
  { x: 430.0, z: 523.0 },
  { x: 408.0, z: 501.5 },
  { x: 396.5, z: 491.5 },
  { x: 371.5, z: 468.1 },
];

/** 恵比寿ガーデンテラス弐番館（OSM way 93182036。低層部にシネマ・ショップ） */
export const TERRACE2_POLY: Vec2[] = [
  { x: 460.5, z: 512.8 },
  { x: 464.0, z: 512.9 },
  { x: 464.0, z: 509.6 },
  { x: 495.5, z: 509.6 },
  { x: 495.5, z: 515.5 },
  { x: 501.5, z: 515.5 },
  { x: 501.5, z: 521.8 },
  { x: 507.5, z: 521.8 },
  { x: 507.5, z: 528.5 },
  { x: 513.9, z: 528.5 },
  { x: 513.9, z: 532.0 },
  { x: 516.9, z: 532.0 },
  { x: 516.9, z: 563.7 },
  { x: 505.3, z: 563.7 },
  { x: 505.3, z: 568.8 },
  { x: 479.4, z: 568.8 },
  { x: 479.5, z: 559.5 },
  { x: 473.0, z: 559.5 },
  { x: 473.0, z: 553.5 },
  { x: 466.3, z: 553.5 },
  { x: 466.3, z: 547.1 },
  { x: 460.5, z: 547.1 },
];

/** サッポロホールディングス本社／YEBISU BREWERY TOKYO（OSM way 93182038、7 階・33.6m） */
export const SAPPORO_HQ_POLY: Vec2[] = [
  { x: 442.2, z: 442.3 },
  { x: 458.6, z: 426.3 },
  { x: 465.2, z: 433.0 },
  { x: 470.4, z: 427.8 },
  { x: 508.5, z: 466.3 },
  { x: 503.4, z: 471.2 },
  { x: 511.5, z: 479.4 },
  { x: 493.8, z: 496.8 },
  { x: 487.1, z: 490.1 },
  { x: 478.1, z: 498.9 },
  { x: 466.1, z: 486.7 },
  { x: 461.8, z: 490.9 },
  { x: 445.5, z: 474.5 },
  { x: 449.5, z: 470.5 },
  { x: 439.6, z: 460.5 },
  { x: 435.3, z: 464.7 },
  { x: 426.2, z: 455.5 },
  { x: 430.7, z: 451.1 },
  { x: 438.4, z: 458.9 },
  { x: 448.7, z: 448.8 },
];

/** サッポロ広場（本社ビルの北〜北東。レンガ舗装・記念物の彫刻・北東側の水辺の庭園） */
export const SAPPO_SQUARE = { xMin: 438, xMax: 540, zMin: 398, zMax: 468 };

/**
 * センター広場（B1・ガラス大屋根の下）。OSM way 343173487 の対角四角形（約 40m 角）。
 * 北西辺の中央から坂道のプロムナードが下り、南東辺の中央からシャトー広場へスロープで上がる。
 */
export const CENTER_COURT: Vec2[] = [
  { x: 378.4, z: 524.6 },
  { x: 400.0, z: 500.0 },
  { x: 432.8, z: 533.0 },
  { x: 409.9, z: 555.8 },
];
export const CENTER = { cx: 405.5, cz: 528.8, halfLen: 23.3, halfWid: 16.2 };
/** センター広場の軸（北西→南東）と南西向き法線（`garden_plaza.ts` の `axis`・`nSW` と同じ値） */
export const CENTER_AXIS = { x: 0.7076568445549292, z: 0.7065562895867256 };
/**
 * R8.39: センター広場 B1 の南東端、スロープ開口の両サイドに置く広い階段（NE・SW の2基）。
 * `(sAx, lat)` は広場中心基準の軸座標。プレイヤーは滑らかに歩いて上れる（見た目は段状）。
 */
export const CENTER_SE_STAIRS = [
  { key: 'ne', latMin: -12.2, latMax: -5.7, sStart: 18.6, sEnd: 22.15, steps: 7, run: 0.36, rise: 0.18 },
  { key: 'sw', latMin: 6.2, latMax: 12.0, sStart: 19.6, sEnd: 22.15, steps: 6, run: 0.36, rise: 0.18 },
] as const;

/**
 * 地上の舗装に空ける開口部（坂道のプロムナード + センター広場 B1 をすっぽり覆う T 字型）。
 * 坂道軸 u=(0.707,0.707)・法線 v=(-0.707,0.707) の (s, v) 座標で定義した領域を世界座標へ変換したもの。
 */
export const CENTER_OPENING_HOLE: Vec2[] = [
  // R7: 坂道を幅 12m に広げ、上端を北西へ 4m 延ばしたことに合わせて、開口を軸から左右 ±8.95m に広げた
  // （坂道の中心線は z = x + 123.3。上端 (359.2,482.5) → 下端 (392.0,515.3)）
  { x: 365.53, z: 476.17 },
  { x: 394.68, z: 505.32 },
  { x: 400.3, z: 499.7 },
  { x: 433.2, z: 532.6 },
  // R5: センター広場 B1 → シャトー広場のスロープ（幅 6.4m）の堀も開口に含め、地上の舗装が蓋をしないようにする
  { x: 423.61, z: 542.14 },
  { x: 452.26, z: 570.74 },
  { x: 447.74, z: 575.26 },
  { x: 419.09, z: 546.66 },
  { x: 409.5, z: 556.4 },
  { x: 376.6, z: 523.5 },
  { x: 382.07, z: 518.03 },
  { x: 352.87, z: 488.83 },
];

/** 坂道のプロムナード（時計広場 → センター広場 B1）。約 38m で 4.8m 下る */
export const SLOPE_POINTS: Vec2[] = [
  // R7: 軸の直線 z = x + 123.3 に沿って上端を北西へ 4m 延ばし、全長を約 46.4m にした
  { x: 359.2, z: 482.5 },
  { x: 368.0, z: 491.3 },
  { x: 380.0, z: 503.3 },
  { x: 392.0, z: 515.3 },
];
export const SLOPE_HALF_W = 6.0; // R7: 歩行幅 12m（R6 の 10m から +2m）
export const SLOPE_EDGE_LAT = 8.95; // R7: 柵の外側の側帯・外周擁壁・地上開口の半幅（R6 の 7.95m から +1m）

/** センター広場 B1 → シャトー広場へ上がるスロープ（南東辺の中央から） */
export const RAMP = { x1: 421.4, z1: 544.4, x2: 450.0, z2: 573.0, y1: B1_Y, y2: GARDEN_Y, halfW: 2.6 };

/** プラタナス通り（くすのき通りから南西へカーブする道路。OSM way 1467908326 + 92197461） */
export const PLATANUS_POINTS: Vec2[] = [
  { x: 539.0, z: 386.3 },
  { x: 538.0, z: 395.0 },
  { x: 539.0, z: 410.0 },
  { x: 546.0, z: 471.0 },
  { x: 546.4, z: 484.0 },
  { x: 546.4, z: 498.0 },
  { x: 545.3, z: 512.1 },
  { x: 543.9, z: 520.6 },
  { x: 542.1, z: 529.3 },
  { x: 540.5, z: 535.3 },
  { x: 532.1, z: 562.5 },
  { x: 522.6, z: 583.5 },
  { x: 516.5, z: 592.7 },
  { x: 509.5, z: 603.2 },
  { x: 508.2, z: 604.9 },
  { x: 495.7, z: 619.6 },
  { x: 471.7, z: 642.8 },
  { x: 452.3, z: 657.7 },
  { x: 437.5, z: 665.5 },
];
export const PLATANUS_HALF_W = 4.4;

/** シャトー広場（Chateau 前の前庭） */
export const CHATEAU_PLAZA = { xMin: 452, xMax: 530, zMin: 552, zMax: 602 };

/** シャトーレストラン（OSM way 343173484。3 階建て相当のフランス風シャトー） */
export const CHATEAU_POLY: Vec2[] = [
  { x: 453.0, z: 610.0 },
  { x: 456.0, z: 607.0 },
  { x: 471.0, z: 586.0 },
  { x: 479.0, z: 581.0 },
  { x: 491.0, z: 594.0 },
  { x: 486.0, z: 599.0 },
  { x: 472.0, z: 609.0 },
  { x: 474.0, z: 611.0 },
  { x: 470.0, z: 616.0 },
  { x: 467.0, z: 613.0 },
  { x: 459.0, z: 614.0 },
];
export const CHATEAU = { cx: 470.0, cz: 598.0 };

/** 東京都写真美術館（OSM way 93182033。線路沿いの細長い棟） */
export const MUSEUM_POLY: Vec2[] = [
  { x: 336.1, z: 597.0 },
  { x: 346.0, z: 592.6 },
  { x: 349.4, z: 600.2 },
  { x: 352.3, z: 599.0 },
  { x: 355.3, z: 605.7 },
  { x: 358.3, z: 604.4 },
  { x: 362.7, z: 614.3 },
  { x: 366.6, z: 612.6 },
  { x: 375.9, z: 633.4 },
  { x: 372.5, z: 634.9 },
  { x: 384.9, z: 662.7 },
  { x: 368.5, z: 669.9 },
];
export const MUSEUM = { cx: 358.0, cz: 631.0, entrance: { x: 372.5, z: 631.0 } };

/** BRICK END（写真美術館の北西側に接する赤レンガの飲食棟） */
export const BRICK_END_POLY: Vec2[] = [
  { x: 340.5, z: 598.5 },
  { x: 356.5, z: 607.5 },
  { x: 349.5, z: 619.0 },
  { x: 335.0, z: 607.0 },
];
export const BRICK_END = { cx: 347.9, cz: 608.0, width: 17.0, depth: 10.5, rotY: -Math.PI / 4 };

/**
 * 恵比寿ガーデンプレイス（タワー基壇・多目的ホールを含む。OSM way 93182025）。
 * ザ・ガーデンホール／ルームは南側の基壇部分に含まれる（公式の延床面積にホールを含む）。
 */
export const TOWER_PODIUM: Vec2[] = [
  { x: 367.8, z: 514.2 },
  { x: 432.6, z: 578.3 },
  { x: 424.2, z: 586.7 },
  { x: 427.3, z: 589.7 },
  { x: 428.8, z: 588.2 },
  { x: 442.9, z: 602.2 },
  { x: 439.2, z: 605.9 },
  { x: 443.1, z: 609.7 },
  { x: 394.5, z: 656.0 },
  { x: 374.8, z: 636.6 },
  { x: 385.2, z: 626.2 },
  { x: 335.1, z: 576.7 },
  { x: 338.5, z: 573.4 },
  { x: 327.7, z: 562.8 },
  { x: 340.1, z: 550.5 },
  { x: 335.8, z: 546.2 },
];

/** タワー1階ロビー（Zone G）。基壇の北西辺に差し込むように配置し、奥行きを確保する */
export const LOBBY = { xMin: 350.5, xMax: 374.0, zMin: 522.0, zMax: 548.0 };
export const LOBBY_DOOR = { x1: 350.5, z1: 532.0, x2: 360.0, z2: 522.0 };

/** タワー基壇の当たり判定（ロビー部分をえぐり取った多角形） */
export const TOWER_SOLID_POLY: Vec2[] = [
  { x: 367.8, z: 514.2 },
  { x: 432.6, z: 578.3 },
  { x: 424.2, z: 586.7 },
  { x: 427.3, z: 589.7 },
  { x: 428.8, z: 588.2 },
  { x: 442.9, z: 602.2 },
  { x: 439.2, z: 605.9 },
  { x: 443.1, z: 609.7 },
  { x: 394.5, z: 656.0 },
  { x: 374.8, z: 636.6 },
  { x: 385.2, z: 626.2 },
  { x: 335.1, z: 576.7 },
  { x: 338.5, z: 573.4 },
  { x: 327.7, z: 562.8 },
  { x: 340.1, z: 550.5 },
  { x: 350.5, z: 532.0 },
  { x: 350.5, z: 548.0 },
  { x: 374.0, z: 548.0 },
  { x: 374.0, z: 522.0 },
  { x: 360.0, z: 522.0 },
];

/**
 * タワー基壇の 1 階（地上〜G+6.2m）の当たり判定・コア外形（R8.38）。
 * 南西辺 (385.2,626.2)→(335.1,576.7) だけを内側へ 4.8m 奥にずらし、
 * 地上階に深いアーケード（東西の通り抜け動線）を彫り込む。
 * 上層の外観は TOWER_SOLID_POLY のまま（アーケードの上にせり出す）。
 */
export const TOWER_GROUND_POLY: Vec2[] = [
  { x: 367.8, z: 514.2 },
  { x: 432.6, z: 578.3 },
  { x: 424.2, z: 586.7 },
  { x: 427.3, z: 589.7 },
  { x: 428.8, z: 588.2 },
  { x: 442.9, z: 602.2 },
  { x: 439.2, z: 605.9 },
  { x: 443.1, z: 609.7 },
  { x: 394.5, z: 656.0 },
  { x: 374.8, z: 636.6 },
  { x: 385.2, z: 626.2 },
  // R8.38: 南西辺の外側線 (385.2,626.2)→(335.1,576.7) を内側へ 4.8m ずらした内壁（旧 P10'→P12）
  { x: 388.57, z: 622.79 },
  { x: 338.5, z: 573.4 },
  { x: 327.7, z: 562.8 },
  { x: 340.1, z: 550.5 },
  { x: 350.5, z: 532.0 },
  { x: 350.5, z: 548.0 },
  { x: 374.0, z: 548.0 },
  { x: 374.0, z: 522.0 },
  { x: 360.0, z: 522.0 },
];

/** タワーの高層シャフト（36m 角を 45° 回転。高さ 167m・40 階） */
export const TOWER = { cx: 388.0, cz: 586.0, size: 36.0, rotY: -Math.PI / 4, height: 167.0 };
export const PODIUM = { height: 22.0, y0: GARDEN_Y, y1: GARDEN_Y + 22.0 };

/** ザ・ガーデンホール／ルーム（タワー基壇の南側に重ねる低層ホール棟） */
export const GARDEN_HALL = { cx: 411.0, cz: 613.0, sx: 34.0, sz: 20.0, rotY: -Math.PI / 4, height: 16.0 };

/** ウェスティンホテル東京（OSM way 187289869。21 階・89.9m） */
export const WESTIN_POLY: Vec2[] = [
  { x: 527.0, z: 613.2 },
  { x: 532.6, z: 613.0 },
  { x: 534.9, z: 606.8 },
  { x: 547.5, z: 606.9 },
  { x: 547.6, z: 596.8 },
  { x: 552.6, z: 592.0 },
  { x: 563.8, z: 592.1 },
  { x: 563.9, z: 581.9 },
  { x: 568.1, z: 579.8 },
  { x: 568.2, z: 575.5 },
  { x: 576.1, z: 575.3 },
  { x: 580.9, z: 569.2 },
  { x: 587.2, z: 568.2 },
  { x: 593.0, z: 571.3 },
  { x: 595.2, z: 576.3 },
  { x: 603.8, z: 576.3 },
  { x: 603.8, z: 614.6 },
  { x: 596.0, z: 614.6 },
  { x: 586.1, z: 630.9 },
  { x: 574.8, z: 634.7 },
  { x: 574.8, z: 638.9 },
  { x: 570.7, z: 642.2 },
  { x: 570.6, z: 664.7 },
  { x: 526.6, z: 664.4 },
  { x: 524.0, z: 651.4 },
  { x: 524.2, z: 624.6 },
  { x: 527.0, z: 624.4 },
];
export const WESTIN = { cx: 562.0, cz: 612.0, height: 89.9 };

/** 恵比寿ガーデンテラス壱番館（OSM way 220455217。32 階・107.97m） */
export const TERRACE1_POLY: Vec2[] = [
  { x: 511.5, z: 634.8 },
  { x: 511.7, z: 665.2 },
  { x: 500.8, z: 665.3 },
  { x: 500.9, z: 676.4 },
  { x: 520.2, z: 676.3 },
  { x: 520.3, z: 682.7 },
  { x: 526.2, z: 682.6 },
  { x: 526.5, z: 709.3 },
  { x: 520.1, z: 709.3 },
  { x: 520.2, z: 720.6 },
  { x: 514.2, z: 720.6 },
  { x: 514.3, z: 727.6 },
  { x: 505.3, z: 727.7 },
  { x: 505.2, z: 718.3 },
  { x: 489.2, z: 718.4 },
  { x: 489.1, z: 712.9 },
  { x: 481.8, z: 712.9 },
  { x: 481.8, z: 709.1 },
  { x: 475.8, z: 709.1 },
  { x: 475.5, z: 676.8 },
  { x: 488.1, z: 676.7 },
  { x: 487.9, z: 646.9 },
  { x: 494.0, z: 646.8 },
  { x: 494.0, z: 640.9 },
  { x: 500.1, z: 640.9 },
  { x: 500.1, z: 634.9 },
];
export const TERRACE1 = { cx: 500.0, cz: 684.0, height: 107.97 };

/**
 * スタート地点（R7: 坂道プロムナードの下側からツリーを見上げる構図）。
 * B1 側の坂道終点 (392.0,515.3) から約 5m 上った軸の中心線上で、大屋根の開口の約 0.9m 手前。
 * 床高は坂道の傾斜（GARDEN_Y → B1_Y を全長 46.386m で割る）から求めた約 10.912m。
 */
export const START = { x: 388.5, y: 10.9122, z: 511.8, yaw: 315, pitch: 10 };

export interface HeroView {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
}

/**
 * ヒーローショットのカメラ（docs/VIEWPOINTS.md と対応）。
 * y: カメラ（目）の高さ。地上の目線は 16.8、B1 は 12.0。
 * yaw: 北(-Z)を 0°、東(+X)を 90°、南(+Z)を 180°、西を 270°。
 * forward = (sin(yaw), 0, -cos(yaw))、pitch は上が正。
 */
const EYE_GROUND = GARDEN_Y + EYE_HEIGHT; // 16.8
const EYE_B1 = B1_Y + EYE_HEIGHT; // 12.0

export const HERO_VIEWS: HeroView[] = [
  { id: 1, name: '北入口・エントランスパビリオンと時計塔', x: 268.8, y: EYE_GROUND, z: 453.5, yaw: 131, pitch: 6, fov: 70 },
  { id: 2, name: '坂道の下から見上げるクリスマスツリーと坂道の軸', x: START.x, y: START.y + EYE_HEIGHT, z: START.z, yaw: 315, pitch: 10, fov: 68 },
  { id: 3, name: '時計広場のクリスマスツリーと時計塔', x: 361.0, y: EYE_GROUND, z: 470.0, yaw: 250, pitch: 11, fov: 74 },
  { id: 4, name: '坂道のプロムナードとガラスの大屋根', x: 360.6, y: 16.6, z: 483.9, yaw: 135, pitch: -4, fov: 70 },
  { id: 5, name: 'センター広場・バカラのシャンデリアと大屋根', x: 393.0, y: EYE_B1, z: 515.5, yaw: 140, pitch: 21, fov: 72 },
  { id: 6, name: 'センター広場 B1・店先のアーケード', x: 418.0, y: EYE_B1, z: 540.0, yaw: 290, pitch: 6, fov: 72 },
  { id: 7, name: 'サッポロ広場とブリュワリー', x: 533.0, y: EYE_GROUND, z: 417.0, yaw: 223, pitch: 6, fov: 68 },
  { id: 8, name: 'センタープラザ入口とローズピンクのアーチ', x: 350.0, y: EYE_GROUND, z: 468.5, yaw: 85, pitch: 8, fov: 68 },
  { id: 9, name: 'シャトー広場とフランス風シャトー', x: 495.0, y: EYE_GROUND, z: 574.5, yaw: 221, pitch: 5, fov: 68 },
  { id: 10, name: 'プラタナス通りとガーデンホール・タワー', x: 485.0, y: EYE_GROUND, z: 632.0, yaw: 279, pitch: 12, fov: 66 },
  { id: 11, name: 'タワー1階ロビーとガラスの照明', x: 362.0, y: EYE_GROUND, z: 535.0, yaw: 135, pitch: 5, fov: 72 },
];

function precompute(points: Vec2[]): { lengths: number[]; total: number } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const d = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    lengths.push(d);
    total += d;
  }
  return { lengths, total };
}

const SLOPE_META = precompute(SLOPE_POINTS);
const PLATANUS_META = precompute(PLATANUS_POINTS);
const PROMENADE_META = precompute(PROMENADE_POINTS);

export function samplePolyline(points: Vec2[], meta: { lengths: number[]; total: number }, x: number, z: number): PolylineSample {
  let bestDist = Infinity;
  let best: PolylineSample | null = null;
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = meta.lengths[i] || 1e-6;
    const tx = dx / len;
    const tz = dz / len;
    const raw = (x - a.x) * tx + (z - a.z) * tz;
    const t = Math.max(0, Math.min(len, raw));
    const px = a.x + tx * t;
    const pz = a.z + tz * t;
    const dist = Math.hypot(x - px, z - pz);
    // 右法線 = (-tz, tx) に対して正（右側）
    const lateral = (x - px) * -tz + (z - pz) * tx;
    if (dist < bestDist) {
      bestDist = dist;
      best = { px, pz, s: acc + t, total: meta.total, tx, tz, lateral, distance: dist };
    }
    acc += len;
  }
  return best as PolylineSample;
}

export function sampleSlope(x: number, z: number): PolylineSample {
  return samplePolyline(SLOPE_POINTS, SLOPE_META, x, z);
}

export function samplePlatanus(x: number, z: number): PolylineSample {
  return samplePolyline(PLATANUS_POINTS, PLATANUS_META, x, z);
}

export function samplePromenade(x: number, z: number): PolylineSample {
  return samplePolyline(PROMENADE_POINTS, PROMENADE_META, x, z);
}

/** ポリライン上の距離 s の点（区間ごとのタプル { ax, az, bx, bz, len, s0, tx, tz } を検索） */
export function pointAtS(points: Vec2[], s: number): { x: number; z: number; tx: number; tz: number; s: number; total: number } {
  const meta = precompute(points);
  let remain = Math.max(0, Math.min(meta.total, s));
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = meta.lengths[i];
    const a = points[i];
    const b = points[i + 1];
    const tx = len > 1e-6 ? (b.x - a.x) / len : 0;
    const tz = len > 1e-6 ? (b.z - a.z) / len : 1;
    if (remain <= len || i === points.length - 2) {
      return { x: a.x + tx * remain, z: a.z + tz * remain, tx, tz, s: acc + remain, total: meta.total };
    }
    remain -= len;
    acc += len;
  }
  const a = points[points.length - 1];
  return { x: a.x, z: a.z, tx: 0, tz: 1, s: meta.total, total: meta.total };
}

export function sampleSegment(x1: number, z1: number, x2: number, z2: number, x: number, z: number): {
  t: number;
  raw: number;
  px: number;
  pz: number;
  tx: number;
  tz: number;
  lateral: number;
  distance: number;
  length: number;
} {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz) || 1e-6;
  const tx = dx / length;
  const tz = dz / length;
  const raw = (x - x1) * tx + (z - z1) * tz;
  const t = Math.max(0, Math.min(length, raw));
  const px = x1 + tx * t;
  const pz = z1 + tz * t;
  const lateral = (x - px) * -tz + (z - pz) * tx;
  return { t, raw, px, pz, tx, tz, lateral, distance: Math.hypot(x - px, z - pz), length };
}

/** レイキャスティングによる多角形内外判定 */
export function pointInPolygon(x: number, z: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** くすのき通りの中心線 z（x について単調に増加する区間で線形補間） */
export function roadCenterZ(x: number): number {
  const pts = KUSUNOKI_POINTS;
  if (x <= pts[0].x) return pts[0].z;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / Math.max(1e-6, b.x - a.x);
      return a.z + (b.z - a.z) * t;
    }
  }
  return pts[pts.length - 1].z;
}

/** プラタナス通りの中心線 z（SVG/領域判定用の近似。x 単調区間で補間） */
export function platanusCenterX(z: number): number {
  const pts = PLATANUS_POINTS.slice(3); // (546,471) 以南
  if (z <= pts[0].z) return pts[0].x;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (z >= a.z && z <= b.z) {
      const t = (z - a.z) / Math.max(1e-6, b.z - a.z);
      return a.x + (b.x - a.x) * t;
    }
  }
  return pts[pts.length - 1].x;
}

/** 床の高さ（y）。プレイヤーはガーデンプレイス内のみを歩く。 */
export function floorHeightAt(x: number, z: number): number {
  // 坂道のプロムナード（時計広場 GARDEN_Y → センター広場 B1）
  const sl = sampleSlope(x, z);
  if (sl.distance <= SLOPE_HALF_W + 0.8) {
    const t = Math.max(0, Math.min(1, sl.s / sl.total));
    return GARDEN_Y + (B1_Y - GARDEN_Y) * t;
  }

  // センター広場 B1 → シャトー広場へ上がるスロープ
  const rp = sampleSegment(RAMP.x1, RAMP.z1, RAMP.x2, RAMP.z2, x, z);
  if (rp.raw >= -0.4 && rp.raw <= rp.length + 0.4 && Math.abs(rp.lateral) <= RAMP.halfW + 0.9) {
    const t = Math.max(0, Math.min(1, rp.raw / rp.length));
    return RAMP.y1 + (RAMP.y2 - RAMP.y1) * t;
  }

  // R8.39: センター広場南東端の両サイド階段（NE・SW）。段状の見た目に対して滑らかな傾斜で高さを返す
  {
    const rx = x - CENTER.cx;
    const rz = z - CENTER.cz;
    const ax = CENTER_AXIS.x;
    const az = CENTER_AXIS.z;
    const sAx = rx * ax + rz * az;
    const lat = rx * -az + rz * ax;
    for (const st of CENTER_SE_STAIRS) {
      if (sAx >= st.sStart && sAx <= st.sEnd && lat >= st.latMin && lat <= st.latMax) {
        const t = Math.max(0, Math.min(1, (sAx - st.sStart) / (st.steps * st.run)));
        return B1_Y + st.steps * st.rise * t;
      }
    }
  }

  // センター広場（B1）
  if (pointInPolygon(x, z, CENTER_COURT)) return B1_Y;

  // ガーデンプレイス全域（高台の地上レベル。北側のくすのき通り沿い〜サッポロ広場を含む）
  return GARDEN_Y;
}

export interface AreaInfo {
  zone: ZoneId;
  name: string;
  sub?: string;
}

export function areaInfoAt(x: number, z: number, y: number): AreaInfo {
  // タワー1階ロビー（Zone G）
  if (x >= LOBBY.xMin - 0.5 && x <= LOBBY.xMax + 0.5 && z >= LOBBY.zMin - 0.5 && z <= LOBBY.zMax + 0.5 && y > GARDEN_Y - 1.0) {
    return { zone: 'G', name: 'タワー1階 公共ロビー', sub: 'エントランスホール' };
  }

  // 坂道のプロムナード（時計広場 → センター広場 B1）→ Zone D
  const sl = sampleSlope(x, z);
  if (sl.distance <= SLOPE_HALF_W + 1.5 && sl.s > 0.5 && sl.s < sl.total - 0.5) {
    return { zone: 'D', name: '坂道のプロムナード', sub: 'シャンパンゴールドの並木' };
  }

  // センター広場（B1・大屋根）→ Zone E
  if (pointInPolygon(x, z, CENTER_COURT)) {
    return { zone: 'E', name: 'センター広場', sub: 'B1・ガラスの大屋根' };
  }

  // エントランスパビリオン・北入口・プロムナード北側 → Zone A
  if (x >= PAVILION.xMin - 1 && x <= PAVILION.xMax + 1 && z >= PAVILION.zMin - 1 && z <= PAVILION.zMax + 1) {
    return { zone: 'A', name: 'エントランスパビリオン', sub: 'からくり時計' };
  }
  if (x < 312 && z < 512 && (Math.hypot(x - 277.5, z - 465) < 16 || (x > 268 && x < 312 && z >= 448 && z < 512))) {
    if (z < 470) return { zone: 'A', name: '北入口・横断歩道', sub: 'くすのき通り' };
    return { zone: 'A', name: 'JR線路沿いプロムナード', sub: '北入口 → 時計広場' };
  }

  // 時計広場 → Zone B
  if (x >= CLOCK_PLAZA.xMin - 2 && x <= CLOCK_PLAZA.xMax && z >= CLOCK_PLAZA.zMin && z <= CLOCK_PLAZA.zMax) {
    return { zone: 'B', name: '時計広場', sub: 'クリスマスツリー・マルシェ' };
  }

  // サッポロ広場・本社／ブリュワリー → Zone C
  if (x >= SAPPO_SQUARE.xMin && x <= SAPPO_SQUARE.xMax && z >= SAPPO_SQUARE.zMin && z <= SAPPO_SQUARE.zMax) {
    return { zone: 'C', name: 'サッポロ広場', sub: '水辺の庭園と彫刻' };
  }

  // ガーデンテラス弐番館・シネマ前／シャトー広場 → Zone F
  if (x >= 462 && x <= 538 && z >= 545 && z <= 585) {
    return { zone: 'F', name: 'シャトー広場', sub: 'ガーデンテラス弐番館前' };
  }

  // プラタナス通り → Zone F
  const pl = samplePlatanus(x, z);
  if (pl.distance <= 11 && z > 470) {
    return { zone: 'F', name: 'プラタナス通り', sub: 'イルミネーションの並木' };
  }

  // シャトー広場・シャトー前 → Zone F
  if (x >= CHATEAU_PLAZA.xMin && x <= CHATEAU_PLAZA.xMax + 8 && z >= CHATEAU_PLAZA.zMin - 4 && z <= CHATEAU_PLAZA.zMax + 18) {
    return { zone: 'F', name: 'シャトー広場', sub: 'フランス風シャトー' };
  }

  // ザ・ガーデンホール前 → Zone F
  if (x >= 392 && x <= 448 && z >= 590 && z <= 646) {
    return { zone: 'F', name: 'ザ・ガーデンホール前', sub: '多目的ホール' };
  }

  // 東京都写真美術館・BRICK END 前 → Zone F
  if (x >= 330 && x <= 402 && z >= 590 && z <= 692) {
    return { zone: 'F', name: '東京都写真美術館・BRICK END前', sub: '美術館エントランス' };
  }

  // 恵比寿ガーデンプレイス全体（屋外）→ Zone F
  return { zone: 'F', name: '恵比寿ガーデンプレイス', sub: 'ガーデンテラス' };
}
