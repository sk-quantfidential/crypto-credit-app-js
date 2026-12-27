import { describe, expect, it } from '@jest/globals';
import {
  CLOSED_CELL_MESSAGE,
  ORDERING_MESSAGE,
  RANGE_MESSAGE,
  checkDraft,
  changeColour,
  draftChanged,
  draftOf,
  exceptionStatus,
  formatLtv,
  isOwnProposal,
  percentToRatio,
  ratioToPercent,
  statusBadge,
  type CellDraft,
} from '@/application/screens/ltvLimits';
import { cell } from '../../presentation/components/screens/fakeLtvLimitsClient';

function draft(percents: [string, string, string, string], lendingAllowed = true): CellDraft {
  const [r, i, m, l] = percents;
  return {
    ...draftOf(cell('BTC', null)),
    lendingAllowed,
    percents: { max_refund_ltv: r, max_initial_ltv: i, max_maintenance_ltv: m, max_liquidation_ltv: l },
  };
}

describe('Screen G logic', () => {
  it('shows LTVs as percentages to one decimal place, half-even', () => {
    expect(formatLtv('0.65')).toBe('65.0%');
    expect(formatLtv('0.12345')).toBe('12.3%');
    expect(formatLtv('0.12355')).toBe('12.4%');
    expect(formatLtv('0.12250')).toBe('12.2%');
    expect(formatLtv(null)).toBe('—');
  });

  it('turns typed percentages into exact ratios and back', () => {
    expect(percentToRatio('45')).toBe('0.45');
    expect(percentToRatio('45.5%')).toBe('0.455');
    expect(percentToRatio('abc')).toBeNull();
    expect(ratioToPercent('0.455')).toBe('45.5');
    expect(ratioToPercent('0.5')).toBe('50');
    expect(ratioToPercent(null)).toBe('');
  });

  it('S5: accepts ordered ceilings and sends decimal strings', () => {
    const check = checkDraft(draft(['40', '50', '65', '80']));
    expect(check).toEqual({
      ok: true,
      ceilings: { max_refund_ltv: '0.40', max_initial_ltv: '0.50', max_maintenance_ltv: '0.65', max_liquidation_ltv: '0.80' },
    });
  });

  it('SC-MC-02: refuses ceilings out of order', () => {
    expect(checkDraft(draft(['40', '65', '50', '80']))).toEqual({ ok: false, message: ORDERING_MESSAGE });
    expect(checkDraft(draft(['50', '50', '65', '80']))).toEqual({ ok: false, message: ORDERING_MESSAGE });
  });

  it('refuses ceilings outside 0 to 100 and blanks', () => {
    expect(checkDraft(draft(['0', '50', '65', '80']))).toEqual({ ok: false, message: RANGE_MESSAGE });
    expect(checkDraft(draft(['40', '50', '65', '100']))).toEqual({ ok: false, message: RANGE_MESSAGE });
    expect(checkDraft(draft(['', '50', '65', '80']))).toEqual({ ok: false, message: RANGE_MESSAGE });
  });

  it('a closed cell carries no ceilings', () => {
    expect(checkDraft(draft(['', '', '', ''], false))).toEqual({
      ok: true,
      ceilings: { max_refund_ltv: null, max_initial_ltv: null, max_maintenance_ltv: null, max_liquidation_ltv: null },
    });
    expect(checkDraft(draft(['40', '', '', ''], false))).toEqual({ ok: false, message: CLOSED_CELL_MESSAGE });
  });

  it('sees no change when the typed values equal the cell exactly', () => {
    const current = cell('BTC', ['0.4', '0.5', '0.65', '0.8']);
    expect(draftChanged(draftOf(current), current)).toBe(false);
    expect(draftChanged({ ...draftOf(current), percents: { ...draftOf(current).percents, max_initial_ltv: '50.0' } }, current)).toBe(false);
    expect(draftChanged({ ...draftOf(current), percents: { ...draftOf(current).percents, max_initial_ltv: '45' } }, current)).toBe(true);
    expect(draftChanged({ ...draftOf(current), lendingAllowed: false }, current)).toBe(true);
  });

  it('S7: status badge colours, Pending with black text', () => {
    expect(statusBadge('ACTIVE')).toMatchObject({ background: '#27ae60' });
    expect(statusBadge('PENDING_APPROVAL')).toEqual({ background: '#f39c12', color: '#000000', label: 'Pending Approval' });
    expect(statusBadge('APPROVED')).toMatchObject({ background: '#3498db' });
    expect(statusBadge('REJECTED')).toMatchObject({ background: '#e74c3c' });
    expect(statusBadge('SUPERSEDED')).toMatchObject({ background: '#bdc3c7' });
  });

  it('SC-MC-09: exceptions within 30 days of their time limit are Expiring; past it, expired in red', () => {
    expect(exceptionStatus('ACTIVE', '2027-01-10', '2026-12-24').label).toBe('Expiring');
    expect(exceptionStatus('ACTIVE', '2027-06-10', '2026-12-24').label).toBe('Active');
    expect(exceptionStatus('ACTIVE', '2026-12-01', '2026-12-24')).toEqual({ label: 'Exception expired', color: '#e74c3c' });
    expect(exceptionStatus('REVIEW_DUE', null, '2026-12-24').label).toBe('Due for review');
  });

  it('SC-MC-10: tightening green, relaxation orange, superseded grey', () => {
    expect(changeColour('TIGHTENING', 'PROPOSED')).toBe('#27ae60');
    expect(changeColour('RELAXATION', 'PROPOSED')).toBe('#e67e22');
    expect(changeColour('TIGHTENING', 'SUPERSEDED')).toBe('#7f8c8d');
  });

  it('SC-MC-05: the proposer is never the approver', () => {
    expect(isOwnProposal('u-1', 'u-1')).toBe(true);
    expect(isOwnProposal('u-1', 'u-2')).toBe(false);
    expect(isOwnProposal('u-1', null)).toBe(false);
  });
});
