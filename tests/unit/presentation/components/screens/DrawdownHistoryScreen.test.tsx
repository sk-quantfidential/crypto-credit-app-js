/**
 * Screen F scenarios (TSE app_drawdown_ltv_history_screen_spec.md v0.4.1 S6): SC-DH-01, 03 to 08, 11, 12, 13,
 * 15 to 19. Model validation (09, 10) is outside the MVP slice.
 */

import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from '@jest/globals';
import { DrawdownHistoryScreen, HISTORY_NOTE, histogram } from '@/presentation/components/screens/DrawdownHistoryScreen';
import { bffError, fakeScreenClient, LTV, MARGIN_CALLS } from './fakeScreenClient';

const NOW = () => new Date('2026-12-14T09:00:00Z');

function show(client = fakeScreenClient()) {
  render(<DrawdownHistoryScreen client={client} now={NOW} />);
  return client;
}

describe('Screen F, Drawdown & LTV History', () => {
  it('loads the trailing 12 months for the whole portfolio', async () => {
    const client = show();
    expect(await screen.findByTestId('ltv-scope')).toHaveTextContent('Portfolio aggregate (all assets)');
    expect(client.ltvCalls[0]).toEqual({
      startDate: '2025-12-14',
      endDate: '2026-12-14',
      loanId: undefined,
      asset: undefined,
      includeRegimeOverlay: true,
    });
    expect(client.drawdownCalls[0]).toEqual({ startDate: '2025-12-14', endDate: '2026-12-14', asset: undefined });
    expect(screen.getByText(HISTORY_NOTE)).toBeInTheDocument();
  });

  it('SC-DH-01: the four margin levels are labelled', async () => {
    show();
    const levels = await screen.findByTestId('margin-levels');
    expect(levels).toHaveTextContent('Initial LTV: 52.0%');
    expect(levels).toHaveTextContent('Maintenance (margin call): 66.0%');
    expect(levels).not.toHaveTextContent('Margin Call:');
    expect(levels).toHaveTextContent('Liquidation: 86.0%');
    expect(levels).toHaveTextContent('Regime NORMAL from 2025-12-14');
  });

  it('SC-DH-03: drawdowns sorted by max drawdown, banded', async () => {
    show();
    const rows = await screen.findAllByTestId('drawdown-row');
    expect(within(rows[0]).getByText('25.0%')).toHaveStyle({ background: '#e67e22' });
    expect(rows[0]).toHaveTextContent('LOAN-001');
    expect(rows[0]).toHaveTextContent('Not recovered');
    expect(rows[1]).toHaveTextContent('12.0%');
    expect(rows[1]).toHaveTextContent('48h');
  });

  it('SC-DH-04: 5-point bins to 60%, with no predicted distribution in the MVP', async () => {
    show();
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

  it('SC-DH-11: a loan drills down and back', async () => {
    const client = fakeScreenClient();
    client.ltv = [LTV, { ...LTV, loanId: 'LOAN-001', asset: 'BTC' }, LTV];
    show(client);
    const rows = await screen.findAllByTestId('drawdown-row');
    fireEvent.click(within(rows[0]).getByRole('button', { name: 'LOAN-001' }));
    expect(await screen.findByText('Loan LOAN-001 (BTC)', { exact: false })).toBeInTheDocument();
    expect(client.ltvCalls.at(-1)?.loanId).toBe('LOAN-001');
    fireEvent.click(screen.getByRole('button', { name: 'Back to Portfolio' }));
    await waitFor(() => expect(client.ltvCalls.at(-1)?.loanId).toBeUndefined());
  });

  it('the asset filter and regime overlay go to the BFF', async () => {
    const client = show();
    await screen.findByTestId('ltv-scope');
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'SOL' } });
    await waitFor(() => expect(client.ltvCalls.at(-1)?.asset).toBe('SOL'));
    expect(client.drawdownCalls.at(-1)?.asset).toBe('SOL');
    fireEvent.click(screen.getByLabelText('Show regime overlay'));
    await waitFor(() => expect(client.ltvCalls.at(-1)?.includeRegimeOverlay).toBe(false));
  });

  it('SC-DH-12 and 13: invalid ranges are refused before any call', async () => {
    const client = show();
    await screen.findByTestId('ltv-scope');
    const calls = client.ltvCalls.length;
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('End date cannot be in the future');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2023-01-01' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Maximum date range is 36 months');
    expect(client.ltvCalls).toHaveLength(calls);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(client.ltvCalls.at(-1)).toMatchObject({ startDate: '2026-01-01', endDate: '2026-12-01' }));
  });

  it('SC-DH-15: without risk.read the screen says so', async () => {
    const client = fakeScreenClient();
    client.ltv = [bffError(403, 'FORBIDDEN')];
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
    client.ltv = [LTV, bffError(500, 'INTERNAL'), LTV];
    show(client);
    await screen.findByTestId('ltv-scope');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Data Load Error')).toBeInTheDocument();
    expect(screen.getByTestId('ltv-scope')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText('Data Load Error')).not.toBeInTheDocument());
  });

  it('SC-DH-05: one marker per call, coloured by outcome, open calls hollow', async () => {
    show();
    const markers = await screen.findAllByTestId('margin-call-marker');
    expect(markers).toHaveLength(5);
    const open = markers.find((m) => m.dataset.outcome === 'OPEN')!;
    expect(open).toHaveAttribute('data-hollow', 'true');
    expect(open.style.backgroundColor).toBe('');
    expect(open).toHaveAttribute('aria-label', 'LOAN-005, trigger LTV 72.0%, cure time \u2014, Open');
    const cured = markers.find((m) => m.dataset.outcome === 'CURED')!;
    expect(cured).toHaveAttribute('data-hollow', 'false');
    expect(cured.style.backgroundColor).toBe('rgb(39, 174, 96)');
    const cleared = markers.find((m) => m.dataset.outcome === 'CLEARED_BY_EXCEPTION')!;
    expect(cleared.style.backgroundColor).toBe('rgb(149, 165, 166)');
  });

  it('SC-DH-06: rates from the counts, with open and cleared counts beside them', async () => {
    show();
    const rates = await screen.findByTestId('cure-rates');
    expect(rates).toHaveTextContent('Cure Rate: 40.0% (2/5)');
    expect(rates).toHaveTextContent('Partial Cure: 20.0% (1/5)');
    expect(rates).toHaveTextContent('Non-Cure: 0.0% (0/5)');
    expect(rates).toHaveTextContent('Open: 1');
    expect(rates).toHaveTextContent('Cleared by exception: 1');
  });

  it('SC-DH-07: cure times with the median and the policy deadline', async () => {
    show();
    expect(await screen.findByTestId('cure-time-histogram')).toBeInTheDocument();
    expect(screen.getByTestId('cure-notes')).toHaveTextContent('Median cure time 6.5h; policy cure deadline 24.0h');
  });

  it('SC-DH-08: borrower segments with count, average cure time and top-up', async () => {
    show();
    const rows = await screen.findAllByTestId('segment-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Insufficient data');
    expect(rows[0]).toHaveTextContent('4');
    expect(rows[0]).toHaveTextContent('6.5h');
    expect(rows[0]).toHaveTextContent('$4,466,667');
  });

  it('margin calls follow the filters and a loan drill-down', async () => {
    const client = show();
    await screen.findAllByTestId('drawdown-row');
    expect(client.marginCallCalls[0]).toEqual({ startDate: '2025-12-14', endDate: '2026-12-14', asset: undefined, loanId: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'LOAN-001' }));
    await waitFor(() => expect(client.marginCallCalls.at(-1)?.loanId).toBe('LOAN-001'));
  });

  it('margin call markers appear on the LTV chart legend', async () => {
    const client = fakeScreenClient();
    client.ltv = [{ ...LTV, marginEvents: [{ date: '2025-12-15', loanId: 'LOAN-001', triggerLtv: 0.7, outcome: 'CURED' }] }];
    show(client);
    expect(await screen.findByTestId('margin-event-count')).toHaveTextContent('1 margin call marker');
  });

  it('SC-DH-18: a failed margin call load leaves the other panels and model validation is unavailable', async () => {
    const client = fakeScreenClient();
    client.marginCalls = [bffError(503, 'MARGIN_CALL_SERVICE_UNAVAILABLE')];
    show(client);
    expect(await screen.findByRole('status')).toHaveTextContent('Margin call history unavailable');
    expect(screen.getByTestId('ltv-scope')).toBeInTheDocument();
    expect(screen.getByText(/Model validation data unavailable/)).toBeInTheDocument();
  });

  it('no margin calls in the period', async () => {
    const client = fakeScreenClient();
    client.marginCalls = [{ ...MARGIN_CALLS, totalCalls: 0, calls: [], cureTimeDistribution: [], borrowerSegments: [] }];
    show(client);
    expect(await screen.findByText('No margin calls in the selected period')).toBeInTheDocument();
    expect(screen.getByText('No borrower behaviour in the selected period')).toBeInTheDocument();
  });

  it('SC-DH-19: no data for the filters', async () => {
    const client = fakeScreenClient();
    client.ltv = [bffError(404, 'NO_DATA_FOR_PERIOD')];
    client.drawdowns = [bffError(404, 'NO_DATA_FOR_PERIOD')];
    show(client);
    expect(await screen.findAllByText('No data matches the selected filters')).toHaveLength(3);
    expect(screen.getByLabelText('Asset')).toBeEnabled();
  });
});
