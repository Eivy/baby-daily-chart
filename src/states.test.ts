import { describe, expect, it } from 'vitest';
import { actions } from './actions';
import { reducer } from './states';

describe('reducer', () => {
  it('updateUser で user を更新する', () => {
    const state = reducer(undefined, actions.updateUser('uid-1'));
    expect(state.user).toBe('uid-1');
  });

  it('updateScreen で screen を更新する', () => {
    const state = reducer({ user: 'uid-1', screen: 'root' }, actions.updateScreen('config'));
    expect(state).toEqual({ user: 'uid-1', screen: 'config' });
  });
});
