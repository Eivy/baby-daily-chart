import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { where } from 'firebase/firestore';
import Timeline from './Timeline';
import { reducer, State } from './states';
import { SWIPE_MIN_DX } from './swipe';

vi.mock('./firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
}));

// 表示範囲の切り替えと記録の編集だけを見るので、Firestore は決め打ちのデータを出す偽物に置き換える
const { seedBabies, seedButtons, seedTimeline, snapshotOfDocs, snapshotOfTimeline } = vi.hoisted(() => {
  // 今日の一時刻(Firestore のTimestamp の代わりに toDate を持つ値)
  const at = (hour: number, minute = 0) => {
    const time = new Date();
    time.setHours(hour, minute, 0, 0);
    return { toDate: () => time };
  };
  const milk = at(9);
  return {
    seedBabies: [{ ID: 'baby-1', Name: 'あかこ', Color: '#d32f2f' }],
    seedButtons: [
      { ID: 'button-1', Name: 'ミルク', IsDuration: false, UseMemo: false, For: 'baby-1' },
      { ID: 'button-2', Name: 'ねる', IsDuration: true, UseMemo: false, For: 'baby-1' },
    ],
    seedTimeline: [
      // 期間を記録しないボタン(ミルク)の記録は、開始と終了が同じ 1 時点
      { ID: 'happen-1', Baby: 'あかこ', Label: 'ミルク', Memo: '', Start: milk, End: milk },
      // 期間を記録するボタン(ねる)の記録は、開始から終了までの期間を持つ
      { ID: 'happen-2', Baby: 'あかこ', Label: 'ねる', Memo: '', Start: at(11), End: at(12, 30) },
    ],
    snapshotOfDocs: (docs: Record<string, unknown>[]) => ({
      docChanges: () => [],
      forEach: (fn: (v: { id: string; data: () => unknown }) => void) => {
        docs.forEach((d) => fn({ id: String(d.ID), data: () => d }));
      },
    }),
    snapshotOfTimeline: (docs: Record<string, unknown>[]) => ({
      docChanges: () => docs.map((d) => ({ type: 'added', doc: { id: String(d.ID), data: () => d } })),
    }),
  };
});

vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn((...args: unknown[]) => ({ path: args.join('/') })),
  deleteDoc: vi.fn(),
  doc: vi.fn((...args: unknown[]) => ({ path: args.join('/') })),
  getDocs: vi.fn(() => Promise.resolve({ docs: [], empty: true })),
  onSnapshot: vi.fn((target: { path?: string }, callback: (snapshot: unknown) => void) => {
    const path = target?.path ?? '';
    if (path.endsWith('/baby')) callback(snapshotOfDocs(seedBabies));
    if (path.endsWith('/button')) callback(snapshotOfDocs(seedButtons));
    if (path.endsWith('/timeline')) callback(snapshotOfTimeline(seedTimeline));
    return () => { };
  }),
  query: vi.fn((target: { path?: string }) => ({ path: target?.path ?? '' })),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

/** テストごとに違う pointerId を使う(1 回のジェスチャとして対応するため) */
let pointerId = 1;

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

/** 触れてから横へ動かすスワイプ(dx が正なら前へ、負なら次へ)。
    スワイプのたびにタイムラインが描き直るので、そのつど今の要素を触る */
function swipe(container: HTMLElement, dx: number) {
  pointerId += 1;
  const timeline = container.querySelector('.timeline') as HTMLElement;
  fireEvent.pointerDown(timeline, { pointerId, pointerType: 'touch', clientX: 220, clientY: 300 });
  fireEvent.pointerUp(timeline, { pointerId, pointerType: 'touch', clientX: 220 + dx, clientY: 300 });
}

