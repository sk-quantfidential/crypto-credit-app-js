import { describe, expect, it } from '@jest/globals';
import { DEFAULT_LAYOUT, listedScreens, moveScreen, toggleHidden } from '@/application/shell/navigationLayout';
import { visibleScreens } from '@/application/shell/screenRegister';

const ids = (layout: typeof DEFAULT_LAYOUT, screens = SCREENS) => listedScreens(screens, layout).map((s) => s.screenId);

const SCREENS = visibleScreens(['risk.portfolio.read', 'risk.read']);

describe('navigation layout (shell spec v0.2.0 S3)', () => {
  it('defaults to the left, expanded, in register order', () => {
    expect(DEFAULT_LAYOUT).toMatchObject({ position: 'LEFT', collapsed: false });
    expect(ids(DEFAULT_LAYOUT)).toEqual(['Screen A', 'Screen F', 'Screen G']);
  });

  it('moves a screen one place, and does nothing at either end', () => {
    expect(ids(moveScreen(SCREENS, DEFAULT_LAYOUT, 'Screen F', 'UP'))).toEqual(['Screen F', 'Screen A', 'Screen G']);
    expect(moveScreen(SCREENS, DEFAULT_LAYOUT, 'Screen A', 'UP')).toBe(DEFAULT_LAYOUT);
    expect(moveScreen(SCREENS, DEFAULT_LAYOUT, 'Screen G', 'DOWN')).toBe(DEFAULT_LAYOUT);
  });

  it('hides and shows a screen', () => {
    const hidden = toggleHidden(DEFAULT_LAYOUT, 'Screen G');
    expect(ids(hidden)).toEqual(['Screen A', 'Screen F']);
    expect(ids(toggleHidden(hidden, 'Screen G'))).toEqual(['Screen A', 'Screen F', 'Screen G']);
  });

  it('ignores unknown screens and puts screens the layout does not list last, in register order', () => {
    expect(ids({ ...DEFAULT_LAYOUT, order: ['Screen Z', 'Screen G'], hidden: ['Screen Y'] })).toEqual([
      'Screen G',
      'Screen A',
      'Screen F',
    ]);
  });
});
