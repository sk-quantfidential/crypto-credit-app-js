/**
 * Words and look-ups for the Screen F loan and portfolio views (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0
 * SC-DH-01 to 01m). Display logic only: LTV, distances and level prices come from the BFF.
 */

import type {
  DrawdownAnalysis,
  EventEffect,
  LevelStep,
  LoanEventMarker,
  LtvPoint,
  LtvTimeSeries,
  MarginCallHistory,
  MarginDistanceLine,
} from '@/application/dtos/screens';
import { Decimal, isDecimalString } from '@/domain/value-objects/Decimal';
import { NO_VALUE, formatQuantity, formatUsd, isoDate } from './presentation';
import { DAY, formatTime } from './timeChart';

/** The end of the chosen day, or null (now) for today: the BFF refuses a time that has not come yet. */
export function knownAtFor(day: string | null, now: Date): string | undefined {
  if (day === null || day >= isoDate(now)) return undefined;
  return `${day}T23:59:59Z`;
}

/** The chart's date axis: the chosen days in full, but not past now. */
export function chartDomain(startDate: string, endDate: string, now: Date): [number, number] {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  return [start, Math.max(start + 1, Math.min(Date.parse(`${endDate}T00:00:00Z`) + DAY, now.getTime()))];
}

function unsigned(value: string): string {
  return value.replace(/^[-+]/, '');
}

