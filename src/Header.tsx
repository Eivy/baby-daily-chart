import React, { useState } from 'react';
import { connect } from 'react-redux';
import {
  AppBar,
  Box,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Toolbar,
  Typography,
} from '@mui/material';
import { DirectionsRun, Menu as MenuIcon, Settings } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { restartApp } from './cache';
import { auth } from './firebase';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

const Header: React.FC<Props> = React.memo((props) => {
  // ハンバーガーメニューを開いた IconButton(MENU の基点)。「閉じた」は null
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const closeMenu = () => {
    setMenuAnchor(null);
  };

  const goToConfig = () => {
    closeMenu();
    props.updateScreen('config');
  };

  // サインアウトだけでは Firestore のローカルキャッシュ(IndexedDB)が残る。
  // 次の起動で src/cache.ts が消すが、その前に別の人がキャッシュを読めないよう起動し直す
  const logout = () => {
    closeMenu();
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
        <IconButton
          edge="end"
          aria-label="メニュー"
          aria-haspopup="true"
          aria-expanded={menuAnchor !== null}
          onClick={(event) => setMenuAnchor(event.currentTarget)}
        >
          <MenuIcon />
        </IconButton>
        <Menu
          anchorEl={menuAnchor}
          open={menuAnchor !== null}
          onClose={closeMenu}
        >
          {canConfigure && (
            <MenuItem onClick={goToConfig}>
              <ListItemIcon><Settings /></ListItemIcon>
              <ListItemText>設定</ListItemText>
            </MenuItem>
          )}
          <MenuItem onClick={logout}>
            <ListItemIcon><DirectionsRun /></ListItemIcon>
            <ListItemText>サインアウト</ListItemText>
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
});

export default connect(mapStateToProps, mapDispatchToProps)(Header);
