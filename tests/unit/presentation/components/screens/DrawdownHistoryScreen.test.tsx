/**
 * Screen F scenarios (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 S6). Model validation (09, 10) is outside the
 * MVP slice.
 */

import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { ASK_AGAIN_MS, DrawdownHistoryScreen, HISTORY_NOTE } from '@/presentation/components/screens/DrawdownHistoryScreen';
import { CALCULATED_TEXT, CALLS_NOT_DRAWN, CALLS_UNREADABLE } from '@/presentation/components/screens/HistoryPanel';
import { histogram } from '@/presentation/components/screens/MoreAnalysis';
import { DISTANCE, LTV, MARGIN_CALLS, bffError, fakeScreenClient } from './fakeScreenClient';

const NOW = () => new Date('2026-12-14T09:00:00Z');
const YEAR = { startDate: '2025-12-14', endDate: '2026-12-14', knownAt: undefined };

function show(client = fakeScreenClient()) {
  render(<DrawdownHistoryScreen client={client} now={NOW} />);
  return client;
}

async function showLoan(client = fakeScreenClient()) {
  show(client);
  await screen.findByTestId('distance-chart');
  fireEvent.change(screen.getByLabelText('Loan'), { target: { value: 'LOAN-001' } });
  await screen.findByTestId('loan-title');
  return client;
}

async function openMoreAnalysis() {
  await screen.findByTestId('distance-chart');
  const details = screen.getByText(/^More analysis/).closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
}

const lineOf = (loanId: string) => screen.getAllByTestId('distance-line').find((l) => l.dataset.loan === loanId)!;

