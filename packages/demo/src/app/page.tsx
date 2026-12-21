'use client';

import Link from 'next/link';
import { buyUrl, contactUrl, CopyButton, highlightJson, Icon, PRODUCT_LINKS, ScrollArea, SitePage } from '@kraftwizard/site-kit';
import { Faq, Gallery, HERO_JSON, HeroForm, LogicDemo, Quickstart } from '../components/site/home/Live';
import { Playground } from '../components/site/home/Playground';

/**
 * The KraftWizard Forms home page, as the design prototype draws it
 * (internal/prototypes/kraftwizard/forms.html). Every form on it is the real
 * renderer, and the playground is the real designer.
 */

const INSTALL = 'npm i @kraftwizard/forms-core @kraftwizard/forms-components';

const PACKAGES = [
  { name: '@kraftwizard/forms-core', licence: 'MIT', desc: 'Schema, store, renderer and engines' },
  { name: '@kraftwizard/forms-components', licence: 'MIT', desc: '64 accessible field components' },
  { name: '@kraftwizard/forms-themes', licence: 'MIT', desc: '5 CSS themes' },
  { name: '@kraftwizard/expressions', licence: 'MIT', desc: 'No-eval expression evaluator, shared with Workflow' },
  { name: '@kraftwizard/sanitize-dompurify', licence: 'MIT', desc: 'HTML sanitizer adapter' },
  { name: '@kraftwizard/forms-builder', licence: 'Commercial', desc: 'Drag-and-drop designer' },
];

const TIERS = [
  { id: 'core', name: 'Renderer', price: 'Free', cadence: 'MIT, forever', tagline: 'Everything needed to render and validate forms in production.', cta: 'Install from npm', href: '/docs#install',
    features: ['64 field types', 'JSON schema renderer', 'Validation and conditional logic', 'Accessibility tested in CI', 'No eval: runs under a strict CSP', 'Unlimited production use'] },
  { id: 'startup', name: 'StartUp', price: '$399', cadence: 'one-time · 1 domain', tagline: 'The visual designer, for one product.', cta: 'Buy StartUp', href: buyUrl('startup'),
    features: ['Everything in the renderer', 'Drag-and-drop designer', 'Live preview and PDF export', 'Unlimited developers', '12 months of updates', 'Email support'] },
  { id: 'business', name: 'Business', price: '$799', cadence: 'one-time · 3 domains', tagline: 'For teams shipping several products.', cta: 'Buy Business', href: buyUrl('business'), featured: true,
    features: ['Everything in StartUp', 'Three domains', 'Priority email support', '12 months of updates'] },
  { id: 'enterprise', name: 'Enterprise', price: 'Contact sales', cadence: 'one-time · unlimited', tagline: 'SaaS rights, and your customers’ own domains.', cta: 'Contact sales', href: contactUrl('forms', 'enterprise'),
    features: ['Everything in Business', 'Unlimited domains, each listed in your key', 'Your customers’ own domains', 'Embed the designer in a product you sell', 'Priority support', '12 months of updates'] },
];

const FAQ: [string, React.ReactNode][] = [
  ['What exactly is free?', '@kraftwizard/forms-core, components, themes, expressions and sanitize-dompurify are MIT licensed. You can render, validate and ship forms in a commercial product without paying anything. The licence covers unlimited production use, forever.'],
  ['What do I pay for, then?', 'The drag-and-drop designer — @kraftwizard/forms-builder. If you define your forms as JSON by hand or generate them programmatically, you never need it.'],
  ['Is the licence per developer or per domain?', 'Per domain, not per seat. Your whole team can work on a project covered by one licence. Your key lists each domain, with no wildcards; subdomains are covered when you choose them.'],
  ['What happens after 12 months?', 'Nothing breaks, and no watermark appears: a version released after your updates end still runs licensed, with a note in the browser console. Renew for another 12 months of updates at 40% of the price, $160 or $320.'],
  ['Can I try the designer first?', 'Yes — the playground on this page is the real thing, running unlicensed. It works fully on localhost so you can evaluate it properly before buying.'],
  ['Does the licence check phone home?', 'No. Keys are verified offline against a public key embedded in the package, so it works air-gapped. A missing key never breaks your build: it only shows an evaluation watermark.'],
  ['Can I use it inside a SaaS product?', 'Yes. Enterprise covers public web and SaaS deployment, including your customers’ own domains. Contact sales for it.'],
  ['Can I get a refund?', 'We don’t offer refunds. The designer is fully usable for free, with a watermark, so you can try everything before you buy.'],
  ['Do I need a Forms licence for the Workflow builder?', 'No. They’re separate licences. The workflow editor draws its settings panels with the free MIT form renderer, not the paid designer.'],
  [
    'I just want hosted forms — no code.',
    <>
      Then you want KraftWizard, our hosted app: build forms, collect submissions and automate what happens next without installing anything. It’s built on these same packages.{' '}
      <a href={PRODUCT_LINKS.app} style={{ color: 'var(--kw-accent)', fontWeight: 600 }}>
        Open KraftWizard →
      </a>
    </>,
  ],
];

