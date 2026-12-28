/** Asset chart rules (TSE app_asset_prices_screen_spec.md v0.2.0, S3, S5 and S7). */

import { describe, expect, it } from '@jest/globals';
import type { CatalogueAsset } from '@/application/dtos/marketPrices';
import {
  barEnd,
  barNotes,
  barsIn,
  blockOf,
  calculatedRuns,
  defaultView,
  mergeBlock,
  missingPart,
  monthsBefore,
  moveView,
  rangeOffered,
  tailStart,
  viewFromQuery,
  viewToQuery,
  windowOf,
  withDates,
  withInterval,
  withRange,
} from '@/application/screens/assetChart';
import { priceBar } from '../../presentation/components/screens/fakeMarketPricesClient';

const t = (text: string) => Date.parse(text.length === 10 ? `${text}T00:00:00Z` : text);
const ETH: CatalogueAsset = {
  symbol: 'ETH', name: 'Ethereum', collateralStatus: 'ACCEPTED', priceDecimals: 2,
  intervals: ['1h', '1d'], providers: ['coinbase', 'okx'], policies: ['house'],
};
const NOW = t('2026-12-14T09:20:00Z');
const usual = defaultView(ETH);
const days = (from: string, to: string, changes = {}) => {
  const bars = [];
  for (let at = t(from); at < t(to); at += 86_400_000) bars.push(priceBar(new Date(at).toISOString(), '1d', changes));
  return blockOf({ from: t(from), to: t(to) }, bars);
};

describe('intervals and ranges', () => {
  it('starts weekly bars on Monday, and others on the UTC clock', () => {
    expect(barEnd(NOW, '1w')).toBe(t('2026-12-21'));
    expect(new Date(barEnd(NOW, '1w')).getUTCDay()).toBe(1);
    expect(barEnd(NOW, '1h')).toBe(t('2026-12-14T10:00:00Z'));
    expect(barEnd(NOW, '4h')).toBe(t('2026-12-14T12:00:00Z'));
    expect(barEnd(NOW, '1d')).toBe(t('2026-12-15'));
  });

  it('goes back by calendar months, to the last day when the month is shorter', () => {
    expect(monthsBefore(t('2026-03-31T06:00:00Z'), 1)).toBe(t('2026-02-28T06:00:00Z'));
    expect(monthsBefore(t('2026-01-15'), 3)).toBe(t('2025-10-15'));
  });

  it('S3: each interval has a longest range, and All needs weekly bars', () => {
    const offered = (interval: '1h' | '4h' | '1d' | '1w') => (['1m', '3m', '1y', 'all'] as const).filter((r) => rangeOffered(interval, r));
    expect(offered('1h')).toEqual(['1m']);
    expect(offered('4h')).toEqual(['1m', '3m']);
    expect(offered('1d')).toEqual(['1m', '3m', '1y']);
    expect(offered('1w')).toEqual(['1m', '3m', '1y', 'all']);
  });

  it('shows daily bars for the last year under house by default', () => {
    expect(usual).toMatchObject({ interval: '1d', range: '1y', source: { kind: 'policy', name: 'house' } });
    expect(windowOf(usual, NOW, null)).toEqual({ from: t('2025-12-15'), to: t('2026-12-15') });
  });

  it('shortens the range when the new interval cannot hold it, and keeps one that fits', () => {
    expect(withInterval(usual, '1h').range).toBe('1m');
    expect(withInterval({ ...usual, range: '1m' }, '1h').range).toBe('1m');
    expect(withInterval(withInterval(usual, '1h'), '1d').range).toBe('1m');
  });

  it('checks custom dates against the longest range', () => {
    expect(withDates(usual, '2025-12-14', '2026-12-13', NOW)).toMatchObject({ range: 'custom', from: t('2025-12-14'), to: t('2026-12-14') });
    expect(withDates(usual, '2025-12-12', '2026-12-13', NOW)).toBe('At 1d, a chart holds at most 1 year.');
    expect(withDates(withInterval(usual, '1h'), '2026-10-01', '2026-12-01', NOW)).toBe('At 1h, a chart holds at most 1 month.');
    expect(withDates(usual, '2026-12-02', '2026-12-01', NOW)).toBe('The first date must not be after the last.');
    expect(withDates(usual, '2027-12-02', '2027-12-03', NOW)).toBe('The first date is in the future.');
    expect(withDates(usual, '', '2026-12-01', NOW)).toBe('Choose both dates.');
  });
});

describe('moving in time', () => {
  it('moves by whole bars and stops at now', () => {
    const back = moveView(usual, -10, NOW, null);
    expect(windowOf(back, NOW, null)).toEqual({ from: t('2025-12-05'), to: t('2026-12-05') });
    expect(moveView(back, 25, NOW, null)).toEqual(usual);
  });

  it('stops where the data starts', () => {
    const first = t('2025-12-01');
    expect(windowOf(moveView(usual, -500, NOW, first), NOW, first).from).toBe(first);
    // History shorter than the range: there is nowhere to go.
    expect(moveView(usual, -5, NOW, t('2026-11-01'))).toBe(usual);
  });

  it('moves a custom range without changing its length', () => {
    const custom = withDates(usual, '2026-06-01', '2026-06-30', NOW);
    if (typeof custom === 'string') throw new Error(custom);
    // A range that fits still does in shorter months, so the address of every view on the chart opens it again.
    const october = withDates(withInterval(usual, '1h'), '2026-10-01', '2026-10-31', NOW);
    if (typeof october === 'string') throw new Error(october);
    const moved = moveView(october, -161, NOW, null);
    expect(viewFromQuery(viewToQuery(moved, ETH), ETH)).toEqual(moved);
    expect(moveView(custom, -10, NOW, null)).toMatchObject({ from: t('2026-05-22'), to: t('2026-06-21') });
  });
});

