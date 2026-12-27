/** A controllable IBffClient for the Screen A and F tests. */

import type {
  CollateralValuation,
  ConcentrationAnalysis,
  DrawdownAnalysis,
  DrawdownQuery,
  LoanSecurednessRow,
  LtvQuery,
  LtvTimeSeries,
  MarginCallHistory,
  MarginCallQuery,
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

export const LTV: LtvTimeSeries = {
  loanId: null,
  asset: 'ALL',
  startDate: '2025-12-14',
  endDate: '2026-12-13',
  lastSnapshotTimestamp: '2026-12-14T00:00:00Z',
  marginLevels: { initialLtv: 0.52, maintenanceMarginLtv: 0.66, liquidationTriggerLtv: 0.86 },
  series: [
    { date: '2025-12-14', ltv: 0.52, collateralValue: '184000000.00', loanBalance: '96000000.00' },
    { date: '2025-12-15', ltv: 0.53, collateralValue: '181000000.00', loanBalance: '96000000.00' },
  ],
  regimePeriods: [{ startDate: '2025-12-14', endDate: null, regime: 'normal' }],
  marginEvents: [],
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
    { callId: 'MC-1', loanId: 'LOAN-001', asset: 'BTC', callDate: '2026-02-01T08:00:00+00:00', triggerLtv: 0.7, cureLevelLtv: 0.55, cureDeadline: '2026-02-02T08:00:00+00:00', requiredAmount: '6000000.00', cureAmount: '6000000.00', cureTimeHours: 5, closedAt: '2026-02-01T13:00:00+00:00', outcome: 'CURED', regimeAtCall: 'normal' },
    { callId: 'MC-2', loanId: 'LOAN-001', asset: 'BTC', callDate: '2026-05-01T08:00:00+00:00', triggerLtv: 0.71, cureLevelLtv: 0.55, cureDeadline: '2026-05-02T08:00:00+00:00', requiredAmount: '6200000.00', cureAmount: '6200000.00', cureTimeHours: 8, closedAt: '2026-05-01T16:00:00+00:00', outcome: 'CURED', regimeAtCall: 'normal' },
    { callId: 'MC-3', loanId: 'LOAN-006', asset: 'ETH', callDate: '2026-07-01T08:00:00+00:00', triggerLtv: 0.66, cureLevelLtv: 0.5, cureDeadline: '2026-07-02T08:00:00+00:00', requiredAmount: '2000000.00', cureAmount: null, cureTimeHours: null, closedAt: '2026-07-03T08:00:00+00:00', outcome: 'CLEARED_BY_EXCEPTION', regimeAtCall: 'stress' },
    { callId: 'MC-4', loanId: 'LOAN-009', asset: 'ETH', callDate: '2026-12-10T08:00:00+00:00', triggerLtv: 0.66, cureLevelLtv: 0.5, cureDeadline: '2026-12-11T08:00:00+00:00', requiredAmount: '3000000.00', cureAmount: '1200000.00', cureTimeHours: null, closedAt: null, outcome: 'PARTIALLY_CURED', regimeAtCall: 'normal' },
    { callId: 'MC-5', loanId: 'LOAN-005', asset: 'BTC', callDate: '2026-12-11T08:00:00+00:00', triggerLtv: 0.72, cureLevelLtv: 0.55, cureDeadline: '2026-12-12T08:00:00+00:00', requiredAmount: '4000000.00', cureAmount: null, cureTimeHours: null, closedAt: null, outcome: 'OPEN', regimeAtCall: 'normal' },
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
  drawdownCalls: DrawdownQuery[];
  marginCallCalls: MarginCallQuery[];
  signals: AbortSignal[];
  securedness: Answer<PortfolioSecuredness>[];
  ltv: Answer<LtvTimeSeries>[];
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
    drawdownCalls: [],
    marginCallCalls: [],
    signals: [],
    securedness: [portfolio()],
    ltv: [LTV],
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
