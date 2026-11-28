/**
 * タイムラインを左右にスワイプしたときの前/次の移動を判定する。
 * 触れた位置からどれだけ横に動かせばスワイプとみなすかだけを決め、
 * 何日進むかは表示範囲(1 日 / 3 日 / 1 週間)を決めている側で決める。
 */

/** スワイプとみなす横の移動量(px)。バーに触れるだけの操作と区別できるほど大きくする */
export const SWIPE_MIN_DX = 48;

/** 縦の移動より横がどれだけ勝っていればスワイプとみなすか(斜めや縦スクロールを除外する) */
const SWIPE_HORIZONTAL_RATIO = 1.5;

export interface Point {
  x: number;
  y: number;
}

export type SwipeDirection = 'prev' | 'next';

/**
 * 触れた位置と離れた位置からスワイプの向きを求める。
 * 左へ動かす = 右側(次)の内容へ進む、右へ動かす = 前へ戻る。
 * スワイプとみなせない動きは null を返す。
 */
export function swipeDirection(start: Point, end: Point): SwipeDirection | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < SWIPE_MIN_DX) {
    return null;
  }
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_HORIZONTAL_RATIO) {
    return null;
  }
  return dx < 0 ? 'next' : 'prev';
}
