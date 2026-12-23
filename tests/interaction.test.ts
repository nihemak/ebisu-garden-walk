import { describe, expect, it } from 'vitest';
import { CollisionWorld } from '../src/world/collision';
import { PlayerController, WALK_SPEED, type InputState } from '../src/player/controller';
import {
  MAP_BOUNDS,
  MAP_DESTINATIONS,
  createMapProjection,
  findNearestWalkablePoint,
  forwardVector,
} from '../src/ui/map';
import { GARDEN_PRECINCT, START, TREE, pointInPolygon } from '../src/world/layout';

function makeInput(overrides: Partial<InputState> = {}): InputState {
  return {
    forward: false,
    back: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
    lookUp: false,
    lookDown: false,
    sprint: false,
    standStill: false,
    mouseDX: 0,
    mouseDY: 0,
    moveX: 0,
    moveY: 0,
    ...overrides,
  };
}

function step(player: PlayerController, input: InputState, seconds: number): void {
  const dt = 0.05;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) player.update(dt, input, { sensitivity: 1, fov: 70 });
}

describe('player: タッチ用アナログ移動', () => {
  it('スティックを半分倒すと歩く向きは変わらず、速さが約半分になる', () => {
    const collision = new CollisionWorld();
    const player = new PlayerController(collision, 400, 600, 0); // 北向き
    player.reset(400, 600, 0, 0);
    step(player, makeInput({ moveY: 0.5 }), 1.5);
    const half = player.snapshot();
    expect(half.z).toBeLessThan(600);
    expect(Math.abs(half.x - 400)).toBeLessThan(0.05);
    expect(half.speed).toBeGreaterThan(WALK_SPEED * 0.4);
    expect(half.speed).toBeLessThan(WALK_SPEED * 0.6);

    const playerFull = new PlayerController(new CollisionWorld(), 400, 600, 0);
    playerFull.reset(400, 600, 0, 0);
    step(playerFull, makeInput({ moveY: 1 }), 1.5);
    const full = playerFull.snapshot();
    expect(full.speed).toBeGreaterThan(WALK_SPEED * 0.9);
    expect(full.speed).toBeLessThanOrEqual(WALK_SPEED * 1.01);
  });

  it('右スティック（moveX）は向いている方の右へ移動する', () => {
    const player = new PlayerController(new CollisionWorld(), 400, 600, 90); // 東向き
    player.reset(400, 600, 90, 0);
    step(player, makeInput({ moveY: 1 }), 1.5);
    const snap = player.snapshot();
    // yaw 90°（東）の前進は +X、右は +Z（南）
    expect(snap.x).toBeGreaterThan(401);
    expect(Math.abs(snap.z - 600)).toBeLessThan(0.05);
    // 右入力
    const playerRight = new PlayerController(new CollisionWorld(), 400, 600, 90);
    playerRight.reset(400, 600, 90, 0);
    step(playerRight, makeInput({ moveX: 1 }), 1.5);
    const snapRight = playerRight.snapshot();
    expect(snapRight.z).toBeGreaterThan(601);
    expect(Math.abs(snapRight.x - 400)).toBeLessThan(0.05);
  });

  it('キーボードとスティックを同時に入力しても斜めが速くなりすぎない', () => {
    const player = new PlayerController(new CollisionWorld(), 400, 600, 0);
    player.reset(400, 600, 0, 0);
    step(player, makeInput({ forward: true, moveY: 1, moveX: 1 }), 1.5);
    const snap = player.snapshot();
    expect(snap.speed).toBeLessThanOrEqual(WALK_SPEED * 1.02);
    expect(snap.speed).toBeGreaterThan(WALK_SPEED * 0.85);
  });
});

