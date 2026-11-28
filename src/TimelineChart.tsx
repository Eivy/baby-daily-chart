import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import {
  layoutHappens,
  timelineDays,
  timelineRange,
  timelineTicks,
  MIN_TRACK_HEIGHT,
  type TimelineDay,
  type TimelineSpan,
} from './timelineLayout';
import { swipeDirection, swipeOffset, type SwipeDirection } from './swipe';
import './TimelineChart.css';

interface Props {
  happens: Happen[];
  date: Date;
  /** 表示範囲の広さ(1 日 / 3 日 / 1 週間)。3 日と 1 週間表示は日を横に並べる */
  span?: TimelineSpan;
  /** バーに触れたときに編集を開く */
  onSelect: (happen: Happen) => void;
  /** タイムラインを左右へスワイプしたとき(前の/次の表示範囲へ移動する) */
  onSwipe?: (direction: SwipeDirection) => void;
  /** トラックの高さ(px)。省略すると画面の残り高さを実測する(テストでは固定できる) */
  height?: number;
}

/** 記録中を示す線を描き直す間隔 */
const REFRESH_MS = 30 * 1000;

/** 赤ちゃんごとに色を決める(名前からだけ決めるので並び順や更新で変わらない)。
    明るさは light / dark で変わるため、色相だけ CSS に渡す(色を TimelineChart.css と index.css で決める) */
function hueFor(name: string): number {
  let hash = 0;
  for (const c of name) {
    hash = (hash * 31 + c.codePointAt(0)!) | 0;
  }
  return Math.abs(hash) % 360;
}

/** 記録バーに色相を渡す(bar-hue を CSS 変数として TimelineChart.css が受け取る) */
function barColor(baby: string): React.CSSProperties {
  return { '--bar-hue': hueFor(baby) } as React.CSSProperties;
}

/** 複数日表示では日付も含めて出す(列の境界で切り詰めたバーの元になった時刻を見る) */
function timeFormat(span: TimelineSpan): string {
  return span === 'day' ? 'HH:mm' : 'M/d HH:mm';
}

function describe(happen: Happen, now: Date, span: TimelineSpan): string {
  const fmt = timeFormat(span);
  const end = happen.End === '-' ? `〜${format(now, fmt)}(進行中)` : format(happen.End, fmt);
  return `${happen.Baby} ${happen.Label} ${format(happen.Start, fmt)}〜${end}${happen.Memo ? `\n${happen.Memo}` : ''}`;
}

/** 複数日表示の列見出し */
function dayLabel(day: Date): string {
  return format(day, 'M/d EEE', { locale: ja });
}

