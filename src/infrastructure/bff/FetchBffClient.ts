/**
 * IBffClient over fetch, same origin under /api/v1. The session cookie travels with `credentials: 'same-origin'`;
 * nothing here reads or stores a token.
 */

import {
  BffError,
  type IBffClient,
  type SecurityContext,
  type ValuationFrame,
  type ValuationStream,
} from '@/application/ports/IBffClient';
import type {
  CollateralValuation,
  ConcentrationAnalysis,
  DrawdownAnalysis,
  DrawdownBin,
  DrawdownQuery,
  LtvQuery,
  LtvTimeSeries,
  PortfolioSecuredness,
  RiskState,
  RiskReview,
  DimensionStatus,
  SecurednessQuery,
} from '@/application/dtos/screens';
import { BFF_PREFIX, type SessionSummary } from '@/application/shell/session';
import type { Environment } from '@/application/shell/screenRegister';

type Json = Record<string, unknown>;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface FetchBffClientOptions {
  readonly fetch?: FetchLike;
  readonly eventSource?: (url: string) => EventSource;
  /** Called whenever a BFF call answers UNAUTHENTICATED, so the shell can end the session (SC-SH-04). */
  readonly onUnauthenticated?: () => void;
}

async function toError(response: Response): Promise<BffError> {
  let body: Json = {};
  try {
    body = (await response.json()) as Json;
  } catch {
    // Not an ErrorResponse body; keep the status.
  }
  return new BffError(
    response.status,
    typeof body.error === 'string' ? body.error : 'INTERNAL',
    typeof body.message === 'string' ? body.message : `Request failed (${response.status})`,
    response.headers.get('x-correlation-id') ?? (typeof body.correlation_id === 'string' ? body.correlation_id : null),
    body.retryable === true,
  );
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strOrNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function strs(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function obj(v: unknown): Json {
  return v !== null && typeof v === 'object' ? (v as Json) : {};
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function numOrNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function list(v: unknown): Json[] {
  return Array.isArray(v) ? v.map(obj) : [];
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function counts(v: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(obj(v)).map(([k, n]) => [k, num(n)]));
}

/** Query string from named values; arrays repeat the name, undefined and empty values are left out. */
export function queryString(params: Record<string, string | number | boolean | readonly string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => search.append(name, v));
    else search.append(name, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function parsePortfolioSecuredness(raw: Json): PortfolioSecuredness {
  const summary = obj(raw.portfolio_summary);
  const page = obj(raw.pagination);
  return {
    timestamp: str(raw.timestamp),
    regime: str(raw.regime),
    regimeIsOverride: raw.regime_is_override === true,
    marketDataAgeSeconds: num(raw.market_data_age_seconds),
    summary: {
      totalLoanNotional: str(summary.total_loan_notional),
      aggregateCrv: strOrNull(summary.aggregate_crv),
      portfolioSecurednessRatio: numOrNull(summary.portfolio_securedness_ratio),
      totalUnsecuredExposure: strOrNull(summary.total_unsecured_exposure),
      loanCount: num(summary.loan_count),
      loansByRiskState: counts(summary.loans_by_risk_state),
      incompleteRiskStateCount: num(summary.incomplete_risk_state_count),
      notionalChange24h: str(summary.notional_change_24h),
      crvChange24h: strOrNull(summary.crv_change_24h),
    },
    loans: list(raw.loans).map((r) => ({
      loanId: str(r.loan_id),
      borrower: str(r.borrower),
      loanBalance: str(r.loan_balance),
      collateralAsset: str(r.collateral_asset),
      collateralQuantity: str(r.collateral_quantity),
      spotPrice: str(r.spot_price),
      crv: strOrNull(r.crv),
      securedness: numOrNull(r.securedness),
      unsecuredAmount: strOrNull(r.unsecured_amount),
      maintenanceMarginDistancePct: num(r.maintenance_margin_distance_pct),
      liquidationHorizonHours: numOrNull(r.liquidation_horizon_hours),
      riskState: str(r.risk_state) as RiskState,
      riskStateComplete: r.risk_state_complete === true,
      riskStateDrivers: strings(r.risk_state_drivers),
      riskReview: str(r.risk_review) as RiskReview,
      riskDimensions: list(r.risk_dimensions).map((d) => ({
        dimension: str(d.dimension),
        status: str(d.status) as DimensionStatus,
        reason: str(d.reason),
        operationStatus: strOrNull(d.operation_status),
        flags: strings(d.flags),
        asOf: strOrNull(d.as_of),
      })),
      securednessChange24h: numOrNull(r.securedness_change_24h),
      changeDriver: str(r.change_driver),
      regime: str(r.regime),
      crvAgeSeconds: num(r.crv_age_seconds),
    })),
    deterioration: list(raw.deterioration_waterfall).map((e) => ({
      loanId: str(e.loan_id),
      borrower: str(e.borrower),
      securednessChange24h: num(e.securedness_change_24h),
      priceAttribution: num(e.price_attribution),
      liquidityAttribution: num(e.liquidity_attribution),
      regimeAttribution: num(e.regime_attribution),
      borrowerAttribution: num(e.borrower_attribution),
      operationalAttribution: num(e.operational_attribution),
    })),
    pagination: {
      page: num(page.page),
      pageSize: num(page.page_size),
      totalCount: num(page.total_count),
      totalPages: num(page.total_pages),
    },
  };
}

export function parseConcentration(raw: Json): ConcentrationAnalysis {
  return {
    timestamp: str(raw.timestamp),
    dimension: str(raw.dimension),
    entries: list(raw.entries).map((e) => ({
      name: str(e.name),
      exposureAmount: str(e.exposure_amount),
      exposurePct: num(e.exposure_pct),
      loanCount: num(e.loan_count),
      breach: e.breach === true,
    })),
    policyLimitPct: numOrNull(raw.policy_limit_pct),
  };
}

export function parseLtvTimeSeries(raw: Json): LtvTimeSeries {
  const levels = obj(raw.margin_levels);
  return {
    loanId: strOrNull(raw.loan_id),
    asset: str(raw.asset),
    startDate: str(raw.start_date),
    endDate: str(raw.end_date),
    lastSnapshotTimestamp: strOrNull(raw.last_snapshot_timestamp),
    marginLevels: {
      initialLtv: num(levels.initial_ltv),
      maintenanceMarginLtv: num(levels.maintenance_margin_ltv),
      liquidationTriggerLtv: num(levels.liquidation_trigger_ltv),
    },
    series: list(raw.ltv_series).map((p) => ({
      date: str(p.date),
      ltv: num(p.ltv),
      collateralValue: str(p.collateral_value),
      loanBalance: str(p.loan_balance),
    })),
    regimePeriods: list(raw.regime_periods).map((p) => ({
      startDate: str(p.start_date),
      endDate: strOrNull(p.end_date),
      regime: str(p.regime),
    })),
  };
}

function bins(v: unknown): DrawdownBin[] {
  return list(v).map((b) => ({ lowerPct: num(b.bin_lower_pct), upperPct: num(b.bin_upper_pct), count: num(b.count) }));
}

export function parseDrawdownAnalysis(raw: Json): DrawdownAnalysis {
  return {
    periodStart: str(raw.period_start),
    periodEnd: str(raw.period_end),
    loanCount: num(raw.loan_count),
    loans: list(raw.loan_drawdowns).map((d) => ({
      loanId: str(d.loan_id),
      asset: str(d.asset),
      maxDrawdownPct: num(d.max_drawdown_pct),
      drawdownDurationHours: num(d.drawdown_duration_hours),
      recoveryDurationHours: numOrNull(d.recovery_duration_hours),
      predictedMaxDrawdownPct: numOrNull(d.predicted_max_drawdown_pct),
      drawdownStartDate: str(d.drawdown_start_date),
      regimeAtTrough: str(d.regime_at_trough),
    })),
    frequency: bins(raw.frequency_distribution),
    predicted: bins(raw.predicted_distribution),
  };
}

export function parseValuation(raw: Json): CollateralValuation {
  return {
    loanId: str(raw.loan_id),
    asset: str(raw.asset),
    price: str(raw.price),
    collateralValueUsd: str(raw.collateral_value_usd),
    ltv: str(raw.ltv),
    distanceToMarginCallPct: str(raw.distance_to_margin_call_pct),
    priceEventTime: str(raw.price_event_time),
    stale: raw.stale === true,
  };
}

export function parseSecurityContext(raw: Json): SecurityContext {
  const id = obj(raw.identification);
  const auth = obj(raw.authorisation);
  const comm = obj(raw.communication);
  const rt = obj(raw.runtime);
  return {
    identification: {
      userDisplayName: str(id.user_display_name),
      userId: str(id.user_id),
      identityProvider: str(id.identity_provider),
      authMethods: strs(id.auth_methods),
      sessionStartedAt: str(id.session_started_at),
      sessionExpiresAt: str(id.session_expires_at),
      stepUpActive: id.step_up_active === true,
      stepUpExpiresAt: strOrNull(id.step_up_expires_at),
    },
    authorisation: {
      roles: strs(auth.roles),
      policyBundleVersion: str(auth.policy_bundle_version),
      actions: (Array.isArray(auth.actions) ? auth.actions : []).map((a) => {
        const x = obj(a);
        return {
          action: str(x.action),
          psasOp: str(x.psas_op),
          permitted: x.permitted === true,
          highConsequence: x.high_consequence === true,
          requiresStepUp: x.requires_step_up === true,
          requiresP21Approval: x.requires_p21_approval === true,
        };
      }),
      permissionsAvailable: auth.permissions_available === true,
    },
    communication: {
      clientTlsVersion: str(comm.client_tls_version),
      serverCertSubject: str(comm.server_cert_subject),
      serverCertIssuer: str(comm.server_cert_issuer),
      serverCertNotAfter: strOrNull(comm.server_cert_not_after),
      serverCertFingerprintPrefix: str(comm.server_cert_fingerprint_prefix),
      serviceMtlsStatus: str(comm.service_mtls_status),
    },
    runtime: {
      environment: str(rt.environment) as Environment,
      environmentDataRule: str(rt.environment_data_rule),
      appBuildVersion: str(rt.app_build_version),
      bffBuildVersion: str(rt.bff_build_version),
      buildSignatureVerified: rt.build_signature_verified === true,
      hostingRegion: str(rt.hosting_region),
      standIns: (Array.isArray(rt.stand_ins) ? rt.stand_ins : []).map((s) => {
        const x = obj(s);
        return { owner: str(x.owner), provides: str(x.provides), behaviour: str(x.behaviour) };
      }),
    },
    generatedAt: str(raw.generated_at),
  };
}

export class FetchBffClient implements IBffClient {
  private readonly fetchFn: FetchLike;
  private readonly eventSourceFn: (url: string) => EventSource;
  private readonly onUnauthenticated: () => void;

  constructor(options: FetchBffClientOptions = {}) {
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.eventSourceFn = options.eventSource ?? ((url) => new EventSource(url));
    this.onUnauthenticated = options.onUnauthenticated ?? (() => undefined);
  }

  private async call(path: string, init: RequestInit = {}): Promise<Json> {
    const response = await this.fetchFn(`${BFF_PREFIX}${path}`, {
      ...init,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json', ...(init.headers ?? {}) },
    });
    if (!response.ok) {
      const error = await toError(response);
      if (error.unauthenticated) this.onUnauthenticated();
      throw error;
    }
    return (await response.json()) as Json;
  }

  async getSession(): Promise<SessionSummary | null> {
    try {
      const body = await this.call('/auth/session');
      return {
        userDisplayName: str(body.user_display_name),
        roles: strs(body.roles),
        sessionExpiresAt: new Date(str(body.session_expires_at)),
        csrfToken: str(body.csrf_token),
      };
    } catch (error) {
      if (error instanceof BffError && error.unauthenticated) return null;
      throw error;
    }
  }

  async getSecurityContext(screenId: string): Promise<SecurityContext> {
    const body = await this.call(`/session/security-context?screen_id=${encodeURIComponent(screenId)}`);
    return parseSecurityContext(body);
  }

  async logout(csrfToken: string): Promise<string | null> {
    const body = await this.call('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrfToken } });
    return strOrNull(body.end_session_url);
  }

  streamCollateralValuations(onFrame: (frame: ValuationFrame) => void, onError: () => void): ValuationStream {
    const source = this.eventSourceFn(`${BFF_PREFIX}/stream/collateral-valuations`);
    // The BFF names its events (`valuation`, `heartbeat`), so they do not reach onmessage.
    source.addEventListener('valuation', (event: Event) => {
      try {
        // Decimal fields are strings on the wire, so JSON.parse keeps them exact.
        onFrame(parseValuation(obj(JSON.parse((event as MessageEvent<string>).data))));
      } catch {
        onError();
      }
    });
    source.onerror = () => onError();
    return { close: () => source.close() };
  }

  async getPortfolioSecuredness(query: SecurednessQuery, signal?: AbortSignal): Promise<PortfolioSecuredness> {
    const path = `/portfolio/securedness${queryString({
      regime_override: query.regimeOverride,
      filter_risk_state: query.riskStates,
      filter_asset: query.assets,
      filter_borrower: query.borrower,
      sort_by: query.sortBy,
      sort_direction: query.sortDirection,
      page: query.page,
      page_size: query.pageSize,
    })}`;
    return parsePortfolioSecuredness(await this.call(path, { signal }));
  }

  async getConcentration(signal?: AbortSignal): Promise<ConcentrationAnalysis> {
    return parseConcentration(await this.call('/portfolio/concentration?dimension=ASSET', { signal }));
  }

  async getLtvTimeSeries(query: LtvQuery, signal?: AbortSignal): Promise<LtvTimeSeries> {
    const path = `/history/ltv${queryString({
      loan_id: query.loanId,
      asset: query.asset,
      start_date: query.startDate,
      end_date: query.endDate,
      include_regime_overlay: query.includeRegimeOverlay,
    })}`;
    return parseLtvTimeSeries(await this.call(path, { signal }));
  }

  async getDrawdownAnalysis(query: DrawdownQuery, signal?: AbortSignal): Promise<DrawdownAnalysis> {
    const path = `/history/drawdown${queryString({
      asset: query.asset,
      start_date: query.startDate,
      end_date: query.endDate,
      borrower_id: query.borrowerId,
    })}`;
    return parseDrawdownAnalysis(await this.call(path, { signal }));
  }
}
