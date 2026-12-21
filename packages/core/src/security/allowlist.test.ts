import { describe, it, expect } from 'vitest';
import { allowedByList } from './fetch';

/**
 * An allowlist entry written as a URL (F-18). It was compared as text, so an
 * entry naming one origin admitted any host that started with it, a URL
 * whose user name was that host, and a path that started with its path.
 */

const admits = (url: string, ...list: string[]) => allowedByList(new URL(url), list);

describe('a URL allowlist entry (F-18)', () => {
  it('admits its own origin only', () => {
    expect(admits('https://api.example.com/v1/check', 'https://api.example.com')).toBe(true);
    expect(admits('https://api.example.com.evil.net/v1', 'https://api.example.com')).toBe(false);
    expect(admits('https://api.example.com@evil.net/v1', 'https://api.example.com')).toBe(false);
    expect(admits('https://api.example.com:8443/v1', 'https://api.example.com')).toBe(false);
    expect(admits('http://api.example.com/v1', 'https://api.example.com')).toBe(false);
    expect(admits('https://evil.net/?https://api.example.com', 'https://api.example.com')).toBe(false);
  });

  it('admits paths under its path, at a / boundary', () => {
    expect(admits('https://api.example.com/forms', 'https://api.example.com/forms')).toBe(true);
    expect(admits('https://api.example.com/forms/42', 'https://api.example.com/forms')).toBe(true);
    expect(admits('https://api.example.com/forms-admin', 'https://api.example.com/forms')).toBe(false);
    expect(admits('https://api.example.com/forms/42', 'https://api.example.com/forms/')).toBe(true);
    expect(admits('https://api.example.com/forms', 'https://api.example.com/forms/')).toBe(false);
    // Dot segments are resolved before the comparison.
    expect(admits('https://api.example.com/forms/../admin', 'https://api.example.com/forms/')).toBe(false);
    expect(admits('https://api.example.com/forms/%2e%2e/admin', 'https://api.example.com/forms/')).toBe(false);
  });

  it('matches hosts without regard to case, and refuses an entry that is not a URL', () => {
    expect(admits('https://API.Example.com/x', 'https://api.example.com/')).toBe(true);
    expect(admits('https://api.example.com/x', 'API.example.com')).toBe(true);
    expect(admits('https://api.example.com/x', 'not a url/')).toBe(false);
  });
});
