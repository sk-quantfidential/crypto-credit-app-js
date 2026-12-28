/**
 * Geometry shared by the Screen F charts: scales, ticks, line segments and label placing. Pure functions in pixels and
 * milliseconds: no React, no I/O. Numbers here only place marks on the screen; every figure shown as text is formatted
 * from what the BFF sent.
 */

export interface Scale {
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
}

export function place(scale: Scale, value: number): number {
  const [d0, d1] = scale.domain;
  const [r0, r1] = scale.range;
  return d1 === d0 ? r0 : r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

export function valueAt(scale: Scale, pixel: number): number {
  const [d0, d1] = scale.domain;
  const [r0, r1] = scale.range;
  return r1 === r0 ? d0 : d0 + ((pixel - r0) / (r1 - r0)) * (d1 - d0);
}

/** The values' range with a margin above and below, so no line sits on an edge. */
export function paddedDomain(values: readonly number[], margin = 0.06): [number, number] {
  if (values.length === 0) return [0, 1];
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  const pad = (high - low || Math.abs(high) || 1) * margin;
  return [low - pad, high + pad];
}

/** Round values (1, 2 or 5 times a power of ten) inside the domain, at most `most` of them. */
export function valueTicks(domain: readonly [number, number], most: number): number[] {
  const span = domain[1] - domain[0];
  if (!(span > 0)) return [];
  const power = 10 ** Math.floor(Math.log10(span / most));
  const step = [1, 2, 5, 10, 20].map((m) => m * power).find((s) => span / s <= most) ?? 20 * power;
  const ticks: number[] = [];
  for (let i = Math.ceil(domain[0] / step); i * step <= domain[1]; i++) ticks.push(Number((i * step).toPrecision(12)));
  return ticks;
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

/** "09 Dec 2026", in UTC. */
export function formatDay(time: number | string): string {
  const at = new Date(time);
  return `${pad(at.getUTCDate())} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}`;
}

/** "09 Dec 2026 14:00", in UTC. */
export function formatTime(time: number | string): string {
  const at = new Date(time);
  return `${formatDay(time)} ${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}`;
}

export interface TimeTick {
  readonly time: number;
  readonly label: string;
}

/** Whole months for a long range, whole days for a short one, hours for a day or two; at most `most` ticks, in UTC. */
export function timeTicks(domain: readonly [number, number], most: number): TimeTick[] {
  const [start, end] = domain;
  const span = end - start;
  if (!(span > 0)) return [];
  const ticks: TimeTick[] = [];
  if (span > 75 * DAY) {
    const step = [1, 2, 3, 6, 12].find((s) => span / (s * 30 * DAY) <= most) ?? 12;
    const first = new Date(start);
    for (let month = Math.ceil(first.getUTCMonth() / step) * step; ; month += step) {
      const time = Date.UTC(first.getUTCFullYear(), month, 1);
      if (time > end) return ticks;
      if (time < start) continue;
      const at = new Date(time);
      const withYear = ticks.length === 0 || at.getUTCMonth() === 0;
      ticks.push({ time, label: `${MONTHS[at.getUTCMonth()]}${withYear ? ` ${at.getUTCFullYear()}` : ''}` });
    }
  }
  const step = [3 * HOUR, 6 * HOUR, DAY, 2 * DAY, 5 * DAY, 7 * DAY, 14 * DAY].find((s) => span / s <= most) ?? 14 * DAY;
  for (let time = Math.ceil(start / step) * step; time <= end; time += step) {
    const at = new Date(time);
    const day = `${at.getUTCDate()} ${MONTHS[at.getUTCMonth()]}`;
    ticks.push({ time, label: step < DAY && at.getUTCHours() !== 0 ? `${pad(at.getUTCHours())}:00` : day });
  }
  return ticks;
}

export interface LinePoint {
  readonly time: number;
  readonly value: number;
  readonly calculated: boolean;
}

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface LineSegment<P extends LinePoint = LinePoint> {
  readonly calculated: boolean;
  readonly points: readonly P[];
}

/** The line in pieces: broken at each gap, and a new piece where the price changes between market and calculated. */
export function lineSegments<P extends LinePoint>(points: readonly P[], gaps: readonly Span[] = []): LineSegment<P>[] {
  const segments: { calculated: boolean; points: P[] }[] = [];
  points.forEach((point, i) => {
    const previous = points[i - 1];
    const current = segments.at(-1);
    const broken = previous === undefined || gaps.some((g) => g.start < point.time && g.end > previous.time);
    if (broken || current === undefined) segments.push({ calculated: point.calculated, points: [point] });
    else if (current.points.length === 1) {
      current.calculated = point.calculated;
      current.points.push(point);
    } else if (current.calculated === point.calculated) current.points.push(point);
    else segments.push({ calculated: point.calculated, points: [previous, point] });
  });
  return segments;
}

export function linePath(points: readonly { time: number; value: number }[], x: Scale, y: Scale): string {
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${place(x, p.time).toFixed(1)},${place(y, p.value).toFixed(1)}`)
    .join('');
  // A point with no neighbour has no line to be part of: a short mark keeps it visible.
  return points.length === 1 ? `${path}m-1.5,0h3` : path;
}

/**
 * A level that holds from each step until the next, and the last until `end`: never sloped. A null value is a time without
 * the level, which leaves a break.
 */
export function stepPath(
  steps: readonly { time: number; value: number | null }[],
  end: number,
  x: Scale,
  y: Scale,
): string {
  return steps
    .map((step, i) => {
      if (step.value === null) return '';
      const height = place(y, step.value).toFixed(1);
      // The last step can be later than the last price; the line never runs back.
      const until = place(x, steps[i + 1]?.time ?? Math.max(end, step.time)).toFixed(1);
      return `${(steps[i - 1]?.value ?? null) === null ? `M${place(x, step.time).toFixed(1)},${height}` : `V${height}`}H${until}`;
    })
    .join('');
}

/** Heights for labels in one column, kept in order and at least `gap` apart, inside [top, bottom] where they fit. */
export function spreadLabels(wanted: readonly number[], gap: number, top: number, bottom: number): number[] {
  const order = wanted.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  let previous = -Infinity;
  for (const label of order) {
    label.y = Math.max(label.y, previous + gap, top);
    previous = label.y;
  }
  let next = Infinity;
  for (const label of [...order].reverse()) {
    label.y = Math.min(label.y, next - gap, bottom);
    next = label.y;
  }
  const placed = new Array<number>(wanted.length);
  for (const label of order) placed[label.index] = label.y;
  return placed;
}

export interface PlacedLabel {
  /** Null when no row has room: the mark stays and its words are in the table and the tooltip. */
  readonly row: number | null;
  readonly side: 'left' | 'right';
}

/**
 * Puts each label beside its mark, on the first row and side where it covers no other label. `markWidth` is the width of
 * marks that sit on the first row themselves, which no label may cover.
 */
export function placeLabels(
  marks: readonly { readonly x: number; readonly width: number }[],
  rows: number,
  bounds: readonly [number, number],
  markWidth = 0,
): PlacedLabel[] {
  const taken: [number, number][][] = Array.from({ length: rows }, () => []);
  if (markWidth > 0) taken[0].push(...marks.map(({ x }): [number, number] => [x - markWidth / 2, x + markWidth / 2]));
  return marks.map(({ x: mark, width }) => {
    for (let row = 0; row < rows; row++) {
      for (const side of ['right', 'left'] as const) {
        const from = side === 'right' ? mark + markWidth / 2 : mark - markWidth / 2 - width;
        const inside = from >= bounds[0] && from + width <= bounds[1];
        if (inside && taken[row].every(([a, b]) => from + width <= a || from >= b)) {
          taken[row].push([from, from + width]);
          return { row, side };
        }
      }
    }
    return { row: null, side: 'right' };
  });
}
