/**
 * Screen A and F presentation rules (TSE screen specs S7, SC-PS-16, SC-DH-12, 13 and 16).
 */

import { describe, expect, it } from '@jest/globals';
import {
  RISK_REVIEW_LABEL,
  RISK_STATE_BAND,
  RISK_STATE_LABEL,
  changeDirection,
  dimensionBand,
  dimensionName,
  crvFreshness,
  dataAsOf,
  defaultRange,
  drawdownBand,
  formatAge,
  formatChange,
  formatPct,
  formatPrice,
  formatQuantity,
  formatSecuredness,
  formatUsd,
  marketDataFreshness,
  regimeLabel,
  securednessBand,
  validateRange,
} from '@/application/screens/presentation';

describe('money and numbers', () => {
  it('rounds money to the nearest dollar, half-even, with grouping and no float', () => {
    expect(formatUsd('12450000.00')).toBe('$12,450,000');
    expect(formatUsd('2.50')).toBe('$2');
    expect(formatUsd('3.50')).toBe('$4');
    expect(formatUsd('-1234.49')).toBe('-$1,234');
    expect(formatUsd('9007199254740993.00')).toBe('$9,007,199,254,740,993');
    expect(formatUsd(null)).toBe('\u2014');
  });

  it('formats prices to cents and quantities as sent', () => {
    expect(formatPrice('95000')).toBe('$95,000.00');
    expect(formatPrice('180.255')).toBe('$180.26');
    expect(formatQuantity('62000')).toBe('62,000');
    expect(formatQuantity('1234.5')).toBe('1,234.5');
  });

  it('shows securedness to two places', () => {
    expect(formatSecuredness(0.954)).toBe('0.95');
    expect(formatSecuredness(null)).toBe('\u2014');
  });
});

describe('Screen A bands', () => {
  it.each([
    [1.2, '#1a7a1a'],
    [1.1, '#f5c842'],
    [1.0, '#f5c842'],
    [0.95, '#e67e22'],
    [0.8, '#e74c3c'],
    [0.7, '#8b0000'],
  ])('securedness %p has background %p', (value, colour) => {
    expect(securednessBand(value)?.background).toBe(colour);
  });

  it('classifies the 24h change', () => {
    expect(changeDirection(0.02)).toBe('up');
    expect(changeDirection(0.004)).toBe('flat');
    expect(changeDirection(-0.03)).toBe('down');
    expect(changeDirection(-0.08)).toBe('severe');
    expect(changeDirection(null)).toBe('unknown');
    expect(formatChange(0.031)).toBe('+0.03');
    expect(formatChange(-0.001)).toBe('0.00');
  });

  it('SC-PS-16: market data age and colour', () => {
    expect(formatAge(90)).toBe('1m 30s ago');
    expect(formatAge(400)).toBe('6m 40s ago');
    expect(formatAge(5)).toBe('5s ago');
    expect(marketDataFreshness(60)).toBe('fresh');
    expect(marketDataFreshness(90)).toBe('amber');
    expect(marketDataFreshness(400)).toBe('red');
    expect(crvFreshness(200)).toBe('amber');
    expect(crvFreshness(601)).toBe('red');
  });

  it('labels the regime as the header shows it', () => {
    expect(regimeLabel('stress')).toBe('STRESS');
    expect(regimeLabel('severe_stress')).toBe('SEVERE STRESS');
    expect(regimeLabel('normal (degraded)')).toBe('NORMAL (DEGRADED)');
  });
});

describe('Screen F rules', () => {
  it('formats percentages and drawdown bands', () => {
    expect(formatPct(0.7234)).toBe('72.3%');
    expect(drawdownBand(0.05).background).toBe('#1a7a1a');
    expect(drawdownBand(0.15).background).toBe('#f5c842');
    expect(drawdownBand(0.25).background).toBe('#e67e22');
    expect(drawdownBand(0.4).background).toBe('#e74c3c');
    expect(drawdownBand(0.5).background).toBe('#8b0000');
  });

  it('SC-DH-16: data as of, amber after 24 hours', () => {
    const now = new Date('2026-03-10T12:00:00Z');
    expect(dataAsOf('2026-03-09T23:59:00Z', now)).toEqual({ text: 'Data as of: 09 Mar 2026, 23:59 UTC', freshness: 'fresh' });
    expect(dataAsOf('2026-03-07T23:59:00Z', now).freshness).toBe('amber');
  });

  it('defaults to the trailing 12 months', () => {
    expect(defaultRange(new Date('2026-12-14T09:00:00Z'))).toEqual({ startDate: '2025-12-14', endDate: '2026-12-14' });
    expect(defaultRange(new Date('2028-02-29T09:00:00Z'))).toEqual({ startDate: '2027-02-28', endDate: '2028-02-29' });
  });

  it('SC-DH-12 and 13: rejects future, reversed and over-36-month ranges', () => {
    const now = new Date('2026-03-10T12:00:00Z');
    expect(validateRange('2026-01-01', '2026-04-01', now)).toBe('End date cannot be in the future');
    expect(validateRange('2026-03-01', '2026-01-01', now)).toBe('Start date must be before end date');
    expect(validateRange('2022-11-01', '2026-03-01', now)).toBe('Maximum date range is 36 months');
    expect(validateRange('2023-03-10', '2026-03-10', now)).toBeNull();
    expect(validateRange('01/01/2026', '2026-03-01', now)).toBe('Enter dates as YYYY-MM-DD');
  });
});

describe('Risk State presentation (Screen A S7 Risk State Badge Colours)', () => {
  it('has three states with the spec colours; Red is bold', () => {
    expect(RISK_STATE_LABEL).toEqual({ GREEN: 'Green', AMBER: 'Amber', RED: 'Red' });
    expect(RISK_STATE_BAND.GREEN.background).toBe('#1a7a1a');
    expect(RISK_STATE_BAND.AMBER).toMatchObject({ background: '#f5c842', text: '#000000' });
    expect(RISK_STATE_BAND.RED).toMatchObject({ background: '#c0392b', bold: true });
  });

  it('colours dimensions like states, Grey for unknown, no badge for not applicable', () => {
    expect(dimensionBand('RED')).toBe(RISK_STATE_BAND.RED);
    expect(dimensionBand('GREY')?.background).toBe('#95a5a6');
    expect(dimensionBand('NOT_APPLICABLE')).toBeNull();
  });

  it('names dimensions and reviews', () => {
    expect(dimensionName('ESCALATION')).toBe('Escalation');
    expect(dimensionName('NEW_ONE')).toBe('NEW_ONE');
    expect(RISK_REVIEW_LABEL.PERFORMANCE_REFRESH).toBe('Refresh due');
    expect(RISK_REVIEW_LABEL.NONE).toBeNull();
  });
});