describe('Screen F, portfolio view', () => {
  it('loads the trailing 12 months of every loan, and no portfolio average', async () => {
    const client = show();
    await screen.findByTestId('distance-chart');
    expect(client.distanceCalls).toEqual([{ ...YEAR, asset: undefined }]);
    expect(client.drawdownCalls).toEqual([{ ...YEAR, asset: undefined }]);
    expect(client.marginCallCalls).toEqual([{ ...YEAR, asset: undefined }]);
    expect(client.ltvCalls).toEqual([]);
    expect(screen.getByText(HISTORY_NOTE)).toBeInTheDocument();
  });

  it('SC-DH-01h: a line per loan, the nearest highlighted and named', async () => {
    show();
    expect(await screen.findByTestId('nearest-loan')).toHaveTextContent('LOAN-005 Crypto Trading Group is 7.4% past its margin call');
    expect(screen.getAllByTestId('distance-line')).toHaveLength(3);
    expect(lineOf('LOAN-005')).toHaveAttribute('data-nearest', 'true');
    expect(lineOf('LOAN-001')).toHaveAttribute('data-nearest', 'false');
    expect(within(lineOf('LOAN-001')).getByText('LOAN-001')).toBeInTheDocument();
    expect(within(lineOf('LOAN-006')).getByText('LOAN-006 closed')).toBeInTheDocument();
    expect(screen.getByText('0% Margin call')).toBeInTheDocument();
  });

  it('SC-DH-01h: a loan short of its margin call says how far the price can fall', async () => {
    const client = fakeScreenClient();
    client.distance = [{ ...DISTANCE, lines: [DISTANCE.lines[2]] }];
    show(client);
    expect(await screen.findByTestId('nearest-loan')).toHaveTextContent('is nearest to its margin call: the price can fall 29.5%');
  });

  it('SC-DH-01c: a loan\u2019s line breaks where it has no price', async () => {
    const client = fakeScreenClient();
    const line = { ...DISTANCE.lines[2], gaps: [{ start: '2026-05-01T00:00:00Z', end: '2026-05-03T00:00:00Z' }] };
    client.distance = [{ ...DISTANCE, lines: [line] }];
    show(client);
    await screen.findByTestId('distance-chart');
    const paths = [...lineOf('LOAN-001').querySelectorAll('[data-calculated]')].map((p) => p.getAttribute('d'));
    expect(paths).toHaveLength(2);
    expect(paths.every((d) => !d!.includes('L'))).toBe(true);
  });

  it('SC-DH-01h: every loan is named, however many there are', async () => {
    const client = fakeScreenClient();
    client.distance = [{ ...DISTANCE, lines: Array.from({ length: 40 }, (_, i) => ({ ...DISTANCE.lines[2], loanId: `L-${i}` })) }];
    show(client);
    const chart = await screen.findByTestId('distance-chart');
    const heights = [...Array(40).keys()].map((i) => Number(within(chart).getByText(`L-${i}`).getAttribute('y'))).sort((a, b) => a - b);
    expect(heights[0]).toBeGreaterThan(0);
    expect(heights[39]).toBeLessThan(Number(chart.getAttribute('height')));
    heights.slice(1).forEach((y, i) => expect(y - heights[i]).toBeGreaterThanOrEqual(13.9));
  });

  it('SC-DH-01i: a calculated price is dashed and explained', async () => {
    show();
    await screen.findByTestId('distance-chart');
    expect(lineOf('LOAN-005').querySelector('[data-calculated="true"]')).toHaveAttribute('stroke-dasharray', '2 3');
    expect(lineOf('LOAN-001').querySelector('[data-calculated="true"]')).toBeNull();
    expect(screen.getByText(CALCULATED_TEXT)).toBeInTheDocument();
  });

  it('SC-DH-01k: the loans table, in the order of the BFF', async () => {
    show();
    const rows = await screen.findAllByTestId('loan-row');
    expect(rows.map((r) => within(r).getByRole('button').textContent)).toEqual(['LOAN-009', 'LOAN-005', 'LOAN-001', 'LOAN-006']);
    expect(rows[0]).toHaveTextContent('No price');
    expect(within(rows[1]).getByText('7.4% past')).toHaveStyle({ background: '#a12f2f' });
    expect(rows[1]).toHaveTextContent('75.2%');
    expect(rows[2]).toHaveTextContent('LOAN-001Crypto Capital PartnersBTC29.5%49.3%70.0%25.0%2');
    expect(within(rows[2]).getByText('25.0%')).toHaveStyle({ background: '#e67e22' });
    expect(rows[3]).toHaveTextContent('Closed 18 Jun 2026');
  });

  it('SC-DH-05 and 01e: the margin calls, newest first', async () => {
    show();
    const rows = await screen.findAllByTestId('margin-call-row');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('11 Dec 2026 08:00');
    expect(rows[0]).toHaveTextContent('Open, nothing received');
    expect(rows[4]).toHaveTextContent('Cured, needs reviewMade on loan records that were later corrected');
    expect(rows[3]).toHaveTextContent('Cured8h$6,200,000$6,200,000');
  });

  it.each([
    ['the chart', () => fireEvent.click(lineOf('LOAN-001'))],
    ['the loans table', () => fireEvent.click(screen.getByRole('button', { name: 'LOAN-001' }))],
  ])('SC-DH-11: a loan opens from %s, and goes back', async (_, open) => {
    const client = show();
    await screen.findByTestId('distance-chart');
    open();
    expect(await screen.findByTestId('loan-title')).toHaveTextContent('LOAN-001 Crypto Capital Partners, BTC');
    expect(client.ltvCalls).toEqual([{ ...YEAR, loanId: 'LOAN-001' }]);
    expect(client.marginCallCalls.at(-1)?.loanId).toBe('LOAN-001');
    fireEvent.click(screen.getByRole('button', { name: 'Back to Portfolio' }));
    expect(await screen.findByTestId('distance-chart')).toBeInTheDocument();
  });

  it('the asset filter goes to the BFF and leaves the loan view', async () => {
    const client = await showLoan();
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'SOL' } });
    await waitFor(() => expect(client.distanceCalls.at(-1)?.asset).toBe('SOL'));
    expect(client.drawdownCalls.at(-1)?.asset).toBe('SOL');
    expect(await screen.findByTestId('distance-chart')).toBeInTheDocument();
  });
});

