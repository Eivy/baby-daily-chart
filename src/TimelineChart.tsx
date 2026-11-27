import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  layoutHappens,
  timelineRange,
  timelineTicks,
  MIN_TRACK_HEIGHT,
} from './timelineLayout';
import './TimelineChart.css';

interface Props {
  happens: Happen[];
  date: Date;
  /** バーに触れたときに編集を開く */
  onSelect: (happen: Happen) => void;
  /** トラックの高さ(px)。省略すると画面の残り高さを実測する(テストでは固定できる) */
  height?: number;
}

/** 記録中を示す線を描き直す間隔 */
const REFRESH_MS = 30 * 1000;

/** 赤ちゃんごとに色を決める(名前からだけ決めるので並び順や更新で変わらない) */
function colorFor(name: string): { backgroundColor: string; borderColor: string; color: string } {
  let hash = 0;
  for (const c of name) {
    hash = (hash * 31 + c.codePointAt(0)!) | 0;
  }
  const hue = Math.abs(hash) % 360;
  return {
    backgroundColor: `hsl(${hue} 55% 88%)`,
    borderColor: `hsl(${hue} 45% 60%)`,
    color: `hsl(${hue} 60% 25%)`,
  };
}

function describe(happen: Happen, now: Date): string {
  const end = happen.End === '-' ? `〜${format(now, 'HH:mm')}(進行中)` : format(happen.End, 'HH:mm');
  return `${happen.Baby} ${happen.Label} ${format(happen.Start, 'HH:mm')}〜${end}${happen.Memo ? `\n${happen.Memo}` : ''}`;
}

const TimelineChart: React.FC<Props> = ({ happens, date, onSelect, height }) => {
  const [now, setNow] = useState(() => new Date());
  const trackRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState(0);

  useEffect(() => {
    // 進行中の記録のバーを伸ばし続けるために定期的に描き直す
    const timer = setInterval(() => setNow(new Date()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  useLayoutEffect(() => {
    // 画面の残り高さを実測して、縦の目盛りをそこへ引き伸ばす
    const track = trackRef.current;
    if (!track) {
      return;
    }
    const measure = () => setMeasured(track.clientHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      // ResizeObserver を持たない環境(jsdom など)ではリサイズだけ追う
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);

  const trackHeight = Math.max(height ?? measured, MIN_TRACK_HEIGHT);
  const range = useMemo(() => timelineRange(happens, date, now), [happens, date, now]);
  const bars = useMemo(() => layoutHappens(happens, range, now, trackHeight), [happens, range, now, trackHeight]);
  const ticks = useMemo(() => timelineTicks(range), [range]);
  const spanMs = range.to.getTime() - range.from.getTime();
  const today = date.toDateString() === now.toDateString() && spanMs > 0;
  const nowTop = today ? Math.min(Math.max((now.getTime() - range.from.getTime()) / spanMs, 0), 1) : 0;

  return (
    <div className="timeline">
      <div className="timeline-hours">
        {ticks.map((tick) => (
          <span key={tick.time.getTime()} className="timeline-hour" style={{ top: `${tick.top * 100}%` }}>
            {format(tick.time, 'HH:mm')}
          </span>
        ))}
      </div>
      <div className="timeline-track" ref={trackRef}>
        {ticks.map((tick) => (
          <div key={tick.time.getTime()} className="timeline-tick" style={{ top: `${tick.top * 100}%` }} />
        ))}
        {today && <div className="timeline-now" style={{ top: `${nowTop * 100}%` }} />}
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
              ...colorFor(bar.happen.Baby),
            }}
            title={describe(bar.happen, now)}
            onClick={() => onSelect(bar.happen)}
          >
            <span className="timeline-bar-title">{`${bar.happen.Label} ${bar.happen.Baby}`}</span>
            {bar.running && <span className="timeline-bar-state">進行中</span>}
            {bar.happen.Memo && <span className="timeline-bar-memo">{bar.happen.Memo}</span>}
          </button>
        ))}
      </div>
    </div>
  );
};

export default TimelineChart;
