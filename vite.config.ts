/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // アプリの js/css は hash 付きで出力されるため、新しいバージョンは
      // 確認なしで差し替えてよい(利用者に「更新しますか?」を聞かない)
      registerType: 'autoUpdate',
      // 従来 public/manifest.json として配信していた URL をそのまま保つ
      // (すでにインストール済みのアプリの manifest 更新を途切れさせないため)
      manifestFilename: 'manifest.json',
      // 開発サーバーではサービスワーカーを生成・登録しない
      // (dev の stale キャッシュで悩まないため。確認は `npm run build` 後に行う)
      devOptions: { enabled: false },
      manifest: {
        id: '/',
        name: 'BabyDailyChart',
        short_name: 'BabyDailyChart',
        description: "create baby's daily chart",
        lang: 'ja',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#000000',
        icons: [
          {
            src: '/favicon.ico',
            sizes: '64x64 32x32 24x24 16x16',
            type: 'image/x-icon',
          },
          {
            src: '/logo192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/logo512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
      workbox: {
        // manifest 本体と manifest のアイコン(public/ の favicon.ico・logo*.png)は
        // プラグインが自動で precache に加える(includeManifestIcons は既定 true)
        globPatterns: ['**/*.{js,css,html}'],
        // SPA なので /config のような URL をオフラインで開いても index.html を返す
        navigateFallback: '/index.html',
        // Firebase Hosting が配信する /__/firebase/* はアプリの画面ではない
        navigateFallbackDenylist: [/^\/__/],
        // MUI 込みのメインバンドル(~1.4MB)が workbox の 2MB 制限に近いため余裕を持つ
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            // Firebase の設定(/__/firebase/init.json)をオフラインでも使えるように残す。
            // src/firebase.ts の fetch は 3 秒で中断するので、それより前にキャッシュを返す。
            urlPattern: /\/__\/firebase\/init\.json$/,
            handler: 'NetworkFirst',
            method: 'GET',
            options: {
              cacheName: 'firebase-config',
              networkTimeoutSeconds: 2,
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        // Firestore / Auth の通信はここでキャッシュしない(ワークボックスが触らない)。
        // オフライン時のデータは Firestore SDK 自身の IndexedDB キャッシュが担う。
      },
    }),
  ],
  server: {
    proxy: {
      // Firebase Hosting 開発サーバー(http://localhost:5000)が提供する /__/firebase/init.json を取りに行く
      '/__': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    // firebase.json の hosting.public が "build" になっている
    outDir: 'build',
    // 本番公開用に sourcemap を配信しない（デバッグは dev と errors.ts のコード表示で行う）
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
  },
});
