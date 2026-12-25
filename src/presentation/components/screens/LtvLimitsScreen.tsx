'use client';

/**
 * Screen G, LTV Limits & Exceptions (TSE app_collateral_margin_ltv_configuration_screen_spec.md v0.6.1; BFF spec
 * v0.5.3; app_mvp_bff_endpoints.md v0.2.5 sections 2 and 5).
 *
 * The limit table holds the highest Refund, Initial, Maintenance and Liquidation LTV for new and reappraised
 * facilities in each cell. Changes are OP-0507 (L3): propose, a different person approves with a fresh sign-in
 * (step-up, OP-0805) and a passkey signature over the instruction digest (P21), then deploy. A change never alters an
 * existing loan: the book check only shows which loans sit above a limit and are taken up at their next review.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LIMIT_FIELDS,
  type AuditTrail,
  type BookCheck,
  type LimitCell,
  type LimitExceptions,
  type LtvLimits,
  type PendingProposal,
} from '@/application/dtos/ltvLimits';
import type { IPasskeyAuthenticator } from '@/application/ports/IPasskeyAuthenticator';
import { BffError, type IBffClient, type SecurityContext } from '@/application/ports/IBffClient';
import {
  BOOK_CHECK_NOTE,
  FIELD_LABELS,
  LIMITS_NOTE,
  NO_CHANGE_MESSAGE,
  NO_VALUE,
  OWN_PROPOSAL_MESSAGE,
  RATIONALE_MESSAGE,
  REJECTION_MESSAGE,
  cellId,
  cellLabel,
  changeColour,
  checkDraft,
  checkStyle,
  describeChange,
  draftChanged,
  draftOf,
  exceptionStatus,
  formatLtv,
  isOwnProposal,
  keyLabel,
  keyOf,
  levelName,
  statusBadge,
  type CellDraft,
} from '@/application/screens/ltvLimits';

export const SCREEN_ID = 'Screen G';
export const RETURN_PATH = '/margin';

export const ACTIONS = {
  query: 'Query limits, book check, exceptions',
  audit: 'Query audit trail',
  propose: 'Propose limit change',
  approve: 'Approve limit change',
  reject: 'Reject limit change',
  deploy: 'Deploy limit table',
} as const;

export const UNAVAILABLE_MESSAGE = 'LTV limits are unavailable. The Margin Monitor could not be reached.';
export const STAND_IN_SIGNING_MESSAGE =
  'This environment signs approvals with a development stand-in that the browser cannot use. Run the Approval ' +
  'Verifier to approve here.';
export const NO_PASSKEY_SUPPORT = 'This browser cannot use passkeys, so it cannot sign approvals.';

export interface LtvLimitsScreenProps {
  readonly client: IBffClient;
  readonly csrfToken: string;
  readonly passkeys: IPasskeyAuthenticator;
  /** Full-page navigation to the IdP for step-up. */
  readonly navigate: (url: string) => void;
  readonly now?: () => Date;
}

type Notice = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

function messageOf(error: unknown): string {
  if (error instanceof BffError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Request failed';
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="bg-background-secondary border border-border rounded p-4">
      <h2 className="text-sm uppercase tracking-wide text-text-secondary mb-3">{title}</h2>
      {children}
    </section>
  );
}

function Badge({ status }: { status: string }) {
  const badge = statusBadge(status);
  return (
    <span
      data-testid="status-badge"
      className="inline-block rounded px-2 py-0.5 text-xs font-semibold"
      style={{ background: badge.background, color: badge.color }}
    >
      {badge.label}
    </span>
  );
}

function Message({ notice }: { notice: Notice }) {
  if (notice === null) return null;
  return (
    <p role={notice.kind === 'error' ? 'alert' : 'status'} className={notice.kind === 'error' ? 'text-danger' : 'text-primary'}>
      {notice.text}
    </p>
  );
}

