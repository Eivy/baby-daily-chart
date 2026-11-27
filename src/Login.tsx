import React from 'react';
import { connect } from 'react-redux';
import { Alert, Box, Button, Typography } from '@mui/material';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { auth } from './firebase';
import { errorCode, errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions & {
  /** アプリ起動時にリダイレクトによるサインインで起きたエラー(App から渡される) */
  redirectError?: string | null;
};

interface LocalState {
  error: string | null;
  notice: string | null;
  busy: boolean;
}

/** Google の SSO だけでサインインする画面(認証状態の監視は App が行う) */
class Login extends React.Component<Props, LocalState> {
  mounted = false;
  state: LocalState = {
    error: null,
    notice: null,
    busy: false,
  };

  componentDidMount() {
    this.mounted = true;
  }

  componentWillUnmount() {
    this.mounted = false;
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
    // ローカルのエラーを優先し、無ければ App から渡されたリダイレクトによるサインインのエラーを見せる
    const message = error ?? this.props.redirectError ?? null;
    return (
      <Box sx={{ maxWidth: 400, mx: 'auto', p: 2 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>サインイン</Typography>
        {message && <Alert severity="error" sx={{ mb: 2 }}>{message}</Alert>}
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
