import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
import { en, es, type Catalogue } from '../i18n';
import { esSteps } from '../i18n/es-steps';
import { settingsMessages } from '../builder/panels/Settings.messages';
import { templatesMessages } from '../builder/panels/Templates.messages';
import { versionsMessages } from '../builder/panels/Versions.messages';
import { testsMessages } from '../builder/panels/TestCases.messages';
import { commentsMessages } from '../builder/panels/Comments.messages';
import { dialogsMessages } from '../builder/overlays/HostOverlays.messages';
import { shortcutsMessages } from '../builder/overlays/Shortcuts.messages';
import { opsMessages } from '../ops/ops.messages';
import { copilotMessages } from '../builder/panels/Copilot.messages';
import { explainMessages } from '../runs/Explain.messages';
import { saveErrorMessages } from '../builder/SaveError.messages';
import { paletteMessages } from '../builder/overlays/Palette.messages';
import { variablePickerMessages } from '../builder/inspector/VariablePicker.messages';
import { casesMessages } from '../builder/inspector/CasesField.messages';
import { help as enHelp } from '../i18n/help/en';

/** Every string pack: the up-front catalogue, the lazy panels' and the ops screens'. */
export const PACKS = [
  settingsMessages,
  templatesMessages,
  versionsMessages,
  testsMessages,
  commentsMessages,
  dialogsMessages,
  shortcutsMessages,
  opsMessages,
  copilotMessages,
  explainMessages,
  saveErrorMessages,
  paletteMessages,
  variablePickerMessages,
  casesMessages,
];

/**
 * Every English string a language pack must cover: the catalogue, each lazy
 * pack, the ops screens, and step setting labels as `field.<type>.<name>` or
 * `field.<name>` (the keys the Spanish labels use), built-in step names,
 * descriptions, groups and ports, and settings help and option labels as
 * `field.<type>.<name>.help` and `field.<type>.<name>.opt.<value>`.
 */
/** Settings help (LIB-09): each language's lives in `src/i18n/help/<code>.ts`, loaded with the settings form, not in its pack. */
export const isHelp = (key: string) => /^field\..+\.help$/.test(key);

export function englishCatalogue(): Catalogue {
  const out: Catalogue = { ...en };
  for (const p of PACKS) Object.assign(out, p.en);
  // Setting labels, keyed as the Spanish ones are: `field.<type>.<name>` where a name means something else, else `field.<name>`.
  for (const key of Object.keys(esSteps).filter((k) => k.startsWith('field.') && !/\.(help|opt\..*)$/.test(k)).map((k) => k.slice(6))) {
    const [type, name] = key.includes('.') && BUILT_IN_STEPS.some((m) => key.startsWith(`${m.type}.`)) ? [key.slice(0, key.lastIndexOf('.')), key.slice(key.lastIndexOf('.') + 1)] : [null, key];
    const f = BUILT_IN_STEPS.filter((m) => !type || m.type === type).flatMap((m) => m.settings).find((s) => s.name === name);
    if (f) out[`field.${key}`] = String(f.props.label ?? name);
  }
  // Built-in steps: names, descriptions, groups and ports (keys Spanish already has), then settings help and option labels.
  for (const m of BUILT_IN_STEPS) {
    out[`step.${m.type}`] = m.label;
    if (m.description) out[`step.${m.type}.d`] = m.description;
    if (m.group) out[`group.${m.group}`] = m.group;
    for (const port of Array.isArray(m.ports) ? m.ports : []) {
      if (port.label) out[es[`port.${m.type}.${port.id}`] === undefined && es[`port.${port.id}`] !== undefined ? `port.${port.id}` : `port.${m.type}.${port.id}`] ??= port.label;
    }
    for (const f of m.settings) {
      const help = typeof f.props.helperText === 'string' ? f.props.helperText : enHelp[`field.${m.type}.${f.name}.help`];
      if (help) out[`field.${m.type}.${f.name}.help`] = help;
      for (const x of f.props.options ?? []) {
        const o = typeof x === 'string' ? { label: x, value: x } : x;
        // Codes such as GET or UTF-8 read the same in every language.
        if (/[a-z]/.test(String(o.label))) out[`field.${m.type}.${f.name}.opt.${o.value}`] = String(o.label);
      }
    }
  }
  // A Switch's last port, which its cases make at run time.
  out['port.default'] = 'Other';
  return out;
}
