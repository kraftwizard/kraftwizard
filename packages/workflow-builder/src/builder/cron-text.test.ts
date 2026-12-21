import { beforeAll, describe, expect, it } from 'vitest';
import { BUILT_IN_STEPS, describeCron, type WorkflowNode } from '@kraftwizard/workflow-core';
import { loadLocaleExtras, makeTranslate } from '../i18n';
import { describeSchedule } from './cron-text';
import { summaryOf } from './steps';

// Spanish summaries and schedules load the first time an editor runs in Spanish.
beforeAll(async () => {
  await loadLocaleExtras('es');
});

const EXPRESSIONS = ['0 9 * * 1-5', '*/15 * * * *', '*/15 * * * 1-5', '* * * * *', '30 * * * *', '0 9,17 * * *', '0 8 * * 1,5', '0 7 * * 0,6', '0 6 1,15 * *', '0 6 1 1,7 *', '5 4 3 2 1', '', 'nonsense'];

describe('schedules in the editor’s language', () => {
  it('reads in English exactly as workflow-core describes it', () => {
    const en = makeTranslate('en');
    // A single minute now reads "Every minute", not "Every 1 minutes".
    for (const e of EXPRESSIONS) expect(describeSchedule(e, en), e).toBe(describeCron(e));
  });

  it('reads in Spanish, with day and month names from Intl', () => {
    const es = makeTranslate('es');
    expect(describeSchedule('0 9 * * 1-5', es)).toBe('De lunes a viernes a las 09:00');
    expect(describeSchedule('0 8 * * 1,5', es)).toBe('Cada lunes y viernes a las 08:00');
    expect(describeSchedule('*/15 * * * 1-5', es)).toBe('Cada 15 minutos, de lunes a viernes');
    expect(describeSchedule('0 6 1 1,7 *', es)).toBe('El día 1 de enero y julio a las 06:00');
  });
});

describe('step summaries in the editor’s language', () => {
  const m = (type: string) => BUILT_IN_STEPS.find((x) => x.type === type)!;
  const node = (type: string, settings: Record<string, unknown>): WorkflowNode => ({ id: 'n', type, settings });

  it('keeps English as it was, with real plurals', () => {
    expect(summaryOf(node('trigger.manual', { inputs: 'email\nname' }), m('trigger.manual'))).toBe('Run now · 2 inputs');
    expect(summaryOf(node('trigger.manual', { inputs: 'email' }), m('trigger.manual'))).toBe('Run now · 1 input');
    expect(summaryOf(node('logic.delay', { amount: 5, unit: 'minutes' }), m('logic.delay'))).toBe('Wait 5 minutes');
    expect(summaryOf(node('logic.if', { logic: 'any', conditions: [{ left: 'a', op: 'eq', right: '1' }, { left: 'b', op: 'eq', right: '2' }] }), m('logic.if'))).toBe('a eq 1 or 1 more');
  });

  it('translates them, option labels included', () => {
    const es = makeTranslate('es');
    expect(summaryOf(node('trigger.manual', { inputs: 'email\nname' }), m('trigger.manual'), es)).toBe('Ejecutar ahora · 2 campos de entrada');
    expect(summaryOf(node('logic.merge', {}), m('logic.merge'), es)).toBe('Une las ramas');
    expect(summaryOf(node('trigger.schedule', { cron: '0 9 * * 1-5', timezone: 'Europe/Madrid' }), m('trigger.schedule'), es)).toBe('De lunes a viernes a las 09:00 · Europe/Madrid');
  });
});
