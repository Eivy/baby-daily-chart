import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { where } from 'firebase/firestore';
import Timeline from './Timeline';
import { reducer, State } from './states';

vi.mock('./firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
}));

// 表示範囲の切り替えだけを見るので、Firestore は読み出し範囲を求める呼び出しとして置き換える
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn(() => ({})),
  deleteDoc: vi.fn(),
  doc: vi.fn(() => ({})),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(() => () => { }),
  query: vi.fn(() => ({})),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

function renderTimeline() {
  // アプリの単一ストアを使うとテスト間で状態が漏れるので毎回作り直す
  const babyReducer: Reducer<State, AnyAction> = (state, action) => reducer(state, action);
  const store = legacy_createStore(combineReducers({ baby: babyReducer }));
  return render(
    <Provider store={store}>
      <Timeline />
    </Provider>
  );
}

/** タイムラインの購読が対象にした Start の下限(表示範囲より 1 週間前) */
function readRangeStart(): Date {
  const calls = vi.mocked(where).mock.calls.filter(([field, op]) => field === 'Start' && op === '>=');
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][2] as Date;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => { });
});

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

describe('Timeline', () => {
  it('表示範囲の select で 1 日表示と 1 週間表示を切り替える', async () => {
    renderTimeline();
    // 1 日表示: 読み出し範囲の終点(選択した日の翌 0 時)から 1 週間前まで読む
    const dayViewReadFrom = readRangeStart();
    const selectedDay = new Date(dayViewReadFrom.getFullYear(), dayViewReadFrom.getMonth(), dayViewReadFrom.getDate() + 7);
    const weekStart = new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate() - 6);
    const weekStartLabel = format(weekStart, 'M/d');
    // 1 日表示は時刻の目盛りだけを出す(1 週間表示の最初の日付はまだ見えない)
    expect(screen.queryByText(weekStartLabel)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: '表示範囲' }));
    await userEvent.click(await screen.findByRole('option', { name: '1週間' }));

    // 1 週間表示: 選択した日を含む直近 7 日ぶんを横に並べる
    const heads = screen.getAllByText(/^\d+\/\d+/);
    expect(heads).toHaveLength(7);
    expect(heads[0].textContent).toMatch(new RegExp(`^${format(weekStart, 'M/d')}`));
    expect(heads[6].textContent).toMatch(new RegExp(`^${format(selectedDay, 'M/d')}`));
    // 1 週間ぶん広く読み出す
    expect(readRangeStart()).toEqual(new Date(selectedDay.getFullYear(), selectedDay.getMonth(), selectedDay.getDate() - 13));
  });
});
