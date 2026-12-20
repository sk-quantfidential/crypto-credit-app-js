/**
 * Crypto credit screen register (TSE specs/apps/crypto-credit/app_shell_screen_register.md v0.1.1).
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
}

/** MVP screens, in navigation order. Screen A is the home screen. */
export const MVP_SCREENS: readonly ScreenEntry[] = [
  { screenId: 'Screen A', name: 'Portfolio Securedness', path: '/portfolio', viewRole: 'risk.portfolio.read', builtIn: 'screens-a-f' },
  { screenId: 'Screen F', name: 'Drawdown & LTV History', path: '/history', viewRole: 'risk.read', builtIn: 'screens-a-f' },
  { screenId: 'Screen G', name: 'Margin & LTV Configuration', path: '/margin', viewRole: 'risk.read', builtIn: 'screen-g-workflow' },
];

export const HOME_PATH = MVP_SCREENS[0].path;

export const DEMO_PATH = '/demo';

export interface DemoPage {
  readonly path: string;
  readonly label: string;
  readonly replacedBy: string;
}

export const DEMO_PAGES: readonly DemoPage[] = [
  { path: '/demo', label: 'Portfolio overview', replacedBy: 'Screen A' },
  { path: '/demo/drawdown', label: 'Drawdown', replacedBy: 'Screen F' },
  { path: '/demo/history', label: 'History', replacedBy: 'Screen F' },
  { path: '/demo/correlations', label: 'Correlations', replacedBy: 'Screen D' },
  { path: '/demo/scenarios', label: 'Scenarios', replacedBy: 'Screen E' },
  { path: '/demo/optimization', label: 'Optimisation', replacedBy: 'Screen D' },
  { path: '/demo/calendar', label: 'Calendar', replacedBy: 'Screen A calendar' },
];

/** Routes the shell renders without a session: the sign-in page and the signed-out page. */
export const PUBLIC_PATHS: readonly string[] = ['/', '/signed-out'];

export function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.includes(path);
}

export function isDemoPath(path: string): boolean {
  return path === DEMO_PATH || path.startsWith(`${DEMO_PATH}/`);
}

/** The demo area is hidden in Production (SC-SH-07). DR is a Production copy, so it is hidden there too. */
export function demoAreaAvailable(environment: Environment | null): boolean {
  return environment === 'DEVELOPMENT' || environment === 'STAGING';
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
