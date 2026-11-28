/**
 * 縦タイムライン(時刻が上から下へ流れる)のレイアウト計算。
 * 表示は TimelineChart が担当し、ここでは座標の計算だけを行う。
 * 縦の長さは画面の残り高さ(トラックの高さ)に合わせて引き伸ばす。
 */

/** 触れる対象として確保するバーの最小の高さ(px) */
export const MIN_BAR_HEIGHT = 28;

/** トラックとして確保する最小の高さ(px)。これより残り高さがない場合は画面がスクロールする */
export const MIN_TRACK_HEIGHT = 240;

/** 時刻の目盛りを打つ間隔(時間) */
export const TICK_HOURS = 3;

/** 表示する範囲の広さ: 選択した 1 日 / その日を最終日とする 3 日 / その日を最終日とする 1 週間 */
export type TimelineSpan = 'day' | '3days' | 'week';

/** 3 日表示が含む日数 */
export const THREE_DAYS = 3;

/** 1 週間表示が含む日数 */
export const WEEK_DAYS = 7;

/** 表示範囲の広さが含む日数(1 日表示は 1 日、3 日と 1 週間表示は選択した日を最終日とする) */
export const SPAN_DAYS: Record<TimelineSpan, number> = {
  day: 1,
  '3days': THREE_DAYS,
  week: WEEK_DAYS,
};

/** 表示時間帯として確保する最小の広さ(時間)。短すぎるとバーが極端に拡大する。 */
const MIN_SPAN_HOURS = 6;

const HOUR_MS = 60 * 60 * 1000;

export interface TimelineRange {
  from: Date;
  to: Date;
}

export interface PlacedHappen {
  happen: Happen;
  /** トラックの上限からの距離(px) */
  top: number;
  height: number;
  /** 重なりを避けるための横の位置(トラック幅の 0〜1) */
  left: number;
  width: number;
  /** 終了していない(進行中の)記録かどうか */
  running: boolean;
}

export interface Tick {
  time: Date;
  /** トラックの上限からの距離(トラック高さの 0〜1) */
  top: number;
}

export interface TimelineDay {
  /** 当日の 0 時 */
  date: Date;
  /** 当日 0 時〜翌 0 時。1 日表示と同じ広さを使い、日ごとに高さを比べられるようにする */
  range: TimelineRange;
  /** その日にまたがる記録(前日から続く記録はその日の開始で切り詰める) */
  happens: Happen[];
  /** 現在時刻がこの日に含まれるか(「今」の線を描く列) */
  today: boolean;
}

/**
 * 選択した日から表示範囲の基準となる時間帯を求める。
 * 1 日表示は当日だけ、3 日と 1 週間表示は選択した日を最終日として過去 SPAN_DAYS 日ぶん(選択した日を含む)。
 * Timeline が Firestore から読み出す範囲としても使う。
 */
export function timelineWindow(span: TimelineSpan, date: Date): TimelineRange {
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (offset: number) => new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + offset);
  return {
    from: day(1 - SPAN_DAYS[span]),
    to: day(1),
  };
}

/**
 * 複数日表示の列を求める(選択した日を含む直近 SPAN_DAYS 日ぶんを左から右へ日付順)。
 * 各列は当日 0 時〜翌 0 時の同じ広さを使うので、列の高さ=24 時間として日ごとに比較できる。
 * 日またぎの記録はまたがる各列にそれぞれ現れ、列の境界で切り詰める。
 */
export function timelineDays(happens: Happen[], date: Date, now: Date, span: TimelineSpan): TimelineDay[] {
  const view = timelineWindow(span, date);
  const dayStart = view.from;
  const days: TimelineDay[] = [];
  for (let offset = 0; offset < SPAN_DAYS[span]; offset++) {
    const from = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + offset);
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
    const range: TimelineRange = { from, to };
    days.push({
      date: from,
      range,
      happens: happens.filter((happen) => happen.Start < to && (happen.End === '-' || happen.End > from)),
      today: now.getTime() >= from.getTime() && now.getTime() < to.getTime(),
    });
  }
  return days;
}

/**
 * 1 日表示で表示する時間帯を求める。
 * 当日(当日 0 時〜翌 0 時)の中でイベントと「今」をすべて含む範囲を、
 * TICK_HOURS 時間刻みの境界へ外側へ丸める(MIN_SPAN_HOURS より狭い場合は広げる)。
 * イベントがない日は一日全体を返す。
 */