/** 指定した日数ぶんずらした日 */
function shiftDay(from: Date, days: number): Date {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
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
  it('期間を記録しないボタンで作った記録は、終了時間を編集しない', async () => {
    renderTimeline();

    // 期間を記録しないボタン(ミルク)のバーに触れると、開始時間だけ編集する
    await userEvent.click(await screen.findByRole('button', { name: 'ミルク あかこ' }));
    expect(await screen.findByRole('group', { name: '開始時間' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '終了時間' })).not.toBeInTheDocument();
    // 開始時間以外(メモ)はこれまでどおり編集できる
    expect(screen.getByRole('textbox', { name: 'メモ' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'キャンセル' }));

    // 期間を記録するボタン(ねる)のバーは、これまでどおり終了時間も編集する
    await userEvent.click(await screen.findByRole('button', { name: 'ねる あかこ' }));
    expect(await screen.findByRole('group', { name: '終了時間' })).toBeInTheDocument();
  });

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

  it('表示範囲の select で 3 日表示に切り替えると 3 日ぶんを並べる', async () => {
    renderTimeline();
    // 1 日表示の読み出し範囲(選択した日の 1 週間前)から選択した日を戻す
    const selectedDay = shiftDay(readRangeStart(), 7);
    const threeStart = shiftDay(selectedDay, -2);
    await userEvent.click(screen.getByRole('combobox', { name: '表示範囲' }));
    await userEvent.click(await screen.findByRole('option', { name: '3日' }));

    // 3 日表示: 選択した日を含む直近 3 日ぶんを横に並べる
    const heads = screen.getAllByText(/^\d+\/\d+/);
    expect(heads).toHaveLength(3);
    expect(heads[0].textContent).toMatch(new RegExp(`^${format(threeStart, 'M/d')}`));
    expect(heads[2].textContent).toMatch(new RegExp(`^${format(selectedDay, 'M/d')}`));
    // 選択した日を最終日とする 3 日ぶんを読む(前後の余白は 1 週間ぶん)
    expect(readRangeStart()).toEqual(shiftDay(threeStart, -7));
  });

  it('タイムラインをスワイプすると表示範囲(1 日・3 日・1 週間)ぶん移動する', async () => {
    const { container } = renderTimeline();

    // 1 日表示: 右へスワイプで前日、左へスワイプで翌日
    const selectedDay = shiftDay(readRangeStart(), 7);
    swipe(container, SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(shiftDay(selectedDay, -1 - 7));
    swipe(container, -SWIPE_MIN_DX);
    swipe(container, -SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(shiftDay(selectedDay, 1 - 7));

    // 3 日表示: 3 日ぶん動く
    await userEvent.click(screen.getByRole('combobox', { name: '表示範囲' }));
    await userEvent.click(await screen.findByRole('option', { name: '3日' }));
    const threeReadFrom = readRangeStart();
    swipe(container, -SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(shiftDay(threeReadFrom, 3));
    swipe(container, SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(threeReadFrom);

    // 1 週間表示: 週単位で動く
    await userEvent.click(screen.getByRole('combobox', { name: '表示範囲' }));
    await userEvent.click(await screen.findByRole('option', { name: '1週間' }));
    const weekReadFrom = readRangeStart();
    // 1 週間表示の最後の列は選択した日(読み出し範囲の終点から 1 週間ぶん戻る)
    const lastDay = shiftDay(weekReadFrom, 13);
    const heads = () => screen.getAllByText(/^\d+\/\d+/);
    expect(heads()[6].textContent).toMatch(new RegExp(`^${format(lastDay, 'M/d')}`));

    swipe(container, -SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(shiftDay(weekReadFrom, 7));
    expect(heads()[6].textContent).toMatch(new RegExp(`^${format(shiftDay(lastDay, 7), 'M/d')}`));

    swipe(container, SWIPE_MIN_DX);
    expect(readRangeStart()).toEqual(weekReadFrom);
    expect(heads()[6].textContent).toMatch(new RegExp(`^${format(lastDay, 'M/d')}`));
  });
});