describe('Screen F, More analysis', () => {
  it('is closed until the user opens it', async () => {
    show();
    await screen.findByTestId('distance-chart');
    expect(screen.queryByTestId('drawdown-row')).not.toBeInTheDocument();
    await openMoreAnalysis();
    expect(await screen.findAllByTestId('drawdown-row')).toHaveLength(2);
  });

  it('SC-DH-03: drawdowns sorted by max drawdown, banded', async () => {
    show();
    await openMoreAnalysis();
    const rows = await screen.findAllByTestId('drawdown-row');
    expect(within(rows[0]).getByText('25.0%')).toHaveStyle({ background: '#e67e22' });
    expect(rows[0]).toHaveTextContent('LOAN-001');
    expect(rows[0]).toHaveTextContent('Not recovered');
    expect(rows[1]).toHaveTextContent('12.0%');
    expect(rows[1]).toHaveTextContent('48h');
    expect(screen.getByText('No price, so not included: LOAN-009')).toBeInTheDocument();
  });

  it('SC-DH-04: 5-point bins to 60%, with no predicted distribution in the MVP', async () => {
    show();
    await openMoreAnalysis();
    expect(await screen.findByText(/2025-12-14 to 2026-12-14, 2 loans/)).toBeInTheDocument();
    expect(screen.getByText(/no predicted distribution/)).toBeInTheDocument();
    const bins = histogram([
      { lowerPct: 0.1, upperPct: 0.15, count: 1 },
      { lowerPct: 0.25, upperPct: 0.3, count: 2 },
      { lowerPct: 0.7, upperPct: 0.75, count: 1 },
    ]);
    expect(bins).toHaveLength(13);
    expect(bins[2]).toEqual({ label: '10%', count: 1 });
    expect(bins[5]).toEqual({ label: '25%', count: 2 });
    expect(bins[12]).toEqual({ label: '60%+', count: 1 });
  });

  it('SC-DH-05: one timeline marker per call, coloured by outcome, open calls hollow', async () => {
    show();
    await openMoreAnalysis();
    const markers = await screen.findAllByTestId('margin-call-marker');
    expect(markers).toHaveLength(5);
    const open = markers.find((m) => m.dataset.outcome === 'OPEN')!;
    expect(open).toHaveAttribute('data-hollow', 'true');
    expect(open.style.backgroundColor).toBe('');
    expect(open).toHaveAttribute('aria-label', 'LOAN-005, trigger LTV 72.0%, cure time \u2014, Open, nothing received');
    const cured = markers.filter((m) => m.dataset.outcome === 'CURED');
    expect(cured[0]).toHaveAttribute('data-hollow', 'true'); // needs review
    expect(cured[1].style.backgroundColor).toBe('rgb(46, 204, 113)');
    const cleared = markers.find((m) => m.dataset.outcome === 'CLEARED_BY_EXCEPTION')!;
    expect(cleared.style.backgroundColor).toBe('rgb(149, 165, 166)');
  });

  it('SC-DH-06: rates from the counts, with open and cleared counts beside them', async () => {
    show();
    await openMoreAnalysis();
    const rates = await screen.findByTestId('cure-rates');
    expect(rates).toHaveTextContent('Cure Rate: 40.0% (2/5)');
    expect(rates).toHaveTextContent('Partial Cure: 20.0% (1/5)');
    expect(rates).toHaveTextContent('Non-Cure: 0.0% (0/5)');
    expect(rates).toHaveTextContent('Open: 1');
    expect(rates).toHaveTextContent('Cleared by exception: 1');
  });

  it('SC-DH-07: cure times with the median and the policy deadline', async () => {
    show();
    await openMoreAnalysis();
    expect(await screen.findByTestId('cure-time-histogram')).toBeInTheDocument();
    expect(screen.getByTestId('cure-notes')).toHaveTextContent('Median cure time 6.5h; policy cure deadline 24.0h');
  });

  it('SC-DH-08: borrower segments with count, average cure time and top-up', async () => {
    show();
    await openMoreAnalysis();
    const rows = await screen.findAllByTestId('segment-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Insufficient data46.5h$4,466,667');
  });
});

