import { type FirebaseOptions, getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/**
 * Firebase Hosting が提供する `/__/firebase/init.json` を優先して読む。
 * （`npm run emulator` で起動する開発サーバー、および本番の Firebase Hosting は
 * この URL でプロジェクトの設定を配信する。）
 * 開発サーバーが起動していない場合は `.env.local` の VITE_FIREBASE_* にフォールバックする。
 */
async function readConfig(): Promise<FirebaseOptions | undefined> {
  try {
    const response = await fetch('/__/firebase/init.json');
    if (response.ok) {
      const config = await response.json() as FirebaseOptions | undefined;
      if (config && config.apiKey && config.projectId) {
        return config;
      }
    }
  }
  catch {
    // 開発サーバー未起動などの場合は .env の設定を使う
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
  if (!config.apiKey || !config.projectId || !config.appId) {
    return undefined;
  }
  return config;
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
  if (config.measurementId) {
    const supported = await isSupported();
    if (supported) {
      getAnalytics(app);
    }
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
