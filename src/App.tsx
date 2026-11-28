import React, { useEffect, useMemo, useRef, useState } from 'react';
import { connect } from 'react-redux';
import { Box, CircularProgress, ThemeProvider } from '@mui/material';
import { getRedirectResult, onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { errorMessage } from './errors';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';
import { State } from './states';
import { createAppTheme, useColorScheme } from './theme';
import Header from './Header';
import Login from './Login';
import Timeline from './Timeline';
import Config from './Config';

type Props = State & Actions;

const App: React.FC<Props> = React.memo((props) => {
  const { updateUser, updateScreen } = props;
  const [redirectError, setRedirectError] = useState<string | null>(null);
  // OS の light / dark 設定に合わせて MUI の配色も切り替える(CSS は index.css が同じ設定で追従する)
  const mode = useColorScheme();
  const theme = useMemo(() => createAppTheme(mode), [mode]);

  // connect 経由の action creator は型付きなので、マウント時と同じ値をリスナーで使い続ける
  const actionsRef = useRef({ updateUser, updateScreen });

  // 認証状態はアプリのルートで監視し続ける(ログイン画面にだけ置くと、
  // ログアウト中の画面切り替えや、リロード時のセッション復元を追えなくなる)
  useEffect(() => {
    const { updateUser, updateScreen } = actionsRef.current;
    // リダイレクトサインインの結果は最初の呼び出しでしか受け取れないため、
    // ここで受け取ってログイン画面に渡す
    getRedirectResult(auth())
      .catch((e: unknown) => {
        console.error(e);
        setRedirectError(errorMessage(e));
      });
    return onAuthStateChanged(auth(), (user) => {
      if (user) {
        // URL に ?id= で文書 ID が指定されていればそのユーザーのデータを読む
        const id = new URL(window.location.toString()).searchParams.get('id');
        updateUser(id ?? user.uid);
        updateScreen('root');
      } else {
        updateUser('');
        updateScreen('login');
      }
    });
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <div id='main' className="App">
        <Header />
        <main>
          {
            // screen === '' は Firebase が認証状態を確認し終えるまでの間なので、
            // ログイン画面ではなく spinner を見せる(リロード時にログインボタンがちらつくのを防ぐ)
            props.screen === '' ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', pt: 6 }}>
                <CircularProgress />
              </Box>
            ) :
            props.screen === 'root' ? <Timeline /> :
            props.screen === 'config' ? <Config /> : <Login redirectError={redirectError} />
          }
        </main>
      </div>
    </ThemeProvider>
  );
});

export default connect(mapStateToProps, mapDispatchToProps)(App);