describe('Screen F, loan view', () => {
  it('SC-DH-01: LTV and price with the loan\u2019s own levels, each named', async () => {
    await showLoan();
    const chart = screen.getByTestId('loan-chart');
    expect([...chart.querySelectorAll('[data-level]')].map((l) => l.getAttribute('data-level'))).toEqual(['Initial', 'Maintenance', 'Liquidation']);
    expect([...chart.querySelectorAll('[data-price-level]')].map((l) => l.getAttribute('data-price-level'))).toEqual(['Maintenance', 'Liquidation']);
    for (const [name, times] of [['LTV', 1], ['Price', 1], ['Initial', 1], ['Maintenance', 2], ['Liquidation', 2]] as const) {
      expect(within(chart).getAllByText(name)).toHaveLength(times);
    }
    fireEvent.click(screen.getByLabelText('Refund level'));
    expect(chart.querySelector('[data-level="Refund"]')).toBeInTheDocument();
  });

  it('SC-DH-01a: a top-up is a vertical step in the LTV and in the level prices', async () => {
    await showLoan();
    const chart = screen.getByTestId('loan-chart');
    const path = screen.getByTestId('ltv-line').querySelector('path')!.getAttribute('d')!;
    const xs = path.slice(1).split('L').map((pair) => pair.split(','));
    expect(xs[3][0]).toBe(xs[4][0]);
    expect(Number(xs[4][1])).toBeGreaterThan(Number(xs[3][1])); // down the screen: a lower LTV
    expect(chart.querySelector('[data-price-level="Maintenance"]')!.getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+H([\d.]+)V[\d.]+H[\d.]+$/);
    expect(chart.querySelector('[data-price-level="Maintenance"]')!.getAttribute('d')).toContain(`H${xs[3][0]}V`);
  });

  it('SC-DH-01c: before the loan and after it nothing is drawn, and the screen says why', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, closedAt: '2026-12-01T00:00:00Z' }];
    await showLoan(client);
    expect(screen.getByText('Not yet open')).toBeInTheDocument();
    expect(screen.getByText('Loan closed')).toBeInTheDocument();
    expect(screen.getByTestId('loan-figures')).toHaveTextContent('Closed 01 Dec 2026');
  });

  it('SC-DH-01c: a gap is shaded and named, and time before the first price is not a gap', async () => {
    const client = fakeScreenClient();
    const gaps = [
      { start: '2026-03-01T14:00:00Z', end: '2026-04-10T00:00:00Z' },
      { start: '2026-07-01T00:00:00Z', end: '2026-08-01T00:00:00Z' },
    ];
    client.ltv = [{ ...LTV, series: LTV.series.slice(2), firstAvailable: '2026-04-10T00:00:00Z', gaps }];
    await showLoan(client);
    expect(screen.getAllByTestId('price-gap')).toHaveLength(1);
    expect(screen.getByText('No price')).toBeInTheDocument();
    expect(screen.getByText('No prices before 10 Apr 2026')).toBeInTheDocument();
    expect(screen.getByTestId('ltv-line').querySelectorAll('path')).toHaveLength(2);
  });

  it('SC-DH-01i: a calculated price is dashed in both charts, in the legend and in the details', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, series: LTV.series.map((p, i) => (i === 6 ? { ...p, calculated: true } : p)) }];
    await showLoan(client);
    for (const line of ['ltv-line', 'price-line']) {
      expect(screen.getByTestId(line).querySelector('[data-calculated="true"]')).toHaveAttribute('stroke-dasharray', '2 3');
    }
    expect(screen.getByTestId('calculated-legend')).toHaveTextContent(CALCULATED_TEXT);
    expect(screen.getByTestId('details')).toHaveTextContent(CALCULATED_TEXT);
  });

  it('a repaid loan has no price at Maintenance, and its level prices stop', async () => {
    const client = fakeScreenClient();
    const [first, second] = LTV.levelSteps;
    client.ltv = [{ ...LTV, levelSteps: [first, { ...second, maintenancePrice: null, liquidationPrice: null }] }];
    await showLoan(client);
    expect(screen.getByTestId('details')).toHaveTextContent('Maintenance price \u2014Liquidation price \u2014');
    expect(screen.getByTestId('loan-chart').querySelector('[data-price-level="Maintenance"]')!.getAttribute('d')).not.toContain('V');
  });

  it('SC-DH-01d: the band does not cross a time with no price', async () => {
    const client = fakeScreenClient();
    const days = ['06', '07', '10', '11'].map((d) => ({ ...LTV.series[5], time: `2026-09-${d}T00:00:00Z` }));
    client.ltv = [{ ...LTV, series: days, gaps: [{ start: '2026-09-07T00:00:00Z', end: '2026-09-09T00:00:00Z' }] }];
    await showLoan(client);
    expect(screen.getAllByTestId('day-high-band')).toHaveLength(2);
  });

  it('SC-DH-01d: the daily view has the band and marks a day that passed Maintenance', async () => {
    await showLoan();
    expect(screen.getByTestId('day-high-band')).toBeInTheDocument();
    expect(screen.getAllByTestId('day-past-maintenance')).toHaveLength(1);
    expect(screen.getByLabelText('Legend')).toHaveTextContent('Daily close, UTC');
  });

  it('SC-DH-01d: the hourly view does not speak of days', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, interval: '1h', series: LTV.series.map((p) => ({ ...p, dayHighLtv: null, dayHighTime: null })) }];
    await showLoan(client);
    expect(screen.queryByTestId('day-high-band')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Legend')).toHaveTextContent('Hourly close, UTC');
    expect(screen.getByLabelText('Legend')).not.toHaveTextContent('Day');
  });

  it('SC-DH-01e: a corrected event and the call made before the correction', async () => {
    await showLoan();
    const markers = screen.getAllByTestId('event-marker');
    expect(markers.map((m) => m.dataset.corrected)).toEqual(['false', 'true']);
    expect(markers[1]).toHaveTextContent('Top-up +20 BTC (Corrected)');
    const rows = screen.getAllByTestId('loan-event-row');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('Corrected: first recorded as 2 BTC');
    expect(rows[0]).toHaveTextContent('corrected 20 Jun 2026 15:00');
    const calls = screen.getAllByTestId('margin-call-line');
    expect(calls.map((c) => c.dataset.review)).toEqual(['true', 'false']);
    expect(calls[0]).toHaveTextContent('? Margin call, cured, needs review');
    expect(calls[1]).toHaveTextContent('Margin call, open, nothing received');
  });

  it('SC-DH-01g: the balance basis', async () => {
    const client = fakeScreenClient();
    client.ltv = [LTV, { ...LTV, ltvBalanceBasis: 'principal_plus_interest' }];
    await showLoan(client);
    expect(screen.getByText('LTV on principal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('LTV on principal plus interest')).toBeInTheDocument();
  });

  it('SC-DH-01l: today\u2019s figures, distance first', async () => {
    await showLoan();
    const figures = within(screen.getByTestId('loan-figures'));
    expect(figures.getAllByRole('term').map((t) => t.textContent)[0]).toBe('Distance to margin call');
    expect(figures.getAllByRole('definition').map((d) => d.textContent)).toEqual([
      '29.5%', '49.3%', '70.0% / 90.0%', '$15,000,000', '320 BTC', '$95,000 / $66,964',
    ]);
    expect(screen.queryByText('Past Maintenance')).not.toBeInTheDocument();
  });

  it('SC-DH-01l: a loan past Maintenance says so', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, series: LTV.series.map((p, i) => (i === 6 ? { ...p, ltv: 0.752, distancePct: -7.4 } : p)) }];
    await showLoan(client);
    expect(screen.getByText('Past Maintenance')).toBeInTheDocument();
    expect(screen.getByTestId('loan-figures')).toHaveTextContent('7.4% past');
  });

  it('SC-DH-01l: the arrow keys and the pointer move one cursor, and the details follow', async () => {
    await showLoan();
    const details = screen.getByTestId('details');
    expect(details).toHaveTextContent('14 Dec 2026 00:00');
    expect(screen.queryByTestId('cursor')).not.toBeInTheDocument();
    const chart = screen.getByRole('slider');
    for (let i = 0; i < 2; i++) fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(details).toHaveTextContent('01 Jun 2026 10:00');
    expect(details).toHaveTextContent('Maintenance price $66,964');
    expect(screen.getByTestId('cursor')).toBeInTheDocument();
    fireEvent.keyDown(chart, { key: 'ArrowLeft' });
    expect(details).toHaveTextContent('01 Jun 2026 10:00, before the event');
    expect(details).toHaveTextContent('Maintenance price $71,429');
    expect(chart).toHaveAttribute('aria-valuetext', expect.stringContaining('01 Jun 2026 10:00: LTV 60.0%'));
    fireEvent.pointerLeave(screen.getByTestId('loan-chart'));
    expect(details).toHaveTextContent('14 Dec 2026 00:00');
  });

  it('SC-DH-02: the regime overlay is off until switched on', async () => {
    await showLoan();
    expect(screen.queryByTestId('regime-band')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Market regime'));
    const bands = screen.getAllByTestId('regime-band');
    expect(bands).toHaveLength(2);
    expect(bands[1].querySelector('rect')).toHaveAttribute('fill', '#f39c12');
    expect(bands[1].querySelector('line')).toBeInTheDocument();
    expect(screen.getByTestId('regimes')).toHaveTextContent('STRESS from 02 May 2026');
  });

  it('SC-DH-01m: calls the BFF could not read are not reported as none', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, marginEvents: [], marginEventsAvailable: false }];
    client.marginCalls = [bffError(503, 'MARGIN_CALL_SERVICE_UNAVAILABLE')];
    await showLoan(client);
    expect(screen.getByText(CALLS_NOT_DRAWN)).toBeInTheDocument();
    expect(screen.getByText(CALLS_UNREADABLE)).toBeInTheDocument();
    expect(screen.queryByText(/No margin calls/)).not.toBeInTheDocument();
  });
});

