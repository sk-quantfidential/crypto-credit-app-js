/** A controllable ILtvLimitsClient for the Screen G tests, and stubs for clients that never call it. */

import type {
  ApprovalChallenge,
  AuditTrail,
  BookCheck,
  LimitCell,
  LimitCellProposal,
  LimitExceptions,
  LtvLimits,
} from '@/application/dtos/ltvLimits';
import { BffError, type ILtvLimitsClient } from '@/application/ports/IBffClient';

const notUsed = async (): Promise<never> => {
  throw new Error('not used');
};

export function unusedLtvLimitsClient(): ILtvLimitsClient {
  return {
    getLtvLimits: notUsed,
    proposeLimitChange: notUsed,
    getApprovalChallenge: notUsed,
    approveLimitChange: notUsed,
    rejectLimitChange: notUsed,
    deployLimitTable: notUsed,
    getBookCheck: notUsed,
    getLimitExceptions: notUsed,
    getLimitAuditTrail: notUsed,
    startStepUp: notUsed,
    getPasskeyRegistrationOptions: notUsed,
    registerPasskey: notUsed,
    getPasskeyActivationChallenge: notUsed,
    activatePasskey: notUsed,
  };
}

const KEY = {
  creditRatingBand: 'AAA_TO_A',
  operationalGrade: 'STRONG',
  marketOutlook: 'NORMAL',
  mporBand: 'LE_24H',
};

export function cell(asset: string, ceilings: [string, string, string, string] | null): LimitCell {
  const [refund, initial, maintenance, liquidation] = ceilings ?? [null, null, null, null];
  return {
    collateralAsset: asset,
    ...KEY,
    lendingAllowed: ceilings !== null,
    ceilings: {
      max_refund_ltv: refund,
      max_initial_ltv: initial,
      max_maintenance_ltv: maintenance,
      max_liquidation_ltv: liquidation,
    },
  };
}

export function limits(proposedBy = 'u-proposer', status = 'PENDING_APPROVAL'): LtvLimits {
  return {
    limitTable: {
      version: 3,
      status: 'ACTIVE',
      effectiveDate: '2026-12-01',
      ratingScale: 'S&P',
      proposedBy: 'u-proposer',
      approvedBy: 'u-approver',
      approvalDate: '2026-11-30T10:00:00Z',
      rationale: 'Initial limits',
      cells: [cell('BTC', ['0.4', '0.5', '0.65', '0.8']), cell('SOL', null)],
    },
    pendingProposals: [
      {
        proposalId: 'LP-1',
        baseVersion: 3,
        status,
        proposedBy,
        proposedAt: '2026-12-24T09:00:00Z',
        summary: '1 cell changed',
        changes: [
          {
            collateralAsset: 'BTC',
            ...KEY,
            fieldName: 'max_initial_ltv',
            oldValue: '0.5',
            newValue: '0.45',
            direction: 'TIGHTENING',
          },
        ],
      },
    ],
    reference: {
      collateralAssets: ['BTC', 'SOL'],
      creditRatingBands: ['AAA_TO_A'],
      operationalGrades: ['STRONG'],
      marketOutlooks: ['NORMAL'],
      mporBands: [{ mporBand: 'LE_24H', maxHours: 24 }],
    },
  };
}

export const BOOK: BookCheck = {
  checkedAgainstVersion: 3,
  proposalId: 'LP-1',
  checkedAt: '2026-12-24T10:00:00Z',
  loansChecked: 2,
  loansWithoutAppraisal: 0,
  aboveLimitFlaggedCount: 1,
  aboveLimitWithExceptionCount: 0,
  loans: [
    {
      loanId: 'LOAN-001',
      appraisalId: 'APP-1',
      cell: { collateralAsset: 'BTC', ...KEY },
      status: 'ABOVE_LIMIT_FLAGGED',
      fields: [{ fieldName: 'initial_ltv', loanValue: '0.48', limitValue: '0.45', aboveLimit: true }],
      nextReviewDate: '2027-01-15',
      exceptionIds: [],
    },
  ],
};

export const EXCEPTIONS: LimitExceptions = {
  exceptions: [
    {
      exceptionId: 'EX-1',
      loanId: 'LOAN-002',
      appraisalId: 'APP-2',
      cell: { collateralAsset: 'BTC', ...KEY },
      limitVersion: 3,
      fieldName: 'initial_ltv',
      loanValue: '0.55',
      limitValue: '0.5',
      committee: 'Credit Committee',
      signedOffAt: '2026-12-01T10:00:00Z',
      rationale: 'Strong sponsor',
      impact: 'Higher margin call risk',
      timeLimit: '2027-01-10',
      reviewDate: '2027-01-05',
      status: 'ACTIVE',
    },
  ],
  totalCount: 1,
  nextPageToken: null,
};

