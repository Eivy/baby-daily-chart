import { describe, expect, it } from 'vitest';
import {
  layoutHappens,
  timelineDays,
  timelineRange,
  timelineTicks,
  timelineWindow,
  type Tick,
  type TimelineRange,
  MIN_BAR_HEIGHT,
  TICK_HOURS,
  THREE_DAYS,
  WEEK_DAYS,
} from './timelineLayout';

const HOUR_MS = 60 * 60 * 1000;
const DAY = new Date(2026, 4, 10);
/** テストではトラックの高さを固定して計算だけを見る(実機では画面の残り高さを使う) */
const TRACK_HEIGHT = 960;

function at(hour: number, minute = 0, day: Date = DAY): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
}

function happen(id: string, start: Date, end: Date | '-'): Happen {
  return { ID: id, Baby: 'あかこ', Label: 'ねる', Memo: '', Start: start, End: end };
}

/** 一日全体(24 時間)をトラックいっぱいに使ったレイアウト */
function layoutOf(happens: Happen[], now: Date, trackHeight = TRACK_HEIGHT) {
  const range: TimelineRange = { from: at(0), to: new Date(2026, 4, 11) };
  return layoutHappens(happens, range, now, trackHeight);
}

describe('timelineWindow', () => {
  /** 範囲が含む日数 */
  const daysIn = (range: TimelineRange) => (range.to.getTime() - range.from.getTime()) / (24 * HOUR_MS);

  it('1 日表示は当日だけ、3 日と 1 週間表示は選択した日を最終日としてその日ぶん使う', () => {
    expect(timelineWindow('day', DAY)).toEqual({ from: at(0), to: new Date(2026, 4, 11) });

    const three = timelineWindow('3days', DAY);
    expect(three.from).toEqual(new Date(2026, 4, 8));
    expect(three.to).toEqual(new Date(2026, 4, 11));
    expect(daysIn(three)).toBe(THREE_DAYS);

    const week = timelineWindow('week', DAY);
    expect(week.from).toEqual(new Date(2026, 4, 4));
    expect(week.to).toEqual(new Date(2026, 4, 11));
    expect(daysIn(week)).toBe(WEEK_DAYS);
  });
});

describe('timelineRange', () => {
  it('イベントがない日は一日全体を表示する', () => {
    const range = timelineRange([], DAY, at(9, 0, new Date(2026, 4, 20)));
    expect(range.from).toEqual(at(0));
    expect(range.to).toEqual(new Date(2026, 4, 11));
  });

  it('イベントを TICK_HOURS 時間刻みの境界に含める', () => {
    const happens = [happen('1', at(7, 10), at(8, 50))];
    const range = timelineRange(happens, DAY, at(9, 0, new Date(2026, 4, 20)));
    expect(range.from).toEqual(at(3));
    expect(range.to).toEqual(at(12));
  });

  it('当日を表示しているときは現在時刻を含める', () => {
    const happens = [happen('1', at(7), at(8))];
    const range = timelineRange(happens, DAY, at(17, 30));
    expect(range.from.getHours()).toBe(6);
    expect(range.to.getHours()).toBe(18);
  });

  it('範囲の広さは目盛りの整数倍を保ったまま下限まで広げる', () => {
    const happens = [happen('1', at(10), at(10, 30))];
    const range = timelineRange(happens, DAY, at(9, 0, new Date(2026, 4, 20)));
    const hours = (range.to.getTime() - range.from.getTime()) / HOUR_MS;
    expect(hours % TICK_HOURS).toBe(0);
    expect(hours).toBeGreaterThanOrEqual(6);
    expect(range.from.getTime()).toBeGreaterThanOrEqual(at(0).getTime());
    expect(range.to.getTime()).toBeLessThanOrEqual(new Date(2026, 4, 11).getTime());
  });
});

