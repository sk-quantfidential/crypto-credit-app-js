/**
 * IBffClient over fetch, same origin under /api/v1. The session cookie travels with `credentials: 'same-origin'`;
 * nothing here reads or stores a token.
 */

import {
  BffError,
  type IBffClient,
  type ILtvLimitsClient,
  type SecurityContext,
} from '@/application/ports/IBffClient';
import type {
  CollateralValuation,
  ConcentrationAnalysis,
  DrawdownAnalysis,
  DrawdownBin,
  DrawdownQuery,
  EventEffect,
  HistoryInterval,
  HistoryStatus,
  LtvPoint,
  LtvQuery,
  LtvTimeSeries,
  MarginDistanceQuery,
  MarginDistanceSeries,
  MarginLevelSet,
  TimePeriod,
  BorrowerSegmentName,
  MarginCallHistory,
  MarginCallOutcome,
  MarginCallQuery,
  PortfolioSecuredness,
  RiskState,
  RiskReview,
  DimensionStatus,
  SecurednessQuery,
} from '@/application/dtos/screens';
import type {
  CatalogueAsset,
  MarketPrices,
  PriceSeries,
  PriceSeriesQuery,
  PanelList,
  SavedPanelList,
  UpdateHandlers,
  UpdateRequest,
} from '@/application/dtos/marketPrices';
import type { UpdateStream } from '@/application/ports/IMarketPricesClient';
import {
  LIMIT_FIELDS,
  type ApprovalChallenge,
  type ApproverEntry,
  type AuditTrail,
  type BookCheck,
  type CellChange,
  type DeployResult,
  type LimitCell,
  type LimitCellKey,
  type LimitCellProposal,
  type LimitExceptions,
  type LimitField,
  type LtvLimits,
  type LtvLimitsQuery,
  type PasskeyChallenge,
  type PasskeyRegistrationOptions,
  type ProposeResult,
} from '@/application/dtos/ltvLimits';
import { BFF_PREFIX, type SessionSummary } from '@/application/shell/session';
import type { Environment } from '@/application/shell/screenRegister';
import { list, num, numOrNull, obj, str, strOrNull, strs, type Json } from './json';
import { parseBarChange, parseCatalogue, parseMarketPrices, parsePanelList, parsePriceFrame, parsePriceSeries } from './marketPrices';

const PANEL_LIST_PATH = '/preferences/market_prices_panel';

