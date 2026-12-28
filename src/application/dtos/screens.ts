/**
 * Screen A and F read models, as the BFF serves them (TSE app_portfolio_securedness_bff_spec.md v0.4.0,
 * app_drawdown_ltv_history_bff_spec.md v0.8.0, MVP rules app_mvp_bff_endpoints.md v0.3.4 section 7). The Risk State
 * follows the Loan Risk State Standard v0.1.0: the BFF derives it; the app only shows it.
 *
 * Money, prices and quantities arrive as decimal strings and stay strings; ratios and percentages arrive as numbers.
 */

import type { DecimalString } from '@/domain/value-objects/Decimal';

export type RiskState = 'GREEN' | 'AMBER' | 'RED';
export const RISK_STATES: readonly RiskState[] = ['GREEN', 'AMBER', 'RED'];

export type DimensionStatus = RiskState | 'GREY' | 'NOT_APPLICABLE';
export type RiskReview = 'NONE' | 'PERFORMANCE_REFRESH' | 'CREDIT_REVIEW';

export interface RiskDimension {
  readonly dimension: string;
  readonly status: DimensionStatus;
  readonly reason: string;
  readonly operationStatus: string | null;
  readonly flags: readonly string[];
  readonly asOf: string | null;
}

export type RegimeOverride = 'AUTO' | 'NORMAL' | 'STRESS' | 'SEVERE_STRESS';
export const REGIME_OVERRIDES: readonly RegimeOverride[] = ['AUTO', 'NORMAL', 'STRESS', 'SEVERE_STRESS'];

export type CollateralAsset = 'BTC' | 'ETH' | 'SOL';
export const COLLATERAL_ASSETS: readonly CollateralAsset[] = ['BTC', 'ETH', 'SOL'];

export type SortColumn =
  | 'securedness'
  | 'loan_balance'
  | 'crv'
  | 'unsecured_amount'
  | 'maintenance_margin_distance_pct'
  | 'securedness_change_24h'
  | 'borrower'
  | 'loan_id'
  | 'collateral_asset';

export interface SecurednessQuery {
  readonly regimeOverride?: RegimeOverride;
  readonly riskStates?: readonly RiskState[];
  readonly assets?: readonly CollateralAsset[];
  readonly borrower?: string;
  readonly sortBy?: SortColumn;
  readonly sortDirection?: 'ASC' | 'DESC';
  readonly page?: number;
  readonly pageSize?: number;
}

export interface PortfolioSummary {
  readonly totalLoanNotional: DecimalString;
  readonly aggregateCrv: DecimalString | null;
  readonly portfolioSecurednessRatio: number | null;
  readonly totalUnsecuredExposure: DecimalString | null;
  readonly loanCount: number;
  readonly loansByRiskState: Readonly<Record<string, number>>;
  readonly incompleteRiskStateCount: number;
  readonly notionalChange24h: DecimalString;
  readonly crvChange24h: DecimalString | null;
}

export interface LoanSecurednessRow {
  readonly loanId: string;
  readonly borrower: string;
  readonly loanBalance: DecimalString;
  readonly collateralAsset: string;
  readonly collateralQuantity: DecimalString;
  readonly spotPrice: DecimalString;
  readonly crv: DecimalString | null;
  readonly securedness: number | null;
  readonly unsecuredAmount: DecimalString | null;
  readonly maintenanceMarginDistancePct: number;
  /** The policy that prices this loan's collateral. */
  readonly pricePolicy: string;
  readonly liquidationHorizonHours: number | null;
  readonly riskState: RiskState;
  readonly riskStateComplete: boolean;
  readonly riskStateDrivers: readonly string[];
  readonly riskReview: RiskReview;
  readonly riskDimensions: readonly RiskDimension[];
  readonly securednessChange24h: number | null;
  readonly changeDriver: string;
  readonly regime: string;
  readonly crvAgeSeconds: number;
}

export interface DeteriorationEntry {
  readonly loanId: string;
  readonly borrower: string;
  readonly securednessChange24h: number;
  readonly priceAttribution: number;
  readonly liquidityAttribution: number;
  readonly regimeAttribution: number;
  readonly borrowerAttribution: number;
  readonly operationalAttribution: number;
}

export interface PortfolioSecuredness {
  readonly timestamp: string;
  readonly regime: string;
  readonly regimeIsOverride: boolean;
  readonly marketDataAgeSeconds: number;
  readonly summary: PortfolioSummary;
  readonly loans: readonly LoanSecurednessRow[];
  readonly deterioration: readonly DeteriorationEntry[];
  readonly pagination: { readonly page: number; readonly pageSize: number; readonly totalCount: number; readonly totalPages: number };
}

