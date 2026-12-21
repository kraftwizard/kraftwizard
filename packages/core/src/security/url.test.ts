import { describe, it, expect } from 'vitest';
import { safeImageSrc, safeRel, safeUrl } from './url';

describe('safeUrl', () => {
  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' javascript:alert(1)',
    // Browsers strip tabs and newlines inside URLs; these navigate as
    // `javascript:` and used to pass as "relative".
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0000javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
  ])('rejects %j', (url) => {
    expect(safeUrl(url)).toBeUndefined();
  });

  it.each(['https://example.com', '/relative/path', '#anchor', 'mailto:a@b.co', 'tel:+911234567890'])(
    'allows %j',
    (url) => {
      expect(safeUrl(url)).toBe(url);
    }
  );
});

describe('safeImageSrc', () => {
  it('allows http(s), relative and inline images', () => {
    expect(safeImageSrc('https://cdn.example.com/a.png')).toBeTruthy();
    expect(safeImageSrc('data:image/png;base64,AAAA')).toBeTruthy();
    expect(safeImageSrc('/logo.svg')).toBe('/logo.svg');
  });

  it('rejects scripts and non-image data URLs', () => {
    expect(safeImageSrc('javascript:alert(1)')).toBeUndefined();
    expect(safeImageSrc('data:text/html,<b>x</b>')).toBeUndefined();
  });
});

describe('URLs that look relative but reach another host (SEC-01)', () => {
  // Browsers (WHATWG URL) read `\` as `/` in http(s) URLs, so each of these
  // resolves to https://evil.example/x while starting like a path. safeUrl
  // returned anything without a scheme as "relative" before checking hosts,
  // so with one host allowlisted a hostile schema could post every value the
  // user typed, passwords included, anywhere.
  const disguised = [
    '\\\\evil.example/x',
    '/\\evil.example/x',
    '\\/evil.example/x',
    '\\\\\\evil.example/x',
    ' \\\\evil.example/x',
    '/\t/evil.example/x',
    '\t//evil.example/x',
    '/\n/evil.example/x',
    '//evil.example/x',
    'https:\\\\evil.example/x',
    'https:/\\evil.example/x',
    'HTTPS://evil.example/x',
    '//evil.example:443/x',
    '//user@evil.example/x',
  ];

  it.each(disguised)('the browser would send %j to evil.example', (url) => {
    // The premise: this is how a browser resolves it, here and on the page.
    const normalised = url.replace(/[\t\n\r]/g, '').trim();
    expect(new URL(normalised, 'https://app.example/form').hostname).toBe('evil.example');
  });

  it.each(disguised)('refuses %j when only api.example.com is allowed', (url) => {
    expect(safeUrl(url, { hosts: ['api.example.com'] })).toBeUndefined();
  });

  it.each(['\\\\evil.example/x', '/\\evil.example/x', '\\/evil.example/x'])(
    'never passes %j off as a relative link',
    (url) => {
      expect(safeUrl(url)).toBeUndefined();
    }
  );

  it('checks a relative URL against the allowlist as the page’s own host would be', () => {
    // There is no page here, so a relative URL resolves to no allowed host.
    expect(safeUrl('/collect', { hosts: ['api.example.com'] })).toBeUndefined();
  });

  it('still allows relative links when no hosts are listed', () => {
    for (const url of ['/relative/path', './next', '../up', '?q=1', '#anchor', 'page.html']) {
      expect(safeUrl(url)).toBe(url);
    }
  });

  it('still allows a listed host', () => {
    expect(safeUrl('https://api.example.com/hook', { hosts: ['api.example.com'] })).toBe(
      'https://api.example.com/hook'
    );
  });
});

describe('safeRel (LAY-23)', () => {
  it.each(['_blank', 'help', '_BLANK'])('hardens a link opening %s', (target) => {
    // A named target opens a new context too, and kept `window.opener`.
    expect(safeRel(target)).toBe('noopener noreferrer');
  });

  it.each([undefined, '_self', '_parent', '_top'])('leaves a link to %s as given', (target) => {
    expect(safeRel(target, 'nofollow')).toBe('nofollow');
  });
});

describe('safeImageSrc and SVG (SEC-10)', () => {
  it('refuses an SVG data URL, which runs script when opened as a document', () => {
    expect(safeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+')).toBeUndefined();
    expect(safeImageSrc('data:image/svg+xml;utf8,<svg onload=alert(1)>')).toBeUndefined();
  });

  it('still allows raster data URLs and SVG files by address', () => {
    expect(safeImageSrc('data:image/webp;base64,AAAA')).toBeTruthy();
    expect(safeImageSrc('https://cdn.example.com/logo.svg')).toBeTruthy();
  });
});
