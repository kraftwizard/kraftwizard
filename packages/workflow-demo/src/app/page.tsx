import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
import { CodeBlock, CopyButton, highlightJson, Icon, ScrollArea, SitePage } from '@kraftwizard/site-kit';
import { CustomStepSettings } from '../components/workflow/CustomStep';
import { Diagram } from '../components/workflow/Diagram';
import { EarlyAccess } from '../components/workflow/EarlyAccess';
import { Faq } from '../components/workflow/Faq';
import { HeroRun } from '../components/workflow/HeroRun';
import { Playground } from '../components/workflow/Playground';
import { QuickStart } from '../components/workflow/QuickStart';
import { StepLibrary } from '../components/workflow/StepLibrary';
import { CUSTOM_STEP_CODE, PACKAGES } from '../data/home';
import { heroExcerpt } from '../data/workflows';

const INSTALL = 'npm i @kraftwizard/workflow-core @kraftwizard/workflow-builder @kraftwizard/forms-core';

/**
 * The home page, as the design prototype draws it
 * (internal/prototypes/kraftwizard/workflow.html), on the real packages: the
 * hero's test run and the playground run the MIT runtime in this browser,
 * the playground is the licensed editor, and the step library is
 * workflow-core's own list.
 */
export default function HomePage() {
  const steps = BUILT_IN_STEPS.length;
  return (
    <SitePage>
      {/* ============================ Hero ============================ */}
      <section className="site-hero" aria-labelledby="heroTitle">
        <div className="site-hero-bg" aria-hidden="true" />
        <div className="site-wrap site-hero-grid">
          <div className="kw-fade-up">
            <a className="site-badge" href="#open-core">
              <span className="site-dot" />
              MIT runtime · commercial editor
            </a>
            <h1 className="site-h1" id="heroTitle">
              Automation your customers build — <span className="site-gradient-text">inside your product</span>.
            </h1>
            <p className="site-lede">
              Embed a visual workflow editor in your app, and run what your users design with an MIT runtime in your own backend. Their automations, your servers — no KraftWizard servers in the loop.
            </p>
            <div className="site-ctas">
              <a className="kw-btn kw-btn-primary kw-btn-lg" href="#playground">
                Try the playground <Icon name="arrow-right" className="kw-i-arrow" />
              </a>
              <a className="kw-btn kw-btn-lg" href="#how">
                How it works
              </a>
            </div>
            <div className="site-install">
              <span className="site-prompt" aria-hidden="true">
                $
              </span>
              <ScrollArea className="site-install-cmd" label="Install command"><code>{INSTALL}</code></ScrollArea>
              <CopyButton text={INSTALL} label="Copy install command" />
            </div>
            <dl className="site-stats">
              <div className="site-stat">
                <dt>Built-in steps</dt>
                <dd className="kw-num">{steps}</dd>
              </div>
              <div className="site-stat">
                <dt>KraftWizard servers involved</dt>
                <dd className="kw-num">0</dd>
              </div>
              <div className="site-stat">
                <dt>Runtime licence</dt>
                <dd>MIT</dd>
              </div>
              <div className="site-stat">
                <dt>Needed to self-host</dt>
                <dd>Postgres</dd>
              </div>
            </dl>
          </div>
          <div className="site-hero-visual kw-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="site-codecard ws-defcard">
              <div className="site-codecard-head">
                <span className="site-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                wf_lead_routing.json
              </div>
              <pre className="kw-code" tabIndex={0} aria-label="Workflow definition excerpt">
                <code dangerouslySetInnerHTML={{ __html: highlightJson(JSON.stringify(heroExcerpt(), null, 2)) }} />
              </pre>
            </div>
            <HeroRun />
          </div>
        </div>
      </section>

      {/* ============================ Playground ============================ */}
      <section className="site-section site-section-tight" id="playground" aria-labelledby="pgTitle">
        <div className="site-wrap">
          <div className="site-head site-reveal">
            <p className="site-eyebrow">
              <Icon name="play" className="kw-i-sm" />
              Live playground
            </p>
            <h2 className="site-h2" id="pgTitle">
              The editor your users get, inside your app.
            </h2>
            <p className="site-lede">
              This is <span className="site-code-inline">@kraftwizard/workflow-builder</span> embedded in Orbit CRM, a pretend customer, with the MIT runtime behind its test runs. Orbit owns saving and production runs; the editor owns everything in between.
            </p>
          </div>
        </div>
        <div className="site-wrap site-wrap-wide">
          <Playground />
        </div>
      </section>

      {/* ============================ How it works ============================ */}
      <section className="site-section site-section-alt" id="how" aria-labelledby="howTitle">
        <div className="site-wrap">
          <div className="site-head site-reveal">
            <p className="site-eyebrow">How it works</p>
            <h2 className="site-h2" id="howTitle">
              Your users design. Your backend runs. We’re not in the loop.
            </h2>
            <p className="site-lede">The editor produces a plain JSON definition. The runtime is a library you install next to the rest of your code, with adapters for the infrastructure you already run.</p>
          </div>
          <div className="ws-how">
            <article className="site-card site-reveal">
              <span className="site-n">1</span>
              <h3 className="site-h3">Embed the editor</h3>
              <p>
                Mount the builder where your users manage automations. They drag in steps, map data with <span className="kw-var">{'{{form.workEmail}}'}</span> and test against sample input.
              </p>
            </article>
            <article className="site-card site-reveal">
              <span className="site-n">2</span>
              <h3 className="site-h3">Store the definition</h3>
              <p>On save you get versioned JSON — nodes, edges and settings. Keep it in your database, next to the account it belongs to.</p>
            </article>
            <article className="site-card site-reveal">
              <span className="site-n">3</span>
              <h3 className="site-h3">Run it in your backend</h3>
              <p>
                <span className="site-code-inline">workflow-core</span> executes it with your storage, queue, credentials and custom steps — retries, delays and branching included.
              </p>
            </article>
          </div>
          <Diagram />
        </div>
      </section>

      {/* ============================ Steps ============================ */}
      <section className="site-section" id="steps" aria-labelledby="stepsTitle">
        <div className="site-wrap">
          <div className="site-head site-reveal">
            <p className="site-eyebrow">Step library</p>
            <h2 className="site-h2" id="stepsTitle">
              {steps} built-in steps. Add your own in TypeScript.
            </h2>
            <p className="site-lede">Triggers, logic, actions, AI and utilities ship with the MIT runtime. Your product’s own actions sit next to them in the same library.</p>
          </div>
          <StepLibrary />

          <div className="ws-custom">
            <div className="site-reveal">
              <h3 className="site-h3" style={{ marginBottom: 8 }}>
                A custom step is a manifest, a settings form and a handler.
              </h3>
              <p className="site-p" style={{ marginBottom: 16 }}>
                Settings are declared as form fields — the editor renders them with the free KraftWizard form renderer, so your steps look native without any UI work.
              </p>
              <CodeBlock code={CUSTOM_STEP_CODE} lang="tsx" label="steps/orbit-create-ticket.ts" />
            </div>
            <div className="ws-inspector site-reveal">
              <div className="ws-inspector-head">
                <span className="ws-step-ico" style={{ background: '#0d8a6e' }}>
                  <Icon name="inbox" />
                </span>
                <div>
                  <b>Create Orbit ticket</b>
                  <small>orbit.createTicket</small>
                </div>
              </div>
              <div className="ws-inspector-body">
                <CustomStepSettings />
              </div>
              <div className="ws-inspector-note">
                <Icon name="info" className="kw-i-sm" />
                <span>
                  Rendered live from the <span className="kw-mono">settings</span> array on the left.
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================ Docs ============================ */}
      <section className="site-section site-section-alt" id="docs" aria-labelledby="docsTitle">
        <div className="site-wrap">
          <div className="site-head site-reveal">
            <p className="site-eyebrow">Getting started</p>
            <h2 className="site-h2" id="docsTitle">
              From npm install to a running workflow.
            </h2>
            <p className="site-lede">
              Embed the editor in your frontend, start a worker in your backend, and your users’ automations run on your infrastructure.{' '}
              <a href="/docs" style={{ color: 'var(--kw-accent)', fontWeight: 600 }}>
                Read the full docs →
              </a>
            </p>
          </div>
          <QuickStart />
        </div>
      </section>

      {/* ============================ Open core ============================ */}
      <section className="site-section" id="open-core" aria-labelledby="ocTitle">
        <div className="site-wrap">
          <div className="site-head site-reveal">
            <p className="site-eyebrow">Open core</p>
            <h2 className="site-h2" id="ocTitle">
              Free to run. Paid to design.
            </h2>
            <p className="site-lede">The same line as KraftWizard Forms: anything needed to run a workflow is MIT. You license the visual editor your users build with.</p>
          </div>
          <div className="ws-oc">
            <article className="site-card site-reveal">
              <h3 className="site-h3">
                <span className="site-code-inline">workflow-core</span>
                <span className="site-lic is-mit">MIT</span>
              </h3>
              <ul>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  Workflow format, validator and runtime
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  All {steps} built-in steps and the expression language
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  Postgres storage and queue adapters
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  Your workflows keep running even if you stop paying
                </li>
              </ul>
            </article>
            <article className="site-card site-reveal">
              <h3 className="site-h3">
                <span className="site-code-inline">workflow-builder</span>
                <span className="site-lic is-paid">Commercial</span>
              </h3>
              <ul>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  The visual editor, test runs, run list and run inspector
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  White-label: no KraftWizard branding when licensed
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  Offline licence key — no phone-home, never breaks a build
                </li>
                <li>
                  <Icon name="check" className="kw-i-sm" />
                  Doesn’t need a Forms licence — settings use the free renderer
                </li>
              </ul>
            </article>
          </div>
          <div className="site-table-card site-reveal">
            <ScrollArea className="site-table-scroll" label="KraftWizard Workflow packages and their licences">
              <table className="site-table">
                <caption className="kw-sr-only">KraftWizard Workflow packages and their licences</caption>
                <thead>
                  <tr>
                    <th scope="col">Package</th>
                    <th scope="col">What it is</th>
                    <th scope="col">Licence</th>
                  </tr>
                </thead>
                <tbody>
                  {PACKAGES.map((p) => (
                    <tr key={p.name}>
                      <th scope="row">
                        <code>{p.name}</code>
                      </th>
                      <td>{p.desc}</td>
                      <td>
                        <span className={`site-lic ${p.licence === 'MIT' ? 'is-mit' : 'is-paid'}`}>{p.licence}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </div>
        </div>
      </section>

      {/* ============================ Pricing / early access ============================ */}
      <section className="site-section site-section-alt" id="pricing" aria-labelledby="priceTitle">
        <div className="site-wrap ws-ea">
          <div className="site-reveal">
            <p className="site-eyebrow">Pricing</p>
            <h2 className="site-h2" id="priceTitle">
              Run free. License the builder once.
            </h2>
            <p className="site-lede">
              The runtime is MIT. The builder is a perpetual licence by where it’s deployed — internal tools, a SaaS app or OEM — with unlimited tenants, quoted by our sales team. It goes on sale after KraftWizard has run the engine in production.{' '}
              <a href="/pricing" style={{ color: 'var(--kw-accent)', fontWeight: 600 }}>
                See pricing →
              </a>
            </p>
            <ul className="ws-ea-points">
              <li>
                <span className="site-tile">
                  <Icon name="box" />
                </span>
                <div>
                  <b>Early builds</b>
                  <span>The editor and runtime as they ship, with the format frozen at v1.</span>
                </div>
              </li>
              <li>
                <span className="site-tile">
                  <Icon name="message" />
                </span>
                <div>
                  <b>A say in the step library</b>
                  <span>Tell us which connectors your users need first.</span>
                </div>
              </li>
              <li>
                <span className="site-tile">
                  <Icon name="bell" />
                </span>
                <div>
                  <b>First to know</b>
                  <span>One email when the licence opens. Nothing else.</span>
                </div>
              </li>
            </ul>
          </div>
          <div className="site-reveal">
            <EarlyAccess />
          </div>
        </div>
      </section>

      {/* ============================ FAQ ============================ */}
      <section className="site-section" id="faq" aria-labelledby="faqTitle">
        <div className="site-wrap site-wrap-narrow">
          <div className="site-head is-center site-reveal">
            <p className="site-eyebrow">FAQ</p>
            <h2 className="site-h2" id="faqTitle">
              Questions worth asking.
            </h2>
          </div>
          <Faq />
        </div>
      </section>

      {/* ============================ CTA ============================ */}
      <section className="site-section site-section-tight" aria-labelledby="ctaTitle">
        <div className="site-wrap">
          <div className="site-cta site-reveal">
            <h2 className="site-h2" id="ctaTitle">
              Give your users automation. Keep the servers.
            </h2>
            <p className="site-lede">Try the editor in the playground, read how the runtime fits your backend, and join early access for the licence.</p>
            <div className="site-ctas">
              <a className="kw-btn kw-btn-primary kw-btn-lg" href="#playground">
                Open the playground <Icon name="arrow-right" className="kw-i-arrow" />
              </a>
              <a className="kw-btn kw-btn-lg" href="#pricing">
                Join early access
              </a>
            </div>
          </div>
        </div>
      </section>
    </SitePage>
  );
}
