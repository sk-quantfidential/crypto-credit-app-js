import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { clearRetiredBrowserStorage, RETIRED_STORAGE_KEYS } from '@/infrastructure/persistence/retiredBrowserStorage';

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

describe('retired browser storage (SC-SH-15)', () => {
  it('deletes the four proof-of-concept entries and nothing else', () => {
    expect(RETIRED_STORAGE_KEYS).toHaveLength(4);
    RETIRED_STORAGE_KEYS.forEach((key) => window.localStorage.setItem(key, 'old'));
    window.localStorage.setItem('someone-else', 'kept');
    clearRetiredBrowserStorage();
    RETIRED_STORAGE_KEYS.forEach((key) => expect(window.localStorage.getItem(key)).toBeNull());
    expect(window.localStorage.getItem('someone-else')).toBe('kept');
  });

  it('does not fail when the browser blocks storage', () => {
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => clearRetiredBrowserStorage()).not.toThrow();
  });
});