describe('timelineDays', () => {
  /** 1 週間表示で見ている当日(5/10)より後ろの日が「今日」 */
  const now = at(9, 0, new Date(2026, 4, 20));

  it('選択した日を含む 7 日ぶんを日付順に並べ、各列は当日 0 時〜翌 0 時を使う', () => {
    const days = timelineDays([], DAY, now, 'week');
    expect(days.map((d) => d.date.getDate())).toEqual([4, 5, 6, 7, 8, 9, 10]);
    days.forEach((d) => {
      expect(d.range.from).toEqual(d.date);
      expect(d.range.to.getTime() - d.range.from.getTime()).toBe(24 * HOUR_MS);
    });
  });

  it('3 日表示は選択した日を含む 3 日ぶんを同じ形で並べる', () => {
    const days = timelineDays([], DAY, at(11), '3days');
    expect(days.map((d) => d.date.getDate())).toEqual([8, 9, 10]);
    expect(days.map((d) => d.today)).toEqual([false, false, true]);
    days.forEach((d) => {
      expect(d.range.from).toEqual(d.date);
      expect(d.range.to.getTime() - d.range.from.getTime()).toBe(24 * HOUR_MS);
    });
  });

  it('記録はその日が関わる列にだけ現れる', () => {
    const days = timelineDays([happen('1', at(10, 0, new Date(2026, 4, 6)), at(11, 0, new Date(2026, 4, 6)))], DAY, now, 'week');
    expect(days.map((d) => d.happens.length)).toEqual([0, 0, 1, 0, 0, 0, 0]);
  });

  it('日をまたぐ記録はまたがる各列に現れる', () => {
    const days = timelineDays([happen('1', at(22, 0, new Date(2026, 4, 6)), at(3, 0, new Date(2026, 4, 7)))], DAY, now, 'week');
    expect(days.map((d) => d.happens.length)).toEqual([0, 0, 1, 1, 0, 0, 0]);
    const three = timelineDays([happen('1', at(22, 0, new Date(2026, 4, 8)), at(3, 0, new Date(2026, 4, 9)))], DAY, now, '3days');
    expect(three.map((d) => d.happens.length)).toEqual([1, 1, 0]);
  });

  it('終了していない記録は開始から今日までの列に現れる', () => {
    const days = timelineDays([happen('1', at(22, 0, new Date(2026, 4, 9)), '-')], DAY, at(11), 'week');
    expect(days.map((d) => d.happens.length)).toEqual([0, 0, 0, 0, 0, 1, 1]);
  });

  it('現在時刻を含む列にだけ「今」の印をつける', () => {
    expect(timelineDays([], DAY, at(11), 'week').map((d) => d.today)).toEqual([false, false, false, false, false, false, true]);
    expect(timelineDays([], DAY, now, 'week').some((d) => d.today)).toBe(false);
  });
});

describe('layoutHappens', () => {
  it('トラックいっぱいに使って高さを経過時間に比例させる', () => {
    const bars = layoutOf([happen('1', at(9), at(11))], at(23));
    expect(bars[0].top).toBe(9 * (TRACK_HEIGHT / 24));
    expect(bars[0].height).toBe(2 * (TRACK_HEIGHT / 24));
    expect(bars[0].left).toBe(0);
    expect(bars[0].width).toBe(1);
  });

  it('トラックが長いほどバーも長くなる', () => {
    const happens = [happen('1', at(9), at(11))];
    const tall = layoutOf(happens, at(23), TRACK_HEIGHT);
    const short = layoutOf(happens, at(23), TRACK_HEIGHT / 2);
    expect(tall[0].height).toBe(2 * short[0].height);
  });

  it('短い記録も触れる高さを確保する', () => {
    const bars = layoutOf([happen('1', at(9), at(9, 5))], at(23));
    expect(bars[0].height).toBe(MIN_BAR_HEIGHT);
  });

  it('終了していない記録は現在時刻まで伸びる', () => {
    const bars = layoutOf([happen('1', at(9), '-')], at(11));
    expect(bars[0].running).toBe(true);
    expect(bars[0].height).toBe(2 * (TRACK_HEIGHT / 24));
  });

  it('前日から続く記録は当日の開始で切り詰める', () => {
    const bars = layoutOf([happen('1', at(22, 0, new Date(2026, 4, 9)), at(3))], at(23));
    expect(bars[0].top).toBe(0);
    expect(bars[0].height).toBe(3 * (TRACK_HEIGHT / 24));
  });

  it('重ならない記録は全幅を使う', () => {
    const bars = layoutOf([happen('1', at(1), at(2)), happen('2', at(5), at(6))], at(23));
    bars.forEach((bar) => {
      expect(bar.left).toBe(0);
      expect(bar.width).toBe(1);
    });
  });

  it('重なる記録は左右に分割される', () => {
    const bars = layoutOf([happen('1', at(9), at(11)), happen('2', at(10), at(12))], at(23));
    expect(bars.map((bar) => bar.left).sort()).toEqual([0, 0.5]);
    expect(bars.map((bar) => bar.width)).toEqual([0.5, 0.5]);
    // 列が違うので横に並ぶ(同じ高さを占有しない)
    const [a, b] = bars;
    expect(a.left + a.width <= b.left || b.left + b.width <= a.left).toBe(true);
  });

  it('トラックから飛び出すバーを作らない', () => {
    const bars = layoutOf([happen('1', at(23, 50), new Date(2026, 4, 11, 1))], at(23, 55));
    expect(bars[0].top + bars[0].height).toBeLessThanOrEqual(TRACK_HEIGHT);
  });

  it('高さがないトラックではバーを作らない', () => {
    expect(layoutOf([happen('1', at(9), at(11))], at(23), 0)).toEqual([]);
  });
});

describe('timelineTicks', () => {
  it('TICK_HOURS 時間刻みでトラックいっぱいに目盛りを打つ', () => {
    const ticks = timelineTicks({ from: at(0), to: new Date(2026, 4, 11) });
    const hours = (t: Tick) => Math.round((t.time.getTime() - at(0).getTime()) / HOUR_MS);
    expect(ticks.map(hours)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24]);
    // top はトラック高さの 0〜1
    expect(ticks.map((t) => t.top)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => h / 24));
  });

  it('範囲より前の目盛りは作らない', () => {
    const ticks = timelineTicks({ from: at(6), to: at(12) });
    expect(ticks.map((t) => t.time.getHours())).toEqual([6, 9, 12]);
    expect(ticks.map((t) => t.top)).toEqual([0, 0.5, 1]);
  });
});
