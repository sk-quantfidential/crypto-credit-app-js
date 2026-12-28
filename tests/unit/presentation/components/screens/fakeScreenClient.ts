/** A controllable IBffClient for the Screen A and F tests. */

import type {
  CollateralValuation,
  ConcentrationAnalysis,
  DrawdownAnalysis,
  DrawdownQuery,
  LoanEventMarker,
  LoanSecurednessRow,
  LtvPoint,
  LtvQuery,
  LtvTimeSeries,
  MarginCallHistory,
  MarginCallQuery,
  MarginDistanceLine,
  MarginDistanceQuery,
  MarginDistanceSeries,
  PortfolioSecuredness,
  SecurednessQuery,
} from '@/application/dtos/screens';
import { BffError, type IBffClient } from '@/application/ports/IBffClient';
import { unusedLtvLimitsClient } from './fakeLtvLimitsClient';

export function row(overrides: Partial<LoanSecurednessRow> = {}): LoanSecurednessRow {
  return {
    loanId: 'LOAN-001',
    borrower: 'Crypto Capital Partners',
    loanBalance: '15000000.00',
    collateralAsset: 'BTC',
    collateralQuantity: '320',
    spotPrice: '95000',
    crv: '29184000.00',
    securedness: 1.9456,
    unsecuredAmount: '0',
    maintenanceMarginDistancePct: 29.51,
    liquidationHorizonHours: null,
    riskState: 'GREEN',
    riskStateComplete: true,
    riskStateDrivers: [],
    riskReview: 'NONE',
    riskDimensions: [
      { dimension: 'LIQUIDATION', status: 'GREEN', reason: 'LTV 49.3% below Maintenance 70.0%', operationStatus: null, flags: [], asOf: '2026-12-14T09:00:00Z' },
      { dimension: 'MARGIN', status: 'GREEN', reason: 'LTV 49.3% clear of Maintenance 70.0%', operationStatus: null, flags: [], asOf: '2026-12-14T09:00:00Z' },
    ],
    securednessChange24h: 0,
    changeDriver: 'PRICE',
    regime: 'normal',
    crvAgeSeconds: 0,
    ...overrides,
  };
}

/** A Red loan: Margin breached, Liquidation Amber (SC-PS-03). */
export const redMargin: Partial<LoanSecurednessRow> = {
  riskState: 'RED',
  riskStateDrivers: ['MARGIN'],
  riskDimensions: [
    { dimension: 'LIQUIDATION', status: 'AMBER', reason: 'LTV 74.1% at or above Maintenance 70.0%', operationStatus: null, flags: [], asOf: '2026-12-14T09:00:00Z' },
    { dimension: 'MARGIN', status: 'RED', reason: 'LTV 74.1% at or above Maintenance 70.0%: margin call needed', operationStatus: null, flags: [], asOf: '2026-12-14T09:00:00Z' },
    { dimension: 'BREACH', status: 'GREY', reason: 'No payment or margin delivery records', operationStatus: null, flags: [], asOf: null },
  ],
};

export function portfolio(overrides: Partial<PortfolioSecuredness> = {}): PortfolioSecuredness {
  const loans = overrides.loans ?? [
    row(),
    row({ loanId: 'LOAN-005', borrower: 'Crypto Trading Group', securedness: 0.88, ...redMargin, unsecuredAmount: '1200000.00', securednessChange24h: -0.08 }),
  ];
  return {
    timestamp: '2026-12-14T09:00:00Z',
    regime: 'normal',
    regimeIsOverride: false,
    marketDataAgeSeconds: 0,
    summary: {
      totalLoanNotional: '150000000.00',
      aggregateCrv: '142500000.00',
      portfolioSecurednessRatio: 0.95,
      totalUnsecuredExposure: '1200000.00',
      loanCount: loans.length,
      loansByRiskState: { GREEN: 1, AMBER: 0, RED: 1 },
      incompleteRiskStateCount: 0,
      notionalChange24h: '0',
      crvChange24h: '-250000.00',
    },
    loans,
    deterioration: [
      {
        loanId: 'LOAN-005',
        borrower: 'Crypto Trading Group',
        securednessChange24h: -0.08,
        priceAttribution: -0.08,
        liquidityAttribution: 0,
        regimeAttribution: 0,
        borrowerAttribution: 0,
        operationalAttribution: 0,
      },
    ],
    pagination: { page: 1, pageSize: 50, totalCount: loans.length, totalPages: 1 },
    ...overrides,
  };
}

