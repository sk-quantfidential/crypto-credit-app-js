/** Asset chart (TSE app_asset_prices_screen_spec.md v0.2.0): SC-AP-02, 04, 05, 07, 08 and 12 to 15, and S5 Change Chart View. */

import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { AssetChartScreen, type AssetChartScreenProps } from '@/presentation/components/screens/AssetChartScreen';
import { priceBar, priceRow } from './fakeMarketPricesClient';
import { bffError, fakeScreenClient, portfolio, row } from './fakeScreenClient';

let nowMs = Date.parse('2026-12-14T09:00:01Z');
const QUICK = { retryMs: 20 };

function show(props: Partial<AssetChartScreenProps> = {}, client = fakeScreenClient()) {
  const onQuery = jest.fn<(q: string) => void>();
  const onOpenAsset = jest.fn<(s: string, q: string) => void>();
  const view = render(
    <AssetChartScreen client={client} symbol="ETH" query="" onQuery={onQuery} onOpenAsset={onOpenAsset} seesLoans now={() => new Date(nowMs)} timings={QUICK} {...props} />,
  );
  return { client, onQuery, onOpenAsset, ...view };
}

const chart = () => screen.findByTestId('candle-chart');
const details = () => screen.getByTestId('bar-details').textContent;
const slider = () => screen.getByRole('slider');
const button = (name: string) => screen.getByRole('button', { name });
const candles = () => (screen.getByTestId('candles-rose').getAttribute('d') ?? '').split('z').length - 1;

// jsdom has no pointers to capture.
beforeAll(() => {
  SVGElement.prototype.setPointerCapture = () => undefined;
});

afterEach(() => {
  nowMs = Date.parse('2026-12-14T09:00:01Z');
});

