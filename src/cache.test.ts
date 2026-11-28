import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearIndexedDbPersistence } from 'firebase/firestore';
import { forgetPreviousAccountCache } from './cache';

vi.mock('./firebase', () => ({ db: () => ({}) }));

vi.mock('firebase/firestore', () => ({
  clearIndexedDbPersistence: vi.fn(),
}));

const LAST_UID_KEY = 'baby-daily-chart:last-uid';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('forgetPreviousAccountCache', () => {
  it('まだ誰も使っていないブラウザではキャッシュを消さない', async () => {
    await forgetPreviousAccountCache('uid-1');
    expect(clearIndexedDbPersistence).not.toHaveBeenCalled();
    expect(localStorage.getItem(LAST_UID_KEY)).toBe('uid-1');
  });

  it('同じ人が開き直したときはキャッシュを残す(オフラインで開ける)', async () => {
    await forgetPreviousAccountCache('uid-1');
    await forgetPreviousAccountCache('uid-1');
    expect(clearIndexedDbPersistence).not.toHaveBeenCalled();
  });

  it('前の人のあとに別アカウントが開いたら前の人のキャッシュを消す', async () => {
    await forgetPreviousAccountCache('uid-1');
    await forgetPreviousAccountCache('uid-2');
    expect(clearIndexedDbPersistence).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(LAST_UID_KEY)).toBe('uid-2');
  });

  it('サインアウトした人が去ったあともキャッシュを消す', async () => {
    await forgetPreviousAccountCache('uid-1');
    await forgetPreviousAccountCache(null);
    expect(clearIndexedDbPersistence).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(LAST_UID_KEY)).toBe('signed-out');
  });

  it('未サインインが続く限りこれ以上消さない', async () => {
    await forgetPreviousAccountCache('uid-1');
    await forgetPreviousAccountCache(null);
    await forgetPreviousAccountCache(null);
    expect(clearIndexedDbPersistence).toHaveBeenCalledTimes(1);
  });

  it('消去に失敗したときは控を更新しない(次の起動で再試みる)', async () => {
    await forgetPreviousAccountCache('uid-1');
    vi.mocked(clearIndexedDbPersistence).mockRejectedValue(new Error('IndexedDB が使えない'));
    vi.spyOn(console, 'error').mockImplementation(() => { });

    await forgetPreviousAccountCache('uid-2');
    expect(localStorage.getItem(LAST_UID_KEY)).toBe('uid-1');

    // 次は成功する
    vi.mocked(clearIndexedDbPersistence).mockResolvedValue(undefined);
    await forgetPreviousAccountCache('uid-2');
    expect(localStorage.getItem(LAST_UID_KEY)).toBe('uid-2');
  });
});
