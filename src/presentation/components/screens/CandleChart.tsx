'use client';

/**
 * The asset chart's drawing (TSE app_asset_prices_screen_spec.md v0.2.0, S7 Chart Construction). Own SVG: candles with volume
 * below, the bar in progress hollow, calculated bars on a hatched band and never as candles, marks for bars that were
 * repaired. Numbers here only place marks; every figure shown as text comes from the BFF's decimal strings.
 */

import React, { useEffect, useId, useRef } from 'react';
import type { BarInterval } from '@/application/dtos/marketPrices';
import { INTERVAL_MS, calculatedRuns, type Bar, type ChartLayer, type Window } from '@/application/screens/assetChart';
import { place, timeTicks, valueAt, valueTicks, type Scale } from '@/application/screens/timeChart';
import { useWidth } from './useWidth';

export const ROSE = '#4ecdc4';
export const FELL = '#e63946';
export const PROGRESS = '#e8ecf0';
export const CALCULATED_COLOUR = '#a8b2bc';
export const LIVE = '#f4a261';
export const MARK = { corrected: '#f4a261', incomplete: '#ffd166', backfilled: '#a8b2bc' } as const;
const PANEL = '#23262e';
const GRID = '#30343d';
const TEXT = '#a8b2bc';

const AXIS = 24;
const MARK_ROOM = 22;
const VOLUME = 80;
/** A letter mark needs this much room; closer ones are drawn as a tick of the same colour. */
const LETTER_ROOM = 14;
const DRAG_FROM = 4;

export interface LivePrice {
  /** For its place only. */
  readonly value: number;
  readonly text: string;
  readonly label: string;
}

export interface CandleChartProps {
  readonly name: string;
  readonly symbol: string;
  readonly interval: BarInterval;
  /** The bars of `window`, in time order. */
  readonly bars: readonly Bar[];
  readonly window: Window;
  /** Start of the period that now lies in: only its bar is in progress. */
  readonly current: number;
  readonly hidden: readonly ChartLayer[];
  readonly live: LivePrice | null;
  /** Start of the bar whose details are shown, when the user chose one. */
  readonly cursor: number | null;
  readonly cursorText: string;
  readonly onCursor: (time: number | null) => void;
  /** Left or right arrow, Home or End: the bar `step` further, also past the edge of the window. */
  readonly onStep: (step: number) => void;
  /** Dragged by this many bars since the button went down; negative is back in time. */
  readonly onDrag: (bars: number) => void;
  readonly onDragEnd: () => void;
}

/** For a place on the screen only: a price shown as text stays a decimal string. */
const toPixelsOnly = (value: string | null) => Number(value ?? 0);
const f = (value: number) => value.toFixed(1);

