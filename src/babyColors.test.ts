import { describe, expect, it } from 'vitest';
import {
  BABY_COLORS,
  barColorVars,
  nameHue,
  nextBabyColor,
  parseColor,
  swatchColor,
} from './babyColors';

/** 並べた色を持つ赤ちゃん(色が無い赤ちゃんも表す) */
function babiesWith(colors: (string | undefined)[]): Baby[] {
  return colors.map((Color, i) => ({ ID: `baby-${i}`, Name: `あかちゃん${i}`, Color }));
}

const PALETTE = BABY_COLORS.map((c) => c.Color);

describe('babyColors', () => {
  it('決まっている色は名前の順に並び、重複しない', () => {
    expect(new Set(PALETTE).size).toBe(PALETTE.length);
    expect(new Set(BABY_COLORS.map((c) => c.Name)).size).toBe(BABY_COLORS.length);
    PALETTE.forEach((color) => expect(parseColor(color)).toBe(color));
  });

  it('新しい赤ちゃんにはまだ使われていない色が順にセットされる', () => {
    expect(nextBabyColor([]).Color).toBe(PALETTE[0]);
    expect(nextBabyColor(babiesWith([PALETTE[0]])).Color).toBe(PALETTE[1]);
    expect(nextBabyColor(babiesWith([PALETTE[0], PALETTE[2]])).Color).toBe(PALETTE[1]);
    // 指定なし(色を持たない)赤ちゃんは色を使っていない扱い
    expect(nextBabyColor(babiesWith([undefined, PALETTE[0]])).Color).toBe(PALETTE[1]);
  });

  it('決まっている色を使い切ったら、いちばん少ない人から増やす', () => {
    expect(nextBabyColor(babiesWith(PALETTE)).Color).toBe(PALETTE[0]);
    expect(nextBabyColor(babiesWith([...PALETTE, PALETTE[1]])).Color).toBe(PALETTE[0]);
    expect(nextBabyColor(babiesWith([PALETTE[0], PALETTE[0]])).Color).toBe(PALETTE[1]);
  });

  it('指定した色から色相と彩度を決める(明るさは入れない)', () => {
    expect(barColorVars('あかこ', '#ff0000')).toEqual({ '--bar-hue': 0, '--bar-saturation': '100%' });
    expect(barColorVars('あかこ', '#00ff00')).toEqual({ '--bar-hue': 120, '--bar-saturation': '100%' });
    expect(barColorVars('あかこ', '#0000ff')).toEqual({ '--bar-hue': 240, '--bar-saturation': '100%' });
    expect(barColorVars('あかこ', '#d32f2f')['--bar-hue']).toBe(0);
    expect(barColorVars('あかこ', '#2e7d32')['--bar-hue']).toBe(123);
    // 灰色は彩度 0(地色も枠も無彩色になる)
    expect(barColorVars('あかこ', '#808080')).toEqual({ '--bar-hue': 0, '--bar-saturation': '0%' });
  });

  it('色として読めない値は指定なし扱いにする', () => {
    expect(parseColor('#abc')).toBe('#aabbcc');
    expect(parseColor('D32F2F')).toBe('#d32f2f');
    expect(parseColor(' #d32f2f ')).toBe('#d32f2f');
    expect(parseColor('#12345')).toBeUndefined();
    expect(parseColor('しいろ')).toBeUndefined();
    expect(parseColor('')).toBeUndefined();
    expect(parseColor(undefined)).toBeUndefined();
    // 読めない値は色相だけの名前の色にフォールバックする
    expect(barColorVars('あかこ', 'しいろ')).toEqual({ '--bar-hue': nameHue('あかこ') });
  });

  it('色が無い赤ちゃんは名前から決める色相を使う(色を導入する前のデータも色付きのまま)', () => {
    const fallback = barColorVars('あかこ');
    expect(fallback['--bar-saturation']).toBeUndefined();
    expect(fallback['--bar-hue']).toBe(nameHue('あかこ'));
    // 名前からだけ決まるので、同じ名前は常に同じ色相
    expect(barColorVars('あかこ')).toEqual(fallback);
    expect(barColorVars('もうこ')['--bar-hue']).not.toBe(fallback['--bar-hue']);
  });

  it('見本は指定した色をそのまま出し、色が無い赤ちゃんは名前の色相で見せる', () => {
    expect(swatchColor('あかこ', '#d32f2f')).toBe('#d32f2f');
    expect(swatchColor('あかこ', '#d32f2f')).not.toBe(swatchColor('あかこ', '#2e7d32'));
    expect(swatchColor('あかこ', undefined)).toContain('hsl');
    expect(swatchColor('あかこ')).toBe(swatchColor('あかこ', 'しいろ'));
  });
});
