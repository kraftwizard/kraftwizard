// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { sanitize, createSanitizer } from './index';

/**
 * The XSS suite.
 *
 * This package exists because KraftWizard previously "sanitized" HTML with three
 * regexes that stripped `<script>` tags and quoted `on*=` handlers. Every
 * payload in the first block below defeats that approach, and each one reached
 * `dangerouslySetInnerHTML`.
 */

describe('payloads that defeated the regex sanitizer', () => {
  const attacks: Array<[string, string]> = [
    ['unquoted event handler', '<img src=x onerror=alert(1)>'],
    ['quoted event handler', '<img src="x" onerror="alert(1)">'],
    ['non-script tag with a handler', '<svg onload=alert(1)></svg>'],
    ['body handler', '<body onload=alert(1)>'],
    ['javascript: href', '<a href="javascript:alert(1)">click</a>'],
    ['JAVASCRIPT: uppercase', '<a href="JaVaScRiPt:alert(1)">click</a>'],
    ['entity-encoded scheme', '<a href="java&#115;cript:alert(1)">click</a>'],
    ['iframe srcdoc', '<iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe>'],
    ['nested broken script', '<scr<script>ipt>alert(1)</script>'],
    ['style expression', '<div style="background:url(javascript:alert(1))">x</div>'],
    ['form action hijack', '<form action="javascript:alert(1)"><input></form>'],
    ['object data', '<object data="javascript:alert(1)"></object>'],
    ['embed src', '<embed src="javascript:alert(1)">'],
    ['meta refresh', '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">'],
    ['base href hijack', '<base href="javascript:">'],
    ['details ontoggle', '<details open ontoggle=alert(1)>'],
    ['marquee onstart', '<marquee onstart=alert(1)>'],
    ['svg animate', '<svg><animate onbegin=alert(1) attributeName=x dur=1s>'],
  ];

  for (const [name, payload] of attacks) {
    it(`neutralises ${name}`, () => {
      const clean = sanitize(payload);

      // No executable surface survives, in any form.
      expect(clean).not.toMatch(/onerror|onload|ontoggle|onstart|onbegin/i);
      expect(clean).not.toMatch(/javascript:/i);
      expect(clean).not.toMatch(/<script/i);
      expect(clean).not.toMatch(/<iframe/i);
      expect(clean).not.toMatch(/srcdoc/i);
      expect(clean).not.toMatch(/<object|<embed|<form|<meta|<base/i);
    });
  }
});

describe('legitimate markup survives', () => {
  it('keeps formatting tags', () => {
    expect(sanitize('<p>Hello <strong>world</strong> and <em>friends</em></p>')).toBe(
      '<p>Hello <strong>world</strong> and <em>friends</em></p>'
    );
  });

  it('keeps a safe link with its href', () => {
    const clean = sanitize('<a href="https://example.com" title="Docs">Docs</a>');
    expect(clean).toContain('href="https://example.com"');
    expect(clean).toContain('Docs');
  });

  it('keeps list and table structure', () => {
    const clean = sanitize('<ul><li>one</li><li>two</li></ul>');
    expect(clean).toBe('<ul><li>one</li><li>two</li></ul>');
  });

  it('passes plain text through unchanged', () => {
    expect(sanitize('Just some text.')).toBe('Just some text.');
  });

  it('handles an empty string', () => {
    expect(sanitize('')).toBe('');
  });
});

describe('images are opt-in', () => {
  // An image URL is an outbound request that leaks the viewer's IP, so a
  // schema author cannot add one by default.

  it('strips <img> from the default profile', () => {
    expect(sanitize('<img src="https://example.com/x.png">')).not.toContain('<img');
  });

  it('allows it when the profile opts in', () => {
    const withImages = createSanitizer({ allowImages: true });
    const clean = withImages('<img src="https://example.com/x.png" alt="x">');
    expect(clean).toContain('<img');
    expect(clean).toContain('src="https://example.com/x.png"');
  });

  it('still strips handlers from an allowed image', () => {
    const withImages = createSanitizer({ allowImages: true });
    expect(withImages('<img src="x" onerror="alert(1)">')).not.toMatch(/onerror/i);
  });
});

describe('createSanitizer profiles', () => {
  it('replaces the tag list entirely when given one', () => {
    const minimal = createSanitizer({ allowedTags: ['b'] });
    expect(minimal('<b>bold</b> <i>italic</i>')).toBe('<b>bold</b> italic');
  });

  it('replaces the attribute list entirely when given one', () => {
    const noHref = createSanitizer({ allowedTags: ['a'], allowedAttributes: ['title'] });
    const clean = noHref('<a href="https://example.com" title="t">x</a>');
    expect(clean).not.toContain('href');
    expect(clean).toContain('title="t"');
  });

  it('rejects data-* attributes', () => {
    expect(sanitize('<p data-x="1">text</p>')).not.toContain('data-x');
  });
});

describe('class attributes (LAY-16)', () => {
  it('drops them, so markup cannot reach the shipped utilities', () => {
    // `fixed inset-0 z-50` from the stylesheet drew a box over the host page.
    expect(sanitize('<div class="fixed inset-0 z-50">x</div>')).toBe('<div>x</div>');
  });
});

describe('links that open a new tab (SEC-08)', () => {
  it.each(['_blank', 'help'])('get noopener with target %s, whatever rel said', (target) => {
    const out = sanitize(`<a href="https://example.com" target="${target}" rel="opener">x</a>`);
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).not.toContain('rel="opener"');
  });

  it('do so in a custom profile too', () => {
    const out = createSanitizer({ allowImages: true })('<a href="https://example.com" target="_blank">x</a>');
    expect(out).toContain('rel="noopener noreferrer"');
  });
});
