import { describe, expect, it } from 'vitest';
import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
import { esSteps } from './es-steps';

describe('Spanish setting labels', () => {
  it('has one for every built-in step’s settings, by step where a name means something else', () => {
    const missing = BUILT_IN_STEPS.flatMap((m) => m.settings.filter((f) => !(esSteps[`field.${m.type}.${f.name}`] ?? esSteps[`field.${f.name}`])).map((f) => `${m.type}.${f.name}`));
    expect(missing).toEqual([]);
  });
});

describe('strings that load with lazy panels', () => {
  it('have English and Spanish for every key, and none left in the up-front catalogue', async () => {
    const { en: base } = await import('./messages');
    const packs: Array<{ en: Record<string, string>; es: Record<string, string> }> = [
      (await import('../builder/panels/Settings.messages')).settingsMessages,
      (await import('../builder/panels/Templates.messages')).templatesMessages,
      (await import('../builder/panels/Versions.messages')).versionsMessages,
      (await import('../builder/panels/TestCases.messages')).testsMessages,
      (await import('../builder/overlays/HostOverlays.messages')).dialogsMessages,
      (await import('../builder/overlays/Shortcuts.messages')).shortcutsMessages,
    ];
    for (const p of packs) {
      expect(Object.keys(p.es).sort()).toEqual(Object.keys(p.en).sort());
      // A pack registers its strings when it loads; before that none of them is in the catalogue under another value.
      for (const k of Object.keys(p.en)) expect(base[k] === undefined || base[k] === p.en[k], k).toBe(true);
    }
  });
});
