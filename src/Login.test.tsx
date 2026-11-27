import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FirebaseError } from 'firebase/app';
import {
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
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
  createUserWithEmailAndPassword: vi.fn(),
  getRedirectResult: vi.fn(),
  GoogleAuthProvider: class GoogleAuthProvider { },
  onAuthStateChanged: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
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
  it('認証エラーは Firebase のコードではなく日本語の案内として表示する', async () => {
    vi.mocked(signInWithEmailAndPassword).mockRejectedValue(
      new FirebaseError('auth/invalid-login-credentials', 'Firebase: Error (auth/invalid-login-credentials).'),
    );
    renderLogin();

    await userEvent.type(screen.getByLabelText(/メールアドレス/), 'a@example.com');
    await userEvent.type(screen.getByLabelText(/パスワード/), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'サインイン' }));

    expect(await screen.findByText('メールアドレスまたはパスワードが正しくありません')).toBeInTheDocument();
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

  it('パスワードリセットのメールを送信する', async () => {
    renderLogin();

    await userEvent.type(screen.getByLabelText(/メールアドレス/), 'a@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'パスワードを忘れた場合' }));

    expect(vi.mocked(sendPasswordResetEmail)).toHaveBeenCalledWith(expect.anything(), 'a@example.com');
    expect(await screen.findByText('パスワードリセット用のメールを送信しました')).toBeInTheDocument();
  });
});