/** "30" for "30.00": a quantity without the zeros that say nothing. */
export function tidyQuantity(value: string): string {
  const text = formatQuantity(value);
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

function quantity(value: string | null, asset: string): string {
  return value === null ? '' : ` ${tidyQuantity(unsigned(value))} ${asset}`;
}

function usd(value: string | null): string {
  return value === null ? '' : ` ${formatUsd(unsigned(value))}`;
}

/** The time of the loan's first pay-out: when it starts for this screen. Null when that is before the period. */
export function payOutTime(events: readonly LoanEventMarker[]): string | null {
  return events.find((e) => e.eventType === 'loan.principal_disbursed')?.effectiveAt ?? null;
}

/** Collateral that arrives before the pay-out opens the loan; after it, it is a top-up. */
function isTopUp(event: LoanEventMarker, payOut: string | null): boolean {
  return payOut === null || event.effectiveAt > payOut;
}

const PLAIN_WORDS: Readonly<Record<string, string>> = {
  'loan.created': 'Loan agreed',
  'loan.rolled': 'Loan rolled',
  'loan.term_sheet_version_effective': 'Terms changed',
  'loan.interest_rate_set': 'Interest rate set',
  'loan.terminated': 'Loan closed',
  'loan.defaulted': 'Loan in default',
  'loan.cancelled': 'Loan cancelled',
  'loan.book_assigned': 'Assigned to a book',
  'loan.references_changed': 'References changed',
  'interest.invoice_issued': 'Interest invoice issued',
  'liquidation.completed': 'Liquidation completed',
};

/** The event in a few words, for the strip between the charts and the events table. */
export function eventWords(event: LoanEventMarker, asset: string, payOut: string | null): string {
  switch (event.eventType) {
    case 'collateral.booked':
      return isTopUp(event, payOut)
        ? `Top-up +${quantity(event.quantityChange, asset).trim()}`
        : `Collateral received${quantity(event.quantityChange, asset)}`;
    case 'collateral.returned':
      return `Returned${quantity(event.quantityChange, asset)}`;
    case 'collateral.sold':
      return `Sold${quantity(event.quantityChange, asset)}`;
    case 'loan.principal_disbursed':
      return event.effectiveAt === payOut ? 'Loan started' : `Paid out${usd(event.balanceChange)}`;
    case 'loan.principal_repaid':
      return `Repaid${usd(event.balanceChange)}`;
    case 'interest.payment_received':
      return `Interest received${usd(event.balanceChange)}`;
    default:
      return PLAIN_WORDS[event.eventType] ?? event.eventType;
  }
}

/** The table's longer words: the pay-out with its amount, new terms with their version. */
export function eventDescription(event: LoanEventMarker, asset: string, payOut: string | null): string {
  const words = eventWords(event, asset, payOut);
  if (words === 'Loan started' && event.balanceChange !== null) return `${words},${usd(event.balanceChange)} paid out`;
  return event.termSheetVersion ? `${words}, term sheet ${event.termSheetVersion}` : words;
}

/** "Corrected: first recorded as 3 BTC", naming only what the correction changed. Null when it was not corrected. */
export function correctionWords(event: LoanEventMarker, asset: string): string | null {
  if (!event.corrected) return null;
  const first: EventEffect | null = event.firstRecorded;
  if (first === null) return 'Corrected';
  const was: string[] = [];
  if (first.quantityChange !== event.quantityChange) {
    was.push(first.quantityChange === null ? 'no quantity' : quantity(first.quantityChange, asset).trim());
  }
  if (first.balanceChange !== event.balanceChange) {
    was.push(first.balanceChange === null ? 'no amount' : usd(first.balanceChange).trim());
  }
  if (first.termSheetVersion !== event.termSheetVersion) was.push(first.termSheetVersion ?? 'no term sheet');
  if (first.effectiveAt !== event.effectiveAt) was.push(`taking effect ${formatTime(first.effectiveAt)}`);
  return was.length === 0 ? 'Corrected' : `Corrected: first recorded as ${was.join(', ')}`;
}

/** Events that move no line and change neither terms nor status: in the table, not in the strip. */
const TABLE_ONLY = new Set([
  'loan.created',
  'loan.book_assigned',
  'loan.references_changed',
  'loan.interest_rate_set',
  'interest.invoice_issued',
  'liquidation.completed',
]);

export const PRINCIPAL_BASIS = 'principal';

function inStrip(event: LoanEventMarker, payOut: string | null, basis: string): boolean {
  if (event.corrected) return true;
  if (TABLE_ONLY.has(event.eventType)) return false;
  // Paid interest moves the LTV only when the LTV balance includes interest.
  if (event.eventType === 'interest.payment_received') return basis !== PRINCIPAL_BASIS;
  return event.eventType !== 'collateral.booked' || isTopUp(event, payOut);
}

export interface StripMarker {
  readonly time: number;
  readonly words: string;
  readonly corrected: boolean;
}

/** The strip's markers: events at the same time share one. */
export function stripMarkers(series: LtvTimeSeries): StripMarker[] {
  const payOut = payOutTime(series.loanEvents);
  const byTime = new Map<number, LoanEventMarker[]>();
  for (const event of series.loanEvents) {
    if (!inStrip(event, payOut, series.ltvBalanceBasis)) continue;
    const time = Date.parse(event.effectiveAt);
    byTime.set(time, [...(byTime.get(time) ?? []), event]);
  }
  return [...byTime.entries()]
    .sort(([a], [b]) => a - b)
    .map(([time, events]) => ({
      time,
      words: events
        .map((e) => `${eventWords(e, series.asset, payOut)}${e.corrected ? ' (Corrected)' : ''}`)
        .join(', '),
      corrected: events.some((e) => e.corrected),
    }));
}

export function basisWords(basis: string): string {
  return basis === PRINCIPAL_BASIS ? 'LTV on principal' : 'LTV on principal plus interest';
}

/** The level step in force at a time; the first one for a time before it. */
export function stepAt(steps: readonly LevelStep[], time: number): LevelStep | null {
  let found = steps[0] ?? null;
  for (const step of steps) if (Date.parse(step.from) <= time) found = step;
  return found;
}

/** The point nearest to a time; of a before and after pair, the one after. */
export function nearestPoint(series: readonly LtvPoint[], time: number): number | null {
  let best: number | null = null;
  let distance = Infinity;
  series.forEach((point, i) => {
    const away = Math.abs(Date.parse(point.time) - time);
    if (away <= distance) {
      best = i;
      distance = away;
    }
  });
  return best;
}

/** Days whose highest hourly LTV reached the Maintenance level in force at that hour (SC-DH-01d). */
export function daysPastMaintenance(series: LtvTimeSeries): { time: number; ltv: number }[] {
  return series.series.flatMap((p) => {
    if (p.dayHighLtv === null || p.dayHighTime === null) return [];
    const time = Date.parse(p.dayHighTime);
    const step = stepAt(series.levelSteps, time);
    return step !== null && p.dayHighLtv >= step.maintenanceMarginLtv ? [{ time, ltv: p.dayHighLtv }] : [];
  });
}

/** "9.3%", or "7.4% past" once the loan is past its margin call. */
export function distanceWords(distancePct: number): string {
  return isPast(distancePct) ? `${Math.abs(distancePct).toFixed(1)}% past` : `${distancePct.toFixed(1)}%`;
}

export function isPast(distancePct: number): boolean {
  return distancePct <= 0;
}

/** The running loan nearest to its margin call. The BFF sorts them; loans without a price come first and do not count. */
export function nearestLoan(lines: readonly MarginDistanceLine[]): MarginDistanceLine | null {
  return lines.find((l) => l.closedAt === null && l.latestDistancePct !== null) ?? null;
}

export interface LoanRow {
  readonly line: MarginDistanceLine;
  /** The day of the last price, when that is more than a day behind the other loans; otherwise null. */
  readonly staleSince: string | null;
  readonly maxDrawdownPct: number | null;
  /** Null when the margin call records could not be read: no number then, never zero (SC-DH-01m). */
  readonly marginCalls: number | null;
}

export function loanRows(
  lines: readonly MarginDistanceLine[],
  drawdowns: DrawdownAnalysis | null,
  calls: MarginCallHistory | null,
): LoanRow[] {
  const lastTime = (line: MarginDistanceLine) => Date.parse(line.points.at(-1)?.time ?? '');
  const newest = Math.max(0, ...lines.map(lastTime).filter((t) => !Number.isNaN(t)));
  return lines.map((line) => ({
    line,
    staleSince: line.closedAt === null && newest - lastTime(line) > DAY ? (line.points.at(-1)?.time ?? null) : null,
    maxDrawdownPct: drawdowns?.loans.find((d) => d.loanId === line.loanId)?.maxDrawdownPct ?? null,
    marginCalls: calls === null ? null : calls.calls.filter((c) => c.loanId === line.loanId).length,
  }));
}

/** A price for the details line: whole dollars from 1,000 up, cents below. */
export function shortPrice(value: string | null): string {
  if (!isDecimalString(value)) return NO_VALUE;
  const text = Decimal.parse(value).rescale(2).toString();
  const whole = text.split('.')[0];
  return whole.replace('-', '').length >= 4 ? formatUsd(value) : `$${text}`;
}
