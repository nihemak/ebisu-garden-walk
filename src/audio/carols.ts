/**
 * BGM に使う定番クリスマス・キャロル（パブリックドメインのメロディのみ）。
 *
 * - メロディは伝統的なパブリックドメイン曲から採り、和音・伴奏・音色・テンポはすべて自前で作ったもの。
 * - 既存の録音・既存の編曲・歌詞は使っていない（歌詞のないインストゥルメンタル）。
 * - 曲ごとの権利メモ:
 *   - Joy to the World: 曲調は Lowell Mason (1839) が Handel の主題をもとに編曲、詞は Isaac Watts (1719)。パブリックドメイン。
 *   - Jingle Bells: James Lord Pierpont (1857)。パブリックドメイン。
 *   - O Christmas Tree (O Tannenbaum): ドイツの伝統曲（歌詞 1824 年）。パブリックドメイン。
 *   - O Come, All Ye Faithful (Adeste Fideles): 17 世紀のラテン語カロル（John Francis Wade に帰属、1740 年代）。パブリックドメイン。
 *   - Carol of the Bells: Mykola Leontovych の旋律（Shchedryk, 1904–1916）。メロディはパブリックドメイン。
 *     1936 年の Peter Wilhousky の英語詞・編曲は使わない。
 *   - Silent Night: Franz Xaver Gruber (1818) / Joseph Mohr (1816)。パブリックドメイン。
 *   - The First Noel: イングランドの伝統曲（1823 年刊）。パブリックドメイン。
 *   - Hark! The Herald Angels Sing: Felix Mendelssohn (1840) / Charles Wesley (1739)。パブリックドメイン。
 *   - We Wish You a Merry Christmas: イングランドの伝統曲（16〜18 世紀頃）。パブリックドメイン。
 *   - O Holy Night (Cantique de Noël): Adolphe Adam (1847)。メロディはパブリックドメイン。
 */

import type { ZoneId } from '../world/layout';

export type ChordQuality = 'maj' | 'min' | 'dom7' | 'maj7' | 'min7';

export interface CarolChord {
  /** バス用のルート音（MIDI） */
  root: number;
  /** パッド用の和音構成音（MIDI） */
  pad: number[];
  /** アルペジオ用の音（MIDI） */
  arp: number[];
}

export interface Carol {
  id: string;
  /** 画面表示用の曲名 */
  title: string;
  /** 英語曲名など（検索・ドキュメント用） */
  titleEn: string;
  /** 作曲者・初出・権利メモ */
  credit: string;
  /** クォーターノート基準のテンポ（bpm） */
  tempo: number;
  /** 1 小節あたりの 8 分音符スロット数（4=2/4, 6=3/4 or 6/8, 8=4/4） */
  stepsPerBar: number;
  /** メロディを繰り返すパス数（既定 1）。パスごとに伴奏の密度を変えて 1 曲を長く聴かせる */
  passes?: number;
  /** 8 分音符グリッドのメロディ（MIDI ノート番号、null は休符／保持） */
  melody: (number | null)[];
  /** 小節ごとのコード（最後まで来たら先頭に戻る） */
  chords: CarolChord[];
}

const CHORD_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dom7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
};

/** ルート音と品質から自前のボイシング（パッド／アルペジオ）を作る */
export function makeChord(root: number, quality: ChordQuality): CarolChord {
  const iv = CHORD_INTERVALS[quality];
  const pad = [root, root + 7, root + 12, ...iv.slice(1).map((i) => root + 12 + i)];
  const arp = iv.map((i) => root + 12 + i);
  return { root, pad, arp };
}

/** 小節ごとの配列を 1 本のメロディ配列へ連結する */
function bars(...rows: (number | null)[][]): (number | null)[] {
  return rows.flat();
}

// コードのルート音は既存の BGM と同じく低めのオクターブ（C3=48〜D3=50 付近）を使う
const CH = {
  C: makeChord(48, 'maj'),
  D: makeChord(50, 'maj'),
  E: makeChord(52, 'maj'),
  F: makeChord(41, 'maj'),
  G: makeChord(43, 'maj'),
  A: makeChord(45, 'maj'),
  Bb: makeChord(46, 'maj'),
  Am: makeChord(45, 'min'),
  Bm: makeChord(47, 'min'),
  Dm: makeChord(50, 'min'),
  Em: makeChord(40, 'min'),
  Gm: makeChord(43, 'min'),
  Cm: makeChord(48, 'min'),
  Eb: makeChord(51, 'maj'),
  G7: makeChord(43, 'dom7'),
  D7: makeChord(50, 'dom7'),
  A7: makeChord(45, 'dom7'),
} as const;