export const CONCENTRATION: ConcentrationAnalysis = {
  timestamp: '2026-12-14T09:00:00Z',
  dimension: 'ASSET',
  entries: [
    { name: 'BTC', exposureAmount: '43000000.00', exposurePct: 44.79, loanCount: 4, breach: false },
    { name: 'ETH', exposureAmount: '32000000.00', exposurePct: 33.33, loanCount: 3, breach: true },
  ],
  policyLimitPct: null,
};

function point(time: string, ltv: number, overrides: Partial<LtvPoint> = {}): LtvPoint {
  return {
    time,
    point: 'REGULAR',
    ltv,
    collateralPrice: '95000.00',
    collateralQuantity: '320.00000000',
    loanBalance: '15000000.00',
    calculated: false,
    distancePct: Number(((1 - ltv / 0.7) * 100).toFixed(2)),
    dayHighLtv: ltv,
    dayHighTime: time,
    ...overrides,
  };
}

export function loanEvent(overrides: Partial<LoanEventMarker> & Pick<LoanEventMarker, 'eventType' | 'effectiveAt'>): LoanEventMarker {
  return {
    eventId: `${overrides.eventType}-${overrides.effectiveAt}`,
    recordedAt: overrides.effectiveAt,
    quantityChange: null,
    balanceChange: null,
    termSheetVersion: null,
    corrected: false,
    correctedAt: null,
    firstRecorded: null,
    ...overrides,
  };
}

