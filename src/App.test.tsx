import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { getRedirectResult, onAuthStateChanged, type User } from 'firebase/auth';
import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { reducer, State } from './states';

vi.mock('./firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
}));

vi.mock('firebase/auth', () => ({
  getRedirectResult: vi.fn(),
  GoogleAuthProvider: class GoogleAuthProvider { },
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
}));

// サインイン済みだと Timeline が Firestore を触りに行くので、実呼び出しにならないよう置き換える
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn(() => ({})),
  deleteDoc: vi.fn(),
  doc: vi.fn(() => ({})),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(() => () => { }),
  query: vi.fn(() => ({})),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

function renderApp() {
  // アプリの単一ストアを使うとテスト間で状態が漏れるので毎回作り直す
  const babyReducer: Reducer<State, AnyAction> = (state, action) => reducer(state, action);
  const store = legacy_createStore(combineReducers({ baby: babyReducer }));
  return render(
    <Provider store={store}>
      <App />
    </Provider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => { });
  vi.mocked(getRedirectResult).mockResolvedValue(null);
  vi.mocked(onAuthStateChanged).mockReturnValue(() => { });
});

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

describe('App', () => {
  it('認証状態の確認中ログインボタンを見せない', () => {
    renderApp();
    expect(screen.queryByRole('button', { name: 'Google でサインイン' })).not.toBeInTheDocument();
  });

  it('ログイン済みならリロード時にログインボタンを経由せずタイムラインへ進む', async () => {
    vi.mocked(onAuthStateChanged).mockImplementation((_auth, nextOrObserver) => {
      if (typeof nextOrObserver === 'function') {
        nextOrObserver({ uid: 'uid-1' } as User);
      }
      return () => { };
    });
    const { container } = renderApp();
    // Timeline の記録ボタン欄が表示される(=ログイン画面を通過しない)
    await waitFor(() => expect(container.querySelector('#buttons')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Google でサインイン' })).not.toBeInTheDocument();
  });

  it('サインイン済みでなければログインボタンを表示する', async () => {
    vi.mocked(onAuthStateChanged).mockImplementation((_auth, nextOrObserver) => {
      if (typeof nextOrObserver === 'function') {
        nextOrObserver(null);
      }
      return () => { };
    });
    renderApp();
    expect(await screen.findByRole('button', { name: 'Google でサインイン' })).toBeInTheDocument();
  });
});
