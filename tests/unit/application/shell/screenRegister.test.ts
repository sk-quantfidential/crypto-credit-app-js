import { describe, expect, it } from '@jest/globals';
import {
  demoAreaAvailable,
  HOME_PATH,
  isDemoPath,
  MVP_SCREENS,
  securityContextScreenId,
  SHELL_SCREEN_ID,
  visibleScreens,
} from '@/application/shell/screenRegister';

describe('screen register (TSE app_shell_screen_register.md v0.1.0)', () => {
  it('lists the MVP screens A, F and G with their B5 view roles', () => {
    expect(MVP_SCREENS.map((s) => [s.screenId, s.viewRole])).toEqual([
      ['Screen A', 'risk.portfolio.read'],
      ['Screen F', 'risk.read'],
      ['Screen G', 'risk.read'],
    ]);
    expect(HOME_PATH).toBe('/portfolio');
  });

  it('shows only screens whose view role the session holds (SC-SH-02)', () => {
    expect(visibleScreens(['risk.read']).map((s) => s.screenId)).toEqual(['Screen F', 'Screen G']);
    expect(visibleScreens(['risk.portfolio.read', 'risk.read'])).toHaveLength(3);
    expect(visibleScreens([])).toEqual([]);
  });

  it('hides the demo area in Production and DR, and when the environment is unknown (SC-SH-07)', () => {
    expect(demoAreaAvailable('DEVELOPMENT')).toBe(true);
    expect(demoAreaAvailable('STAGING')).toBe(true);
    expect(demoAreaAvailable('PRODUCTION')).toBe(false);
    expect(demoAreaAvailable('DR')).toBe(false);
    expect(demoAreaAvailable(null)).toBe(false);
  });

  it('asks the Security Context panel about the host screen, or Screen-SHELL elsewhere', () => {
    expect(securityContextScreenId('/margin')).toBe('Screen G');
    expect(securityContextScreenId('/demo/drawdown')).toBe(SHELL_SCREEN_ID);
    expect(isDemoPath('/demo')).toBe(true);
    expect(isDemoPath('/demonstration')).toBe(false);
  });
});
