'use client';

/**
 * Screen F loan view charts (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01 to 01e, 01i, 01l, 02 and S7):
 * LTV with the loan's own level lines, the event strip, and the collateral price below, on one date axis and one cursor.
 */

import React from 'react';
import type { LevelStep, LtvTimeSeries } from '@/application/dtos/screens';
import { callStyle } from '@/application/screens/marginCalls';
import { daysPastMaintenance, nearestPoint, stripMarkers } from '@/application/screens/loanHistory';
import {
  formatDay,
  linePath,
  lineSegments,
  paddedDomain,
  place,
  placeLabels,
  spreadLabels,
  stepPath,
  timeTicks,
  valueAt,
  valueTicks,
  type LinePoint,
  type Scale,
  type Span,
} from '@/application/screens/timeChart';
import { useWidth } from './useWidth';

const WHITE = '#e8ecf0';
const GREY = '#a8b2bc';
const EVENT = '#4ecdc4';
const MAINTENANCE = { label: 'Maintenance', colour: '#f39c4a', width: 1.5 };
const LIQUIDATION = { label: 'Liquidation', colour: '#ff6b76', width: 2 };
const INITIAL = { label: 'Initial', colour: '#2ecc71', width: 1 };
const REFUND = { label: 'Refund', colour: GREY, width: 1 };
const LEVEL_DASH = '8 4';
const CALCULATED_DASH = '2 3';

const REGIME_FILL: Readonly<Record<string, { colour: string; opacity: number }>> = {
  normal: { colour: '#27ae60', opacity: 0.08 },
  stress: { colour: '#f39c12', opacity: 0.1 },
  severe_stress: { colour: '#e74c3c', opacity: 0.12 },
};

const LEFT = 72;
const RIGHT = 112;
const ROW = 17;
const CALL_ROWS = 3;
const STRIP_ROWS = 2;
/** The width of an event triangle. */
const MARKER = 11;
/** Room for one character of a label, for placing labels only. */
const CHARACTER = 7.6;
const FONT = 11;

interface Level {
  readonly label: string;
  readonly colour: string;
  readonly width: number;
  /** A null value is a time at which the level has no price. */
  readonly steps: readonly { time: number; value: number | null }[];
}

/** For a place on the screen only: a price shown as text stays a decimal string. */
function toPixelsOnly(price: string | null): number | null {
  return price === null ? null : Number(price);
}

function level(
  style: { label: string; colour: string; width: number },
  steps: readonly LevelStep[],
  read: (step: LevelStep) => number | null,
): Level {
  return {
    ...style,
    steps: steps.map((s) => ({ time: Date.parse(s.from), value: read(s) })),
  };
}

export interface LoanHistoryChartProps {
  readonly series: LtvTimeSeries;
  /** The date axis, in milliseconds. */
  readonly domain: readonly [number, number];
  readonly showRegime: boolean;
  readonly showRefund: boolean;
  /** Index of the point under the cursor, or null. */
  readonly cursor: number | null;
  readonly onCursor: (index: number | null) => void;
  /** The details line in words, for a screen reader. */
  readonly cursorText: string;
}

function Line({ points, gaps, x, y, width }: {
  points: readonly LinePoint[];
  gaps: readonly Span[];
  x: Scale;
  y: Scale;
  width: number;
}) {
  return lineSegments(points, gaps).map((segment, i) => (
    <path
      key={i}
      d={linePath(segment.points, x, y)}
      fill="none"
      stroke={WHITE}
      strokeWidth={width}
      strokeLinejoin="round"
      strokeDasharray={segment.calculated ? CALCULATED_DASH : undefined}
      data-calculated={segment.calculated ? 'true' : 'false'}
    />
  ));
}

