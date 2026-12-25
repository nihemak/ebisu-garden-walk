/**
 * 地図の移動先とタイトル画面の開始場所候補で共有する主要スポット。
 * 座標はワールド座標（m、+X=東、+Z=南）、向きは度（0=北、90=東）。
 */
export interface MapDestination {
  id: string;
  name: string;
  x: number;
  z: number;
  /** 到着時の向き（度。0=北、90=東） */
  yaw: number;
  /** 到着時の見上げ・見下ろし（度） */
  pitch: number;
}

export const MAP_DESTINATIONS: MapDestination[] = [
  { id: 'north-gate', name: '北入口', x: 281.5, z: 466.0, yaw: 135, pitch: 6 },
  { id: 'pavilion', name: 'パビリオン前', x: 308.0, z: 500.0, yaw: 255, pitch: 8 },
  { id: 'clock-plaza', name: '時計広場（ツリー）', x: 342.0, z: 484.0, yaw: 41, pitch: 10 },
  { id: 'center-plaza', name: 'センタープラザ入口', x: 350.0, z: 468.5, yaw: 85, pitch: 8 },
  { id: 'slope-top', name: '坂道入口', x: 360.6, z: 483.9, yaw: 135, pitch: -4 },
  { id: 'slope-mid', name: '坂道中腹', x: 377.0, z: 500.3, yaw: 135, pitch: 2 },
  { id: 'slope-bottom', name: '坂道の下（スタート地点）', x: 388.5, z: 511.8, yaw: 315, pitch: 10 },
  { id: 'center-b1', name: 'センター広場 B1', x: 401.0, z: 538.0, yaw: 26, pitch: 16 },
  { id: 'b1-arcade', name: 'B1 アーケード', x: 418.0, z: 540.0, yaw: 290, pitch: 6 },
  { id: 'sapporo', name: 'サッポロ広場', x: 533.0, z: 417.0, yaw: 223, pitch: 6 },
  { id: 'platanus', name: 'プラタナス通り', x: 529.0, z: 540.0, yaw: 180, pitch: 4 },
  { id: 'chateau', name: 'シャトー広場', x: 495.0, z: 574.5, yaw: 221, pitch: 5 },
  { id: 'museum', name: '写真美術館前', x: 392.0, z: 663.0, yaw: 313, pitch: 8 },
  { id: 'brick-end', name: 'BRICK END 前', x: 342.0, z: 594.0, yaw: 157, pitch: 4 },
  { id: 'tower-lobby', name: 'タワー1階ロビー', x: 362.0, z: 535.0, yaw: 135, pitch: 5 },
];
