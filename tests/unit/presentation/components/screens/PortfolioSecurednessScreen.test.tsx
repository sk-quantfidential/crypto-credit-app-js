/**
 * Screen A scenarios (TSE app_portfolio_securedness_screen_spec.md S6): SC-PS-01, 02, 04, 09, 10, 12, 13, 15, 16,
 * 19, 20, 21 and 22, plus ticking spot prices from the valuation stream. Calendar scenarios (06, 18, 23) show the
 * deferred panel; drill-downs (08) are outside the MVP slice.
 */

import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from '@jest/globals';
import { LIMITATION_NOTE, PortfolioSecurednessScreen } from '@/presentation/components/screens/PortfolioSecurednessScreen';
import { bffError, fakeScreenClient, portfolio, row } from './fakeScreenClient';

const NOW = () => new Date('2026-12-14T09:00:00Z');

function show(client = fakeScreenClient(), props: Partial<React.ComponentProps<typeof PortfolioSecurednessScreen>> = {}) {
  render(<PortfolioSecurednessScreen client={client} csrfToken="csrf-1" onOpenChart={() => {}} now={NOW} {...props} />);
  return client;
}

describe('Screen A, Portfolio Securedness', () => {
  it('SC-PS-01: the summary bar shows the aggregates', async () => {
    show();
    expect(await screen.findByTestId('total-notional')).toHaveTextContent('$150,000,000');
    expect(screen.getByTestId('aggregate-crv')).toHaveTextContent('$142,500,000');
    expect(screen.getByTestId('securedness-ratio')).toHaveTextContent('0.95');
    expect(screen.getByTestId('unsecured')).toHaveTextContent('$1,200,000');
    expect(screen.getByTestId('unsecured')).toHaveClass('text-danger');
    expect(screen.getByTestId('risk-counts')).toHaveTextContent('Green: 1');
    expect(screen.getByTestId('risk-counts')).toHaveTextContent('Amber: 0');
    expect(screen.getByTestId('risk-counts')).toHaveTextContent('Red: 1');
    expect(screen.queryByTestId('incomplete-count')).not.toBeInTheDocument();
    expect(screen.getByText(LIMITATION_NOTE)).toBeInTheDocument();
  });

  it('SC-PS-02: the table asks for securedness ascending and shows the spec columns', async () => {
    const client = show();
    const rows = await screen.findAllByTestId('loan-row');
    expect(rows).toHaveLength(2);
    expect(client.securednessCalls[0]).toMatchObject({ sortBy: 'securedness', sortDirection: 'ASC', regimeOverride: 'AUTO' });
    for (const name of ['Borrower', 'Loan Balance', 'Securedness', 'Unsecured', 'Margin Distance', 'Liquidation Horizon', 'Risk State', '24h Change']) {
      expect(screen.getByRole('columnheader', { name: new RegExp(name) })).toBeInTheDocument();
    }
    const second = within(rows[1]);
    expect(second.getByTestId('risk-state')).toHaveTextContent('Red');
    expect(second.getByText(/0\.88/)).toBeInTheDocument();
  });

  it('SC-PS-03: a Red badge names its driver and the row opens to every dimension', async () => {
    show();
    const rows = await screen.findAllByTestId('loan-row');
    const red = within(rows[1]);
    expect(red.getByTestId('risk-state')).toHaveTextContent('Red');
    expect(red.getByTestId('risk-state')).toHaveStyle({ background: '#c0392b' });
    expect(red.getByTestId('risk-drivers')).toHaveTextContent('Margin');
    expect(screen.queryByTestId('risk-dimensions')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Risk dimensions for LOAN-005' }));
    const dims = await screen.findAllByTestId('risk-dimension');
    expect(dims.map((d) => d.getAttribute('data-status'))).toEqual(['AMBER', 'RED', 'GREY']);
    expect(dims[1]).toHaveTextContent('Margin');
    expect(dims[1]).toHaveTextContent('margin call needed');
    expect(dims[2]).toHaveTextContent('Unknown');
    expect(dims[2]).toHaveTextContent('No payment or margin delivery records');
  });

  it('SC-PS-03: two Ambers show "Refresh due"; an incomplete state is dashed and marked', async () => {
    const client = fakeScreenClient();
    client.securedness = [
      portfolio({
        loans: [
          row({ loanId: 'LOAN-004', riskState: 'AMBER', riskReview: 'PERFORMANCE_REFRESH', riskStateDrivers: ['MARGIN', 'BORROWER'] }),
          // Green with low securedness: the screen shows the BFF's state, never one derived from securedness.
          row({ loanId: 'LOAN-009', riskState: 'GREEN', riskStateComplete: false, securedness: 0.7 }),
        ],
      }),
    ];
    show(client);
    const rows = await screen.findAllByTestId('loan-row');
    expect(within(rows[0]).getByTestId('risk-state')).toHaveTextContent('Amber');
    expect(within(rows[0]).getByTestId('risk-review')).toHaveTextContent('Refresh due');
    expect(within(rows[0]).getByTestId('risk-drivers')).toHaveTextContent('Margin, Borrower');
    const incomplete = within(rows[1]).getByTestId('risk-state');
    expect(incomplete).toHaveTextContent('Green (incomplete)');
    expect(incomplete).toHaveAttribute('data-complete', 'false');
    expect(incomplete.style.outline).toContain('dashed');
  });

  it('sorting a column asks the BFF again, toggling direction', async () => {
    const client = show();
    await screen.findAllByTestId('loan-row');
    fireEvent.click(screen.getByRole('button', { name: /Loan Balance/ }));
    await waitFor(() => expect(client.securednessCalls.at(-1)).toMatchObject({ sortBy: 'loan_balance', sortDirection: 'ASC' }));
    fireEvent.click(screen.getByRole('button', { name: /Loan Balance/ }));
    await waitFor(() => expect(client.securednessCalls.at(-1)).toMatchObject({ sortBy: 'loan_balance', sortDirection: 'DESC' }));
  });

  it('SC-PS-04: the waterfall lists deteriorated loans', async () => {
    show();
    const waterfall = await screen.findByTestId('waterfall');
    expect(within(waterfall).getAllByRole('listitem')).toHaveLength(1);
    expect(waterfall).toHaveTextContent('LOAN-005');
    expect(waterfall).toHaveTextContent('-0.08');
  });

  it('SC-PS-09: a regime override is sent and shown in the header', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio(), portfolio({ regime: 'stress', regimeIsOverride: true })];
    show(client);
    await screen.findAllByTestId('loan-row');
    fireEvent.change(screen.getByLabelText('Regime override'), { target: { value: 'STRESS' } });
    await waitFor(() => expect(screen.getByTestId('regime')).toHaveTextContent('Regime: STRESS (override)'));
    expect(client.securednessCalls.at(-1)?.regimeOverride).toBe('STRESS');
  });

  it('SC-PS-13: a rejected override leaves the previous selection', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio(), bffError(400, 'INVALID_FILTER', 'Unknown regime_override'), portfolio()];
    show(client);
    await screen.findAllByTestId('loan-row');
    fireEvent.change(screen.getByLabelText('Regime override'), { target: { value: 'SEVERE_STRESS' } });
    expect(await screen.findByText('Unknown regime_override')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Regime override')).toHaveValue('AUTO'));
  });

  it('SC-PS-10: filters go to the BFF, and borrower search on submit', async () => {
    const client = show();
    await screen.findAllByTestId('loan-row');
    fireEvent.click(screen.getByLabelText('Red'));
    await waitFor(() => expect(client.securednessCalls.at(-1)?.riskStates).toEqual(['RED']));
    fireEvent.click(screen.getByLabelText('ETH'));
    await waitFor(() => expect(client.securednessCalls.at(-1)?.assets).toEqual(['ETH']));
    fireEvent.change(screen.getByLabelText('Borrower search'), { target: { value: ' capital ' } });
    fireEvent.submit(screen.getByLabelText('Borrower search'));
    await waitFor(() => expect(client.securednessCalls.at(-1)?.borrower).toBe('capital'));
  });

  it('SC-PS-12: an empty portfolio says so', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio({ loans: [], deterioration: [] })];
    show(client);
    expect(await screen.findByText('No active loans')).toBeInTheDocument();
    expect(screen.getByText('No loan deteriorated in the last 24 hours')).toBeInTheDocument();
  });

  it('SC-PS-15: without the portfolio role the screen says so', async () => {
    const client = fakeScreenClient();
    client.securedness = [bffError(403, 'FORBIDDEN')];
    show(client);
    expect(await screen.findByText('You do not have permission to view the portfolio')).toBeInTheDocument();
  });

  it('SC-PS-16: market data age is shown and coloured', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio({ marketDataAgeSeconds: 90 })];
    show(client);
    const freshness = await screen.findByTestId('freshness');
    expect(freshness).toHaveTextContent('1m 30s ago');
    expect(freshness).toHaveAttribute('data-freshness', 'amber');
  });

  it('SC-PS-19: a failed first load offers Retry', async () => {
    const client = fakeScreenClient();
    client.securedness = [bffError(500, 'INTERNAL'), portfolio()];
    show(client);
    expect(await screen.findByText('Unable to load portfolio data')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findAllByTestId('loan-row')).toHaveLength(2);
  });

  it('SC-PS-20: a failed refresh keeps the data and shows a banner', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio(), bffError(503, 'DEPENDENCY_UNAVAILABLE')];
    show(client);
    await screen.findAllByTestId('loan-row');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/Connection Error/)).toHaveTextContent('2026-12-14T09:00:00.000Z');
    expect(screen.getAllByTestId('loan-row')).toHaveLength(2);
  });

  it('SC-PS-21: a request over the timeout is cancelled', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio(), 'hang'];
    show(client, { timeoutMs: 50 });
    await screen.findAllByTestId('loan-row');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText(/Request Timeout/)).toBeInTheDocument();
    expect(client.signals.at(-1)?.aborted).toBe(true);
    expect(screen.getAllByTestId('loan-row')).toHaveLength(2);
  });

  it('SC-PS-22: CRV unavailable shows dashes and a notice', async () => {
    const client = fakeScreenClient();
    client.securedness = [
      portfolio({
        loans: [row({ crv: null, securedness: null, unsecuredAmount: null })],
        summary: { ...portfolio().summary, aggregateCrv: null, portfolioSecurednessRatio: null, totalUnsecuredExposure: null },
      }),
    ];
    show(client);
    expect(await screen.findByTestId('securedness-ratio')).toHaveTextContent('CRV data unavailable');
    expect(screen.getAllByTitle('CRV Service is temporarily unavailable')).toHaveLength(2);
  });

  it('calendar events are shown as not yet available', async () => {
    show();
    expect(await screen.findByText('Calendar data unavailable')).toBeInTheDocument();
  });

  it('marks a concentration breach', async () => {
    show();
    const items = within(await screen.findByTestId('concentration')).getAllByRole('listitem');
    expect(items[1]).toHaveAttribute('data-breach', 'true');
    expect(items[0]).toHaveTextContent('BTC: $43,000,000 (44.8%), 4 loans');
  });

  it('spot prices tick from the valuation stream', async () => {
    const client = show();
    await screen.findAllByTestId('loan-row');
    // The page opens its one stream once the Market Prices panel knows its assets.
    await waitFor(() => expect(client.streams).toHaveLength(1));
    expect(client.streams[0].request).toEqual({ valuations: true, priceAssets: ['BTC', 'ETH', 'SOL', 'XRP'] });
    act(() =>
      client.emit({
        loanId: 'LOAN-001',
        asset: 'BTC',
        price: '96123.45',
        collateralValueUsd: '30759504.00',
        ltv: '0.487650',
        distanceToMarginCallPct: '30.34',
        priceEventTime: '2026-12-14T09:00:01Z',
        stale: false,
      }),
    );
    const spot = within(screen.getAllByTestId('loan-row')[0]).getByTestId('spot-price');
    expect(spot).toHaveTextContent('$96,123.45');
    expect(spot).toHaveAttribute('data-live', 'true');
  });

  it('hosts the Market Prices panel between the summary and the loans', async () => {
    show();
    await screen.findAllByTestId('price-row');
    expect(screen.getAllByRole('region').slice(0, 3).map((r) => r.getAttribute('aria-label'))).toEqual([
      'Portfolio summary',
      'Market prices',
      'Loans',
    ]);
  });

  it('SC-AP-12: without prices for the panel, the loans and their stream still work', async () => {
    const client = fakeScreenClient();
    client.fail.prices = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    show(client);
    expect(await screen.findByText(/Prices are unavailable/)).toBeInTheDocument();
    expect(screen.getAllByTestId('loan-row')).toHaveLength(2);
    expect(client.streams.at(-1)?.request).toEqual({ valuations: true, priceAssets: [] });
  });

  it('wires the panel to the page: live prices, the CSRF token and the chart', async () => {
    const opened: string[] = [];
    const client = show(fakeScreenClient(), { onOpenChart: (symbol) => opened.push(symbol) });
    const rows = await screen.findAllByTestId('price-row');
    await waitFor(() => expect(client.streams).toHaveLength(1));
    act(() => client.streams[0].handlers.onOpen?.());
    act(() => client.emitPrice({ asset: 'XRP', price: '123.45' }));
    expect(rows[0]).toHaveTextContent('123.45');
    // A new stream starts with nothing remembered from the one before.
    act(() => client.streams[0].handlers.onOpen?.());
    expect(rows[0]).not.toHaveTextContent('123.45');
    fireEvent.doubleClick(rows[0]);
    expect(opened).toEqual(['XRP']);
    fireEvent.click(screen.getByRole('button', { name: 'Edit list' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove XRP' }));
    await waitFor(() => expect(client.saves).toHaveLength(1));
    expect(client.saves[0].csrfToken).toBe('csrf-1');
  });
});
