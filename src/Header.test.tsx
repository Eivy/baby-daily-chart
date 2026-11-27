import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { legacy_createStore } from 'redux';
import { afterEach, describe, expect, it } from 'vitest';
import Header from './Header';

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

describe('Header', () => {
  it('アプリ名を表示する', () => {
    // アプリの単一ストアを使うとテスト間で状態が漏れるので毎回作り直す
    const store = legacy_createStore(() => ({ baby: { user: 'uid-1', screen: 'root' } }));
    render(
      <Provider store={store}>
        <Header />
      </Provider>
    );
    expect(screen.getByText('BabyDailyChart')).toBeInTheDocument();
  });
});
