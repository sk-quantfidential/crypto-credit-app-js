/** Market Prices panel (TSE app_asset_prices_screen_spec.md v0.2.0): SC-AP-01 to 04, 06, 09 to 12, 14 and 15. */

import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import type { PriceFrame } from '@/application/dtos/marketPrices';
import { MarketPricesPanel } from '@/presentation/components/screens/MarketPricesPanel';
import { useScreenUpdates } from '@/presentation/components/screens/useScreenUpdates';
import { fakeMarketPrices, priceRow, type FakeMarketPrices } from './fakeMarketPricesClient';
import { bffError } from './fakeScreenClient';

let nowMs = Date.parse('2026-12-14T09:00:01Z');

/** Holds the page's stream for the panel, as Screen A does. */
function Host({ client, onOpenChart, ...rest }: { client: FakeMarketPrices; onOpenChart: (s: string) => void; retryMs?: number; pollMs?: number }) {
  const [assets, setAssets] = React.useState<readonly string[] | null>(null);
  const [live, setLive] = React.useState<Record<string, PriceFrame>>({});
  const updates = useScreenUpdates(client, assets && { valuations: false, priceAssets: assets }, {
    onPrice: (f) => setLive((all) => ({ ...all, [f.asset]: f })),
  }, 10);
  return (
    <MarketPricesPanel client={client} csrfToken="csrf-1" livePrices={live} updates={updates} onAssets={setAssets} onOpenChart={onOpenChart} now={() => new Date(nowMs)} {...rest} />
  );
}

function show(client = fakeMarketPrices(), props: { retryMs?: number; pollMs?: number } = {}) {
  const onOpenChart = jest.fn<(s: string) => void>();
  render(<Host client={client} onOpenChart={onOpenChart} {...props} />);
  return { client, onOpenChart };
}

const symbols = () => screen.getAllByTestId('price-row').map((r) => r.querySelector('td')?.textContent?.match(/^[A-Z]+?(?=\s|$)/)?.[0]);
const rowOf = async (symbol: string) => {
  await screen.findAllByTestId('price-row');
  return screen.getAllByTestId('price-row').find((r) => r.querySelector('td span')?.textContent === symbol)!;
};
const cell = (row: HTMLElement, column: string) => row.querySelector(`[data-column="${column}"]`) as HTMLElement;
const edit = async () => {
  await screen.findAllByTestId('price-row');
  fireEvent.click(screen.getByRole('button', { name: 'Edit list' }));
  await screen.findByText(/on your saved list/);
};

afterEach(() => {
  nowMs = Date.parse('2026-12-14T09:00:01Z');
});