export function LtvLimitsScreen({ client, csrfToken, passkeys, navigate, now = () => new Date() }: LtvLimitsScreenProps) {
  const [context, setContext] = useState<SecurityContext | null>(null);
  const [limits, setLimits] = useState<LtvLimits | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [rationale, setRationale] = useState('');
  const [proposeNotice, setProposeNotice] = useState<Notice>(null);
  const [proposalNotice, setProposalNotice] = useState<Record<string, Notice>>({});
  const [rejecting, setRejecting] = useState<Record<string, string>>({});
  const [effectiveDate, setEffectiveDate] = useState(() => now().toISOString().slice(0, 10));
  const [bookCheck, setBookCheck] = useState<BookCheck | null>(null);
  const [bookNotice, setBookNotice] = useState<Notice>(null);
  const [exceptions, setExceptions] = useState<LimitExceptions | null>(null);
  const [audit, setAudit] = useState<AuditTrail | null>(null);
  const [busy, setBusy] = useState(false);

  const permitted = useCallback(
    (action: string) => context?.authorisation.actions.find((a) => a.action === action)?.permitted === true,
    [context],
  );
  const userId = context?.identification.userId ?? null;
  const today = now().toISOString().slice(0, 10);

  useEffect(() => {
    let cancelled = false;
    client
      .getSecurityContext(SCREEN_ID)
      .then((c) => !cancelled && setContext(c))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const [table, found] = await Promise.allSettled([
        client.getLtvLimits({}, controller.signal),
        client.getLimitExceptions([], controller.signal),
      ]);
      if (controller.signal.aborted) return;
      if (table.status === 'fulfilled') {
        setLimits(table.value);
        setUnavailable(false);
      } else if (table.reason instanceof BffError && table.reason.forbidden) {
        setForbidden(true);
      } else if (!(table.reason instanceof BffError && table.reason.unauthenticated)) {
        setUnavailable(true);
      }
      setExceptions(found.status === 'fulfilled' ? found.value : null);
    })();
    return () => controller.abort();
  }, [client, reload]);

  useEffect(() => {
    if (!permitted(ACTIONS.audit)) return;
    const controller = new AbortController();
    client
      .getLimitAuditTrail(controller.signal)
      .then((trail) => !controller.signal.aborted && setAudit(trail))
      .catch(() => undefined);
    return () => controller.abort();
  }, [client, permitted, reload]);

  const cells = useMemo(() => {
    const all = limits?.limitTable.cells ?? [];
    return all.filter((c) =>
      Object.entries(filter).every(([key, value]) => value === '' || (c as unknown as Record<string, string>)[key] === value),
    );
  }, [limits, filter]);

  /** OP-0805: a fresh sign-in, after which the BFF brings the browser back here. */
  const stepUp = useCallback(async () => {
    navigate(await client.startStepUp(csrfToken, RETURN_PATH));
  }, [client, csrfToken, navigate]);

  const needsStepUp = useCallback(
    (error: unknown) => error instanceof BffError && error.stepUpRequired,
    [],
  );

  const setNotice = (proposalId: string, notice: Notice) =>
    setProposalNotice((current) => ({ ...current, [proposalId]: notice }));

  const run = async (proposalId: string, action: () => Promise<string>) => {
    setBusy(true);
    setNotice(proposalId, null);
    try {
      setNotice(proposalId, { kind: 'ok', text: await action() });
      setReload((n) => n + 1);
    } catch (error) {
      if (needsStepUp(error)) {
        await stepUp();
        return;
      }
      setNotice(proposalId, { kind: 'error', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  const approve = (proposal: PendingProposal) =>
    run(proposal.proposalId, async () => {
      const challenge = await client.getApprovalChallenge(csrfToken, proposal.proposalId);
      if (challenge.options === null) throw new Error(STAND_IN_SIGNING_MESSAGE);
      if (!passkeys.available()) throw new Error(NO_PASSKEY_SUPPORT);
      const credential = await passkeys.get(challenge.options);
      const assertion = JSON.stringify({ challenge_id: challenge.challengeId, credential });
      await client.approveLimitChange(csrfToken, proposal.proposalId, assertion);
      return 'Approved. A different person can now deploy it.';
    });

  const reject = (proposal: PendingProposal) => {
    const text = (rejecting[proposal.proposalId] ?? '').trim();
    if (text === '') {
      setNotice(proposal.proposalId, { kind: 'error', text: REJECTION_MESSAGE });
      return;
    }
    return run(proposal.proposalId, async () => {
      await client.rejectLimitChange(csrfToken, proposal.proposalId, text);
      return 'Rejected.';
    });
  };

  const deploy = (proposal: PendingProposal) =>
    run(proposal.proposalId, async () => {
      const result = await client.deployLimitTable(csrfToken, proposal.proposalId, effectiveDate);
      return `Version ${result.version} is in force from ${result.effectiveDate}. Existing loans are unchanged.`;
    });

  const checkBook = async (proposalId: string | null) => {
    setBookNotice(null);
    try {
      setBookCheck(await client.getBookCheck(proposalId, false));
    } catch (error) {
      setBookNotice({ kind: 'error', text: messageOf(error) });
    }
  };

  const edit = (cell: LimitCell) => setDrafts((current) => ({ ...current, [cellId(cell)]: draftOf(cell) }));

  const updateDraft = (id: string, change: Partial<CellDraft>) =>
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...change } }));

  const submit = async () => {
    if (limits === null) return;
    setProposeNotice(null);
    const byId = new Map(limits.limitTable.cells.map((c) => [cellId(c), c]));
    const changed = Object.entries(drafts).filter(([id, d]) => {
      const current = byId.get(id);
      return current === undefined || draftChanged(d, current);
    });
    if (changed.length === 0) return setProposeNotice({ kind: 'error', text: NO_CHANGE_MESSAGE });
    const proposed = [];
    for (const [, draft] of changed) {
      const check = checkDraft(draft);
      if (!check.ok) return setProposeNotice({ kind: 'error', text: `${cellLabel(draft)}: ${check.message}` });
      proposed.push({ ...keyOf(draft), lendingAllowed: draft.lendingAllowed, ceilings: check.ceilings });
    }
    if (rationale.trim() === '') return setProposeNotice({ kind: 'error', text: RATIONALE_MESSAGE });
    setBusy(true);
    try {
      const result = await client.proposeLimitChange(csrfToken, limits.limitTable.version, proposed, rationale.trim());
      setDrafts({});
      setRationale('');
      const warnings = result.validationWarnings.length > 0 ? ` ${result.validationWarnings.join(' ')}` : '';
      setProposeNotice({ kind: 'ok', text: `Proposal ${result.proposalId} is pending approval.${warnings}` });
      setReload((n) => n + 1);
    } catch (error) {
      setProposeNotice({ kind: 'error', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  if (forbidden) {
    return (
      <main className="p-6">
        <h1 className="text-xl font-semibold">LTV Limits &amp; Exceptions</h1>
        <p role="alert">You do not have access to LTV limits.</p>
      </main>
    );
  }

  const table = limits?.limitTable ?? null;
  const reference = limits?.reference ?? null;
  const filters: { key: keyof LimitCell; label: string; values: readonly string[] }[] = reference
    ? [
        { key: 'collateralAsset', label: 'Collateral', values: reference.collateralAssets },
        { key: 'creditRatingBand', label: 'Credit rating', values: reference.creditRatingBands },
        { key: 'operationalGrade', label: 'Operational grade', values: reference.operationalGrades },
        { key: 'marketOutlook', label: 'Market outlook', values: reference.marketOutlooks },
        { key: 'mporBand', label: 'MPoR', values: reference.mporBands.map((b) => b.mporBand) },
      ]
    : [];

  return (
    <main className="p-6 space-y-4">
      <header>
        <h1 className="text-xl font-semibold">LTV Limits &amp; Exceptions</h1>
        <p data-testid="limits-note" className="text-sm text-text-secondary">
          {LIMITS_NOTE}
        </p>
      </header>

      {unavailable ? (
        <p role="alert" className="text-danger">
          {UNAVAILABLE_MESSAGE}{' '}
          <button type="button" className="underline" onClick={() => setReload((n) => n + 1)}>
            Retry
          </button>
        </p>
      ) : null}

      <Panel title="Limit table">
        {table === null ? (
          <p className="text-text-secondary">Loading limits{'\u2026'}</p>
        ) : (
          <>
            <p className="text-sm mb-2">
              Version {table.version} <Badge status={table.status} /> effective {table.effectiveDate ?? NO_VALUE}, rating
              scale {table.ratingScale}, approved by {table.approvedBy ?? NO_VALUE}
            </p>
            <div className="flex flex-wrap gap-3 mb-3">
              {filters.map((f) => (
                <label key={f.key} className="text-sm">
                  {f.label}{' '}
                  <select
                    value={filter[f.key] ?? ''}
                    onChange={(e) => setFilter((current) => ({ ...current, [f.key]: e.target.value }))}
                  >
                    <option value="">All</option>
                    {f.values.map((v) => (
                      <option key={v} value={v}>
                        {keyLabel(v)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <table className="w-full text-sm" data-testid="limit-table">
              <thead>
                <tr>
                  <th className="text-left">Cell</th>
                  <th className="text-left">Lending</th>
                  {LIMIT_FIELDS.map((f) => (
                    <th key={f} className="text-right">
                      {FIELD_LABELS[f]}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {cells.map((c) => (
                  <tr key={cellId(c)}>
                    <td>{cellLabel(c)}</td>
                    <td>{c.lendingAllowed ? 'Open' : 'No lending'}</td>
                    {LIMIT_FIELDS.map((f) => (
                      <td key={f} className="text-right font-mono">
                        {formatLtv(c.ceilings[f])}
                      </td>
                    ))}
                    <td>
                      {permitted(ACTIONS.propose) ? (
                        <button type="button" onClick={() => edit(c)} aria-label={`Change ${cellLabel(c)}`}>
                          Change
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Panel>

      {permitted(ACTIONS.propose) && Object.keys(drafts).length > 0 ? (
        <Panel title="Propose limit change">
          <p className="text-sm text-text-secondary mb-2">
            Enter ceilings as percentages. For each cell, Refund &lt; Initial &lt; Maintenance &lt; Liquidation.
          </p>
          {Object.entries(drafts).map(([id, draft]) => (
            <fieldset key={id} className="border border-border rounded p-2 mb-2" aria-label={`Draft ${cellLabel(draft)}`}>
              <legend className="text-sm">{cellLabel(draft)}</legend>
              <label className="text-sm mr-3">
                <input
                  type="checkbox"
                  checked={!draft.lendingAllowed}
                  onChange={(e) =>
                    updateDraft(id, {
                      lendingAllowed: !e.target.checked,
                      percents: e.target.checked
                        ? { max_refund_ltv: '', max_initial_ltv: '', max_maintenance_ltv: '', max_liquidation_ltv: '' }
                        : draft.percents,
                    })
                  }
                />{' '}
                No lending
              </label>
              {LIMIT_FIELDS.map((f) => (
                <label key={f} className="text-sm mr-3">
                  {FIELD_LABELS[f]}{' '}
                  <input
                    className="w-20 font-mono"
                    inputMode="decimal"
                    disabled={!draft.lendingAllowed}
                    value={draft.percents[f]}
                    onChange={(e) => updateDraft(id, { percents: { ...draft.percents, [f]: e.target.value } })}
                  />
                  %
                </label>
              ))}
              <button
                type="button"
                onClick={() =>
                  setDrafts((current) => {
                    const next = { ...current };
                    delete next[id];
                    return next;
                  })
                }
              >
                Remove
              </button>
            </fieldset>
          ))}
          <label className="block text-sm">
            Rationale
            <textarea className="block w-full" value={rationale} onChange={(e) => setRationale(e.target.value)} />
          </label>
          <button type="button" disabled={busy} onClick={submit}>
            Submit for approval
          </button>
          <Message notice={proposeNotice} />
        </Panel>
      ) : (
        <Message notice={proposeNotice} />
      )}

      <Panel title="Pending proposals">
        {limits === null || limits.pendingProposals.length === 0 ? (
          <p className="text-text-secondary">No proposals waiting.</p>
        ) : (
          <ul className="space-y-3">
            {limits.pendingProposals.map((p) => {
              const own = isOwnProposal(p.proposedBy, userId);
              const pending = p.status === 'PENDING_APPROVAL';
              return (
                <li key={p.proposalId} className="border border-border rounded p-3" aria-label={`Proposal ${p.proposalId}`}>
                  <p className="text-sm">
                    {p.proposalId} <Badge status={p.status} /> proposed by {p.proposedBy} at {p.proposedAt}, on version{' '}
                    {p.baseVersion}
                  </p>
                  <p className="text-sm">{p.summary}</p>
                  <ul className="text-sm">
                    {p.changes.map((c, i) => (
                      <li key={i} style={{ color: changeColour(c.direction, '') }}>
                        {cellLabel(c)}: {describeChange(c)}
                      </li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap gap-2 mt-2 items-center">
                    <button type="button" onClick={() => checkBook(p.proposalId)}>
                      Check book
                    </button>
                    {pending && permitted(ACTIONS.approve) ? (
                      <>
                        <button type="button" disabled={own || busy} onClick={() => approve(p)}>
                          Approve with passkey
                        </button>
                        <input
                          aria-label={`Rejection rationale for ${p.proposalId}`}
                          placeholder="Rejection rationale"
                          disabled={own}
                          value={rejecting[p.proposalId] ?? ''}
                          onChange={(e) => setRejecting((current) => ({ ...current, [p.proposalId]: e.target.value }))}
                        />
                        <button type="button" disabled={own || busy} onClick={() => reject(p)}>
                          Reject
                        </button>
                        {own ? <span className="text-sm text-text-secondary">{OWN_PROPOSAL_MESSAGE}</span> : null}
                      </>
                    ) : null}
                    {p.status === 'APPROVED' && permitted(ACTIONS.deploy) ? (
                      <>
                        <label className="text-sm">
                          Effective date{' '}
                          <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
                        </label>
                        <button type="button" disabled={busy} onClick={() => deploy(p)}>
                          Deploy
                        </button>
                      </>
                    ) : null}
                  </div>
                  <Message notice={proposalNotice[p.proposalId] ?? null} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Book check">
        <p data-testid="book-check-note" className="text-sm text-text-secondary">
          {BOOK_CHECK_NOTE}
        </p>
        <button type="button" onClick={() => checkBook(null)}>
          Check book against limits in force
        </button>
        <Message notice={bookNotice} />
        {bookCheck ? (
          <div data-testid="book-check">
            <p className="text-sm">
              Against {bookCheck.proposalId ? `proposal ${bookCheck.proposalId}` : `version ${bookCheck.checkedAgainstVersion}`}
              : {bookCheck.loansChecked} loans checked, {bookCheck.aboveLimitFlaggedCount} above a limit and flagged for
              review, {bookCheck.aboveLimitWithExceptionCount} above a limit with an exception,{' '}
              {bookCheck.loansWithoutAppraisal} without an appraisal record.
            </p>
            <ul className="text-sm">
              {bookCheck.loans.map((loan) => {
                const style = checkStyle(loan.status);
                return (
                  <li key={loan.loanId} style={{ color: style.color }} data-status={loan.status}>
                    {loan.loanId}: {style.label}
                    {loan.fields
                      .filter((f) => f.aboveLimit)
                      .map((f) => ` \u00b7 ${levelName(f.fieldName)} ${formatLtv(f.loanValue)} > ${formatLtv(f.limitValue)}`)
                      .join('')}
                    {loan.nextReviewDate ? ` \u00b7 next review ${loan.nextReviewDate}` : ''}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Panel>

      <Panel title="Exceptions">
        {exceptions === null ? (
          <p className="text-text-secondary">Exceptions unavailable</p>
        ) : exceptions.exceptions.length === 0 ? (
          <p className="text-text-secondary">No exceptions.</p>
        ) : (
          <table className="w-full text-sm" data-testid="exceptions">
            <thead>
              <tr>
                <th className="text-left">Loan</th>
                <th className="text-left">Level</th>
                <th className="text-right">Loan / limit</th>
                <th className="text-left">Committee</th>
                <th className="text-left">Rationale</th>
                <th className="text-left">Review</th>
                <th className="text-left">Time limit</th>
                <th className="text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {exceptions.exceptions.map((e) => {
                const status = exceptionStatus(e.status, e.timeLimit, today);
                return (
                  <tr key={e.exceptionId}>
                    <td>{e.loanId}</td>
                    <td>{levelName(e.fieldName)}</td>
                    <td className="text-right font-mono">
                      {formatLtv(e.loanValue)} / {formatLtv(e.limitValue)}
                    </td>
                    <td>{e.committee}</td>
                    <td>{e.rationale}</td>
                    <td>{e.reviewDate}</td>
                    <td>{e.timeLimit ?? NO_VALUE}</td>
                    <td style={{ color: status.color }}>{status.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Panel>

      {permitted(ACTIONS.audit) ? (
        <Panel title="Audit trail">
          {audit === null ? (
            <p className="text-text-secondary">Audit trail unavailable</p>
          ) : (
            <ul className="text-sm" data-testid="audit-trail">
              {audit.entries.map((entry) => (
                <li key={entry.entryId}>
                  {entry.timestamp} {entry.action} by {entry.actor}
                  {entry.proposalId ? ` (${entry.proposalId})` : ''}
                  {entry.rationale ? `: ${entry.rationale}` : ''}
                  <ul>
                    {entry.changes.map((c, i) => (
                      <li key={i} style={{ color: changeColour(c.direction, entry.action) }}>
                        {cellLabel(c)}: {describeChange(c)}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {permitted(ACTIONS.approve) ? (
        <ApproverPasskeys client={client} csrfToken={csrfToken} passkeys={passkeys} onStepUp={stepUp} />
      ) : null}
    </main>
  );
}

/**
 * Approver passkeys (OP-0805): register your own passkey (it starts PENDING), and activate another approver's pending
 * passkey with your own active one. Nobody activates their own.
 */
function ApproverPasskeys({
  client,
  csrfToken,
  passkeys,
  onStepUp,
}: {
  client: IBffClient;
  csrfToken: string;
  passkeys: IPasskeyAuthenticator;
  onStepUp: () => Promise<void>;
}) {
  const [notice, setNotice] = useState<Notice>(null);
  const [entryId, setEntryId] = useState('');
  const [subject, setSubject] = useState('');

  const act = async (action: () => Promise<string>) => {
    setNotice(null);
    try {
      if (!passkeys.available()) throw new Error(NO_PASSKEY_SUPPORT);
      setNotice({ kind: 'ok', text: await action() });
    } catch (error) {
      if (error instanceof BffError && error.stepUpRequired) return onStepUp();
      setNotice({ kind: 'error', text: messageOf(error) });
    }
  };

  const register = () =>
    act(async () => {
      const options = await client.getPasskeyRegistrationOptions(csrfToken);
      const credential = await passkeys.create(options.options);
      const entry = await client.registerPasskey(csrfToken, options.registrationId, credential);
      return `Passkey ${entry.entryId} registered, status ${entry.status}. Another approver must activate it.`;
    });

  const activate = () =>
    act(async () => {
      if (entryId.trim() === '' || subject.trim() === '') throw new Error('Enter the passkey entry and its owner');
      const challenge = await client.getPasskeyActivationChallenge(csrfToken, entryId.trim(), subject.trim());
      const assertion = await passkeys.get(challenge.options);
      const entry = await client.activatePasskey(csrfToken, entryId.trim(), challenge.challengeId, assertion);
      return `Passkey ${entry.entryId} for ${entry.userId} is ${entry.status}.`;
    });

  return (
    <Panel title="Approver passkeys">
      <p className="text-sm text-text-secondary">
        Approvals are signed with a passkey. Register yours here; another approver then activates it with theirs.
      </p>
      <button type="button" onClick={register}>
        Register my passkey
      </button>
      <div className="flex flex-wrap gap-2 mt-2 items-center">
        <input aria-label="Passkey entry" placeholder="Entry ID" value={entryId} onChange={(e) => setEntryId(e.target.value)} />
        <input aria-label="Passkey owner" placeholder="Owner user ID" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <button type="button" onClick={activate}>
          Activate with my passkey
        </button>
      </div>
      <Message notice={notice} />
    </Panel>
  );
}
