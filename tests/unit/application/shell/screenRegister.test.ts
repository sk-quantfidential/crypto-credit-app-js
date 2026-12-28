import { describe, expect, it } from '@jest/globals';
import {
  HOME_PATH,
  MVP_SCREENS,
  securityContextScreenId,
  SHELL_SCREEN_ID,
  visibleScreens,
} from '@/application/shell/screenRegister';

describe('screen register (TSE app_shell_screen_register.md v0.2.0)', () => {
  it('lists the MVP screens A, F, G and I with their B5 view roles', () => {
    expect(MVP_SCREENS.map((s) => [s.screenId, s.viewRole])).toEqual([
      ['Screen A', 'risk.portfolio.read'],
      ['Screen F', 'risk.read'],
      ['Screen G', 'risk.read'],
      ['Screen I', 'risk.read'],
    ]);
    expect(HOME_PATH).toBe('/portfolio');
  });

  it('shows only screens whose view role the session holds (SC-SH-02)', () => {
    expect(visibleScreens(['risk.read']).map((s) => s.screenId)).toEqual(['Screen F', 'Screen G']);
    expect(visibleScreens(['risk.portfolio.read', 'risk.read'])).toHaveLength(3);
    expect(visibleScreens([])).toEqual([]);
  });

  it('labels the navigation as the register says, without renaming the screens', () => {
    expect(visibleScreens(['risk.portfolio.read', 'risk.read']).map((s) => [s.name, s.navigation.label, s.navigation.shortCode])).toEqual([
      ['Portfolio Securedness', 'Portfolio Overview', 'PO'],
      ['Drawdown & LTV History', 'Drawdown', 'DD'],
      ['LTV Limits & Exceptions', 'LTV Limits & Exceptions', 'LL'],
    ]);
  });

  it('reaches Asset Prices from its panel, without a navigation entry', () => {
    expect(visibleScreens(['risk.read']).map((s) => s.screenId)).not.toContain('Screen I');
    expect(securityContextScreenId('/market-prices/BTC')).toBe('Screen I');
  });

  it('asks the Security Context panel about the host screen, or Screen-SHELL elsewhere', () => {
    expect(securityContextScreenId('/margin')).toBe('Screen G');
    expect(securityContextScreenId('/signed-out')).toBe(SHELL_SCREEN_ID);
  });
});
