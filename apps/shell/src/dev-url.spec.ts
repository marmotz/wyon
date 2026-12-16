import { describe, expect, it } from 'vitest';
import { devServerUrl, isDevNavigation } from './dev-url';

describe('devServerUrl', () => {
  it('accepts a local http URL when not packaged', () => {
    expect(devServerUrl('http://localhost:4200', false)).toBe('http://localhost:4200/');
    expect(devServerUrl('http://127.0.0.1:4200', false)).toBe('http://127.0.0.1:4200/');
  });
  it('ignores the variable when packaged or empty', () => {
    expect(devServerUrl('http://localhost:4200', true)).toBeNull();
    expect(devServerUrl(undefined, false)).toBeNull();
    expect(devServerUrl('', false)).toBeNull();
  });
  it('rejects remote hosts, other protocols and garbage', () => {
    expect(devServerUrl('http://example.com', false)).toBeNull();
    expect(devServerUrl('https://localhost:4200', false)).toBeNull();
    expect(devServerUrl('nope', false)).toBeNull();
  });
});

describe('isDevNavigation', () => {
  it('allows navigation to the dev server origin only', () => {
    expect(isDevNavigation('http://localhost:4200/#/welcome', 'http://localhost:4200/')).toBe(true);
    expect(isDevNavigation('http://example.com/', 'http://localhost:4200/')).toBe(false);
    expect(isDevNavigation('nope', 'http://localhost:4200/')).toBe(false);
  });
  it('never allows navigation outside dev mode', () => {
    expect(isDevNavigation('http://localhost:4200/', null)).toBe(false);
  });
});
