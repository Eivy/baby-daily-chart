/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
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
