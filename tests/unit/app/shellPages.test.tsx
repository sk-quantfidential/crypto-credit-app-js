/**
 * Shell pages: SC-SH-06 and SC-SH-07 (TSE specs/apps/shared/app_shell_screen_spec.md v0.2.1).
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import type { IBffClient } from '@/application/ports/IBffClient';
import NotFoundPage from '@/app/not-found';
import SignInPage from '@/app/page';
import { SessionProvider } from '@/presentation/components/shell/SessionProvider';

const FAILED = 'Sign-in could not be completed. Start again.';

function renderSignIn(navigate = jest.fn()) {
  const client = { getSession: async () => null } as unknown as IBffClient;
  render(
    <AppRouterContext.Provider value={{ replace: jest.fn() } as unknown as AppRouterInstance}>
      <SessionProvider createClient={() => client} navigate={navigate}>
        <SignInPage />
      </SessionProvider>
    </AppRouterContext.Provider>,
  );
  return navigate;
}

afterEach(() => window.history.replaceState(null, '', '/'));

describe('shell pages', () => {
  it('SC-SH-06: a failed sign-in says so and offers Sign in', async () => {
    window.history.replaceState(null, '', '/?sign_in=failed');
    const navigate = renderSignIn();
    expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/api/v1/auth/login?return_to=%2Fportfolio'));
  });

  it('SC-SH-06: an ordinary visit shows no failure message', () => {
    renderSignIn();
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it('SC-SH-07: nothing is routed under /demo, and an unknown address shows the not-found page', () => {
    expect(existsSync(join(process.cwd(), 'src/app/demo'))).toBe(false);
    render(<NotFoundPage />);
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});
