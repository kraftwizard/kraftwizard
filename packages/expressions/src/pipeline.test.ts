import { describe, it, expect } from 'vitest';
import {
  splitPipeline,
  evaluatePipeline,
  parseTemplate,
  renderTemplate,
  templateValue,
  templateIssues,
  expressionPaths,
  templatePaths,
  builtInPipes,
  workflowFunctions,
  builtInFunctions,
  evaluateExpression,
  collectDependencies,
  ExpressionError,
} from './index';
import { MAX_STRING_LENGTH } from './interpreter';

const scope = (data: Record<string, unknown>) =>
  Object.assign(Object.create(null) as Record<string, unknown>, builtInFunctions, workflowFunctions, data);

const form = { workEmail: 'Jordan@Northwind.io', company: 'Northwind Labs', goals: ['Lead capture', 'Approvals'], blank: '' };

describe('splitPipeline', () => {
  it('splits at top-level pipes only', () => {
    expect(splitPipeline('form.workEmail | domain')).toEqual({ expression: 'form.workEmail', pipes: [{ name: 'domain', args: [] }] });
    expect(splitPipeline('a || b')).toEqual({ expression: 'a || b', pipes: [] });
    expect(splitPipeline('concat("a|b", x) | upper').pipes).toEqual([{ name: 'upper', args: [] }]);
    expect(splitPipeline('x | default:"—, ok" | join:", "')).toEqual({
      expression: 'x',
      pipes: [{ name: 'default', args: ['"—, ok"'] }, { name: 'join', args: ['", "'] }],
    });
  });

  it('refuses a malformed pipe', () => {
    expect(() => splitPipeline('x | ')).toThrow(ExpressionError);
    expect(() => splitPipeline('x | 9lives')).toThrow(/isn’t a pipe/);
    expect(() => splitPipeline('x | default:')).toThrow(/empty argument/);
    expect(() => splitPipeline('x | default:"open')).toThrow(/Unclosed string/);
  });
});

describe('evaluatePipeline', () => {
  const run = (src: string) => evaluatePipeline(src, { scope: scope({ form }) });

  it('applies pipes left to right', () => {
    expect(run('form.workEmail | domain')).toBe('northwind.io');
    expect(run('form.blank | default:"—" | upper')).toBe('—');
    expect(run('form.company | upper')).toBe('NORTHWIND LABS');
    expect(run('form.company | first')).toBe('Northwind');
    expect(run('form.goals | join:", "')).toBe('Lead capture, Approvals');
    expect(run('form.goals | count')).toBe(2);
    expect(run('3.14159 | round:2')).toBe(3.14);
    expect(run('"12" | number')).toBe(12);
    expect(run('form.goals | json')).toBe('["Lead capture","Approvals"]');
  });

  it('keeps || and bitwise-free expressions working', () => {
    expect(run('form.blank || "fallback"')).toBe('fallback');
    expect(run('domain(form.workEmail)')).toBe('northwind.io');
  });

  it('refuses unknown pipes and inherited names', () => {
    expect(() => run('form.company | shout')).toThrow(/Unknown pipe: shout/);
    // Names from Object.prototype are neither pipes nor functions.
    expect(() => run('form.company | valueOf')).toThrow(/Unknown pipe/);
    expect(() => run('form.company | hasOwnProperty:"x"')).toThrow(/Unknown pipe/);
    expect(() => run('form.company | constructor')).toThrow(/not allowed/);
    expect(() => run('form.company | __proto__')).toThrow(/not allowed/);
  });

  it('checks the size of what a pipe returns (SEC-06)', () => {
    const big = 'a'.repeat(MAX_STRING_LENGTH);
    expect(() => evaluatePipeline('[v, v] | json', { scope: scope({ v: big }) })).toThrow(ExpressionError);
    expect(() => evaluatePipeline('[v, v] | join:"x"', { scope: scope({ v: big }) })).toThrow(ExpressionError);
  });

  it('takes the domain of a URL too', () => {
    expect(builtInPipes.domain('https://www.Example.com/path?q=1')).toBe('example.com');
    expect(builtInPipes.domain('')).toBe('');
  });
});

describe('templates', () => {
  const opts = { scope: scope({ form, score: { value: 82 } }) };

  it('renders text and expressions', () => {
    expect(renderTemplate('Hi {{form.company}} ({{ form.workEmail | domain }})', opts)).toBe('Hi Northwind Labs (northwind.io)');
    expect(renderTemplate('No braces', opts)).toBe('No braces');
    expect(renderTemplate('{{ missing.path }}!', opts)).toBe('!');
    expect(renderTemplate('{{ form.goals }}', opts)).toBe('["Lead capture","Approvals"]');
  });

  it('keeps a lone expression’s type', () => {
    expect(templateValue('{{form.goals}}', opts)).toEqual(['Lead capture', 'Approvals']);
    expect(templateValue('  {{ score.value }} ', opts)).toBe(82);
    expect(templateValue('Score {{ score.value }}', opts)).toBe('Score 82');
  });

  it('finds the closing braces past strings', () => {
    expect(parseTemplate('{{ "}}" }} x')).toEqual([
      { kind: 'expression', source: '"}}"', start: 0, end: 10 },
      { kind: 'text', text: ' x' },
    ]);
    expect(renderTemplate('{{ "}}" }}', opts)).toBe('}}');
  });

  it('reports problems without evaluating', () => {
    expect(templateIssues('Hi {{ form.name')).toEqual([expect.objectContaining({ code: 'template.unclosed', index: 3 })]);
    expect(templateIssues('{{ }}')[0].code).toBe('template.empty');
    expect(templateIssues('{{ form.a + }}')[0].code).toBe('template.syntax');
    expect(templateIssues('{{ shout(form.a) }}')[0]).toMatchObject({ code: 'template.function', message: expect.stringContaining('shout()') });
    expect(templateIssues('{{ form.a | upcase }}')[0]).toMatchObject({ code: 'template.pipe' });
    expect(templateIssues('{{ form.a | default:"x" }} and {{ domain(form.b) }}')).toEqual([]);
  });

  it('lists the paths a template reads', () => {
    expect(templatePaths('{{form.workEmail | domain}} {{ score.value >= 70 && contains(form.company, "Labs") }}').sort()).toEqual([
      'form.company',
      'form.workEmail',
      'score.value',
    ]);
    expect(expressionPaths('list[0].name')).toEqual(['list']);
    expect(expressionPaths('x | default:fallback.value')).toEqual(['x', 'fallback.value']);
  });
});

describe('forms are unchanged', () => {
  it('still reads | as bitwise OR and tracks fields named like workflow pipes', () => {
    expect(evaluateExpression('a | b', { values: { a: 4, b: 1 } })).toBe(5);
    expect(collectDependencies('first + domain')).toEqual(['first', 'domain']);
    expect(evaluateExpression('first', { values: { first: 'x' } })).toBe('x');
  });
});