export default function HomePage() {
  return (
    <SitePage>
        {/* ============================ Hero ============================ */}
        <section className="site-hero" aria-labelledby="heroTitle">
          <div className="site-hero-bg" aria-hidden="true"></div>
          <div className="site-wrap site-hero-grid">
            <div className="kw-fade-up">
              <a className="site-badge" href="#open-core"><span className="site-dot"></span>MIT renderer · commercial designer</a>
              <h1 className="site-h1" id="heroTitle">The React form builder that ships <span className="site-gradient-text">what you design</span>.</h1>
              <p className="site-lede">Build forms visually or define them as JSON. The designer, the preview and your production form all run the same renderer — so nothing drifts, and nothing surprises you in production.</p>
              <div className="site-ctas">
                <a className="kw-btn kw-btn-primary kw-btn-lg" href="#playground">Try the playground <Icon name="arrow-right" className="kw-i-arrow" /></a>
                <Link className="kw-btn kw-btn-lg" href="/docs">Read the docs</Link>
              </div>
              <div className="site-install">
                <span className="site-prompt" aria-hidden="true">$</span>
                <ScrollArea className="site-install-cmd" label="Install command"><code>npm i @kraftwizard/forms-core @kraftwizard/forms-components</code></ScrollArea>
                <CopyButton text={INSTALL} label="Copy install command" />
              </div>
              <dl className="site-stats">
                <div className="site-stat"><dt>Field types</dt><dd className="kw-num">64</dd></div>
                <div className="site-stat"><dt>Tests passing</dt><dd className="kw-num">1,600+</dd></div>
                <div className="site-stat"><dt>eval calls</dt><dd className="kw-num">0</dd></div>
                <div className="site-stat"><dt>Renderer licence</dt><dd>MIT</dd></div>
              </dl>
            </div>
            <div className="site-hero-visual kw-fade-up" style={{ animationDelay: '120ms' }}>
              <div className="site-codecard">
                <div className="site-codecard-head"><span className="site-dots" aria-hidden="true"><i></i><i></i><i></i></span>signup.form.json</div>
                <pre className="kw-code" tabIndex={0} aria-label="Example form schema"><code dangerouslySetInnerHTML={{ __html: highlightJson(HERO_JSON) }} /></pre>
              </div>
              <div className="site-rendered">
                <span className="site-rendered-tag"><Icon name="eye" className="kw-i-xs" />Rendered</span>
                <div className="fs-hero-form"><HeroForm /></div>
              </div>
            </div>
          </div>
        </section>

        {/* ============================ Playground ============================ */}
        <section className="site-section site-section-tight" id="playground" aria-labelledby="pgTitle">
          <div className="site-wrap">
            <div className="site-head site-reveal">
              <p className="site-eyebrow"><Icon name="play" className="kw-i-sm" />Live playground</p>
              <h2 className="site-h2" id="pgTitle">The real designer, running inside someone else’s app.</h2>
              <p className="site-lede">This is <span className="site-code-inline">@kraftwizard/forms-builder</span> embedded in Orbit CRM, a pretend customer. Orbit owns the header, the Save button and the database. The builder owns everything in between — and stores nothing itself.</p>
            </div>
          </div>
          <div className="site-wrap site-wrap-wide">
            <Playground />
          </div>
        </section>

        {/* ============================ Pillars ============================ */}
        <section className="site-section site-section-alt" id="features" aria-labelledby="featTitle">
          <div className="site-wrap">
            <div className="site-head site-reveal">
              <p className="site-eyebrow">Why it holds up</p>
              <h2 className="site-h2" id="featTitle">Built for the parts nobody demos.</h2>
              <p className="site-lede">Any form builder looks good in a screenshot. These are the things that decide whether it survives a security review and an accessibility audit.</p>
            </div>
            <div className="site-bento">
              <article className="site-card is-interactive is-wide site-reveal">
                <span className="site-tile"><Icon name="accessibility" /></span>
                <h3 className="site-h3">Accessible, and tested for it</h3>
                <p>Every field type is rendered against axe in CI — not a checklist, an assertion. Labels are programmatically bound, composite controls carry real grid and radiogroup semantics, and the whole library is keyboard-navigable.</p>
                <div className="site-card-visual">
                  <div className="site-mini" aria-label="Example accessibility test result">
                    <div className="site-mini-row"><b>axe · every registered component</b><span className="ok">0 violations</span></div>
                    <div className="site-meter"><i style={{ width: '100%' }}></i></div>
                    <div className="site-mini-row" style={{ marginTop: '10px' }}><span>labels bound</span><span className="ok">✓</span></div>
                    <div className="site-mini-row"><span>keyboard reachable</span><span className="ok">✓</span></div>
                    <div className="site-mini-row"><span>radiogroup / grid semantics</span><span className="ok">✓</span></div>
                  </div>
                </div>
              </article>
              <article className="site-card is-interactive is-wide site-reveal">
                <span className="site-tile"><Icon name="shield" /></span>
                <h3 className="site-h3">Runs under a strict CSP</h3>
                <p>Computed fields parse to an AST and run through an allowlist interpreter. No <span className="site-code-inline">eval</span>, no Function constructor, no unsafe-eval. HTML fields escape by default and render markup only when you supply a sanitizer.</p>
                <div className="site-card-visual">
                  <div className="site-mini" aria-label="Content security policy example">
                    <div><b>Content-Security-Policy:</b> script-src &apos;self&apos;</div>
                    <div className="site-mini-row" style={{ marginTop: '8px' }}><span className="bad">eval()</span><span>0 calls</span></div>
                    <div className="site-mini-row"><span className="bad">new Function()</span><span>0 calls</span></div>
                    <div className="site-mini-row"><span>{'{'}{'{'}seats{'}'}{'}'} × 12 → AST → 300</span><span className="ok">safe</span></div>
                  </div>
                </div>
              </article>
              <article className="site-card is-interactive site-reveal">
                <span className="site-tile"><Icon name="apps" /></span>
                <h3 className="site-h3">One renderer, everywhere</h3>
                <p>The builder canvas, the preview and your production form are the same code path. What you design is literally what ships.</p>
                <div className="site-card-visual"><div className="fs-flowline"><span>canvas</span><Icon name="arrow-right" className="kw-i-sm" /><span>preview</span><Icon name="arrow-right" className="kw-i-sm" /><span>production</span></div></div>
              </article>
              <article className="site-card is-interactive site-reveal">
                <span className="site-tile"><Icon name="braces" /></span>
                <h3 className="site-h3">JSON in, form out</h3>
                <p>Forms are plain JSON — versionable, diffable, storable in your database. Submissions come back keyed by the field names you chose, not generated ids.</p>
                <div className="site-card-visual"><div className="site-mini">&quot;name&quot;: &quot;workEmail&quot; → <b>values.workEmail</b></div></div>
              </article>
              <article className="site-card is-interactive site-reveal">
                <span className="site-tile"><Icon name="key" /></span>
                <h3 className="site-h3">A licence that works offline</h3>
                <p>Keys are verified against a public key inside the package — no phone-home, works air-gapped, and never breaks a build.</p>
                <div className="site-card-visual"><div className="site-mini"><div className="site-mini-row"><span>ECDSA P-256 signature</span><span className="ok">verified</span></div><div className="site-mini-row"><span>network calls</span><span>0</span></div></div></div>
              </article>
              <article className="site-card is-interactive site-reveal" style={{ gridColumn: '1 / -1' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 40px', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ maxWidth: '560px' }}>
                    <h3 className="site-h3">Five themes, one token system</h3>
                    <p>Default, Bootstrap, Material, Compact and Dark ship as plain CSS. Change the accent, radius and font with tokens — or match your app exactly from the designer’s Theme panel.</p>
                  </div>
                  <div className="fs-themes" aria-label="Included themes">
                    <span><i style={{ background: '#5b4cf0' }}></i>Default</span>
                    <span><i style={{ background: '#0d6efd' }}></i>Bootstrap</span>
                    <span><i style={{ background: '#6750a4' }}></i>Material</span>
                    <span><i style={{ background: '#17151f' }}></i>Compact</span>
                    <span><i style={{ background: '#15141b', boxShadow: 'inset 0 0 0 2px #8d82ff' }}></i>Dark</span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ============================ Components ============================ */}
        <section className="site-section" id="components" aria-labelledby="compTitle">
          <div className="site-wrap">
            <div className="site-head-row site-reveal">
              <div className="site-head">
                <p className="site-eyebrow">Components</p>
                <h2 className="site-h2" id="compTitle">64 components. One design system.</h2>
                <p className="site-lede">Text, choice, date, file, layout, display and action fields that share one set of tokens. Pick one to render it live with the MIT renderer.</p>
              </div>
            </div>
            <Gallery />
          </div>
        </section>

        {/* ============================ Logic ============================ */}
        <section className="site-section site-section-alt" id="logic" aria-labelledby="logicTitle">
          <div className="site-wrap site-split">
            <div className="site-reveal">
              <p className="site-eyebrow">Conditional logic</p>
              <h2 className="site-h2" id="logicTitle">Rules your team writes without code.</h2>
              <p className="site-lede">Show, hide and require fields from answers. Designers build rules in plain language; your schema stores them as data your renderer evaluates — no <span className="site-code-inline">eval</span>, no custom JavaScript.</p>
              <ul className="site-checklist">
                <li><span className="site-tick"><Icon name="check" /></span>Values arrive keyed by your field names</li>
                <li><span className="site-tick"><Icon name="check" /></span>Validation errors surface on submit, not silently</li>
                <li><span className="site-tick"><Icon name="check" /></span>Conditionally hidden fields never block submission</li>
                <li><span className="site-tick"><Icon name="check" /></span>Works in Next.js App Router without a client-only wrapper</li>
              </ul>
            </div>
            <div className="site-live fs-logic site-reveal">
              <div className="site-live-head"><span><span className="site-pulse" aria-hidden="true"></span>&nbsp; <b>Live</b> · change the team size</span><span className="kw-mono">customer-onboarding · step 2</span></div>
              <div className="site-live-body"><LogicDemo /></div>
              <div className="site-live-note"><Icon name="branch" className="kw-i-sm" /><span>“Security &amp; compliance” is shown when <code>teamSize</code> is <code>201–1,000</code> or <code>1,000+</code>.</span></div>
            </div>
          </div>
        </section>

        {/* ============================ Docs ============================ */}
        <section className="site-section" id="docs" aria-labelledby="docsTitle">
          <div className="site-wrap">
            <div className="site-head site-reveal">
              <p className="site-eyebrow">Getting started</p>
              <h2 className="site-h2" id="docsTitle">Three lines to render a form.</h2>
              <p className="site-lede">Register the components once, hand <span className="site-code-inline">&lt;KraftForm&gt;</span> a schema, and you get validation, conditional logic and accessible markup without wiring anything up.</p>
            </div>
            <div className="site-docs site-reveal">
              <Quickstart />
            </div>
          </div>
        </section>

        {/* ============================ Open core ============================ */}
        <section className="site-section site-section-alt" id="open-core" aria-labelledby="ocTitle">
          <div className="site-wrap">
            <div className="site-head site-reveal">
              <p className="site-eyebrow">Open core</p>
              <h2 className="site-h2" id="ocTitle">Free to render. Paid to design.</h2>
              <p className="site-lede">Everything needed to render a form is MIT and always will be — ship it in production without paying us anything. Buy a licence only if you want the visual designer.</p>
            </div>
            <div className="site-table-card site-reveal">
              <ScrollArea className="site-table-scroll" label="KraftWizard Forms packages and their licences">
                <table className="site-table">
                  <caption className="kw-sr-only">KraftWizard Forms packages and their licences</caption>
                  <thead><tr><th scope="col">Package</th><th scope="col">What it is</th><th scope="col">Licence</th></tr></thead>
                  <tbody>
                    {PACKAGES.map((p) => (
                      <tr key={p.name}>
                        <th scope="row"><code>{p.name}</code></th>
                        <td>{p.desc}</td>
                        <td><span className={`site-lic ${p.licence === 'MIT' ? 'is-mit' : 'is-paid'}`}>{p.licence}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            </div>
          </div>
        </section>

        {/* ============================ Pricing ============================ */}
        <section className="site-section" id="pricing" aria-labelledby="priceTitle">
          <div className="site-wrap">
            <div className="site-head is-center site-reveal">
              <p className="site-eyebrow">Pricing</p>
              <h2 className="site-h2" id="priceTitle">Pay once for the designer. Render free forever.</h2>
              <p className="site-lede">Licences are per domain, not per seat, and perpetual — with 12 months of updates. Buy StartUp or Business in your account, and your key arrives at once.</p>
            </div>
            <div className="site-prices">
              {TIERS.map((t, i) => (
                <article key={t.id} className={`site-price${t.featured ? ' is-featured' : ''} site-reveal`} style={{ transitionDelay: `${i * 60}ms` }}>
                  {t.featured ? <span className="site-price-flag">Most popular</span> : null}
                  <h3>{t.name}</h3>
                  <div className="site-price-amt kw-num">{t.price}</div>
                  <div className="site-price-cad">{t.cadence}</div>
                  <p className="site-price-tag">{t.tagline}</p>
                  <ul>
                    {t.features.map((f) => (
                      <li key={f}><Icon name="check" /><span>{f}</span></li>
                    ))}
                  </ul>
                  <a className={`kw-btn${t.featured ? ' kw-btn-primary' : ''} kw-btn-lg`} href={t.href}>{t.cta}</a>
                </article>
              ))}
            </div>
            <p className="site-fine">Prices in USD, before tax. Licences are perpetual — the version you buy keeps working indefinitely. Renewal is 40% of the price; StartUp to Business is $400. <Link href="/pricing" style={{ color: 'var(--kw-accent)', fontWeight: '600' }}>Compare the licences</Link></p>
          </div>
        </section>

        {/* ============================ FAQ ============================ */}
        <section className="site-section site-section-alt" id="faq" aria-labelledby="faqTitle">
          <div className="site-wrap site-wrap-narrow">
            <div className="site-head is-center site-reveal">
              <p className="site-eyebrow">FAQ</p>
              <h2 className="site-h2" id="faqTitle">Questions worth asking.</h2>
            </div>
            <Faq items={FAQ} />
          </div>
        </section>

        {/* ============================ CTA ============================ */}
        <section className="site-section site-section-tight" aria-labelledby="ctaTitle">
          <div className="site-wrap">
            <div className="site-cta site-reveal">
              <h2 className="site-h2" id="ctaTitle">Start with the free renderer.</h2>
              <p className="site-lede">Nothing to sign up for. Add the package, render a form, and license the designer when your team wants to build forms visually.</p>
              <div className="site-ctas">
                <a className="kw-btn kw-btn-primary kw-btn-lg" href="#playground">Open the playground <Icon name="arrow-right" className="kw-i-arrow" /></a>
                <Link className="kw-btn kw-btn-lg" href="/pricing">See licences</Link>
              </div>
              <div className="site-install">
                <span className="site-prompt" aria-hidden="true">$</span>
                <ScrollArea className="site-install-cmd" label="Install command"><code>npm i @kraftwizard/forms-core @kraftwizard/forms-components</code></ScrollArea>
                <CopyButton text={INSTALL} label="Copy install command" />
              </div>
            </div>
          </div>
        </section>
    </SitePage>
  );
}
