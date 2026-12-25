import { MAP_DESTINATIONS, type MapDestination } from '../world/places';

/**
 * タイトル画面で選べる開始場所。
 * 座標は地図の移動先（MAP_DESTINATIONS）と共有し、二重管理を避ける。
 */
export const START_LOCATION_IDS = [
  'north-gate',
  'pavilion',
  'clock-plaza',
  'center-plaza',
  'slope-top',
  'slope-mid',
  'slope-bottom',
  'center-b1',
  'b1-arcade',
  'sapporo',
  'platanus',
  'chateau',
  'museum',
  'brick-end',
  'tower-lobby',
] as const;

export type StartLocationId = (typeof START_LOCATION_IDS)[number];
export const RANDOM_START_ID = 'random' as const;
export type StartSelection = StartLocationId | typeof RANDOM_START_ID;

export interface StartLocation extends MapDestination {
  id: StartLocationId;
  /** タイトル画面のセレクトに表示する名前 */
  label: string;
}

export const DEFAULT_START_ID: StartLocationId = 'slope-bottom';

const START_LABELS: Partial<Record<StartLocationId, string>> = {
  'slope-bottom': '坂道の下（標準）',
};

export const START_LOCATIONS: readonly StartLocation[] = START_LOCATION_IDS.map((id) => {
  const destination = MAP_DESTINATIONS.find((d) => d.id === id);
  if (!destination) throw new Error(`Start destination not found: ${id}`);
  return {
    ...destination,
    id,
    label: START_LABELS[id] ?? destination.name,
  };
});

/** 開始場所IDから候補を取得する。不正なIDは既定の坂道の下へフォールバックする */
export function getStartLocation(id: string): StartLocation {
  return (
    START_LOCATIONS.find((location) => location.id === id) ??
    START_LOCATIONS.find((location) => location.id === DEFAULT_START_ID) ??
    START_LOCATIONS[0]
  );
}

export function isStartSelection(value: string): value is StartSelection {
  return value === RANDOM_START_ID || START_LOCATIONS.some((location) => location.id === value);
}

/**
 * 開始場所を解決する。
 * - 具体的な場所が選ばれていればその場所を返す
 * - 「おまかせ」なら候補から一様乱数で抽選し、直前と同じ場所は可能な限り避ける
 */
export function pickStartLocation(
  selection: string,
  previousId: string | null = null,
  rng: () => number = Math.random,
): StartLocation {
  if (selection !== RANDOM_START_ID) return getStartLocation(selection);
  const pool =
    previousId && START_LOCATIONS.length > 1
      ? START_LOCATIONS.filter((location) => location.id !== previousId)
      : START_LOCATIONS;
  const clamped = Math.min(0.999999999, Math.max(0, rng()));
  const index = Math.min(pool.length - 1, Math.floor(clamped * pool.length));
  return pool[index];
}
