import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FieldDefinition, type FieldTypeDescriptor, type PropertySpec } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '../register';

/**
 * Every setting the designer offers must do something.
 *
 * The designer's properties panel is generated from each type's
 * `properties`. Before, 36 settings wrote keys no component read — Image
 * width saved as `imgWidth` while the component read `width`, and so on —
 * and nothing noticed. For each declared property this renders the type
 * with its default and with a changed value (opening any popup) and asserts
 * the output differs, or that the change alters the rules it implies.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

/**
 * Effects a static render cannot show, each with the reason. Everything
 * here is covered by a behaviour test elsewhere.
 */
const NOT_VISIBLE: Record<string, string> = {
  'color.format': 'changes the emitted value, not the display',
  'autocomplete.allowCustomValue': 'decides what happens on blur',
  'reset.confirmMessage': 'shown in the confirmation prompt on click',
  'signature.penColor': 'the colour of strokes drawn on the canvas',
  'signature.penWidth': 'the width of strokes drawn on the canvas',
  'tooltip.content': 'shown on hover or focus',
  'tooltip.side': 'shown on hover or focus',
  'modal.title': 'inside the dialog, rendered once opened',
  'modal.description': 'inside the dialog, rendered once opened',
  'modal.size': 'the open dialog’s width',
  'modal.showCloseButton': 'inside the open dialog',
  'modal.closeOnOverlayClick': 'behaviour of the open dialog',
  'modal.closeOnEscape': 'behaviour of the open dialog',
  'embeddedForm.formUrl': 'fetched asynchronously',
  'wizard.validateOnStep': 'gates the Next button',
  'tags.suggestions': 'listed while typing',
  'breadcrumb.maxItems': 'collapses only a longer trail',
  'repeater.removeLabel': 'names the remove buttons, which have no text',
  'menu.placement': 'where the open menu appears',
  'textarea.minLength': 'enforced by validation',
  'password.minLength': 'enforced by validation',
  'multiselect.showSelectAll': 'inside the open list',
  'file.showPreview': 'previews files once chosen',
  'slider.step': 'the granularity of dragging',
  'range.step': 'the granularity of dragging',
  'reset.confirmReset': 'asks on click',
  'menu.items': 'listed in the open menu (Radix needs real pointer events)',
  'wizard.finishLabel': 'shown on the last step',
};

/** Props that make a type show what its settings affect. */
const BASE: Record<string, Record<string, unknown>> = {
  image: { src: 'https://example.com/a.png' },
  staticText: { content: '<b>Bold</b> text' },
  alert: { content: 'Message' },
  breadcrumb: { items: [{ label: 'One', href: '/1' }, { label: 'Two', href: '/2' }] },
  menu: { items: [{ label: 'One', href: '/1' }] },
  table: { columns: [{ id: 'c1', header: 'One', type: 'text' }] },
  matrix: { rows: ['R1'], columns: ['C1'] },
  numberFormat: { format: 'decimal' },
  progress: { value: 1 },
};
const VALUES: Record<string, unknown> = {
  numberFormat: 12345.678, date: '2026-01-15', datetime: '2026-01-15T10:30', time: '14:30',
  dateRange: { start: '2026-01-01', end: '2026-01-31' }, url: 'www.example.com', phone: '+919876543210',
  multiselect: ['a'], tags: ['one'],
  // Long enough that the library cannot quietly raise the error correction.
  qrcode: 'https://example.com/a-fairly-long-path-so-the-code-needs-a-larger-version-0123456789', repeater: [{}], table: [{ c1: 'x' }], rating: 3,
  slider: 40, range: { min: 10, max: 90 },
};
const OPTIONS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];

/** Specific pairs where the generic ones would render the same. */
const PAIRS: Record<string, [unknown, unknown]> = {
  'numberFormat.locale': ['de-DE', 'en-US'],
  'numberFormat.currency': ['EUR', 'INR'],
  'phone.countryCode': ['+44', '+91'],
  'image.src': ['https://example.com/a.png', 'https://example.com/b.png'],
  'spacer.width': ['40px', '120px'],
  'spacer.height': ['8px', '48px'],
  'url.protocol': ['https://', 'http://'],
  'image.width': ['40px', '120px'],
  'image.height': ['40px', '120px'],
  'patternFormat.patternChar': ['#', 'X'],
  // One non-alphanumeric character: anything else would read back as input.
  'patternFormat.mask': ['_', '*'],
  'richtext.toolbar': [['bold'], ['italic', 'link']],
  'repeater.maxItems': [1, 5],
  'table.maxRows': [1, 5],
  'qrcode.level': ['L', 'H'],
};