/**
 * プレイリスト順（10 曲）。すべてパブリックドメインのメロディを使い、編曲はオリジナル。
 */
export const CAROLS: Carol[] = [
  {
    id: 'joy-to-the-world',
    title: 'もろびとこぞりて',
    titleEn: 'Joy to the World',
    credit: '曲: Lowell Mason 編 (1839, Handel の主題による) / 詞: Isaac Watts (1719) — パブリックドメイン',
    tempo: 78,
    stepsPerBar: 4,
    passes: 8,
    melody: bars(
      [74, null, 73, 71],
      [69, null, null, 67],
      [66, null, 64, null],
      [62, null, null, 69],
      [71, null, null, 71],
      [73, null, null, 73],
      [74, null, null, 74],
      [74, 73, 71, 69],
      [74, null, 73, 71],
      [69, null, null, 67],
      [66, null, 64, null],
      [62, null, null, 69],
      [74, null, 73, 71],
      [69, null, null, 67],
      [66, null, 64, null],
      [62, null, null, null],
    ),
    chords: [CH.D, CH.G, CH.D, CH.A, CH.Bm, CH.G, CH.D, CH.D],
  },
  {
    id: 'jingle-bells',
    title: 'ジングル・ベル',
    titleEn: 'Jingle Bells',
    credit: 'James Lord Pierpont (1857) — パブリックドメイン',
    tempo: 88,
    stepsPerBar: 8,
    passes: 8,
    melody: bars(
      [64, null, 64, null, 64, null, null, null],
      [64, null, 64, null, 64, null, null, null],
      [64, null, 67, null, 72, null, 74, null],
      [76, null, null, null, null, null, null, null],
      [77, null, 77, null, 77, null, 77, null],
      [76, null, 76, null, 76, null, 76, null],
      [74, null, 74, null, 76, null, 74, null],
      [72, null, null, null, null, null, null, null],
    ),
    chords: [CH.C, CH.C, CH.C, CH.C, CH.F, CH.C, CH.G7, CH.C],
  },
  {
    id: 'o-christmas-tree',
    title: 'もみの木',
    titleEn: 'O Christmas Tree (O Tannenbaum)',
    credit: 'ドイツの伝統曲（歌詞 1824 年）— パブリックドメイン',
    tempo: 84,
    stepsPerBar: 6,
    passes: 5,
    melody: bars(
      [67, null, 67, null, 67, 69],
      [71, null, 71, null, 71, null],
      [69, 71, 72, null, 66, null],
      [67, null, null, null, null, null],
      [67, null, 67, null, 67, 69],
      [71, null, 71, null, 71, null],
      [69, 71, 72, null, 66, null],
      [67, null, null, null, null, null],
      [67, null, 67, null, 67, 69],
      [71, null, 71, null, 71, null],
      [69, 71, 72, null, 66, null],
      [67, null, null, null, null, null],
      [67, null, 67, null, 67, 69],
      [71, null, 71, null, 71, null],
      [69, 71, 72, null, 66, null],
      [67, null, null, null, null, null],
    ),
    chords: [CH.G, CH.G, CH.C, CH.D7, CH.G, CH.Em, CH.D7, CH.G],
  },
  {
    id: 'o-come-all-ye-faithful',
    title: '神の御子は今宵しも',
    titleEn: 'O Come, All Ye Faithful (Adeste Fideles)',
    credit: '17 世紀のラテン語カロル（John Francis Wade に帰属, 1740 年代）— パブリックドメイン',
    tempo: 78,
    stepsPerBar: 8,
    passes: 7,
    melody: bars(
      [67, null, null, null, 62, null, 67, null],
      [69, null, null, null, 62, null, null, null],
      [71, null, 69, null, 71, null, 72, null],
      [71, null, null, null, 69, null, 67, null],
      [67, null, null, null, 66, null, 64, null],
      [66, null, 67, null, 69, null, 71, null],
      [66, null, null, null, 64, null, 62, null],
      [62, null, null, null, null, null, null, null],
    ),
    chords: [CH.G, CH.D, CH.G, CH.C, CH.G, CH.Em, CH.D, CH.G],
  },
  {
    id: 'carol-of-the-bells',
    title: 'Carol of the Bells',
    titleEn: 'Carol of the Bells (Shchedryk)',
    credit: 'Mykola Leontovych の旋律 (1904–1916) — メロディはパブリックドメイン（1936 年の英語詞・編曲は不使用）',
    tempo: 88,
    stepsPerBar: 6,
    passes: 7,
    melody: bars(
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
      [74, null, 72, 74, 70, null],
      [74, null, 72, 74, 70, null],
      [79, null, 79, 77, 75, null],
      [74, null, 72, 74, 70, null],
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
      [70, null, 69, 70, 67, null],
    ),
    chords: [CH.Gm, CH.Gm, CH.Gm, CH.Gm, CH.Gm, CH.Gm, CH.Eb, CH.Gm],
  },
  {
    id: 'silent-night',
    title: 'きよしこの夜',
    titleEn: 'Silent Night',
    credit: '曲: Franz Xaver Gruber (1818) / 詞: Joseph Mohr (1816) — パブリックドメイン',
    tempo: 68,
    stepsPerBar: 6,
    passes: 6,
    melody: bars(
      [67, 69, 67, null, 64, null],
      [67, 69, 67, null, 64, null],
      [74, null, 74, 71, null, null],
      [72, null, 72, 67, null, null],
      [69, null, 69, 72, 71, 69],
      [67, 69, 67, null, 64, null],
      [69, null, 69, 72, 71, 69],
      [67, 69, 67, null, 64, null],
      [74, null, 74, 77, 74, 71],
      [72, null, null, 76, null, null],
      [72, 67, 64, 67, 65, 62],
      [72, null, null, null, null, null],
    ),
    chords: [CH.C, CH.C, CH.G, CH.C, CH.F, CH.C, CH.F, CH.C, CH.G7, CH.C, CH.F, CH.C],
  },
  {
    id: 'the-first-noel',
    title: 'The First Noel',
    titleEn: 'The First Noel',
    credit: 'イングランドの伝統曲（1823 年刊）— パブリックドメイン',
    tempo: 80,
    stepsPerBar: 6,
    passes: 5,
    melody: bars(
      [60, null, null, 62, 64, 65],
      [67, null, 69, null, 71, null],
      [72, 71, 69, null, null, null],
      [67, null, 69, null, 71, null],
      [72, 71, 69, null, null, null],
      [67, 69, 71, null, null, null],
      [72, 67, 65, null, null, null],
      [64, null, 64, 62, null, null],
      [60, null, null, 62, 64, 65],
      [67, null, 69, 71, null, null],
      [72, 71, 69, null, null, null],
      [67, null, 69, 71, null, null],
      [72, 71, 69, null, null, null],
      [67, 69, 71, null, null, null],
      [72, 67, 65, null, null, null],
      [64, null, null, null, null, null],
    ),
    chords: [CH.C, CH.G, CH.Am, CH.G, CH.C, CH.G, CH.F, CH.C],
  },
  {
    id: 'hark-the-herald-angels-sing',
    title: 'Hark! The Herald Angels Sing',
    titleEn: 'Hark! The Herald Angels Sing',
    credit: '曲: Felix Mendelssohn (1840) / 詞: Charles Wesley (1739) — パブリックドメイン',
    tempo: 84,
    stepsPerBar: 8,
    passes: 7,
    melody: bars(
      [60, null, 65, null, 65, null, null, 64],
      [65, null, 69, null, 69, null, 67, null],
      [72, null, 72, null, 72, null, null, 70],
      [69, null, 67, null, 69, null, null, null],
      [60, null, 65, null, 65, null, null, 64],
      [65, null, 69, null, 69, null, 67, null],
      [72, null, 67, null, 67, null, null, 64],
      [64, null, 62, null, 60, null, null, null],
    ),
    chords: [CH.F, CH.F, CH.C, CH.F, CH.F, CH.Dm, CH.Bb, CH.F],
  },
  {
    id: 'we-wish-you-a-merry-christmas',
    title: 'We Wish You a Merry Christmas',
    titleEn: 'We Wish You a Merry Christmas',
    credit: 'イングランドの伝統曲（16〜18 世紀頃）— パブリックドメイン',
    tempo: 84,
    stepsPerBar: 6,
    passes: 6,
    melody: bars(
      [67, null, 67, 69, 67, 65],
      [64, null, 60, null, 64, null],
      [69, null, 69, 71, 69, 67],
      [66, null, 62, null, 62, null],
      [71, null, 71, 72, 71, 69],
      [67, null, 64, null, 62, 62],
      [64, null, 69, null, 66, null],
      [67, null, null, null, 62, null],
      [67, null, 67, null, 67, null],
      [66, null, null, null, 66, null],
      [67, null, 66, null, 64, null],
      [62, null, null, null, 69, null],
      [71, null, 69, 69, 67, null],
      [62, null, 74, null, 62, null],
      [60, null, 69, null, 66, null],
      [67, null, null, null, null, null],
    ),
    chords: [CH.G, CH.C, CH.G, CH.D, CH.G, CH.C, CH.D, CH.G, CH.G, CH.D, CH.G, CH.D, CH.G, CH.D, CH.C, CH.G],
  },
  {
    id: 'o-holy-night',
    title: 'オー・ホーリー・ナイト',
    titleEn: 'O Holy Night (Cantique de Noël)',
    credit: 'Adolphe Adam (1847) — メロディはパブリックドメイン',
    tempo: 58,
    stepsPerBar: 6,
    passes: 7,
    melody: bars(
      [66, null, null, 66, null, 66],
      [69, null, null, 69, null, 69],
      [71, null, 71, 67, null, 71],
      [74, null, null, null, null, null],
      [69, null, 69, 66, null, 64],
      [62, null, null, 66, null, 67],
      [69, null, null, 67, null, 64],
      [62, null, null, null, null, null],
    ),
    chords: [CH.D, CH.D, CH.G, CH.D, CH.D, CH.D, CH.A, CH.D],
  },
];

