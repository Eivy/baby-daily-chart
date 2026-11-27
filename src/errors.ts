/**
 * Firebase 特有のエラーコードを UI 向け文章に変換する。
 * マッピングに無いコードは元のメッセージをそのまま返す（切り分け用にコードも含める）。
 */
const MESSAGES: Record<string, string> = {
  // 認証
  'auth/invalid-login-credentials': 'メールアドレスまたはパスワードが正しくありません',
  'auth/invalid-credential': 'メールアドレスまたはパスワードが正しくありません',
  'auth/wrong-password': 'メールアドレスまたはパスワードが正しくありません',
  'auth/user-not-found': 'メールアドレスまたはパスワードが正しくありません',
  'auth/missing-password': 'パスワードを入力してください',
  'auth/invalid-email': 'メールアドレスの形式が正しくありません',
  'auth/email-already-in-use': 'このメールアドレスは既に使われています',
  'auth/weak-password': 'パスワードは6文字以上にしてください',
  'auth/user-disabled': 'このアカウントは無効になっています',
  'auth/too-many-requests': '試行回数が多すぎます。しばらくしてから再試行してください',
  'auth/network-request-failed': 'ネットワークに接続できませんでした。接続を確認してください',
  'auth/popup-blocked': 'ポップアップがブロックされました。ブラウザの設定でこのサイトを許可してください',
  'auth/popup-closed-by-user': 'ポップアップが閉じられたためサインインできませんでした',
  'auth/cancelled-popup-request': 'サインインがキャンセルされました',
  'auth/operation-not-allowed': 'このサインイン方法は Firebase コンソールで有効になっていません',
  'auth/unauthorized-domain': 'このドメインを Firebase コンソールの承認済みドメインに追加してください',
  'auth/invalid-api-key': 'Firebase API key が正しく設定されていません',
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
