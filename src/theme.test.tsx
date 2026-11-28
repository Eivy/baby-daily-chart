import { AppBar, ThemeProvider, Toolbar, Typography } from '@mui/material';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppTheme, useColorScheme } from './theme';

/** OS の light / dark 設定を模する matchMedia(返す関数で OS 側の切り替えを再現する) */
function mockColorScheme(matches: boolean) {
  const listeners: ((event: MediaQueryListEvent) => void)[] = [];
  const query = {
    matches,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.push(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      const at = listeners.indexOf(listener);
      if (at >= 0) {
        listeners.splice(at, 1);
      }
    },
  };
  vi.stubGlobal('matchMedia', vi.fn(() => query));
  return (next: boolean) => listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent));
}

describe('theme', () => {
  afterEach(() => {
    // Vitest の globals が無効なので Testing Library の自動掃除は行われない
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('OS の light / dark 設定でモードを決める', () => {
    mockColorScheme(false);
    expect(renderHook(() => useColorScheme()).result.current).toBe('light');
    cleanup();

    mockColorScheme(true);
    expect(renderHook(() => useColorScheme()).result.current).toBe('dark');
  });

  it('OS 側で light / dark が切り替わると追従する', () => {
    const setColorScheme = mockColorScheme(false);
    const { result } = renderHook(() => useColorScheme());
    expect(result.current).toBe('light');

    act(() => setColorScheme(true));
    expect(result.current).toBe('dark');
  });

  it('MUI の部品も同じ light / dark にする(地色は index.css と揃える)', () => {
    expect(createAppTheme('light').palette.mode).toBe('light');
    expect(createAppTheme('light').palette.background.default).toBe('#fff');
    expect(createAppTheme('dark').palette.mode).toBe('dark');
    expect(createAppTheme('dark').palette.background.default).toBe('#121212');
  });

  it('AppBar は dark でも見出しが読める地色にする', () => {
    // AppBar(color=primary)は地色に文字色を inherit するため、dark の淡い青(primary.main)だと白文字が読みにくい
    const { container } = render(
      <ThemeProvider theme={createAppTheme('dark')}>
        <AppBar position="static">
          <Toolbar>
            <Typography variant="h6">BabyDailyChart</Typography>
          </Toolbar>
        </AppBar>
      </ThemeProvider>,
    );
    const bar = container.querySelector('.MuiAppBar-root') as HTMLElement;
    expect(getComputedStyle(bar).backgroundColor).toBe('rgb(30, 30, 30)');
  });
});
