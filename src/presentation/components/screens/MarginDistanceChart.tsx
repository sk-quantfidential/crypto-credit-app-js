'use client';

/**
 * Screen F portfolio chart (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01h, 01i and S7 Portfolio View):
 * each loan's distance to its margin call through time, one line per loan. A click on a line opens the loan; the loans
 * table below does the same from the keyboard.
 */

import React, { useState } from 'react';
import type { MarginDistanceLine } from '@/application/dtos/screens';
import { nearestLoan } from '@/application/screens/loanHistory';
import {
  linePath,
  lineSegments,
  paddedDomain,
  place,
  spreadLabels,
  timeTicks,
  valueTicks,
  type Scale,
} from '@/application/screens/timeChart';
import { useWidth } from './useWidth';

const LEFT = 56;
const RIGHT = 104;
const TOP = 12;
const LABEL_GAP = 14;
const LEAST_HEIGHT = 360;
const GREY = '#a8b2bc';
const ZERO = '#ff6b76';

export interface MarginDistanceChartProps {
  readonly lines: readonly MarginDistanceLine[];
  readonly domain: readonly [number, number];
  readonly onOpen: (loanId: string) => void;
}

export function MarginDistanceChart({ lines, domain, onOpen }: MarginDistanceChartProps) {
  const [box, width] = useWidth<HTMLDivElement>(1120);
  const [hovered, setHovered] = useState<string | null>(null);
  const right = Math.max(LEFT + 100, width - RIGHT);
  const x: Scale = { domain, range: [LEFT, right] };
  const drawn = lines
    .filter((l) => l.points.length > 0)
    .map((line) => ({
      line,
      points: line.points.map((p) => ({ time: Date.parse(p.time), value: p.distancePct, calculated: p.calculated })),
      gaps: line.gaps.map((g) => ({ start: Date.parse(g.start), end: Date.parse(g.end) })),
    }));
  const running = drawn.filter((d) => d.line.closedAt === null);
  // Tall enough to name every loan, however many there are.
  const bottom = TOP + Math.max(LEAST_HEIGHT, running.length * LABEL_GAP);
  const height = bottom + 28;
  // Zero is always in view, with room below it for its label.
  const [low, high] = paddedDomain([0, ...drawn.flatMap((d) => d.points.map((p) => p.value))]);
  const y: Scale = { domain: [Math.min(low, -(high - low) * 0.08), high], range: [bottom, TOP] };
  const zero = place(y, 0);
  const nearest = nearestLoan(lines)?.loanId ?? null;

  const colourOf = (loanId: string) => (loanId === hovered ? '#4ecdc4' : loanId === nearest ? '#e8ecf0' : '#8a94a0');
  const heights = spreadLabels(running.map((d) => place(y, d.points[d.points.length - 1].value)), LABEL_GAP, TOP, bottom);
  const labelOf = new Map(running.map((d, i) => [d.line.loanId, heights[i]]));
  // The highlighted loans are drawn last, so that no grey line covers them.
  const rank = (loanId: string) => (loanId === hovered ? 2 : loanId === nearest ? 1 : 0);
  const ordered = [...drawn].sort((a, b) => rank(a.line.loanId) - rank(b.line.loanId));

  return (
    <div ref={box} className="w-full overflow-hidden">
      <svg width={width} height={height} fontSize={11} fill={GREY} data-testid="distance-chart" role="group" aria-label="Distance to margin call, one line per loan">
        <rect x={LEFT} y={zero} width={right - LEFT} height={Math.max(0, bottom - zero)} fill={ZERO} fillOpacity={0.1} />
        {timeTicks(domain, Math.max(2, Math.floor((right - LEFT) / 110))).map((t) => (
          <text key={t.time} x={place(x, t.time)} y={height - 8} textAnchor="middle">
            {t.label}
          </text>
        ))}
        {valueTicks(y.domain, 6)
          .filter((v) => v !== 0)
          .map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={right} y1={place(y, v)} y2={place(y, v)} stroke="#2d3139" />
              <text x={LEFT - 8} y={place(y, v) + 4} textAnchor="end">{`${v}%`}</text>
            </g>
          ))}
        {ordered.map(({ line, points, gaps }) => {
          const { loanId } = line;
          const colour = colourOf(loanId);
          const last = points[points.length - 1];
          const endX = place(x, last.time);
          const endY = place(y, last.value);
          const label = labelOf.get(loanId);
          return (
            <g
              key={loanId}
              data-testid="distance-line"
              data-loan={loanId}
              data-nearest={loanId === nearest ? 'true' : 'false'}
              className="cursor-pointer"
              onPointerEnter={() => setHovered(loanId)}
              onPointerLeave={() => setHovered(null)}
              onClick={() => onOpen(loanId)}
            >
              <title>{`${loanId} ${line.borrower}`}</title>
              {lineSegments(points, gaps).map((segment, i) => (
                <g key={i} fill="none">
                  <path
                    d={linePath(segment.points, x, y)}
                    stroke={colour}
                    strokeWidth={loanId === nearest ? 2.5 : 1}
                    strokeLinejoin="round"
                    strokeDasharray={segment.calculated ? '2 3' : undefined}
                    data-calculated={segment.calculated ? 'true' : 'false'}
                  />
                  <path d={linePath(segment.points, x, y)} stroke="transparent" strokeWidth={10} />
                </g>
              ))}
              {label === undefined ? (
                <>
                  <circle cx={endX} cy={endY} r={3.5} fill={colour} />
                  {/* A loan that ends near the right edge is named to the left of its end. */}
                  <text x={endX > right - 60 ? endX - 8 : endX + 8} y={endY + 14} textAnchor={endX > right - 60 ? 'end' : 'start'} fill={colour}>
                    {loanId} closed
                  </text>
                </>
              ) : (
                <>
                  <path d={`M${endX},${endY}L${right + 6},${label}`} stroke={colour} strokeWidth={0.75} fill="none" />
                  <text x={right + 9} y={label + 4} fill={colour} fontWeight={loanId === nearest ? 700 : 400}>
                    {loanId}
                  </text>
                </>
              )}
            </g>
          );
        })}
        <g pointerEvents="none">
          <line x1={LEFT} x2={right} y1={zero} y2={zero} stroke={ZERO} strokeWidth={2} />
          <text x={LEFT + 4} y={zero + 14} fill={ZERO} fontWeight={700}>
            0% Margin call
          </text>
        </g>
      </svg>
    </div>
  );
}
