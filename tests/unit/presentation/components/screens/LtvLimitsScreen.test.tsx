/**
 * Screen G scenarios (TSE app_collateral_margin_ltv_configuration_screen_spec.md v0.6.1 S6): SC-MC-01, 02, 03, 05,
 * 06, 07, 08, 09, 10, 11 and the unavailable message; approval with step-up and a passkey (BFF spec v0.5.3).
 */

import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, jest } from '@jest/globals';
import type { IPasskeyAuthenticator } from '@/application/ports/IPasskeyAuthenticator';
import type { IBffClient, SecurityContext } from '@/application/ports/IBffClient';
import { BffError } from '@/application/ports/IBffClient';
import {
  BOOK_CHECK_NOTE,
  LIMITS_NOTE,
  ORDERING_MESSAGE,
  OWN_PROPOSAL_MESSAGE,
  RATIONALE_MESSAGE,
  REJECTION_MESSAGE,
} from '@/application/screens/ltvLimits';
import { ACTIONS, LtvLimitsScreen, STAND_IN_SIGNING_MESSAGE, UNAVAILABLE_MESSAGE } from '@/presentation/components/screens/LtvLimitsScreen';
import { fakeLtvLimitsClient, limits, type FakeLtvLimitsClient } from './fakeLtvLimitsClient';
import { fakeScreenClient } from './fakeScreenClient';

const ALL = Object.values(ACTIONS);

function context(userId: string, permitted: readonly string[]): SecurityContext {
  return {
    identification: {
      userDisplayName: 'User',
      userId,
      identityProvider: 'Keycloak (Dev)',
      authMethods: ['pwd'],
      sessionStartedAt: '2026-12-24T09:00:00Z',
      sessionExpiresAt: '2026-12-24T09:15:00Z',
      stepUpActive: false,
      stepUpExpiresAt: null,
    },
    authorisation: {
      roles: [],
      policyBundleVersion: 'role-based',
      actions: ALL.map((action) => ({
        action,
        psasOp: 'OP-0507',
        permitted: permitted.includes(action),
        highConsequence: false,
        requiresStepUp: false,
        requiresP21Approval: false,
      })),
      permissionsAvailable: true,
    },
    communication: {
      clientTlsVersion: 'TLSv1.3',
      serverCertSubject: 'CN=app',
      serverCertIssuer: 'CN=Dev CA',
      serverCertNotAfter: null,
      serverCertFingerprintPrefix: 'ab12cd34',
      serviceMtlsStatus: 'ALL_MTLS',
    },
    runtime: {
      environment: 'DEVELOPMENT',
      environmentDataRule: 'Synthetic data only',
      appBuildVersion: 'dev',
      bffBuildVersion: '0.1.0',
      buildSignatureVerified: false,
      hostingRegion: 'local',
      standIns: [],
    },
  } as SecurityContext;
}

function passkeys(): IPasskeyAuthenticator & { get: jest.Mock } {
  return {
    available: () => true,
    create: jest.fn(async () => ({ id: 'new-cred' })),
    get: jest.fn(async () => ({ id: 'cred-1', response: { signature: 'sig' } })),
  } as unknown as IPasskeyAuthenticator & { get: jest.Mock };
}

function show({
  userId = 'u-approver',
  permitted = ALL,
  ltv = fakeLtvLimitsClient(),
  keys = passkeys(),
}: { userId?: string; permitted?: readonly string[]; ltv?: FakeLtvLimitsClient; keys?: ReturnType<typeof passkeys> } = {}) {
  const navigate = jest.fn();
  const client: IBffClient = { ...fakeScreenClient(), ...ltv, getSecurityContext: async () => context(userId, permitted) };
  render(<LtvLimitsScreen client={client} csrfToken="csrf-1" passkeys={keys} navigate={navigate} now={() => new Date('2026-12-24T10:00:00Z')} />);
  return { ltv, navigate, keys };
}

