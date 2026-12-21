// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://app.example.com/designer" }
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { webcrypto } from 'node:crypto';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { Palette, Canvas, PropertiesPanel, Toolbar, TreeView, BuilderLicense, FormBuilder } from '../index';

/**
 * The licence reaches every exported building block (BLD-16).
 *
 * The check and the watermark lived only in `<FormBuilder>`, while the
 * palette, canvas, inspector, toolbar, tree and preview were public exports:
 * a host composing its own designer from them — the "advanced composition"
 * pattern — ran unlicensed with no watermark, despite the claim that the
 * watermark is not removable through the public API. Served from a real
 * domain, as here, each block now carries the licence check.
 */

beforeAll(() => {
  registerAllComponents();
  if (!globalThis.crypto?.subtle) {
    Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  }
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const watermarks = () => screen.queryAllByText('Unlicensed — evaluation only');

describe('exported panels on a real domain', () => {
  it.each([
    ['Palette', () => <Palette />],
    ['Canvas', () => <Canvas />],
    ['PropertiesPanel', () => <PropertiesPanel />],
    ['Toolbar', () => <Toolbar />],
    ['TreeView', () => <TreeView />],
  ])('%s used on its own shows the evaluation watermark', async (_name, panel) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(panel());
    await waitFor(() => expect(watermarks().length).toBeGreaterThan(0));
  });

  it('a composed designer inside BuilderLicense shows one watermark without a valid key', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <BuilderLicense licenseKey="not-a-key">
        <Palette />
        <Canvas />
        <PropertiesPanel />
      </BuilderLicense>
    );
    await waitFor(() => expect(watermarks()).toHaveLength(1));
  });

  it('FormBuilder still shows exactly one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<FormBuilder />);
    await waitFor(() => expect(watermarks()).toHaveLength(1));
  });
});
