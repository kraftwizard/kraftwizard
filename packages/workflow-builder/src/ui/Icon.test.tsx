import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { Icon } from './Icon';
import { ICONS } from './iconData';

afterEach(cleanup);

describe('Icon', () => {
  it('draws only its own static markup, whatever name a step manifest gives', () => {
    // Regression: `constructor` and `__proto__` reached Object.prototype through the lookup.
    const markup = (name: string) => {
      const { container } = render(<Icon name={name} />);
      const html = container.querySelector('svg')!.innerHTML;
      cleanup();
      return html;
    };
    const help = markup('help');
    expect(help).toContain('<circle');
    for (const name of ['constructor', '__proto__', 'toString', '<img src=x onerror=alert(1)>', 'nope']) {
      expect(markup(name), name).toBe(help);
    }
    expect(markup('plus')).not.toBe(help);
    expect(Object.keys(ICONS)).toContain('plus');
  });
});
