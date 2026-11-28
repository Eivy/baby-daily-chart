import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { legacy_createStore } from 'redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from 'firebase/auth';
import { restartApp } from './cache';
import { auth } from './firebase';
import Header from './Header';

// 見た人の UID をテストごとに差し替える(vi.mock は import より前に評価される)
const session = vi.hoisted(() => ({ uid: 'uid-1' }));

vi.mock('./firebase', () => ({
  auth: () => ({ currentUser: session.uid ? { uid: session.uid } : null }),
  db: () => ({}),
}));

vi.mock('firebase/auth', () => ({
  signOut: vi.fn(async () => { }),
}));

// ページ再起動は置き換える(呼び出したかだけ確かめる)
vi.mock('./cache', () => ({
  restartApp: vi.fn(),
}));

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

beforeEach(() => {
  vi.clearAllMocks();
  session.uid = 'uid-1';
});

function renderHeader(user: string) {
  // アプリの単一ストアを使うとテスト間で状態が漏れるので毎回作り直す
  const store = legacy_createStore(() => ({ baby: { user, screen: 'root' } }));
  return render(
    <Provider store={store}>
      <Header />
    </Provider>
  );
}

describe('Header', () => {
  it('アプリ名を表示する', () => {
    renderHeader('uid-1');
    expect(screen.getByText('BabyDailyChart')).toBeInTheDocument();
  });

  it('自分のページでは設定ボタンを見る', () => {
    renderHeader('uid-1');
    expect(screen.getByRole('button', { name: '設定' })).toBeInTheDocument();
  });

  it('共有リンクで他人のページを見ているときは設定ボタンを見せない', () => {
    // ?id= で所有者のページを開いている人(設定を変える権限が無い)
    renderHeader('owner-uid');
    expect(auth().currentUser?.uid).toBe('uid-1');
    expect(screen.queryByRole('button', { name: '設定' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'サインアウト' })).toBeInTheDocument();
  });

  it('サインアウトしたらページを起動し直す(次の起動で Firestore のキャッシュが消える)', async () => {
    renderHeader('uid-1');
    fireEvent.click(screen.getByRole('button', { name: 'サインアウト' }));

    await waitFor(() => expect(restartApp).toHaveBeenCalled());
    expect(signOut).toHaveBeenCalled();
  });
});
