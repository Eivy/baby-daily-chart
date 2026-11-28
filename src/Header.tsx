import React from 'react';
import { connect } from 'react-redux';
import { AppBar, Box, IconButton, Toolbar, Typography } from '@mui/material';
import { DirectionsRun, Settings } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { restartApp } from './cache';
import { auth } from './firebase';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

const Header: React.FC<Props> = React.memo((props) => {
  const goToConfig = () => {
    props.updateScreen('config');
  };

  // サインアウトだけでは Firestore のローカルキャッシュ(IndexedDB)が残る。
  // 次の起動で src/cache.ts が消すが、その前に別の人がキャッシュを読めないよう起動し直す
  const logout = () => {
    signOut(auth())
      .catch((e: unknown) => {
        console.error(e);
      })
      .finally(() => restartApp());
  };

  const goToRoot = () => {
    props.updateScreen('root');
  };

  // 共有リンク(?id=)で他人のページを見ている人は設定を変えられない(設定は所有者だけ)
  const viewer = auth().currentUser?.uid ?? '';
  const canConfigure = viewer === '' || viewer === props.user;

  return (
    <AppBar position="static">
      <Toolbar>
        <Typography variant="h6" onClick={goToRoot}>BabyDailyChart</Typography>
        <Box sx={{ flexGrow: 1 }} />
        {canConfigure && <IconButton edge="end" aria-label="設定" onClick={goToConfig}><Settings /></IconButton>}
        <IconButton edge="end" aria-label="サインアウト" onClick={logout}><DirectionsRun /></IconButton>
      </Toolbar>
    </AppBar>
  );
});

export default connect(mapStateToProps, mapDispatchToProps)(Header);
