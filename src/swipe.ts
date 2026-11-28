/**
 * タイムラインを左右にスワイプしたときの前/次の移動を判定する。
 * 触れた位置からどれだけ横に動かせばスワイプとみなすかと、
 * 触れているあいだにコンテンツをどれだけ横へ動かすかを決め、
 * 何日進むかは表示範囲(1 日 / 3 日 / 1 週間)を決めている側で決める。
 */

/** スワイプとみなす横の移動量(px)。バーに触れるだけの操作と区別できるほど大きくする */
export const SWIPE_MIN_DX = 48;

/** 縦の移動より横がどれだけ勝っていればスワイプとみなすか(斜めや縦スクロールを除外する) */
const SWIPE_HORIZONTAL_RATIO = 1.5;

/** 触れているあいだ、コンテンツを指に追従させて動かす割合(1 ぶん動かすと画面全体がずれて迷う) */
export const SWIPE_FOLLOW_RATIO = 0.35;

/** 追従させて動かす横の移動量の上限(px)。次や前の内容が見えるほど動かすと操作が見えなくなる */
export const SWIPE_MAX_DX = 32;

export interface Point {
  x: number;
  y: number;
}

export type SwipeDirection = 'prev' | 'next';

/** 縦スクロールとして動かしている動きでなければ横の移動量(px)、縦が勝っているなら null を返す */
function horizontalDx(start: Point, end: Point): number | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_HORIZONTAL_RATIO) {
    return null;
  }
  return dx;
}

/**
 * 触れた位置と離れた位置からスワイプの向きを求める。
 * 左へ動かす = 右側(次)の内容へ進む、右へ動かす = 前へ戻る。
 * スワイプとみなせない動きは null を返す。
 */
export function swipeDirection(start: Point, end: Point): SwipeDirection | null {
  const dx = horizontalDx(start, end);
  if (dx === null || Math.abs(dx) < SWIPE_MIN_DX) {
    return null;
  }
  return dx < 0 ? 'next' : 'prev';
}

/**
 * 触れているあいだ、コンテンツを横へどれだけ動かすか(px)。
 * 指について少し動くことで、左右の移動を受け付けていることが分かるようにする。
 * 縦スクロールとして動かしているときは動かさない。
 */
export function swipeOffset(start: Point, end: Point): number {
  const dx = horizontalDx(start, end);
  if (dx === null) {
    return 0;
  }
  return Math.min(Math.max(dx * SWIPE_FOLLOW_RATIO, -SWIPE_MAX_DX), SWIPE_MAX_DX);
}
