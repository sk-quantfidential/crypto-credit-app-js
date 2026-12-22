/**
 * @jest-environment node
 *
 * Server rendering of MarketDataProvider, where there is no window.
 */

import React from 'react';
import { describe, it, expect } from '@jest/globals';
import { renderToString } from 'react-dom/server';
import { MarketDataProvider, useMarketData } from '@/presentation/components/common/MarketDataProvider';

function PortfolioProbe() {
  const { portfolio } = useMarketData();
  return <p>{portfolio ? 'portfolio loaded' : 'no portfolio'}</p>;
}

describe('MarketDataProvider server-side rendering', () => {
  it('should render without a window and leave the portfolio for the browser to load', () => {
    expect(typeof window).toBe('undefined');

    const html = renderToString(
      <MarketDataProvider>
        <PortfolioProbe />
      </MarketDataProvider>
    );

    expect(html).toBe('<p>no portfolio</p>');
  });
});
