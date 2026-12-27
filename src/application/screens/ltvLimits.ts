/**
 * Screen G rules that need no React: formatting, the proposal form's validation (S5, SC-MC-02, SC-MC-11), badges
 * (S7) and four-eyes (SC-MC-05). LTVs stay exact decimals throughout.
 */

import {
  LIMIT_FIELDS,
  type CellChange,
  type CheckStatus,
  type LimitCell,
  type LimitCellKey,
  type LimitField,
} from '@/application/dtos/ltvLimits';
import { Decimal, isDecimalString, type DecimalString } from '@/domain/value-objects/Decimal';

export const NO_VALUE = '\u2014';

export const LIMITS_NOTE =
  'LTV limits are ceilings for new and reappraised facilities. Changing them never changes an existing loan: each ' +
  'loan keeps the levels on its Term Sheet until its next review.';

export const BOOK_CHECK_NOTE =
  'Changing limits changes no existing loan. Loans above a new limit are taken up at their next review.';

export const FIELD_LABELS: Readonly<Record<LimitField, string>> = {
  max_refund_ltv: 'Max Refund LTV',
  max_initial_ltv: 'Max Initial LTV',
  max_maintenance_ltv: 'Max Maintenance LTV',
  max_liquidation_ltv: 'Max Liquidation LTV',
};

const LEVEL_NAMES: Readonly<Record<string, string>> = {
  max_refund_ltv: 'Refund',
  max_initial_ltv: 'Initial',
  max_maintenance_ltv: 'Maintenance',
  max_liquidation_ltv: 'Liquidation',
  refund_ltv: 'Refund',
  initial_ltv: 'Initial',
  maintenance_ltv: 'Maintenance',
  liquidation_ltv: 'Liquidation',
  lending_allowed: 'Lending',
  REFUND: 'Refund',
  INITIAL: 'Initial',
  MAINTENANCE: 'Maintenance',
  LIQUIDATION: 'Liquidation',
};

export function levelName(field: string): string {
  return LEVEL_NAMES[field] ?? field;
}

const KEY_LABELS: Readonly<Record<string, string>> = {
  AAA_TO_A: 'AAA to A',
  B_AND_BELOW: 'B and below',
  STRONG: 'Strong',
  ADEQUATE: 'Adequate',
  WEAK: 'Weak',
  NORMAL: 'Normal',
  STRESS: 'Stress',
  SEVERE_STRESS: 'Severe Stress',
  LE_24H: 'MPoR \u2264 24h',
  H24_TO_48H: 'MPoR 24\u201348h',
  GT_48H: 'MPoR > 48h',
};

export function keyLabel(value: string): string {
  return KEY_LABELS[value] ?? value;
}

export function cellLabel(cell: LimitCellKey): string {
  return [cell.collateralAsset, cell.creditRatingBand, cell.operationalGrade, cell.marketOutlook, cell.mporBand]
    .map(keyLabel)
    .join(', ');
}

export function cellId(cell: LimitCellKey): string {
  return [cell.collateralAsset, cell.creditRatingBand, cell.operationalGrade, cell.marketOutlook, cell.mporBand].join(
    '|',
  );
}

/** A ratio as a percentage with one decimal place (S7 Numeric Precision): "0.65" becomes "65.0%". */
export function formatLtv(value: DecimalString | null | undefined): string {
  if (value === null || value === undefined || !isDecimalString(value)) return NO_VALUE;
  return `${Decimal.parse(value).multiply(Decimal.parse('100')).rescale(1).toString()}%`;
}

/**
 * A percentage the user typed ("45", "45.5") as the ratio the contract carries ("0.45", "0.455"), exactly.
 * Null when the text is not a plain decimal.
 */
export function percentToRatio(text: string): DecimalString | null {
  const trimmed = text.trim().replace(/%$/, '').trim();
  if (!isDecimalString(trimmed)) return null;
  const pct = Decimal.parse(trimmed);
  const scale = (trimmed.split('.')[1]?.length ?? 0) + 2;
  return pct.divide(Decimal.parse('100'), scale).toString();
}

/** The ratio as the percentage text the form shows ("0.455" becomes "45.5"). */
export function ratioToPercent(value: DecimalString | null): string {
  if (value === null || !isDecimalString(value)) return '';
  const text = Decimal.parse(value).multiply(Decimal.parse('100')).toString();
  return text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}

/** One cell of the proposal form, as the user edits it: percentages as typed. */
export interface CellDraft extends LimitCellKey {
  readonly lendingAllowed: boolean;
  readonly percents: Readonly<Record<LimitField, string>>;
}

export function draftOf(cell: LimitCell): CellDraft {
  const percents = Object.fromEntries(LIMIT_FIELDS.map((f) => [f, ratioToPercent(cell.ceilings[f])])) as Record<
    LimitField,
    string
  >;
  return { ...keyOf(cell), lendingAllowed: cell.lendingAllowed, percents };
}

export function keyOf(cell: LimitCellKey): LimitCellKey {
  return {
    collateralAsset: cell.collateralAsset,
    creditRatingBand: cell.creditRatingBand,
    operationalGrade: cell.operationalGrade,
    marketOutlook: cell.marketOutlook,
    mporBand: cell.mporBand,
  };
}

