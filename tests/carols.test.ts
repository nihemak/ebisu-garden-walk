import { describe, expect, it } from 'vitest';
import { AREA_CAROL_IDS, CAROLS, CORE_CAROL_IDS, carolDurationSeconds, carolForArea, formatDurationJa, getCarolByIndex, getCarolById, getCarolId, makeChord } from '../src/audio/carols';

describe('BGM: パブリックドメインの定番キャロル 10 曲', () => {
  it('10 曲が重複ない ID で登録され、すべての曲に表示名・クレジット・テンポがある', () => {
    expect(CAROLS).toHaveLength(10);
    const ids = CAROLS.map((c) => c.id);
    expect(new Set(ids).size).toBe(10);
    for (const c of CAROLS) {
      expect(c.title.length).toBeGreaterThan(0);
      expect(c.titleEn.length).toBeGreaterThan(0);
      expect(c.credit.length).toBeGreaterThan(0);
      expect(c.tempo).toBeGreaterThanOrEqual(40);
      expect(c.tempo).toBeLessThanOrEqual(180);
      expect([4, 6, 8]).toContain(c.stepsPerBar);
    }
  });

  it('すべての曲のメロディが小節単位で揃い、MIDI 音域と休符が妥当', () => {
    for (const c of CAROLS) {
      expect(c.melody.length).toBeGreaterThan(0);
      expect(c.melody.length % c.stepsPerBar).toBe(0);
      for (const n of c.melody) {
        if (n === null) continue;
        expect(Number.isInteger(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(40);
        expect(n).toBeLessThanOrEqual(100);
      }
      // 休符だけの曲にはしない
      expect(c.melody.some((n) => n !== null)).toBe(true);
    }
  });

  it('すべての曲に 1 小節以上のコードがあり、コード構成音が MIDI 音域に収まる', () => {
    for (const c of CAROLS) {
      expect(c.chords.length).toBeGreaterThan(0);
      for (const chord of c.chords) {
        expect(Number.isInteger(chord.root)).toBe(true);
        expect(chord.pad.length).toBeGreaterThanOrEqual(3);
        expect(chord.arp.length).toBeGreaterThanOrEqual(3);
        for (const n of [...chord.pad, ...chord.arp]) {
          expect(n).toBeGreaterThanOrEqual(30);
          expect(n).toBeLessThanOrEqual(96);
        }
        // パッドはルートから上の音で構成される
        for (const n of chord.pad) expect(n).toBeGreaterThanOrEqual(chord.root);
      }
    }
  });

  it('プレイリストは 10 曲すべてを巡回し、曲順の先頭は「もろびとこぞりて」', () => {
    const seen = new Set<string>();
    for (let i = 0; i < CAROLS.length; i++) seen.add(getCarolId(i));
    expect(seen.size).toBe(10);
    expect(getCarolByIndex(0).title).toBe('もろびとこぞりて');
    expect(getCarolByIndex(CAROLS.length).id).toBe(CAROLS[0].id);
    expect(getCarolByIndex(-1).id).toBe(CAROLS[CAROLS.length - 1].id);
  });

  it('makeChord は品質に応じた和音を作る', () => {
    const major = makeChord(48, 'maj');
    expect(major.root).toBe(48);
    expect(major.pad).toContain(48);
    expect(major.pad).toContain(64);
    expect(major.arp).toEqual([60, 64, 67]);

    const minor = makeChord(45, 'min');
    expect(minor.arp).toEqual([57, 60, 64]);

    const dom7 = makeChord(43, 'dom7');
    expect(dom7.arp).toEqual([55, 59, 62, 65]);
  });

  it('選曲リストに定番曲（Silent Night / O Holy Night / Carol of the Bells など）が含まれる', () => {
    const titles = CAROLS.map((c) => `${c.title} ${c.titleEn}`).join('\n');
    for (const k of ['Silent Night', 'O Holy Night', 'Carol of the Bells', 'Jingle Bells', 'O Christmas Tree', 'Joy to the World']) {
      expect(titles).toContain(k);
    }
  });

  it('定番 4 曲（もろびとこぞりて・ジングル・ベル・きよしこの夜・We Wish You a Merry Christmas）が所定の順で登録される', () => {
    expect(CORE_CAROL_IDS).toEqual([
      'joy-to-the-world',
      'jingle-bells',
      'silent-night',
      'we-wish-you-a-merry-christmas',
    ]);
    expect(CORE_CAROL_IDS.map((id) => getCarolById(id)?.title)).toEqual([
      'もろびとこぞりて',
      'ジングル・ベル',
      'きよしこの夜',
      'We Wish You a Merry Christmas',
    ]);
    // 残り 6 曲も選曲用に残っている
    const others = CAROLS.filter((c) => !CORE_CAROL_IDS.includes(c.id));
    expect(others).toHaveLength(6);
    expect(others.map((c) => c.id)).toContain('o-holy-night');
    expect(others.map((c) => c.id)).toContain('carol-of-the-bells');
  });

  it('場所ごとの割り当ては定番 4 曲だけを使い、代表エリアに正しい曲が返る', () => {
    const used = new Set(Object.values(AREA_CAROL_IDS));
    expect(used.size).toBe(4);
    for (const id of used) expect(CORE_CAROL_IDS).toContain(id);
    expect(carolForArea('北入口・横断歩道', 'A').id).toBe('joy-to-the-world');
    expect(carolForArea('時計広場', 'B').id).toBe('we-wish-you-a-merry-christmas');
    expect(carolForArea('サッポロ広場', 'C').id).toBe('jingle-bells');
    expect(carolForArea('坂道のプロムナード', 'D').id).toBe('silent-night');
    expect(carolForArea('センター広場', 'E').id).toBe('we-wish-you-a-merry-christmas');
    expect(carolForArea('プラタナス通り', 'F').id).toBe('silent-night');
    expect(carolForArea('ザ・ガーデンホール前', 'F').id).toBe('joy-to-the-world');
    expect(carolForArea('東京都写真美術館・BRICK END前', 'F').id).toBe('jingle-bells');
    expect(carolForArea('シャトー広場', 'F').id).toBe('we-wish-you-a-merry-christmas');
    expect(carolForArea('タワー1階 公共ロビー', 'G').id).toBe('silent-night');
    // 未知のエリア名はゾーンのフォールバックに従う
    expect(carolForArea('存在しないエリア', 'E').id).toBe('we-wish-you-a-merry-christmas');
    expect(carolForArea('存在しないエリア', 'C').id).toBe('jingle-bells');
    expect(carolForArea('存在しないエリア', null).id).toBe(CAROLS[0].id);
  });

  it('曲 ID 検索とパス数込みの長さ（秒・分秒表記）が正しく計算できる', () => {
    expect(getCarolById('silent-night')?.title).toBe('きよしこの夜');
    expect(getCarolById('unknown')).toBeUndefined();
    for (const c of CAROLS) {
      expect(c.passes ?? 1).toBeGreaterThanOrEqual(5);
      const sec = carolDurationSeconds(c);
      expect(sec).toBeGreaterThan(100);
      expect(sec).toBeLessThan(240);
    }
    // きよしこの夜: 1 パス 72 スロット × 60 / (68 × 2) ≒ 31.76 秒 × 6 パス ≒ 190.6 秒（約3分11秒）
    const silent = CAROLS.find((c) => c.id === 'silent-night')!;
    expect(carolDurationSeconds(silent)).toBeCloseTo(190.59, 1);
    expect(formatDurationJa(carolDurationSeconds(silent))).toBe('約3分11秒');
    // 定番 4 曲は 2 分 50 秒〜3 分 30 秒の範囲に収める
    for (const id of CORE_CAROL_IDS) {
      const c = CAROLS.find((x) => x.id === id)!;
      expect(c.passes ?? 1).toBeGreaterThanOrEqual(6);
      const sec = carolDurationSeconds(c);
      expect(sec).toBeGreaterThanOrEqual(170);
      expect(sec).toBeLessThanOrEqual(210);
    }
    expect(formatDurationJa(35)).toBe('約35秒');
    expect(formatDurationJa(120)).toBe('約2分');
  });
});
