/**
 * How steps look in the editor: a colour per library group (a host step may
 * bring its own `color`) and a one-line summary of each built-in's settings
 * under its name on the canvas.
 */
import type { StepManifest, WorkflowNode } from '@kraftwizard/workflow-core';
import { makeTranslate, type Translate } from '../i18n';
import { describeSchedule } from './cron-text';

export const GROUP_COLORS: Record<string, string> = {
  Triggers: '#5b4cf0',
  Logic: '#c27c0e',
  Actions: '#0d8a6e',
  AI: '#b5179e',
  Utilities: '#5a6475',
};

export const GROUP_ORDER = ['Triggers', 'Logic', 'Actions', 'AI', 'Utilities'];

export function colorOf(manifest: StepManifest | undefined): string {
  const own = (manifest as (StepManifest & { color?: string }) | undefined)?.color;
  return own ?? GROUP_COLORS[manifest?.group ?? ''] ?? GROUP_COLORS.Utilities;
}

const bare = (v: unknown) => String(v ?? '').replace(/\{\{\s*|\s*\}\}/g, '');
const count = (v: unknown) => String(v ?? '').split('\n').filter((l) => l.trim()).length;
const host = (url: unknown) => {
  const s = bare(url);
  try {
    return new URL(s).host;
  } catch {
    return s;
  }
};

type Summary = (s: Record<string, unknown>, label: (field: string, value: unknown) => string, t: Translate) => string;

/** German capitalises nouns, so a unit stays as its option reads; other languages lower-case it mid-sentence. */
const lower = (t: Translate, x: string) => (t.locale === 'de' ? x : x.toLocaleLowerCase(t.locale));
const upperFirst = (x: string) => x.charAt(0).toLocaleUpperCase() + x.slice(1);

