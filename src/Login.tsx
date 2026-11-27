import React from 'react';
import { connect } from 'react-redux';
import { Alert, Box, Button, Typography } from '@mui/material';
import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth } from './firebase';
import { errorCode, errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

interface LocalState {
  error: string | null;
  notice: string | null;
  busy: boolean;
}

/** Google の SSO だけでサインインする画面 */
class Login extends React.Component<Props, LocalState> {
  unsubscribe: (() => void) | undefined;
  mounted = false;
  state: LocalState = {
    error: null,
    notice: null,
    busy: false,
  };

  componentDidMount() {
    this.mounted = true;
    this.unsubscribe = onAuthStateChanged(auth(), (user) => {
      if (user) {
        const url = new URL(window.location.toString());
        const id = url.searchParams.get("id");
        if (id) {
          this.props.updateUser(id);
        } else {
          this.props.updateUser(user.uid);
        }
        this.props.updateScreen('root');
      } else {
        this.props.updateUser('');
        this.props.updateScreen('login');
      }
    });
    // リダイレクトを使ったサインインの結果（失敗していればここで受け取る）
    getRedirectResult(auth())
      .catch((e: unknown) => {
        this.showError(e);
      });
  }

  componentWillUnmount() {
    this.mounted = false;
    if (this.unsubscribe) this.unsubscribe();
  }

  showError(e: unknown) {
    console.error(e);
    if (this.mounted) {
      this.setState({ error: errorMessage(e), notice: null });
    }
  }

  showNotice(message: string) {
    if (this.mounted) {
      this.setState({ notice: message, error: null });
    }
  }

  async signInWithGoogle() {
    this.setState({ busy: true, error: null, notice: null });
    try {
      await signInWithPopup(auth(), new GoogleAuthProvider());
    }
    catch (e) {
      // ポップアップが使えないブラウザではリダイレクトでサインインする
      if (errorCode(e) === 'auth/popup-blocked') {
        this.showNotice('ポップアップが開けないため、ページを移動してサインインします');
        try {
          await signInWithRedirect(auth(), new GoogleAuthProvider());
        }
        catch (e2) {
          this.showError(e2);
        }
      }
      else {
        this.showError(e);
      }
    }
    finally {
      if (this.mounted) {
        this.setState({ busy: false });
      }
    }
  }

  render() {
    const { error, notice, busy } = this.state;
    return (
      <Box sx={{ maxWidth: 400, mx: 'auto', p: 2 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>サインイン</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {notice && <Alert severity="info" sx={{ mb: 2 }}>{notice}</Alert>}
        <Button
          variant="contained"
          color="primary"
          disabled={busy}
          onClick={() => this.signInWithGoogle()}
        >
          Google でサインイン
        </Button>
      </Box>
    );
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Login);
