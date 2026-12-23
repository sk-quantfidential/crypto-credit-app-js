/**
 * Presentation rules for Screens A and F (TSE app_portfolio_securedness_screen_spec.md S7 and
 * app_drawdown_ltv_history_screen_spec.md S7). Pure functions: no React, no I/O.
 *
 * Money is formatted from its decimal string with exact half-even rounding; it never passes through a float.
 */

import type { DimensionStatus, RiskReview, RiskState } from '@/application/dtos/screens';
import { Decimal, isDecimalString } from '@/domain/value-objects/Decimal';

export interface Band {
  readonly background: string;
  readonly text: string;
  readonly bold?: boolean;
}

const GREEN: Band = { background: '#1a7a1a', text: '#ffffff' };
const AMBER: Band = { background: '#f5c842', text: '#000000' };
const ORANGE: Band = { background: '#e67e22', text: '#ffffff' };
const RED: Band = { background: '#e74c3c', text: '#ffffff' };
const DARK_RED: Band = { background: '#8b0000', text: '#ffffff', bold: true };

export const NO_VALUE = '\u2014';

function group(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "$12,450,000": nearest dollar, comma grouping (Screen A S7 Currency Precision). */
export function formatUsd(value: string | null): string {
  if (value === null || !isDecimalString(value)) return NO_VALUE;
  const dollars = Decimal.parse(value).rescale(0).toString();
  const negative = dollars.startsWith('-');
  return `${negative ? '-' : ''}$${group(negative ? dollars.slice(1) : dollars)}`;
}

/** A price to cents, grouped: "$95,000.00". */
export function formatPrice(value: string | null): string {
  if (value === null || !isDecimalString(value)) return NO_VALUE;
  const [whole, fraction] = Decimal.parse(value).rescale(2).toString().split('.');
  const negative = whole.startsWith('-');
  return `${negative ? '-' : ''}$${group(negative ? whole.slice(1) : whole)}.${fraction}`;
}

/** A quantity as sent, grouped: "62,000". */
export function formatQuantity(value: string): string {
  if (!isDecimalString(value)) return NO_VALUE;
  const [whole, fraction] = value.split('.');
  return fraction ? `${group(whole)}.${fraction}` : group(whole);
}

/** True when a decimal string is above zero. */
export function isPositive(value: string | null): boolean {
  return value !== null && isDecimalString(value) && !Decimal.parse(value).isNegative() && !Decimal.parse(value).isZero();
}

/** Securedness to 2 places (S7 Securedness Precision). */
export function formatSecuredness(value: number | null): string {
  return value === null ? NO_VALUE : value.toFixed(2);
}

/** Securedness colour bands (S7). */
export function securednessBand(value: number | null): Band | null {
  if (value === null) return null;
  if (value > 1.1) return GREEN;
  if (value >= 1.0) return AMBER;
  if (value >= 0.9) return ORANGE;
  if (value >= 0.75) return RED;
  return DARK_RED;
}

export const RISK_STATE_LABEL: Readonly<Record<RiskState, string>> = {
  GREEN: 'Green',
  AMBER: 'Amber',
  RED: 'Red',
};

/** Risk State badge colours (S7 Risk State Badge Colours); Red text is bold. */
export const RISK_STATE_BAND: Readonly<Record<RiskState, Band>> = {
  GREEN,
  AMBER,
  RED: { background: '#c0392b', text: '#ffffff', bold: true },
};

const GREY: Band = { background: '#95a5a6', text: '#000000' };

export const DIMENSION_STATUS_LABEL: Readonly<Record<DimensionStatus, string>> = {
  ...RISK_STATE_LABEL,
  GREY: 'Unknown',
  NOT_APPLICABLE: 'Not applicable',
};

/** Dimension status colours: the Risk State colours, Grey for unknown, and no badge for not applicable (S7). */
export function dimensionBand(status: DimensionStatus): Band | null {
  if (status === 'NOT_APPLICABLE') return null;
  if (status === 'GREY') return GREY;
  return RISK_STATE_BAND[status];
}

const DIMENSION_NAME: Readonly<Record<string, string>> = {
  LIQUIDATION: 'Liquidation',
  MARGIN: 'Margin',
  BREACH: 'Breach',
  BORROWER: 'Borrower',
  COLLATERAL: 'Collateral',
  CUSTODY: 'Custody',
  ESCALATION: 'Escalation',
};

/** "MARGIN" -> "Margin"; an unknown dimension shows as sent. */
export function dimensionName(dimension: string): string {
  return DIMENSION_NAME[dimension] ?? dimension;
}

export const RISK_REVIEW_LABEL: Readonly<Record<RiskReview, string | null>> = {
  NONE: null,
  PERFORMANCE_REFRESH: 'Refresh due',
  CREDIT_REVIEW: 'Credit review',
};

export type ChangeDirection = 'up' | 'flat' | 'down' | 'severe' | 'unknown';

/** 24h change indicator (S7): changes under 0.5% are no material change, over 5% down is severe. */
export function changeDirection(change: number | null): ChangeDirection {
  if (change === null) return 'unknown';
  if (Math.abs(change) < 0.005) return 'flat';
  if (change > 0) return 'up';
  return change < -0.05 ? 'severe' : 'down';
}

export const CHANGE_ICON: Readonly<Record<ChangeDirection, string>> = {
  up: '\u25B2',
  flat: '\u2013',
  down: '\u25BC',
  severe: '\u25BC\u25BC',
  unknown: NO_VALUE,
};

/** A signed change to 2 places: "+0.03", "-0.08". */
export function formatChange(change: number | null): string {
  if (change === null) return NO_VALUE;
  const text = change.toFixed(2);
  return change > 0 ? `+${text}` : text === '-0.00' ? '0.00' : text;
}

export type Freshness = 'fresh' | 'amber' | 'red';

/** "1m 30s ago" (SC-PS-16). */
export function formatAge(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (minutes === 0) return `${rest}s ago`;
  return `${minutes}m ${rest}s ago`;
}

/** Market data staleness (S7): amber over 60 seconds, red over 5 minutes. */
export function marketDataFreshness(seconds: number): Freshness {
  if (seconds > 300) return 'red';
  if (seconds > 60) return 'amber';
  return 'fresh';
}

/** CRV staleness (S7): amber over 3 minutes, red over 10 minutes. */
export function crvFreshness(seconds: number): Freshness {
  if (seconds > 600) return 'red';
  if (seconds > 180) return 'amber';
  return 'fresh';
}

/** "severe_stress" or "normal (degraded)" as the header shows it: "SEVERE STRESS". */
export function regimeLabel(regime: string): string {
  return regime.replace(/_/g, ' ').toUpperCase();
}

// Screen F ---------------------------------------------------------------------------------------------------------

/** A ratio as a percentage to 1 place (Screen F S7 Numeric Precision): 0.723 -> "72.3%". */
export function formatPct(ratio: number | null): string {
  return ratio === null ? NO_VALUE : `${(ratio * 100).toFixed(1)}%`;
}

/** Drawdown severity colour bands (Screen F S7); `ratio` is a fraction. */
export function drawdownBand(ratio: number): Band {
  if (ratio >= 0.5) return DARK_RED;
  if (ratio >= 0.35) return RED;
  if (ratio >= 0.2) return ORANGE;
  if (ratio >= 0.1) return AMBER;
  return GREEN;
}

export function formatHours(hours: number | null): string {
  return hours === null ? 'Not recovered' : `${Math.round(hours)}h`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Data as of: 09 Mar 2026, 23:59 UTC" and green within 24 hours, amber after (SC-DH-16). */
export function dataAsOf(timestamp: string | null, now: Date): { text: string; freshness: Freshness } {
  if (timestamp === null) return { text: 'Data as of: unknown', freshness: 'amber' };
  const at = new Date(timestamp);
  if (Number.isNaN(at.getTime())) return { text: 'Data as of: unknown', freshness: 'amber' };
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = `Data as of: ${pad(at.getUTCDate())} ${MONTHS[at.getUTCMonth()]} ${at.getUTCFullYear()}, ${pad(
    at.getUTCHours(),
  )}:${pad(at.getUTCMinutes())} UTC`;
  return { text, freshness: now.getTime() - at.getTime() > 24 * 3600 * 1000 ? 'amber' : 'fresh' };
}

/** ISO date (YYYY-MM-DD) in UTC. */
export function isoDate(day: Date): string {
  return day.toISOString().slice(0, 10);
}

function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return isoDate(target);
}

/** Default range: trailing 12 months to today (Screen F S3). */
export function defaultRange(now: Date): { startDate: string; endDate: string } {
  const endDate = isoDate(now);
  return { startDate: addMonths(endDate, -12), endDate };
}

/** Date range rules (S5 Configure Date Range, SC-DH-12, SC-DH-13). Null when valid. */
export function validateRange(startDate: string, endDate: string, now: Date): string | null {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(startDate) || !pattern.test(endDate)) return 'Enter dates as YYYY-MM-DD';
  if (endDate > isoDate(now)) return 'End date cannot be in the future';
  if (startDate > endDate) return 'Start date must be before end date';
  if (endDate > addMonths(startDate, 36)) return 'Maximum date range is 36 months';
  return null;
}