const TimelineChart: React.FC<Props> = ({ happens, date, span = 'day', onSelect, onSwipe, height }) => {
  const [now, setNow] = useState(() => new Date());
  const hoursRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);
  /** スワイプを追う: 触れた位置と、スワイプで終わったジェスチャのクリックを無視する印 */
  const touched = useRef<{ id: number; x: number; y: number } | null>(null);
  const swiped = useRef(false);
  /** 触れているあいだ、指に追従させて横にずらす量(px)。触れていなければ null */
  const [dragDx, setDragDx] = useState<number | null>(null);
  /** 直近のスワイプの方向と回数。回数を key にするので、要素を作り直したときだけ滑り込みが走る(同じ方向の連続スワイプでも動く) */
  const [slide, setSlide] = useState<{ seq: number; direction: SwipeDirection } | null>(null);
  const slideKey = slide ? slide.seq : 0;

  useEffect(() => {
    // 進行中の記録のバーを伸ばし続けるために定期的に描き直す
    const timer = setInterval(() => setNow(new Date()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  useLayoutEffect(() => {
    // 画面の残り高さを実測して、縦の目盛りをそこへ引き伸ばす
    // (時刻の目盛り欄はトラックと同じ高さになるので、そこを測れば 1 日表示でも複数日表示でも使える)
    // スワイプで全体を置き換えるたびに、新しい目盛り欄を観測し直す
    const hours = hoursRef.current;
    if (!hours) {
      return;
    }
    const measure = () => setMeasured(hours.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      // ResizeObserver を持たない環境(jsdom など)ではリサイズだけ追う
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(hours);
    return () => observer.disconnect();
  }, [slideKey]);

  const trackHeight = Math.max(height ?? measured, MIN_TRACK_HEIGHT);
  // 1 日表示はイベントに合わせてズームした 1 本、3 日と 1 週間表示は各日 24 時間の列を日付順に並べる
  const columns = useMemo(() => {
    const days: TimelineDay[] = span === 'day' ? [dayColumn(happens, date, now)] : timelineDays(happens, date, now, span);
    return days.map((day) => ({ day, bars: layoutHappens(day.happens, day.range, now, trackHeight) }));
  }, [happens, date, now, span, trackHeight]);
  const ticks = useMemo(() => timelineTicks(columns[0].day.range), [columns]);
  const isMultiDay = span !== 'day';

  // 触れてから横に動かす = 前の/次の表示範囲へ移動するスワイプ。バーを選択する操作と区別する
  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    touched.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    swiped.current = false;
    // 触れたところから指に追従させ始める(追従中は transition を効かせない)
    setDragDx(0);
  };
  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = touched.current;
    if (!start || start.id !== event.pointerId) {
      return;
    }
    setDragDx(swipeOffset(start, { x: event.clientX, y: event.clientY }));
  };
  const pointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = touched.current;
    touched.current = null;
    setDragDx(null);
    if (!start || start.id !== event.pointerId) {
      return;
    }
    const direction = swipeDirection(start, { x: event.clientX, y: event.clientY });
    // スワイプの途中で触れていたバーのクリックが発火するため、選択しないように押さえる
    swiped.current = direction !== null;
    if (direction) {
      setSlide((prev) => ({ seq: (prev ? prev.seq : 0) + 1, direction }));
      if (onSwipe) {
        onSwipe(direction);
      }
    }
  };
  // 横スクロールなどが始まってジェスチャが打ち切られたらスワイプではない
  const pointerCancel = () => {
    touched.current = null;
    setDragDx(null);
  };
  const swallowSwipeClick = (event: React.MouseEvent) => {
    if (!swiped.current) {
      return;
    }
    swiped.current = false;
    event.preventDefault();
    event.stopPropagation();
  };
  // 触れているあいだは指に追従したずれを、スワイプが決まったあとは滑り込みを CSS 側で動かす
  const classes = ['timeline'];
  if (isMultiDay) {
    classes.push('timeline-days');
  }
  if (dragDx !== null) {
    classes.push('timeline-dragging');
  }
  if (slide) {
    classes.push('timeline-slide', `timeline-slide-${slide.direction}`);
  }

  return (
    // 横へ動かすのは .timeline。その外側の欄で横のはみ出しを切り取り、ページの横スクロールを防ぐ
    <div className="timeline-clip">
      <div
        key={slideKey}
        className={classes.join(' ')}
        style={dragDx !== null ? { transform: `translateX(${dragDx}px)` } : undefined}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerCancel}
        onClickCapture={swallowSwipeClick}
      >
        {isMultiDay && (
          <div className="timeline-days-heads">
            {/* 目盛り欄のぶんを空けて、見出しをトラックと揃える */}
            <span className="timeline-head timeline-head-hours" />
            {columns.map(({ day }) => (
              <span key={day.date.getTime()} className={`timeline-head${day.today ? ' timeline-head-today' : ''}`}>
                {dayLabel(day.date)}
              </span>
            ))}
          </div>
        )}
        <div className={isMultiDay ? 'timeline-days-body' : 'timeline-body'}>
          <div className="timeline-hours" ref={hoursRef}>
            {ticks.map((tick) => (
              <span key={tick.time.getTime()} className="timeline-hour" style={{ top: `${tick.top * 100}%` }}>
                {format(tick.time, 'HH:mm')}
              </span>
            ))}
          </div>
          {columns.map(({ day, bars }) => (
            <div key={day.date.getTime()} className="timeline-track">
              {ticks.map((tick) => (
                <div key={tick.time.getTime()} className="timeline-tick" style={{ top: `${tick.top * 100}%` }} />
              ))}
              {day.today && <div className="timeline-now" style={{ top: `${nowTop(day, now) * 100}%` }} />}
              {bars.map((bar) => (
                <button
                  type="button"
                  key={bar.happen.ID}
                  className={`timeline-bar${bar.running ? ' timeline-bar-running' : ''}`}
                  style={{
                    top: bar.top,
                    height: bar.height,
                    left: `calc(${bar.left * 100}% + 2px)`,
                    width: `calc(${bar.width * 100}% - 4px)`,
                    ...barColor(bar.happen.Baby),
                  }}
                  title={describe(bar.happen, now, span)}
                  onClick={() => onSelect(bar.happen)}
                >
                  <span className="timeline-bar-title">{`${bar.happen.Label} ${bar.happen.Baby}`}</span>
                  {bar.running && <span className="timeline-bar-state">進行中</span>}
                  {bar.happen.Memo && <span className="timeline-bar-memo">{bar.happen.Memo}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/** 1 日表示の列(イベントと「今」を含むようズームした範囲を当日ぶんの幅に使う) */
function dayColumn(happens: Happen[], date: Date, now: Date): TimelineDay {
  const range = timelineRange(happens, date, now);
  return {
    date,
    range,
    happens,
    today: now.getTime() >= range.from.getTime() && now.getTime() < range.to.getTime(),
  };
}

/** 「今」の線を描く位置(その列の範囲内に現在時刻があるときだけ使う) */
function nowTop(day: TimelineDay, now: Date): number {
  const fromMs = day.range.from.getTime();
  const toMs = day.range.to.getTime();
  if (toMs <= fromMs) {
    return 0;
  }
  return Math.min(Math.max((now.getTime() - fromMs) / (toMs - fromMs), 0), 1);
}

export default TimelineChart;
