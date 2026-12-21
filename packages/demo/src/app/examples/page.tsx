'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { CodeBlock, Icon, SitePage } from '@kraftwizard/site-kit';
import { openInBuilder } from '../../components/site/forms';
import { LiveRecipe } from '../../components/site/LiveRecipe';
import { Tabs } from '../../components/site/Tabs';
import { RECIPES, type RecipeId } from '../../data/recipes';

/**
 * Examples, as the design prototype draws them (internal/prototypes/
 * kraftwizard/forms-examples.html): recipes by the job they do, each a live
 * form on the real `<KraftForm>`, the schema it renders, and the code to
 * ship it.
 */

const FILTERS = [
  ['all', 'All'],
  ['forms', 'Build forms'],
  ['stack', 'Set up your stack'],
  ['backend', 'Connect your backend'],
  ['ready', 'Ready-made forms'],
] as const;
type Filter = (typeof FILTERS)[number][0];

const TAGS: Record<RecipeId, string> = {
  wizard: 'forms',
  conditional: 'forms',
  files: 'forms backend',
  nextjs: 'stack',
  vite: 'stack',
  saving: 'backend',
  server: 'backend',
  worksheet: 'ready',
  invoice: 'ready',
  voucher: 'ready',
  expenses: 'ready',
  supplier: 'ready',
};

/** How a ready-made form ships: its schema file, rendered, and its values sent on. */
const shipCode = (component: string, file: string, endpoint: string) => `import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';
import schema from './${file}';

registerAllComponents();

export function ${component}() {
  return (
    <KraftForm
      schema={schema}
      onSubmit={(values) =>
        fetch('${endpoint}', { method: 'POST', body: JSON.stringify(values) })
      }
    />
  );
}`;

const json = (value: unknown) => JSON.stringify(value, null, 2);

function RecipeTabs({ id, label, children }: { id: RecipeId; label: string; children: React.ReactNode }) {
  const recipe = RECIPES[id];
  return (
    <Tabs
      label={label}
      barClassName="kws-example-bar"
      panelClassName="kws-example-panel"
      items={[
        { id: 'live', label: 'Live form', panel: <LiveRecipe id={id} recipe={recipe} /> },
        {
          id: 'schema',
          label: 'Schema',
          panel: (
            <div className="kws-example-code">
              <CodeBlock lang="json" label={recipe.file} code={json(recipe.schema)} />
            </div>
          ),
        },
        { id: 'code', label: 'Code', panel: <div className="kws-example-code">{children}</div> },
      ]}
    />
  );
}

/** One field of a recipe, as its schema stores it. */
function FieldJson({ recipe, field }: { recipe: RecipeId; field: string }) {
  const { schema, file } = RECIPES[recipe];
  const found = (schema.fields as FieldDefinition[]).find((f) => f.name === field);
  return <CodeBlock lang="json" label={`${field}, as stored in ${file}`} code={json(found)} />;
}

function OpenInBuilder({ id }: { id: RecipeId }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="kw-btn kw-btn-sm"
      onClick={() => {
        openInBuilder(RECIPES[id].schema);
        router.push('/builder');
      }}
    >
      <Icon name="maximize" className="kw-i-sm" />
      Open in the builder
    </button>
  );
}