describe('Asset chart', () => {
  it('SC-AP-02: opens on daily candles for the last year under the house policy', async () => {
    const { client } = show();
    await chart();
    expect(client.seriesReads).toEqual([
      { symbol: 'ETH', interval: '1d', source: { kind: 'policy', name: 'house' }, from: '2025-12-15T00:00:00Z', to: '2026-12-15T00:00:00Z', includeForming: true },
    ]);
    expect(candles()).toBe(364);
    expect(button('1d')).toHaveAttribute('aria-pressed', 'true');
    expect(button('1 year')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('series-line')).toHaveTextContent('ETH, house policy, USD, UTC');
    expect(screen.getByTestId('range-line')).toHaveTextContent('15 Dec 2025 to 14 Dec 2026, UTC.');
    expect(screen.getByRole('link', { name: 'Portfolio Overview' })).toHaveAttribute('href', '/portfolio');
  });

  it('SC-AP-04: a live price moves the headline and its own line, and closed candles stay', async () => {
    const { client } = show();
    await chart();
    act(() => client.streams[0].handlers.onOpen?.());
    expect(await screen.findByTestId('live-price')).toHaveTextContent('Live, Coinbase');
    const before = candles();
    client.history.bars['2026-12-13T00:00:00Z'] = { close: '90.00' };
    act(() => client.emitPrice({ asset: 'ETH', price: '101.50', source: 'deribit', eventTime: '2026-12-14T09:00:01Z' }));
    expect(screen.getByTestId('headline')).toHaveTextContent('101.50');
    expect(screen.getByTestId('headline')).toHaveTextContent('+2.75% in 24 h');
    expect(screen.getByTestId('headline')).toHaveTextContent('Deribit index, USD');
    expect(screen.getByTestId('live-price')).toHaveTextContent('Live, Deribit index');
    expect(screen.getByTestId('live-price')).toHaveTextContent('101.50');
    // A price reads no bar: the closed ones are those that were read.
    expect(candles()).toBe(before);
    expect(client.seriesReads).toHaveLength(1);
    expect(client.streams).toHaveLength(1);
    expect(client.streams[0].request).toEqual({ valuations: false, priceAssets: ['ETH'], bars: true });
  });

  it('SC-AP-05: the bar in progress is hollow and labelled until the closed bar replaces it', async () => {
    const { client } = show();
    await chart();
    expect(screen.getByTestId('bar-in-progress')).toHaveTextContent('In progress');
    expect(details()).toContain('14 Dec 2026');
    expect(details()).toContain('Coinbase, In progress');
    client.history.bars['2026-12-14T00:00:00Z'] = { closed: true, version: 1, close: '100.50' };
    act(() => client.emitBar({ periodStart: '2026-12-14T00:00:00Z', periodEnd: '2026-12-15T00:00:00Z' }));
    await waitFor(() => expect(screen.queryByTestId('bar-in-progress')).not.toBeInTheDocument());
    // Only what changed is read again.
    expect(client.seriesReads.at(-1)).toMatchObject({ from: '2026-12-14T00:00:00Z', to: '2026-12-15T00:00:00Z' });
    expect(details()).toContain('100.50');
  });

  it('SC-AP-05: when a period ends, the new bar is in progress, the old one waits, and nothing is called stale', async () => {
    const { client } = show({ query: 'interval=1h&range=1m' });
    await chart();
    const start = (text: string) => String(Date.parse(text));
    nowMs = Date.parse('2026-12-14T10:00:02Z');
    client.history.now = '2026-12-14T10:00:00Z';
    // The oracle has not stored the closed bar yet.
    client.history.bars['2026-12-14T09:00:00Z'] = { open: null, high: null, low: null, close: null, volume: null, source: null, version: 0 };
    await waitFor(() => expect(client.seriesReads).toHaveLength(2), { timeout: 3000 });
    // From the last closed bar, which says how old the series is.
    expect(client.seriesReads[1]).toMatchObject({ from: '2026-12-14T08:00:00Z', to: '2026-12-14T11:00:00Z', includeForming: true });
    await waitFor(() => expect(screen.getAllByTestId('bar-in-progress')).toHaveLength(2));
    const [old, current] = screen.getAllByTestId('bar-in-progress');
    expect(old).toHaveAttribute('data-start', start('2026-12-14T09:00:00Z'));
    expect(old).not.toHaveTextContent('In progress');
    expect(current).toHaveAttribute('data-start', start('2026-12-14T10:00:00Z'));
    expect(current).toHaveTextContent('In progress');
    expect(details()).toContain('14 Dec 2026 10:00 UTC');
    expect(screen.getByTestId('series-line')).not.toHaveTextContent('Stale');
    client.history.bars = {};
    act(() => client.emitBar({ interval: '1h', periodStart: '2026-12-14T09:00:00Z', periodEnd: '2026-12-14T10:00:00Z' }));
    await waitFor(() => expect(screen.getAllByTestId('bar-in-progress')).toHaveLength(1));
    expect(screen.getByTestId('series-line')).not.toHaveTextContent('Stale');
  });

  it('SC-AP-05: a bar in progress that the oracle no longer gives is taken off', async () => {
    const client = fakeScreenClient();
    show({ timings: { ...QUICK, tailMs: 30 } }, client);
    await chart();
    expect(screen.getByTestId('bar-in-progress')).toBeInTheDocument();
    client.history.bars['2026-12-14T00:00:00Z'] = { open: null, high: null, low: null, close: null, volume: null, source: null };
    await waitFor(() => expect(screen.queryByTestId('bar-in-progress')).not.toBeInTheDocument());
  });

  it('reads nothing for a change to another asset, interval, policy or time', async () => {
    const { client } = show();
    await chart();
    const day = { periodStart: '2026-12-13T00:00:00Z', periodEnd: '2026-12-14T00:00:00Z' };
    act(() => {
      client.emitBar({ ...day, asset: 'BTC' });
      client.emitBar({ ...day, interval: '1h' });
      client.emitBar({ ...day, policy: 'other' });
      client.emitBar({ periodStart: '2020-01-01T00:00:00Z', periodEnd: '2020-01-02T00:00:00Z' });
    });
    await act(async () => {});
    expect(client.seriesReads).toHaveLength(1);
  });

  it('SC-AP-07: calculated bars lie on their own band and are never candles; a corrected bar names its version', async () => {
    const client = fakeScreenClient();
    client.history.bars['2026-12-11T00:00:00Z'] = { calculated: true, source: null, open: '101.00', high: '101.00', low: '101.00', close: '101.00', volume: '0' };
    client.history.bars['2026-12-13T00:00:00Z'] = { corrected: true, version: 3, source: 'correction' };
    show({}, client);
    await chart();
    expect(screen.getByTestId('calculated-band')).toHaveAttribute('data-bars', '1');
    expect(candles()).toBe(363);
    expect(screen.getByTestId('data-mark')).toHaveAttribute('data-mark', 'corrected');
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(details()).toContain('13 Dec 2026');
    expect(details()).toContain('Approved correction, version 3, Corrected');
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(details()).toContain('Calculated: no provider data');
    expect(details()).not.toContain('Volume');
    expect(slider()).toHaveAttribute('aria-valuetext', expect.stringContaining('11 Dec 2026, open 101.00'));
    fireEvent.click(screen.getByLabelText('Data marks'));
    expect(screen.queryByTestId('data-mark')).not.toBeInTheDocument();
    expect(screen.getByTestId('calculated-band')).toBeInTheDocument();
  });

  it('SC-AP-08: history that is still loading is shown so far and fills in', async () => {
    const client = fakeScreenClient();
    const recent = Array.from({ length: 10 }, (_, i) => priceBar(`2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z`));
    client.history.answer = { bars: recent, historyStatus: 'LOADING', firstAvailable: null };
    const { client: same } = show({ timings: { ...QUICK, loadingMs: 200 } }, client);
    await chart();
    expect(screen.getByText('Loading history')).toBeInTheDocument();
    expect(candles()).toBe(10);
    client.history.answer = { firstAvailable: '2026-11-01T00:00:00Z', historyStatus: 'LOADING' };
    act(() => same.emitBar({ periodStart: '2026-11-01T00:00:00Z', periodEnd: '2026-12-14T00:00:00Z' }));
    await waitFor(() => expect(candles()).toBeGreaterThan(40));
    expect(screen.getByText('Loading history')).toBeInTheDocument();
    client.history.answer = { firstAvailable: '2026-11-01T00:00:00Z' };
    await waitFor(() => expect(screen.queryByText('Loading history')).not.toBeInTheDocument());
    expect(screen.getByText('Data starts on 01 Nov 2026')).toBeInTheDocument();
  });

  it('SC-AP-12: without the oracle it shows no value, says so, and Retry reads again', async () => {
    const { client } = show({ timings: { retryMs: 60_000 } });
    await chart();
    client.fail.series = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    act(() => client.emitBar({ periodStart: '2026-12-13T00:00:00Z', periodEnd: '2026-12-14T00:00:00Z' }));
    expect(await screen.findByText(/Prices are unavailable/)).toBeInTheDocument();
    expect(screen.queryByTestId('candle-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('bar-details')).not.toBeInTheDocument();
    client.fail.series = undefined;
    fireEvent.click(button('Retry'));
    await chart();
  });

  it('SC-AP-12: comes back by itself, also when the first read failed', async () => {
    const client = fakeScreenClient();
    client.fail.catalogue = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    show({}, client);
    expect(await screen.findByText(/Prices are unavailable/)).toBeInTheDocument();
    client.fail.catalogue = undefined;
    await chart();
  });

  it('SC-AP-13: after a lost stream it says so and reads the bars again', async () => {
    const { client } = show();
    await chart();
    const { handlers } = client.streams[0];
    act(() => handlers.onOpen?.());
    act(() => handlers.onLost?.(true));
    expect(screen.getByText('Reconnecting, prices are ageing')).toBeInTheDocument();
    client.history.bars['2026-12-12T00:00:00Z'] = { close: '99.50' };
    act(() => handlers.onOpen?.());
    await waitFor(() => expect(client.seriesReads).toHaveLength(2));
    // All of the chart, so no hole and no missed correction is left.
    expect(client.seriesReads[1]).toEqual(client.seriesReads[0]);
    expect(screen.queryByText('Reconnecting, prices are ageing')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('candles-fell').getAttribute('d')).not.toBe(''));
  });

  it('SC-AP-14: without the loan role there are no loans, and none are asked for', async () => {
    const { client } = show({ seesLoans: false });
    await chart();
    expect(screen.queryByRole('region', { name: 'Loans on this asset' })).not.toBeInTheDocument();
    expect(client.securednessCalls).toHaveLength(0);
  });

  it('SC-AP-06 and 15: lists the loans with their policy, and one past Maintenance as a label', async () => {
    const client = fakeScreenClient();
    client.securedness = [portfolio({
      loans: [
        row({ loanId: 'LOAN-009', collateralAsset: 'ETH', maintenanceMarginDistancePct: -4.2 }),
        row({ loanId: 'LOAN-002', collateralAsset: 'ETH', maintenanceMarginDistancePct: 14.12, pricePolicy: 'single-venue' }),
      ],
    })];
    show({}, client);
    const [first, second] = await screen.findAllByTestId('asset-loan');
    expect(first).toHaveTextContent('Past Maintenance');
    expect(first).not.toHaveTextContent('4.2');
    expect(second).toHaveTextContent('14.1%');
    expect(second).toHaveTextContent('single-venue');
    expect(second).toHaveTextContent('not the live price above');
    expect(client.securednessCalls[0]).toMatchObject({ assets: ['ETH'] });
  });

  it('asks for no loans of an asset that is not accepted collateral', async () => {
    const { client } = show({ symbol: 'XRP' });
    expect(await screen.findByText('No open loan holds XRP as collateral.')).toBeInTheDocument();
    expect(client.securednessCalls).toHaveLength(0);
  });

  it('offers only what the catalogue has, and shortens the range with the interval', async () => {
    const { client, onQuery } = show();
    await chart();
    expect(button('4h')).toBeDisabled();
    expect(button('1w')).toBeDisabled();
    expect(button('All')).toBeDisabled();
    fireEvent.click(button('1h'));
    await waitFor(() => expect(details()).toContain('14 Dec 2026 09:00 UTC'));
    expect(client.seriesReads.at(-1)).toMatchObject({ interval: '1h', from: '2026-11-14T10:00:00Z', to: '2026-12-14T10:00:00Z' });
    expect(button('1 month')).toHaveAttribute('aria-pressed', 'true');
    expect(button('3 months')).toBeDisabled();
    await waitFor(() => expect(onQuery).toHaveBeenLastCalledWith('interval=1h&range=1m'));
  });

  it('keeps the current chart until another series has arrived', async () => {
    const { client } = show();
    await chart();
    let arrive = () => {};
    client.hold.series = () => new Promise((done) => (arrive = done));
    fireEvent.change(screen.getByLabelText('Series'), { target: { value: 'provider:okx' } });
    expect(await screen.findByText(/Loading/, { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByTestId('series-line')).toHaveTextContent('house policy');
    expect(candles()).toBe(364);
    await act(async () => arrive());
    await waitFor(() => expect(screen.getByTestId('series-line')).toHaveTextContent('ETH, OKX, USDT treated as USD, UTC'));
  });

  it('a series that answers late does not replace the one chosen after it', async () => {
    const { client } = show();
    await chart();
    const arrivals: (() => void)[] = [];
    client.hold.series = () => new Promise((done) => void arrivals.push(done));
    fireEvent.change(screen.getByLabelText('Series'), { target: { value: 'provider:okx' } });
    fireEvent.change(screen.getByLabelText('Series'), { target: { value: 'provider:coinbase' } });
    await act(async () => arrivals[1]());
    await act(async () => arrivals[0]());
    expect(screen.getByTestId('series-line')).toHaveTextContent('ETH, Coinbase, USD, UTC');
  });

  it('dragging moves back in time, reads older bars when they are reached, and Back to now returns', async () => {
    const { client, onQuery } = show();
    const svg = await chart();
    // 1,004 pixels hold 365 bars.
    fireEvent.pointerDown(svg, { clientX: 100, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 375 });
    fireEvent.pointerUp(svg);
    await waitFor(() => expect(client.seriesReads).toHaveLength(2));
    expect(client.seriesReads[1].to).toBe('2025-12-15T00:00:00Z');
    expect(client.seriesReads[1].includeForming).toBe(false);
    expect(screen.getByTestId('range-line')).toHaveTextContent('06 Sep 2025 to 05 Sep 2026');
    // The live price belongs to now.
    expect(screen.queryByTestId('live-price')).not.toBeInTheDocument();
    await waitFor(() => expect(onQuery).toHaveBeenLastCalledWith('to=2026-09-06T00%3A00%3A00Z'));
    fireEvent.click(button('Back to now'));
    expect(screen.getByTestId('range-line')).toHaveTextContent('15 Dec 2025 to 14 Dec 2026');
    expect(client.seriesReads).toHaveLength(2);
  });

  it('the arrow keys go on past the edge of the chart', async () => {
    const client = fakeScreenClient();
    show({ query: 'range=custom&from=2026-12-01T00:00:00Z&to=2026-12-04T00:00:00Z' }, client);
    await chart();
    expect(details()).toContain('03 Dec 2026');
    fireEvent.keyDown(slider(), { key: 'Home' });
    expect(details()).toContain('01 Dec 2026');
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    await waitFor(() => expect(details()).toContain('30 Nov 2026'));
  });

  it('at the first bar there is, the left arrow stays there', async () => {
    const client = fakeScreenClient();
    client.history.answer = { firstAvailable: '2026-12-01T00:00:00Z' };
    show({ query: 'range=custom&from=2026-12-01T00:00:00Z&to=2026-12-04T00:00:00Z' }, client);
    await chart();
    fireEvent.keyDown(slider(), { key: 'Home' });
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(details()).toContain('01 Dec 2026');
  });

  it('never shows another bar for one that is still being read', async () => {
    const client = fakeScreenClient();
    show({ query: 'range=custom&from=2026-12-01T00:00:00Z&to=2026-12-04T00:00:00Z' }, client);
    await chart();
    let arrive = () => {};
    client.hold.series = () => new Promise((done) => (arrive = done));
    fireEvent.keyDown(slider(), { key: 'Home' });
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(details()).toBe('');
    expect(slider()).toHaveAttribute('aria-valuetext', 'No bar here yet');
    const range = screen.getByTestId('range-line').textContent;
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    fireEvent.keyDown(slider(), { key: 'Home' });
    expect(screen.getByTestId('range-line').textContent).toBe(range);
    await act(async () => arrive());
    await waitFor(() => expect(details()).toContain('30 Nov 2026'));
  });

  it('a drag cut short by a failure does not move the next one', async () => {
    const { client } = show({ timings: { retryMs: 20 } });
    let svg = await chart();
    fireEvent.pointerDown(svg, { clientX: 100, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 375 });
    client.fail.series = bffError(503, 'DEPENDENCY_UNAVAILABLE');
    act(() => client.emitBar({ periodStart: '2026-08-01T00:00:00Z', periodEnd: '2026-08-02T00:00:00Z' }));
    expect(await screen.findByText(/Prices are unavailable/)).toBeInTheDocument();
    client.fail.series = undefined;
    svg = await chart();
    const shown = screen.getByTestId('range-line').textContent;
    fireEvent.pointerDown(svg, { clientX: 100, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 106 });
    expect(shown).toContain('06 Sep 2025 to 05 Sep 2026');
    expect(screen.getByTestId('range-line')).toHaveTextContent('04 Sep 2025 to 03 Sep 2026');
  });

  it('a read of the newest bars that waited is dropped when the chart has left now', async () => {
    const { client } = show({ timings: { ...QUICK, tailMs: 30 } });
    const svg = await chart();
    let arrive = () => {};
    client.hold.series = () => new Promise((done) => (arrive = done));
    await waitFor(() => expect(client.seriesReads.length).toBeGreaterThan(1));
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    client.hold.series = undefined;
    fireEvent.pointerDown(svg, { clientX: 100, button: 0 });
    fireEvent.pointerMove(svg, { clientX: 375 });
    fireEvent.pointerUp(svg);
    await act(async () => arrive());
    await waitFor(() => expect(client.seriesReads.at(-1)?.to).toBe('2025-12-15T00:00:00Z'));
    await act(async () => new Promise((done) => setTimeout(done, 50)));
    expect(client.seriesReads.every((q) => q.from < q.to)).toBe(true);
  });

  it('shows custom dates, and says why it cannot', async () => {
    const { client } = show();
    await chart();
    fireEvent.click(button('Custom'));
    fireEvent.change(screen.getByLabelText('First day'), { target: { value: '2024-01-01' } });
    fireEvent.click(button('Show'));
    expect(screen.getByRole('alert')).toHaveTextContent('At 1d, a chart holds at most 1 year.');
    fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '2024-01-31' } });
    fireEvent.click(button('Show'));
    await waitFor(() => expect(screen.getByTestId('range-line')).toHaveTextContent('01 Jan 2024 to 31 Jan 2024'));
    expect(client.seriesReads.at(-1)).toMatchObject({ from: '2024-01-01T00:00:00Z', to: '2024-02-01T00:00:00Z', includeForming: false });
  });

  it('S7: every value is also in a table, newest first', async () => {
    show();
    await chart();
    fireEvent.click(button('Show as table'));
    const rows = screen.getAllByTestId('bar-row');
    expect(rows).toHaveLength(365);
    expect(rows[0]).toHaveTextContent('14 Dec 2026100.00102.0099.00101.001,500.5CoinbaseIn progress');
    expect(rows[1]).toHaveTextContent('13 Dec 2026');
    expect(screen.queryByTestId('candle-chart')).not.toBeInTheDocument();
  });

  it('marks a stale live price and a stale series with their ages', async () => {
    const client = fakeScreenClient();
    client.book.rows.ETH = priceRow('ETH', { stale: true, priceEventTime: '2026-12-14T08:55:00Z' });
    client.history.answer = { stale: true, latestEventTime: '2026-12-14T00:00:00Z' };
    show({}, client);
    await chart();
    await waitFor(() => expect(screen.getByTestId('headline')).toHaveTextContent('Stale5 min 0 s'));
    expect(screen.getByTestId('live-price')).toHaveTextContent('Stale, Coinbase');
    expect(screen.getByTestId('series-line')).toHaveTextContent('Stalelast bar ended 9 h 0 min ago');
  });

  it('an asset that is not on the list shows the streamed price without a 24-hour change', async () => {
    const { client } = show({ symbol: 'COMP' });
    await chart();
    expect(screen.getByTestId('headline')).toHaveTextContent('No live price');
    act(() => {
      client.streams[0].handlers.onOpen?.();
      client.emitPrice({ asset: 'COMP', price: '42.10' });
    });
    expect(screen.getByTestId('headline')).toHaveTextContent('42.10');
    expect(screen.getByTestId('headline')).not.toHaveTextContent('24 h');
    // Without the stream nothing says that it still holds.
    act(() => client.streams[0].handlers.onLost?.(true));
    expect(screen.getByTestId('headline')).toHaveTextContent('No live price');
  });

  it('an unknown symbol shows "Asset not found" with a link back', async () => {
    const { client } = show({ symbol: 'NOPE' });
    expect(await screen.findByRole('heading', { name: 'Asset not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Portfolio Overview' })).toHaveAttribute('href', '/portfolio');
    expect(client.seriesReads).toHaveLength(0);
    expect(client.streams).toHaveLength(0);
  });

  it('opens another asset with the same view', async () => {
    const { onOpenAsset } = show({ query: 'interval=1h&range=1m' });
    await chart();
    fireEvent.change(screen.getByLabelText('Asset'), { target: { value: 'BTC' } });
    expect(onOpenAsset).toHaveBeenCalledWith('BTC', 'interval=1h&range=1m');
  });

  it('says so when prices are synthetic or not permitted', async () => {
    const client = fakeScreenClient();
    client.book.rows.ETH = priceRow('ETH', { source: 'synthetic' });
    show({}, client);
    expect(await screen.findByText('Synthetic prices. Not from any market.')).toBeInTheDocument();
    const refused = fakeScreenClient();
    refused.fail.catalogue = bffError(403, 'FORBIDDEN');
    const other = show({}, refused);
    expect(await within(other.container).findByText('You do not have permission to view market prices')).toBeInTheDocument();
  });

  it('keeps nothing in browser storage', async () => {
    show();
    await chart();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });
});
