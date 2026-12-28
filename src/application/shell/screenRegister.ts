/**
 * Crypto credit screen register (TSE specs/apps/crypto-credit/app_shell_screen_register.md v0.2.0).
 *
 * A screen's view role is the read role in its BFF spec's B5 Authorization table. Showing a screen is a
 * convenience only: every BFF call checks its own role.
 */

export type Environment = 'PRODUCTION' | 'DR' | 'STAGING' | 'DEVELOPMENT';

/** Screen ID the Security Context panel uses on the shell's own routes (panel BFF spec v0.2.1). */
export const SHELL_SCREEN_ID = 'Screen-SHELL';

export interface ScreenEntry {
  readonly screenId: string;
  readonly name: string;
  /** What the navigation calls the screen; the screen's own name does not change. */
  readonly navLabel: string;
  /** Shown when the left navigation is collapsed. */
  readonly shortCode: string;
  readonly path: string;
  readonly viewRole: string;
  /** Milestone that builds the screen; until then its route is a placeholder. */
  readonly builtIn: string;
}

/** MVP screens, in navigation order. Screen A is the home screen. */
export const MVP_SCREENS: readonly ScreenEntry[] = [
  {
    screenId: 'Screen A',
    name: 'Portfolio Securedness',
    navLabel: 'Portfolio Overview',
    shortCode: 'PO',
    path: '/portfolio',
    viewRole: 'risk.portfolio.read',
    builtIn: 'screens-a-f',
  },
  {
    screenId: 'Screen F',
    name: 'Drawdown & LTV History',
    navLabel: 'Drawdown',
    shortCode: 'DD',
    path: '/history',
    viewRole: 'risk.read',
    builtIn: 'screens-a-f',
  },
  {
    screenId: 'Screen G',
    name: 'LTV Limits & Exceptions',
    navLabel: 'LTV Limits & Exceptions',
    shortCode: 'LL',
    path: '/margin',
    viewRole: 'risk.read',
    builtIn: 'screen-g-workflow',
  },
];

export const HOME_PATH = MVP_SCREENS[0].path;

/** Routes the shell renders without a session: the sign-in page and the signed-out page. */
export const PUBLIC_PATHS: readonly string[] = ['/', '/signed-out'];

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.includes(path);
}

export function screenForPath(path: string): ScreenEntry | undefined {
  return MVP_SCREENS.find((s) => path === s.path || path.startsWith(`${s.path}/`));
}

/** Navigation entries for a session: only screens whose view role it holds (SC-SH-02). */
export function visibleScreens(roles: readonly string[]): ScreenEntry[] {
  return MVP_SCREENS.filter((s) => roles.includes(s.viewRole));
}

/** The screen ID to ask the Security Context panel about for a route. */
export function securityContextScreenId(path: string): string {
  return screenForPath(path)?.screenId ?? SHELL_SCREEN_ID;
}
