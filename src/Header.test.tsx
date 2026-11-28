import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from 'firebase/auth';
import { restartApp } from './cache';
import { auth } from './firebase';
import Header from './Header';
import { reducer, State } from './states';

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
  // (screen もアプリと同じ reducer で動かす)
  const babyReducer: Reducer<State, AnyAction> = (state, action) => reducer(state, action);
  const store = legacy_createStore(
    combineReducers({ baby: babyReducer }),
    { baby: { user, screen: 'root' } },
  );
  return {
    store,
    ...render(
      <Provider store={store}>
        <Header />
      </Provider>
    ),
  };
}

// ヘッダーのハンバーガーメニューを開く
function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'メニュー' }));
}

describe('Header', () => {
  it('アプリ名を表示する', () => {
    renderHeader('uid-1');
    expect(screen.getByText('BabyDailyChart')).toBeInTheDocument();
  });

  it('ハンバーガーメニューを開くと設定とサインアウトを見る', async () => {
    renderHeader('uid-1');
    openMenu();
    expect(await screen.findByRole('menuitem', { name: '設定' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'サインアウト' })).toBeInTheDocument();
  });

  it('共有リンクで他人のページを見ているときはメニューに設定を見せない', async () => {
    // ?id= で所有者のページを開いている人(設定を変える権限が無い)
    renderHeader('owner-uid');
    expect(auth().currentUser?.uid).toBe('uid-1');
    openMenu();
    expect(await screen.findByRole('menuitem', { name: 'サインアウト' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: '設定' })).not.toBeInTheDocument();
  });

  it('メニューの設定を選ぶと設定画面へ進み、メニューは閉じる', async () => {
    const { store } = renderHeader('uid-1');
    openMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: '設定' }));

    expect(store.getState().baby.screen).toBe('config');
    await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
  });

  it('メニューのサインアウトでページを起動し直す(次の起動で Firestore のキャッシュが消える)', async () => {
    renderHeader('uid-1');
    openMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'サインアウト' }));

    await waitFor(() => expect(restartApp).toHaveBeenCalled());
    expect(signOut).toHaveBeenCalled();
  });
});
