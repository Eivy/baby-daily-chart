import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnyAction, combineReducers, legacy_createStore, Reducer } from 'redux';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDoc, updateDoc } from 'firebase/firestore';
import Config from './Config';
import { BABY_COLORS } from './babyColors';
import { reducer, State } from './states';

vi.mock('./firebase', () => ({
  auth: () => ({}),
  db: () => ({}),
}));

/** すでに色を持っている赤ちゃん(あか・だいだい)。Color を持たない赤ちゃんも交える */
const { seedBabies, snapshotOfDocs, snapshotOfData } = vi.hoisted(() => ({
  seedBabies: [
    { ID: 'baby-1', Name: 'あかこ', Color: '#d32f2f' },
    { ID: 'baby-2', Name: 'もうこ', Color: '#ef6c00' },
    { ID: 'baby-3', Name: 'みつこ' },
  ],
  snapshotOfDocs: (docs: Record<string, unknown>[]) => ({
    docChanges: () => [],
    forEach: (fn: (v: { id: string; data: () => unknown }) => void) => {
      docs.forEach((d) => fn({ id: String(d.ID), data: () => d }));
    },
  }),
  snapshotOfData: (data: unknown) => ({ data: () => data }),
}));

// 設定画面が読む Firestore を、決め打ちのデータを返す偽物に置き換える
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(() => Promise.resolve()),
  collection: vi.fn((...args: unknown[]) => ({ path: args.join('/') })),
  deleteDoc: vi.fn(),
  doc: vi.fn((...args: unknown[]) => ({ path: args.join('/') })),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
  onSnapshot: vi.fn((target: { path?: string }, callback: (snapshot: unknown) => void) => {
    const path = target?.path ?? '';
    if (path.endsWith('/baby')) callback(snapshotOfDocs(seedBabies));
    if (path.endsWith('/button')) callback(snapshotOfDocs([]));
    if (path.endsWith('/permitted')) callback(snapshotOfData({ users: [] }));
    if (path.endsWith('/PhysBtn')) callback(snapshotOfData(undefined));
    return () => { };
  }),
  query: vi.fn(() => ({})),
  setDoc: vi.fn(() => Promise.resolve()),
  updateDoc: vi.fn(() => Promise.resolve()),
  where: vi.fn(),
  writeBatch: vi.fn(),
}));

function renderConfig() {
  // アプリの単一ストアを使うとテスト間で状態が漏れるので毎回作り直す
  const babyReducer: Reducer<State, AnyAction> = (state, action) => reducer(state, action);
  const store = legacy_createStore(combineReducers({ baby: babyReducer }));
  return render(
    <Provider store={store}>
      <Config />
    </Provider>
  );
}

/** 保存しようとした赤ちゃんの文書(path でどれかわかる) */
function updatedDocPath(index: number): string {
  return (vi.mocked(updateDoc).mock.calls[index][0] as { path: string }).path;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => { });
});

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

describe('Config', () => {
  it('赤ちゃんを追加するとき、兄弟が使っていない色がセットされる', async () => {
    renderConfig();
    // 購読した赤ちゃんの色が設定画面に見えている
    expect(screen.getByRole('combobox', { name: 'あかこの色' })).toHaveValue('#d32f2f');

    await userEvent.type(screen.getByLabelText('赤ちゃんの名前'), 'よんこ');
    await userEvent.click(screen.getByRole('button', { name: '赤ちゃんを追加' }));

    await waitFor(() => expect(vi.mocked(addDoc)).toHaveBeenCalled());
    const baby = vi.mocked(addDoc).mock.calls[0][1] as { Name: string; Color: string };
    expect(baby.Name).toBe('よんこ');
    // あか・だいだいを使っていて、きいろはまだ誰も使っていない
    expect(baby.Color).toBe(BABY_COLORS[2].Color);
  });

  it('赤ちゃんの色を変えるとその赤ちゃんの文書に保存される', async () => {
    renderConfig();

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'あかこの色' }), '#2e7d32');

    await waitFor(() => expect(vi.mocked(updateDoc)).toHaveBeenCalled());
    expect(updatedDocPath(0)).toContain('/baby/baby-1');
    expect(vi.mocked(updateDoc).mock.calls[0][1]).toEqual({ Color: '#2e7d32' });
  });

  it('赤ちゃんごとに選んだ色見本を出す(色が無い赤ちゃんも色付きで見せる)', () => {
    const { container } = renderConfig();

    const swatches = Array.from(container.querySelectorAll('.baby-color')) as HTMLElement[];
    const [akako, mouko, itsuko] = swatches.map((s) => s.style.backgroundColor);
    // 指定した色は見本にそのまま使う(light/dark に関らず同じ色)
    expect(akako).toBe('rgb(211, 47, 47)');
    expect(mouko).toBe('rgb(239, 108, 0)');
    // Color を持たない赤ちゃんも、名前から決める色で見分ける
    expect(itsuko).toMatch(/^rgb\(/);
    expect(itsuko).not.toBe(akako);
    expect(itsuko).not.toBe(mouko);

    // 色の select は指定した色を選ぶ。色が無い赤ちゃんは「自動(名前から)」から始められる
    expect(screen.getByRole('combobox', { name: 'みつこの色' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'あかこの色' })).toHaveValue('#d32f2f');
  });
});
