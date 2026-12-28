'use client';

import React, { useEffect, useRef } from 'react';
import {
  DEFAULT_LAYOUT,
  moveScreen,
  orderedScreens,
  toggleHidden,
  type NavigationLayout,
} from '@/application/shell/navigationLayout';
import type { ScreenEntry } from '@/application/shell/screenRegister';

export interface ArrangeNavigationProps {
  /** The screens this user may see, hidden or not. */
  readonly screens: readonly ScreenEntry[];
  readonly layout: NavigationLayout;
  readonly onChange: (layout: NavigationLayout) => void;
  readonly onClose: () => void;
}

const SMALL_BUTTON = 'px-2 py-1 rounded border border-border hover:text-primary disabled:opacity-30';

/** Shell spec S5 "Arrange the navigation". Changes apply at once. */
export function ArrangeNavigation({ screens, layout, onChange, onClose }: ArrangeNavigationProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const ordered = orderedScreens(screens, layout);

  // Focus moves in on opening, and back to the control that opened the panel on closing.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-label="Arrange navigation"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed top-20 left-4 w-96 max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-y-auto z-50 bg-background-secondary border border-border-light rounded p-4 font-mono text-sm text-text-primary space-y-4 shadow-2xl"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base">Arrange navigation</h2>
        <button ref={closeRef} type="button" onClick={onClose} className={SMALL_BUTTON}>
          Close
        </button>
      </div>

      <fieldset className="flex gap-4">
        <legend className="text-text-secondary mb-1">Position</legend>
        {(['LEFT', 'TOP'] as const).map((position) => (
          <label key={position} className="flex items-center gap-2">
            <input
              type="radio"
              name="navigation-position"
              checked={layout.position === position}
              onChange={() => onChange({ ...layout, position })}
            />
            {position === 'LEFT' ? 'Left' : 'Top'}
          </label>
        ))}
      </fieldset>

      <ul className="space-y-2" aria-label="Screens to show">
        {ordered.map((s, index) => (
          <li key={s.screenId} className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!layout.hidden.includes(s.screenId)}
                onChange={() => onChange(toggleHidden(layout, s.screenId))}
              />
              {s.navLabel}
            </label>
            <span className="flex gap-1">
              <button
                type="button"
                aria-label={`Move ${s.navLabel} up`}
                disabled={index === 0}
                onClick={() => onChange(moveScreen(screens, layout, s.screenId, 'UP'))}
                className={SMALL_BUTTON}
              >
                {'\u2191'}
              </button>
              <button
                type="button"
                aria-label={`Move ${s.navLabel} down`}
                disabled={index === ordered.length - 1}
                onClick={() => onChange(moveScreen(screens, layout, s.screenId, 'DOWN'))}
                className={SMALL_BUTTON}
              >
                {'\u2193'}
              </button>
            </span>
          </li>
        ))}
      </ul>

      <button type="button" onClick={() => onChange(DEFAULT_LAYOUT)} className={SMALL_BUTTON}>
        Reset
      </button>
      <p className="text-xs text-text-muted">
        Hiding a screen does not remove access to it. This layout lasts until the page is reloaded.
      </p>
    </div>
  );
}
