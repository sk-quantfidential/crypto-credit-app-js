/**
 * Screen G, LTV Limits & Exceptions: contract shapes (TSE app_collateral_margin_ltv_configuration_bff_spec.md v0.5.3).
 * LTVs are decimal strings on the wire (standard v1.3.0 `decimal`) and stay strings here.
 */

import type { DecimalString } from '@/domain/value-objects/Decimal';

export type OperationalGrade = 'STRONG' | 'ADEQUATE' | 'WEAK';
export type MarketOutlook = 'NORMAL' | 'STRESS' | 'SEVERE_STRESS';
export type LimitField = 'max_refund_ltv' | 'max_initial_ltv' | 'max_maintenance_ltv' | 'max_liquidation_ltv';

/** Ceilings in their required order: Refund < Initial < Maintenance < Liquidation. */
export const LIMIT_FIELDS: readonly LimitField[] = [
  'max_refund_ltv',
  'max_initial_ltv',
  'max_maintenance_ltv',
  'max_liquidation_ltv',
];

export interface LimitCellKey {
  readonly collateralAsset: string;
  readonly creditRatingBand: string;
  readonly operationalGrade: string;
  readonly marketOutlook: string;
  readonly mporBand: string;
}

export interface LimitCell extends LimitCellKey {
  readonly lendingAllowed: boolean;
  readonly ceilings: Readonly<Record<LimitField, DecimalString | null>>;
}

export interface CellChange extends LimitCellKey {
  readonly fieldName: string;
  readonly oldValue: DecimalString | null;
  readonly newValue: DecimalString | null;
  /** TIGHTENING or RELAXATION. */
  readonly direction: string;
}

export type ProposalStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'DEPLOYED';
export type TableStatus = 'ACTIVE' | 'APPROVED' | 'SUPERSEDED' | string;

export interface LimitTable {
  readonly version: number;
  readonly status: TableStatus;
  readonly effectiveDate: string | null;
  readonly ratingScale: string;
  readonly proposedBy: string;
  readonly approvedBy: string | null;
  readonly approvalDate: string | null;
  readonly rationale: string;
  readonly cells: readonly LimitCell[];
}

export interface PendingProposal {
  readonly proposalId: string;
  readonly baseVersion: number;
  readonly status: ProposalStatus | string;
  readonly proposedBy: string;
  readonly proposedAt: string;
  readonly summary: string;
  readonly changes: readonly CellChange[];
}

export interface LimitKeys {
  readonly collateralAssets: readonly string[];
  readonly creditRatingBands: readonly string[];
  readonly operationalGrades: readonly string[];
  readonly marketOutlooks: readonly string[];
  readonly mporBands: readonly { readonly mporBand: string; readonly maxHours: number | null }[];
}

export interface LtvLimits {
  readonly limitTable: LimitTable;
  readonly pendingProposals: readonly PendingProposal[];
  readonly reference: LimitKeys;
}

export interface LtvLimitsQuery {
  readonly version?: number;
  readonly collateralAsset?: string;
  readonly creditRatingBand?: string;
  readonly operationalGrade?: string;
  readonly marketOutlook?: string;
  readonly mporBand?: string;
}

export interface ProposeResult {
  readonly proposalId: string;
  readonly status: string;
  readonly proposedAt: string;
  readonly validationWarnings: readonly string[];
}

export interface CheckedField {
  readonly fieldName: string;
  readonly loanValue: DecimalString;
  readonly limitValue: DecimalString | null;
  readonly aboveLimit: boolean;
}

export type CheckStatus = 'WITHIN' | 'CELL_CLOSED' | 'ABOVE_LIMIT_FLAGGED' | 'ABOVE_LIMIT_WITH_EXCEPTION' | 'NO_APPRAISAL' | string;

export interface CheckedLoan {
  readonly loanId: string;
  readonly appraisalId: string | null;
  readonly cell: LimitCellKey | null;
  readonly status: CheckStatus;
  readonly fields: readonly CheckedField[];
  readonly nextReviewDate: string | null;
  readonly exceptionIds: readonly string[];
}

export interface BookCheck {
  readonly checkedAgainstVersion: number;
  readonly proposalId: string | null;
  readonly checkedAt: string;
  readonly loansChecked: number;
  readonly loansWithoutAppraisal: number;
  readonly aboveLimitFlaggedCount: number;
  readonly aboveLimitWithExceptionCount: number;
  readonly loans: readonly CheckedLoan[];
}

export interface LimitException {
  readonly exceptionId: string;
  readonly loanId: string;
  readonly appraisalId: string;
  readonly cell: LimitCellKey;
  readonly limitVersion: number;
  readonly fieldName: string;
  readonly loanValue: DecimalString | null;
  readonly limitValue: DecimalString | null;
  readonly committee: string;
  readonly signedOffAt: string;
  readonly rationale: string;
  readonly impact: string;
  readonly timeLimit: string | null;
  readonly reviewDate: string;
  readonly status: string;
}

export interface LimitExceptions {
  readonly exceptions: readonly LimitException[];
  readonly totalCount: number;
  readonly nextPageToken: string | null;
}

export interface AuditEntry {
  readonly entryId: string;
  readonly timestamp: string;
  readonly action: string;
  readonly proposalId: string | null;
  readonly version: number | null;
  readonly changes: readonly CellChange[];
  readonly actor: string;
  readonly rationale: string | null;
}

export interface AuditTrail {
  readonly entries: readonly AuditEntry[];
  readonly totalCount: number;
  readonly nextPageToken: string | null;
}

export interface ApprovalChallenge {
  readonly proposalId: string;
  readonly digest: string;
  readonly challengeId: string;
  readonly expiresAt: string | null;
  /** WebAuthn PublicKeyCredentialRequestOptions in JSON form; null only with the development HMAC stand-in. */
  readonly options: Record<string, unknown> | null;
}

export interface DeployResult {
  readonly version: number;
  readonly status: string;
  readonly effectiveDate: string;
  readonly supersededVersion: number | null;
}

export interface PasskeyRegistrationOptions {
  readonly registrationId: string;
  readonly options: Record<string, unknown>;
}

export interface ApproverEntry {
  readonly entryId: string;
  readonly userId: string;
  readonly operations: readonly string[];
  readonly status: string;
  readonly activatedBy: string | null;
}

export interface PasskeyChallenge {
  readonly challengeId: string;
  readonly options: Record<string, unknown>;
}

/** The new cell values a proposal sends. */
export interface LimitCellProposal extends LimitCellKey {
  readonly lendingAllowed: boolean;
  readonly ceilings: Readonly<Record<LimitField, DecimalString | null>>;
}
