import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import TimelineChart from './TimelineChart';
import { MIN_BAR_HEIGHT } from './timelineLayout';

const DAY = new Date(2026, 4, 10);
/** 実測の代わりに使うトラックの高さ(画面の残り高さを模する) */
const TRACK_HEIGHT = 960;

function at(hour: number, minute = 0): Date {
  return new Date(DAY.getFullYear(), DAY.getMonth(), DAY.getDate(), hour, minute);
}

afterEach(() => {
  // Vitest の globals が無効なので Testing Library の自動掃除は行われない
  cleanup();
});

describe('TimelineChart', () => {
  it('記録をトラックいっぱいの縦のバーとして並べ、時刻の目盛りを表示する', () => {
    // 9:00〜15:00(6 時間)が範囲になり、TRACK_HEIGHT まで引き伸ばされる
    const happens: Happen[] = [
      { ID: '1', Baby: 'あかこ', Label: 'ねる', Memo: '', Start: at(9), End: at(11) },
      { ID: '2', Baby: 'あかこ', Label: '飲む', Memo: '', Start: at(12), End: at(12, 10) },
    ];
    render(<TimelineChart happens={happens} date={DAY} height={TRACK_HEIGHT} onSelect={() => undefined} />);

    const sleep = screen.getByRole('button', { name: /ねる/ });
    const drink = screen.getByRole('button', { name: /飲む/ });
    // 開始時刻が下にあるほど下に配置される
    expect(parseFloat(sleep.style.top)).toBe(0);
    expect(parseFloat(drink.style.top)).toBeGreaterThan(parseFloat(sleep.style.top));
    expect(sleep.style.height).toBe(`${(2 / 6) * TRACK_HEIGHT}px`);
    expect(drink.style.height).toBe(`${MIN_BAR_HEIGHT}px`);
    expect(screen.getByText('09:00')).toBeInTheDocument();
    expect(screen.getByText('15:00')).toBeInTheDocument();
  });

  it('バーに触れると選択される', async () => {
    const happen: Happen = { ID: '1', Baby: 'あかこ', Label: 'ねる', Memo: '', Start: at(9), End: at(11) };
    const selected: Happen[] = [];
    render(<TimelineChart happens={[happen]} date={DAY} height={TRACK_HEIGHT} onSelect={(h) => selected.push(h)} />);

    await userEvent.click(screen.getByRole('button', { name: /ねる/ }));

    expect(selected).toHaveLength(1);
    expect(selected[0].ID).toBe('1');
  });

  it('メモと進行中を表示する', () => {
    const happens: Happen[] = [
      { ID: '1', Baby: 'あかこ', Label: 'ねる', Memo: '昼寝', Start: at(9), End: '-' },
    ];
    render(<TimelineChart happens={happens} date={DAY} height={TRACK_HEIGHT} onSelect={() => undefined} />);

    expect(screen.getByText('昼寝')).toBeInTheDocument();
    expect(screen.getByText('進行中')).toBeInTheDocument();
  });
});
