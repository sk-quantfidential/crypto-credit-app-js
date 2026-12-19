import { describe, expect, it, jest } from '@jest/globals';
import { BffError } from '@/application/ports/IBffClient';
import { FetchBffClient } from '@/infrastructure/bff/FetchBffClient';

function respond(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
  } as unknown as Response;
}

describe('FetchBffClient', () => {
  it('reads the session over same-origin credentials, with no token in the result', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, {
        user_display_name: 'Viewer',
        roles: ['risk.read'],
        session_expires_at: '2026-12-19T12:00:00Z',
        csrf_token: 'csrf-1',
      }),
    );
    const client = new FetchBffClient({ fetch });
    const session = await client.getSession();
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/auth/session');
    expect(fetch.mock.calls[0][1]?.credentials).toBe('same-origin');
    expect(session).toEqual({
      userDisplayName: 'Viewer',
      roles: ['risk.read'],
      sessionExpiresAt: new Date('2026-12-19T12:00:00Z'),
      csrfToken: 'csrf-1',
    });
  });

  it('treats 401 on the session as no session, and tells the shell', async () => {
    const onUnauthenticated = jest.fn();
    const client = new FetchBffClient({
      fetch: async () => respond(401, { error: 'UNAUTHENTICATED', message: 'Sign in' }),
      onUnauthenticated,
    });
    await expect(client.getSession()).resolves.toBeNull();
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it('sends the CSRF token on logout and returns the end-session URL', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) => respond(200, { end_session_url: 'https://idp/logout' }));
    const client = new FetchBffClient({ fetch });
    await expect(client.logout('csrf-1')).resolves.toBe('https://idp/logout');
    const init = fetch.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-CSRF-Token']).toBe('csrf-1');
  });

  it('raises a BffError carrying the ErrorResponse and correlation id', async () => {
    const client = new FetchBffClient({
      fetch: async () =>
        respond(404, { error: 'UNKNOWN_SCREEN', message: 'Not registered', retryable: false }, { 'x-correlation-id': 'c-1' }),
    });
    const error = await client.getSecurityContext('Screen Z').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BffError);
    expect(error).toMatchObject({ status: 404, error: 'UNKNOWN_SCREEN', correlationId: 'c-1' });
  });

  it('maps the security context, including the environment', async () => {
    const fetch = jest.fn(async (_url: string, _init?: RequestInit) =>
      respond(200, {
        identification: { user_display_name: 'V', auth_methods: ['pwd'], step_up_active: false },
        authorisation: { roles: ['risk.read'], actions: [], permissions_available: true },
        communication: { client_tls_version: 'TLSv1.3', server_cert_not_after: null },
        runtime: { environment: 'STAGING', stand_ins: [{ owner: 'Loan Service', provides: 'x', behaviour: 'demo' }] },
        generated_at: '2026-12-19T11:00:00Z',
      }),
    );
    const context = await new FetchBffClient({ fetch }).getSecurityContext('Screen-SHELL');
    expect(fetch.mock.calls[0][0]).toBe('/api/v1/session/security-context?screen_id=Screen-SHELL');
    expect(context.runtime.environment).toBe('STAGING');
    expect(context.runtime.standIns[0].owner).toBe('Loan Service');
    expect(context.communication.serverCertNotAfter).toBeNull();
  });
});