/** Two different values of the spec's kind: the effect is their difference. */
function pair(id: string, spec: PropertySpec): [unknown, unknown] {
  if (PAIRS[id]) return PAIRS[id];
  const lo = spec.min ?? 0;
  switch (spec.kind) {
    case 'boolean':
      return [false, true];
    case 'number':
      return [lo + 1, Math.min(lo + 4, spec.max ?? Infinity)];
    case 'select':
      return [spec.choices?.[0]?.value, spec.choices?.[1]?.value];
    case 'color':
      return ['#112233', '#445566'];
    case 'date':
      return ['2026-01-05', '2026-01-20'];
    case 'list':
      return [['alpha'], ['#ff0000', 'beta']];
    case 'records':
      return [[{ label: 'Alpha', href: '/alpha', days: 1 }], [{ label: 'Zeta', href: '/zeta', days: 3 }]];
    case 'options':
      return [[{ value: 'a1', label: 'Aone' }], [{ value: 'z1', label: 'Zed one' }]];
    case 'tableColumns':
      return [[{ id: 'a', header: 'Alpha', type: 'text' }], [{ id: 'z', header: 'Zed', type: 'number' }]];
    case 'matrix':
      return [['Alpha row'], ['Zed row']];
    default:
      return ['/alpha', '/Zq-9'];
  }
}

async function snapshot(d: FieldTypeDescriptor, props: Record<string, unknown>) {
  const field: FieldDefinition = {
    id: 'f',
    name: 'f',
    type: d.type,
    props: { options: OPTIONS, ...props },
    children:
      d.type === 'tabs'
        ? [{ id: 't', type: 'tab', props: { label: 'T' } }]
        : d.type === 'wizard'
          ? [
              { id: 's1', type: 'wizardStep', props: { label: 'One' } },
              { id: 's2', type: 'wizardStep', props: { label: 'Two' } },
            ]
          : undefined,
  };
  const { container } = render(
    <KraftForm
      schema={{
        id: 'p',
        version: '1',
        settings: {},
        // A column's width is relative to its siblings and laid out by its
        // group, so it is measured where it lives.
        fields:
          d.type === 'column'
            ? [{ id: 'g', type: 'columnGroup', children: [field, { id: 'f2', type: 'column' }] }]
            : [field],
      }}
      initialValues={VALUES[d.type] !== undefined ? { f: VALUES[d.type] } : undefined}
    />
  );
  // Open a popup if the type has one, so settings shown inside it count.
  const trigger = container.querySelector<HTMLElement>('[aria-haspopup]');
  if (trigger) {
    await act(async () => {
      fireEvent.pointerDown(trigger, { button: 0, pointerType: 'mouse' });
      fireEvent.click(trigger);
      fireEvent.focus(trigger);
    });
  }
  const html = document.body.innerHTML.replace(/:r[0-9a-z]+:/g, ':id:');
  cleanup();
  return html;
}

const cases = builtInDescriptors.flatMap((d) =>
  (d.properties ?? [])
    .filter((spec) => !['childItems', 'childIndex', 'json'].includes(spec.kind))
    .map((spec) => [`${d.type}.${spec.key}`, d, spec] as const)
);

