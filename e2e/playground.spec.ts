import { test, expect, type Page } from '@playwright/test';

/**
 * The home page's playground sets its pretend host app (Orbit CRM) to Light
 * or Dark apart from the site. The site maps the form library's `--kwf-*`
 * tokens to its own palette, and a custom property's var() is resolved where
 * it's declared: mapped only on :root, the form on the designer's canvas kept
 * the site's colours, so with the site dark and the playground Light its
 * labels were light text on the white canvas (and the reverse).
 */

/** WCAG contrast between two computed `rgb()` colours. */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

async function colours(page: Page) {
  const form = page.locator('.site-host .kwf-canvas-form');
  const label = form.locator('label', { hasText: 'Full name' });
  await expect(label).toBeVisible();
  return {
    paper: await form.evaluate((el) => getComputedStyle(el).backgroundColor),
    label: await label.evaluate((el) => getComputedStyle(el).color),
    input: await form.locator('input').first().evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color] as const),
  };
}

for (const [site, host] of [['dark', 'Light'], ['light', 'Dark']] as const) {
  test(`the playground's ${host} host on a ${site} site draws its form in its own colours`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: site });
    await page.goto('/');
    await page.getByRole('group', { name: 'Builder theme' }).getByRole('button', { name: host }).click();
    // Inputs fade their colours over 200 ms (`transition-all duration-200`),
    // so one read straight after the click can catch an input mid-fade: on
    // WebKit in CI it was still white on the dark canvas. Read until settled.
    await expect(async () => {
      const c = await colours(page);
      // The canvas is the host's: white when Light, dark when Dark.
      expect(contrast(c.paper, host === 'Light' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'), `paper ${c.paper}`).toBeLessThan(1.5);
      expect(contrast(c.label, c.paper), `label ${c.label} on ${c.paper}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.input[1], c.input[0]), `input ${c.input[1]} on ${c.input[0]}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.input[0], c.paper), `input ${c.input[0]} on ${c.paper}`).toBeLessThan(1.5);
    }).toPass({ timeout: 5_000 });
  });
}
