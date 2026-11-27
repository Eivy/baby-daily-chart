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

  it('1 週間表示は 7 日ぶんを横に並べ、各列が 1 日ぶんの軸を使う', () => {
    const happens: Happen[] = [
      { ID: '1', Baby: 'あかこ', Label: 'ねる', Memo: '', Start: new Date(2026, 4, 6, 9), End: new Date(2026, 4, 6, 15) },
      { ID: '2', Baby: 'あかこ', Label: '飲む', Memo: '', Start: at(12), End: at(12, 10) },
    ];
    const { container } = render(<TimelineChart happens={happens} date={DAY} span="week" height={TRACK_HEIGHT} onSelect={() => undefined} />);

    // 列の見出しは選択した日を含む直近 7 日ぶん(左から右へ日付順)
    const heads = screen.getAllByText(/^\d+\/\d+/);
    expect(heads).toHaveLength(7);
    expect(heads[0].textContent).toMatch(/^5\/4/);
    expect(heads[6].textContent).toMatch(/^5\/10/);

    // 各列は自分の日の記録だけを使い、1 日表示と同じ広さ(24 時間を TRACK 全体)で描く
    const tracks = Array.from(container.querySelectorAll('.timeline-track'));
    expect(tracks).toHaveLength(7);
    expect(tracks.map((t) => t.querySelectorAll('.timeline-bar').length)).toEqual([0, 0, 1, 0, 0, 0, 1]);
    const sleep = tracks[2].querySelector('.timeline-bar') as HTMLElement;
    expect(parseFloat(sleep.style.height)).toBeCloseTo((6 / 24) * TRACK_HEIGHT);
    expect(tracks[2].querySelector('.timeline-bar-title')?.textContent).toBe('ねる あかこ');
    expect(tracks[6].querySelector('.timeline-bar-title')?.textContent).toBe('飲む あかこ');

    // 目盛りは列で共有する(0 時〜24 時)
    expect(container.querySelectorAll('.timeline-hour')).toHaveLength(9);
    expect(screen.getByText('12:00')).toBeInTheDocument();
    expect(tracks[0].querySelectorAll('.timeline-tick')).toHaveLength(9);
  });
});
