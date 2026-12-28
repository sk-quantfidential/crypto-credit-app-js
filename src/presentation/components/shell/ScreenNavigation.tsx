'use client';

import Link from 'next/link';
import React from 'react';
import { screenForPath, type NavigationScreen } from '@/application/shell/screenRegister';

export interface ScreenNavigationProps {
  readonly screens: readonly NavigationScreen[];
  readonly pathname: string;
  readonly position: 'LEFT' | 'TOP';
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
  readonly onArrange: () => void;
  /** Where focus returns when the Arrange panel closes. */
  readonly arrangeRef?: React.Ref<HTMLButtonElement>;
}

const CONTROL = 'px-3 py-2 rounded font-mono text-xs text-left text-text-muted hover:text-primary';

/** Screen navigation (shell spec S7): a left bar, or a row in the header. Below 768 px it is always a wrapping row. */
export function ScreenNavigation(props: ScreenNavigationProps) {
  const { screens, pathname, position, collapsed, onToggleCollapsed, onArrange, arrangeRef } = props;
  const left = position === 'LEFT';
  const narrow = left && collapsed;
  const container = left
    ? `shrink-0 bg-background-secondary border-b md:border-b-0 md:border-r border-border ${narrow ? 'md:w-16' : 'md:w-56'}`
    : undefined;
  // On the left, the entries and controls stay in view while a long page scrolls.
  const entries = left
    ? 'flex flex-row flex-wrap md:flex-col md:flex-nowrap gap-1 p-2 md:sticky md:top-0 md:max-h-screen md:overflow-y-auto'
    : 'flex flex-row flex-wrap items-center gap-1';

  return (
    <nav aria-label="Screens" data-position={position} className={container}>
      <div className={entries}>
        {screens.map((s) => {
          const here = pathname === s.path || pathname.startsWith(`${s.path}/`);
          const active = here || screenForPath(pathname)?.within === s.path;
          return (
            <Link
              key={s.screenId}
              href={s.path}
              aria-label={s.navigation.label}
              aria-current={here ? 'page' : active ? 'true' : undefined}
              title={narrow ? s.navigation.label : undefined}
              className={`px-3 py-2 rounded font-mono text-sm ${
                active ? 'bg-primary text-background font-bold' : 'text-text-secondary hover:text-primary'
              }`}
            >
              {narrow ? (
                <>
                  <span className="md:hidden">{s.navigation.label}</span>
                  <span className="hidden md:inline">{s.navigation.shortCode}</span>
                </>
              ) : (
                s.navigation.label
              )}
            </Link>
          );
        })}
        <div className={left ? 'flex flex-row md:flex-col md:mt-2 md:pt-2 md:border-t border-border' : 'flex flex-row'}>
          <button
            ref={arrangeRef}
            type="button"
            onClick={onArrange}
            aria-label="Arrange navigation"
            title="Arrange navigation"
            className={CONTROL}
          >
            {narrow ? '\u2699' : 'Arrange'}
          </button>
          {left && (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
              className={`${CONTROL} hidden md:block`}
            >
              {collapsed ? '\u00BB' : '\u00AB Collapse'}
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