/** The summary of each built-in's settings, in the editor's language. `label` maps a select value to its option label. */
const SUMMARIES: Record<string, Summary> = {
  'trigger.form': (s, label, t) => (s.form ? label('form', s.form) : t('sum.chooseForm')),
  'trigger.webhook': (s) => `${s.method ?? 'POST'} ${s.path ?? ''}`.trim(),
  'trigger.schedule': (s, _l, t) => `${describeSchedule(String(s.cron ?? ''), t)} · ${s.timezone ?? 'UTC'}`,
  'trigger.manual': (s, _l, t) => (count(s.inputs) ? t.n('sum.inputs', count(s.inputs)) : t('sum.manual')),
  'trigger.event': (s, label, t) => (s.event ? label('event', s.event) : t('sum.chooseEvent')),
  'trigger.record': (s, label, t) => `${s.source ?? t('sum.chooseRecords')} · ${label('event', s.event ?? 'updated')}`,
  'trigger.email': (s, _l, t) => String(s.address || t('sum.noAddress')),
  'logic.if': (s, _l, t) => conditionsSummary(s, t),
  'logic.filter': (s, _l, t) => conditionsSummary(s, t),
  'logic.switch': (s, _l, t) =>
    s.mode === 'conditions' ? t.n('sum.rules', Array.isArray(s.rules) ? s.rules.length : 0) : t.n('sum.cases', count(s.cases), { value: bare(s.value) || t('sum.noValue') }),
  'logic.delay': (s, label, t) => t('sum.wait', { amount: String(s.amount ?? 0), unit: lower(t, label('unit', s.unit ?? 'minutes')) }),
  'logic.waitUntil': (s, _l, t) => (s.until ? t('sum.until', { when: bare(s.until) }) : t('sum.noDate')),
  'logic.waitForEvent': (s, label, t) =>
    t('sum.waitEvent', { event: String(s.event || t('sum.noEvent')), n: String(s.timeout ?? 0), unit: lower(t, label('unit', s.unit ?? 'days')) }),
  'logic.loop': (s, _l, t) => t('sum.each', { items: bare(s.items) || t('sum.noList') }),
  'logic.while': (s, _l, t) => t(s.mode === 'until' ? 'sum.repeatUntil' : 'sum.repeatWhile', { conditions: conditionsSummary(s, t), n: String(s.cap ?? 100) }),
  'logic.merge': (_s, _l, t) => t('sum.joins'),
  'flow.subworkflow': (s, label, t) =>
    [
      s.workflow ? label('workflow', s.workflow) : t('sum.chooseWorkflow'),
      s.version && s.version !== 'active' ? t('sum.version', { v: String(s.version) }) : t('sum.activeVersion'),
      ...(s.wait === false ? [t('sum.noWait')] : []),
    ].join(' · '),
  'flow.end': (s, _l, t) => t(s.status === 'failed' ? 'sum.endFailed' : 'sum.endSucceeded'),
  'email.send': (s, _l, t) => t('sum.to', { who: bare(s.to) || '…' }),
  'slack.message': (s, _l, t) => String(s.channel || t('sum.noChannel')),
  'http.request': (s, _l, t) => `${s.method ?? 'GET'} ${host(s.url) || t('sum.noUrl')}`,
  'crm.create': (s, label, t) => `${upperFirst(label('object', s.object ?? 'deal'))} · ${s.pipeline || t('sum.defaultPipeline')} › ${s.stage || t('sum.defaultStage')}`,
  'sheets.append': (s, _l, t) => `${s.spreadsheet || t('sum.noSpreadsheet')} › ${s.sheet || 'Sheet1'}`,
  'task.create': (s, _l, t) => t('sum.task', { who: bare(s.assignee) || t('sum.unassigned'), when: bare(s.due) || t('sum.tomorrow') }),
  'approval.request': (s, _l, t) => {
    const more = count(s.approvers);
    const who = `${bare(s.approver) || t('sum.noApprover')}${more ? ` + ${more}` : ''}`;
    return s.rule === 'all' ? t('sum.everyone', { who }) : s.rule === 'count' ? t('sum.needed', { who, n: String(s.required ?? 2) }) : who;
  },
  'ai.classify': (s, _l, t) => t(s.output === 'score' ? 'sum.score' : s.output === 'sentiment' ? 'sum.sentiment' : 'sum.label'),
  'ai.summarize': (s, label) => label('length', s.length ?? 'sentence'),
  'ai.extract': (s, _l, t) => t.n('sum.fields', count(s.fields)),
  'mcp.call': (s, _l, t) => String(s.tool || t('sum.noTool')),
  'util.set': (s, _l, t) => (s.name ? `vars.${s.name} = ${bare(s.value)}` : t('sum.noVariable')),
  'util.transform': (s, _l, t) => t.n('sum.keys', String(s.mapping ?? '').split('\n').filter((l) => l.includes('=')).length),
};

function conditionsSummary(s: Record<string, unknown>, t: Translate): string {
  const rows = Array.isArray(s.conditions) ? (s.conditions as Array<{ left?: string; op?: string; right?: string }>) : [];
  const set = rows.filter((r) => r && r.left);
  if (s.expression) return bare(s.expression);
  if (!set.length) return t('sum.noConditions');
  const first = `${bare(set[0].left)} ${set[0].op ?? 'eq'} ${bare(set[0].right)}`.trim();
  return set.length > 1 ? t.n(s.logic === 'any' ? 'sum.orMore' : 'sum.andMore', set.length - 1, { first }) : first;
}

const EN = makeTranslate('en');

/** A step's one-line summary on the canvas, in the editor's language (English by default). */
export function summaryOf(node: WorkflowNode, manifest: StepManifest | undefined, t: Translate = EN): string {
  const fn = SUMMARIES[node.type];
  if (!fn || !manifest) return manifest ? t(`step.${manifest.type}.d`, null, manifest.description ?? '') : '';
  const label = (field: string, value: unknown) => {
    const f = manifest.settings.find((x) => x.name === field);
    const o = f?.props.options?.find((x) => (typeof x === 'string' ? x : x.value) === value);
    const english = o ? (typeof o === 'string' ? o : o.label) : String(value ?? '');
    return o ? t(`field.${manifest.type}.${field}.opt.${String(value)}`, null, String(english)) : english;
  };
  try {
    return fn(node.settings ?? {}, label, t);
  } catch {
    return '';
  }
}
