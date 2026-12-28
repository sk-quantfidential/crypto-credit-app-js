/**
 * Navigation layout (TSE specs/apps/shared/app_shell_screen_spec.md v0.2.0, S3 "Navigation layout").
 *
 * A display preference, not session state: it never changes what a user may open. Kept in memory only until the
 * per-user preferences store exists; it must not be written to browser storage (SC-SH-14).
 */

import type { NavigationScreen } from './screenRegister';

export interface NavigationLayout {
  readonly position: 'LEFT' | 'TOP';
  /** Left position only: a narrow bar of short codes. */
  readonly collapsed: boolean;
  /** Screen IDs in the user's order; screens not listed follow in register order. */
  readonly order: readonly string[];
  readonly hidden: readonly string[];
}

export const DEFAULT_LAYOUT: NavigationLayout = { position: 'LEFT', collapsed: false, order: [], hidden: [] };

/** All given screens in the user's order. Unknown IDs in the layout are ignored. */
export function orderedScreens(screens: readonly NavigationScreen[], layout: NavigationLayout): NavigationScreen[] {
  const rank = (s: NavigationScreen) => {
    const index = layout.order.indexOf(s.screenId);
    return index === -1 ? layout.order.length : index;
  };
  return [...screens].sort((a, b) => rank(a) - rank(b));
}

/** The screens the navigation lists: in the user's order, without the hidden ones. */
export function listedScreens(screens: readonly NavigationScreen[], layout: NavigationLayout): NavigationScreen[] {
  return orderedScreens(screens, layout).filter((s) => !layout.hidden.includes(s.screenId));
}

/** Moves a screen one place among the screens the user may see. At either end the layout is unchanged. */
export function moveScreen(
  screens: readonly NavigationScreen[],
  layout: NavigationLayout,
  screenId: string,
  direction: 'UP' | 'DOWN',
): NavigationLayout {
  const order = orderedScreens(screens, layout).map((s) => s.screenId);
  const from = order.indexOf(screenId);
  const to = from + (direction === 'UP' ? -1 : 1);
  if (from === -1 || to < 0 || to >= order.length) return layout;
  [order[from], order[to]] = [order[to], order[from]];
  return { ...layout, order };
}

export function toggleHidden(layout: NavigationLayout, screenId: string): NavigationLayout {
  const hidden = layout.hidden.includes(screenId)
    ? layout.hidden.filter((id) => id !== screenId)
    : [...layout.hidden, screenId];
  return { ...layout, hidden };
}
