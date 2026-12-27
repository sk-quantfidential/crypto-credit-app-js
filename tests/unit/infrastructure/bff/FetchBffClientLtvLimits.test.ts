import { describe, expect, it, jest } from '@jest/globals';
import { BffError } from '@/application/ports/IBffClient';
import { FetchBffClient } from '@/infrastructure/bff/FetchBffClient';

function respond(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
  } as unknown as Response;
}

const KEY = {
  collateral_asset: 'BTC',
  credit_rating_band: 'AAA_TO_A',
  operational_grade: 'STRONG',
  market_outlook: 'NORMAL',
  mpor_band: 'LE_24H',
};

function client(body: unknown, status = 200) {
  const fetch = jest.fn(async (_url: string, _init?: RequestInit) => respond(status, body));
  return { fetch, client: new FetchBffClient({ fetch }) };
}

const sent = (fetch: jest.Mock<(url: string, init?: RequestInit) => Promise<Response>>, call = 0) => {
  const init = fetch.mock.calls[call][1] as RequestInit;
  return { url: fetch.mock.calls[call][0], init, body: JSON.parse(String(init.body)) as Record<string, unknown> };
};

describe('FetchBffClient, Screen G', () => {
  it('reads the limit table with LTVs kept as decimal strings', async () => {
    const { fetch, client: bff } = client({
      limit_table: {
        version: 3,
        status: 'ACTIVE',
        effective_date: '2026-12-01',
        rating_scale: 'S&P',
        proposed_by: 'u-1',
        approved_by: 'u-2',
        approval_date: null,
        rationale: 'r',
        cells: [
          { ...KEY, lending_allowed: true, max_refund_ltv: '0.4', max_initial_ltv: '0.5', max_maintenance_ltv: '0.65', max_liquidation_ltv: '0.8' },
        ],
      },
      pending_proposals: [],
      reference: { collateral_assets: ['BTC'], credit_rating_bands: [], operational_grades: [], market_outlooks: [], mpor_bands: [{ mpor_band: 'LE_24H', max_hours: 24 }] },
    });
    const limits = await bff.getLtvLimits({ collateralAsset: 'BTC' });
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/margin/ltv-limits?collateral_asset=BTC');
    expect(limits.limitTable.cells[0]).toEqual({
      collateralAsset: 'BTC',
      creditRatingBand: 'AAA_TO_A',
      operationalGrade: 'STRONG',
      marketOutlook: 'NORMAL',
      mporBand: 'LE_24H',
      lendingAllowed: true,
      ceilings: { max_refund_ltv: '0.4', max_initial_ltv: '0.5', max_maintenance_ltv: '0.65', max_liquidation_ltv: '0.8' },
    });
    expect(limits.reference.mporBands).toEqual([{ mporBand: 'LE_24H', maxHours: 24 }]);
  });

  it('proposes with CSRF and decimal strings, sending no ceilings for a closed cell', async () => {
    const { fetch, client: bff } = client({ proposal_id: 'LP-2', status: 'PENDING_APPROVAL', proposed_at: 't', validation_warnings: [] });
    await bff.proposeLimitChange(
      'csrf-1',
      3,
      [
        {
          collateralAsset: 'BTC',
          creditRatingBand: 'AAA_TO_A',
          operationalGrade: 'STRONG',
          marketOutlook: 'NORMAL',
          mporBand: 'LE_24H',
          lendingAllowed: false,
          ceilings: { max_refund_ltv: null, max_initial_ltv: null, max_maintenance_ltv: null, max_liquidation_ltv: null },
        },
      ],
      'Close BTC',
    );
    const { url, init, body } = sent(fetch);
    expect(url).toBe('/api/v1/margin/limit-proposals');
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('csrf-1');
    expect(body).toEqual({ base_version: 3, rationale: 'Close BTC', cells: [{ ...KEY, lending_allowed: false }] });
  });

  it('asks for an approval challenge and sends the assertion text', async () => {
    const { fetch, client: bff } = client({ proposal_id: 'LP-1', digest: 'd', challenge_id: 'CH-1', expires_at: null, options: { challenge: 'x' } });
    const challenge = await bff.getApprovalChallenge('csrf-1', 'LP-1');
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/margin/limit-proposals/LP-1/approval-challenge');
    expect(challenge).toEqual({ proposalId: 'LP-1', digest: 'd', challengeId: 'CH-1', expiresAt: null, options: { challenge: 'x' } });
    await bff.approveLimitChange('csrf-1', 'LP-1', '{"challenge_id":"CH-1"}');
    expect(sent(fetch, 1)).toMatchObject({
      url: '/api/v1/margin/limit-proposals/LP-1/approve',
      body: { approval_assertion: '{"challenge_id":"CH-1"}' },
    });
  });

  it('maps STEP_UP_REQUIRED to a BffError the screen can act on', async () => {
    const { client: bff } = client({ error: 'STEP_UP_REQUIRED', message: 'Sign in again' }, 403);
    const error = await bff.getApprovalChallenge('csrf-1', 'LP-1').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BffError);
    expect((error as BffError).stepUpRequired).toBe(true);
  });

  it('starts step-up with a return path', async () => {
    const { fetch, client: bff } = client({ authorization_url: 'https://idp/auth' });
    await expect(bff.startStepUp('csrf-1', '/margin')).resolves.toBe('https://idp/auth');
    expect(sent(fetch)).toMatchObject({ url: '/api/v1/auth/step-up', body: { return_to: '/margin' } });
  });

  it('reads book check, exceptions and repeats status filters', async () => {
    const { fetch, client: bff } = client({ exceptions: [], total_count: 0, next_page_token: null });
    await bff.getLimitExceptions(['ACTIVE', 'EXPIRING']);
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/margin/limit-exceptions?status=ACTIVE&status=EXPIRING');
    const book = client({
      checked_against_version: 3,
      proposal_id: 'LP-1',
      checked_at: 't',
      existing_loans_changed: false,
      loans_checked: 1,
      loans_without_appraisal: 0,
      above_limit_flagged_count: 1,
      above_limit_with_exception_count: 0,
      loans: [{ loan_id: 'L-1', appraisal_id: null, cell: null, status: 'NO_APPRAISAL', fields: [], next_review_date: null, exception_ids: [] }],
    });
    const result = await book.client.getBookCheck('LP-1', true);
    expect(book.fetch.mock.calls[0][0]).toBe('/api/v1/margin/book-check?proposal_id=LP-1&above_limit_only=true');
    expect(result.loans[0]).toMatchObject({ loanId: 'L-1', cell: null, status: 'NO_APPRAISAL' });
  });

  it('registers and activates approver passkeys', async () => {
    const entry = { entry_id: 'AE-1', user_id: 'u-1', operations: ['OP-0507'], status: 'PENDING', recorded_at: 't', activated_by: null };
    const { fetch, client: bff } = client(entry);
    await bff.registerPasskey('csrf-1', 'REG-1', { id: 'c' });
    expect(sent(fetch)).toMatchObject({ url: '/api/v1/approvers/passkeys', body: { registration_id: 'REG-1', credential: { id: 'c' } } });
    await bff.activatePasskey('csrf-1', 'AE-1', 'CH-1', { id: 'a' });
    expect(sent(fetch, 1)).toMatchObject({
      url: '/api/v1/approvers/passkeys/AE-1/activate',
      body: { challenge_id: 'CH-1', assertion: { id: 'a' } },
    });
    await bff.getPasskeyActivationChallenge('csrf-1', 'AE-1', 'u-1');
    expect(sent(fetch, 2)).toMatchObject({
      url: '/api/v1/approvers/passkeys/AE-1/activation-challenge',
      body: { subject_user_id: 'u-1' },
    });
  });
});
