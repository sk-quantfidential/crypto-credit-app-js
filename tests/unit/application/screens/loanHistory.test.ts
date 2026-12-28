/** Words and look-ups of the Screen F views (TSE app_drawdown_ltv_history_screen_spec.md v0.6.0 SC-DH-01 to 01m). */

import { describe, expect, it } from '@jest/globals';
import {
  basisWords,
  chartDomain,
  correctionWords,
  daysPastMaintenance,
  distanceWords,
  eventDescription,
  eventWords,
  knownAtFor,
  loanRows,
  nearestLoan,
  nearestPoint,
  shortPrice,
  stepAt,
  stripMarkers,
  tidyQuantity,
} from '@/application/screens/loanHistory';
import { DISTANCE, DRAWDOWNS, LTV, MARGIN_CALLS, loanEvent } from '../../presentation/components/screens/fakeScreenClient';

const NOW = new Date('2026-12-14T09:00:00Z');
const PAID = '2026-03-01T14:00:00Z';
const LATER = '2026-07-01T10:00:00Z';

describe('dates', () => {
  it('SC-DH-01f: a chosen day means its end, and today means now', () => {
    expect(knownAtFor('2026-12-09', NOW)).toBe('2026-12-09T23:59:59Z');
    expect(knownAtFor('2026-12-14', NOW)).toBeUndefined();
    expect(knownAtFor(null, NOW)).toBeUndefined();
  });

  it('the date axis covers the last day in full, but stops at now', () => {
    expect(chartDomain('2026-12-01', '2026-12-05', NOW)).toEqual([Date.parse('2026-12-01T00:00:00Z'), Date.parse('2026-12-06T00:00:00Z')]);
    expect(chartDomain('2026-12-01', '2026-12-14', NOW)[1]).toBe(NOW.getTime());
  });
});

describe('event words', () => {
  const words = (eventType: string, change: { quantityChange?: string; balanceChange?: string } = {}, effectiveAt = LATER) =>
    eventWords(loanEvent({ eventType, effectiveAt, ...change }), 'BTC', PAID);

  it('SC-DH-01a: names the event and the amount, whatever its sign', () => {
    expect(words('collateral.booked', { quantityChange: '30.00' })).toBe('Top-up +30 BTC');
    expect(words('collateral.booked', { quantityChange: '300' }, '2026-03-01T13:00:00Z')).toBe('Collateral received 300 BTC');
    expect(words('collateral.returned', { quantityChange: '-40.50' })).toBe('Returned 40.5 BTC');
    expect(words('collateral.sold', { quantityChange: '-155.08', balanceChange: '-6694278.44' })).toBe('Sold 155.08 BTC');
    expect(words('loan.principal_repaid', { balanceChange: '-1000000.00' })).toBe('Repaid $1,000,000');
    expect(words('loan.principal_disbursed', { balanceChange: '15000000.00' }, PAID)).toBe('Loan started');
    expect(words('loan.principal_disbursed', { balanceChange: '500000.00' })).toBe('Paid out $500,000');
    expect(words('loan.terminated')).toBe('Loan closed');
    expect(words('something.new')).toBe('something.new');
  });

  it('collateral is a top-up when the pay-out was before the period', () => {
    expect(eventWords(loanEvent({ eventType: 'collateral.booked', effectiveAt: LATER, quantityChange: '5' }), 'ETH', null)).toBe('Top-up +5 ETH');
  });

  it('the table adds the amount paid out and the term sheet', () => {
    expect(eventDescription(LTV.loanEvents[2], 'BTC', PAID)).toBe('Loan started, $15,000,000 paid out');
    expect(eventDescription(LTV.loanEvents[0], 'BTC', PAID)).toBe('Loan agreed, term sheet TS-1');
  });

  it('SC-DH-01e: a correction says what was first recorded, and only what changed', () => {
    const corrected = LTV.loanEvents[4];
    expect(correctionWords(corrected, 'BTC')).toBe('Corrected: first recorded as 2 BTC');
    expect(correctionWords(LTV.loanEvents[0], 'BTC')).toBeNull();
    const moved = { ...corrected, quantityChange: '2.00', firstRecorded: { ...corrected.firstRecorded!, effectiveAt: '2026-06-02T09:00:00Z' } };
    expect(correctionWords(moved, 'BTC')).toBe('Corrected: first recorded as taking effect 02 Jun 2026 09:00');
    expect(correctionWords({ ...corrected, firstRecorded: null }, 'BTC')).toBe('Corrected');
  });
});