export function LoanHistoryChart({
  series,
  domain,
  showRegime,
  showRefund,
  cursor,
  onCursor,
  cursorText,
}: LoanHistoryChartProps) {
  const [box, width] = useWidth<HTMLDivElement>(1120);
  const right = Math.max(LEFT + 100, width - RIGHT);
  const x: Scale = { domain, range: [LEFT, right] };
  const points = series.series;
  const gaps = series.gaps.map((g) => ({ start: Date.parse(g.start), end: Date.parse(g.end) }));

  const calls = series.marginEvents
    .map((e) => ({ ...e, at: Date.parse(e.time), style: callStyle(e) }))
    .filter((e) => e.at >= domain[0] && e.at <= domain[1]);
  const callLabels = placeLabels(
    calls.map((c) => ({ x: place(x, c.at), width: (c.style.label.length + 15) * CHARACTER })),
    CALL_ROWS,
    [LEFT, width],
  );
  // The room above the chart is as high as the margin calls' words need.
  const ltvTop = Math.max(0, ...callLabels.map((l) => (l.row ?? 0) + 1)) * ROW + 10;
  const ltvBottom = ltvTop + 300;
  const stripTop = ltvBottom + 10;
  const priceTop = stripTop + STRIP_ROWS * ROW + 14;
  const priceBottom = priceTop + 110;
  const height = priceBottom + 26;

  const started = series.levelSteps.length > 0 ? Date.parse(series.levelSteps[0].from) : domain[0];
  const closed = series.closedAt === null ? null : Date.parse(series.closedAt);
  const lineEnd = points.length > 0 ? Date.parse(points[points.length - 1].time) : domain[1];

  const ltvLevels = [
    level(INITIAL, series.levelSteps, (s) => s.initialLtv),
    level(MAINTENANCE, series.levelSteps, (s) => s.maintenanceMarginLtv),
    level(LIQUIDATION, series.levelSteps, (s) => s.liquidationTriggerLtv),
    ...(showRefund ? [level(REFUND, series.levelSteps, (s) => s.refundLtv)] : []),
  ];
  const priceLevels = [
    level(MAINTENANCE, series.levelSteps, (s) => toPixelsOnly(s.maintenancePrice)),
    level(LIQUIDATION, series.levelSteps, (s) => toPixelsOnly(s.liquidationPrice)),
  ];
  const ltvLine = points.map((p) => ({ time: Date.parse(p.time), value: p.ltv, calculated: p.calculated }));
  const priceLine = points.map((p) => ({ time: Date.parse(p.time), value: Number(p.collateralPrice), calculated: p.calculated }));
  const values = (lines: readonly Level[]) => lines.flatMap((l) => l.steps.flatMap((s) => s.value ?? []));
  const y: Scale = {
    domain: paddedDomain([...ltvLine.map((p) => p.value), ...points.flatMap((p) => p.dayHighLtv ?? []), ...values(ltvLevels)]),
    range: [ltvBottom, ltvTop],
  };
  const yPrice: Scale = {
    domain: paddedDomain([...priceLine.map((p) => p.value), ...values(priceLevels)]),
    range: [priceBottom, priceTop],
  };

  const loading = series.historyStatus === 'LOADING';
  const firstPrice = series.firstAvailable === null ? null : Date.parse(series.firstAvailable);
  const noPriceUntil = !loading && firstPrice !== null && firstPrice > Math.max(domain[0], started) ? firstPrice : null;
  const inDomain = (time: number) => Math.min(domain[1], Math.max(domain[0], time));

  const markers = stripMarkers(series).filter((m) => m.time >= domain[0] && m.time <= domain[1]);
  const markerLabels = placeLabels(
    markers.map((m) => ({ x: place(x, m.time), width: m.words.length * CHARACTER + 4 })),
    STRIP_ROWS,
    [LEFT, width],
    MARKER,
  );

  const endLabels = (lines: readonly Level[], own: { label: string; value: number } | null, scale: Scale) => {
    const labels = [
      ...lines.flatMap((l) => {
        const last = l.steps.at(-1);
        return last && last.value !== null ? [{ label: l.label, colour: l.colour, value: last.value }] : [];
      }),
      ...(own ? [{ ...own, colour: WHITE }] : []),
    ];
    const heights = spreadLabels(labels.map((l) => place(scale, l.value)), 13, scale.range[1], scale.range[0]);
    return labels.map((l, i) => (
      <text key={l.label} x={place(x, inDomain(lineEnd)) + 6} y={heights[i] + 4} fill={l.colour} fontWeight={l.label === own?.label ? 700 : 400}>
        {l.label}
      </text>
    ));
  };

  const band = lineSegments(
    points.flatMap((p) => (p.dayHighLtv === null ? [] : [{ time: Date.parse(p.time), value: p.ltv, high: p.dayHighLtv, calculated: false }])),
    gaps,
  );
  const at = cursor === null ? null : (points[cursor] ?? null);
  const cursorX = at === null ? null : place(x, Date.parse(at.time));

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    onCursor(nearestPoint(points, valueAt(x, e.clientX - bounds.left)));
  };
  const press = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const from = cursor ?? points.length - 1;
    onCursor(Math.min(points.length - 1, Math.max(0, from + (e.key === 'ArrowLeft' ? -1 : 1))));
  };

  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={`LTV and collateral price of ${series.loanId}`}
      aria-valuemin={0}
      aria-valuemax={Math.max(0, points.length - 1)}
      aria-valuenow={cursor ?? Math.max(0, points.length - 1)}
      aria-valuetext={cursorText}
      onKeyDown={press}
      className="w-full overflow-hidden focus-visible:outline focus-visible:outline-1 focus-visible:outline-info"
    >
      <svg width={width} height={height} fontSize={FONT} fill={GREY} onPointerMove={move} onPointerLeave={() => onCursor(null)} data-testid="loan-chart">
        {showRegime &&
          series.regimePeriods.map((p) => {
            const fill = REGIME_FILL[p.regime] ?? REGIME_FILL.normal;
            const from = inDomain(Date.parse(`${p.startDate}T00:00:00Z`));
            const until = p.endDate === null ? domain[1] : inDomain(Date.parse(`${p.endDate}T00:00:00Z`) + 86_400_000);
            return (
              <g key={p.startDate} data-testid="regime-band">
                <rect x={place(x, from)} y={ltvTop} width={Math.max(0, place(x, until) - place(x, from))} height={priceBottom - ltvTop} fill={fill.colour} fillOpacity={fill.opacity} />
                {from > domain[0] && (
                  <line x1={place(x, from)} x2={place(x, from)} y1={ltvTop} y2={priceBottom} stroke={fill.colour} strokeDasharray="4 4" />
                )}
              </g>
            );
          })}

        {timeTicks(domain, Math.max(2, Math.floor((right - LEFT) / 110))).map((t) => (
          <g key={t.time}>
            <line x1={place(x, t.time)} x2={place(x, t.time)} y1={ltvTop} y2={priceBottom} stroke="#2d3139" />
            <text x={place(x, t.time)} y={height - 8} textAnchor="middle">
              {t.label}
            </text>
          </g>
        ))}
        {valueTicks(y.domain, 6).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={right} y1={place(y, v)} y2={place(y, v)} stroke="#2d3139" />
            <text x={LEFT - 10} y={place(y, v) + 4} textAnchor="end">{`${Number((v * 100).toFixed(1))}%`}</text>
          </g>
        ))}
        {valueTicks(yPrice.domain, 4).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={right} y1={place(yPrice, v)} y2={place(yPrice, v)} stroke="#2d3139" />
            <text x={LEFT - 10} y={place(yPrice, v) + 4} textAnchor="end">
              {v.toLocaleString('en-US')}
            </text>
          </g>
        ))}

        {started > domain[0] && (
          <text x={place(x, inDomain(started)) - 8} y={ltvTop + 14} textAnchor="end">
            Not yet open
          </text>
        )}
        {closed !== null && closed < domain[1] && closed >= domain[0] && (
          <text x={place(x, closed) + 8} y={ltvBottom - 8}>
            Loan closed
          </text>
        )}
        {noPriceUntil !== null && (
          <text x={place(x, inDomain(noPriceUntil)) - 8} y={ltvTop + 32} textAnchor="end">
            No prices before {formatDay(noPriceUntil)}
          </text>
        )}
        {!loading &&
          gaps
            .map((g) => ({ from: inDomain(Math.max(g.start, started, noPriceUntil ?? domain[0])), until: inDomain(g.end) }))
            .filter((g) => g.until > g.from)
            .map((g) => (
              <g key={g.from} data-testid="price-gap">
                <rect x={place(x, g.from)} y={ltvTop} width={Math.max(1, place(x, g.until) - place(x, g.from))} height={priceBottom - ltvTop} fill={GREY} fillOpacity={0.12} />
                <text x={(place(x, g.from) + place(x, g.until)) / 2} y={ltvBottom - 8} textAnchor="middle">
                  No price
                </text>
              </g>
            ))}

        {ltvLevels.map((l) => (
          <path key={l.label} data-level={l.label} d={stepPath(l.steps, inDomain(lineEnd), x, y)} fill="none" stroke={l.colour} strokeWidth={l.width} strokeDasharray={LEVEL_DASH} />
        ))}
        {priceLevels.map((l) => (
          <path key={l.label} data-price-level={l.label} d={stepPath(l.steps, inDomain(lineEnd), x, yPrice)} fill="none" stroke={l.colour} strokeWidth={l.width} strokeDasharray={LEVEL_DASH} />
        ))}

        {band
          .filter((piece) => piece.points.length > 1)
          .map((piece) => (
            <path
              key={piece.points[0].time}
              data-testid="day-high-band"
              d={`${linePath(piece.points.map((p) => ({ time: p.time, value: p.high })), x, y)}${linePath(
                [...piece.points].reverse(), x, y).replace('M', 'L')}Z`}
              fill={WHITE}
              fillOpacity={0.3}
            />
          ))}
        <g data-testid="ltv-line">
          <Line points={ltvLine} gaps={gaps} x={x} y={y} width={2} />
        </g>
        <g data-testid="price-line">
          <Line points={priceLine} gaps={gaps} x={x} y={yPrice} width={1.5} />
        </g>
        {daysPastMaintenance(series).map((d) => (
          <circle key={d.time} data-testid="day-past-maintenance" cx={place(x, d.time)} cy={place(y, d.ltv)} r={2.5} fill={LIQUIDATION.colour} />
        ))}

        {endLabels(ltvLevels, points.length > 0 ? { label: 'LTV', value: points[points.length - 1].ltv } : null, y)}
        {endLabels(priceLevels, points.length > 0 ? { label: 'Price', value: priceLine[priceLine.length - 1].value } : null, yPrice)}

        {calls.map((c, i) => {
          const { row, side } = callLabels[i];
          const words = `${c.style.icon} Margin call, ${c.style.label.charAt(0).toLowerCase()}${c.style.label.slice(1)}`;
          const left = place(x, c.at);
          return (
            <g key={c.callId} data-testid="margin-call-line" data-outcome={c.outcome} data-review={c.needsReview ? 'true' : 'false'}>
              <title>{words}</title>
              <line x1={left} x2={left} y1={row === null ? ltvTop - 4 : row * ROW + 2} y2={priceBottom} stroke={c.style.colour} strokeWidth={1.5} strokeDasharray={c.style.hollow ? '3 3' : undefined} />
              <text x={side === 'right' ? left + 5 : left - 5} y={(row ?? 0) * ROW + 13} textAnchor={side === 'right' ? 'start' : 'end'} fill={c.style.colour}>
                {row === null ? c.style.icon : words}
              </text>
            </g>
          );
        })}

        {markers.map((m, i) => {
          const { row, side } = markerLabels[i];
          const left = place(x, m.time);
          return (
            <g key={m.time} data-testid="event-marker" data-corrected={m.corrected ? 'true' : 'false'} fill={EVENT}>
              <title>{m.words}</title>
              <path d={`M${left},${stripTop}l5.5,10h-11z`} stroke={EVENT} strokeWidth={1.5} fill={m.corrected ? EVENT : 'none'} />
              {row !== null && (
                <text x={side === 'right' ? left + 9 : left - 9} y={stripTop + 10 + row * ROW} textAnchor={side === 'right' ? 'start' : 'end'}>
                  {m.words}
                </text>
              )}
            </g>
          );
        })}

        {at !== null && cursorX !== null && (
          <g pointerEvents="none" data-testid="cursor">
            <line x1={cursorX} x2={cursorX} y1={ltvTop} y2={priceBottom} stroke={WHITE} strokeOpacity={0.6} />
            <circle cx={cursorX} cy={place(y, at.ltv)} r={3.5} fill={WHITE} />
            <circle cx={cursorX} cy={place(yPrice, Number(at.collateralPrice))} r={3.5} fill={WHITE} />
          </g>
        )}
      </svg>
    </div>
  );
}
