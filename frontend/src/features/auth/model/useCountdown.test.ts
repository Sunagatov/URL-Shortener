import { act, renderHook } from '@testing-library/react';
import { useCountdown } from './useCountdown';

describe('verification and recovery deadlines', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('catches up when a suspended tab becomes visible and stops at zero', () => {
    const { result } = renderHook(() => useCountdown(60));
    vi.setSystemTime(Date.now() + 90_000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current[0]).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('replaces the previous deadline on resend and cleans up on unmount', () => {
    const { result, unmount } = renderHook(() => useCountdown(2));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current[0]).toBe(1);
    act(() => result.current[1](60));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current[0]).toBe(55);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