describe('Screen G, LTV Limits & Exceptions', () => {
  it('SC-MC-01: shows the limit table to one decimal place with the persistent note', async () => {
    show();
    const table = await screen.findByTestId('limit-table');
    expect(table).toHaveTextContent('BTC, AAA to A, Strong, Normal, MPoR ≤ 24h');
    expect(table).toHaveTextContent('40.0%');
    expect(table).toHaveTextContent('65.0%');
    expect(table).toHaveTextContent('No lending');
    expect(screen.getByTestId('limits-note')).toHaveTextContent(LIMITS_NOTE);
  });

  it('SC-MC-02 and SC-MC-11: refuses out-of-order ceilings and a missing rationale before sending', async () => {
    const { ltv } = show();
    fireEvent.click(await screen.findByLabelText('Change BTC, AAA to A, Strong, Normal, MPoR ≤ 24h'));
    const draft = screen.getByRole('group', { name: /Draft BTC/ });
    fireEvent.change(within(draft).getByLabelText(/Max Initial LTV/), { target: { value: '70' } });
    fireEvent.click(screen.getByText('Submit for approval'));
    expect(await screen.findByRole('alert')).toHaveTextContent(ORDERING_MESSAGE);
    fireEvent.change(within(draft).getByLabelText(/Max Initial LTV/), { target: { value: '45' } });
    fireEvent.click(screen.getByText('Submit for approval'));
    expect(await screen.findByRole('alert')).toHaveTextContent(RATIONALE_MESSAGE);
    expect(ltv.proposals).toHaveLength(0);
  });

  it('SC-MC-03: submits a proposal with decimal strings on the base version', async () => {
    const { ltv } = show();
    fireEvent.click(await screen.findByLabelText('Change BTC, AAA to A, Strong, Normal, MPoR ≤ 24h'));
    const draft = screen.getByRole('group', { name: /Draft BTC/ });
    fireEvent.change(within(draft).getByLabelText(/Max Initial LTV/), { target: { value: '45' } });
    fireEvent.change(screen.getByLabelText('Rationale'), { target: { value: 'Tighten BTC' } });
    fireEvent.click(screen.getByText('Submit for approval'));
    expect(await screen.findByRole('status')).toHaveTextContent('Proposal LP-2 is pending approval.');
    expect(ltv.proposals[0]).toMatchObject({ baseVersion: 3, rationale: 'Tighten BTC' });
    expect(ltv.proposals[0].cells[0].ceilings).toEqual({
      max_refund_ltv: '0.40',
      max_initial_ltv: '0.45',
      max_maintenance_ltv: '0.65',
      max_liquidation_ltv: '0.80',
    });
  });

  it('SC-MC-05: the proposer cannot approve or reject their own proposal', async () => {
    show({ userId: 'u-proposer' });
    const proposal = await screen.findByRole('listitem', { name: 'Proposal LP-1' });
    expect(within(proposal).getByText('Approve with passkey')).toBeDisabled();
    expect(within(proposal).getByText('Reject')).toBeDisabled();
    expect(within(proposal).getByText(OWN_PROPOSAL_MESSAGE)).toBeInTheDocument();
  });

  it('approves by signing the challenge with a passkey', async () => {
    const { ltv, keys } = show();
    const proposal = await screen.findByRole('listitem', { name: 'Proposal LP-1' });
    expect(within(proposal).getByTestId('status-badge')).toHaveStyle({ background: '#f39c12', color: '#000000' });
    fireEvent.click(within(proposal).getByText('Approve with passkey'));
    await waitFor(() => expect(ltv.approvals).toHaveLength(1));
    expect(keys.get).toHaveBeenCalledWith(expect.objectContaining({ userVerification: 'required' }));
    expect(JSON.parse(ltv.approvals[0].assertion)).toEqual({
      challenge_id: 'CH-1',
      credential: { id: 'cred-1', response: { signature: 'sig' } },
    });
  });

  it('sends the user to sign in again when the BFF asks for step-up', async () => {
    const ltv = fakeLtvLimitsClient();
    ltv.challenge = new BffError(403, 'STEP_UP_REQUIRED', 'Sign in again', 'c-1', false);
    const { navigate, keys } = show({ ltv });
    fireEvent.click(await screen.findByText('Approve with passkey'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://idp.example/auth?prompt=login'));
    expect(ltv.calls).toContain('step-up:/margin');
    expect(keys.get).not.toHaveBeenCalled();
  });

  it('says so when the environment signs with the development stand-in', async () => {
    const ltv = fakeLtvLimitsClient();
    ltv.challenge = { ...ltv.challenge, options: null } as typeof ltv.challenge;
    show({ ltv });
    fireEvent.click(await screen.findByText('Approve with passkey'));
    expect(await screen.findByRole('alert')).toHaveTextContent(STAND_IN_SIGNING_MESSAGE);
    expect(ltv.approvals).toHaveLength(0);
  });

  it('SC-MC-06: rejection needs a rationale', async () => {
    const { ltv } = show();
    fireEvent.click(await screen.findByText('Reject'));
    expect(await screen.findByRole('alert')).toHaveTextContent(REJECTION_MESSAGE);
    fireEvent.change(screen.getByLabelText('Rejection rationale for LP-1'), { target: { value: 'Too tight' } });
    fireEvent.click(screen.getByText('Reject'));
    await waitFor(() => expect(ltv.calls).toContain('reject:LP-1:Too tight'));
  });

  it('SC-MC-07: deploys an approved proposal on an effective date; existing loans are unchanged', async () => {
    const { ltv } = show({ ltv: fakeLtvLimitsClient(limits('u-proposer', 'APPROVED')) });
    fireEvent.click(await screen.findByText('Deploy'));
    expect(await screen.findByRole('status')).toHaveTextContent('Version 4 is in force from 2026-12-24. Existing loans are unchanged.');
    expect(ltv.calls).toContain('deploy:LP-1:2026-12-24');
  });

  it('SC-MC-08: the book check flags loans above a limit in amber, with the note', async () => {
    show();
    fireEvent.click(await screen.findByText('Check book'));
    const book = await screen.findByTestId('book-check');
    expect(book).toHaveTextContent('1 above a limit and flagged for review');
    const loan = within(book).getByText(/LOAN-001/);
    expect(loan).toHaveStyle({ color: '#f39c12' });
    expect(loan).toHaveTextContent('Initial 48.0% > 45.0%');
    expect(screen.getByTestId('book-check-note')).toHaveTextContent(BOOK_CHECK_NOTE);
  });

  it('SC-MC-09: exceptions near their time limit show as Expiring', async () => {
    show();
    const exceptions = await screen.findByTestId('exceptions');
    expect(exceptions).toHaveTextContent('Credit Committee');
    expect(within(exceptions).getByText('Expiring')).toHaveStyle({ color: '#f39c12' });
  });

  it('SC-MC-10: the audit trail shows colour-coded changes only with audit access', async () => {
    show();
    const trail = await screen.findByTestId('audit-trail');
    expect(within(trail).getByText(/Initial: 50.0% → 45.0%/)).toHaveStyle({ color: '#27ae60' });
  });

  it('hides commands and the audit trail from a read-only user', async () => {
    const { ltv } = show({ permitted: [ACTIONS.query] });
    await screen.findByTestId('limit-table');
    expect(screen.queryByText('Change')).not.toBeInTheDocument();
    expect(screen.queryByText('Approve with passkey')).not.toBeInTheDocument();
    expect(screen.queryByText('Approver passkeys')).not.toBeInTheDocument();
    expect(screen.queryByTestId('audit-trail')).not.toBeInTheDocument();
    expect(ltv.calls).not.toContain('audit');
  });

  it('says when the Margin Monitor is unavailable', async () => {
    const ltv = fakeLtvLimitsClient();
    ltv.getLtvLimits = async () => {
      throw new BffError(503, 'DEPENDENCY_UNAVAILABLE', 'down', 'c-1', true);
    };
    show({ ltv });
    expect(await screen.findByText(UNAVAILABLE_MESSAGE, { exact: false })).toBeInTheDocument();
  });

  it('registers a passkey, which starts pending', async () => {
    const { ltv, keys } = show();
    fireEvent.click(await screen.findByText('Register my passkey'));
    expect(await screen.findByText(/Passkey AE-1 registered, status PENDING/)).toBeInTheDocument();
    expect(keys.create).toHaveBeenCalledWith({ challenge: 'abc' });
    expect(ltv.calls).toContain('register:REG-1');
  });
});
