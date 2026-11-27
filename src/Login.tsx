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
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { auth } from './firebase';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

interface LocalState {
  email: string;
  password: string;
  signUp: boolean;
  error: string | null;
  busy: boolean;
}

class Login extends React.Component<Props, LocalState> {
  unsubscribe: (() => void) | undefined;

  constructor(props: Props) {
    super(props);
    this.changedEmail = this.changedEmail.bind(this);
    this.changedPassword = this.changedPassword.bind(this);
    this.state = {
      email: '',
      password: '',
      signUp: false,
      error: null,
      busy: false,
    };
  }

  componentDidMount() {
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
  }

  componentWillUnmount() {
    if (this.unsubscribe) this.unsubscribe();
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
    this.setState({ busy: true, error: null });
    try {
      if (signUp) {
        await createUserWithEmailAndPassword(auth(), email, password);
      } else {
        await signInWithEmailAndPassword(auth(), email, password);
      }
    }
    catch (e) {
      this.setState({ error: errorMessage(e) });
    }
    finally {
      this.setState({ busy: false });
    }
  }

  async signInWithGoogle() {
    this.setState({ busy: true, error: null });
    try {
      await signInWithPopup(auth(), new GoogleAuthProvider());
    }
    catch (e) {
      this.setState({ error: errorMessage(e) });
    }
    finally {
      this.setState({ busy: false });
    }
  }

  render() {
    const { email, password, signUp, error, busy } = this.state;
    return (
      <Box sx={{ maxWidth: 400, mx: 'auto', p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6">
            {signUp ? 'アカウント作成' : 'サインイン'}
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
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
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2">
              {signUp ? 'アカウントはありますか？' : 'アカウントをお持ちでない方は'}
            </Typography>
            <Button variant="text" onClick={() => this.setState({ signUp: !signUp, error: null })}>
              {signUp ? 'サインイン' : '新規作成'}
            </Button>
          </Stack>
        </Stack>
      </Box>
    );
  }
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default connect(mapStateToProps, mapDispatchToProps)(Login);
