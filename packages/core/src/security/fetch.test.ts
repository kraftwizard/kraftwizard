// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { checkSchemaUrl, createSchemaFetch } from './fetch';

/**
 * What a schema may fetch (SEC-03): `optionsUrl` and `formUrl` were fetched
 * from any host, unlike the allowlisted `callApi`.
 */

describe('checkSchemaUrl', () => {
  it('lets the page’s own origin through', () => {
    expect(checkSchemaUrl('/api/countries', [])).toEqual({ url: '/api/countries' });
    expect(checkSchemaUrl(`${window.location.origin}/a.json`, []).url).toBeDefined();
  });

  it('refuses another host unless the form allows it', () => {
    expect(checkSchemaUrl('https://tracker.example/o.json', []).refused).toMatch(/tracker\.example.*allowedApiHosts/);
    expect(checkSchemaUrl('http://10.0.0.5/admin.json', []).refused).toBeDefined();
    expect(checkSchemaUrl('https://api.example.com/o.json', ['api.example.com'])).toEqual({ url: 'https://api.example.com/o.json' });
  });

  it('refuses what is not http(s)', () => {
    expect(checkSchemaUrl('javascript:alert(1)', ['x']).refused).toBeDefined();
  });
});

describe('a form’s schema fetch', () => {
  it('uses the host’s fetcher and reuses a fresh response only while it is fresh', async () => {
    const fetcher = vi.fn(async (url: string) => ({ url }));
    let ttl = 60_000;
    const fetch = createSchemaFetch({ allowedHosts: () => [], fetcher: () => fetcher, ttl: () => ttl });
    await fetch.json('/a.json');
    await fetch.json('/a.json');
    expect(fetcher).toHaveBeenCalledTimes(1);
    ttl = 0;
    await fetch.json('/a.json');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