export function timelineRange(happens: Happen[], date: Date, now: Date): TimelineRange {
  const view = timelineWindow('day', date);
  const dayStartMs = view.from.getTime();
  const dayEndMs = view.to.getTime();
  const clamp = (time: number) => Math.min(Math.max(time, dayStartMs), dayEndMs);

  const points: number[] = [];
  // 当日を表示しているときは「今」も含める(進行中のバーが伸びるため)
  if (now.getTime() >= dayStartMs && now.getTime() < dayEndMs) {
    points.push(now.getTime());
  }
  happens.forEach((happen) => {
    points.push(happen.Start.getTime());
    points.push(happen.End === '-' ? now.getTime() : happen.End.getTime());
  });
  if (points.length === 0) {
    return { from: view.from, to: view.to };
  }

  const stepMs = TICK_HOURS * HOUR_MS;
  let fromMs = clamp(Math.min(...points));
  let toMs = clamp(Math.max(...points));
  fromMs = dayStartMs + Math.floor((fromMs - dayStartMs) / stepMs) * stepMs;
  toMs = dayStartMs + Math.ceil((toMs - dayStartMs) / stepMs) * stepMs;
  while (toMs - fromMs < MIN_SPAN_HOURS * HOUR_MS) {
    const nextFrom = Math.max(dayStartMs, fromMs - stepMs);
    const nextTo = Math.min(dayEndMs, toMs + stepMs);
    // 表示範囲全体を使っても下限に届かない(あり得ないが)場合は打ち切る
    if (nextFrom === fromMs && nextTo === toMs) {
      break;
    }
    fromMs = nextFrom;
    toMs = nextTo;
  }

  return { from: new Date(fromMs), to: new Date(toMs) };
}

/**
 * 記録を縦のトラック上のバーに変換する。
 * トラック全体を time に按比例で使うので、trackHeight(画面の残り高さ)越长いバー越长くなる。
 * ただし触れる広さとして MIN_BAR_HEIGHT は確保する。
 * 時間的に重なる記録は同じ幅を分割して左右に並べ、バー同士が重ならないようにする。
 */
export function layoutHappens(happens: Happen[], range: TimelineRange, now: Date, trackHeight: number): PlacedHappen[] {
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();
  const spanMs = toMs - fromMs;
  if (spanMs <= 0 || trackHeight <= 0) {
    return [];
  }

  interface Item {
    bar: PlacedHappen;
    /** 重なり判定に使う下端(px) */
    bottom: number;
    column: number;
  }

  const at = (time: number) => ((Math.min(Math.max(time, fromMs), toMs) - fromMs) / spanMs) * trackHeight;

  const items: Item[] = happens.map((happen) => {
    const running = happen.End === '-';
    const startPx = at(happen.Start.getTime());
    const endPx = happen.End === '-' ? at(now.getTime()) : at(Math.max(happen.End.getTime(), happen.Start.getTime()));
    const barHeight = Math.min(Math.max(endPx - startPx, MIN_BAR_HEIGHT), trackHeight);
    // 最小の高さを確保するために下に押し出しても、トラックから飛び出さない
    const top = Math.min(Math.max(startPx, 0), trackHeight - barHeight);
    return {
      bar: { happen, top, height: barHeight, left: 0, width: 1, running },
      bottom: top + barHeight,
      column: 0,
    };
  });

  // 上から順に、長いバーから左の列へ詰めていく
  items.sort((i, j) => i.bar.top - j.bar.top || j.bar.height - i.bar.height);

  const place = (cluster: Item[]) => {
    const columnBottoms: number[] = [];
    cluster.forEach((item) => {
      let column = columnBottoms.findIndex((bottom) => item.bar.top >= bottom);
      if (column < 0) {
        column = columnBottoms.length;
      }
      columnBottoms[column] = item.bottom;
      item.column = column;
    });
    const columns = columnBottoms.length;
    cluster.forEach((item) => {
      item.bar.left = item.column / columns;
      item.bar.width = 1 / columns;
    });
  };

  // 重なりのつながり(クラスター)ごとに列を割り当てる
  let cluster: Item[] = [];
  let clusterBottom = 0;
  items.forEach((item) => {
    if (cluster.length > 0 && item.bar.top >= clusterBottom) {
      place(cluster);
      cluster = [];
      clusterBottom = 0;
    }
    cluster.push(item);
    clusterBottom = Math.max(clusterBottom, item.bottom);
  });
  if (cluster.length > 0) {
    place(cluster);
  }

  return items.map((item) => item.bar);
}

/** 当日の 0 時を基準に TICK_HOURS 時間刻みで打つ目盛り(top はトラック高さの 0〜1) */
export function timelineTicks(range: TimelineRange): Tick[] {
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();
  const spanMs = toMs - fromMs;
  if (spanMs <= 0) {
    return [];
  }
  const ticks: Tick[] = [];
  const base = new Date(fromMs);
  base.setHours(0, 0, 0, 0);
  for (let ms = base.getTime(); ms <= toMs; ms += TICK_HOURS * HOUR_MS) {
    if (ms >= fromMs) {
      ticks.push({ time: new Date(ms), top: (ms - fromMs) / spanMs });
    }
  }
  return ticks;
}
