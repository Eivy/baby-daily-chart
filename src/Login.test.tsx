import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FirebaseError } from 'firebase/app';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { Provider } from 'react-redux';
import { legacy_createStore } from 'redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Login from './Login';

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

function renderLogin() {
  // Login は Firebase の状態だけを使うので、決まった値を返すストアで足りる
  const store = legacy_createStore(() => ({ baby: { user: '', screen: 'login' } }));
  return render(
    <Provider store={store}>
      <Login />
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

describe('Login', () => {
  it('Google サインインのボタンだけを提示する', () => {
    renderLogin();
    expect(screen.getByRole('button', { name: 'Google でサインイン' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('ポップアップが閉じられたら日本語で案内する', async () => {
    vi.mocked(signInWithPopup).mockRejectedValue(
      new FirebaseError('auth/popup-closed-by-user', 'The popup has been closed by the user before finalizing the operation.'),
    );
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Google でサインイン' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('ポップアップが閉じられたためサインインできませんでした');
    expect(vi.mocked(signInWithRedirect)).not.toHaveBeenCalled();
  });

  it('ポップアップがブロックされたらリダイレクトでサインインする', async () => {
    vi.mocked(signInWithPopup).mockRejectedValue(
      new FirebaseError('auth/popup-blocked', 'Popup blocked by the user.'),
    );
    renderLogin();

    await userEvent.click(screen.getByRole('button', { name: 'Google でサインイン' }));

    expect(vi.mocked(signInWithRedirect)).toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent('ページを移動してサインインします');
  });
});
