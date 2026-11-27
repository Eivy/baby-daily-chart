import { deleteApp, getApp, getApps } from 'firebase/app';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initFirebase } from './firebase';

function mockFetch(body: unknown, ok: boolean = true) {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok,
    json: async () => body,
  })));
}

afterEach(async () => {
  vi.unstubAllGlobals();
  // 次のテストが初期化し直せるように既定のアプリを破棄する
  while (getApps().length > 0) {
    await deleteApp(getApp());
  }
});

describe('initFirebase', () => {
  it('Firebase Hosting の init.json から設定を取得する', async () => {
    mockFetch({
      apiKey: 'api-key',
      authDomain: 'project.firebaseapp.com',
      projectId: 'project',
      appId: 'app-id',
    });

    await initFirebase();

    expect(getApps()[0].options).toMatchObject({
      apiKey: 'api-key',
      projectId: 'project',
      appId: 'app-id',
    });
  });

  it('init.json が取得できず .env の設定もない場合は起動を中断する', async () => {
    mockFetch({}, false);

    await expect(initFirebase()).rejects.toThrow('Firebase の設定が見つかりません');
    expect(getApps()).toHaveLength(0);
  });
});
