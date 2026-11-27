import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { reducer, State } from './states';

export type AppState = {
  baby: State,
};

// typescript-fsa-reducers の ReducerBuilder を redux の Reducer として扱う
const babyReducer: Reducer<State, AnyAction> = (state, action) => reducer(state, action);

const store = legacy_createStore(
  combineReducers({
    baby: babyReducer,
  })
);

export default store;
