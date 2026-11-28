import { clearIndexedDbPersistence } from 'firebase/firestore';
import { db } from './firebase';

/** このブラウザで最後に使ったアカウント。オフラインキャッシュを引き継いでよいかの判定に使う */
const LAST_UID_KEY = 'baby-daily-chart:last-uid';

/** 未サインインを表す値(キーが無い「まだ誰も使っていない」状態と区別する) */
const SIGNED_OUT = 'signed-out';

/**
 * 起動時に 1 回呼ぶ: このブラウザで前に使ったアカウントと別人なら、前の人の Firestore ローカル
 * キャッシュ(IndexedDB)を捨てて、その人の育児記録がオフラインで見えないようにする。
 *
 * clearIndexedDbPersistence() は「まだ Firestore を使っていない起動直後」に呼ぶ必要があるため、
 * src/main.tsx がアプリを描画する前に呼ぶ。
 * 消去に失敗したときは控を更新しないので、次の起動でもう一度試みる。
 * @param uid 現在のサインイン状態の UID(未サインインなら null)
 */
export async function forgetPreviousAccountCache(uid: string | null): Promise<void> {
  const current = uid ?? SIGNED_OUT;
  const last = localStorage.getItem(LAST_UID_KEY);
  if (last === null || last === current) {
    // まだ誰も使っていないか、同じ人。自分のキャッシュは残してオフラインでも開ける
    localStorage.setItem(LAST_UID_KEY, current);
    return;
  }
  try {
    await clearIndexedDbPersistence(db());
    localStorage.setItem(LAST_UID_KEY, current);
  }
  catch (e) {
    // 永続化が使えない環境(プライベートモードなど)では失敗するが、そもそもキャッシュが無い
    console.error('Firestore のローカルキャッシュを消去できませんでした', e);
  }
}

/**
 * ページを起動し直す。
 * サインアウトしたときのキャッシュは forgetPreviousAccountCache() が次の起動で消すため、
 * その前に別の人がキャッシュを読めないようにここで読み直す。
 */
export function restartApp(): void {
  window.location.reload();
}
