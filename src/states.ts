import { reducerWithInitialState } from 'typescript-fsa-reducers';
import { actions } from './actions';

export interface State {
  user: string;
  screen: string;
}

const initialState: State = {
  user: '',
  // '' は Firebase が認証状態を確認し終えていない状態(App がログイン画面の代わりに spinner を見せる)
  screen: '',
}

export const reducer = reducerWithInitialState(initialState)
  .case(actions.updateUser, (state, user) => {
    return Object.assign({}, state, { user });
  })
  .case(actions.updateScreen, (state, screen) => {
    return Object.assign({}, state, { screen });
  })
  ;