describe('map: 投影と現在地の向き', () => {
  it('地図の投影は北が上・東が右になる', () => {
    const proj = createMapProjection(300, 300, MAP_BOUNDS, 12);
    const west = proj.project(MAP_BOUNDS.minX, 500);
    const east = proj.project(MAP_BOUNDS.maxX, 500);
    const north = proj.project(400, MAP_BOUNDS.minZ);
    const south = proj.project(400, MAP_BOUNDS.maxZ);
    expect(east.x).toBeGreaterThan(west.x);
    expect(south.y).toBeGreaterThan(north.y);
    // 縦横比を保って投影する
    const scaleX = (east.x - west.x) / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX);
    const scaleY = (south.y - north.y) / (MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ);
    expect(scaleX).toBeCloseTo(scaleY, 6);
    expect(scaleX).toBeGreaterThan(0);
    expect(TREE.x).toBeGreaterThan(MAP_BOUNDS.minX);
    expect(TREE.z).toBeGreaterThan(MAP_BOUNDS.minZ);
    expect(START.x).toBeGreaterThan(MAP_BOUNDS.minX);
    expect(START.z).toBeLessThan(MAP_BOUNDS.maxZ);
  });

  it('R8.24: 地図の移動先は15スポットあり、ID・名前が重複せず地図の範囲内', () => {
    expect(MAP_DESTINATIONS.length).toBe(15);
    expect(new Set(MAP_DESTINATIONS.map((d) => d.id)).size).toBe(15);
    expect(new Set(MAP_DESTINATIONS.map((d) => d.name)).size).toBe(15);
    for (const d of MAP_DESTINATIONS) {
      expect(d.x).toBeGreaterThan(MAP_BOUNDS.minX);
      expect(d.x).toBeLessThan(MAP_BOUNDS.maxX);
      expect(d.z).toBeGreaterThan(MAP_BOUNDS.minZ);
      expect(d.z).toBeLessThan(MAP_BOUNDS.maxZ);
      expect(Number.isFinite(d.yaw + d.pitch)).toBe(true);
    }
  });

  it('R8.24: 建物や敷地外のクリックは近くの歩ける場所へスナップし、届かなければ null', () => {
    const collision = new CollisionWorld();
    collision.addBoxCenter(405.5, 528.8, 4, 4, 'test-block');
    const snapped = findNearestWalkablePoint(405.5, 528.8, collision, 6);
    expect(snapped).not.toBeNull();
    if (snapped) {
      expect(Math.hypot(snapped.x - 405.5, snapped.z - 528.8)).toBeGreaterThan(1.5);
      expect(collision.resolve(snapped.x, snapped.z).hit).toBe(false);
      expect(pointInPolygon(snapped.x, snapped.z, GARDEN_PRECINCT)).toBe(true);
    }
    // 建物ポリゴンの内側（シャトー）はコライダーが外周線だけでもスナップ対象外になる
    const chateauSnap = findNearestWalkablePoint(470, 598, new CollisionWorld(), 16);
    expect(chateauSnap).not.toBeNull();
    if (chateauSnap) expect(Math.hypot(chateauSnap.x - 470, chateauSnap.z - 598)).toBeGreaterThan(0.1);
    // 敷地のはるか外は maxRadius 内に歩ける場所がない
    expect(findNearestWalkablePoint(0, 0, new CollisionWorld(), 3)).toBeNull();
  });

  it('forwardVector は yaw=0 で北（上）、yaw=90° で東（右）を向く', () => {
    const north = forwardVector(0);
    expect(north.x).toBeCloseTo(0, 6);
    expect(north.y).toBeCloseTo(-1, 6);
    const east = forwardVector(Math.PI / 2);
    expect(east.x).toBeCloseTo(1, 6);
    expect(east.y).toBeCloseTo(0, 6);
    const south = forwardVector(Math.PI);
    expect(south.x).toBeCloseTo(0, 6);
    expect(south.y).toBeCloseTo(1, 6);
    for (const yaw of [0.4, 1.2, 2.7, -1.1]) {
      const v = forwardVector(yaw);
      expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 6);
    }
  });
});
