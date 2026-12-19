'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

const navItems: NavItem[] = [
  { href: '/demo', label: 'PORTFOLIO', icon: '\u{1F4CA}' },
  { href: '/demo/drawdown', label: 'DRAWDOWN', icon: '\u{1F4C9}' },
  { href: '/demo/correlations', label: 'CORRELATIONS', icon: '\u{1F517}' },
  { href: '/demo/scenarios', label: 'SCENARIO LAB', icon: '\u{1F9EA}' },
  { href: '/demo/calendar', label: 'CALENDAR', icon: '\u{1F4C5}' },
  { href: '/demo/history', label: 'HISTORY', icon: '\u{1F4DC}' },
  { href: '/demo/optimization', label: 'OPTIMIZE', icon: '\u26A1' },
];

export function Navigation() {
  const pathname = usePathname();
  // Null until the first client-side tick, so server and client render the same markup.
  const [currentTime, setCurrentTime] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setCurrentTime(new Date().toLocaleTimeString('en-US', { hour12: false }));
    const timeout = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);

    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);

  return (
    <nav className="bg-background-secondary border-b border-border">
      <div className="max-w-[2000px] mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link href="/demo" className="flex items-center space-x-3">
            <div className="text-2xl font-mono font-bold text-primary">
              DEMO AREA
            </div>
            <div className="text-xs text-text-muted font-mono mt-1">
              SYNTHETIC DATA
            </div>
          </Link>

          {/* Nav Items */}
          <div className="flex items-center space-x-1">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`
                    px-4 py-2 rounded font-mono text-sm transition-all
                    ${isActive
                      ? 'bg-primary text-background font-bold'
                      : 'text-text-secondary hover:text-primary hover:bg-background-tertiary'
                    }
                  `}
                >
                  <span className="mr-2">{item.icon}</span>
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Status Indicator */}
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span className="status-indicator status-healthy"></span>
              <span className="text-xs font-mono text-text-secondary">SYSTEM ONLINE</span>
            </div>
            {currentTime !== null && (
              <div className="text-xs font-mono text-text-muted">
                {currentTime}
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}