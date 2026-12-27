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
              margin_levels: { initial_ltv: 0.49, maintenance_margin_ltv: 0.7, liquidation_trigger_ltv: 0.9 },
              ltv_series: [{ date: '2026-01-01', ltv: 0.49, collateral_value: '30400000.00', loan_balance: '15000000.00' }],
              regime_periods: [{ start_date: '2026-01-01', end_date: null, regime: 'normal' }],
              margin_events: [],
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
    const series = await client.getLtvTimeSeries({ loanId: 'LOAN-001', startDate: '2026-01-01', endDate: '2026-01-02', includeRegimeOverlay: false });
    const drawdowns = await client.getDrawdownAnalysis({ asset: 'BTC', startDate: '2026-01-01', endDate: '2026-01-02' });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/history/ltv?loan_id=LOAN-001&start_date=2026-01-01&end_date=2026-01-02&include_regime_overlay=false');
    expect(fetch.mock.calls[1][0]).toBe('/api/v1/history/drawdown?asset=BTC&start_date=2026-01-01&end_date=2026-01-02');
    expect(series.marginLevels.liquidationTriggerLtv).toBe(0.9);
    expect(series.series[0].collateralValue).toBe('30400000.00');
    expect(series.regimePeriods[0].endDate).toBeNull();
    expect(drawdowns.loans[0].recoveryDurationHours).toBeNull();
    expect(drawdowns.frequency).toEqual([{ lowerPct: 0.25, upperPct: 0.3, count: 1 }]);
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

  it('listens for the stream\'s named valuation events', () => {
    const listeners: Record<string, (event: Event) => void> = {};
    const source = {
      addEventListener: (name: string, fn: (event: Event) => void) => {
        listeners[name] = fn;
      },
      onerror: null as (() => void) | null,
      close: jest.fn(),
    };
    const frames: unknown[] = [];
    const errors = jest.fn();
    const client = new FetchBffClient({ eventSource: () => source as unknown as EventSource });
    const stream = client.streamCollateralValuations((f) => frames.push(f), errors);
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
    expect(frames).toEqual([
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
    expect(errors).toHaveBeenCalledTimes(1);
    stream.close();
    expect(source.close).toHaveBeenCalled();
  });
});
