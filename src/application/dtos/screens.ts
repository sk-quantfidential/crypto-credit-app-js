/**
 * Screen A and F read models, as the BFF serves them (TSE app_portfolio_securedness_bff_spec.md v0.4.0,
 * app_drawdown_ltv_history_bff_spec.md v0.4.0, MVP rules app_mvp_bff_endpoints.md v0.2.0 section 7). The Risk State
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

export interface LtvQuery {
  readonly loanId?: string;
  readonly asset?: CollateralAsset;
  readonly startDate: string;
  readonly endDate: string;
  readonly includeRegimeOverlay?: boolean;
}

export interface LtvPoint {
  readonly date: string;
  readonly ltv: number;
  readonly collateralValue: DecimalString;
  readonly loanBalance: DecimalString;
}

export interface RegimePeriod {
  readonly startDate: string;
  readonly endDate: string | null;
  readonly regime: string;
}

export interface MarginLevelSet {
  readonly initialLtv: number;
  readonly maintenanceMarginLtv: number;
  readonly liquidationTriggerLtv: number;
}

export interface LtvTimeSeries {
  readonly loanId: string | null;
  readonly asset: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly lastSnapshotTimestamp: string | null;
  readonly marginLevels: MarginLevelSet;
  readonly series: readonly LtvPoint[];
  readonly regimePeriods: readonly RegimePeriod[];
}

export interface DrawdownQuery {
  readonly asset?: CollateralAsset;
  readonly startDate: string;
  readonly endDate: string;
  readonly borrowerId?: string;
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