/** LOAN-001: paid out 1 March; a corrected top-up on 1 June, with a margin call made before the correction. */
export const LTV: LtvTimeSeries = {
  loanId: 'LOAN-001',
  asset: 'BTC',
  lastSnapshotTimestamp: '2026-12-14T00:00:00Z',
  closedAt: null,
  interval: '1d',
  ltvBalanceBasis: 'principal',
  levelSteps: [
    { from: '2026-03-01T14:00:00Z', refundLtv: 0.4, initialLtv: 0.55, maintenanceMarginLtv: 0.7, liquidationTriggerLtv: 0.9, maintenancePrice: '71428.57142857', liquidationPrice: '55555.55555556' },
    { from: '2026-06-01T10:00:00Z', refundLtv: 0.4, initialLtv: 0.55, maintenanceMarginLtv: 0.7, liquidationTriggerLtv: 0.9, maintenancePrice: '66964.28571429', liquidationPrice: '52083.33333333' },
  ],
  series: [
    point('2026-03-01T14:00:00Z', 0.52, { point: 'AFTER_EVENT', dayHighLtv: null, dayHighTime: null, collateralQuantity: '300.00000000' }),
    point('2026-03-02T00:00:00Z', 0.53, { collateralQuantity: '300.00000000' }),
    point('2026-05-20T00:00:00Z', 0.68, { dayHighLtv: 0.72, dayHighTime: '2026-05-19T05:00:00Z', collateralQuantity: '300.00000000' }),
    point('2026-06-01T10:00:00Z', 0.6, { point: 'BEFORE_EVENT', dayHighLtv: null, dayHighTime: null, collateralQuantity: '300.00000000' }),
    point('2026-06-01T10:00:00Z', 0.56, { point: 'AFTER_EVENT', dayHighLtv: null, dayHighTime: null }),
    point('2026-09-01T00:00:00Z', 0.5),
    point('2026-12-14T00:00:00Z', 0.4934),
  ],
  loanEvents: [
    loanEvent({ eventType: 'loan.created', effectiveAt: '2026-03-01T10:00:00Z', termSheetVersion: 'TS-1' }),
    loanEvent({ eventType: 'collateral.booked', effectiveAt: '2026-03-01T13:00:00Z', quantityChange: '300.00' }),
    loanEvent({ eventType: 'loan.principal_disbursed', effectiveAt: '2026-03-01T14:00:00Z', balanceChange: '15000000.00' }),
    loanEvent({ eventType: 'interest.payment_received', effectiveAt: '2026-04-01T12:00:00Z', balanceChange: '-84300.31' }),
    loanEvent({
      eventType: 'collateral.booked',
      effectiveAt: '2026-06-01T10:00:00Z',
      quantityChange: '20.00',
      corrected: true,
      correctedAt: '2026-06-20T15:00:00Z',
      firstRecorded: { effectiveAt: '2026-06-01T10:00:00Z', quantityChange: '2.00', balanceChange: null, termSheetVersion: null },
    }),
  ],
  historyStatus: 'READY',
  firstAvailable: '2015-07-20T00:00:00Z',
  gaps: [],
  calculatedPeriods: [],
  regimePeriods: [
    { startDate: '2025-12-14', endDate: '2026-05-01', regime: 'normal' },
    { startDate: '2026-05-02', endDate: null, regime: 'stress' },
  ],
  marginEvents: [
    { time: '2026-06-10T08:00:00Z', callId: 'MC-1', loanId: 'LOAN-001', needsReview: true, triggerLtv: 0.71, outcome: 'CURED' },
    { time: '2026-12-01T08:00:00Z', callId: 'MC-2', loanId: 'LOAN-001', needsReview: false, triggerLtv: 0.7, outcome: 'OPEN' },
  ],
  marginEventsAvailable: true,
};

export function distanceLine(overrides: Partial<MarginDistanceLine> = {}): MarginDistanceLine {
  return {
    loanId: 'LOAN-001',
    borrower: 'Crypto Capital Partners',
    asset: 'BTC',
    closedAt: null,
    latestDistancePct: 29.51,
    latestLtv: 0.4934,
    maintenanceMarginLtv: 0.7,
    points: [
      { time: '2026-03-02T00:00:00Z', distancePct: 24.3, calculated: false },
      { time: '2026-12-14T00:00:00Z', distancePct: 29.51, calculated: false },
    ],
    gaps: [],
    ...overrides,
  };
}

/** A loan with no price, one past its margin call, one running clear and one closed, in the BFF's order. */
export const DISTANCE: MarginDistanceSeries = {
  interval: '1d',
  historyStatus: 'READY',
  lines: [
    distanceLine({ loanId: 'LOAN-009', borrower: 'Echo', asset: 'ETH', latestDistancePct: null, latestLtv: null, points: [] }),
    distanceLine({
      loanId: 'LOAN-005',
      borrower: 'Crypto Trading Group',
      latestDistancePct: -7.4,
      latestLtv: 0.752,
      points: [
        { time: '2026-09-02T00:00:00Z', distancePct: 20, calculated: false },
        { time: '2026-12-13T00:00:00Z', distancePct: -5, calculated: true },
        { time: '2026-12-14T00:00:00Z', distancePct: -7.4, calculated: false },
      ],
    }),
    distanceLine(),
    distanceLine({
      loanId: 'LOAN-006',
      borrower: 'Digital Asset Management',
      asset: 'ETH',
      closedAt: '2026-06-18T12:00:00Z',
      latestDistancePct: null,
      latestLtv: null,
      points: [
        { time: '2026-01-02T00:00:00Z', distancePct: 30, calculated: false },
        { time: '2026-06-18T12:00:00Z', distancePct: 3, calculated: false },
      ],
    }),
  ],
};