describe('Market Prices panel', () => {
  it('SC-AP-01: loan collateral is always listed and cannot be removed', async () => {
    show();
    expect(within(await rowOf('BTC')).getByText('Loan collateral')).toBeInTheDocument();
    expect(symbols()).toEqual(['XRP', 'BTC', 'ETH', 'SOL']);
    await edit();
    expect(screen.getByRole('button', { name: 'Remove XRP' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove BTC' })).not.toBeInTheDocument();
    expect(within(await rowOf('BTC')).getByText('Always listed')).toBeInTheDocument();
  });

  it('SC-AP-02: double-click, Enter and the link open the same chart', async () => {
    const { onOpenChart } = show();
    const eth = await rowOf('ETH');
    fireEvent.doubleClick(eth);
    fireEvent.keyDown(eth, { key: 'Enter' });
    expect(onOpenChart.mock.calls).toEqual([['ETH'], ['ETH']]);
    const link = within(eth).getByRole('link', { name: 'Open chart for Ethereum' });
    expect(link).toHaveAttribute('href', '/market-prices/ETH');
    fireEvent.keyDown(link, { key: 'Enter' });
    fireEvent.doubleClick(link);
    expect(onOpenChart).toHaveBeenCalledTimes(2);
  });

  it('SC-AP-03: a change is saved on the server and nothing is kept in the browser', async () => {
    const { client } = show();
    await edit();
    fireEvent.change(screen.getByRole('combobox', { name: 'Add asset' }), { target: { value: 'COMP' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(client.saves).toHaveLength(1));
    expect(client.saves[0]).toMatchObject({ csrfToken: 'csrf-1', expectedRevision: 1, value: { assets: ['XRP', 'COMP'] } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Source' }));
    await waitFor(() => expect(client.saves).toHaveLength(2));
    expect(client.saves[1].expectedRevision).toBe(2);
    expect(client.saves[1].value.columns).toContain('SOURCE');
    await waitFor(() => expect(cell(screen.getAllByTestId('price-row')[1], 'SOURCE')).toHaveTextContent('Coinbase'));
    expect(symbols()).toEqual(['XRP', 'COMP', 'BTC', 'ETH', 'SOL']);
    expect(window.localStorage).toHaveLength(0);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('changes made quickly are all kept, one save after another', async () => {
    const { client } = show();
    await edit();
    fireEvent.click(screen.getByRole('button', { name: 'Move XRP down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move XRP down' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '24h volume' }));
    await waitFor(() => expect(client.book.saved).toMatchObject({ assets: ['BTC', 'ETH', 'XRP'], columns: expect.arrayContaining(['VOLUME_24H']) }));
    expect(client.saves.map((s) => s.expectedRevision)).toEqual(client.saves.map((_, i) => i + 1));
    expect(symbols()).toEqual(['BTC', 'ETH', 'XRP', 'SOL']);
  });

  it('keeps the keyboard focus on the control that moved the asset', async () => {
    show();
    await edit();
    screen.getByRole('button', { name: 'Move BTC up' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Move BTC up' }));
    // BTC is first now, so its Up button is off and Down takes over.
    expect(symbols()[0]).toBe('BTC');
    expect(screen.getByRole('button', { name: 'Move BTC down' })).toHaveFocus();
  });

  it('SC-AP-04: a price event updates the price, change and age without reading again', async () => {
    const client = fakeMarketPrices();
    client.book.rows.BTC = priceRow('BTC', { close24hAgo: '100.00' });
    show(client);
    const btc = await rowOf('BTC');
    await waitFor(() => expect(client.streams.at(-1)?.request.priceAssets).toEqual(['XRP', 'BTC', 'ETH', 'SOL']));
    const reads = client.priceReads;
    act(() => client.emitPrice({ asset: 'BTC', price: '103.50', eventTime: '2026-12-14T09:00:00.500Z' }));
    expect(cell(btc, 'PRICE')).toHaveTextContent('103.50');
    expect(cell(btc, 'CHANGE_24H')).toHaveTextContent('+3.50%');
    expect(cell(btc, 'PRICE_AGE')).toHaveTextContent('0 s');
    expect(client.priceReads).toBe(reads);
  });

  it('SC-AP-06: loans on another price policy are marked', async () => {
    const client = fakeMarketPrices();
    client.book.rows.BTC = priceRow('BTC', { loanCount: 4, otherPolicyLoanCount: 1 });
    show(client);
    expect(cell(await rowOf('BTC'), 'LOANS')).toHaveTextContent('41 loan uses another price source');
  });

  it('SC-AP-09: an asset no longer available shows no price and can be removed', async () => {
    const client = fakeMarketPrices();
    client.book.rows.XRP = priceRow('XRP', { available: false, price: null, priceEventTime: null });
    show(client);
    const xrp = await rowOf('XRP');
    expect(xrp).toHaveTextContent('No longer available');
    expect(within(xrp).queryByRole('link')).not.toBeInTheDocument();
    fireEvent.click(within(xrp).getByRole('button', { name: 'Remove XRP' }));
    await waitFor(() => expect(client.saves[0]?.value.assets).toEqual([]));
    expect(symbols()).toEqual(['BTC', 'ETH', 'SOL']);
    expect(client.streams.at(-1)?.request.priceAssets).toEqual(['BTC', 'ETH', 'SOL']);
  });

  it('SC-AP-10: a list changed in another window is not overwritten', async () => {
    const { client } = show();
    await edit();
    client.book.saved = { assets: ['ZEC'], columns: ['PRICE'] };
    client.book.revision = 2;
    fireEvent.click(screen.getByRole('button', { name: 'Remove XRP' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('changed in another window');
    await waitFor(() => expect(symbols()).toEqual(['ZEC', 'BTC', 'ETH', 'SOL']));
    expect(client.book.saved.assets).toEqual(['ZEC']);
    // Making the change again now works.
    fireEvent.click(screen.getByRole('button', { name: 'Remove ZEC' }));
    await waitFor(() => expect(client.book.saved?.assets).toEqual([]));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('a change that cannot be saved is undone with a message', async () => {
    const { client } = show();
    await edit();
    client.fail.save = bffError(503, 'AUDIT_UNAVAILABLE', 'The change could not be recorded');
    fireEvent.click(screen.getByRole('button', { name: 'Remove XRP' }));
    expect(symbols()).toEqual(['BTC', 'ETH', 'SOL']);
    expect(await screen.findByRole('alert')).toHaveTextContent('The change could not be recorded');
    await waitFor(() => expect(symbols()).toEqual(['XRP', 'BTC', 'ETH', 'SOL']));
  });

  it('says so when the list itself cannot be read', async () => {
    const client = fakeMarketPrices();
    client.fail.list = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    show(client);
    await screen.findAllByTestId('price-row');
    fireEvent.click(screen.getByRole('button', { name: 'Edit list' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('changes cannot be saved');
    expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
  });

  it('SC-AP-11: a stale price keeps its value, says Stale and shows its age', async () => {
    const client = fakeMarketPrices();
    client.book.rows.BTC = priceRow('BTC', { stale: true, priceEventTime: '2026-12-14T08:58:30Z', loanFiguresStale: true });
    show(client);
    const btc = await rowOf('BTC');
    expect(cell(btc, 'PRICE')).toHaveTextContent('100.00');
    // From the BFF's clock at the read, not the browser's.
    expect(cell(btc, 'PRICE_AGE')).toHaveTextContent('Stale1 min 30 s');
    expect(cell(btc, 'CHANGE_24H')).toHaveTextContent('stale');
    expect(cell(btc, 'MIN_FALL_TO_MARGIN_CALL')).toHaveTextContent('15.0%Stale');
  });

  it('SC-AP-12: without the Pricing Oracle it shows no price, offers Retry and recovers', async () => {
    const { client } = show(fakeMarketPrices(), { pollMs: 20, retryMs: 60_000 });
    await screen.findAllByTestId('price-row');
    client.fail.prices = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    expect(await screen.findByRole('alert')).toHaveTextContent('Prices are unavailable');
    expect(screen.queryByTestId('price-row')).not.toBeInTheDocument();
    expect(screen.queryByText('100.00')).not.toBeInTheDocument();
    delete client.fail.prices;
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findAllByTestId('price-row')).toHaveLength(4);
  });

  it('SC-AP-14: a user who cannot see loans is offered no loan column or reason', async () => {
    const client = fakeMarketPrices();
    const row = priceRow('XRP', { inclusion: null, loanCount: null, minFallToMarginCallPct: null, pastMaintenanceLoanCount: null });
    client.book.answer = { loanDataStatus: 'NOT_PERMITTED', assets: [row] };
    show(client);
    await rowOf('XRP');
    expect(screen.queryByRole('columnheader', { name: 'Loans' })).not.toBeInTheDocument();
    expect(screen.queryByText(/loan/i, { selector: 'td *' })).not.toBeInTheDocument();
    await edit();
    expect(screen.queryByRole('checkbox', { name: 'Collateral value' })).not.toBeInTheDocument();
  });

  it('SC-AP-15: loans past Maintenance are counted, not shown as a negative fall', async () => {
    const client = fakeMarketPrices();
    client.book.rows.SOL = priceRow('SOL', { minFallToMarginCallPct: -4.5, pastMaintenanceLoanCount: 1 });
    show(client);
    const sol = cell(await rowOf('SOL'), 'MIN_FALL_TO_MARGIN_CALL');
    expect(sol).toHaveTextContent('1 past Maintenance');
    expect(sol).not.toHaveTextContent('-4.5');
  });

  it('marks sources that disagree and prices that are made up', async () => {
    const client = fakeMarketPrices();
    client.book.rows.BTC = priceRow('BTC', { divergent: true, source: 'synthetic' });
    show(client);
    expect(cell(await rowOf('BTC'), 'PRICE')).toHaveTextContent('Sources disagree, using Synthetic');
    expect(screen.getByText('Synthetic prices. Not from any market.')).toBeInTheDocument();
  });

  it('an empty list offers Add asset', async () => {
    const client = fakeMarketPrices();
    client.book.collateral = [];
    client.book.saved = { assets: [], columns: ['PRICE'] };
    show(client);
    expect(await screen.findByText('No assets on your list')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add asset' }));
    expect(await screen.findByRole('combobox', { name: 'Add asset' })).toBeInTheDocument();
  });

  it('sorts by a column and returns to the user\'s order', async () => {
    const client = fakeMarketPrices();
    client.book.rows.ETH = priceRow('ETH', { price: '900.00' });
    show(client);
    await screen.findAllByTestId('price-row');
    fireEvent.click(screen.getByRole('button', { name: 'Price' }));
    expect(symbols()[0]).toBe('ETH');
    expect(screen.getByRole('columnheader', { name: 'Price \u25BE' })).toHaveAttribute('aria-sort', 'descending');
    fireEvent.click(screen.getByRole('button', { name: 'Back to my order' }));
    expect(symbols()[0]).toBe('XRP');
  });

  it('SC-AP-13: a lost stream is shown, opened again and followed by a new read', async () => {
    const { client } = show();
    await screen.findAllByTestId('price-row');
    await waitFor(() => expect(client.streams).toHaveLength(1));
    act(() => client.streams[0].handlers.onOpen?.());
    expect(screen.getByRole('status')).toHaveTextContent('Live');
    const reads = client.priceReads;
    act(() => client.streams[0].handlers.onLost?.(false));
    expect(screen.getByRole('status')).toHaveTextContent('Reconnecting, prices are ageing');
    await waitFor(() => expect(client.streams).toHaveLength(2));
    expect(client.streams[0].closed).toBe(true);
    act(() => client.streams[1].handlers.onOpen?.());
    await waitFor(() => expect(client.priceReads).toBe(reads + 1));
    expect(screen.getByRole('status')).toHaveTextContent('Live');
  });
});