describe('event strip', () => {
  it('shows what moves a line or was corrected, not set-up or interest on a principal balance', () => {
    expect(stripMarkers(LTV).map((m) => [m.words, m.corrected])).toEqual([
      ['Loan started', false],
      ['Top-up +20 BTC (Corrected)', true],
    ]);
  });

  it('shows interest when the LTV balance includes it', () => {
    const withInterest = stripMarkers({ ...LTV, ltvBalanceBasis: 'principal_plus_interest' }).map((m) => m.words);
    expect(withInterest).toContain('Interest received $84,300');
  });

  it('events at the same time share one marker', () => {
    const loanEvents = [
      loanEvent({ eventType: 'collateral.sold', effectiveAt: LATER, quantityChange: '-5' }),
      loanEvent({ eventType: 'loan.terminated', effectiveAt: LATER }),
    ];
    expect(stripMarkers({ ...LTV, loanEvents }).map((m) => m.words)).toEqual(['Sold 5 BTC, Loan closed']);
  });
});

describe('points and levels', () => {
  it('SC-DH-01b: the level in force changes at its own time', () => {
    const change = Date.parse('2026-06-01T10:00:00Z');
    expect(stepAt(LTV.levelSteps, change - 1)?.maintenancePrice).toBe('71428.57142857');
    expect(stepAt(LTV.levelSteps, change)?.maintenancePrice).toBe('66964.28571429');
    expect(stepAt([], change)).toBeNull();
  });

  it('SC-DH-01l: the nearest point, and after an event rather than before it', () => {
    expect(nearestPoint(LTV.series, Date.parse('2026-06-01T11:00:00Z'))).toBe(4);
    expect(nearestPoint(LTV.series, 0)).toBe(0);
    expect(nearestPoint([], 0)).toBeNull();
  });

  it('SC-DH-01d: a day whose highest LTV passed Maintenance is marked though it closed below', () => {
    expect(daysPastMaintenance(LTV)).toEqual([{ time: Date.parse('2026-05-19T05:00:00Z'), ltv: 0.72 }]);
  });
});

describe('portfolio', () => {
  it('SC-DH-01h: the nearest running loan with a price', () => {
    expect(nearestLoan(DISTANCE.lines)?.loanId).toBe('LOAN-005');
    expect(nearestLoan([DISTANCE.lines[0], DISTANCE.lines[3]])).toBeNull();
  });

  it('SC-DH-01k and 01m: margin calls are counted, and not known when they cannot be read', () => {
    const rows = loanRows(DISTANCE.lines, DRAWDOWNS, MARGIN_CALLS);
    expect(rows.map((r) => [r.line.loanId, r.maxDrawdownPct, r.marginCalls])).toEqual([
      ['LOAN-009', null, 1],
      ['LOAN-005', null, 1],
      ['LOAN-001', 0.25, 2],
      ['LOAN-006', null, 1],
    ]);
    expect(rows.every((r) => r.staleSince === null)).toBe(true);
    expect(loanRows(DISTANCE.lines, null, null).every((r) => r.marginCalls === null)).toBe(true);
  });

  it('a running loan whose last price is over a day behind the others is named as old', () => {
    const old = { ...DISTANCE.lines[2], points: DISTANCE.lines[2].points.slice(0, 1) };
    expect(loanRows([DISTANCE.lines[1], old], null, null).map((r) => r.staleSince)).toEqual([null, '2026-03-02T00:00:00Z']);
  });

  it('distances, prices, quantities and the balance basis in words', () => {
    expect(distanceWords(9.34)).toBe('9.3%');
    expect(distanceWords(-7.4)).toBe('7.4% past');
    expect(shortPrice('47968.16')).toBe('$47,968');
    expect(shortPrice('991.294')).toBe('$991.29');
    expect(shortPrice(null)).toBe('\u2014');
    expect(tidyQuantity('15519.80')).toBe('15,519.8');
    expect(tidyQuantity('200')).toBe('200');
    expect(basisWords('principal')).toBe('LTV on principal');
    expect(basisWords('principal_plus_interest')).toBe('LTV on principal plus interest');
  });
});