/** EventSource.CLOSED, which test environments without EventSource lack. */
const EVENT_SOURCE_CLOSED = 2;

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
      pricePolicy: str(r.price_policy),
      liquidationHorizonHours: numOrNull(r.liquidation_horizon_hours),
      riskState: str(r.risk_state) as RiskState,
      riskStateComplete: r.risk_state_complete === true,
      riskStateDrivers: strs(r.risk_state_drivers),
      riskReview: str(r.risk_review) as RiskReview,
      riskDimensions: list(r.risk_dimensions).map((d) => ({
        dimension: str(d.dimension),
        status: str(d.status) as DimensionStatus,
        reason: str(d.reason),
        operationStatus: strOrNull(d.operation_status),
        flags: strs(d.flags),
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

function historyStatus(v: unknown): HistoryStatus {
  return v === 'LOADING' ? 'LOADING' : 'READY';
}

function interval(v: unknown): HistoryInterval {
  return v === '1h' ? '1h' : '1d';
}

function levels(raw: Json): MarginLevelSet {
  return {
    refundLtv: numOrNull(raw.refund_ltv),
    initialLtv: num(raw.initial_ltv),
    maintenanceMarginLtv: num(raw.maintenance_margin_ltv),
    liquidationTriggerLtv: num(raw.liquidation_trigger_ltv),
  };
}

function periods(v: unknown): TimePeriod[] {
  return list(v).map((p) => ({ start: str(p.start), end: str(p.end) }));
}

function eventEffect(raw: Json): EventEffect {
  return {
    effectiveAt: str(raw.effective_at),
    quantityChange: strOrNull(raw.quantity_change),
    balanceChange: strOrNull(raw.balance_change),
    termSheetVersion: strOrNull(raw.term_sheet_version),
  };
}

export function parseLtvTimeSeries(raw: Json): LtvTimeSeries {
  return {
    loanId: str(raw.loan_id),
    asset: str(raw.asset),
    lastSnapshotTimestamp: strOrNull(raw.last_snapshot_timestamp),
    closedAt: strOrNull(raw.closed_at),
    interval: interval(raw.interval),
    ltvBalanceBasis: str(raw.ltv_balance_basis),
    levelSteps: list(raw.level_steps).map((s) => ({
      ...levels(s),
      from: str(s.from),
      maintenancePrice: strOrNull(s.maintenance_price),
      liquidationPrice: strOrNull(s.liquidation_price),
    })),
    series: list(raw.ltv_series).map((p) => ({
      time: str(p.time),
      point: str(p.point) as LtvPoint['point'],
      ltv: num(p.ltv),
      collateralPrice: str(p.collateral_price),
      collateralQuantity: str(p.collateral_quantity),
      loanBalance: str(p.loan_balance),
      calculated: p.calculated === true,
      distancePct: num(p.distance_pct),
      dayHighLtv: numOrNull(p.day_high_ltv),
      dayHighTime: strOrNull(p.day_high_time),
    })),
    loanEvents: list(raw.loan_events).map((e) => ({
      ...eventEffect(e),
      eventId: str(e.event_id),
      eventType: str(e.event_type),
      recordedAt: str(e.recorded_at),
      corrected: e.corrected === true,
      correctedAt: strOrNull(e.corrected_at),
      firstRecorded: e.first_recorded ? eventEffect(obj(e.first_recorded)) : null,
    })),
    historyStatus: historyStatus(raw.history_status),
    firstAvailable: strOrNull(raw.first_available),
    gaps: periods(raw.gaps),
    calculatedPeriods: periods(raw.calculated_periods),
    regimePeriods: list(raw.regime_periods).map((p) => ({
      startDate: str(p.start_date),
      endDate: strOrNull(p.end_date),
      regime: str(p.regime),
    })),
    marginEvents: list(raw.margin_events).map((e) => ({
      time: str(e.time),
      callId: str(e.call_id),
      loanId: str(e.loan_id),
      needsReview: e.needs_review === true,
      triggerLtv: num(e.trigger_ltv),
      outcome: str(e.outcome) as MarginCallOutcome,
    })),
    marginEventsAvailable: raw.margin_events_available === true,
  };
}

export function parseMarginDistanceSeries(raw: Json): MarginDistanceSeries {
  return {
    interval: interval(raw.interval),
    historyStatus: historyStatus(raw.history_status),
    lines: list(raw.lines).map((l) => ({
      loanId: str(l.loan_id),
      borrower: str(l.borrower),
      asset: str(l.asset),
      closedAt: strOrNull(l.closed_at),
      latestDistancePct: numOrNull(l.latest_distance_pct),
      latestLtv: numOrNull(l.latest_ltv),
      maintenanceMarginLtv: numOrNull(l.maintenance_margin_ltv),
      points: list(l.points).map((p) => ({
        time: str(p.time),
        distancePct: num(p.distance_pct),
        calculated: p.calculated === true,
      })),
      gaps: periods(l.gaps),
    })),
  };
}

export function parseMarginCallHistory(raw: Json): MarginCallHistory {
  const s = obj(raw.summary);
  return {
    periodStart: str(raw.period_start),
    periodEnd: str(raw.period_end),
    totalCalls: num(raw.total_calls),
    summary: {
      cureCount: num(s.cure_count),
      partialCureCount: num(s.partial_cure_count),
      liquidationCount: num(s.liquidation_count),
      defaultCount: num(s.default_count),
      openCount: num(s.open_count),
      clearedByExceptionCount: num(s.cleared_by_exception_count),
      cureRate: num(s.cure_rate),
      partialCureRate: num(s.partial_cure_rate),
      nonCureRate: num(s.non_cure_rate),
      medianCureTimeHours: numOrNull(s.median_cure_time_hours),
      policyCureDeadlineHours: numOrNull(s.policy_cure_deadline_hours),
    },
    calls: list(raw.calls).map((c) => ({
      callId: str(c.call_id),
      loanId: str(c.loan_id),
      asset: str(c.asset),
      callDate: str(c.call_date),
      triggerLtv: num(c.trigger_ltv),
      cureLevelLtv: num(c.cure_level_ltv),
      cureDeadline: str(c.cure_deadline),
      requiredAmount: str(c.required_amount),
      cureAmount: strOrNull(c.cure_amount),
      cureTimeHours: numOrNull(c.cure_time_hours),
      closedAt: strOrNull(c.closed_at),
      outcome: str(c.outcome) as MarginCallOutcome,
      regimeAtCall: str(c.regime_at_call),
      needsReview: c.needs_review === true,
    })),
    cureTimeDistribution: list(raw.cure_time_distribution).map((b) => ({
      lowerHours: num(b.bin_lower_hours),
      upperHours: num(b.bin_upper_hours),
      count: num(b.count),
    })),
    borrowerSegments: list(raw.borrower_segments).map((g) => ({
      segment: str(g.segment) as BorrowerSegmentName,
      borrowerCount: num(g.borrower_count),
      avgCureTimeHours: numOrNull(g.avg_cure_time_hours),
      avgTopupAmount: strOrNull(g.avg_topup_amount),
      description: str(g.description),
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
    loansWithoutPrice: strs(raw.loans_without_price),
    historyStatus: historyStatus(raw.history_status),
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

function cellKey(r: Json): LimitCellKey {
  return {
    collateralAsset: str(r.collateral_asset),
    creditRatingBand: str(r.credit_rating_band),
    operationalGrade: str(r.operational_grade),
    marketOutlook: str(r.market_outlook),
    mporBand: str(r.mpor_band),
  };
}

function cellKeyWire(k: LimitCellKey): Json {
  return {
    collateral_asset: k.collateralAsset,
    credit_rating_band: k.creditRatingBand,
    operational_grade: k.operationalGrade,
    market_outlook: k.marketOutlook,
    mpor_band: k.mporBand,
  };
}

function limitCell(r: Json): LimitCell {
  const ceilings = Object.fromEntries(LIMIT_FIELDS.map((f) => [f, strOrNull(r[f])])) as Record<LimitField, string | null>;
  return { ...cellKey(r), lendingAllowed: r.lending_allowed === true, ceilings };
}

function cellChange(r: Json): CellChange {
  return {
    ...cellKey(r),
    fieldName: str(r.field_name),
    oldValue: strOrNull(r.old_value),
    newValue: strOrNull(r.new_value),
    direction: str(r.direction),
  };
}

export function parseLtvLimits(raw: Json): LtvLimits {
  const table = obj(raw.limit_table);
  const ref = obj(raw.reference);
  return {
    limitTable: {
      version: num(table.version),
      status: str(table.status),
      effectiveDate: strOrNull(table.effective_date),
      ratingScale: str(table.rating_scale),
      proposedBy: str(table.proposed_by),
      approvedBy: strOrNull(table.approved_by),
      approvalDate: strOrNull(table.approval_date),
      rationale: str(table.rationale),
      cells: list(table.cells).map(limitCell),
    },
    pendingProposals: list(raw.pending_proposals).map((p) => ({
      proposalId: str(p.proposal_id),
      baseVersion: num(p.base_version),
      status: str(p.status),
      proposedBy: str(p.proposed_by),
      proposedAt: str(p.proposed_at),
      summary: str(p.summary),
      changes: list(p.changes).map(cellChange),
    })),
    reference: {
      collateralAssets: strs(ref.collateral_assets),
      creditRatingBands: strs(ref.credit_rating_bands),
      operationalGrades: strs(ref.operational_grades),
      marketOutlooks: strs(ref.market_outlooks),
      mporBands: list(ref.mpor_bands).map((b) => ({ mporBand: str(b.mpor_band), maxHours: numOrNull(b.max_hours) })),
    },
  };
}

export function parseBookCheck(raw: Json): BookCheck {
  return {
    checkedAgainstVersion: num(raw.checked_against_version),
    proposalId: strOrNull(raw.proposal_id),
    checkedAt: str(raw.checked_at),
    loansChecked: num(raw.loans_checked),
    loansWithoutAppraisal: num(raw.loans_without_appraisal),
    aboveLimitFlaggedCount: num(raw.above_limit_flagged_count),
    aboveLimitWithExceptionCount: num(raw.above_limit_with_exception_count),
    loans: list(raw.loans).map((l) => ({
      loanId: str(l.loan_id),
      appraisalId: strOrNull(l.appraisal_id),
      cell: l.cell ? cellKey(obj(l.cell)) : null,
      status: str(l.status),
      fields: list(l.fields).map((f) => ({
        fieldName: str(f.field_name),
        loanValue: str(f.loan_value),
        limitValue: strOrNull(f.limit_value),
        aboveLimit: f.above_limit === true,
      })),
      nextReviewDate: strOrNull(l.next_review_date),
      exceptionIds: strs(l.exception_ids),
    })),
  };
}

export function parseLimitExceptions(raw: Json): LimitExceptions {
  return {
    exceptions: list(raw.exceptions).map((e) => ({
      exceptionId: str(e.exception_id),
      loanId: str(e.loan_id),
      appraisalId: str(e.appraisal_id),
      cell: cellKey(obj(e.cell)),
      limitVersion: num(e.limit_version),
      fieldName: str(e.field_name),
      loanValue: strOrNull(e.loan_value),
      limitValue: strOrNull(e.limit_value),
      committee: str(e.committee),
      signedOffAt: str(e.signed_off_at),
      rationale: str(e.rationale),
      impact: str(e.impact),
      timeLimit: strOrNull(e.time_limit),
      reviewDate: str(e.review_date),
      status: str(e.status),
    })),
    totalCount: num(raw.total_count),
    nextPageToken: strOrNull(raw.next_page_token),
  };
}

export function parseAuditTrail(raw: Json): AuditTrail {
  return {
    entries: list(raw.entries).map((e) => ({
      entryId: str(e.entry_id),
      timestamp: str(e.timestamp),
      action: str(e.action),
      proposalId: strOrNull(e.proposal_id),
      version: numOrNull(e.version),
      changes: list(e.changes).map(cellChange),
      actor: str(e.actor),
      rationale: strOrNull(e.rationale),
    })),
    totalCount: num(raw.total_count),
    nextPageToken: strOrNull(raw.next_page_token),
  };
}

function approverEntry(r: Json): ApproverEntry {
  return {
    entryId: str(r.entry_id),
    userId: str(r.user_id),
    operations: strs(r.operations),
    status: str(r.status),
    activatedBy: strOrNull(r.activated_by),
  };
}

export class FetchBffClient implements IBffClient, ILtvLimitsClient {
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

  streamUpdates(request: UpdateRequest, handlers: UpdateHandlers): UpdateStream {
    const priced = request.priceAssets.length > 0;
    const topics = [
      ...(request.valuations ? ['valuations'] : []),
      ...(priced ? ['prices'] : []),
      ...(priced && request.bars ? ['bars'] : []),
    ];
    const source = this.eventSourceFn(
      `${BFF_PREFIX}/stream/updates${queryString({ topics, assets: request.priceAssets })}`,
    );
    // The BFF names its events, so they do not reach onmessage. Decimal fields are strings on the wire, so JSON.parse
    // keeps them exact. An event that cannot be read is dropped: the next one, or the next read, replaces it.
    const listen = (name: string, handle: (data: Json) => void) =>
      source.addEventListener(name, (event: Event) => {
        let data: Json;
        try {
          data = obj(JSON.parse((event as MessageEvent<string>).data));
        } catch {
          return;
        }
        handle(data);
      });
    listen('valuation', (data) => handlers.onValuation?.(parseValuation(data)));
    listen('price', (data) => handlers.onPrice?.(parsePriceFrame(data)));
    listen('bar', (data) => handlers.onBar?.(parseBarChange(data)));
    source.addEventListener('heartbeat', () => handlers.onHeartbeat?.());
    source.onopen = () => handlers.onOpen?.();
    // The browser reconnects by itself after a dropped connection, but not after an error answer.
    source.onerror = () => handlers.onLost?.(source.readyState !== EVENT_SOURCE_CLOSED);
    return { close: () => source.close() };
  }

  async getMarketPrices(signal?: AbortSignal): Promise<MarketPrices> {
    return parseMarketPrices(await this.call('/market-prices', { signal }));
  }

  async getAssetCatalogue(signal?: AbortSignal): Promise<readonly CatalogueAsset[]> {
    return parseCatalogue(await this.call('/market-prices/catalogue', { signal }));
  }

  async getAssetPriceSeries(query: PriceSeriesQuery, signal?: AbortSignal): Promise<PriceSeries> {
    const path = `/market-prices/${encodeURIComponent(query.symbol)}/series${queryString({
      interval: query.interval,
      [query.source.kind]: query.source.name,
      from: query.from,
      to: query.to,
      include_forming: query.includeForming,
    })}`;
    return parsePriceSeries(await this.call(path, { signal }));
  }

  async getPanelList(signal?: AbortSignal): Promise<SavedPanelList> {
    return parsePanelList(await this.call(PANEL_LIST_PATH, { signal }));
  }

  async savePanelList(csrfToken: string, expectedRevision: number, value: PanelList): Promise<SavedPanelList> {
    const raw = await this.call(PANEL_LIST_PATH, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ expected_revision: expectedRevision, value }),
    });
    return parsePanelList(raw);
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
      start_date: query.startDate,
      end_date: query.endDate,
      known_at: query.knownAt,
    })}`;
    return parseLtvTimeSeries(await this.call(path, { signal }));
  }

  async getMarginDistanceSeries(query: MarginDistanceQuery, signal?: AbortSignal): Promise<MarginDistanceSeries> {
    const path = `/history/margin-distance${queryString({
      asset: query.asset,
      start_date: query.startDate,
      end_date: query.endDate,
      known_at: query.knownAt,
    })}`;
    return parseMarginDistanceSeries(await this.call(path, { signal }));
  }

  async getDrawdownAnalysis(query: DrawdownQuery, signal?: AbortSignal): Promise<DrawdownAnalysis> {
    const path = `/history/drawdown${queryString({
      asset: query.asset,
      start_date: query.startDate,
      end_date: query.endDate,
      borrower_id: query.borrowerId,
      known_at: query.knownAt,
    })}`;
    return parseDrawdownAnalysis(await this.call(path, { signal }));
  }

  async getMarginCallHistory(query: MarginCallQuery, signal?: AbortSignal): Promise<MarginCallHistory> {
    const path = `/history/margin-calls${queryString({
      asset: query.asset,
      start_date: query.startDate,
      end_date: query.endDate,
      loan_id: query.loanId,
      outcome_filter: query.outcomes,
      known_at: query.knownAt,
    })}`;
    return parseMarginCallHistory(await this.call(path, { signal }));
  }

  // Screen G, step-up and approver passkeys ---------------------------------------------------------------------

  private command(path: string, csrfToken: string, body: unknown): Promise<Json> {
    return this.call(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify(body),
    });
  }

  async getLtvLimits(query: LtvLimitsQuery, signal?: AbortSignal): Promise<LtvLimits> {
    const path = `/margin/ltv-limits${queryString({
      version: query.version,
      collateral_asset: query.collateralAsset,
      credit_rating_band: query.creditRatingBand,
      operational_grade: query.operationalGrade,
      market_outlook: query.marketOutlook,
      mpor_band: query.mporBand,
    })}`;
    return parseLtvLimits(await this.call(path, { signal }));
  }

  async proposeLimitChange(
    csrfToken: string,
    baseVersion: number,
    cells: readonly LimitCellProposal[],
    rationale: string,
  ): Promise<ProposeResult> {
    const body = {
      base_version: baseVersion,
      rationale,
      cells: cells.map((c) => ({
        ...cellKeyWire(c),
        lending_allowed: c.lendingAllowed,
        // Decimal strings, never numbers; a closed cell sends none.
        ...Object.fromEntries(LIMIT_FIELDS.filter((f) => c.ceilings[f] !== null).map((f) => [f, c.ceilings[f]])),
      })),
    };
    const raw = await this.command('/margin/limit-proposals', csrfToken, body);
    return {
      proposalId: str(raw.proposal_id),
      status: str(raw.status),
      proposedAt: str(raw.proposed_at),
      validationWarnings: strs(raw.validation_warnings),
    };
  }

  async getApprovalChallenge(csrfToken: string, proposalId: string): Promise<ApprovalChallenge> {
    const raw = await this.command(
      `/margin/limit-proposals/${encodeURIComponent(proposalId)}/approval-challenge`,
      csrfToken,
      {},
    );
    return {
      proposalId: str(raw.proposal_id),
      digest: str(raw.digest),
      challengeId: str(raw.challenge_id),
      expiresAt: strOrNull(raw.expires_at),
      options: raw.options && typeof raw.options === 'object' ? (raw.options as Json) : null,
    };
  }

  async approveLimitChange(csrfToken: string, proposalId: string, assertion: string): Promise<void> {
    await this.command(`/margin/limit-proposals/${encodeURIComponent(proposalId)}/approve`, csrfToken, {
      approval_assertion: assertion,
    });
  }

  async rejectLimitChange(csrfToken: string, proposalId: string, rationale: string): Promise<void> {
    await this.command(`/margin/limit-proposals/${encodeURIComponent(proposalId)}/reject`, csrfToken, {
      rejection_rationale: rationale,
    });
  }

  async deployLimitTable(csrfToken: string, proposalId: string, effectiveDate: string): Promise<DeployResult> {
    const raw = await this.command(`/margin/limit-proposals/${encodeURIComponent(proposalId)}/deploy`, csrfToken, {
      effective_date: effectiveDate,
    });
    return {
      version: num(raw.version),
      status: str(raw.status),
      effectiveDate: str(raw.effective_date),
      supersededVersion: numOrNull(raw.superseded_version),
    };
  }

  async getBookCheck(proposalId: string | null, aboveLimitOnly: boolean, signal?: AbortSignal): Promise<BookCheck> {
    const path = `/margin/book-check${queryString({
      proposal_id: proposalId ?? undefined,
      above_limit_only: aboveLimitOnly ? 'true' : undefined,
    })}`;
    return parseBookCheck(await this.call(path, { signal }));
  }

  async getLimitExceptions(statuses: readonly string[], signal?: AbortSignal): Promise<LimitExceptions> {
    return parseLimitExceptions(await this.call(`/margin/limit-exceptions${queryString({ status: statuses })}`, { signal }));
  }

  async getLimitAuditTrail(signal?: AbortSignal): Promise<AuditTrail> {
    return parseAuditTrail(await this.call('/margin/limit-audit-trail', { signal }));
  }

  async startStepUp(csrfToken: string, returnTo: string): Promise<string> {
    const raw = await this.command('/auth/step-up', csrfToken, { return_to: returnTo });
    return str(raw.authorization_url);
  }

  async getPasskeyRegistrationOptions(csrfToken: string): Promise<PasskeyRegistrationOptions> {
    const raw = await this.command('/approvers/passkeys/options', csrfToken, {});
    return { registrationId: str(raw.registration_id), options: obj(raw.options) };
  }

  async registerPasskey(
    csrfToken: string,
    registrationId: string,
    credential: Record<string, unknown>,
  ): Promise<ApproverEntry> {
    return approverEntry(
      await this.command('/approvers/passkeys', csrfToken, { registration_id: registrationId, credential }),
    );
  }

  async getPasskeyActivationChallenge(
    csrfToken: string,
    entryId: string,
    subjectUserId: string,
  ): Promise<PasskeyChallenge> {
    const raw = await this.command(
      `/approvers/passkeys/${encodeURIComponent(entryId)}/activation-challenge`,
      csrfToken,
      { subject_user_id: subjectUserId },
    );
    return { challengeId: str(raw.challenge_id), options: obj(raw.options) };
  }

  async activatePasskey(
    csrfToken: string,
    entryId: string,
    challengeId: string,
    assertion: Record<string, unknown>,
  ): Promise<ApproverEntry> {
    return approverEntry(
      await this.command(`/approvers/passkeys/${encodeURIComponent(entryId)}/activate`, csrfToken, {
        challenge_id: challengeId,
        assertion,
      }),
    );
  }
}