export const AUDIT: AuditTrail = {
  entries: [
    {
      entryId: 'A-1',
      timestamp: '2026-12-24T09:00:00Z',
      action: 'PROPOSED',
      proposalId: 'LP-1',
      version: null,
      changes: limits().pendingProposals[0].changes,
      actor: 'u-proposer',
      rationale: 'Tighten BTC',
    },
  ],
  totalCount: 1,
  nextPageToken: null,
};

export const CHALLENGE: ApprovalChallenge = {
  proposalId: 'LP-1',
  digest: 'd'.repeat(64),
  challengeId: 'CH-1',
  expiresAt: '2026-12-24T10:05:00Z',
  options: { challenge: 'Y2hhbGxlbmdl', rpId: 'localhost', userVerification: 'required' },
};

export interface FakeLtvLimitsClient extends ILtvLimitsClient {
  calls: string[];
  proposals: { baseVersion: number; cells: readonly LimitCellProposal[]; rationale: string }[];
  approvals: { proposalId: string; assertion: string }[];
  limits: LtvLimits;
  challenge: ApprovalChallenge | BffError;
}

export function fakeLtvLimitsClient(initial: LtvLimits = limits()): FakeLtvLimitsClient {
  const fake: FakeLtvLimitsClient = {
    calls: [],
    proposals: [],
    approvals: [],
    limits: initial,
    challenge: CHALLENGE,
    getLtvLimits: async () => {
      fake.calls.push('limits');
      return fake.limits;
    },
    proposeLimitChange: async (csrf, baseVersion, cells, rationale) => {
      fake.calls.push(`propose:${csrf}`);
      fake.proposals.push({ baseVersion, cells, rationale });
      return { proposalId: 'LP-2', status: 'PENDING_APPROVAL', proposedAt: '2026-12-24T11:00:00Z', validationWarnings: [] };
    },
    getApprovalChallenge: async (_csrf, proposalId) => {
      fake.calls.push(`challenge:${proposalId}`);
      if (fake.challenge instanceof BffError) throw fake.challenge;
      return fake.challenge;
    },
    approveLimitChange: async (_csrf, proposalId, assertion) => {
      fake.calls.push(`approve:${proposalId}`);
      fake.approvals.push({ proposalId, assertion });
    },
    rejectLimitChange: async (_csrf, proposalId, rationale) => {
      fake.calls.push(`reject:${proposalId}:${rationale}`);
    },
    deployLimitTable: async (_csrf, proposalId, effectiveDate) => {
      fake.calls.push(`deploy:${proposalId}:${effectiveDate}`);
      return { version: 4, status: 'ACTIVE', effectiveDate, supersededVersion: 3 };
    },
    getBookCheck: async (proposalId) => {
      fake.calls.push(`book-check:${proposalId ?? 'active'}`);
      return BOOK;
    },
    getLimitExceptions: async () => {
      fake.calls.push('exceptions');
      return EXCEPTIONS;
    },
    getLimitAuditTrail: async () => {
      fake.calls.push('audit');
      return AUDIT;
    },
    startStepUp: async (_csrf, returnTo) => {
      fake.calls.push(`step-up:${returnTo}`);
      return 'https://idp.example/auth?prompt=login';
    },
    getPasskeyRegistrationOptions: async () => {
      fake.calls.push('passkey-options');
      return { registrationId: 'REG-1', options: { challenge: 'abc' } };
    },
    registerPasskey: async (_csrf, registrationId) => {
      fake.calls.push(`register:${registrationId}`);
      return { entryId: 'AE-1', userId: 'u-me', operations: ['OP-0507'], status: 'PENDING', activatedBy: null };
    },
    getPasskeyActivationChallenge: async (_csrf, entryId, subject) => {
      fake.calls.push(`activation-challenge:${entryId}:${subject}`);
      return { challengeId: 'CH-A', options: { challenge: 'xyz' } };
    },
    activatePasskey: async (_csrf, entryId, challengeId) => {
      fake.calls.push(`activate:${entryId}:${challengeId}`);
      return { entryId, userId: 'u-other', operations: ['OP-0507'], status: 'ACTIVE', activatedBy: 'u-me' };
    },
  };
  return fake;
}
