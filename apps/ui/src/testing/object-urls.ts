import { vi } from 'vitest';

/** jsdom's Blob cannot back `URL.createObjectURL` under Vitest: hands out `blob:test/n` URLs instead. */
export function stubObjectUrls(): void {
  let n = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${++n}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
}
