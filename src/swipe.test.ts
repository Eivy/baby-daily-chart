import { describe, expect, it } from 'vitest';
import { swipeDirection, swipeOffset, SWIPE_MAX_DX, SWIPE_MIN_DX } from './swipe';

describe('swipeDirection', () => {
  it('左へ動かせば次、右へ動かせば前', () => {
    expect(swipeDirection({ x: 200, y: 300 }, { x: 200 - SWIPE_MIN_DX, y: 300 })).toBe('next');
    expect(swipeDirection({ x: 200, y: 300 }, { x: 200 + SWIPE_MIN_DX, y: 300 })).toBe('prev');
  });

  it('バーに触れるだけの短い横の動きはスワイプにしない', () => {
    expect(swipeDirection({ x: 200, y: 300 }, { x: 200 + SWIPE_MIN_DX - 1, y: 300 })).toBeNull();
    expect(swipeDirection({ x: 200, y: 300 }, { x: 200, y: 300 })).toBeNull();
  });

  it('縦スクロールや斜めの動きはスワイプにしない', () => {
    // 横より縦が大きく動いている(縦スクロールの途中)
    expect(swipeDirection({ x: 200, y: 100 }, { x: 260, y: 500 })).toBeNull();
    // 横が縦の 1.5 倍に届かない斜めの動き
    expect(swipeDirection({ x: 100, y: 100 }, { x: 240, y: 200 })).toBeNull();
  });
});

describe('swipeOffset', () => {
  it('動かした横の移動量について動かす', () => {
    expect(swipeOffset({ x: 200, y: 300 }, { x: 220, y: 300 })).toBeGreaterThan(0);
    expect(swipeOffset({ x: 200, y: 300 }, { x: 180, y: 300 })).toBeLessThan(0);
    // スワイプとみなす手前(48px 未満)からも動き始める
    expect(swipeOffset({ x: 200, y: 300 }, { x: 200 - SWIPE_MIN_DX / 2, y: 300 })).toBeLessThan(0);
  });

  it('どれだけ動かしてもずれは上限にとどめる', () => {
    expect(swipeOffset({ x: 200, y: 300 }, { x: 4200, y: 300 })).toBe(SWIPE_MAX_DX);
    expect(swipeOffset({ x: 200, y: 300 }, { x: -3800, y: 300 })).toBe(-SWIPE_MAX_DX);
  });

  it('縦スクロールでは動かさない', () => {
    expect(swipeOffset({ x: 200, y: 300 }, { x: 200, y: 600 })).toBe(0);
    expect(swipeOffset({ x: 200, y: 300 }, { x: 260, y: 500 })).toBe(0);
  });
});
