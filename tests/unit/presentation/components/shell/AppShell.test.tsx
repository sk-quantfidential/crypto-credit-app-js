/**
 * App shell scenarios SC-SH-01 to SC-SH-08 (TSE specs/apps/shared/app_shell_screen_spec.md v0.1.1).
 */

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { IBffClient, SecurityContext } from '@/application/ports/IBffClient';
import { unusedLtvLimitsClient } from '../screens/fakeLtvLimitsClient';
import type { Environment } from '@/application/shell/screenRegister';
import type { SessionSummary } from '@/application/shell/session';
import { AppShell } from '@/presentation/components/shell/AppShell';
import { DEMO_BANNER_TEXT, DemoBanner } from '@/presentation/components/shell/DemoBanner';
import { SessionProvider } from '@/presentation/components/shell/SessionProvider';

let mockPath = '/portfolio';
jest.mock('next/link', () => {
  return function Link({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  };
});

function context(environment: Environment, screenId: string): SecurityContext {
  return {
    identification: {
      userDisplayName: 'Vera Viewer',
      userId: 'u-1',
      identityProvider: 'Keycloak (Dev)',
      authMethods: ['pwd'],
      sessionStartedAt: '2026-12-19T11:00:00Z',
      sessionExpiresAt: '2026-12-19T11:15:00Z',
      stepUpActive: false,
      stepUpExpiresAt: null,
    },
    authorisation: {
      roles: ['risk.read'],
      policyBundleVersion: 'role-based',
      actions: screenId === 'Screen-SHELL' ? [] : [
        { action: 'Query current parameters', psasOp: 'OP-0802', permitted: true, highConsequence: false, requiresStepUp: false, requiresP21Approval: false },
      ],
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
      environment,
      environmentDataRule: 'Synthetic data only',
      appBuildVersion: 'dev',
      bffBuildVersion: '0.1.0',
      buildSignatureVerified: false,
      hostingRegion: 'local',
      standIns: [],
    },
    generatedAt: '2026-12-19T11:00:00Z',
  };
}

interface Fake {
  client: IBffClient;
  calls: string[];
  unauthenticated: () => void;
}

function fakeClient(session: SessionSummary | null, environment: Environment = 'DEVELOPMENT'): Fake {
  const fake: Fake = { calls: [], unauthenticated: () => undefined, client: undefined as unknown as IBffClient };
  fake.client = {
    ...unusedLtvLimitsClient(),
    getSession: async () => {
      fake.calls.push('session');
      return session;
    },
    getSecurityContext: async (screenId: string) => {
      fake.calls.push(`security-context:${screenId}`);
      return context(environment, screenId);
    },
    logout: async (csrf: string) => {
      fake.calls.push(`logout:${csrf}`);
      return null;
    },
    streamCollateralValuations: () => ({ close: () => undefined }),
    getPortfolioSecuredness: async () => {
      throw new Error('not used');
    },
    getConcentration: async () => {
      throw new Error('not used');
    },
    getLtvTimeSeries: async () => {
      throw new Error('not used');
    },
    getDrawdownAnalysis: async () => {
      throw new Error('not used');
    },
    getMarginCallHistory: async () => {
      throw new Error('not used');
    },
  };
  return fake;
}

const future = () => new Date(Date.now() + 10 * 60 * 1000);

function sessionWith(roles: string[], expiresAt: Date = future()): SessionSummary {
  return { userDisplayName: 'Vera Viewer', roles, sessionExpiresAt: expiresAt, csrfToken: 'csrf-1' };
}

function renderShell(fake: Fake, navigate = jest.fn(), content = <p>screen content</p>) {
  render(
    <SessionProvider
      createClient={(onUnauthenticated) => {
        fake.unauthenticated = onUnauthenticated;
        return fake.client;
      }}
      navigate={navigate}
    >
      <AppShell pathname={mockPath}>{content}</AppShell>
    </SessionProvider>,
  );
  return navigate;
}

beforeEach(() => {
  mockPath = '/portfolio';
});

describe('app shell', () => {
  it('SC-SH-01: no session on a screen goes to sign-in with return_to and renders nothing', async () => {
    mockPath = '/history';
    const fake = fakeClient(null);
    const navigate = renderShell(fake);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/api/v1/auth/login?return_to=%2Fhistory'));
    expect(screen.queryByText('screen content')).toBeNull();
    expect(fake.calls).toEqual(['session']);
  });

  it('SC-SH-02: navigation shows only the screens whose view role is held', async () => {
    renderShell(fakeClient(sessionWith(['risk.read'])));
    const nav = await screen.findByRole('navigation', { name: 'Screens' });
    expect(nav).toHaveTextContent('Drawdown & LTV History');
    expect(nav).toHaveTextContent('LTV Limits & Exceptions');
    expect(nav).not.toHaveTextContent('Portfolio Securedness');
  });

  it('SC-SH-03: a screen opened without its view role shows not-authorised and no content', async () => {
    mockPath = '/portfolio';
    renderShell(fakeClient(sessionWith(['risk.read'])));
    expect(await screen.findByText('Not authorised')).toBeInTheDocument();
    expect(screen.getByText('risk.portfolio.read')).toBeInTheDocument();
    expect(screen.queryByText('screen content')).toBeNull();
  });

  it('SC-SH-04: an UNAUTHENTICATED answer ends the session and offers sign-in back to the same path', async () => {
    mockPath = '/margin';
    const fake = fakeClient(sessionWith(['risk.read']));
    const navigate = renderShell(fake);
    await screen.findByText('screen content');
    act(() => fake.unauthenticated());
    expect(await screen.findByText('Your session has ended. Sign in again.')).toBeInTheDocument();
    expect(screen.queryByText('screen content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(navigate).toHaveBeenCalledWith('/api/v1/auth/login?return_to=%2Fmargin');
  });

  it('SC-SH-05: sign-out sends the CSRF token, clears state and leaves nothing in browser storage', async () => {
    mockPath = '/margin';
    window.localStorage.clear();
    window.sessionStorage.clear();
    const fake = fakeClient(sessionWith(['risk.read']));
    const navigate = renderShell(fake);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/signed-out'));
    expect(fake.calls).toContain('logout:csrf-1');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });

  it('SC-SH-07: the demo area is hidden in Production', async () => {
    mockPath = '/demo';
    renderShell(fakeClient(sessionWith(['risk.read']), 'PRODUCTION'));
    expect(await screen.findByText('Page not found')).toBeInTheDocument();
    expect(screen.queryByText('screen content')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Screens' })).not.toHaveTextContent('Demo');
  });

  it('SC-SH-07: the demo area is offered in Development, with its banner', async () => {
    mockPath = '/demo';
    renderShell(fakeClient(sessionWith(['risk.read']), 'DEVELOPMENT'), jest.fn(), <DemoBanner />);
    expect(await screen.findByText(DEMO_BANNER_TEXT)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('navigation', { name: 'Screens' })).toHaveTextContent('Demo'));
  });

  it.each(['/portfolio', '/history', '/margin', '/demo', '/demo/drawdown'])(
    'SC-SH-08: %s shows the Security Context control and opens the panel for its screen ID',
    async (path) => {
      mockPath = path;
      const fake = fakeClient(sessionWith(['risk.read']));
      renderShell(fake);
      fireEvent.click(await screen.findByRole('button', { name: 'Security Context' }));
      expect(await screen.findByRole('dialog', { name: 'Security Context' })).toBeInTheDocument();
      const expected = { '/portfolio': 'Screen A', '/history': 'Screen F', '/margin': 'Screen G' }[path] ?? 'Screen-SHELL';
      await waitFor(() => expect(fake.calls).toContain(`security-context:${expected}`));
    },
  );

  it('shows the environment badge from the security context', async () => {
    renderShell(fakeClient(sessionWith(['risk.read']), 'STAGING'));
    await waitFor(() => expect(screen.getByTestId('environment-badge')).toHaveTextContent('STAGING'));
  });

  it('warns before expiry and renews on Stay signed in', async () => {
    mockPath = '/margin';
    const soon = new Date(Date.now() + 60 * 1000);
    const fake = fakeClient(sessionWith(['risk.read'], soon));
    renderShell(fake);
    fireEvent.click(await screen.findByRole('button', { name: 'Stay signed in' }));
    await waitFor(() => expect(fake.calls.filter((c) => c === 'session')).toHaveLength(2));
  });
});
