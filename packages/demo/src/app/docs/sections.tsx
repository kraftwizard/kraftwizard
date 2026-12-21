import Link from 'next/link';
import { CodeBlock, ScrollArea } from '@kraftwizard/site-kit';

/**
 * The docs, as the design prototype writes them (internal/prototypes/
 * kraftwizard/forms-docs.html). Each `<section>` is one entry in the sidebar,
 * grouped by `data-group`; its `<h3>`s are the on-page contents.
 *
 * Every TypeScript sample here is compiled against the packages by
 * `components/src/test/docsSamples.test.ts`, and the facts it states are
 * checked by `docsAccuracy.test.ts`: keep `lang` and `label` before `code`.
 */
export function DocsSections() {
  return (
    <>
{/* ======================= Getting started ======================= */}
<section id="install" data-group="Getting started"><h2>Install</h2>
<p className="kws-lead">Rendering forms takes two MIT packages. The designer is one more package, licensed, and you only add it where people build forms.</p>
<CodeBlock lang="shell" label="Terminal" code={`npm install @kraftwizard/forms-core @kraftwizard/forms-components

# only where people build forms
npm install @kraftwizard/forms-builder`} />
<p><code>@kraftwizard/forms-core</code> is a peer dependency of the components and the designer, so your app has one copy of the form engine, and the field types you register are the ones both use.</p>
<ScrollArea className="kws-table-wrap" label="Packages"><table className="kws-table"><thead><tr><th>Package</th><th>What it is</th><th>Licence</th></tr></thead><tbody>
<tr><td><code>@kraftwizard/forms-core</code></td><td>The schema, form store, renderer, and the logic, validation, action and language engines</td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/forms-components</code></td><td>64 accessible field components</td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/forms-themes</code></td><td>Five CSS themes</td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/expressions</code></td><td>The evaluator for computed fields, with no <code>eval</code></td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/sanitize-dompurify</code></td><td>The sanitizer for fields that render HTML</td><td><span className="kws-pill is-mit">MIT</span></td></tr>
<tr><td><code>@kraftwizard/forms-builder</code></td><td>The drag-and-drop designer</td><td><span className="kws-pill is-paid">Licensed</span></td></tr>
</tbody></table></ScrollArea>
<h3>What you need</h3>
<ul>
  <li>React 18 or 19. Types are included, and every package ships ESM and CommonJS.</li>
  <li>Any bundler. Each release is installed from its tarballs and built in a fresh Vite app and a Next.js App Router app before it ships.</li>
  <li>Node.js 22 or later where the packages are installed, built or run on a server.</li>
  <li>TypeScript&apos;s <code>&quot;moduleResolution&quot;: &quot;bundler&quot;</code>, <code>&quot;node16&quot;</code> or <code>&quot;nodenext&quot;</code> for the subpath entries such as <code>@kraftwizard/forms-core/server/validate</code>; the old <code>&quot;node&quot;</code> resolution doesn&apos;t read a package&apos;s <code>exports</code>.</li>
</ul>
<h3>Register the components and import their styles</h3>
<p>Core draws no fields itself. Register the component set once, at startup or at module scope, and import its stylesheet beside it: the stylesheet is not a side effect of the JavaScript import, so your bundler can drop what you don&apos;t use.</p>
<CodeBlock lang="tsx" label="forms-setup.ts" code={`import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents(); // safe to call more than once`} />
<p>The stylesheet carries no global reset, and its classes apply only inside a form (<code>.kwf-root</code>). Your app&apos;s own <code>.hidden</code>, <code>.flex</code> or <code>.container</code> keep doing what they did before.</p>
<h3>Which stylesheet?</h3>
<p><code>styles.css</code> is the default. Its rules are in no cascade layer, so inside a form they beat your app&apos;s global <code>button</code> and <code>input</code> styles or a reset. On Tailwind v4, or any app that uses cascade layers, import <code>styles.layer.css</code> from the components and the designer instead: the same rules in a <code>kwf</code> layer after <code>base</code> and before <code>components</code> and <code>utilities</code>, so your utilities on a field win and Tailwind&apos;s Preflight doesn&apos;t restyle the form. Import it before your own CSS, so its first line sets the layers&apos; order, or start your CSS with <code>@layer theme, base, kwf, components, utilities;</code>.</p>
<CodeBlock lang="css" label="app.css" code={`@import '@kraftwizard/forms-components/styles.layer.css';
@import '@kraftwizard/forms-builder/styles.layer.css';
@import 'tailwindcss';`} />
</section>

<section id="render" data-group="Getting started"><h2>Render a form</h2>
<p className="kws-lead">A form is a JSON schema. Give it to <code>&lt;KraftForm&gt;</code> and you get validation, conditional logic and accessible markup, with nothing else to wire up.</p>
<CodeBlock lang="tsx" label="Contact.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();

const schema = {
  id: 'contact',
  version: '1.0.0',
  fields: [
    {
      id: 'f1',
      name: 'fullName',
      type: 'text',
      props: { label: 'Your name', required: true },
      validation: [{ type: 'required', message: 'Name is required' }],
    },
    {
      id: 'f2',
      name: 'email',
      type: 'email',
      props: { label: 'Email address', placeholder: 'name@example.com' },
      validation: [{ type: 'email', message: 'Invalid email address' }],
    },
    {
      id: 'f3',
      name: 'message',
      type: 'textarea',
      props: { label: 'Message', rows: 4 },
    },
    { id: 'f4', type: 'button', props: { label: 'Send', buttonType: 'submit' } },
  ],
};

export function Contact() {
  return <KraftForm schema={schema} handlers={{ onSubmit: (v) => console.log(v) }} />;
}`} />
<p>Submitting logs <code>{'{'} fullName: &apos;…&apos;, email: &apos;…&apos;, message: &apos;…&apos; {'}'}</code>: the values, keyed by each field&apos;s <code>name</code>, once every field is valid. One submit runs at a time, so a double click doesn&apos;t post twice, and what it sends is what it checked: a value typed while a slow validator was still checking is checked too before anything is sent.</p>
<p>Keep the schema object stable: at module scope, in state, or in <code>useMemo</code>. A schema written inline in the JSX is a new object on every render. The form keeps what the user typed, because it compares the schema&apos;s content, but it reads the whole schema to do so and every field renders again with the parent, at a cost that grows with the form.</p>
<h3>Give every field a name</h3>
<p><code>id</code> is opaque, and the designer generates it. <code>name</code> is the key a value is submitted under, what an error is reported against, and what conditions and expressions refer to. A field without a name submits under its id, as <code>{'{'}&quot;text-1738169400123&quot;: &quot;…&quot;{'}'}</code>, which no backend can use. The designer derives a name from the label for you; when you write a schema by hand, set one.</p>
<p>The label lives in <code>props</code> with the field&apos;s other settings. A label set beside <code>type</code> is ignored, and the field renders without one.</p>
<CodeBlock lang="tsx" label="field.ts" code={`// Wrong: submits under "field-1" and renders with no label
{ id: 'field-1', type: 'email', label: 'Work email' }

// Right
{ id: 'field-1', name: 'workEmail', type: 'email',
  props: { label: 'Work email', required: true } }`} />
<h3>Add a submit button</h3>
<p>A button is a field like any other. It submits the form only with <code>buttonType: &apos;submit&apos;</code>. <code>&apos;reset&apos;</code> clears the form, and the default, <code>&apos;button&apos;</code>, does neither.</p>
<h3>Put fields side by side</h3>
<p>Fields stack one per row. <code>columnSpan</code> gives a field a share of a twelve-column grid; consecutive fields share a row until the twelve columns are used up. Containers such as <code>panel</code>, <code>card</code> and <code>wizardStep</code> lay their children out on the same grid.</p>
<CodeBlock lang="tsx" label="layout.ts" code={`fields: [
  { id: 'f1', name: 'firstName', type: 'text',
    props: { label: 'First name', columnSpan: 6 } },   // half
  { id: 'f2', name: 'lastName', type: 'text',
    props: { label: 'Last name', columnSpan: 6 } },    // half
  { id: 'f3', name: 'email', type: 'email',
    props: { label: 'Email', columnSpan: 8 } },        // two thirds
  { id: 'f4', name: 'phone', type: 'phone',
    props: { label: 'Phone', columnSpan: 4 } },        // one third
]`} />
<h3>Handle what happens</h3>
<ScrollArea className="kws-table-wrap" label="Handle what happens"><table className="kws-table"><thead><tr><th>Handler</th><th>Called</th></tr></thead><tbody>
<tr><td><code>handlers.onSubmit(values)</code></td><td>Once every field is valid, with the values keyed by name. Also available as the <code>onSubmit</code> prop.</td></tr>
<tr><td><code>handlers.onChange(values)</code></td><td>After every change, with all the values.</td></tr>
<tr><td><code>handlers.onError(errors)</code></td><td>When validation stops a submit, with errors keyed by name, or when <code>onSubmit</code> throws, as <code>{'{'} _form: message {'}'}</code>.</td></tr>
<tr><td><code>handlers.onRenderError(error, field?)</code></td><td>When a field throws while rendering. That field shows a short notice and the rest of the form keeps working. <code>field</code> is missing when the whole form could not render. Send these to your error tracker.</td></tr>
</tbody></table></ScrollArea>
<h3>Edit an existing record</h3>
<p>Pass the record as <code>initialValues</code>. If it arrives after the form is on screen, it is loaded as long as the user hasn&apos;t started editing. To drive the form from outside, take a handle with <code>formRef</code>:</p>
<CodeBlock lang="tsx" label="EditCustomer.tsx" code={`import { useRef } from 'react';
import { KraftForm, type FormHandle } from '@kraftwizard/forms-core';

export function EditCustomer({ customer }: { customer?: Record<string, unknown> }) {
  const form = useRef<FormHandle>(null);
  return (
    <>
      <KraftForm schema={schema} initialValues={customer} formRef={form} onSubmit={save} />
      <button onClick={() => form.current?.reset(customer)}>Discard changes</button>
    </>
  );
}`} />
<p>The handle has <code>getValues()</code>, <code>setValues(values)</code>, <code>reset(values?)</code>, <code>validate()</code> and <code>submit()</code>.</p>
<h3>Check a schema before you trust it</h3>
<p>A schema is data. It may come from your database, an API or another user, so check it before you render or store it:</p>
<CodeBlock lang="tsx" label="check.ts" code={`import { validateSchema } from '@kraftwizard/forms-core';

const { valid, issues } = validateSchema(json);
// issues: [{ path: 'fields[3].name', code: 'duplicate-key', severity: 'error', message: '…' }]`} />
<p>It reports missing or malformed fields, duplicate ids, two fields sharing one name, unregistered types, unknown rule types, operators and actions, references to no field, and computed fields whose dependencies loop. In development builds the form logs these for every schema it renders.</p>
<p>For form files, the package ships a JSON Schema, so your editor or CI checks a form as it is written:</p>
<CodeBlock lang="json" label="contact.form.json" code={`{
  "$schema": "./node_modules/@kraftwizard/forms-core/schema.json",
  "id": "contact",
  "version": "1.0.0",
  "fields": []
}`} />
</section>

<section id="embed" data-group="Getting started"><h2>Embed the builder</h2>
<p className="kws-lead">Mount the designer where your users build forms. It hands you the schema on save, and your app owns the database and everything around the designer. Between saves it keeps a draft in the browser&apos;s <code>localStorage</code>, offered back when the same form is opened again (<code>storageKey</code>, <code>autosave</code>).</p>
<CodeBlock lang="tsx" label="Designer.tsx" code={`'use client';

import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function Designer() {
  return (
    <FormBuilder
      onSave={async (schema) => {
        await fetch('/api/forms', { method: 'POST', body: JSON.stringify(schema) });
      }}
    />
  );
}`} />
<p>The designer registers the built-in field types itself. Those two stylesheets are all it needs. Your app doesn&apos;t have to run Tailwind or scan the package, and nothing in them restyles the rest of your page. <Link href="/builder">Try the designer full screen</Link>.</p>
<h3>It fits the space you give it</h3>
<p>The designer lays itself out by its own width, not the window&apos;s, so it works in a full page, a tab or a modal. From 1,180 px both side panels are docked. Between 900 and 1,179 px the palette becomes a drawer. Below 900 px both panels are drawers, and the toolbar&apos;s secondary actions move into a More menu.</p>
<h3>In Next.js</h3>
<p>Import it in a client component. The bundles carry their own <code>&quot;use client&quot;</code> banner, so no <code>dynamic()</code> wrapper is needed: the designer renders on the server, and restores its draft and checks its licence once it has mounted.</p>
<CodeBlock lang="tsx" label="app/builder/page.tsx" code={`'use client';

import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function BuilderPage() {
  return (
    <div style={{ height: '100vh' }}>
      <FormBuilder onChange={(schema) => console.log(schema)} />
    </div>
  );
}`} />
<h3>Open a saved form</h3>
<p>Pass it as <code>initialSchema</code>. That replaces what the designer held, with a fresh undo history. Passing a form with another <code>id</code> opens that one; a re-render with the same form keeps the user&apos;s edits. <code>onChange</code> fires after every change the user makes, never for the form you opened. See <a href="#saving">Saving to your own backend</a> for drafts and per-user keys.</p>
<h3>What your users get</h3>
<ul>
  <li><strong>A canvas of your real components.</strong> The designer mounts the renderer in design mode and adds selection around each field, so the canvas, the preview, the published form and the PDF are one code path.</li>
  <li><strong>Five panels.</strong> Main (label, name, placeholder, help, size, default and the type&apos;s own settings), Style (span on the twelve-column grid, margins, colours), Actions (what runs on change, blur and focus), Rules (validation, and conditions on any other field, with “and” and “or” conditions and an “otherwise”) and Translate, for the field&apos;s text in other languages.</li>
  <li><strong>Templates.</strong> Five starters: validation and row layout, conditional logic, a multi-step wizard, containers and repeaters, and dependent selects. Pass your own as <code>templates</code>, a list of <code>{'{'} id, name, description?, schema {'}'}</code> or a function that fetches one, and they show above the starters; <code>builtInTemplates={'{'}false{'}'}</code> leaves only yours.</li>
  <li><strong>Worksheets.</strong> Selecting a <code>table</code> edits each column&apos;s kind (entry, read-only or calculated), formula, with what is wrong with it as you type, required, unit, decimals and total, a grid of <code>fixedRows</code> presets, and the <code>columnGroups</code> above the columns.</li>
  <li><strong>Calculations.</strong> A field&apos;s Main tab turns on <code>computed</code>, with its formula and what is wrong with it as you type, <code>blankWhen</code> and <code>displayOnly</code>, and marks it <code>sensitive</code>.</li>
  <li><strong>Document details.</strong> With no field selected, the inspector writes a controlled document&apos;s number, revision, issue date, header and footer to <code>schema.document</code>; with all of them empty there is no <code>document</code>.</li>
  <li><strong>Generated code.</strong> A React component in TypeScript or JavaScript, and a Zod schema that parses exactly what the form posts.</li>
  <li><strong>The form as JSON.</strong> <strong>Edit JSON</strong> in the toolbar opens the schema as text, with line numbers. What <code>validateSchema</code> finds, formulas included, and where the text stops being JSON, shows as you type; <strong>Apply</strong> puts the form on the canvas as one step to undo, and stays off while there are errors. Warnings, such as an unregistered type, don&apos;t stop it.</li>
  <li><strong>A theme editor</strong> that writes <code>--kwf-*</code> tokens into <code>schema.settings.theme</code>, so the theme travels with the form, plus a PDF export.</li>
</ul>
<h3>Keyboard</h3>
<p>Shortcuts act only on keys pressed inside the designer: not elsewhere on your page, not in its dialogs, and not while someone types in a text field.</p>
<ScrollArea className="kws-table-wrap" label="Keyboard"><table className="kws-table"><thead><tr><th>Keys</th><th>Does</th></tr></thead><tbody>
<tr><td><code>Tab</code></td><td>Next field on the canvas, then the selected field&apos;s controls</td></tr>
<tr><td><code>Enter</code> / <code>Space</code></td><td>Select the focused field</td></tr>
<tr><td><code>Space</code> on the drag handle, arrows, <code>Space</code></td><td>Move a field without a mouse (<code>Esc</code> cancels)</td></tr>
<tr><td><code>Alt</code> + <code>↑</code> / <code>↓</code></td><td>Move the selected field up or down one place</td></tr>
<tr><td><code>Cmd/Ctrl</code> + <code>Z</code>, <code>Shift</code> + <code>Cmd/Ctrl</code> + <code>Z</code></td><td>Undo, redo</td></tr>
<tr><td><code>Cmd/Ctrl</code> + <code>D</code></td><td>Duplicate</td></tr>
<tr><td><code>Cmd/Ctrl</code> + <code>C</code> / <code>V</code></td><td>Copy, paste a field</td></tr>
<tr><td><code>Delete</code> / <code>Backspace</code></td><td>Delete the focused field, else the selected one</td></tr>
<tr><td><code>Esc</code></td><td>Deselect</td></tr>
</tbody></table></ScrollArea>
</section>

{/* ======================= Guides ======================= */}
<section id="saving" data-group="Guides"><h2>Saving to your own backend</h2>
<p className="kws-lead">KraftWizard stores nothing. Two things travel to your server: the form definitions people design, and the answers people submit.</p>
<h3>Save the form definition</h3>
<p>The designer calls <code>onSave</code> with the whole schema. Store it as JSON; a JSON column is enough.</p>
<CodeBlock lang="tsx" label="FormEditor.tsx" code={`import { FormBuilder } from '@kraftwizard/forms-builder';

export function FormEditor({ form, user }) {
  return (
    <FormBuilder
      initialSchema={form.schema}
      storageKey={\`drafts:\${user.id}:\${form.id}\`}
      onSave={async (schema) => {
        await fetch(\`/api/forms/\${form.id}\`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(schema),
        });
      }}
    />
  );
}`} />
<p>On the server, check the schema with <code>validateSchema</code> before you store it, and reject it with its issues if it isn&apos;t valid.</p>
<CodeBlock lang="tsx" label="server/forms.ts" code={`import { validateSchema } from '@kraftwizard/forms-core/server';
import { registerAllComponents } from '@kraftwizard/forms-components';

registerAllComponents(); // so the check knows every field type

export async function saveForm(id: string, body: unknown) {
  const { valid, issues } = validateSchema(body);
  if (!valid) return { status: 422, issues };
  save({ id, schema: body }); // your database
  return { status: 204 };
}`} />
<h3>Drafts</h3>
<p>The designer autosaves a draft to <code>localStorage</code> and reopens it on the next visit, unless you pass <code>initialSchema</code>. That is a safety net for a refresh, not storage. The key defaults to <code>kraftwizard.forms.builder.draft</code>; in an app with accounts, give each user and form their own, and clear it on sign-out, so a shared computer never hands one person another&apos;s unsaved form.</p>
<CodeBlock lang="tsx" label="sign-out.ts" code={`import { clearBuilderDraft } from '@kraftwizard/forms-builder';

clearBuilderDraft(\`drafts:\${user.id}:\${form.id}\`);`} />
<p><code>autosave={'{'}false{'}'}</code> turns drafts off.</p>
<h3>Save the answers</h3>
<p><code>onSubmit</code> receives the values keyed by field name, after validation. Values that conditions hide are left out, so post what you receive.</p>
<CodeBlock lang="tsx" label="Signup.tsx" code={`<KraftForm
  schema={schema}
  handlers={{
    onSubmit: (values) =>
      fetch('/api/signups', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(values),
      }),
  }}
/>`} />
<h3>Files</h3>
<p>A file field&apos;s value is a list of <code>{'{'} name, size, type, file {'}'}</code>, where <code>file</code> is the browser&apos;s <code>File</code>. <code>JSON.stringify</code> writes a <code>File</code> as <code>{'{'}{'}'}</code>, so post a form with files as <code>FormData</code>:</p>
<CodeBlock lang="tsx" label="Apply.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
import { toFormData } from '@kraftwizard/forms-components';

<KraftForm
  schema={schema}
  handlers={{ onSubmit: (values) => fetch('/api/apply', { method: 'POST', body: toFormData(values) }) }}
/>;`} />
<p>Each file goes under its field&apos;s name, or its item path inside a repeater (<code>lines.0.doc</code>). <code>accept</code> and <code>maxSize</code> are checked in the browser only, so check uploads on the server as well. On the server, <code>fromFormData(schema, await request.formData())</code> from <code>@kraftwizard/forms-core/server/validate</code> gives the values back as the form held them, numbers, ticks, choices, lists and files included, ready for <code>validateValues</code>.</p>
<h3>Errors your server finds</h3>
<p>An action can ask your server about a field and put the answer on it. The error stays until the user changes that field, and until then it blocks submit:</p>
<CodeBlock lang="tsx" label="email-check.ts" code={`import { registerAction } from '@kraftwizard/forms-core';

registerAction('checkEmailFree', async (ctx) => {
  const res = await fetch(\`/api/accounts/exists?email=\${encodeURIComponent(String(ctx.value))}\`);
  const { exists } = await res.json();
  ctx.setError(ctx.fieldId, exists ? 'That address already has an account' : undefined);
});

// On the email field:
// actions: { onBlur: [{ type: 'checkEmailFree' }] }`} />
<p>For errors your server returns after a submit, see <a href="#server-validation">Server-side validation</a>.</p>
</section>

<section id="theming" data-group="Guides"><h2>Theming and dark mode</h2>
<p className="kws-lead">Forms take your brand, not ours. Pick a theme, follow the system&apos;s dark mode, or set the tokens yourself.</p>
<h3>Pick a theme</h3>
<p>Five themes ship as plain CSS: <code>default</code>, <code>dark</code>, <code>material</code>, <code>bootstrap</code> and <code>compact</code>. Import the ones you use after the component styles, and name one on the form.</p>
<CodeBlock lang="tsx" label="Signup.tsx" code={`import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-themes/default.css';
import '@kraftwizard/forms-themes/material.css';
import { KraftForm } from '@kraftwizard/forms-core';

export const Signup = () => <KraftForm schema={schema} theme="material" />;`} />
<p>Themes are scoped to <code>[data-kwf-theme=&quot;&lt;name&gt;&quot;]</code>, not <code>:root</code>, so two forms on one page can use different themes. <code>default.css</code> is the base the others adjust, so import it whatever else you use.</p>
<h3>Dark mode</h3>
<p>Forms follow the operating system through <code>prefers-color-scheme</code>. To force one, pass <code>colorScheme</code>:</p>
<CodeBlock lang="tsx" label="Settings.tsx" code={`<KraftForm schema={schema} colorScheme="light" />`} />
<h3>Your own theme</h3>
<p>A theme is a set of <code>--kwf-*</code> custom properties, with no build step:</p>
<CodeBlock lang="css" label="brand.css" code={`[data-kwf-theme='brand'] {
  --kwf-primary: #6d28d9;
  --kwf-primary-hover: #5b21b6;
  --kwf-background: #ffffff;
  --kwf-surface: #faf5ff;
  --kwf-border: #e9d5ff; /* dividers and cards */
  --kwf-control-border: #8b5cf6; /* inputs, checkboxes, switches */
  --kwf-text: #1e1b4b;
  --kwf-text-secondary: #6b7280;
  --kwf-text-placeholder: #6b7280;
  --kwf-error: #dc2626; /* invalid borders */
  --kwf-error-text: #b91c1c; /* error messages */
  --kwf-radius: 10px;
  --kwf-spacing: 8px;
  --kwf-font-family: 'Inter', system-ui, sans-serif;
}`} />
<p>Then pass its name as the <code>theme</code> prop, or pass tokens inline, as the designer&apos;s theme editor does: <code>theme={'{'}{'{'} primary: &apos;#6d28d9&apos;, radius: &apos;10px&apos; {'}'}{'}'}</code>. A theme saved in <code>schema.settings.theme</code> travels with the form; a <code>theme</code> prop wins over it. The <code>--kwf-*</code> names are public API and follow semver.</p>
<h3>Keep it readable</h3>
<p>The shipped themes meet WCAG AA in light and dark, and a test checks every pairing. Keep a custom theme to the same ratios:</p>
<ul>
  <li><code>--kwf-control-border</code>, the edge of an input, select, checkbox or switch: 3:1 against the background. <code>--kwf-border</code> is for dividers and cards.</li>
  <li><code>--kwf-text-placeholder</code>: 4.5:1.</li>
  <li><code>--kwf-success-text</code>, <code>--kwf-warning-text</code>, <code>--kwf-error-text</code> and <code>--kwf-info-text</code>, text in a status colour: 4.5:1 on the background and on the status colour&apos;s tint.</li>
</ul>
<h3>One field</h3>
<p>A field&apos;s <code>className</code> and <code>style</code> apply to its wrapper. Its <code>color</code> and <code>backgroundColor</code> props override <code>--kwf-text</code> and <code>--kwf-background</code> for it, so the label, the control and any nested field follow.</p>
<h3>The designer&apos;s own theme</h3>
<p><code>&lt;FormBuilder theme=&quot;dark&quot; /&gt;</code> sets the designer&apos;s light or dark look. Its Theme panel edits the theme of the form being designed.</p>
</section>

<section id="i18n" data-group="Guides"><h2>Languages and right-to-left</h2>
<p className="kws-lead"><code>locale</code> sets the language of everything the form writes itself, such as buttons, calendars and validation messages, and its direction.</p>
<CodeBlock lang="tsx" label="Contacto.tsx" code={`<KraftForm schema={schema} locale="es" />`} />
<p>English, Spanish and French ship with the package. A schema can carry its own language in <code>settings.locale</code>; the prop wins over it. Messages already on screen switch when the language does.</p>
<h3>Spanish and French from the first paint</h3>
<p>English is built in. Spanish and French come in an entry of their own, so a page of English forms never downloads them. Import it once at startup to have them at the first paint, server rendering included:</p>
<CodeBlock lang="ts" label="forms-setup.ts" code={`import '@kraftwizard/forms-core/locales';`} />
<p>Without it they load the first time a form asks for <code>es</code> or <code>fr</code>: the form shows English until they arrive and then switches, and a development build says so in the console. The designer imports them itself, and server-side validation fetches them for the first check that asks.</p>
<h3>The form&apos;s own text</h3>
<p>Labels, placeholders, help, option labels and your rules&apos; messages are translated in the schema, under each field&apos;s <code>translations</code>, by locale tag; the form&apos;s title and description under <code>settings.translations</code>. The form reads its locale&apos;s entry by exact tag, else language, else the text as written, on the server too.</p>
<CodeBlock lang="json" label="A translated field" code={`{
  "id": "size", "type": "select",
  "props": { "label": "Size", "options": [{ "value": 1, "label": "Small" }] },
  "translations": { "es": { "label": "Talla", "options": { "1": "Pequeña" } } }
}`} />
<p>The designer writes them. Its inspector&apos;s <strong>Translate</strong> tab offers the languages registered and those the form already has text in, or one you add by tag; it lists the selected field&apos;s label, placeholder, help, tooltip and other text settings, its option labels and its rules&apos; messages, each with the text as written as its hint, and marks and counts what is not translated yet, for the field and for the whole form. With no field selected, the form&apos;s title and description are translated the same way. Each edit is one step to undo; a cleared value takes its key away, and a language with no text writes nothing. Set the form&apos;s language (<code>settings.locale</code>) to see a translation on the canvas and in Preview.</p>
<h3>Add a language</h3>
<CodeBlock lang="tsx" label="locales/de.ts" code={`import { KraftForm, registerLocale } from '@kraftwizard/forms-core';

registerLocale({
  code: 'de-DE',
  name: 'Deutsch',
  direction: 'ltr',
  dateFormat: 'DD.MM.YYYY',
  timeFormat: 'HH:mm',
  numberFormat: {
    decimalSeparator: ',',
    thousandsSeparator: '.',
    currencySymbol: '€',
    currencyPosition: 'after'
  },
  translations: {
    ui: { selectDate: 'Datum wählen…', clear: 'Leeren' },
    validation: { required: 'Pflichtfeld' }
  }
});

<KraftForm schema={germanSchema} locale="de-DE" />`} />
<p>A code finds its exact locale, else its language, else any locale of that language: <code>de-AT</code> uses <code>de-DE</code>, and <code>es_ES</code> reads as <code>es-ES</code>. A message can have plural forms, chosen by its <code>count</code>: <code>{'{'} one: &apos;{'{'}count{'}'} item&apos;, other: &apos;{'{'}count{'}'} items&apos; {'}'}</code>.</p>
<h3>Right to left</h3>
<p>Direction follows the language. Arabic, Hebrew, Persian and Urdu forms lay out right to left whether or not you registered a locale for them; <code>settings.direction</code> overrides it. A right-to-left form also prints mirrored to PDF, with Hebrew and Arabic in reading order.</p>
<h3>Your own text</h3>
<p>Labels, placeholders and help are the strings in your schema, so a form in several languages is one schema per language.</p>
<h3>Values don&apos;t change with the language</h3>
<ul>
  <li>Dates are calendar dates, <code>YYYY-MM-DD</code>, and date-times are local wall-clock time, <code>YYYY-MM-DDTHH:mm</code>. Neither shifts with the user&apos;s time zone. Use <code>parseLocalDate</code> and <code>formatLocalDate</code> rather than <code>new Date(&apos;YYYY-MM-DD&apos;)</code>, which parses as UTC.</li>
  <li>Phone numbers are E.164, such as <code>+919876543210</code>.</li>
  <li>Option values keep their type: <code>{'{'} value: 1 {'}'}</code> submits <code>1</code>.</li>
</ul>
</section>

<section id="custom-components" data-group="Guides"><h2>Custom components</h2>
<p className="kws-lead">Register your own field type and it works everywhere the built-ins do: the renderer, the designer&apos;s palette and properties panel, and the PDF export all read the same registry.</p>
<CodeBlock lang="tsx" label="ColourSwatch.tsx" code={`import { registerFieldType, type FieldComponentProps } from '@kraftwizard/forms-core';

function ColourSwatch({ field, value, onChange, error }: FieldComponentProps<string>) {
  return (
    <div className="kwf-field">
      <label className="kwf-label" htmlFor={field.id}>
        {field.props?.label as string}
      </label>
      <input
        id={field.id}
        type="color"
        className="kwf-input"
        value={(value as string) ?? '#000000'}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="kwf-error-message" role="alert">{error}</p>}
    </div>
  );
}

registerFieldType({
  type: 'colourSwatch',
  component: ColourSwatch,
  label: 'Colour swatch',   // shown in the palette
  category: 'field',
  defaultValue: '#000000',
  a11yFixture: { label: 'Colour' },
});`} />
<h3>Settings in the designer</h3>
<p>Describe the type&apos;s settings and the designer generates its properties panel. <code>supports</code> says which shared settings apply, and <code>impliedRules</code> turns props into validation every field of the type carries.</p>
<CodeBlock lang="tsx" label="rating.ts" code={`registerFieldType({
  type: 'rating',
  component: RatingField,
  label: 'Rating',
  category: 'field',
  properties: [
    { key: 'max', label: 'Number of stars', kind: 'number', min: 1, max: 10 },
    { key: 'icon', label: 'Icon', kind: 'select', choices: [
      { value: 'star', label: 'Star' }, { value: 'heart', label: 'Heart' },
    ] },
  ],
  // Which shared settings apply; defaults follow \`isInput\`.
  supports: { placeholder: false, size: false },
  // Rules every field of this type carries, derived from its props.
  impliedRules: (props) => (props.max ? [{ type: 'max', value: props.max }] : []),
});`} />
<h3>Descriptor keys</h3>
<ScrollArea className="kws-table-wrap" label="Descriptor keys"><table className="kws-table"><thead><tr><th>Key</th><th>Meaning</th></tr></thead><tbody>
<tr><td><code>isInput</code></td><td>Holds a value. Set false for static content, which is then left out of values, validation and submission.</td></tr>
<tr><td><code>isContainer</code></td><td>Accepts child fields.</td></tr>
<tr><td><code>ownsChildLayout</code></td><td>For containers that place their own children. Leave unset to get the twelve-column grid.</td></tr>
<tr><td><code>ownsChildValues</code></td><td>For containers whose children are a template, like the repeater. Their values live inside the container&apos;s own value.</td></tr>
<tr><td><code>allowedChildTypes</code></td><td>The only child types this container renders, such as Tabs holding only Tab.</td></tr>
<tr><td><code>allowedParentTypes</code></td><td>Where the type belongs, such as a Tab only inside Tabs. The designer moves it there.</td></tr>
<tr><td><code>starterChildren</code></td><td>What a new instance starts with, so a freshly placed container is usable.</td></tr>
<tr><td><code>labelPlacement</code></td><td><code>inline</code> for controls that carry their label beside them, like a checkbox.</td></tr>
<tr><td><code>properties</code></td><td>The settings the designer offers for the type.</td></tr>
<tr><td><code>supports</code></td><td>Which shared settings apply: placeholder, size, tooltip, read-only and so on.</td></tr>
<tr><td><code>impliedRules</code></td><td>Validation every field of the type carries, from its props.</td></tr>
<tr><td><code>defaultProps</code></td><td>Merged beneath a field&apos;s own props.</td></tr>
<tr><td><code>formatValue</code></td><td>The value as plain text, for PDF and CSV export.</td></tr>
<tr><td><code>a11yFixture</code></td><td>Minimal props to render the type in a test. The label and axe suites use it for every registered type.</td></tr>
</tbody></table></ScrollArea>
<h3>Typed props</h3>
<p>Add your types to <code>FieldPropsMap</code> for type-safe <code>props</code>, and author fields with <code>defineField</code> where you want the narrowing:</p>
<CodeBlock lang="tsx" label="kraftwizard-forms.d.ts" code={`declare module '@kraftwizard/forms-core' {
  interface FieldPropsMap {
    rating: { max: number; icon?: 'star' | 'heart' };
  }
}`} />
<p>A component that needs form state beyond its own props reads it with <code>useFormState</code>, which re-renders only when the slice it selects changes: <code>const submitCount = useFormState((s) =&gt; s.submitCount);</code></p>
<h3>Your own actions</h3>
<p>Actions run on a field&apos;s <code>onChange</code>, <code>onBlur</code>, <code>onFocus</code> and <code>onClick</code>. Registered actions appear in the designer&apos;s Actions panel. The built-in <code>log</code> prints only what an unfinished response keeps: a password or a field marked <code>sensitive</code> shows as <code>[sensitive]</code>.</p>
<CodeBlock lang="tsx" label="postcode.ts" code={`import { registerAction } from '@kraftwizard/forms-core';

registerAction('lookupPostcode', async (ctx) => {
  const res = await fetch(\`/api/postcode/\${ctx.value}\`);
  const { city } = await res.json();
  ctx.setValue('city', city);
});

// Then, on a field:
// actions: { onBlur: [{ type: 'lookupPostcode' }] }`} />
<p>To scope an action to one form, pass it in <code>&lt;KraftForm actions={'{'}{'{'} lookupPostcode {'}'}{'}'} /&gt;</code> instead.</p>
<h3>Your own validators</h3>
<CodeBlock lang="tsx" label="password.ts" code={`import { registerValidator, type FieldDefinition } from '@kraftwizard/forms-core';

// A validator returns the message to show, or undefined when the value is
// valid. It is given the value, its rule and all of the form's values.
registerValidator('passwordStrength', (value, rule) => {
  const text = String(value ?? '');
  const kinds = [/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(text)).length;
  const needed = typeof rule.value === 'number' ? rule.value : 3;
  return kinds >= needed ? undefined : rule.message ?? 'Use a mix of letters, numbers and symbols';
});

// Use it in a field
const password: FieldDefinition = {
  id: 'password',
  type: 'password',
  validation: [
    { type: 'required' },
    {
      type: 'custom',
      validator: 'passwordStrength',
      value: 3,
      message: 'Use at least three of: upper case, lower case, a number, a symbol'
    }
  ]
};`} />
<p>Register validators before a form is shown. A rule naming one that isn&apos;t registered fails with “This field could not be checked”, and the console says which name is missing.</p>
<h3>Limit the palette</h3>
<p><code>paletteFilter</code> decides which registered types the designer offers, such as hiding signature fields from one customer&apos;s users. Types you register appear on their own.</p>
<p><code>propertyEditors</code> puts your own control in the inspector for a setting, by its key (<code>placeholder</code>) or by type and key (<code>rating.max</code>, which wins). Your component gets <code>{'{'} field, name, value, onChange, id, label {'}'}</code>; <code>onChange</code> is one change to undo, and the inspector&apos;s label names the control with <code>id</code>. By type and key, a setting the type doesn&apos;t declare is added under More settings. <code>slots</code> places your own panels: <code>toolbar</code> at the end of the toolbar, and <code>inspector(field)</code> at the foot of the inspector, given <code>null</code> for the form&apos;s own settings.</p>
</section>

<section id="logic" data-group="Guides"><h2>Logic and expressions</h2>
<p className="kws-lead">Conditions show, hide, enable or set fields from other fields&apos; answers. Computed fields derive a value from an expression. Both are data in the schema, never code.</p>
<h3>Show a field when another has a value</h3>
<CodeBlock lang="tsx" label="company.ts" code={`{
  id: 'f3', name: 'companyName', type: 'text',
  props: { label: 'Company name' },
  conditions: [
    {
      when: { field: 'accountType', operator: 'equals', value: 'business' },
      then: { action: 'show' },
      else: { action: 'hide' },
    },
  ],
}`} />
<p>Operators: <code>equals</code>, <code>notEquals</code>, <code>contains</code>, <code>notContains</code>, <code>startsWith</code>, <code>endsWith</code>, <code>matches</code>, <code>gt</code>, <code>gte</code>, <code>lt</code>, <code>lte</code>, <code>isEmpty</code> and <code>isNotEmpty</code>, plus long-form aliases of the four comparisons. Actions: <code>show</code>, <code>hide</code>, <code>enable</code>, <code>disable</code>, <code>setValue</code> and <code>setProps</code>.</p>
<h3>Combine conditions</h3>
<p>Nest with <code>and</code> and <code>or</code>, which evaluate as <code>(base AND all(and)) OR any(or)</code>:</p>
<CodeBlock lang="tsx" label="when.ts" code={`when: {
  field: 'country', operator: 'equals', value: 'US',
  and: [{ field: 'age', operator: 'gte', value: 21 }],
}`} />
<p>A rule acts on the field it is written on, unless a branch names another with <code>target</code>, by id or name. A rule whose <code>when.field</code> is empty is skipped.</p>
<p>The designer&apos;s Rules tab builds all of this: <strong>+ And</strong> and <strong>+ Or</strong> on a condition add to its <code>and</code> and <code>or</code>, two levels deep, and <strong>Otherwise</strong> sets the rule&apos;s <code>else</code>. A rule you don&apos;t change keeps its shape, with no empty lists added.</p>
<h3>What hidden and disabled mean</h3>
<ul>
  <li>A <code>show</code> or <code>enable</code> rule with no <code>else</code> also means “and otherwise not”: the field stays hidden or disabled until the rule holds.</li>
  <li>A hidden field, or one inside a hidden container, is not validated, and its value is left out of what <code>onSubmit</code> receives. Set <code>settings.submitHiddenFields: true</code> to submit hidden values anyway.</li>
  <li>A hidden field reads as empty to other fields&apos; conditions and to computed fields, whatever it still holds, and so does a field hidden because of it. A tick box that hides with <code>true</code> in it no longer keeps the field it controls on screen, and a server checking the submission sees the same form the browser did.</li>
  <li>A disabled field is not validated, as in HTML, but its value is still submitted.</li>
  <li><code>setProps</code> changes validation too: <code>{'{'} required: true {'}'}</code> makes the field required, and props such as <code>min</code> or <code>pattern</code> bring their rules.</li>
</ul>
<h3>Worksheets</h3>
<p>A <code>table</code> with <code>fixedRows</code> holds a technical worksheet. Its rows are presets by column id, and each column has a <code>kind</code>: <code>entry</code> by default, <code>readOnly</code> from the presets, or <code>computed</code> from an <code>expression</code> over the row&apos;s cells and the form&apos;s fields, worked out by the form and again by <code>validateValues</code>. A column&apos;s <code>total</code> adds a footer, <code>unit</code> and <code>decimals</code> set how it reads, and <code>columnGroups</code> adds headers above the columns. On a narrow form each row becomes a card.</p>
<CodeBlock lang="json" label="A weighted reading" code={`{
  "id": "readings", "name": "readings", "type": "table",
  "props": {
    "label": "Readings",
    "columns": [
      { "id": "minutes", "header": "Minutes", "kind": "readOnly", "type": "number" },
      { "id": "load", "header": "Load", "type": "number", "unit": "kN", "required": true },
      { "id": "weight", "header": "Weight", "kind": "readOnly", "type": "number" },
      { "id": "weighted", "header": "Weighted", "kind": "computed", "expression": "load * weight", "total": "sum" }
    ],
    "fixedRows": [{ "minutes": 0, "weight": 1 }, { "minutes": 30, "weight": 2 }]
  }
}`} />
<p>A blank reading isn&apos;t 0: a row stays blank until the cells it names are filled, and a computed field lists what it needs in <code>blankWhen</code> (<code>readings.weighted</code> for a column). Read a column from a formula with <code>sumOf(readings, &quot;weighted&quot;)</code>, and give a computed field <code>displayOnly</code> to show a result rather than an input. A form that is a controlled document carries <code>document: {'{'} number, revision, issued, header, footer {'}'}</code>.</p>
<p>Check a worksheet&apos;s formulas before anyone fills it in with <code>validateSchema(schema, {'{'} expressions: schemaExpressionIssues {'}'})</code>, from <code>@kraftwizard/expressions/checks</code>: what doesn&apos;t parse, an unknown function or name, <code>sum(a, b)</code>, and <code>^</code>, which is XOR here. To write a table&apos;s answers out elsewhere, <code>tableRows</code>, <code>tableHeaderRows</code> and <code>tableTotal</code> give its rows, header rows and totals as the form shows them; the last two are on <code>@kraftwizard/forms-core/server</code> too.</p>
<h3>Computed values</h3>
<p>Core ships no expression parser, so a form without computed fields never pays for one. Install the evaluator once at startup; until you do, a computed field keeps whatever value it has and logs a warning.</p>
<CodeBlock lang="tsx" label="forms-setup.ts" code={`import { setExpressionEvaluator } from '@kraftwizard/forms-core';
import { evaluateExpression } from '@kraftwizard/expressions';

setExpressionEvaluator(evaluateExpression);`} />
<CodeBlock lang="tsx" label="invoice.ts" code={`fields: [
  { id: 'sub', name: 'subtotal', type: 'number',
    props: { label: 'Subtotal' } },
  { id: 'rate', name: 'taxRate', type: 'number',
    defaultValue: 20, props: { label: 'Tax rate (%)' } },

  { id: 'tax', name: 'taxAmount', type: 'number',
    props: { label: 'Tax', readOnly: true },
    computed: {
      expression: 'round(subtotal * taxRate / 100, 2)',
      dependencies: ['subtotal', 'taxRate'],
    } },

  // A computed field may depend on another computed field.
  { id: 'total', name: 'total', type: 'number',
    props: { label: 'Total', readOnly: true },
    computed: {
      expression: 'round(subtotal + taxAmount, 2)',
      dependencies: ['subtotal', 'taxAmount'],
    } },
]`} />
<p>The form store recomputes with every change, including fields that aren&apos;t on screen, such as a later wizard step. Computed fields whose dependencies form a cycle are reported in the console and not computed.</p>
<h3>The expression language</h3>
<p>Expressions refer to other fields by <code>name</code>. They may contain literals, member access, array literals, the ternary, and arithmetic, comparison and logical operators; <code>&amp;&amp;</code>, <code>||</code> and <code>??</code> short-circuit. Calls are allowed only to these functions, by name:</p>
<ScrollArea className="kws-table-wrap" label="The expression language"><table className="kws-table"><thead><tr><th>Function</th><th>Returns</th></tr></thead><tbody>
<tr><td><code>abs(x)</code> <code>ceil(x)</code> <code>floor(x)</code> <code>sqrt(x)</code></td><td>The usual maths on <code>x</code></td></tr>
<tr><td><code>log(x)</code> <code>log10(x)</code> <code>exp(x)</code> <code>fixed(x, places)</code></td><td>Logarithms, <code>e</code> to a power, and a number as text with fixed decimals. Powers are <code>**</code>: <code>^</code> is XOR, as in JavaScript</td></tr>
<tr><td><code>sumOf(rows, key)</code> <code>median(...xs)</code> <code>stdev(...xs)</code></td><td>One column of rows added up, the middle value, and the sample deviation; blanks are left out</td></tr>
<tr><td><code>round(x, places?)</code></td><td><code>x</code> rounded to <code>places</code> decimals (default 0)</td></tr>
<tr><td><code>min(...xs)</code> <code>max(...xs)</code> <code>pow(x, y)</code></td><td>The smallest or largest argument; <code>x</code> to the power <code>y</code></td></tr>
<tr><td><code>sum(list)</code> <code>avg(list)</code> <code>count(list)</code></td><td>A list&apos;s total, mean (0 when empty) or length</td></tr>
<tr><td><code>concat(...xs)</code> <code>upper(s)</code> <code>lower(s)</code> <code>trim(s)</code> <code>len(x)</code></td><td>Text joined, cased or trimmed; the length of a list or text</td></tr>
<tr><td><code>substring(s, start, end?)</code> <code>replace(s, search, replacement)</code></td><td>Part of <code>s</code>; <code>s</code> with every <code>search</code> replaced, as plain text</td></tr>
<tr><td><code>split(s, separator)</code> <code>join(list, separator?)</code> <code>contains(x, value)</code></td><td>Text to a list and back; whether a list or text contains a value</td></tr>
<tr><td><code>startsWith(s, prefix)</code> <code>endsWith(s, suffix)</code></td><td>Whether <code>s</code> starts or ends with the given text</td></tr>
<tr><td><code>ifElse(condition, a, b)</code> <code>isEmpty(x)</code> <code>coalesce(...xs)</code></td><td>A choice; whether <code>x</code> is empty; the first argument that isn&apos;t empty</td></tr>
<tr><td><code>toNumber(x)</code> <code>toString(x)</code> <code>toBoolean(x)</code></td><td><code>x</code> converted</td></tr>
<tr><td><code>formatNumber(x, locale?)</code> <code>formatCurrency(x, currency?, locale?)</code></td><td><code>x</code> formatted for a locale, or as money (default USD)</td></tr>
<tr><td><code>now()</code> <code>today()</code> <code>year(date)</code> <code>daysBetween(a, b)</code></td><td>The time as ISO; today as <code>YYYY-MM-DD</code>; a date&apos;s year; whole days between dates. A date-time without a zone, as a date-time field holds it, is read as the clock time written, the same in the browser and on a server</td></tr>
</tbody></table></ScrollArea>
<p>Assignment, <code>new</code>, function literals, method calls and any name such as <code>__proto__</code>, <code>constructor</code> or <code>prototype</code> are rejected. There is no <code>window</code>, <code>globalThis</code> or <code>process</code> to reach. Each evaluation is bounded: 256 levels of nesting, 10,000 steps, 100 ms, a million characters in any text it produces (a list turned into text by <code>+</code>, a comparison or <code>json()</code> included, stopped before it is built), 100,000 items in any list, and exponents up to ±1,000. Past a limit it throws an <code>ExpressionError</code>.</p>
<h3>Repeating groups</h3>
<p>A <code>repeater</code>&apos;s children are the fields of one item. Its value is a list of records keyed by those fields&apos; names, and each field keeps its own rules in every item. A condition on an item field reads that item&apos;s own fields first, so “show Serial when Type is Hardware” follows each item&apos;s Type. An item field&apos;s error is keyed by its path, such as <code>lines.1.sku</code>, and <code>itemFieldPath(&apos;lines&apos;, 1, &apos;sku&apos;)</code> builds the same key.</p>
</section>

<section id="server-validation" data-group="Guides"><h2>Server-side validation</h2>
<p className="kws-lead">The browser&apos;s checks help people fill a form in. They don&apos;t protect your API: anyone can post to it. Check every submission on the server with the same schema before you store it.</p>
<h3>Check a submission</h3>
<p><code>validateValues</code> runs the form store the renderer runs, so the server applies exactly the rules the browser did. It is in its own entry, <code>@kraftwizard/forms-core/server/validate</code>, with no <code>&quot;use client&quot;</code> directive and no React, so it can be called from a route handler or a Server Action:</p>
<CodeBlock lang="tsx" label="app/api/forms/[id]/submissions/route.ts" code={`import { setExpressionEvaluator, validateValues } from '@kraftwizard/forms-core/server/validate';
import { evaluateExpression } from '@kraftwizard/expressions';

// Computed fields are computed again on the server, not taken from the request.
setExpressionEvaluator(evaluateExpression);

export async function POST(req: Request) {
  // \`form\` is the stored form this route serves; \`save\` writes to your database.
  const result = await validateValues(form.schema, await req.json());
  if (!result.valid) return Response.json({ errors: result.errors }, { status: 422 });
  save(result.values);
  return new Response(null, { status: 201 });
}`} />
<p>It applies required fields, lengths and bounds, each type&apos;s own rules (email, URL, phone, date limits), patterns, custom validators and conditions, and always: <code>settings.validateOnSubmit: false</code> only lets the browser submit unchecked. A field that conditions hide is not checked, and its value is left out of <code>values</code>, just as <code>onSubmit</code> leaves it out in the browser. Errors are keyed by field name, or by item path inside a repeater (<code>lines.1.sku</code>), as the form keys them.</p>
<p>A request can carry what the form never would, so the server is stricter. Each value must have its type&apos;s shape (text for a text field, a list for a checkbox group), and a choice must be one of the field&apos;s options unless the field sets <code>allowCustom</code>. Keys no field holds are dropped from <code>values</code>; pass <code>{'{'} keepUnknownKeys: true {'}'}</code> to keep them. Computed fields are computed again rather than taken from the request, so a form with any needs <code>setExpressionEvaluator</code>; without it <code>validateValues</code> throws. A schema that is not a valid form, or values that are not an object, come back as <code>{'{'} valid: false {'}'}</code> with the reason under <code>_form</code>.</p>
<p>The built-in field types are known without registering the components, which a route handler cannot do. Register custom field types and custom validators on the server too, and pass <code>{'{'} locale: &apos;es&apos; {'}'}</code> for messages in another language.</p>
<p><code>&apos;today&apos;</code>, in a date limit or a condition, is the respondent&apos;s today. Send their time zone with the submission (<code>Intl.DateTimeFormat().resolvedOptions().timeZone</code> in the browser) and pass it as <code>{'{'} timeZone {'}'}</code>; without it the server reads today in its own zone, which for someone in Auckland is a day behind for half of every day.</p>
<p>Checking a schema rather than a submission? <code>validateSchema</code>, <code>migrateSchema</code> and the form&apos;s logic are in <code>@kraftwizard/forms-core/server</code>, which does not carry the form store.</p>
<h3>Show the server&apos;s errors on the form</h3>
<p><code>useKraftForm()</code>, called inside the form, returns <code>setErrors</code>. Give <code>&lt;KraftForm&gt;</code> children and it renders them inside the form instead of its default renderer:</p>
<CodeBlock lang="tsx" label="Signup.tsx" code={`import { useEffect, useRef, type MutableRefObject } from 'react';
import { KraftForm, FormRenderer, useKraftForm } from '@kraftwizard/forms-core';

type SetErrors = (errors: Record<string, string | undefined>) => void;

// Rendered inside the form, so it can reach the form's store.
function ServerErrors({ to }: { to: MutableRefObject<SetErrors | null> }) {
  const { setErrors } = useKraftForm();
  useEffect(() => { to.current = setErrors; }, [to, setErrors]);
  return null;
}

export function Signup() {
  const setErrors = useRef<SetErrors | null>(null);
  return (
    <KraftForm
      schema={schema}
      onSubmit={async (values) => {
        const res = await fetch('/api/forms/signup/submissions', { method: 'POST', body: JSON.stringify(values) });
        if (res.status === 422) setErrors.current?.((await res.json()).errors);
      }}
    >
      <FormRenderer />
      <ServerErrors to={setErrors} />
    </KraftForm>
  );
}`} />
<p>Each error stays on its field until the user changes that field, and until then it blocks another submit.</p>
<h3>Typed code from the designer</h3>
<p>The designer&apos;s Code panel also writes a Zod schema that parses exactly what the form posts, keyed by field name, if you&apos;d rather keep typed validation in your own code. <code>generateCode(schema, &apos;zod&apos;)</code> from <code>@kraftwizard/forms-builder</code> writes the same file. Unlike the store, it doesn&apos;t know which fields conditions hide.</p>
</section>

<section id="licence-keys" data-group="Guides"><h2>Licence keys</h2>
<p className="kws-lead">The designer needs a licence in production. The renderer, the components and the themes never check one.</p>
<CodeBlock lang="tsx" label="Designer.tsx" code={`<FormBuilder licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE} />`} />
<h3>Without a key</h3>
<p>The designer is fully functional and has no time limit. Served from an origin that isn&apos;t exempt, it shows an “Unlicensed — evaluation only” watermark in the corner. It never breaks your build, blocks a feature or degrades at runtime. <code>localhost</code>, <code>*.localhost</code> and loopback addresses (<code>127.0.0.1</code>, <code>[::1]</code>) never need a key. A <code>.local</code> name is another machine on the network and needs one, as does <code>0.0.0.0</code>.</p>
<h3>Domains</h3>
<ScrollArea className="kws-table-wrap" label="Domains"><table className="kws-table"><thead><tr><th>Tier</th><th>Domains</th><th>Deployment</th></tr></thead><tbody>
<tr><td>StartUp</td><td>1</td><td>Your own product</td></tr>
<tr><td>Business</td><td>3</td><td>Your own products</td></tr>
<tr><td>Enterprise</td><td>Unlimited, each listed</td><td>Includes public SaaS deployment</td></tr>
</tbody></table></ScrollArea>
<p>A key lists its domains, each exactly: there is no wildcard. A licence for <code>acme.com</code> covers <code>app.acme.com</code> only when it was issued with subdomains. Preview deployments are covered when the key lists their project, up to as many as it has domains and at most five, and don&apos;t count against the domains: <code>acme.vercel.app</code> covers <code>acme-git-main-team.vercel.app</code>, <code>acme.netlify.app</code> covers <code>deploy-preview-42--acme.netlify.app</code>, and <code>acme.pages.dev</code> covers <code>abc123.acme.pages.dev</code>. <Link href="/pricing">Compare the licences</Link>.</p>
<h3>How a key is checked</h3>
<ul>
  <li>A key is an ECDSA P-256 signature over a small JSON payload: customer, tier, domains, subdomains and previews, issue date and the date updates run until. It is verified against a public key in the package. There is no network call and no telemetry, and it works air-gapped.</li>
  <li>On pages served over plain HTTP, where browsers withhold WebCrypto, the check runs in plain JavaScript instead.</li>
  <li>Keys name the signing key that issued them, so signing keys can rotate, and a single refunded or leaked key can be revoked in a release without touching anyone else&apos;s.</li>
  <li>The licence is perpetual for versions released before your updates end. A lapsed update window never disables what you already run, and a version released after it stays licensed, with no watermark: the console says to renew for updates.</li>
</ul>
<p>Being a check that runs on the user&apos;s machine, it can&apos;t stop a determined attacker. It is an honest customer&apos;s reminder and a compliance record, which is what the licence terms rest on.</p>
<h3>A designer built from the blocks</h3>
<p>Composing your own designer from <code>Palette</code>, <code>Canvas</code>, <code>PropertiesPanel</code>, <code>Toolbar</code>, <code>TreeView</code> and <code>PreviewPanel</code>? Wrap them in <code>BuilderLicense</code>, which checks the key once. A block used outside it checks for itself.</p>
<CodeBlock lang="tsx" label="MyDesigner.tsx" code={`<BuilderLicense licenseKey={key}>
  <Palette />
  <Canvas />
  <PropertiesPanel />
</BuilderLicense>`} />
</section>

<section id="csp" data-group="Guides"><h2>Strict Content Security Policy</h2>
<p className="kws-lead">Forms run under a Content Security Policy without <code>&apos;unsafe-eval&apos;</code>. Nothing in the packages calls <code>eval</code> or the <code>Function</code> constructor.</p>
<h3>Scripts</h3>
<p>Computed fields are parsed to a syntax tree and walked by an allowlist interpreter, so a schema from your database can&apos;t run code, and <code>script-src &apos;self&apos;</code> is enough. An expression reads only the form&apos;s own values: <code>$(&quot;constructor&quot;)</code> or <code>$(&quot;__proto__&quot;)</code> reads nothing, not JavaScript&apos;s built-in objects. The designer&apos;s PDF export loads jsPDF on demand, as a chunk of your own bundle.</p>
<h3>Styles</h3>
<p>The stylesheets are files you import, so <code>style-src &apos;self&apos;</code> covers them. A form also sets a few styles through React, such as grid spans and theme token overrides. On the client React applies them through the DOM, which a policy allows. Server-rendered HTML carries them as <code>style</code> attributes, which a policy without <code>&apos;unsafe-inline&apos;</code> for <code>style-src-attr</code> blocks: allow that, or render forms on the client.</p>
<h3>Features that reach other hosts</h3>
<ScrollArea className="kws-table-wrap" label="Features that reach other hosts"><table className="kws-table"><thead><tr><th>Feature</th><th>Allow</th></tr></thead><tbody>
<tr><td>The <code>callApi</code> action</td><td>Its hosts in <code>connect-src</code>. It is off until you list them in <code>allowedApiHosts</code> too.</td></tr>
<tr><td>Image and file previews</td><td><code>blob:</code> and your image hosts in <code>img-src</code></td></tr>
<tr><td>The <code>googleMap</code> field</td><td>The hosts Google lists for the Maps JavaScript API</td></tr>
</tbody></table></ScrollArea>
<CodeBlock lang="shell" label="A starting policy" code={`Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self';
  img-src 'self' blob:;
  connect-src 'self' https://api.example.com`} />
</section>

<section id="sanitizer" data-group="Guides"><h2>The HTML sanitizer</h2>
<p className="kws-lead">The <code>html</code> and <code>staticText</code> fields render escaped text by default. To render real markup, give the form a sanitizer.</p>
<CodeBlock lang="tsx" label="Terms.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
import { sanitize } from '@kraftwizard/sanitize-dompurify';

<KraftForm schema={schema} sanitize={sanitize} />;`} />
<p>Pass the same function to <code>&lt;FormBuilder sanitize={'{'}sanitize{'}'} /&gt;</code> so HTML fields show as HTML on the canvas and in the preview. Opting in is a deliberate act, and a form that never renders markup doesn&apos;t pay for DOMPurify&apos;s 20 kB.</p>
<h3>Why not a regular expression</h3>
<p>Sanitizers built from regular expressions are defeated by markup they don&apos;t anticipate, so the package wraps DOMPurify, which parses the document instead. Its tests run 18 payloads that beat regex sanitizers and check that nothing executable survives, including:</p>
<CodeBlock lang="text" label="Payloads it neutralises" code={`<img src=x onerror=alert(1)>        <!-- unquoted handler -->
<svg onload=alert(1)>               <!-- not a script tag -->
<a href="javascript:alert(1)">      <!-- not an attribute handler -->
<iframe srcdoc="<script>…"></iframe>`} />
<h3>Configure it</h3>
<p>The default profile allows formatting, links, lists and tables. It forbids <code>script</code>, <code>style</code>, <code>iframe</code>, <code>object</code>, <code>embed</code>, <code>form</code> and <code>input</code>, drops every <code>on*</code> handler and <code>javascript:</code> URL, and rejects <code>data-*</code> attributes.</p>
<CodeBlock lang="tsx" label="sanitizer.ts" code={`import { createSanitizer } from '@kraftwizard/sanitize-dompurify';

const sanitize = createSanitizer({
  allowedTags: ['b', 'i', 'em', 'strong', 'a', 'p', 'br'],
  allowedAttributes: ['href', 'title'],
});`} />
<ScrollArea className="kws-table-wrap" label="Configure it"><table className="kws-table"><thead><tr><th>Option</th><th>Effect</th></tr></thead><tbody>
<tr><td><code>allowedTags</code></td><td>Replaces the default tag list</td></tr>
<tr><td><code>allowedAttributes</code></td><td>Replaces the default attribute list</td></tr>
<tr><td><code>allowImages</code></td><td>Adds <code>&lt;img&gt;</code> with <code>src</code>, <code>alt</code>, <code>width</code> and <code>height</code>. Off by default, because an image URL is a request that can track whoever views the form.</td></tr>
</tbody></table></ScrollArea>
<h3>Server rendering</h3>
<p>DOMPurify needs a DOM, which a server doesn&apos;t have. HTML fields render their text on the server and while the page hydrates, and switch to the sanitized HTML once the page is live.</p>
</section>

{/* ======================= API reference ======================= */}
<section id="api-renderer" data-group="API reference"><h2>Renderer</h2>
<p className="kws-lead"><code>&lt;KraftForm&gt;</code> from <code>@kraftwizard/forms-core</code>: the provider and the renderer in one component.</p>
<ScrollArea className="kws-table-wrap" label="Renderer"><table className="kws-table"><thead><tr><th>Prop</th><th>Type</th><th>Notes</th></tr></thead><tbody>
<tr><td><code>schema</code></td><td><code>FormSchema</code></td><td>The form: fields, rules and settings. Older schemas are migrated on the way in.</td></tr>
<tr><td><code>initialValues</code></td><td><code>Record&lt;string, unknown&gt;</code></td><td>Values to start from, keyed by name. Values that arrive later load until the user edits.</td></tr>
<tr><td><code>formRef</code></td><td><code>Ref&lt;FormHandle&gt;</code></td><td><code>getValues()</code>, <code>setValues(values)</code>, <code>reset(values?)</code>, <code>validate()</code>, <code>submit()</code></td></tr>
<tr><td><code>handlers</code></td><td><code>FormEventHandlers</code></td><td><code>onSubmit</code>, <code>onChange</code>, <code>onError</code>, <code>onRenderError</code>, <code>onStepChange</code>, <code>onFieldFocus</code>, <code>onFieldBlur</code> and <code>onPartial</code></td></tr>
<tr><td><code>onSubmit</code></td><td><code>(values) =&gt; void | Promise</code></td><td>Shorthand for <code>handlers.onSubmit</code></td></tr>
<tr><td><code>theme</code></td><td><code>string | Record&lt;string, string&gt;</code></td><td>A theme name or token overrides. Wins over <code>schema.settings.theme</code>.</td></tr>
<tr><td><code>colorScheme</code></td><td><code>&apos;light&apos; | &apos;dark&apos;</code></td><td>Overrides the operating system&apos;s scheme</td></tr>
<tr><td><code>locale</code></td><td><code>string</code></td><td>Language and direction of the built-in text, such as <code>es</code> or <code>ar</code></td></tr>
<tr><td><code>sanitize</code></td><td><code>(html) =&gt; string</code></td><td>Renders HTML fields as HTML. Without it they show text.</td></tr>
<tr><td><code>actions</code></td><td><code>Record&lt;string, ActionHandler&gt;</code></td><td>Actions for this form only; a name here shadows a global one</td></tr>
<tr><td><code>allowedApiHosts</code></td><td><code>string[]</code></td><td>Hosts the <code>callApi</code> action may reach: a hostname, or a URL such as <code>https://api.example.com/forms</code> for that origin and paths under that path only. Empty, and so off, by default.</td></tr>
<tr><td><code>submitLabel</code></td><td><code>string | boolean</code></td><td>Draws a Submit button after the fields when the schema has none; <code>false</code> draws none</td></tr>
<tr><td><code>beforeFields</code>, <code>afterFields</code></td><td><code>ReactNode</code></td><td>Content inside the form, before or after the fields: a notice, a bot check, a status line</td></tr>
<tr><td><code>nonce</code></td><td><code>string</code></td><td>The nonce for the style elements the form adds, under a CSP with neither a hash nor <code>&apos;unsafe-inline&apos;</code></td></tr>
<tr><td><code>partialDebounceMs</code></td><td><code>number</code></td><td>How long an unfinished response waits for the respondent to pause before <code>onPartial</code> reports it. Two seconds by default. It never holds a sensitive field, nor one derived from it: a computed field that reads it, the field its <code>copyToField</code> writes, a <code>setValue</code> rule that tests it.</td></tr>
<tr><td><code>idPrefix</code></td><td><code>string</code></td><td>Prefix of every field&apos;s DOM id; unique per form by default. <code>&quot;&quot;</code> uses the field ids as they are.</td></tr>
<tr><td><code>className</code>, <code>rootClassName</code></td><td><code>string</code></td><td>Classes for the form element and for the provider&apos;s root element</td></tr>
<tr><td><code>children</code></td><td><code>ReactNode</code></td><td>Rendered inside the form instead of the default <code>&lt;FormRenderer /&gt;</code></td></tr>
<tr><td><code>debug</code></td><td><code>boolean</code></td><td>Debug logging</td></tr>
</tbody></table></ScrollArea>
<h3>Fields</h3>
<p>Every entry in <code>fields</code> is a <code>FieldDefinition</code>. The label lives in <code>props</code>, with the field&apos;s other settings.</p>
<CodeBlock lang="tsx" label="FieldDefinition" code={`interface FieldDefinition {
  id: string;              // Unique within the schema
  name?: string;           // Key this field submits under
  type: FieldType;         // Registered type: 'text', 'select', 'panel', …
  props?: FieldProps;      // Everything the component reads, including \`label\`
  defaultValue?: unknown;  // Starting value
  validation?: ValidationRule[];  // Rules checked on blur and on submit
  conditions?: ConditionalRule[]; // Show / hide / enable from other fields
  computed?: ComputedSpec;        // Value derived from an expression
  dependencies?: string[];        // Extra keys a computed value reads
  actions?: FieldActionsSpec;     // Side effects on change, blur, focus
  children?: FieldDefinition[];   // Child fields, for container types
  className?: string;
  style?: CSSProperties;
}`} />
<h3>Hooks</h3>
<p>Inside a form: <code>useKraftForm()</code> returns the values, errors, touched and submit state, and the actions <code>setValue</code>, <code>setValues</code>, <code>setError</code>, <code>setErrors</code>, <code>reset</code>, <code>validateField</code>, <code>validateForm</code> and <code>submit</code>. Narrower hooks re-render less: <code>useFormValue(name)</code>, <code>useFormValues()</code>, <code>useFormValid()</code>, <code>useFormDirty()</code>, <code>useFormSubmitting()</code>, <code>useField(name)</code> and <code>useFormState(selector)</code>. <code>useFormState((s) =&gt; s.visibleErrorCount())</code> counts the errors on fields on screen, as &ldquo;fields need attention&rdquo; does. <code>useField(name).inputProps</code> carries the form&apos;s own DOM id for the input, so two forms on a page share none.</p>
<h3>Composing the parts</h3>
<p><code>KraftFormProvider</code> takes the same props as <code>&lt;KraftForm&gt;</code> and holds the form&apos;s state; <code>FormRenderer</code> draws its fields. Use them apart to put your own layout between them.</p>
</section>

<section id="api-builder" data-group="API reference"><h2>Builder</h2>
<p className="kws-lead"><code>&lt;FormBuilder&gt;</code> from <code>@kraftwizard/forms-builder</code>, licensed. Import <code>@kraftwizard/forms-builder/styles.css</code> with it.</p>
<ScrollArea className="kws-table-wrap" label="Builder"><table className="kws-table"><thead><tr><th>Prop</th><th>Type</th><th>Notes</th></tr></thead><tbody>
<tr><td><code>initialSchema</code></td><td><code>FormSchema</code></td><td>The form to open, with a fresh undo history</td></tr>
<tr><td><code>value</code></td><td><code>FormSchema</code></td><td>The form, controlled: each new value is shown as one undoable step, and passing back what <code>onChange</code> reported changes nothing</td></tr>
<tr><td><code>schemaKey</code></td><td><code>string</code></td><td>Which form <code>initialSchema</code> is, when its <code>id</code> doesn&apos;t say</td></tr>
<tr><td><code>onChange</code></td><td><code>(schema) =&gt; void</code></td><td>After each change the user makes</td></tr>
<tr><td><code>onSave</code></td><td><code>(schema) =&gt; void | Promise&lt;unknown&gt;</code></td><td>The Save button and Cmd/Ctrl+S. Only the form as it was when the save began is marked saved. Without it, Save only flushes the local draft.</td></tr>
<tr><td><code>onDirtyChange</code></td><td><code>(isDirty) =&gt; void</code></td><td>Called when the form gains or loses unsaved changes, for a &quot;leave without saving?&quot; prompt</td></tr>
<tr><td><code>licenseKey</code></td><td><code>string</code></td><td>See <a href="#licence-keys">Licence keys</a></td></tr>
<tr><td><code>sanitize</code></td><td><code>(html) =&gt; string</code></td><td>Shows HTML fields as HTML on the canvas and in the preview</td></tr>
<tr><td><code>storageKey</code></td><td><code>string</code></td><td>The draft&apos;s <code>localStorage</code> key</td></tr>
<tr><td><code>autosave</code></td><td><code>boolean</code></td><td>Keep a draft and restore it. Default <code>true</code>.</td></tr>
<tr><td><code>store</code></td><td><code>BuilderStore</code></td><td>From <code>createBuilderStore()</code>, to read or drive the designer from outside</td></tr>
<tr><td><code>colorScheme</code></td><td><code>&apos;light&apos; | &apos;dark&apos;</code></td><td>Light or dark for the forms on the canvas and in Preview; left unset they follow the device</td></tr>
<tr><td><code>theme</code></td><td><code>&apos;light&apos; | &apos;dark&apos;</code></td><td>The designer&apos;s own look. Its colours, radii, shadows, fonts and panel sizes are <code>--kwfb-*</code> tokens, public API listed with their values in the builder&apos;s README; set them on <code>.kwf-builder, .kwf-builder-layer</code></td></tr>
<tr><td><code>paletteFilter</code></td><td><code>(descriptor) =&gt; boolean</code></td><td>Which registered types the palette offers</td></tr>
<tr><td><code>templates</code></td><td><code>HostTemplate[] | () =&gt; Promise&lt;HostTemplate[]&gt;</code></td><td>Your templates in the Forms tab, above the built-in ones; a function is called the first time the tab opens</td></tr>
<tr><td><code>builtInTemplates</code></td><td><code>boolean</code></td><td>Offer the five built-in templates too; <code>true</code> by default</td></tr>
<tr><td><code>propertyEditors</code></td><td><code>Record&lt;string, ComponentType&lt;PropertyEditorProps&gt;&gt;</code></td><td>Your controls for field settings, by key or by type and key</td></tr>
<tr><td><code>slots</code></td><td><code>{'{'} toolbar?, inspector? {'}'}</code></td><td>Your panels at the end of the toolbar and at the foot of the inspector</td></tr>
<tr><td><code>hideToolbar</code>, <code>hidePalette</code>, <code>hideProperties</code></td><td><code>boolean</code></td><td>Hide a part of the designer</td></tr>
<tr><td><code>logo</code></td><td><code>ReactNode</code></td><td>The header&apos;s mark; <code>null</code> for none. By default KraftWizard&apos;s, which a licensed designer leaves out</td></tr>
<tr><td><code>helpUrl</code></td><td><code>string</code></td><td>A Documentation link in the header; none by default</td></tr>
<tr><td><code>nonce</code></td><td><code>string</code></td><td>Your Content-Security-Policy&apos;s style nonce, for the styles popups add on the canvas and in Preview</td></tr>
<tr><td><code>locale</code>, <code>messages</code></td><td><code>string</code>, <code>Messages</code></td><td>The language of the designer&apos;s own interface (<code>es</code> loads a Spanish draft; Arabic, Hebrew, Persian and Urdu lay it out right to left), and strings over the shipped ones. Not the form&apos;s language</td></tr>
<tr><td><code>zIndex</code></td><td><code>number</code></td><td>The z-index of the layer at the end of <code>&lt;body&gt;</code> that dialogs, the Code panel, Preview and the drag overlay open in; <code>100000</code> by default</td></tr>
<tr><td><code>className</code></td><td><code>string</code></td><td></td></tr>
</tbody></table></ScrollArea>
<h3>Other exports</h3>
<ScrollArea className="kws-table-wrap" label="Other exports"><table className="kws-table"><thead><tr><th>Export</th><th>What it is</th></tr></thead><tbody>
<tr><td><code>clearBuilderDraft(key?)</code>, <code>DEFAULT_STORAGE_KEY</code></td><td>Remove a draft; the default key, <code>kraftwizard.forms.builder.draft</code></td></tr>
<tr><td><code>createBuilderStore()</code>, <code>BuilderStoreProvider</code>, <code>useBuilderStore(selector)</code></td><td>The designer&apos;s state, to share with your own UI: pass the store you made as <code>store</code> and read it with <code>store.getState()</code>; inside a designer, or in panels under <code>&lt;BuilderStoreProvider value={'{'}store{'}'}&gt;</code>, select from it with the hook</td></tr>
<tr><td><code>Palette</code>, <code>Canvas</code>, <code>PropertiesPanel</code>, <code>Toolbar</code>, <code>TreeView</code>, <code>PreviewPanel</code>, <code>BuilderLicense</code></td><td>The blocks, for a designer of your own</td></tr>
<tr><td><code>templates</code>, <code>getTemplate(id)</code></td><td>The five starter forms</td></tr>
<tr><td><code>generateCode(schema, target)</code>, <code>codeFilename</code>, <code>installCommand</code></td><td>Code for <code>&apos;react-tsx&apos;</code>, <code>&apos;react-jsx&apos;</code>, <code>&apos;zod&apos;</code> or <code>&apos;json&apos;</code>, its file name, and the install command for the packages a schema needs</td></tr>
<tr><td><code>verifyLicense(key, hostname, &apos;forms&apos;)</code>, <code>isExemptOrigin(hostname)</code></td><td>Check a key yourself. Never throws: a bad key is <code>{'{'} state: &apos;unlicensed&apos;, reason {'}'}</code>, and a key whose updates have ended is <code>{'{'} state: &apos;licensed&apos;, payload, warning: &apos;updates_lapsed&apos; {'}'}</code> on a version released after them.</td></tr>
</tbody></table></ScrollArea>
<h3>PDF export</h3>
<p><code>downloadFormAsPDF(schema, options)</code> and <code>exportFormToPDF(schema, options)</code>, from <code>@kraftwizard/forms-builder/pdf-export</code>, load jsPDF only when called. The output is vector text, and it needs no DOM, so it runs on a server too.</p>
<CodeBlock lang="tsx" label="export.ts" code={`import { downloadFormAsPDF } from '@kraftwizard/forms-builder/pdf-export';

downloadFormAsPDF(schema, {
  title: 'Application form',
  // jsPDF's built-in font draws Windows-1252 only; pass a font for other scripts.
  font: { family: 'NotoSans', normal: notoSansBase64, bold: notoSansBoldBase64 },
  values: submittedValues, // print the answers too
});`} />
<p>With <code>values</code> it&apos;s the filled report: a table prints its rows, header groups, units, decimals and totals, across pages if it&apos;s long; a matrix marks its answers; a repeater prints each item; a signature prints its picture, from a PNG or JPEG data URL only, never fetched, and otherwise the text <code>approvals</code> gives it, or an empty box; and a form&apos;s <code>document</code> number, revision, header and footer go on every page. Pass the values <code>validateValues</code> returned, computed ones included. The paper is always light, whatever the form&apos;s theme, and a <code>font</code> draws all of it, headers, footers, units and table cells included. ☐, ☒ and ✓ are drawn as shapes, so they print whatever the font.</p>
<p>Other options: <code>orientation</code>, <code>format</code> (<code>&apos;a4&apos;</code>, <code>&apos;letter&apos;</code> or a size), <code>margin</code>, <code>pageNumbers</code>, <code>includeDescription</code>, <code>labelFontSize</code>, <code>valueFontSize</code> and <code>direction</code>.</p>
</section>

<section id="api-core" data-group="API reference"><h2>Core and the other packages</h2>
<p className="kws-lead">Everything else you can import, by package.</p>
<h3><code>@kraftwizard/forms-core</code></h3>
<ScrollArea className="kws-table-wrap" label="@kraftwizard/forms-core"><table className="kws-table"><thead><tr><th>Export</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>validateSchema(json, options?)</code></td><td>Check a schema: <code>{'{'} valid, issues {'}'}</code></td></tr>
<tr><td><code>migrateSchema(schema)</code>, <code>SCHEMA_FORMAT_VERSION</code></td><td>Bring a schema up to the current format; the format it writes</td></tr>
<tr><td><code>isFormSchema(value)</code>, <code>isFieldList(value)</code></td><td>Shape checks for JSON that arrives at run time</td></tr>
<tr><td><code>registerFieldType(descriptor)</code>, <code>componentRegistry</code></td><td>Add a field type; the registry every surface reads</td></tr>
<tr><td><code>registerValidator(name, fn)</code></td><td>A rule for <code>{'{'} type: &apos;custom&apos;, validator: name {'}'}</code></td></tr>
<tr><td><code>registerAction(name, fn)</code>, <code>unregisterAction(name)</code>, <code>setAllowedApiHosts(hosts)</code></td><td>Actions for every form; the global <code>callApi</code> allowlist</td></tr>
<tr><td><code>setExpressionEvaluator(fn)</code>, <code>hasExpressionEvaluator()</code></td><td>Install the evaluator for computed fields</td></tr>
<tr><td><code>registerLocale(config)</code>, <code>getAvailableLocales()</code>, <code>resolveLocale(code)</code>, <code>getTextDirection(code)</code></td><td>Languages and direction</td></tr>
<tr><td><code>createFormStore(schema, options)</code></td><td>A form&apos;s state without React: see <a href="#server-validation">Server-side validation</a></td></tr>
<tr><td><code>defineField(field)</code></td><td>Author a field with its props type-checked for its type</td></tr>
<tr><td><code>getFieldKey(field)</code>, <code>walkFields</code>, <code>itemFieldPath(list, index, name)</code></td><td>The key a value is stored under; walking a schema; a repeater item&apos;s error key</td></tr>
<tr><td><code>parseLocalDate</code>, <code>formatLocalDate</code>, <code>todayLocal</code></td><td>Calendar dates without time zones</td></tr>
<tr><td><code>safeUrl(url)</code></td><td>The URL check the <code>navigate</code> action uses</td></tr>
</tbody></table></ScrollArea>
<h3>The other packages</h3>
<ScrollArea className="kws-table-wrap" label="The other packages"><table className="kws-table"><thead><tr><th>Package</th><th>Exports</th></tr></thead><tbody>
<tr><td><code>@kraftwizard/forms-components</code></td><td><code>registerAllComponents()</code>, <code>toFormData(values)</code>, <code>parseByteSize(size)</code>; <code>registerGoogleMap()</code> from <code>@kraftwizard/forms-components/google-map</code>, which needs <code>@react-google-maps/api</code></td></tr>
<tr><td><code>@kraftwizard/forms-themes</code></td><td>The five CSS files; <code>themes</code> and <code>themeNames</code></td></tr>
<tr><td><code>@kraftwizard/expressions</code></td><td><code>evaluateExpression</code>, <code>tryEvaluate</code>, <code>collectDependencies(expression)</code>, <code>parse</code>, <code>evaluateAst</code>, <code>ExpressionError</code>, <code>builtInFunctionNames</code></td></tr>
<tr><td><code>@kraftwizard/sanitize-dompurify</code></td><td><code>sanitize(html)</code>, <code>createSanitizer(options)</code></td></tr>
</tbody></table></ScrollArea>
</section>

{/* ======================= Changelog ======================= */}
<section id="migrations" data-group="Changelog and migrations"><h2>Versions and migrations</h2>
<p className="kws-lead">Every package follows semver, and saved forms keep loading across releases. <Link href="/changelog">Read the changelog</Link>.</p>
<h3>Saved forms migrate themselves</h3>
<p>The renderer and the form store pass every schema through <code>migrateSchema</code>, which brings it up to the current format and records <code>formatVersion</code>, so the next change has a path too. The designer migrates settings saved under older keys when it opens a form. You never rewrite stored JSON by hand.</p>
<h3>What counts as a breaking change</h3>
<p>Exports, props, the schema format and the <code>--kwf-*</code> token names are public API. Changing any of them in a way that breaks existing code waits for a major version, with a migration note in the changelog.</p>
</section>
    </>
  );
}
