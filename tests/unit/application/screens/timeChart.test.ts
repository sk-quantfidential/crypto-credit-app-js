/** Geometry of the Screen F charts (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01 to 01i, S7). */

import { describe, expect, it } from '@jest/globals';
import {
  DAY,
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
  type Scale,
} from '@/application/screens/timeChart';

const at = (text: string) => Date.parse(text);
const p = (time: number, calculated = false) => ({ time, value: time, calculated });

describe('scales and ticks', () => {
  it('a pixel and a value are each other in reverse', () => {
    const scale: Scale = { domain: [0, 10], range: [100, 0] };
    expect(place(scale, 2.5)).toBe(75);
    expect(valueAt(scale, 75)).toBe(2.5);
    expect(place({ domain: [3, 3], range: [5, 9] }, 3)).toBe(5);
  });

  it('a domain has a margin, also for one value or none', () => {
    expect(paddedDomain([0, 100], 0.1)).toEqual([-10, 110]);
    const [low, high] = paddedDomain([5]);
    expect(low).toBeLessThan(5);
    expect(high).toBeGreaterThan(5);
    expect(paddedDomain([])).toEqual([0, 1]);
  });

  it('value ticks are round and few', () => {
    expect(valueTicks([0.37, 0.93], 6)).toEqual([0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
    expect(valueTicks([-41, 52], 6)).toEqual([-40, -20, 0, 20, 40]);
    expect(valueTicks([1, 1], 6)).toEqual([]);
  });

  it('time ticks are whole months over a year, and name the year once and at each January', () => {
    const labels = timeTicks([at('2025-12-28T00:00:00Z'), at('2026-12-28T00:00:00Z')], 8).map((t) => t.label);
    expect(labels).toEqual(['Jan 2026', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
    const over = timeTicks([at('2025-10-15T00:00:00Z'), at('2026-04-15T00:00:00Z')], 8).map((t) => t.label);
    expect(over).toEqual(['Nov 2025', 'Dec', 'Jan 2026', 'Feb', 'Mar', 'Apr']);
  });

  it('time ticks are days or hours over a short range', () => {
    const start = at('2026-12-01T00:00:00Z');
    expect(timeTicks([start, start + 6 * DAY], 8).map((t) => t.label)[0]).toBe('1 Dec');
    expect(timeTicks([start, start + DAY], 8).map((t) => t.label).slice(0, 3)).toEqual(['1 Dec', '03:00', '06:00']);
  });
});

describe('lines', () => {
  it('SC-DH-01i: the line goes on through calculated prices, as its own piece', () => {
    const pieces = lineSegments([p(1), p(2), p(3, true), p(4, true), p(5)]);
    expect(pieces.map((s) => [s.calculated, s.points.map((x) => x.time)])).toEqual([
      [false, [1, 2]],
      [true, [2, 3, 4]],
      [false, [4, 5]],
    ]);
  });

  it('SC-DH-01c: the line breaks at a gap, and only there', () => {
    const pieces = lineSegments([p(1), p(2), p(6), p(7)], [{ start: 3, end: 5 }]);
    expect(pieces.map((s) => s.points.map((x) => x.time))).toEqual([[1, 2], [6, 7]]);
    // A gap that ends where a point starts does not break the next stretch.
    expect(lineSegments([p(5), p(6)], [{ start: 3, end: 5 }])).toHaveLength(1);
  });

  it('SC-DH-01b: a level steps, and never slopes', () => {
    const scale: Scale = { domain: [0, 10], range: [0, 10] };
    expect(stepPath([{ time: 0, value: 7 }, { time: 4, value: 6 }], 10, scale, scale)).toBe('M0.0,7.0H4.0V6.0H10.0');
    expect(stepPath([], 10, scale, scale)).toBe('');
  });

  it('a level stops while it has no value, and never runs back past its last step', () => {
    const scale: Scale = { domain: [0, 10], range: [0, 10] };
    const steps = [{ time: 0, value: 7 }, { time: 4, value: null }, { time: 6, value: 5 }];
    expect(stepPath(steps, 10, scale, scale)).toBe('M0.0,7.0H4.0M6.0,5.0H10.0');
    expect(stepPath([{ time: 0, value: 7 }, { time: 8, value: 5 }], 6, scale, scale)).toBe('M0.0,7.0H8.0V5.0H8.0');
  });

  it('a point with no neighbour is still drawn', () => {
    const scale: Scale = { domain: [0, 10], range: [0, 10] };
    expect(linePath([p(5)], scale, scale)).toBe('M5.0,5.0m-1.5,0h3');
  });
});

describe('labels', () => {
  it('labels at the right edge keep their order and do not overlap', () => {
    const placed = spreadLabels([50, 52, 51, 98], 10, 0, 100);
    expect(placed[0]).toBeLessThan(placed[2]);
    expect(placed[2]).toBeLessThan(placed[1]);
    const sorted = [...placed].sort((a, b) => a - b);
    sorted.slice(1).forEach((y, i) => expect(y - sorted[i]).toBeGreaterThanOrEqual(10));
    expect(Math.max(...placed)).toBeLessThanOrEqual(100);
  });

  it('a label moves to the other side, then to the next row, then is left out', () => {
    const mark = { x: 50, width: 40 };
    expect(placeLabels([mark, mark, mark, mark, mark], 2, [0, 100])).toEqual([
      { row: 0, side: 'right' },
      { row: 0, side: 'left' },
      { row: 1, side: 'right' },
      { row: 1, side: 'left' },
      { row: null, side: 'right' },
    ]);
  });

  it('a label on the first row does not cover the next mark', () => {
    const placed = placeLabels([{ x: 20, width: 60 }, { x: 60, width: 30 }], 2, [0, 200], 10);
    expect(placed).toEqual([{ row: 1, side: 'right' }, { row: 0, side: 'right' }]);
  });

});
