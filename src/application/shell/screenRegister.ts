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
  readonly path: string;
  readonly viewRole: string;
  /** Milestone that builds the screen; until then its route is a placeholder. */
  readonly builtIn: string;
  /** The screen this one belongs to in the navigation, which marks that entry while this one is open. */
  readonly within?: string;
  /** Absent for a screen that is reached from another one and has no navigation entry of its own. */
  readonly navigation?: {
    /** What the navigation calls the screen; the screen's own name does not change. */
    readonly label: string;
    /** Shown when the left navigation is collapsed. */
    readonly shortCode: string;
  };
}

/** A screen with a navigation entry. */
export type NavigationScreen = ScreenEntry & Required<Pick<ScreenEntry, 'navigation'>>;

/** MVP screens; those with a navigation entry are in navigation order. Screen A is the home screen. */
export const MVP_SCREENS: readonly ScreenEntry[] = [
  {
    screenId: 'Screen A',
    name: 'Portfolio Securedness',
    navigation: { label: 'Portfolio Overview', shortCode: 'PO' },
    path: '/portfolio',
    viewRole: 'risk.portfolio.read',
    builtIn: 'screens-a-f',
  },
  {
    screenId: 'Screen F',
    name: 'Drawdown & LTV History',
    navigation: { label: 'Drawdown', shortCode: 'DD' },
    path: '/history',
    viewRole: 'risk.read',
    builtIn: 'screens-a-f',
  },
  {
    screenId: 'Screen G',
    name: 'LTV Limits & Exceptions',
    navigation: { label: 'LTV Limits & Exceptions', shortCode: 'LL' },
    path: '/margin',
    viewRole: 'risk.read',
    builtIn: 'screen-g-workflow',
  },
  {
    // The asset chart, reached from the Market Prices panel on Screen A.
    screenId: 'Screen I',
    name: 'Asset Prices',
    path: '/market-prices',
    within: '/portfolio',
    viewRole: 'risk.read',
    builtIn: 'real-market-data',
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
export function visibleScreens(roles: readonly string[]): NavigationScreen[] {
  return MVP_SCREENS.filter((s): s is NavigationScreen => s.navigation !== undefined && roles.includes(s.viewRole));
}

/** The screen ID to ask the Security Context panel about for a route. */
export function securityContextScreenId(path: string): string {
  return screenForPath(path)?.screenId ?? SHELL_SCREEN_ID;
}
