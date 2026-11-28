import { type FirebaseOptions, getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth, onAuthStateChanged } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/** /__/firebase/init.json を待ち続ける時間を上限（開発サーバー未起動時に素早く .env へフォールバックする） */
const CONFIG_FETCH_TIMEOUT = 3000;

function isUsable(config: FirebaseOptions | undefined): config is FirebaseOptions {
  return Boolean(config && config.apiKey && config.projectId && config.appId);
}

/**
 * Firebase Hosting が提供する `/__/firebase/init.json` を優先して読む。
 * （`npm run emulator` で起動する開発サーバー、および本番の Firebase Hosting は
 * この URL でプロジェクトの設定を配信する。）
 * 開発サーバーが起動していない場合は `.env.local` の VITE_FIREBASE_* にフォールバックする。
 */
async function readConfig(): Promise<FirebaseOptions | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG_FETCH_TIMEOUT);
  try {
    const response = await fetch('/__/firebase/init.json', { signal: controller.signal });
    if (response.ok) {
      const config = await response.json() as FirebaseOptions | undefined;
      if (isUsable(config)) {
        return config;
      }
    }
  }
  catch {
    // 開発サーバー未起動・タイムアウトなどの場合は .env の設定を使う
  }
  finally {
    clearTimeout(timer);
  }

  const config: FirebaseOptions = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  };
  return isUsable(config) ? config : undefined;
}

export async function initFirebase(): Promise<void> {
  if (getApps().length > 0) {
    return;
  }
  const config = await readConfig();
  if (!config) {
    throw new Error('Firebase の設定が見つかりません。`npm run emulator` で Hosting 開発サーバーを起動するか、.env.local に VITE_FIREBASE_* を設定してください。');
  }
  const app = initializeApp(config);
  // Analytics は必須ではないため、失敗してもアプリの起動を止めない
  if (config.measurementId) {
    isSupported()
      .then((supported) => {
        if (supported) {
          getAnalytics(app);
        }
      })
      .catch((error: unknown) => {
        console.error('Analytics の初期化に失敗しました', error);
      });
  }
}

/** 初期化済みの Firebase アプリから Auth を取り出す */
export function auth() {
  return getAuth();
}

/** 初期化済みの Firebase アプリから Firestore を取り出す */
export function db() {
  return getFirestore();
}

/**
 * 現在のサインイン状態を 1 回だけ取り出す(起動時に前の人キャッシュを捨てるか決めるため)。
 * 認証状態の復元が timeoutMs を過ぎても終わらなければ判定不能(undefined)を返す。
 */
export function signedInUid(timeoutMs: number = 2000): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onAuthStateChanged(auth(), (user) => {
      if (settled) return;
      settled = true;
      unsubscribe();
      if (timer) clearTimeout(timer);
      resolve(user?.uid ?? null);
    });
    if (!settled) {
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        unsubscribe();
        resolve(undefined);
      }, timeoutMs);
    }
  });
}