export interface ConcentrationEntry {
  readonly name: string;
  readonly exposureAmount: DecimalString;
  readonly exposurePct: number;
  readonly loanCount: number;
  readonly breach: boolean;
}

export interface ConcentrationAnalysis {
  readonly timestamp: string;
  readonly dimension: string;
  readonly entries: readonly ConcentrationEntry[];
  readonly policyLimitPct: number | null;
}

/** READY, or LOADING while older prices are still being read: ask again for the rest. */
export type HistoryStatus = 'READY' | 'LOADING';
export type HistoryInterval = '1h' | '1d';

export interface LtvQuery {
  readonly loanId: string;
  readonly startDate: string;
  readonly endDate: string;
  /** Show the records as they were at this time; now when unset. */
  readonly knownAt?: string;
}

export interface LtvPoint {
  readonly time: string;
  readonly point: 'REGULAR' | 'BEFORE_EVENT' | 'AFTER_EVENT';
  readonly ltv: number;
  readonly collateralPrice: DecimalString;
  readonly collateralQuantity: DecimalString;
  readonly loanBalance: DecimalString;
  /** No provider had a price; this one is calculated. */
  readonly calculated: boolean;
  /** The price fall, in percent, that takes the loan to its margin call; negative once past it. */
  readonly distancePct: number;
  readonly dayHighLtv: number | null;
  readonly dayHighTime: string | null;
}

export interface TimePeriod {
  readonly start: string;
  readonly end: string;
}

export interface RegimePeriod {
  readonly startDate: string;
  readonly endDate: string | null;
  readonly regime: string;
}

export interface MarginLevelSet {
  readonly refundLtv: number | null;
  readonly initialLtv: number;
  readonly maintenanceMarginLtv: number;
  readonly liquidationTriggerLtv: number;
}

/** The levels in force from `from` until the next step, and the collateral prices that reach them. */
export interface LevelStep extends MarginLevelSet {
  readonly from: string;
  /** Null once the balance is zero: no price reaches a level then. */
  readonly maintenancePrice: DecimalString | null;
  readonly liquidationPrice: DecimalString | null;
}

export interface EventEffect {
  readonly effectiveAt: string;
  readonly quantityChange: DecimalString | null;
  readonly balanceChange: DecimalString | null;
  readonly termSheetVersion: string | null;
}

export interface LoanEventMarker extends EventEffect {
  readonly eventId: string;
  readonly eventType: string;
  readonly recordedAt: string;
  readonly corrected: boolean;
  readonly correctedAt: string | null;
  readonly firstRecorded: EventEffect | null;
}

export interface LtvTimeSeries {
  readonly loanId: string;
  readonly asset: string;
  readonly lastSnapshotTimestamp: string | null;
  readonly closedAt: string | null;
  readonly interval: HistoryInterval;
  readonly ltvBalanceBasis: string;
  readonly levelSteps: readonly LevelStep[];
  readonly series: readonly LtvPoint[];
  readonly loanEvents: readonly LoanEventMarker[];
  readonly historyStatus: HistoryStatus;
  readonly firstAvailable: string | null;
  readonly gaps: readonly TimePeriod[];
  readonly calculatedPeriods: readonly TimePeriod[];
  readonly regimePeriods: readonly RegimePeriod[];
  readonly marginEvents: readonly MarginEventMarker[];
  /** False when the margin call records could not be read: no markers then means nothing. */
  readonly marginEventsAvailable: boolean;
}

export interface MarginDistanceQuery {
  readonly asset?: CollateralAsset;
  readonly startDate: string;
  readonly endDate: string;
  readonly knownAt?: string;
}

export interface DistancePoint {
  readonly time: string;
  /** The price fall, in percent, that takes the loan to its margin call; negative once past it. */
  readonly distancePct: number;
  readonly calculated: boolean;
}

export interface MarginDistanceLine {
  readonly loanId: string;
  readonly borrower: string;
  readonly asset: string;
  readonly closedAt: string | null;
  readonly latestDistancePct: number | null;
  readonly latestLtv: number | null;
  readonly maintenanceMarginLtv: number | null;
  readonly points: readonly DistancePoint[];
  /** Periods of the loan's life with no price at all: the line breaks there. */
  readonly gaps: readonly TimePeriod[];
}