describe('Screen F, filters', () => {
  it('SC-DH-01f: as known on a past date, and back to the latest', async () => {
    const client = await showLoan();
    fireEvent.change(screen.getByLabelText('As known on'), { target: { value: '2026-12-09' } });
    expect(await screen.findByText('Showing the records as known on 09 Dec 2026')).toBeInTheDocument();
    expect(client.ltvCalls.at(-1)?.knownAt).toBe('2026-12-09T23:59:59Z');
    expect(screen.getByText(/Figures at the last price shown/)).toBeInTheDocument();
    expect(screen.queryByText('Price now / at Maintenance')).not.toBeInTheDocument();
    expect(client.marginCallCalls.at(-1)?.knownAt).toBe('2026-12-09T23:59:59Z');
    fireEvent.click(screen.getByRole('button', { name: 'Show latest' }));
    await waitFor(() => expect(screen.queryByText(/as known on 09/)).not.toBeInTheDocument());
    expect(client.ltvCalls.at(-1)?.knownAt).toBeUndefined();
  });

  it('a loan is asked for by its id alone, whatever the Asset filter says', async () => {
    const client = show();
    await screen.findByTestId('distance-chart');
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'BTC' } });
    expect(within(screen.getByLabelText('Loan')).getAllByRole('option')).toHaveLength(1);
    await waitFor(() => expect(within(screen.getByLabelText('Loan')).getAllByRole('option')).toHaveLength(5));
    fireEvent.click(screen.getByRole('button', { name: 'LOAN-001' }));
    await screen.findByTestId('loan-title');
    expect(client.marginCallCalls.at(-1)).toEqual({ ...YEAR, loanId: 'LOAN-001' });
  });

  it('SC-DH-01f: the banner stays when nothing was known then', async () => {
    const client = fakeScreenClient();
    client.distance = [DISTANCE, bffError(404, 'NO_DATA_FOR_PERIOD')];
    show(client);
    await screen.findByTestId('distance-chart');
    fireEvent.change(screen.getByLabelText('As known on'), { target: { value: '2026-12-09' } });
    expect(await screen.findByText('Showing the records as known on 09 Dec 2026')).toBeInTheDocument();
  });

  it('a future or half-typed As known on date asks nothing', async () => {
    const client = show();
    await screen.findByTestId('distance-chart');
    fireEvent.change(screen.getByLabelText('As known on'), { target: { value: '0202-12-09' } });
    fireEvent.change(screen.getByLabelText('As known on'), { target: { value: '2026-12-15' } });
    expect(screen.getByRole('alert')).toHaveTextContent('cannot be in the future');
    expect(client.distanceCalls).toHaveLength(1);
  });

  it('one click sets the last 30 or 60 days or the year', async () => {
    const client = show();
    await screen.findByTestId('distance-chart');
    fireEvent.click(screen.getByRole('button', { name: '30 days' }));
    await waitFor(() => expect(client.distanceCalls.at(-1)).toMatchObject({ startDate: '2026-11-15', endDate: '2026-12-14' }));
    expect(screen.getByLabelText('Start date')).toHaveValue('2026-11-15');
    fireEvent.click(screen.getByRole('button', { name: '1 year' }));
    await waitFor(() => expect(client.distanceCalls.at(-1)).toMatchObject({ startDate: '2025-12-14' }));
  });

  it('a range that ends before today does not call its last figures now', async () => {
    await showLoan();
    expect(screen.getByText('Price now / at Maintenance')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText(/Figures at the last price shown/)).toBeInTheDocument();
    expect(screen.queryByText('Price now / at Maintenance')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Portfolio' }));
    expect(await screen.findByText('Distance at end')).toBeInTheDocument();
  });

  it('SC-DH-12 and 13: invalid ranges are refused before any call', async () => {
    const client = show();
    await screen.findByTestId('distance-chart');
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('End date cannot be in the future');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2023-01-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Maximum date range is 36 months');
    expect(client.distanceCalls).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(client.distanceCalls.at(-1)).toMatchObject({ startDate: '2026-01-01', endDate: '2026-12-01' }));
  });
});