/** 耳に残りやすい定番 4 曲（既定の場所割り当て・定番プレイリストの順） */
export const CORE_CAROL_IDS: readonly string[] = [
  'joy-to-the-world',
  'jingle-bells',
  'silent-night',
  'we-wish-you-a-merry-christmas',
];

/** エリア名（`areaInfoAt` の name）と曲 ID の対応。通常の散策・オート散策では定番 4 曲を使う */
export const AREA_CAROL_IDS: Readonly<Record<string, string>> = {
  '北入口・横断歩道': 'joy-to-the-world',
  'JR線路沿いプロムナード': 'joy-to-the-world',
  'エントランスパビリオン': 'joy-to-the-world',
  時計広場: 'we-wish-you-a-merry-christmas',
  サッポロ広場: 'jingle-bells',
  '坂道のプロムナード': 'silent-night',
  センター広場: 'we-wish-you-a-merry-christmas',
  プラタナス通り: 'silent-night',
  'ザ・ガーデンホール前': 'joy-to-the-world',
  '東京都写真美術館・BRICK END前': 'jingle-bells',
  シャトー広場: 'we-wish-you-a-merry-christmas',
  'タワー1階 公共ロビー': 'silent-night',
};

const ZONE_FALLBACK_CAROL: Record<ZoneId, string> = {
  A: 'joy-to-the-world',
  B: 'we-wish-you-a-merry-christmas',
  C: 'jingle-bells',
  D: 'silent-night',
  E: 'we-wish-you-a-merry-christmas',
  F: 'silent-night',
  G: 'silent-night',
};