/** SC-DH-05 to 08: two cures, a partly cured call, an open call and one cleared by exception. */
export const MARGIN_CALLS: MarginCallHistory = {
  periodStart: '2025-12-14',
  periodEnd: '2026-12-13',
  totalCalls: 5,
  summary: {
    cureCount: 2,
    partialCureCount: 1,
    liquidationCount: 0,
    defaultCount: 0,
    openCount: 1,
    clearedByExceptionCount: 1,
    cureRate: 0.4,
    partialCureRate: 0.2,
    nonCureRate: 0,
    medianCureTimeHours: 6.5,
    policyCureDeadlineHours: 24,
  },
  calls: [
    { callId: 'MC-1', loanId: 'LOAN-001', asset: 'BTC', callDate: '2026-02-01T08:00:00+00:00', triggerLtv: 0.7, cureLevelLtv: 0.55, cureDeadline: '2026-02-02T08:00:00+00:00', requiredAmount: '6000000.00', cureAmount: '6000000.00', cureTimeHours: 5, closedAt: '2026-02-01T13:00:00+00:00', outcome: 'CURED', regimeAtCall: 'normal', needsReview: true },
    { callId: 'MC-2', loanId: 'LOAN-001', asset: 'BTC', callDate: '2026-05-01T08:00:00+00:00', triggerLtv: 0.71, cureLevelLtv: 0.55, cureDeadline: '2026-05-02T08:00:00+00:00', requiredAmount: '6200000.00', cureAmount: '6200000.00', cureTimeHours: 8, closedAt: '2026-05-01T16:00:00+00:00', outcome: 'CURED', regimeAtCall: 'normal', needsReview: false },
    { callId: 'MC-3', loanId: 'LOAN-006', asset: 'ETH', callDate: '2026-07-01T08:00:00+00:00', triggerLtv: 0.66, cureLevelLtv: 0.5, cureDeadline: '2026-07-02T08:00:00+00:00', requiredAmount: '2000000.00', cureAmount: null, cureTimeHours: null, closedAt: '2026-07-03T08:00:00+00:00', outcome: 'CLEARED_BY_EXCEPTION', regimeAtCall: 'stress', needsReview: false },
    { callId: 'MC-4', loanId: 'LOAN-009', asset: 'ETH', callDate: '2026-12-10T08:00:00+00:00', triggerLtv: 0.66, cureLevelLtv: 0.5, cureDeadline: '2026-12-11T08:00:00+00:00', requiredAmount: '3000000.00', cureAmount: '1200000.00', cureTimeHours: null, closedAt: null, outcome: 'PARTIALLY_CURED', regimeAtCall: 'normal', needsReview: false },
    { callId: 'MC-5', loanId: 'LOAN-005', asset: 'BTC', callDate: '2026-12-11T08:00:00+00:00', triggerLtv: 0.72, cureLevelLtv: 0.55, cureDeadline: '2026-12-12T08:00:00+00:00', requiredAmount: '4000000.00', cureAmount: null, cureTimeHours: null, closedAt: null, outcome: 'OPEN', regimeAtCall: 'normal', needsReview: false },
  ],
  cureTimeDistribution: [
    { lowerHours: 0, upperHours: 2, count: 0 },
    { lowerHours: 2, upperHours: 4, count: 0 },
    { lowerHours: 4, upperHours: 6, count: 1 },
    { lowerHours: 6, upperHours: 8, count: 0 },
    { lowerHours: 8, upperHours: 10, count: 1 },
  ],
  borrowerSegments: [
    { segment: 'INSUFFICIENT_DATA', borrowerCount: 4, avgCureTimeHours: 6.5, avgTopupAmount: '4466666.67', description: 'Fewer than 3 margin calls' },
  ],
};