/** As many decimals as the distance between two grid lines needs. */
function gridLabel(value: number, step: number): string {
  const decimals = Math.min(10, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function CandleChartDrawing({
  name,
  symbol,
  interval,
  bars,
  window,
  current,
  hidden,
  live,
  cursor,
  cursorText,
  onCursor,
  onStep,
  onDrag,
  onDragEnd,
}: CandleChartProps) {
  const [box, width] = useWidth<HTMLDivElement>(1100);
  const hatch = useId();
  const drag = useRef<{ x: number; barWidth: number; moved: boolean } | null>(null);
  // A chart that goes away during a drag ends it.
  useEffect(() => onDragEnd, [onDragEnd]);
  const narrow = width < 600;
  const right = Math.max(100, width - (narrow ? 72 : 96));
  const step = INTERVAL_MS[interval];
  const x: Scale = { domain: [window.from, window.to], range: [0, right] };
  const barWidth = (right * step) / (window.to - window.from);
  const body = Math.max(1, Math.min(14, barWidth * 0.68));
  const middle = (bar: Bar) => place(x, bar.time) + barWidth / 2;

  const showVolume = !hidden.includes('volume');
  const showMarks = !hidden.includes('marks');
  const top = 10;
  const bottom = top + (narrow ? 280 : 400);
  const volumeTop = bottom + (showMarks ? MARK_ROOM : 4) + 22;
  const volumeBottom = volumeTop + VOLUME;
  const height = (showVolume ? volumeBottom : bottom + (showMarks ? MARK_ROOM : 4)) + AXIS;

  const priced = bars.filter((b) => b.close !== null);
  const candles = priced.filter((b) => !b.calculated);
  let low = Infinity;
  let high = -Infinity;
  for (const bar of priced) {
    low = Math.min(low, toPixelsOnly(bar.low));
    high = Math.max(high, toPixelsOnly(bar.high));
  }
  if (live !== null) {
    low = Math.min(low, live.value);
    high = Math.max(high, live.value);
  }
  const pad = low <= high ? (high - low || high || 1) * 0.06 : 0;
  const y: Scale = { domain: low <= high ? [low - pad, high + pad] : [0, 1], range: [bottom, top] };
  const ticks = low <= high ? valueTicks(y.domain, narrow ? 4 : 6) : [];
  const tickStep = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const liveY = live === null ? null : place(y, live.value);

  // One path per colour, not one element per bar: a year of days is redrawn on every pointer move while dragging.
  const drawn = { rose: '', fell: '', roseWick: '', fellWick: '', roseVolume: '', fellVolume: '' };
  const mostVolume = Math.max(0, ...candles.map((b) => toPixelsOnly(b.volume))) || 1;
  for (const bar of candles) {
    const at = middle(bar);
    const [open, close] = [toPixelsOnly(bar.open), toPixelsOnly(bar.close)];
    const rose = close >= open;
    if (bar.closed) {
      const edge = place(y, Math.max(open, close));
      const tall = Math.max(1, Math.abs(place(y, open) - place(y, close)));
      const rect = `M${f(at - body / 2)},${f(edge)}h${f(body)}v${f(tall)}h${f(-body)}z`;
      const wick = `M${f(at)},${f(place(y, toPixelsOnly(bar.high)))}V${f(place(y, toPixelsOnly(bar.low)))}`;
      if (rose) {
        drawn.rose += rect;
        drawn.roseWick += wick;
      } else {
        drawn.fell += rect;
        drawn.fellWick += wick;
      }
    }
    const tall = (toPixelsOnly(bar.volume) / mostVolume) * VOLUME;
    if (tall > 0) {
      const rect = `M${f(at - body / 2)},${f(volumeBottom - tall)}h${f(body)}V${f(volumeBottom)}h${f(-body)}z`;
      if (rose) drawn.roseVolume += rect;
      else drawn.fellVolume += rect;
    }
  }
  // Two for a moment after a period ends: the older one waits for its closed bar.
  const unfinished = candles.filter((b) => !b.closed);

  const marks: React.ReactNode[] = [];
  let lastLetter = -Infinity;
  if (showMarks) {
    for (const bar of candles) {
      const at = middle(bar);
      const kind = bar.corrected ? 'corrected' : bar.incomplete ? 'incomplete' : bar.backfilled ? 'backfilled' : null;
      if (kind === null) continue;
      const letter = kind !== 'backfilled' && at - lastLetter >= LETTER_ROOM;
      if (letter) lastLetter = at;
      marks.push(
        <g key={bar.time} data-testid="data-mark" data-mark={kind}>
          {letter ? (
            <>
              <circle cx={at} cy={bottom + 12} r={7} fill={MARK[kind]} />
              <text x={at} y={bottom + 16} textAnchor="middle" fill={PANEL} fontWeight={700}>
                {kind === 'corrected' ? 'C' : 'I'}
              </text>
            </>
          ) : (
            <rect x={at - Math.max(1.5, barWidth / 2)} y={bottom + (kind === 'backfilled' ? 10 : 5)} width={Math.max(3, barWidth)} height={kind === 'backfilled' ? 4 : 14} fill={MARK[kind]} />
          )}
        </g>,
      );
    }
  }

  const chosen = cursor === null ? undefined : bars.find((b) => b.time === cursor);
  const position = chosen === undefined ? bars.length - 1 : bars.indexOf(chosen);

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current !== null) {
      const distance = e.clientX - drag.current.x;
      if (!drag.current.moved && Math.abs(distance) < DRAG_FROM) return;
      drag.current.moved = true;
      onDrag(Math.round(-distance / drag.current.barWidth));
      return;
    }
    const time = valueAt(x, e.clientX - e.currentTarget.getBoundingClientRect().left);
    onCursor(bars.findLast((b) => b.time <= time)?.time ?? bars[0]?.time ?? null);
  };
  const release = () => {
    if (drag.current?.moved) onDragEnd();
    drag.current = null;
  };
  const press = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, Home: -position, End: bars.length - 1 - position }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    if (by !== 0) onStep(by);
  };

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={`${name} price bars. Left and right arrows read them one by one.`}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, bars.length - 1)}
      aria-valuenow={Math.max(0, position)}
      aria-valuetext={cursorText}
      onKeyDown={press}
      className="w-full overflow-hidden focus-visible:outline focus-visible:outline-1 focus-visible:outline-info"
    >
      <svg
        width={width}
        height={height}
        fontSize={11}
        fill={TEXT}
        data-testid="candle-chart"
        style={{ touchAction: 'pan-y', cursor: 'crosshair', userSelect: 'none' }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = { x: e.clientX, barWidth, moved: false };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={() => {
          if (drag.current === null) onCursor(null);
        }}
      >
        <defs>
          <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill="#2d3139" />
            <path d="M0,0V6" stroke="#59616f" strokeWidth={1.5} />
          </pattern>
        </defs>

        {timeTicks([window.from, window.to], Math.max(2, Math.floor(right / 110))).map((t) => {
          const at = place(x, t.time);
          return (
            <g key={t.time}>
              <line x1={at} x2={at} y1={top} y2={height - AXIS} stroke={GRID} />
              {at > 24 && at < right - 24 ? (
                <text x={at} y={height - 7} textAnchor="middle">
                  {t.label}
                </text>
              ) : null}
            </g>
          );
        })}
        {ticks.map((v) => (
          <g key={v}>
            <line x1={0} x2={right} y1={place(y, v)} y2={place(y, v)} stroke={GRID} />
            {liveY !== null && Math.abs(place(y, v) - liveY) < 17 ? null : (
              <text x={right + 8} y={place(y, v) + 4}>
                {gridLabel(v, tickStep)}
              </text>
            )}
          </g>
        ))}

        {calculatedRuns(bars, step).map((run) => {
          const from = place(x, run[0].time);
          const wide = place(x, run[run.length - 1].time + step) - from;
          const line = run
            .map((b, i) => `${i === 0 ? `M${f(place(x, b.time))},` : 'V'}${f(place(y, toPixelsOnly(b.close)))}H${f(place(x, b.time + step))}`)
            .join('');
          // One bar in a year is under three pixels wide: the band is widened so that it can be seen.
          const least = Math.max(wide, 4);
          return (
            <g key={run[0].time} data-testid="calculated-band" data-bars={run.length}>
              <rect x={from - (least - wide) / 2} y={top} width={least} height={bottom - top} fill={`url(#${hatch})`} />
              <path d={line} fill="none" stroke={CALCULATED_COLOUR} strokeWidth={2} strokeDasharray="5 3" />
            </g>
          );
        })}

        <path d={drawn.roseWick} stroke={ROSE} data-testid="wicks-rose" />
        <path d={drawn.fellWick} stroke={FELL} data-testid="wicks-fell" />
        <path d={drawn.rose} fill={ROSE} data-testid="candles-rose" />
        <path d={drawn.fell} fill={FELL} data-testid="candles-fell" />
        {showVolume ? (
          <g data-testid="volume">
            <text x={0} y={volumeTop - 7}>
              Volume ({symbol})
            </text>
            <path d={drawn.roseVolume} fill={ROSE} opacity={0.55} />
            <path d={drawn.fellVolume} fill={FELL} opacity={0.55} />
          </g>
        ) : null}
        {marks}

        {live !== null && liveY !== null ? (
          <g data-testid="live-price">
            <line x1={0} x2={right} y1={liveY} y2={liveY} stroke={LIVE} strokeDasharray="4 3" />
            <text x={4} y={liveY - 6} fill={LIVE} stroke={PANEL} strokeWidth={4} paintOrder="stroke">
              {live.label}
            </text>
            <rect x={right + 2} y={liveY - 10} width={Math.max(0, width - right - 2)} height={20} rx={3} fill={LIVE} />
            <text x={right + 7} y={liveY + 4} fill={PANEL} fontWeight={700}>
              {live.text}
            </text>
          </g>
        ) : null}
        {unfinished.map((forming) => (
          <g key={forming.time} data-testid="bar-in-progress" data-start={forming.time}>
            <line
              x1={middle(forming)}
              x2={middle(forming)}
              y1={place(y, toPixelsOnly(forming.high))}
              y2={place(y, toPixelsOnly(forming.low))}
              stroke={PROGRESS}
            />
            <rect
              x={middle(forming) - Math.max(body, 5) / 2}
              y={place(y, Math.max(toPixelsOnly(forming.open), toPixelsOnly(forming.close)))}
              width={Math.max(body, 5)}
              height={Math.max(3, Math.abs(place(y, toPixelsOnly(forming.open)) - place(y, toPixelsOnly(forming.close))))}
              fill={PANEL}
              stroke={PROGRESS}
              strokeWidth={1.5}
            />
            {forming.time < current ? null : (
            <text
              x={right - 4}
              y={Math.max(top + 10, place(y, toPixelsOnly(forming.high)) - 10)}
              textAnchor="end"
              fill={PROGRESS}
              stroke={PANEL}
              strokeWidth={4}
              paintOrder="stroke"
            >
              In progress
            </text>
            )}
          </g>
        ))}
        {chosen !== undefined ? (
          <line
            data-testid="cursor"
            x1={middle(chosen)}
            x2={middle(chosen)}
            y1={top}
            y2={height - AXIS}
            stroke={PROGRESS}
            strokeOpacity={0.6}
            strokeDasharray="2 3"
            pointerEvents="none"
          />
        ) : null}
      </svg>
    </div>
  );
}

function sameDrawing(before: CandleChartProps, after: CandleChartProps): boolean {
  const { live: a, ...rest } = before;
  const { live: b, ...others } = after;
  const sameLive = a === b || (a !== null && b !== null && a.value === b.value && a.text === b.text && a.label === b.label);
  return sameLive && (Object.keys(rest) as (keyof typeof rest)[]).every((k) => Object.is(rest[k], others[k]));
}

/** The page counts the price's age each second; the chart is drawn again only when something on it changed. */
export const CandleChart = React.memo(CandleChartDrawing, sameDrawing);
