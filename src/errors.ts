/**
 * Firebase 特有のエラーコードを UI 向け文章に変換する。
 * マッピングに無いコードは元のメッセージをそのまま返す（切り分け用にコードも含める）。
 */
const MESSAGES: Record<string, string> = {
  // 認証（Google サインインで起こりうるもの）
  'auth/popup-blocked': 'ポップアップがブロックされました。ブラウザの設定でこのサイトを許可してください',
  'auth/popup-closed-by-user': 'ポップアップが閉じられたためサインインできませんでした',
  'auth/cancelled-popup-request': 'サインインがキャンセルされました',
  'auth/unauthorized-domain': 'このドメインを Firebase コンソールの承認済みドメインに追加してください',
  'auth/operation-not-allowed': 'Google サインインを Firebase コンソールで有効にしてください',
  'auth/account-exists-with-different-credential': 'このメールアドレスは別のサインイン方法で登録済みです',
  'auth/user-disabled': 'このアカウントは無効になっています',
  'auth/too-many-requests': '試行回数が多すぎます。しばらくしてから再試行してください',
  'auth/network-request-failed': 'ネットワークに接続できませんでした。接続を確認してください',
  'auth/invalid-api-key': 'Firebase API key が正しく設定されていません',
  'auth/internal-error': 'サインイン中にエラーが発生しました。もう一度お試しください',
  // Cloud Firestore
  'permission-denied': '権限がないため操作できませんでした',
  'not-found': '対象のデータが見つかりません',
  'unavailable': 'サーバーに接続できませんでした。しばらくしてから再試行してください',
  'failed-precondition': 'その操作を行うための条件を満たしていません',
  'already-exists': '既に同じデータが存在します',
};

/** FirebaseError の code を取り出す（FirebaseError を instanceof で判定しない） */
export function errorCode(e: unknown): string | undefined {
  if (typeof e !== 'object' || e === null || !('code' in e)) {
    return undefined;
  }
  const code = (e as { code: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

export function errorMessage(e: unknown): string {
  const code = errorCode(e);
  const message = code ? MESSAGES[code] : undefined;
  if (message) {
    return message;
  }
  if (code) {
    return `${code}: ${e instanceof Error ? e.message : String(e)}`;
  }
  return e instanceof Error ? e.message : String(e);
}