describe('the page address', () => {
  it('is empty for the default view and brings every other one back', () => {
    expect(viewToQuery(usual, ETH)).toBe('');
    const view = { ...withRange(withInterval(usual, '1h'), '1m'), source: { kind: 'provider' as const, name: 'okx' }, to: t('2026-11-01'), hidden: ['volume' as const], table: true };
    expect(viewFromQuery(viewToQuery(view, ETH), ETH)).toEqual(view);
    const custom = withDates(usual, '2026-06-01', '2026-06-30', NOW);
    if (typeof custom === 'string') throw new Error(custom);
    expect(viewFromQuery(viewToQuery(custom, ETH), ETH)).toEqual(custom);
  });

  it.each([
    'interval=4h', 'interval=5m', 'range=all', 'range=forever', 'provider=kraken', 'policy=', 'to=soon', 'to=1066-01-01',
    'range=custom', 'range=custom&from=2020-01-01&to=2026-01-01', 'range=custom&from=2026-02-01&to=2026-01-01',
  ])('falls back to what the catalogue offers: %s', (query) => {
    expect(viewFromQuery(query, ETH)).toEqual(usual);
  });

  it('takes another policy or provider where an asset has no house policy', () => {
    expect(defaultView({ ...ETH, policies: ['blended'] }).source).toEqual({ kind: 'policy', name: 'blended' });
    expect(defaultView({ ...ETH, policies: [] }).source).toEqual({ kind: 'provider', name: 'coinbase' });
  });
});

describe('the bars that have been read', () => {
  const block = days('2026-11-01', '2026-12-01');

  it('replaces what was read again and keeps the rest', () => {
    const merged = mergeBlock(block, days('2026-11-28', '2026-12-05', { version: 2 }), NOW);
    expect([merged.from, merged.to]).toEqual([t('2026-11-01'), t('2026-12-05')]);
    expect(merged.bars).toHaveLength(34);
    expect(merged.bars.map((b) => b.version).slice(25, 29)).toEqual([1, 1, 2, 2]);
  });

  it('SC-AP-05: a bar in progress stays, as waiting, until its closed bar is there', () => {
    const before = days('2026-12-13', '2026-12-15');
    const open = { ...before, bars: [before.bars[0], { ...before.bars[1], closed: false }] };
    const next = days('2026-12-15', '2026-12-16', { closed: false });
    const turned = mergeBlock(open, { from: before.from, to: next.to, bars: [before.bars[0], ...next.bars] }, t('2026-12-15'));
    expect(turned.bars.map((b) => barNotes(b, t('2026-12-15')))).toEqual([[], ['Waiting for the closed bar'], ['In progress']]);
    const closed = mergeBlock(turned, days('2026-12-14', '2026-12-15'), t('2026-12-15'));
    expect(closed.bars.map((b) => b.closed)).toEqual([true, true, false]);
  });

  it('never joins stretches with unread time between them', () => {
    const later = days('2026-12-10', '2026-12-12');
    expect(mergeBlock(block, later, NOW)).toBe(later);
  });

  it('reads only what is missing, older bars a window at a time, and nothing before the first bar', () => {
    const want = { from: t('2026-10-25'), to: t('2026-11-24') };
    expect(missingPart(block, { from: t('2026-11-10'), to: t('2026-12-01') }, '1d', null)).toBeNull();
    expect(missingPart(block, want, '1d', null)).toEqual({ from: t('2026-10-02'), to: t('2026-11-01') });
    expect(missingPart(block, want, '1d', t('2026-10-20'))).toEqual({ from: t('2026-10-20'), to: t('2026-11-01') });
    expect(missingPart(block, want, '1d', t('2026-11-01'))).toBeNull();
    expect(missingPart(block, { from: t('2026-11-02'), to: t('2026-12-02') }, '1d', null)).toEqual({ from: t('2026-12-01'), to: t('2026-12-02') });
  });

  it('reads the newest bars from the last closed one with a market price', () => {
    const window = { from: t('2026-11-01'), to: t('2026-12-03') };
    const later = mergeBlock(block, days('2026-12-01', '2026-12-03', { calculated: true }), NOW);
    expect(tailStart(later, window)).toBe(t('2026-11-30'));
    expect(barsIn(later, { from: t('2026-11-30'), to: t('2026-12-02') })).toHaveLength(2);
  });

  it('SC-AP-07: neighbouring calculated bars are one stretch, and their note says why', () => {
    const { bars } = mergeBlock(mergeBlock(block, days('2026-11-05', '2026-11-08', { calculated: true, source: null }), NOW), days('2026-11-20', '2026-11-21', { calculated: true }), NOW);
    expect(calculatedRuns(bars, 86_400_000).map((r) => r.length)).toEqual([3, 1]);
    expect(barNotes(bars[4], 0)).toEqual(['Calculated: no provider data']);
    expect(barNotes({ ...bars[0], corrected: true, incomplete: true, closed: false }, bars[0].time)).toEqual(['In progress', 'Corrected', 'Incomplete']);
  });
});
