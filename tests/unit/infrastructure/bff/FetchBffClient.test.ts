import { describe, expect, it, jest } from '@jest/globals';
import { BffError } from '@/application/ports/IBffClient';
import { FetchBffClient } from '@/infrastructure/bff/FetchBffClient';

function respond(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
  } as unknown as Response;
}

describe('FetchBffClient', () => {
  it('reads the session over same-origin credentials, with no token in the result', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, {
        user_display_name: 'Viewer',
        roles: ['risk.read'],
        session_expires_at: '2026-12-19T12:00:00Z',
        csrf_token: 'csrf-1',
      }),
    );
    const client = new FetchBffClient({ fetch });
    const session = await client.getSession();
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/auth/session');
    expect(fetch.mock.calls[0][1]?.credentials).toBe('same-origin');
    expect(session).toEqual({
      userDisplayName: 'Viewer',
      roles: ['risk.read'],
      sessionExpiresAt: new Date('2026-12-19T12:00:00Z'),
      csrfToken: 'csrf-1',
    });
  });

  it('treats 401 on the session as no session, and tells the shell', async () => {
    const onUnauthenticated = jest.fn();
    const client = new FetchBffClient({
      fetch: async () => respond(401, { error: 'UNAUTHENTICATED', message: 'Sign in' }),
      onUnauthenticated,
    });
    await expect(client.getSession()).resolves.toBeNull();
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it('sends the CSRF token on logout and returns the end-session URL', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) => respond(200, { end_session_url: 'https://idp/logout' }));
    const client = new FetchBffClient({ fetch });
    await expect(client.logout('csrf-1')).resolves.toBe('https://idp/logout');
    const init = fetch.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('csrf-1');
  });

  it('raises a BffError carrying the ErrorResponse and correlation id', async () => {
    const client = new FetchBffClient({
      fetch: async () =>
        respond(404, { error: 'UNKNOWN_SCREEN', message: 'Not registered', retryable: false }, { 'x-correlation-id': 'c-1' }),
    });
    const error = await client.getSecurityContext('Screen Z').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BffError);
    expect(error).toMatchObject({ status: 404, error: 'UNKNOWN_SCREEN', correlationId: 'c-1' });
  });

  it('maps the security context, including the environment', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, {
        identification: { user_display_name: 'V', auth_methods: ['pwd'], step_up_active: false },
        authorisation: { roles: ['risk.read'], actions: [], permissions_available: true },
        communication: { client_tls_version: 'TLSv1.3', server_cert_not_after: null },
        runtime: { environment: 'STAGING', stand_ins: [{ owner: 'Loan Service', provides: 'x', behaviour: 'demo' }] },
        generated_at: '2026-12-19T11:00:00Z',
      }),
    );
    const context = await new FetchBffClient({ fetch }).getSecurityContext('Screen-SHELL');
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/session/security-context?screen_id=Screen-SHELL');
    expect(context.runtime.environment).toBe('STAGING');
    expect(context.runtime.standIns[0].owner).toBe('Loan Service');
    expect(context.communication.serverCertNotAfter).toBeNull();
  });

  it('builds the Screen A query with repeated filters and keeps money as strings', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, {
        timestamp: '2026-12-14T09:00:00Z',
        regime: 'stress',
        regime_is_override: true,
        market_data_age_seconds: 4,
        portfolio_summary: {
          total_loan_notional: '96000000.00',
          aggregate_crv: null,
          portfolio_securedness_ratio: null,
          total_unsecured_exposure: null,
          loan_count: 1,
          loans_by_risk_state: { GREEN: 0, AMBER: 0, RED: 1 },
          incomplete_risk_state_count: 1,
          notional_change_24h: '0',
          crv_change_24h: null,
        },
        loans: [
          {
            loan_id: 'LOAN-001',
            borrower: 'B',
            loan_balance: '15000000.00',
            collateral_asset: 'BTC',
            collateral_quantity: '320',
            spot_price: '95000.123456789012345',
            crv: null,
            securedness: null,
            unsecured_amount: null,
            maintenance_margin_distance_pct: 29.51,
            liquidation_horizon_hours: null,
            risk_state: 'RED',
            risk_state_complete: false,
            risk_state_drivers: ['MARGIN'],
            risk_review: 'NONE',
            risk_dimensions: [
              { dimension: 'MARGIN', status: 'RED', reason: 'r', operation_status: null, flags: ['X'], as_of: '2026-12-14T09:00:00Z' },
              { dimension: 'BREACH', status: 'GREY', reason: 'No payment or margin delivery records', operation_status: null, flags: [], as_of: null },
            ],
            securedness_change_24h: null,
            change_driver: 'PRICE',
            regime: 'stress',
            crv_age_seconds: 4,
          },
        ],
        deterioration_waterfall: [],
        pagination: { page: 1, page_size: 50, total_count: 1, total_pages: 1 },
      }),
    );
    const result = await new FetchBffClient({ fetch }).getPortfolioSecuredness({
      regimeOverride: 'STRESS',
      riskStates: ['AMBER', 'RED'],
      assets: ['BTC'],
      borrower: 'Capital & Co',
      sortBy: 'securedness',
      sortDirection: 'ASC',
    });
    expect(fetch.mock.calls[0][0]).toBe(
      '/api/v1/portfolio/securedness?regime_override=STRESS&filter_risk_state=AMBER&filter_risk_state=RED' +
        '&filter_asset=BTC&filter_borrower=Capital+%26+Co&sort_by=securedness&sort_direction=ASC',
    );
    expect(result.loans[0].spotPrice).toBe('95000.123456789012345');
    expect(result.loans[0].securedness).toBeNull();
    expect(result.summary.aggregateCrv).toBeNull();
    expect(result.regimeIsOverride).toBe(true);
    expect(result.summary.loansByRiskState).toEqual({ GREEN: 0, AMBER: 0, RED: 1 });
    expect(result.summary.incompleteRiskStateCount).toBe(1);
    const loan = result.loans[0];
    expect([loan.riskState, loan.riskStateComplete, loan.riskStateDrivers, loan.riskReview]).toEqual(['RED', false, ['MARGIN'], 'NONE']);
    expect(loan.riskDimensions).toEqual([
      { dimension: 'MARGIN', status: 'RED', reason: 'r', operationStatus: null, flags: ['X'], asOf: '2026-12-14T09:00:00Z' },
      { dimension: 'BREACH', status: 'GREY', reason: 'No payment or margin delivery records', operationStatus: null, flags: [], asOf: null },
    ]);
  });

  it('asks for Screen F series and drawdowns by date range', async () => {
    const fetch = jest.fn(async (url: string, _init?: RequestInit) =>
      respond(
        200,
        url.startsWith('/api/v1/history/ltv')
          ? {
              loan_id: 'LOAN-001',
              asset: 'BTC',
              start_date: '2026-01-01',
              end_date: '2026-01-02',
              last_snapshot_timestamp: '2026-01-03T00:00:00Z',
              known_at: '2026-01-02T23:59:59Z',
              closed_at: null,
              interval: '1h',
              ltv_balance_basis: 'principal',
              price_policy: 'house',
              level_steps: [
                {
                  from: '2026-01-01T00:00:00Z', initial_ltv: 0.49, maintenance_margin_ltv: 0.7, liquidation_trigger_ltv: 0.9,
                  refund_ltv: null, maintenance_price: '33482.14285714', liquidation_price: '26041.66666667',
                },
              ],
              ltv_series: [
                {
                  time: '2026-01-01T01:00:00Z', date: '2026-01-01', point: 'REGULAR', ltv: 0.49, collateral_price: '47500',
                  collateral_quantity: '640', collateral_value: '30400000.00', loan_balance: '15000000.00', calculated: true,
                  distance_pct: 30, day_high_ltv: null, day_high_time: null,
                },
              ],
              loan_events: [
                {
                  event_id: 'e-1', event_type: 'collateral.booked', effective_at: '2026-01-01T10:00:00Z',
                  recorded_at: '2026-01-01T11:00:00Z', quantity_change: '30', balance_change: null, term_sheet_version: null,
                  corrected: true, corrected_at: '2026-01-02T00:00:00Z',
                  first_recorded: { effective_at: '2026-01-01T10:00:00Z', quantity_change: '3', balance_change: null, term_sheet_version: null },
                },
              ],
              history_status: 'LOADING',
              first_available: '2015-07-20T00:00:00Z',
              gaps: [{ start: '2026-01-01T03:00:00Z', end: '2026-01-01T05:00:00Z' }],
              calculated_periods: [{ start: '2026-01-01T00:00:00Z', end: '2026-01-01T01:00:00Z' }],
              regime_periods: [{ start_date: '2026-01-01', end_date: null, regime: 'normal' }],
              margin_events: [
                { date: '2026-01-01', time: '2026-01-01T06:00:00Z', call_id: 'MC-1', loan_id: 'LOAN-001', needs_review: true, trigger_ltv: 0.7, outcome: 'CURED' },
              ],
              margin_events_available: false,
            }
          : {
              period_start: '2026-01-01',
              period_end: '2026-01-02',
              loan_count: 1,
              loan_drawdowns: [
                {
                  loan_id: 'LOAN-001',
                  asset: 'BTC',
                  max_drawdown_pct: 0.25,
                  drawdown_duration_hours: 240,
                  recovery_duration_hours: null,
                  predicted_max_drawdown_pct: null,
                  drawdown_start_date: '2026-01-01',
                  regime_at_trough: 'normal',
                },
              ],
              frequency_distribution: [{ bin_lower_pct: 0.25, bin_upper_pct: 0.3, count: 1 }],
              predicted_distribution: [],
            },
      ),
    );
    const client = new FetchBffClient({ fetch });
    const series = await client.getLtvTimeSeries({ loanId: 'LOAN-001', startDate: '2026-01-01', endDate: '2026-01-02', knownAt: '2026-01-02T23:59:59Z' });
    const drawdowns = await client.getDrawdownAnalysis({ asset: 'BTC', startDate: '2026-01-01', endDate: '2026-01-02' });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/history/ltv?loan_id=LOAN-001&start_date=2026-01-01&end_date=2026-01-02&known_at=2026-01-02T23%3A59%3A59Z');
    expect(fetch.mock.calls[1][0]).toBe('/api/v1/history/drawdown?asset=BTC&start_date=2026-01-01&end_date=2026-01-02');
    expect(series.levelSteps[0]).toEqual({
      from: '2026-01-01T00:00:00Z', refundLtv: null, initialLtv: 0.49, maintenanceMarginLtv: 0.7, liquidationTriggerLtv: 0.9,
      maintenancePrice: '33482.14285714', liquidationPrice: '26041.66666667',
    });
    expect(series.series[0]).toMatchObject({ collateralPrice: '47500', loanBalance: '15000000.00', calculated: true, distancePct: 30 });
    expect(series.loanEvents[0]).toMatchObject({ corrected: true, quantityChange: '30', firstRecorded: { quantityChange: '3' } });
    expect(series.marginEvents[0]).toEqual({
      time: '2026-01-01T06:00:00Z', callId: 'MC-1', loanId: 'LOAN-001', needsReview: true, triggerLtv: 0.7, outcome: 'CURED',
    });
    expect(series).toMatchObject({ interval: '1h', historyStatus: 'LOADING', marginEventsAvailable: false });
    expect(series.gaps).toEqual([{ start: '2026-01-01T03:00:00Z', end: '2026-01-01T05:00:00Z' }]);
    expect(series.regimePeriods[0].endDate).toBeNull();
    expect(drawdowns.loans[0].recoveryDurationHours).toBeNull();
    expect(drawdowns.frequency).toEqual([{ lowerPct: 0.25, upperPct: 0.3, count: 1 }]);
  });

  it('asks for the distance to the margin call of every loan', async () => {
    const line = {
      loan_id: 'LOAN-005', borrower: 'Crypto Trading Group', asset: 'BTC', closed_at: null, latest_distance_pct: -7.4,
      latest_ltv: 0.752, maintenance_margin_ltv: 0.7, points: [{ time: '2026-01-01T01:00:00Z', distance_pct: -7.4, calculated: true }],
      gaps: [{ start: '2026-01-01T03:00:00Z', end: '2026-01-01T05:00:00Z' }],
    };
    const unpriced = { ...line, loan_id: 'LOAN-009', latest_distance_pct: null, latest_ltv: null, points: [] };
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, { interval: '1d', known_at: '2026-01-02T00:00:00Z', history_status: 'READY', lines: [unpriced, line] }),
    );
    const distance = await new FetchBffClient({ fetch }).getMarginDistanceSeries({ asset: 'BTC', startDate: '2026-01-01', endDate: '2026-01-02' });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/history/margin-distance?asset=BTC&start_date=2026-01-01&end_date=2026-01-02');
    expect(distance.lines.map((l) => [l.loanId, l.latestDistancePct])).toEqual([['LOAN-009', null], ['LOAN-005', -7.4]]);
    expect(distance.lines[1].points).toEqual([{ time: '2026-01-01T01:00:00Z', distancePct: -7.4, calculated: true }]);
    expect(distance.lines[1].gaps).toEqual([{ start: '2026-01-01T03:00:00Z', end: '2026-01-01T05:00:00Z' }]);
    expect(distance.historyStatus).toBe('READY');
  });

  it('reads margin call history and the LTV series markers (Screen F BFF spec v0.5.0)', async () => {
    const body = {
      period_start: '2026-01-01',
      period_end: '2026-03-01',
      total_calls: 1,
      summary: {
        cure_count: 0, partial_cure_count: 1, liquidation_count: 0, default_count: 0, open_count: 0,
        cleared_by_exception_count: 0, cure_rate: 0, partial_cure_rate: 1, non_cure_rate: 0,
        median_cure_time_hours: null, policy_cure_deadline_hours: 24,
      },
      calls: [
        {
          call_id: 'MC-6', loan_id: 'LOAN-009', asset: 'ETH', call_date: '2026-01-24T08:00:00Z', trigger_ltv: 0.7,
          cure_level_ltv: 0.5, cure_deadline: '2026-01-25T08:00:00Z', required_amount: '6000000.00',
          cure_amount: '2400000.00', cure_time_hours: null, closed_at: null, outcome: 'PARTIALLY_CURED',
          regime_at_call: 'normal',
        },
      ],
      cure_time_distribution: [],
      borrower_segments: [
        { segment: 'INSUFFICIENT_DATA', borrower_count: 1, avg_cure_time_hours: null, avg_topup_amount: '2400000.00', description: 'Fewer than 3 margin calls' },
      ],
    };
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) => respond(200, body));
    const history = await new FetchBffClient({ fetch }).getMarginCallHistory({
      startDate: '2026-01-01',
      endDate: '2026-03-01',
      loanId: 'LOAN-009',
      outcomes: ['OPEN', 'PARTIALLY_CURED'],
    });
    expect(fetch.mock.calls[0][0]).toBe(
      '/api/v1/history/margin-calls?start_date=2026-01-01&end_date=2026-03-01&loan_id=LOAN-009&outcome_filter=OPEN&outcome_filter=PARTIALLY_CURED',
    );
    expect(history.calls[0]).toMatchObject({ cureAmount: '2400000.00', closedAt: null, outcome: 'PARTIALLY_CURED' });
    expect(history.summary.medianCureTimeHours).toBeNull();
    expect(history.summary.policyCureDeadlineHours).toBe(24);
    expect(history.borrowerSegments[0].avgTopupAmount).toBe('2400000.00');
  });

  it('passes the abort signal through', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) => respond(200, { entries: [] }));
    const controller = new AbortController();
    await new FetchBffClient({ fetch }).getConcentration(controller.signal);
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/portfolio/concentration?dimension=ASSET');
    expect(fetch.mock.calls[0][1]?.signal).toBe(controller.signal);
  });

  it('opens one stream for the page and reads its named events (E3)', () => {
    const listeners: Record<string, (event: Event) => void> = {};
    const source = {
      addEventListener: (name: string, fn: (event: Event) => void) => {
        listeners[name] = fn;
      },
      onopen: null as (() => void) | null,
      onerror: null as (() => void) | null,
      readyState: 0,
      close: jest.fn(),
    };
    const urls: string[] = [];
    const client = new FetchBffClient({
      eventSource: (url) => {
        urls.push(url);
        return source as unknown as EventSource;
      },
    });
    const valuations: unknown[] = [];
    const prices: unknown[] = [];
    const lost: boolean[] = [];
    const onOpen = jest.fn();
    const stream = client.streamUpdates(
      { valuations: true, priceAssets: ['BTC', 'XRP'] },
      { onValuation: (f) => valuations.push(f), onPrice: (f) => prices.push(f), onOpen, onLost: (r) => lost.push(r) },
    );
    expect(urls).toEqual(['/api/v1/stream/updates?topics=valuations&topics=prices&assets=BTC&assets=XRP']);
    listeners.valuation({
      data: JSON.stringify({
        loan_id: 'LOAN-001',
        asset: 'BTC',
        price: '95000.10',
        collateral_value_usd: '30400032.00',
        ltv: '0.493421',
        distance_to_margin_call_pct: '29.51',
        price_event_time: '2026-12-14T09:00:00Z',
        stale: false,
      }),
    } as MessageEvent);
    listeners.valuation({ data: 'not json' } as MessageEvent);
    expect(valuations).toEqual([
      {
        loanId: 'LOAN-001',
        asset: 'BTC',
        price: '95000.10',
        collateralValueUsd: '30400032.00',
        ltv: '0.493421',
        distanceToMarginCallPct: '29.51',
        priceEventTime: '2026-12-14T09:00:00Z',
        stale: false,
      },
    ]);
    listeners.price({
      data: '{"asset":"XRP","price":"0.512300","last_trade_price":null,"source":"coinbase","event_time":"2026-12-14T09:00:00Z","stale":true,"divergent":false}',
    } as MessageEvent);
    expect(prices).toEqual([
      { asset: 'XRP', price: '0.512300', lastTradePrice: null, source: 'coinbase', eventTime: '2026-12-14T09:00:00Z', stale: true, divergent: false },
    ]);
    source.onopen?.();
    expect(onOpen).toHaveBeenCalledTimes(1);
    source.onerror?.();
    source.readyState = 2;
    source.onerror?.();
    expect(lost).toEqual([true, false]);
    stream.close();
    expect(source.close).toHaveBeenCalled();
  });

  it('leaves the prices out of the stream when there is nothing to price', () => {
    const urls: string[] = [];
    const client = new FetchBffClient({
      eventSource: (url) => {
        urls.push(url);
        return { addEventListener: () => undefined, close: () => undefined } as unknown as EventSource;
      },
    });
    client.streamUpdates({ valuations: true, priceAssets: [] }, {});
    expect(urls).toEqual(['/api/v1/stream/updates?topics=valuations']);
  });

  it('reads market prices with every amount still a string', async () => {
    const asset = {
      symbol: 'BTC', name: 'Bitcoin', collateral_status: 'ACCEPTED', available: true, removable: false,
      inclusion: 'LOAN_COLLATERAL', price: '95123.450', price_decimals: 2, price_event_time: '2026-12-14T09:00:00Z',
      stale: false, divergent: false, source: 'deribit', last_trade_price: null, change_24h_pct: 1.24,
      close_24h_ago: '93958.36', low_24h: '93000', high_24h: '96000', volume_24h: null, loan_count: 4,
      other_policy_loan_count: 1, collateral_value: '65000000.00', min_fall_to_margin_call_pct: 15.02,
      past_maintenance_loan_count: 0, loan_figures_stale: false,
    };
    const fetchFn = jest.fn(async () => respond(200, {
      timestamp: '2026-12-14T09:00:01Z', list_revision: 3, columns: ['PRICE', 'A_LATER_COLUMN', 'LOANS'],
      loan_data_status: 'AVAILABLE', assets: [asset],
    }));
    const result = await new FetchBffClient({ fetch: fetchFn }).getMarketPrices();
    expect(result).toMatchObject({ listRevision: 3, columns: ['PRICE', 'LOANS'], loanDataStatus: 'AVAILABLE' });
    expect(result.assets[0]).toMatchObject({ price: '95123.450', close24hAgo: '93958.36', pastMaintenanceLoanCount: 0, volume24h: null });
  });

  it('saves the asset list with the CSRF token and the revision it was made from', async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const client = new FetchBffClient({
      fetch: async (input, init) => {
        calls.push([input, init]);
        return respond(200, { key: 'market_prices_panel', revision: 4, value: { assets: ['XRP'], columns: ['PRICE'] } });
      },
    });
    const saved = await client.savePanelList('csrf-1', 3, { assets: ['XRP'], columns: ['PRICE'] });
    expect(calls[0][0]).toBe('/api/v1/preferences/market_prices_panel');
    expect(calls[0][1]).toMatchObject({ method: 'PUT', credentials: 'same-origin', headers: { 'X-CSRF-Token': 'csrf-1' } });
    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({ expected_revision: 3, value: { assets: ['XRP'], columns: ['PRICE'] } });
    expect(saved).toEqual({ revision: 4, value: { assets: ['XRP'], columns: ['PRICE'] } });
  });

  it('asks for a price series of one provider or policy, and keeps every price a string', async () => {
    const urls: string[] = [];
    const candle = {
      period_start: '2026-12-13T00:00:00Z', period_end: '2026-12-14T00:00:00Z', open: '100.10', high: '101', low: '99.5',
      close: '100.500', volume: '12.25', source: 'coinbase', version: 2, recorded_at: '2026-12-14T00:01:00Z', is_closed: true,
      backfilled: false, corrected: true, calculated: false, calculation: null, incomplete: false, is_gap: false, gap_reason: null,
    };
    const client = new FetchBffClient({
      fetch: async (input) => {
        urls.push(input);
        return respond(200, {
          asset: 'ETH', interval: '1d', policy: 'house', policy_versions: [1], provider: null, candles: [candle],
          latest_event_time: '2026-12-14T00:00:00Z', stale: false, history_status: 'LOADING', first_available: null,
        });
      },
    });
    const query = { symbol: 'ETH', interval: '1d' as const, from: '2026-12-13T00:00:00Z', to: '2026-12-15T00:00:00Z' };
    const series = await client.getAssetPriceSeries({ ...query, source: { kind: 'policy', name: 'house' }, includeForming: true });
    await client.getAssetPriceSeries({ ...query, source: { kind: 'provider', name: 'okx' }, includeForming: false });
    const range = 'from=2026-12-13T00%3A00%3A00Z&to=2026-12-15T00%3A00%3A00Z';
    expect(urls).toEqual([
      `/api/v1/market-prices/ETH/series?interval=1d&policy=house&${range}&include_forming=true`,
      `/api/v1/market-prices/ETH/series?interval=1d&provider=okx&${range}&include_forming=false`,
    ]);
    expect(series).toMatchObject({ historyStatus: 'LOADING', firstAvailable: null, latestEventTime: '2026-12-14T00:00:00Z' });
    expect(series.bars[0]).toMatchObject({ open: '100.10', close: '100.500', version: 2, corrected: true, calculated: false, closed: true });
  });

  it('asks the stream for bar changes only with assets, and passes them on', () => {
    const urls: string[] = [];
    const listeners: Record<string, (e: Event) => void> = {};
    const client = new FetchBffClient({
      eventSource: (url) => {
        urls.push(url);
        return { addEventListener: (name: string, f: (e: Event) => void) => (listeners[name] = f), close: () => undefined } as unknown as EventSource;
      },
    });
    const changes: unknown[] = [];
    client.streamUpdates({ valuations: false, priceAssets: ['ETH'], bars: true }, { onBar: (c) => changes.push(c), onHeartbeat: () => changes.push('heartbeat') });
    expect(urls).toEqual(['/api/v1/stream/updates?topics=prices&topics=bars&assets=ETH']);
    listeners.bar({ data: JSON.stringify({ asset: 'ETH', policy: 'house', interval: '1h', period_start: '2026-12-14T08:00:00Z', version: 1, period_end: '2026-12-14T09:00:00Z', reason: 'CLOSED' }) } as MessageEvent);
    expect(changes).toEqual([{ asset: 'ETH', policy: 'house', interval: '1h', periodStart: '2026-12-14T08:00:00Z', periodEnd: '2026-12-14T09:00:00Z' }]);
    listeners.heartbeat({ data: '{}' } as MessageEvent);
    expect(changes.at(-1)).toBe('heartbeat');
  });
});