export interface MarginDistanceSeries {
  readonly interval: HistoryInterval;
  readonly historyStatus: HistoryStatus;
  /** Loans with no price first, then the nearest to a margin call; closed loans last. */
  readonly lines: readonly MarginDistanceLine[];
}

/**
 * Margin call outcomes (Screen F BFF spec v0.5.0). A call is cured only when received collateral brings LTV back to
 * Initial; OPEN and PARTIALLY_CURED calls are still open.
 */
export type MarginCallOutcome =
  | 'OPEN'
  | 'PARTIALLY_CURED'
  | 'CURED'
  | 'LIQUIDATED'
  | 'DEFAULT'
  | 'CLEARED_BY_EXCEPTION';

export interface MarginEventMarker {
  readonly time: string;
  readonly callId: string;
  readonly loanId: string;
  /** A later correction changed what the call was based on. The call stays as issued. */
  readonly needsReview: boolean;
  readonly triggerLtv: number;
  readonly outcome: MarginCallOutcome;
}

export interface MarginCallQuery {
  readonly asset?: CollateralAsset;
  readonly startDate: string;
  readonly endDate: string;
  readonly loanId?: string;
  readonly outcomes?: readonly MarginCallOutcome[];
  readonly knownAt?: string;
}

export interface MarginCallSummary {
  readonly cureCount: number;
  readonly partialCureCount: number;
  readonly liquidationCount: number;
  readonly defaultCount: number;
  readonly openCount: number;
  readonly clearedByExceptionCount: number;
  readonly cureRate: number;
  readonly partialCureRate: number;
  readonly nonCureRate: number;
  readonly medianCureTimeHours: number | null;
  readonly policyCureDeadlineHours: number | null;
}

export interface MarginCallDetail {
  readonly callId: string;
  readonly loanId: string;
  readonly asset: string;
  readonly callDate: string;
  readonly triggerLtv: number;
  readonly cureLevelLtv: number;
  readonly cureDeadline: string;
  readonly requiredAmount: DecimalString;
  readonly cureAmount: DecimalString | null;
  readonly cureTimeHours: number | null;
  readonly closedAt: string | null;
  readonly outcome: MarginCallOutcome;
  readonly regimeAtCall: string;
  readonly needsReview: boolean;
}

export interface CureTimeBin {
  readonly lowerHours: number;
  readonly upperHours: number;
  readonly count: number;
}

export type BorrowerSegmentName = 'PROACTIVE' | 'RESPONSIVE' | 'DELAYED' | 'NON_RESPONSIVE' | 'INSUFFICIENT_DATA';

export interface BorrowerSegment {
  readonly segment: BorrowerSegmentName;
  readonly borrowerCount: number;
  readonly avgCureTimeHours: number | null;
  readonly avgTopupAmount: DecimalString | null;
  readonly description: string;
}

export interface MarginCallHistory {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly totalCalls: number;
  readonly summary: MarginCallSummary;
  readonly calls: readonly MarginCallDetail[];
  readonly cureTimeDistribution: readonly CureTimeBin[];
  readonly borrowerSegments: readonly BorrowerSegment[];
}

export interface DrawdownQuery {
  readonly asset?: CollateralAsset;
  readonly startDate: string;
  readonly endDate: string;
  readonly borrowerId?: string;
  readonly knownAt?: string;
}

export interface LoanDrawdown {
  readonly loanId: string;
  readonly asset: string;
  readonly maxDrawdownPct: number;
  readonly drawdownDurationHours: number;
  readonly recoveryDurationHours: number | null;
  readonly predictedMaxDrawdownPct: number | null;
  readonly drawdownStartDate: string;
  readonly regimeAtTrough: string;
}

export interface DrawdownBin {
  readonly lowerPct: number;
  readonly upperPct: number;
  readonly count: number;
}

export interface DrawdownAnalysis {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly loanCount: number;
  readonly loans: readonly LoanDrawdown[];
  readonly loansWithoutPrice: readonly string[];
  readonly historyStatus: HistoryStatus;
  readonly frequency: readonly DrawdownBin[];
  readonly predicted: readonly DrawdownBin[];
}

/** One `valuation` event of the collateral valuation stream (E2). Decimal fields are strings. */
export interface CollateralValuation {
  readonly loanId: string;
  readonly asset: string;
  readonly price: DecimalString;
  readonly collateralValueUsd: DecimalString;
  readonly ltv: DecimalString;
  readonly distanceToMarginCallPct: DecimalString;
  readonly priceEventTime: string;
  readonly stale: boolean;
}
