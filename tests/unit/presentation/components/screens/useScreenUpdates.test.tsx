/** The page's one stream (TSE market_data_delivery_paths.md E2 and E3). */

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { useScreenUpdates } from '@/presentation/components/screens/useScreenUpdates';
import { fakeMarketPrices } from './fakeMarketPricesClient';

describe('useScreenUpdates', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  it('counts a stream without a heartbeat for 45 seconds as lost, and opens a new one', () => {
    const client = fakeMarketPrices();
    const request = { valuations: false, priceAssets: ['ETH'] };
    const { result } = renderHook(() => useScreenUpdates(client, request, {}));
    act(() => client.streams[0].handlers.onOpen?.());
    act(() => void jest.advanceTimersByTime(40_000));
    act(() => client.streams[0].handlers.onHeartbeat?.());
    act(() => void jest.advanceTimersByTime(40_000));
    expect(result.current.connection).toBe('live');
    act(() => void jest.advanceTimersByTime(5_000));
    expect(result.current.connection).toBe('lost');
    expect(client.streams[0].closed).toBe(true);
    act(() => void jest.advanceTimersByTime(5_000));
    expect(client.streams).toHaveLength(2);
    act(() => client.streams[1].handlers.onOpen?.());
    expect(result.current).toEqual({ connection: 'live', reconnects: 1 });
  });
});
