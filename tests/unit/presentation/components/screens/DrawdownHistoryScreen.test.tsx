/**
 * Screen F scenarios (TSE app_drawdown_ltv_history_screen_spec.md S6): SC-DH-01, 03, 04, 11, 12, 13, 15, 16, 17,
 * 18 and 19. Margin call scenarios (05 to 08) wait for the Margin Monitor; model validation (09, 10) is outside the
 * MVP slice.
 */

import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from '@jest/globals';
import { DrawdownHistoryScreen, HISTORY_NOTE, histogram } from '@/presentation/components/screens/DrawdownHistoryScreen';
import { bffError, fakeScreenClient, LTV } from './fakeScreenClient';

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

  it('SC-DH-18: margin calls and model validation show as unavailable', async () => {
    show();
    expect(await screen.findByText(/Margin call history unavailable/)).toBeInTheDocument();
    expect(screen.getByText(/Model validation data unavailable/)).toBeInTheDocument();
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