describe('Screen F, data state and failures', () => {
  afterEach(() => jest.useRealTimers());

  it('SC-DH-01j: while prices load it shows what there is and asks again until they are ready', async () => {
    jest.useFakeTimers();
    const client = fakeScreenClient();
    client.distance = [{ ...DISTANCE, historyStatus: 'LOADING' }, DISTANCE];
    show(client);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText('Loading price history')).toBeInTheDocument();
    expect(screen.getByTestId('distance-chart')).toBeInTheDocument();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS - 1));
    expect(client.distanceCalls).toHaveLength(1);
    await act(async () => jest.advanceTimersByTimeAsync(1));
    expect(client.distanceCalls).toHaveLength(2);
    expect(screen.queryByText('Loading price history')).not.toBeInTheDocument();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS * 3));
    expect(client.distanceCalls).toHaveLength(2);
  });

  it('SC-DH-01j: a loan whose prices load names no gap', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, historyStatus: 'LOADING', gaps: [{ start: '2026-07-01T00:00:00Z', end: '2026-08-01T00:00:00Z' }] }];
    await showLoan(client);
    expect(screen.getByText('Loading price history')).toBeInTheDocument();
    expect(screen.queryByText('No price')).not.toBeInTheDocument();
  });

  it('SC-DH-01j: prices that are not there yet keep what was shown, and it asks again', async () => {
    jest.useFakeTimers();
    const client = fakeScreenClient();
    client.distance = [DISTANCE, bffError(503, 'DEPENDENCY_UNAVAILABLE'), DISTANCE];
    show(client);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByText('Prices are not available yet. Trying again')).toBeInTheDocument();
    expect(screen.getByTestId('distance-chart')).toBeInTheDocument();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS));
    expect(screen.queryByText(/Trying again/)).not.toBeInTheDocument();
  });

  it('SC-DH-01j: one failed request does not end the wait for prices', async () => {
    jest.useFakeTimers();
    const client = fakeScreenClient();
    client.distance = [{ ...DISTANCE, historyStatus: 'LOADING' }, bffError(500, 'INTERNAL'), DISTANCE];
    show(client);
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS));
    expect(screen.getByText('Data Load Error')).toBeInTheDocument();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS));
    expect(client.distanceCalls).toHaveLength(3);
    expect(screen.queryByText('Data Load Error')).not.toBeInTheDocument();
  });

  it.each([
    ['are not there yet', 'DEPENDENCY_UNAVAILABLE', 2],
    ['cannot be read', 'INTERNAL', 1],
  ])('SC-DH-18: the distances show when the drawdown figures %s', async (_, error, requests) => {
    jest.useFakeTimers();
    const client = fakeScreenClient();
    client.drawdowns = [bffError(503, error)];
    show(client);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(screen.getByTestId('distance-chart')).toBeInTheDocument();
    expect(screen.getAllByTestId('loan-row')[2]).toHaveTextContent('70.0%Not known2');
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS));
    expect(client.drawdownCalls).toHaveLength(requests);
  });

  it('stops asking when the screen closes', async () => {
    jest.useFakeTimers();
    const client = fakeScreenClient();
    client.distance = [{ ...DISTANCE, historyStatus: 'LOADING' }];
    const { unmount } = render(<DrawdownHistoryScreen client={client} now={NOW} />);
    await act(async () => jest.advanceTimersByTimeAsync(0));
    unmount();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_AGAIN_MS * 2));
    expect(client.distanceCalls).toHaveLength(1);
  });

  it('SC-DH-15: without risk.read the screen says so', async () => {
    const client = fakeScreenClient();
    client.distance = [bffError(403, 'FORBIDDEN')];
    show(client);
    expect(await screen.findByText('Insufficient permissions to view loan performance data')).toBeInTheDocument();
  });

  it('SC-DH-16: data as of, green within a day', async () => {
    show();
    const asOf = await screen.findByTestId('as-of');
    expect(asOf).toHaveTextContent('Data as of: 14 Dec 2026, 00:00 UTC');
    expect(asOf).toHaveAttribute('data-freshness', 'fresh');
  });

  it('SC-DH-17: a failed load keeps what was shown and offers Retry', async () => {
    const client = fakeScreenClient();
    client.ltv = [bffError(500, 'INTERNAL'), LTV];
    show(client);
    await screen.findByTestId('distance-chart');
    fireEvent.click(screen.getByRole('button', { name: 'LOAN-001' }));
    expect(await screen.findByText('Data Load Error')).toBeInTheDocument();
    expect(screen.getByTestId('distance-chart')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByTestId('loan-title')).toBeInTheDocument();
    expect(screen.queryByText('Data Load Error')).not.toBeInTheDocument();
  });

  it('SC-DH-18 and 01m: without margin call records the rest shows, and no number of calls', async () => {
    const client = fakeScreenClient();
    client.marginCalls = [bffError(503, 'MARGIN_CALL_SERVICE_UNAVAILABLE')];
    show(client);
    expect(await screen.findByRole('status')).toHaveTextContent(CALLS_UNREADABLE);
    expect(screen.getAllByTestId('loan-row')[2]).toHaveTextContent('Not known');
    expect(screen.getByText(/Model validation data unavailable/)).toBeInTheDocument();
    await openMoreAnalysis();
    expect(await screen.findAllByText(CALLS_UNREADABLE)).toHaveLength(3);
  });

  it('no margin calls in the period', async () => {
    const client = fakeScreenClient();
    client.marginCalls = [{ ...MARGIN_CALLS, totalCalls: 0, calls: [], cureTimeDistribution: [], borrowerSegments: [] }];
    show(client);
    expect(await screen.findByText('No margin calls in the selected period')).toBeInTheDocument();
  });

  it('SC-DH-19: no data for the filters', async () => {
    const client = fakeScreenClient();
    client.distance = [bffError(404, 'NO_DATA_FOR_PERIOD')];
    show(client);
    expect(await screen.findAllByText('No data matches the selected filters')).toHaveLength(3);
    expect(screen.getByLabelText('Asset')).toBeEnabled();
  });

  it('loans whose prices give no drawdown still show', async () => {
    const client = fakeScreenClient();
    client.drawdowns = [bffError(404, 'NO_DATA_FOR_PERIOD')];
    show(client);
    expect(await screen.findAllByTestId('loan-row')).toHaveLength(4);
  });
});