export const ORDERING_MESSAGE = 'For each cell, Refund < Initial < Maintenance < Liquidation';
export const RATIONALE_MESSAGE = 'Rationale is required for all limit changes';
export const REJECTION_MESSAGE = 'Rejection rationale is required';
export const OWN_PROPOSAL_MESSAGE = 'You cannot approve your own proposal';
export const CLOSED_CELL_MESSAGE = 'A closed cell (No lending) carries no ceilings';
export const RANGE_MESSAGE = 'Each ceiling is a percentage above 0 and below 100';
export const NO_CHANGE_MESSAGE = 'Change at least one cell before submitting';

export type DraftCheck =
  | { readonly ok: true; readonly ceilings: Record<LimitField, DecimalString | null> }
  | { readonly ok: false; readonly message: string };

/** S5 Propose validation for one cell. The Margin Monitor checks it again; this only saves a round trip. */
export function checkDraft(draft: CellDraft): DraftCheck {
  const ceilings = {} as Record<LimitField, DecimalString | null>;
  if (!draft.lendingAllowed) {
    if (LIMIT_FIELDS.some((f) => draft.percents[f].trim() !== '')) return { ok: false, message: CLOSED_CELL_MESSAGE };
    LIMIT_FIELDS.forEach((f) => (ceilings[f] = null));
    return { ok: true, ceilings };
  }
  const zero = Decimal.parse('0');
  const one = Decimal.parse('1');
  let previous: Decimal | null = null;
  for (const field of LIMIT_FIELDS) {
    const ratio = percentToRatio(draft.percents[field]);
    if (ratio === null) return { ok: false, message: RANGE_MESSAGE };
    const value = Decimal.parse(ratio);
    if (value.compare(zero) <= 0 || value.compare(one) >= 0) return { ok: false, message: RANGE_MESSAGE };
    if (previous !== null && value.compare(previous) <= 0) return { ok: false, message: ORDERING_MESSAGE };
    previous = value;
    ceilings[field] = ratio;
  }
  return { ok: true, ceilings };
}

/** True when the draft differs from the cell in force (exact comparison of the ratios). */
export function draftChanged(draft: CellDraft, cell: LimitCell): boolean {
  if (draft.lendingAllowed !== cell.lendingAllowed) return true;
  return LIMIT_FIELDS.some((f) => {
    const typed = percentToRatio(draft.percents[f]);
    const current = cell.ceilings[f];
    if (typed === null || current === null) return typed !== current && draft.percents[f].trim() !== '';
    return !Decimal.parse(typed).equals(Decimal.parse(current));
  });
}

export type Badge = { readonly background: string; readonly color: string; readonly label: string };

/** S7 Status Badges. */
export function statusBadge(status: string): Badge {
  switch (status) {
    case 'ACTIVE':
      return { background: '#27ae60', color: '#ffffff', label: 'Active' };
    case 'PENDING_APPROVAL':
      return { background: '#f39c12', color: '#000000', label: 'Pending Approval' };
    case 'APPROVED':
      return { background: '#3498db', color: '#ffffff', label: 'Approved' };
    case 'REJECTED':
      return { background: '#e74c3c', color: '#ffffff', label: 'Rejected' };
    case 'SUPERSEDED':
      return { background: '#bdc3c7', color: '#2c3e50', label: 'Superseded' };
    default:
      return { background: '#bdc3c7', color: '#2c3e50', label: status };
  }
}

/** S7 Book Check and Exceptions colours. */
export function checkStyle(status: CheckStatus): { readonly color: string | undefined; readonly label: string } {
  switch (status) {
    case 'ABOVE_LIMIT_FLAGGED':
      return { color: '#f39c12', label: 'Above limit, flagged for review' };
    case 'ABOVE_LIMIT_WITH_EXCEPTION':
      return { color: '#3498db', label: 'Above limit, with exception' };
    case 'NO_APPRAISAL':
      return { color: undefined, label: 'No appraisal record' };
    case 'WITHIN':
      return { color: undefined, label: 'Within limits' };
    case 'CELL_CLOSED':
      return { color: '#f39c12', label: 'Cell closed to new lending, flagged for review' };
    default:
      return { color: undefined, label: status };
  }
}

/** The exception's status label, with Expiring for one within 30 days of its time limit (SC-MC-09). */
export function exceptionStatus(status: string, timeLimit: string | null, today: string): { label: string; color?: string } {
  if (status === 'EXPIRED' || (timeLimit !== null && timeLimit < today)) return { label: 'Exception expired', color: '#e74c3c' };
  if (status === 'EXPIRING') return { label: 'Expiring', color: '#f39c12' };
  if (timeLimit !== null) {
    const days = (Date.parse(`${timeLimit}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
    if (days <= 30) return { label: 'Expiring', color: '#f39c12' };
  }
  if (status === 'REVIEW_DUE') return { label: 'Due for review', color: '#f39c12' };
  return { label: status === 'ACTIVE' ? 'Active' : status };
}

/** SC-MC-10 colour coding of audit trail entries. */
export function changeColour(direction: string, action: string): string | undefined {
  if (action === 'SUPERSEDED') return '#7f8c8d';
  if (direction === 'TIGHTENING') return '#27ae60';
  if (direction === 'RELAXATION') return '#e67e22';
  return undefined;
}

export function describeChange(change: CellChange): string {
  return `${levelName(change.fieldName)}: ${formatLtv(change.oldValue)} \u2192 ${formatLtv(change.newValue)}`;
}

/** SC-MC-05: the proposer can never approve or reject their own proposal. */
export function isOwnProposal(proposedBy: string, userId: string | null): boolean {
  return userId !== null && proposedBy === userId;
}