export default function ExamplesPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const shows = (tags: string) => filter === 'all' || tags.split(' ').includes(filter);
  const count = Object.values(TAGS).filter(shows).length;
  return (
    <SitePage>
      <section className="kws-pagehead"><div className="site-wrap">
        <div className="kws-pagehead-row"><div>
          <p className="site-eyebrow">Examples</p>
          <h1 className="site-h1">Recipes, by the job they do.</h1>
          <p className="site-lede">Each recipe is a live form on the real renderer, the schema it renders, and the code to ship it. Fill one in and submit it to see exactly what your handler receives.</p>
        </div>
        <Link className="kw-btn" href="/builder"><Icon name="layers" className="kw-i-sm" />Open the builder</Link></div>
      </div></section>
      <div className="site-wrap kws-main">
        <div className="kws-filterbar" role="group" aria-label="Filter recipes by job">
          {FILTERS.map(([tag, label]) => (
            <button key={tag} type="button" className="kw-chip" aria-pressed={filter === tag} onClick={() => setFilter(tag)}>
              {label}
            </button>
          ))}
          <span role="status" aria-live="polite">
            {count} {count === 1 ? 'recipe' : 'recipes'}
          </span>
        </div>
        <div className="kws-examples">

      {/* ======================= Wizard ======================= */}
      <article className="kws-example" id="wizard" hidden={!shows('forms')}>
        <div className="kws-example-head">
          <div><h2>Multi-step onboarding wizard</h2><p>Three steps with a progress bar, each checked before the next one opens, so nobody reaches the end to find a mistake on step one. Try Next with the email empty.</p><div className="kws-example-tags"><span className="kw-badge">Build forms</span><span className="kw-badge kw-forms">wizard</span><span className="kw-badge kw-forms">Per-step validation</span><span className="kw-badge kw-forms">Row layout</span></div></div>
        </div>
        <RecipeTabs id="wizard" label="Multi-step onboarding wizard">
          <CodeBlock lang="tsx" label="Onboarding.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
      import { registerAllComponents } from '@kraftwizard/forms-components';
      import '@kraftwizard/forms-components/styles.css';
      import schema from './customer-onboarding.form.json';

      registerAllComponents();

      export function Onboarding() {
        return (
          <KraftForm
            schema={schema}
            onSubmit={(values) =>
              fetch('/api/workspaces', { method: 'POST', body: JSON.stringify(values) })
            }
          />
        );
      }`} /><div className="kws-prose"><p>The <code>wizard</code> field checks the current step before it moves on, and Finish submits the whole form. Set <code>validateOnStep: false</code> on it for steps that are optional. The step someone is on isn&apos;t part of the values.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="shield" className="kw-i-sm" />Live forms run on the real renderer. Nothing you type leaves your browser.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="wizard" /></span></div>
      </article>

      {/* ======================= Conditional ======================= */}
      <article className="kws-example" id="conditional" hidden={!shows('forms')}>
        <div className="kws-example-head">
          <div><h2>Fields that appear when they apply</h2><p>A support form that asks follow-up questions only when they make sense: what&apos;s broken and how badly for a fault, an invoice number for billing. Hidden fields aren&apos;t checked, and their values aren&apos;t submitted.</p><div className="kws-example-tags"><span className="kw-badge">Build forms</span><span className="kw-badge kw-forms">Conditions</span><span className="kw-badge kw-forms">Pattern rule</span><span className="kw-badge kw-forms">Cards layout</span></div></div>
        </div>
        <RecipeTabs id="conditional" label="Fields that appear when they apply">
          <CodeBlock lang="tsx" label="SupportRequest.tsx" code={`import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
      import raw from './support-request.form.json';

      // JSON imports widen literal types such as 'equals', so name the type once.
      const schema = raw as FormSchema;

      export function SupportRequest() {
        return <KraftForm schema={schema} onSubmit={(values) => api.tickets.create(values)} />;
      }`} /><FieldJson recipe="conditional" field="severity" /><div className="kws-prose"><p>Each condition is data in the field it controls. A <code>show</code> rule with an <code>else: hide</code> keeps the field hidden until the rule holds. Conditions can also <code>enable</code>, <code>disable</code>, set a value or change props, and combine with <code>and</code> and <code>or</code>. <Link href="/docs#logic">All operators and actions</Link></p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="branch" className="kw-i-sm" />Pick “Something is broken”, then “Billing”, and watch the questions change.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="conditional" /></span></div>
      </article>

      {/* ======================= Files ======================= */}
      <article className="kws-example" id="files" hidden={!shows('forms backend')}>
        <div className="kws-example-head">
          <div><h2>File uploads</h2><p>A job application with a required CV and up to three work samples. Files can&apos;t travel as JSON, so the submit posts <code>FormData</code>, and the server checks size and type again.</p><div className="kws-example-tags"><span className="kw-badge">Build forms</span><span className="kw-badge">Connect your backend</span><span className="kw-badge kw-forms">file</span><span className="kw-badge kw-forms">toFormData</span></div></div>
        </div>
        <RecipeTabs id="files" label="File uploads">
          <CodeBlock lang="tsx" label="Apply.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
      import { toFormData } from '@kraftwizard/forms-components';
      import schema from './job-application.form.json';

      export function Apply() {
        return (
          <KraftForm
            schema={schema}
            onSubmit={(values) =>
              // Each file goes under its field's name; other values as text or JSON.
              fetch('/api/applications', { method: 'POST', body: toFormData(values) })
            }
          />
        );
      }`} /><CodeBlock lang="tsx" label="app/api/applications/route.ts" code={`export async function POST(req: Request) {
        const data = await req.formData();
        const cv = data.get('cv');
        const samples = data.getAll('portfolio').filter((f): f is File => f instanceof File);

        // accept and maxSize are checked in the browser only: check again here.
        if (!(cv instanceof File) || cv.size > 5 * 1024 * 1024) {
          return Response.json({ errors: { cv: 'Attach a CV of 5 MB or less' } }, { status: 422 });
        }
        if (samples.length > 3) {
          return Response.json({ errors: { portfolio: 'Send three files at most' } }, { status: 422 });
        }

        await storage.save(cv, ...samples);
        await db.applications.insert({ name: data.get('fullName'), email: data.get('email') });
        return new Response(null, { status: 201 });
      }`} /><div className="kws-prose"><p>In your app a file field&apos;s value is a list of <code>{'{'} name, size, type, file {'}'}</code>, where <code>file</code> is the browser&apos;s <code>File</code>. <code>maxSize</code> takes bytes or a size with its unit, such as <code>&quot;5MB&quot;</code>.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="upload" className="kw-i-sm" />Files you pick here stay in your browser; the result shows their names and sizes.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="files" /></span></div>
      </article>

      {/* ======================= Next.js ======================= */}
      <article className="kws-example" id="nextjs" hidden={!shows('stack')}>
        <div className="kws-example-head">
          <div><h2>A Next.js app</h2><p>A sales contact form in the App Router: the page stays a server component, the form is a client component, and a route handler checks each submission with the same schema before it goes to your CRM.</p><div className="kws-example-tags"><span className="kw-badge">Set up your stack</span><span className="kw-badge kw-forms">Next.js 15</span><span className="kw-badge kw-forms">App Router</span><span className="kw-badge kw-forms">Route handler</span></div></div>
        </div>
        <RecipeTabs id="nextjs" label="A Next.js app">
          <CodeBlock lang="shell" label="Terminal" code={`npx create-next-app@latest acme-site
      cd acme-site
      npm install @kraftwizard/forms-core @kraftwizard/forms-components`} /><CodeBlock lang="tsx" label="app/contact/contact-form.tsx" code={`'use client';

      import { KraftForm } from '@kraftwizard/forms-core';
      import { registerAllComponents } from '@kraftwizard/forms-components';
      import '@kraftwizard/forms-components/styles.css';
      import schema from './contact.form.json';

      registerAllComponents();

      export function ContactForm() {
        return (
          <KraftForm
            schema={schema}
            onSubmit={(values) => fetch('/api/contact', { method: 'POST', body: JSON.stringify(values) })}
          />
        );
      }`} /><CodeBlock lang="tsx" label="app/contact/page.tsx" code={`import { ContactForm } from './contact-form';

      export const metadata = { title: 'Talk to sales' };

      export default function ContactPage() {
        return (
          <main className="mx-auto max-w-xl p-6">
            <ContactForm />
          </main>
        );
      }`} /><CodeBlock lang="tsx" label="app/api/contact/route.ts" code={`import schema from '@/app/contact/contact.form.json';
      import { validateSubmission } from '@/lib/validate-submission';

      export async function POST(req: Request) {
        const result = await validateSubmission(schema, await req.json());
        if (!result.ok) return Response.json({ errors: result.errors }, { status: 422 });
        await crm.leads.create(result.values);
        return new Response(null, { status: 204 });
      }`} /><div className="kws-prose"><p><code>validateSubmission</code> is the server check from <a href="#server-validation">Validate on the server</a>. The page renders on the server and the form hydrates in the browser; HTML fields show their text until then.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="check-circle" className="kw-i-sm" />Every release is installed and built in a fresh Next.js App Router app before it ships.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="nextjs" /></span></div>
      </article>

      {/* ======================= Vite ======================= */}
      <article className="kws-example" id="vite" hidden={!shows('stack')}>
        <div className="kws-example-head">
          <div><h2>A Vite app</h2><p>A newsletter sign-up in a plain React and Vite app. Register the components once in <code>main.tsx</code>, then render the form anywhere.</p><div className="kws-example-tags"><span className="kw-badge">Set up your stack</span><span className="kw-badge kw-forms">Vite</span><span className="kw-badge kw-forms">React 19</span><span className="kw-badge kw-forms">TypeScript</span></div></div>
        </div>
        <RecipeTabs id="vite" label="A Vite app">
          <CodeBlock lang="shell" label="Terminal" code={`npm create vite@latest acme-signup -- --template react-ts
      cd acme-signup
      npm install @kraftwizard/forms-core @kraftwizard/forms-components`} /><CodeBlock lang="tsx" label="src/main.tsx" code={`import { StrictMode } from 'react';
      import { createRoot } from 'react-dom/client';
      import { registerAllComponents } from '@kraftwizard/forms-components';
      import '@kraftwizard/forms-components/styles.css';
      import { App } from './App';

      registerAllComponents();

      createRoot(document.getElementById('root')!).render(
        <StrictMode>
          <App />
        </StrictMode>
      );`} /><CodeBlock lang="tsx" label="src/App.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
      import schema from './newsletter.form.json';

      export function App() {
        return (
          <KraftForm
            schema={schema}
            onSubmit={(values) => fetch('/api/subscribe', { method: 'POST', body: JSON.stringify(values) })}
          />
        );
      }`} />
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="check-circle" className="kw-i-sm" />Every release is installed and built in a fresh Vite app before it ships.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="vite" /></span></div>
      </article>

      {/* ======================= Saving ======================= */}
      <article className="kws-example" id="saving" hidden={!shows('backend')}>
        <div className="kws-example-head">
          <div><h2>Save submissions to your own API</h2><p>An event registration that posts to your API and handles failure: a thrown error reaches <code>onError</code>, so people see a message instead of a form that silently did nothing.</p><div className="kws-example-tags"><span className="kw-badge">Connect your backend</span><span className="kw-badge kw-forms">onSubmit</span><span className="kw-badge kw-forms">onError</span><span className="kw-badge kw-forms">One submit at a time</span></div></div>
        </div>
        <RecipeTabs id="saving" label="Save submissions to your own API">
          <CodeBlock lang="tsx" label="Register.tsx" code={`import { KraftForm } from '@kraftwizard/forms-core';
      import schema from './devsummit-registration.form.json';

      export function Register() {
        return (
          <KraftForm
            schema={schema}
            handlers={{
              onSubmit: async (values) => {
                const res = await fetch('/api/registrations', {
                  method: 'POST',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify(values),
                });
                // A throw reaches onError as { _form: message }.
                if (!res.ok) throw new Error('We couldn’t save your registration. Try again.');
              },
              onError: (errors) => toast(errors._form ?? 'Check the highlighted fields'),
            }}
          />
        );
      }`} /><CodeBlock lang="tsx" label="app/api/registrations/route.ts" code={`import schema from '@/forms/devsummit-registration.form.json';
      import { validateSubmission } from '@/lib/validate-submission';

      export async function POST(req: Request) {
        const result = await validateSubmission(schema, await req.json());
        if (!result.ok) return Response.json({ errors: result.errors }, { status: 422 });
        // { attendee, email, ticket, sessions, diet }, keyed by field name
        const registration = await db.registrations.insert(result.values);
        return Response.json({ id: registration.id }, { status: 201 });
      }`} /><div className="kws-prose"><p>One submit runs at a time: a double click or a second Enter while the request is in flight shares its outcome instead of posting twice.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="database" className="kw-i-sm" />Submitting here shows the request your app would send and a sample reply.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="saving" /></span></div>
      </article>

      {/* ======================= Server-side validation ======================= */}
      <article className="kws-example" id="server-validation" hidden={!shows('backend')}>
        <div className="kws-example-head">
          <div><h2>Validate on the server</h2><p>The server runs the form&apos;s own rules on every submission, keeps only the values of fields that were shown, and sends errors back to the fields they belong to. Choose Team and the company and seats become required.</p><div className="kws-example-tags"><span className="kw-badge">Connect your backend</span><span className="kw-badge kw-forms">createFormStore</span><span className="kw-badge kw-forms">setErrors</span><span className="kw-badge kw-forms">422 responses</span></div></div>
        </div>
        <RecipeTabs id="server" label="Validate on the server">
          <CodeBlock lang="tsx" label="lib/validate-submission.ts" code={`import { createFormStore, type FormSchema } from '@kraftwizard/forms-core';
      import { registerAllComponents } from '@kraftwizard/forms-components';

      // Field types carry rules of their own: an email field checks the address.
      registerAllComponents();

      export async function validateSubmission(schema: FormSchema, body: Record<string, unknown>) {
        const outcome: { values?: Record<string, unknown>; errors?: Record<string, string> } = {};
        const form = createFormStore(schema, {
          initialValues: body,
          onSubmit: (accepted) => { outcome.values = accepted; },
          onError: (errors) => { outcome.errors = errors; },
        });
        await form.getState().submit();
        return outcome.values
          ? { ok: true as const, values: outcome.values }
          : { ok: false as const, errors: outcome.errors ?? {} };
      }`} /><CodeBlock lang="tsx" label="app/api/signups/route.ts" code={`import { type FormSchema } from '@kraftwizard/forms-core';
      import raw from '@/forms/signup.form.json';
      import { validateSubmission } from '@/lib/validate-submission';

      const schema = raw as FormSchema;

      export async function POST(req: Request) {
        const result = await validateSubmission(schema, await req.json());
        if (!result.ok) return Response.json({ errors: result.errors }, { status: 422 });
        if (await db.accounts.exists(String(result.values.email))) {
          return Response.json({ errors: { email: 'That address already has an account' } }, { status: 422 });
        }
        await db.accounts.create(result.values);
        return new Response(null, { status: 201 });
      }`} /><CodeBlock lang="tsx" label="Signup.tsx" code={`import { useEffect, useRef, type MutableRefObject } from 'react';
      import { KraftForm, FormRenderer, useKraftForm, type FormSchema } from '@kraftwizard/forms-core';
      import raw from './signup.form.json';

      const schema = raw as FormSchema;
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
              const res = await fetch('/api/signups', { method: 'POST', body: JSON.stringify(values) });
              if (res.status === 422) setErrors.current?.((await res.json()).errors);
            }}
          >
            <FormRenderer />
            <ServerErrors to={setErrors} />
          </KraftForm>
        );
      }`} /><div className="kws-prose"><p>The form store has no React in it, so the server runs exactly the rules the browser ran. <Link href="/docs#server-validation">How it works</Link></p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="server" className="kw-i-sm" />Sign up as <code>ada@example.com</code> to see an error come back from the server.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="server" /></span></div>
      </article>

      {/* ======================= Ready-made: lab worksheet ======================= */}
      <article className="kws-example" id="worksheet" hidden={!shows('ready')}>
        <div className="kws-example-head">
          <div><h2>Water microbiology worksheet</h2><p>A laboratory bench sheet, made up for this site. Enter colony counts and each row works out its result per 100 mL or per mL, with the average below. A failed sample asks what was done about it.</p><div className="kws-example-tags"><span className="kw-badge">Ready-made forms</span><span className="kw-badge kw-forms">Worksheet tables</span><span className="kw-badge kw-forms">Computed columns</span><span className="kw-badge kw-forms">Document header</span></div></div>
        </div>
        <RecipeTabs id="worksheet" label="Water microbiology worksheet">
          <CodeBlock lang="tsx" label="Worksheet.tsx" code={shipCode('Worksheet', 'water-worksheet.form.json', '/api/worksheets')} /><div className="kws-prose"><p>Each <code>table</code> has <code>fixedRows</code> for the volumes and dilutions, entry columns for the counts and <code>computed</code> columns for the results, with a unit and an average in the footer. The form&apos;s <code>document</code> gives it a number, revision, header and footer, on screen and in the PDF.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="list-checks" className="kw-i-sm" />Count 7 coliforms at 50 mL and the row works out 14 per 100 mL.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="worksheet" /></span></div>
      </article>

      {/* ======================= Ready-made: invoice ======================= */}
      <article className="kws-example" id="invoice" hidden={!shows('ready')}>
        <div className="kws-example-head">
          <div><h2>Invoice</h2><p>Line items that total themselves: each amount is quantity times price, the subtotal sums them, and sales tax and the total follow. A tax-exempt customer takes the tax to zero.</p><div className="kws-example-tags"><span className="kw-badge">Ready-made forms</span><span className="kw-badge kw-forms">Computed fields</span><span className="kw-badge kw-forms">Line items</span><span className="kw-badge kw-forms">Pattern rule</span></div></div>
        </div>
        <RecipeTabs id="invoice" label="Invoice">
          <CodeBlock lang="tsx" label="Invoice.tsx" code={shipCode('Invoice', 'invoice.form.json', '/api/invoices')} /><div className="kws-prose"><p>The amount column is <code>quantity * unitPrice</code>, the subtotal is <code>sumOf(lineItems, &quot;amount&quot;)</code>, and the total depends on the tax, which depends on the subtotal, so the chain settles in order. Results are shown to read, not fields to fill in.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="credit-card" className="kw-i-sm" />Add a line, then tick tax exempt and watch the total change.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="invoice" /></span></div>
      </article>

      {/* ======================= Ready-made: payment voucher ======================= */}
      <article className="kws-example" id="voucher" hidden={!shows('ready')}>
        <div className="kws-example-head">
          <div><h2>Payment voucher</h2><p>The internal sign-off that releases a payment. The payee details change with the method, the net amount works itself out, and a second approver appears above 10,000.</p><div className="kws-example-tags"><span className="kw-badge">Ready-made forms</span><span className="kw-badge kw-forms">Conditions</span><span className="kw-badge kw-forms">Signature</span><span className="kw-badge kw-forms">File upload</span></div></div>
        </div>
        <RecipeTabs id="voucher" label="Payment voucher">
          <CodeBlock lang="tsx" label="PaymentVoucher.tsx" code={shipCode('PaymentVoucher', 'payment-voucher.form.json', '/api/vouchers')} /><div className="kws-prose"><p>Bank transfer shows the routing and account numbers, a cheque its number. The second approver has a <code>gt</code> condition on the gross amount, and the confirmation box must be ticked before the voucher submits.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="check-check" className="kw-i-sm" />Enter a gross amount over 10,000 to bring in the second approver.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="voucher" /></span></div>
      </article>

      {/* ======================= Ready-made: expense claim ======================= */}
      <article className="kws-example" id="expenses" hidden={!shows('ready')}>
        <div className="kws-example-head">
          <div><h2>Expense claim</h2><p>Three steps: the trip, the expenses, and what is owed. Lines total themselves, mileage is worked out from the miles, receipts are asked for only over $75, and the claim says whether the company owes you or you owe it.</p><div className="kws-example-tags"><span className="kw-badge">Ready-made forms</span><span className="kw-badge kw-forms">wizard</span><span className="kw-badge kw-forms">Table totals</span><span className="kw-badge kw-forms">Conditions on results</span></div></div>
        </div>
        <RecipeTabs id="expenses" label="Expense claim">
          <CodeBlock lang="tsx" label="ExpenseClaim.tsx" code={shipCode('ExpenseClaim', 'expense-claim.form.json', '/api/expense-claims')} /><div className="kws-prose"><p>The amount column totals in the table&apos;s footer, and <code>expensesTotal</code> sums it with <code>sumOf</code>. The receipts field shows on a condition over that computed total, so it appears as soon as the claim passes $75, and a hidden field is never checked, so a small claim submits without one.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="credit-card" className="kw-i-sm" />Add an $80 hotel line and the receipts field appears.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="expenses" /></span></div>
      </article>

      {/* ======================= Ready-made: supplier onboarding ======================= */}
      <article className="kws-example" id="supplier" hidden={!shows('ready')}>
        <div className="kws-example-head">
          <div><h2>Supplier onboarding</h2><p>The questionnaire procurement sends a new vendor. A US supplier gives an EIN or SSN, a W-9 and a routing number; anyone else a tax number, a W-8BEN-E, an IBAN and a SWIFT code. Compliance answers ask for evidence only when they need it.</p><div className="kws-example-tags"><span className="kw-badge">Ready-made forms</span><span className="kw-badge kw-forms">wizard</span><span className="kw-badge kw-forms">Branching</span><span className="kw-badge kw-forms">repeater</span><span className="kw-badge kw-forms">Pattern masks</span></div></div>
        </div>
        <RecipeTabs id="supplier" label="Supplier onboarding">
          <CodeBlock lang="tsx" label="SupplierOnboarding.tsx" code={shipCode('SupplierOnboarding', 'supplier-onboarding.form.json', '/api/suppliers')} /><div className="kws-prose"><p>Each country-specific field has a condition on <code>country</code>, and the EIN and SSN masks on <code>tinType</code>. Subcontractors are a <code>repeater</code> that appears on a Yes, and cover below $1,000,000 shows a warning without blocking the form.</p></div>
        </RecipeTabs>
        <div className="kws-example-foot"><span><Icon name="building" className="kw-i-sm" />Change the country from United States and watch the tax and bank fields change.</span><span style={{ marginLeft: 'auto' }}><OpenInBuilder id="supplier" /></span></div>
      </article>

        </div>
      </div>
    </SitePage>
  );
}
