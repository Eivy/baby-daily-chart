import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { forgetPreviousAccountCache } from './cache';
import { initFirebase, signedInUid } from './firebase';
import './index.css';
import store from './stores';

const container = document.getElementById('root');
if (!container) {
  throw new Error('#root not found');
}

// vite-plugin-pwa が生成するサービスワーカー(sw.js)を登録する。
// アプリ自体をオフラインで開けるようにすること、および新しいバージョンの配布が目的で、
// Firestore のデータのキャッシュは Firestore SDK 自身の IndexedDB キャッシュが担う。
// registerType: 'autoUpdate' なので、新しいバージョンが見つかると自動的に再読み込みされる。
registerSW({ immediate: true });

initFirebase()
  // 前の人のオフラインキャッシュを残さないため、誰がサインインしているか分かってから描画する
  .then(() => signedInUid())
  .then(async (uid) => {
    if (uid !== undefined) {
      // Firestore を使い始める前(clearIndexedDbPersistence が使える唯一のタイミング)で消す
      await forgetPreviousAccountCache(uid);
    }
    createRoot(container).render(
      <StrictMode>
        <Provider store={store}>
          <App />
        </Provider>
      </StrictMode>
    );
  })
  .catch((error: unknown) => {
    console.error(error);
    container.textContent = error instanceof Error ? error.message : String(error);
  });
