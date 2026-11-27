import React from 'react';
import { connect } from 'react-redux';
import { AppBar, Box, IconButton, Toolbar, Typography } from '@mui/material';
import { DirectionsRun, Settings } from '@mui/icons-material';
import { signOut } from 'firebase/auth';
import { auth } from './firebase';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

const Header: React.FC<Props> = React.memo((props) => {
  const goToConfig = () => {
    props.updateScreen('config');
  };

  const logout = () => {
    signOut(auth());
  };

  const goToRoot = () => {
    props.updateScreen('root');
  };

  return (
    <AppBar position="static">
      <Toolbar>
        <Typography variant="h6" onClick={goToRoot}>BabyDailyChart</Typography>
        <Box sx={{ flexGrow: 1 }} />
        <IconButton edge="end" onClick={goToConfig}><Settings /></IconButton>
        <IconButton edge="end" onClick={logout}><DirectionsRun /></IconButton>
      </Toolbar>
    </AppBar>
  );
});

export default connect(mapStateToProps, mapDispatchToProps)(Header);
