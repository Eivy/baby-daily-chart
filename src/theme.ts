import { useEffect, useState } from 'react';
import { createTheme, type PaletteMode } from '@mui/material';

/** OS の light / dark 設定を表すメディアクエリ(CSS の prefers-color-scheme と同じ条件) */
const DARK_QUERY = '(prefers-color-scheme: dark)';

function matchesDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

/** OS の light / dark 設定(OS 側で切り替わっても追従する) */
export function useColorScheme(): PaletteMode {
  const [mode, setMode] = useState<PaletteMode>(() => (matchesDark() ? 'dark' : 'light'));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia(DARK_QUERY);
    // 古い Safari(addEventListener を持たない)では初期設定だけを反映する
    if (typeof query.addEventListener !== 'function') {
      return;
    }
    const changed = (event: MediaQueryListEvent) => setMode(event.matches ? 'dark' : 'light');
    query.addEventListener('change', changed);
    return () => query.removeEventListener('change', changed);
  }, []);

  return mode;
}

/** CSS 側(index.css)と同じ light / dark に合わせて MUI の部品も配色する。
    画面の地色は MUI の既定(palette.background.default)と index.css の値を揃えてある */
export function createAppTheme(mode: PaletteMode) {
  return createTheme({
    palette: { mode },
    components: {
      MuiAppBar: {
        styleOverrides: {
          // AppBar(color=primary)は地色に文字色を inherit するため、dark の淡い青(primary.main)だと
          // 見出しとアイコンが読みにくい。dark では紙色(MUI の dark の paper/text.primary と同じ)にする
          colorPrimary: mode === 'dark'
            ? { backgroundColor: '#1e1e1e', color: 'rgba(255, 255, 255, 0.87)' }
            : {},
        },
      },
    },
  });
}