describe('every declared property has an effect', () => {
  it('declares properties for the types', () => {
    expect(cases.length).toBeGreaterThan(150);
  });

  it.each(cases)('%s', async (id, d, spec) => {
    if (NOT_VISIBLE[id]) return;
    let base: Record<string, unknown> = { ...d.defaultProps, ...d.a11yFixture, ...BASE[d.type] };
    // Satisfy `showWhen` by setting a sibling property.
    if (spec.showWhen && !spec.showWhen(base)) {
      for (const other of d.properties ?? []) {
        const candidates = other.kind === 'boolean' ? [true] : (other.choices ?? []).map((c) => c.value);
        const hit = candidates.find((v) => spec.showWhen!({ ...base, [other.key]: v }));
        if (hit !== undefined) {
          base = { ...base, [other.key]: hit };
          break;
        }
      }
    }
    const [a, b] = pair(id, spec);
    const before = await snapshot(d, { ...base, [spec.key]: a });
    const after = await snapshot(d, { ...base, [spec.key]: b });
    const rulesBefore = JSON.stringify(d.impliedRules?.({ ...base, [spec.key]: a }) ?? []);
    const rulesAfter = JSON.stringify(d.impliedRules?.({ ...base, [spec.key]: b }) ?? []);
    expect(
      before !== after || rulesBefore !== rulesAfter,
      `${id}: ${JSON.stringify(a)} and ${JSON.stringify(b)} render the same`
    ).toBe(true);
  });
});

/**
 * The reverse: every option a component reads is editable in the designer
 * (declared in `properties`) or deliberately not (listed here). Components
 * used to read options such as a panel's `collapsible` or a modal's trigger
 * text that no editor could set.
 */
const SHARED = new Set([
  'label', 'placeholder', 'helperText', 'tooltip', 'size', 'disabled', 'readOnly', 'required',
  'className', 'style', 'options', 'optionsUrl', 'optionsMapping', 'columnSpan', 'row', 'color',
  'backgroundColor', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight',
]);
const NOT_EDITABLE: Record<string, string[]> = {
  button: ['onClick'],
  // Set by the rows-and-columns editor, declared under `rows`.
  matrix: ['columns'],
  // Pairs a label with a control; set in code, not designed.
  label: ['htmlFor'],
  // An email field always wants the "email" autofill hint.
  email: ['autoComplete'],
  reset: ['onReset'],
  repeater: ['fields'],
  embeddedForm: ['formSchema'],
  tab: ['defaultTab'],
  // The wizard and its steps share a file: each lists the other's options.
  wizard: ['description'],
  wizardStep: ['allowSkip', 'finishLabel', 'nextLabel', 'prevLabel', 'showProgress', 'validateOnStep'],
  // Set by a host from its own data; a designed form has nothing to sort (LAY-24).
  headerCell: ['sortable', 'sortDirection'],
  signature: ['backgroundColor'],
  rating: ['allowHalf'],
  menu: ['icon'],
  link: ['icon'],
  breadcrumb: ['homeIcon'],
  heading: ['content'],
  placeholder: ['height', 'width'],
  progress: ['variant'],
  progressCircle: ['animated', 'trackColor'],
  container: ['borderRadius', 'margin'],
  date: [],
  datetime: ['minTime', 'maxTime'],
  qrcode: [],
  file: [],
};

function componentReads(file: string): Set<string> {
  const src = readFileSync(file, 'utf8');
  const keys = new Set<string>();
  for (const m of src.matchAll(/const\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*=\s*\(?\s*field\.props\b/gs)) {
    // Comments inside the destructuring are prose, not keys.
    const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const part of body.split(',')) {
      const k = /^\s*(\w+)/.exec(part);
      if (k && !part.trim().startsWith('...')) keys.add(k[1]);
    }
  }
  for (const m of src.matchAll(/field\.props\??\.(\w+)/g)) keys.add(m[1]);
  return keys;
}

describe('every option a component reads can be edited', () => {
  const files: Record<string, string> = {};
  for (const d of builtInDescriptors) {
    const comp = d.component as { displayName?: string; name?: string; render?: { name?: string } };
    const name = (comp.displayName ?? comp.render?.name ?? comp.name ?? '').replace(/\d+$/, '');
    for (const dir of ['fields', 'display', 'layout']) {
      const path = resolve(__dirname, '..', dir, `${name}.tsx`);
      try {
        readFileSync(path);
        files[d.type] = path;
      } catch {
        /* not in this folder */
      }
    }
  }

  it.each(builtInDescriptors.filter((d) => files[d.type]).map((d) => [d.type, d] as const))('%s', (type, d) => {
    const declared = new Set((d.properties ?? []).map((p) => p.key));
    const missing = [...componentReads(files[type])].filter(
      (k) => !SHARED.has(k) && !declared.has(k) && !(NOT_EDITABLE[type] ?? []).includes(k)
    );
    expect(missing, `${type} reads options the designer cannot edit`).toEqual([]);
  });
});
