/**
 * @jest-environment node
 *
 * MarketDataProvider renders on the server, where there is no window: a real server render replaces the old test
 * that deleted `window` from jsdom (jsdom 31 no longer lets a test delete it).
 */

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from '@jest/globals';
import { MarketDataProvider, useMarketData } from '@/presentation/components/common/MarketDataProvider';

function Probe() {
  const context = useMarketData();
  return <span>{context ? 'ready' : 'missing'}</span>;
}

describe('MarketDataProvider on the server', () => {
  it('renders without a window', () => {
    expect(typeof window).toBe('undefined');
    const html = renderToString(
      <MarketDataProvider>
        <Probe />
      </MarketDataProvider>,
    );
    expect(html).toContain('ready');
  });
});