export const DRAWDOWNS: DrawdownAnalysis = {
  periodStart: '2025-12-14',
  periodEnd: '2026-12-14',
  loanCount: 2,
  loansWithoutPrice: ['LOAN-009'],
  historyStatus: 'READY',
  loans: [
    { loanId: 'LOAN-002', asset: 'ETH', maxDrawdownPct: 0.12, drawdownDurationHours: 96, recoveryDurationHours: 48, predictedMaxDrawdownPct: null, drawdownStartDate: '2026-02-01', regimeAtTrough: 'normal' },
    { loanId: 'LOAN-001', asset: 'BTC', maxDrawdownPct: 0.25, drawdownDurationHours: 240, recoveryDurationHours: null, predictedMaxDrawdownPct: null, drawdownStartDate: '2026-03-10', regimeAtTrough: 'normal' },
  ],
  frequency: [
    { lowerPct: 0.1, upperPct: 0.15, count: 1 },
    { lowerPct: 0.25, upperPct: 0.3, count: 1 },
  ],
  predicted: [],
};

type Answer<T> = T | BffError | 'hang';

export interface FakeScreenClient extends IBffClient {
  securednessCalls: SecurednessQuery[];
  ltvCalls: LtvQuery[];
  distanceCalls: MarginDistanceQuery[];
  drawdownCalls: DrawdownQuery[];
  marginCallCalls: MarginCallQuery[];
  signals: AbortSignal[];
  securedness: Answer<PortfolioSecuredness>[];
  ltv: Answer<LtvTimeSeries>[];
  distance: Answer<MarginDistanceSeries>[];
  drawdowns: Answer<DrawdownAnalysis>[];
  marginCalls: Answer<MarginCallHistory>[];
  emit(frame: CollateralValuation): void;
}

function answer<T>(queue: Answer<T>[], fallback: Answer<T>, signal?: AbortSignal): Promise<T> {
  const next = queue.length > 1 ? queue.shift()! : (queue[0] ?? fallback);
  if (next === 'hang') {
    return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)));
  }
  return next instanceof BffError ? Promise.reject(next) : Promise.resolve(next);
}

export function fakeScreenClient(): FakeScreenClient {
  let onFrame: ((frame: CollateralValuation) => void) | null = null;
  const fake: FakeScreenClient = {
    securednessCalls: [],
    ltvCalls: [],
    distanceCalls: [],
    drawdownCalls: [],
    marginCallCalls: [],
    signals: [],
    securedness: [portfolio()],
    ltv: [LTV],
    distance: [DISTANCE],
    drawdowns: [DRAWDOWNS],
    marginCalls: [MARGIN_CALLS],
    emit: (frame) => onFrame?.(frame),
    ...unusedLtvLimitsClient(),
    getSession: async () => null,
    getSecurityContext: async () => {
      throw new Error('not used');
    },
    logout: async () => null,
    streamCollateralValuations: (handler) => {
      onFrame = handler;
      return { close: () => (onFrame = null) };
    },
    getPortfolioSecuredness: (query, signal) => {
      fake.securednessCalls.push(query);
      if (signal) fake.signals.push(signal);
      return answer(fake.securedness, portfolio(), signal);
    },
    getConcentration: async () => CONCENTRATION,
    getLtvTimeSeries: (query, signal) => {
      fake.ltvCalls.push(query);
      return answer(fake.ltv, LTV, signal);
    },
    getMarginDistanceSeries: (query, signal) => {
      fake.distanceCalls.push(query);
      return answer(fake.distance, DISTANCE, signal);
    },
    getDrawdownAnalysis: (query, signal) => {
      fake.drawdownCalls.push(query);
      return answer(fake.drawdowns, DRAWDOWNS, signal);
    },
    getMarginCallHistory: (query, signal) => {
      fake.marginCallCalls.push(query);
      return answer(fake.marginCalls, MARGIN_CALLS, signal);
    },
  };
  return fake;
}

export function bffError(status: number, error: string, message = 'failed'): BffError {
  return new BffError(status, error, message, 'c-1', false);
}
