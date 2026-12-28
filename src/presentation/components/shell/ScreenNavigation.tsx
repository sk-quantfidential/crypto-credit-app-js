'use client';

import Link from 'next/link';
import React from 'react';
import type { ScreenEntry } from '@/application/shell/screenRegister';

export interface ScreenNavigationProps {
  readonly screens: readonly ScreenEntry[];
  readonly pathname: string;
  readonly position: 'LEFT' | 'TOP';
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
  readonly onArrange: () => void;
}

const CONTROL = 'px-3 py-2 rounded font-mono text-xs text-left text-text-muted hover:text-primary';

/** Screen navigation (shell spec S7): a left bar, or a row in the header. Below 768 px it is always a wrapping row. */
export function ScreenNavigation(props: ScreenNavigationProps) {
  const { screens, pathname, position, collapsed, onToggleCollapsed, onArrange } = props;
  const left = position === 'LEFT';
  const narrow = left && collapsed;
  const container = left
    ? `flex flex-row flex-wrap md:flex-col md:flex-nowrap gap-1 p-2 shrink-0 bg-background-secondary border-b md:border-b-0 md:border-r border-border ${
        narrow ? 'md:w-16' : 'md:w-56'
      }`
    : 'flex flex-row flex-wrap items-center gap-1';

  return (
    <nav aria-label="Screens" data-position={position} className={container}>
      {screens.map((s) => {
        const active = pathname === s.path || pathname.startsWith(`${s.path}/`);
        return (
          <Link
            key={s.screenId}
            href={s.path}
            aria-label={s.navLabel}
            aria-current={active ? 'page' : undefined}
            title={narrow ? s.navLabel : undefined}
            className={`px-3 py-2 rounded font-mono text-sm ${
              active ? 'bg-primary text-background font-bold' : 'text-text-secondary hover:text-primary'
            }`}
          >
            {narrow ? (
              <>
                <span className="md:hidden">{s.navLabel}</span>
                <span className="hidden md:inline">{s.shortCode}</span>
              </>
            ) : (
              s.navLabel
            )}
          </Link>
        );
      })}
      <div className={left ? 'flex flex-row md:flex-col md:mt-auto' : 'flex flex-row'}>
        <button type="button" onClick={onArrange} aria-label="Arrange navigation" title="Arrange navigation" className={CONTROL}>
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
    </nav>
  );
}
