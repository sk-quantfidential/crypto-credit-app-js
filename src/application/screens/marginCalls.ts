/**
 * Screen F margin call panels (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01e, 05 to 08 and S7 Margin Call
 * Outcome Colours). Display logic only: the BFF counts, rates, bins and segments.
 */

import type { BorrowerSegmentName, CureTimeBin, MarginCallOutcome, MarginCallSummary } from '@/application/dtos/screens';

export interface OutcomeStyle {
  readonly label: string;
  readonly colour: string;
  /** Hollow marker: an open call with nothing received (SC-DH-05). */
  readonly hollow: boolean;
  readonly icon: string;
}

export const OUTCOME_STYLE: Readonly<Record<MarginCallOutcome, OutcomeStyle>> = {
  OPEN: { label: 'Open, nothing received', colour: '#ff6b76', hollow: true, icon: '\u25cb' },
  PARTIALLY_CURED: { label: 'Partially cured (open)', colour: '#f39c12', hollow: false, icon: '\u25d1' },
  CURED: { label: 'Cured', colour: '#2ecc71', hollow: false, icon: '\u2713' },
  LIQUIDATED: { label: 'Liquidated', colour: '#ff6b76', hollow: false, icon: '\u2715' },
  DEFAULT: { label: 'Default', colour: '#e8ecf0', hollow: false, icon: '\u2620' },
  CLEARED_BY_EXCEPTION: { label: 'Cleared by exception', colour: '#95a5a6', hollow: false, icon: '\u2013' },
};

/** A call to review is orange with a question mark, whatever its outcome (S7). Its words still give the outcome. */
export function callStyle(call: { readonly outcome: MarginCallOutcome; readonly needsReview: boolean }): OutcomeStyle {
  const style = OUTCOME_STYLE[call.outcome];
  return call.needsReview ? { label: `${style.label}, needs review`, colour: '#f4a261', hollow: true, icon: '?' } : style;
}

export const SEGMENT_LABEL: Readonly<Record<BorrowerSegmentName, string>> = {
  PROACTIVE: 'Proactive',
  RESPONSIVE: 'Responsive',
  DELAYED: 'Delayed',
  NON_RESPONSIVE: 'Non-responsive',
  INSUFFICIENT_DATA: 'Insufficient data',
};

function share(count: number, total: number): string {
  const pct = total === 0 ? 0 : (count / total) * 100;
  return `${pct.toFixed(1)}% (${count}/${total})`;
}

/** SC-DH-06: "Cure Rate: 70.0% (35/50)", from the counts so the text and the fraction agree. */
export function rateLines(summary: MarginCallSummary, total: number): string[] {
  const lines = [
    `Cure Rate: ${share(summary.cureCount, total)}`,
    `Partial Cure: ${share(summary.partialCureCount, total)}`,
    `Non-Cure: ${share(summary.liquidationCount + summary.defaultCount, total)}`,
  ];
  if (summary.openCount > 0) lines.push(`Open: ${summary.openCount}`);
  if (summary.clearedByExceptionCount > 0) lines.push(`Cleared by exception: ${summary.clearedByExceptionCount}`);
  return lines;
}

/** Where a call sits on the period's timeline, from 0 (start) to 1 (end of the end day). */
export function timelinePosition(callDate: string, periodStart: string, periodEnd: string): number {
  const start = Date.parse(`${periodStart}T00:00:00Z`);
  const end = Date.parse(`${periodEnd}T00:00:00Z`) + 86_400_000;
  const at = Date.parse(callDate);
  if (!(end > start) || Number.isNaN(at)) return 0;
  return Math.min(1, Math.max(0, (at - start) / (end - start)));
}

/** SC-DH-07: one bar per 2-hour bin, labelled by its lower bound, with the bin centre for reference lines. */
export function cureHistogram(bins: readonly CureTimeBin[]): { label: string; centre: number; count: number }[] {
  return bins.map((b) => ({ label: `${b.lowerHours}h`, centre: (b.lowerHours + b.upperHours) / 2, count: b.count }));
}

/** The histogram's hour axis: 0 to the last bin's upper bound, widened to show the policy deadline. */
export function cureAxisMax(bins: readonly CureTimeBin[], deadlineHours: number | null): number {
  const last = bins.length > 0 ? bins[bins.length - 1].upperHours : 0;
  return Math.max(last, deadlineHours ?? 0, 2);
}

export function formatCureHours(hours: number | null): string {
  return hours === null ? '\u2014' : `${hours.toFixed(1)}h`;
}
