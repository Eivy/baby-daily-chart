import React from 'react';
import { connect } from 'react-redux';
import {
  Alert,
  Box,
  Button,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth } from './firebase';
import { errorCode, errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

interface LocalState {
  email: string;
  password: string;
  signUp: boolean;
  error: string | null;
  notice: string | null;
  busy: boolean;
}

class Login extends React.Component<Props, LocalState> {
  unsubscribe: (() => void) | undefined;
  mounted = false;

  constructor(props: Props) {
    super(props);
    this.changedEmail = this.changedEmail.bind(this);
    this.changedPassword = this.changedPassword.bind(this);
    this.state = {
      email: '',
      password: '',
      signUp: false,
      error: null,
      notice: null,
      busy: false,
    };
  }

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

  changedEmail(event: React.ChangeEvent<HTMLInputElement>) {
    this.setState({ email: event.target.value });
  }

  changedPassword(event: React.ChangeEvent<HTMLInputElement>) {
    this.setState({ password: event.target.value });
  }

  async signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { email, password, signUp } = this.state;
    this.setState({ busy: true, error: null, notice: null });
    try {
      if (signUp) {
        await createUserWithEmailAndPassword(auth(), email, password);
      } else {
        await signInWithEmailAndPassword(auth(), email, password);
      }
    }
    catch (e) {
      this.showError(e);
    }
    finally {
      if (this.mounted) {
        this.setState({ busy: false });
      }
    }
  }

  async signInWithGoogle() {
    this.setState({ busy: true, error: null, notice: null });
    try {
      await signInWithPopup(auth(), new GoogleAuthProvider());
    }
    catch (e) {
      // ポップアップが使えるブラウザ以外ではリダイレクトでサインインする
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

  async resetPassword() {
    const { email } = this.state;
    if (!email) {
      this.showError('メールアドレスを入力してください');
      return;
    }
    try {
      await sendPasswordResetEmail(auth(), email);
      this.showNotice('パスワードリセット用のメールを送信しました');
    }
    catch (e) {
      this.showError(e);
    }
  }

  render() {
    const { email, password, signUp, error, notice, busy } = this.state;
    return (
      <Box sx={{ maxWidth: 400, mx: 'auto', p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6">
            {signUp ? 'アカウント作成' : 'サインイン'}
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {notice && <Alert severity="info">{notice}</Alert>}
          <Button
            variant="contained"
            color="primary"
            disabled={busy}
            onClick={() => this.signInWithGoogle()}
          >
            Google でサインイン
          </Button>
          <Divider>または</Divider>
          <form onSubmit={(event) => this.signIn(event)}>
            <Stack spacing={2}>
              <TextField
                id="email"
                type="email"
                value={email}
                onChange={this.changedEmail}
                label="メールアドレス"
                autoComplete="email"
                required
                fullWidth
              />
              <TextField
                id="password"
                type="password"
                value={password}
                onChange={this.changedPassword}
                label="パスワード"
                autoComplete={signUp ? 'new-password' : 'current-password'}
                required
                fullWidth
              />
              <Button type="submit" variant="contained" color="primary" disabled={busy}>
                {signUp ? '作成してサインイン' : 'サインイン'}
              </Button>
            </Stack>
          </form>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2">
              {signUp ? 'アカウントはありますか？' : 'アカウントをお持ちでない方は'}
            </Typography>
            <Button variant="text" onClick={() => this.setState({ signUp: !signUp, error: null, notice: null })}>
              {signUp ? 'サインイン' : '新規作成'}
            </Button>
            <Button variant="text" onClick={() => this.resetPassword()}>
              パスワードを忘れた場合
            </Button>
          </Stack>
        </Stack>
      </Box>
    );
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Login);