/** エリア名とゾーンから、その場所に割り当てる曲を返す */
export function carolForArea(areaName: string, zone: ZoneId | null): Carol {
  const id = AREA_CAROL_IDS[areaName] ?? (zone ? ZONE_FALLBACK_CAROL[zone] : CAROLS[0].id);
  return CAROLS.find((c) => c.id === id) ?? CAROLS[0];
}

export function getCarolByIndex(index: number): Carol {
  const n = CAROLS.length;
  return CAROLS[((index % n) + n) % n];
}

export function getCarolId(index: number): string {
  return getCarolByIndex(index).id;
}

export function getCarolById(id: string): Carol | undefined {
  return CAROLS.find((c) => c.id === id);
}

/** 1 ループ（全パス）の長さ（秒）: 8 分音符グリッドの長さ × 8 分音符の長さ × パス数 */
export function carolDurationSeconds(carol: Carol): number {
  return ((carol.melody.length * 60) / (carol.tempo * 2)) * (carol.passes ?? 1);
}

/** 秒を「約3分16秒」「約35秒」のような日本語表記へ */
export function formatDurationJa(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes > 0) {
    return rest === 0 ? `約${minutes}分` : `約${minutes}分${String(rest).padStart(2, '0')}秒`;
  }
  return `約${rest}秒`;
}
