import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import Header from './Header';
import store from './stores';

describe('Header', () => {
  it('アプリ名を表示する', () => {
    render(
      <Provider store={store}>
        <Header />
      </Provider>
    );
    expect(screen.getByText('BabyDailyChart')).toBeInTheDocument();
  });
});
