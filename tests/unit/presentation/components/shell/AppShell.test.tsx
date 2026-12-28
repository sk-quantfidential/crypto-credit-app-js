/**
 * App shell scenarios (TSE specs/apps/shared/app_shell_screen_spec.md v0.2.1). SC-SH-06 and SC-SH-07 are in
 * tests/unit/app.
 */

import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { IBffClient, SecurityContext } from '@/application/ports/IBffClient';
import { fakeMarketPrices } from '../screens/fakeMarketPricesClient';
import { unusedLtvLimitsClient } from '../screens/fakeLtvLimitsClient';
import type { Environment } from '@/application/shell/screenRegister';
import type { SessionSummary } from '@/application/shell/session';
import { AppShell } from '@/presentation/components/shell/AppShell';
import { SessionProvider } from '@/presentation/components/shell/SessionProvider';

let mockPath = '/portfolio';
jest.mock('next/link', () => {
  return function Link({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
    return (
      <a {...props}>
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

function fakeClient(
  session: SessionSummary | null,
  environment: Environment = 'DEVELOPMENT',
  endSessionUrl: string | null = null,
): Fake {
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
      return endSessionUrl;
    },
    ...fakeMarketPrices(),
    getPortfolioSecuredness: async () => {
      throw new Error('not used');
    },
    getConcentration: async () => {
      throw new Error('not used');
    },
    getLtvTimeSeries: async () => {
      throw new Error('not used');
    },
    getMarginDistanceSeries: async () => {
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
    expect(nav).toHaveTextContent('Drawdown');
    expect(nav).toHaveTextContent('LTV Limits & Exceptions');
    expect(nav).not.toHaveTextContent('Portfolio Overview');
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
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(screen.queryByText('screen content')).toBeNull();
    expect(navigate.mock.calls).toEqual([['/signed-out']]);
    expect(fake.calls).toContain('logout:csrf-1');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
  });

  it('SC-SH-05: sign-out leaves for the identity provider when it gives an address, and nowhere else', async () => {
    mockPath = '/margin';
    const endSessionUrl = 'https://idp.example/logout';
    const navigate = renderShell(fakeClient(sessionWith(['risk.read']), 'DEVELOPMENT', endSessionUrl));
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(screen.queryByText('screen content')).toBeNull();
    expect(navigate.mock.calls).toEqual([[endSessionUrl]]);
  });

  it.each(['/portfolio', '/history', '/margin', '/unknown'])(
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

  describe('navigation layout', () => {
    const nav = () => screen.getByRole('navigation', { name: 'Screens' });
    const labels = () => within(nav()).getAllByRole('link').map((link) => link.getAttribute('aria-label'));
    const roles = ['risk.portfolio.read', 'risk.read'];
    const arrange = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Arrange navigation' }));
      return screen.getByRole('dialog', { name: 'Arrange navigation' });
    };

    it('SC-SH-09: is on the left with labels in register order, and marks the current screen', async () => {
      mockPath = '/history';
      renderShell(fakeClient(sessionWith(roles)));
      await screen.findByText('screen content');
      expect(nav()).toHaveAttribute('data-position', 'LEFT');
      expect(screen.getByRole('banner')).not.toContainElement(nav());
      expect(labels()).toEqual(['Portfolio Overview', 'Drawdown', 'LTV Limits & Exceptions']);
      expect(screen.getByRole('link', { name: 'Drawdown' })).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('link', { name: 'Portfolio Overview' })).not.toHaveAttribute('aria-current');
    });

    it('marks Portfolio Overview while its asset chart is open', async () => {
      mockPath = '/market-prices/ETH';
      renderShell(fakeClient(sessionWith(roles)));
      await screen.findByText('screen content');
      expect(screen.getByRole('link', { name: 'Portfolio Overview' })).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('link', { name: 'Drawdown' })).not.toHaveAttribute('aria-current');
    });

    it('SC-SH-10: moves into the header when Top is picked', async () => {
      renderShell(fakeClient(sessionWith(roles)));
      fireEvent.click(within(await arrange()).getByRole('radio', { name: 'Top' }));
      expect(nav()).toHaveAttribute('data-position', 'TOP');
      expect(screen.getByRole('banner')).toContainElement(nav());
    });

    it('SC-SH-11: collapses to short codes that keep their full accessible names, and expands again', async () => {
      renderShell(fakeClient(sessionWith(roles)));
      fireEvent.click(await screen.findByRole('button', { name: 'Collapse navigation' }));
      expect(screen.getByRole('link', { name: 'Drawdown' })).toHaveTextContent('DD');
      expect(screen.getByRole('link', { name: 'Drawdown' })).toHaveAttribute('title', 'Drawdown');
      fireEvent.click(screen.getByRole('button', { name: 'Expand navigation' }));
      expect(screen.getByRole('link', { name: 'Drawdown' })).not.toHaveTextContent('DD');
    });

    it('SC-SH-12: hides and reorders screens, and a hidden screen still opens by its URL', async () => {
      mockPath = '/margin';
      renderShell(fakeClient(sessionWith(roles)));
      const dialog = within(await arrange());
      fireEvent.click(dialog.getByRole('checkbox', { name: 'LTV Limits & Exceptions' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Move Drawdown up' }));
      expect(labels()).toEqual(['Drawdown', 'Portfolio Overview']);
      expect(screen.getByText('screen content')).toBeInTheDocument();
    });

    it('lists only permitted screens in the Arrange panel', async () => {
      mockPath = '/history';
      renderShell(fakeClient(sessionWith(['risk.read'])));
      const dialog = within(await arrange());
      expect(dialog.queryByRole('checkbox', { name: 'Portfolio Overview' })).toBeNull();
    });

    it('SC-SH-13, SC-SH-14: Reset restores the defaults, and browser storage stays empty throughout', async () => {
      window.localStorage.clear();
      window.sessionStorage.clear();
      renderShell(fakeClient(sessionWith(roles)));
      const dialog = within(await arrange());
      fireEvent.click(dialog.getByRole('radio', { name: 'Top' }));
      fireEvent.click(dialog.getByRole('checkbox', { name: 'Drawdown' }));
      expect(labels()).toEqual(['Portfolio Overview', 'LTV Limits & Exceptions']);
      fireEvent.click(dialog.getByRole('button', { name: 'Move LTV Limits & Exceptions up' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Move LTV Limits & Exceptions up' }));
      expect(labels()).toEqual(['LTV Limits & Exceptions', 'Portfolio Overview']);
      fireEvent.click(dialog.getByRole('radio', { name: 'Left' }));
      fireEvent.click(screen.getByRole('button', { name: 'Collapse navigation' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Reset' }));
      expect(nav()).toHaveAttribute('data-position', 'LEFT');
      expect(screen.getByRole('button', { name: 'Collapse navigation' })).toBeInTheDocument();
      expect(labels()).toEqual(['Portfolio Overview', 'Drawdown', 'LTV Limits & Exceptions']);
      expect(window.localStorage.length).toBe(0);
      expect(window.sessionStorage.length).toBe(0);
    });

    it('closes the Arrange panel on Escape and returns focus to its control', async () => {
      renderShell(fakeClient(sessionWith(roles)));
      const control = await screen.findByRole('button', { name: 'Arrange navigation' });
      control.focus();
      fireEvent.click(control);
      fireEvent.keyDown(screen.getByRole('dialog', { name: 'Arrange navigation' }), { key: 'Escape' });
      expect(screen.queryByRole('dialog', { name: 'Arrange navigation' })).toBeNull();
      expect(control).toHaveFocus();
    });

    it('keeps focus on the button that moves a screen to either end, so the keyboard keeps working', async () => {
      renderShell(fakeClient(sessionWith(roles)));
      const dialog = within(await arrange());
      const up = dialog.getByRole('button', { name: 'Move Drawdown up' });
      up.focus();
      fireEvent.click(up);
      expect(labels()[0]).toBe('Drawdown');
      expect(up).toHaveFocus();
      expect(up).toBeEnabled(); // a disabled button loses focus in a browser
      expect(up).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(up);
      expect(labels()[0]).toBe('Drawdown');
    });

    it('returns focus to the Arrange control after the navigation has moved', async () => {
      renderShell(fakeClient(sessionWith(roles)));
      const dialog = within(await arrange());
      fireEvent.click(dialog.getByRole('radio', { name: 'Top' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
      expect(screen.getByRole('button', { name: 'Arrange navigation' })).toHaveFocus();
    });

    it('S7: is a wrapping row with full labels below 768 px, even when collapsed', async () => {
      // jsdom has no layout, so this checks the classes that make it so.
      renderShell(fakeClient(sessionWith(roles)));
      fireEvent.click(await screen.findByRole('button', { name: 'Collapse navigation' }));
      const row = nav().firstElementChild;
      expect(row).toHaveClass('flex-row', 'flex-wrap', 'md:flex-col');
      expect(within(nav()).getByText('Drawdown')).toHaveClass('md:hidden');
      expect(within(nav()).getByText('DD')).toHaveClass('hidden', 'md:inline');
    });

    it('SC-SH-15: loading the app clears the old proof-of-concept entries', async () => {
      window.localStorage.setItem('risk-engine:loans', 'old');
      renderShell(fakeClient(sessionWith(roles)));
      await screen.findByText('screen content');
      expect(window.localStorage.getItem('risk-engine:loans')).toBeNull();
    });
  });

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
