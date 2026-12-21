import Link from 'next/link';
import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
import { Icon, PRODUCT_LINKS, ScrollArea, SitePage, contactUrl } from '@kraftwizard/site-kit';

/**
 * Pricing, as the design prototype draws it (internal/prototypes/
 * kraftwizard/workflow-pricing.html). Open core: the runtime is MIT and free;
 * the builder is a perpetual licence, by where it's deployed. Every Workflow
 * and Suite licence is quoted by sales (licence portal plan, §8), so no price
 * is shown: each tier's button opens the account site's Contact sales form.
 */

/** Contact sales for a tier, on the account site. */
const contact = (tier: 'internal' | 'saas' | 'oem') => contactUrl('workflow', tier);

type Value = boolean | string;

const steps = BUILT_IN_STEPS.length;

const ROWS: [string, Value, Value, Value, Value][] = [
  [`MIT runtime, ${steps} built-in steps, Postgres adapters`, true, true, true, true],
  ['Visual builder, run list and run inspector', false, true, true, true],
  ['Use in your own internal tools', false, true, true, true],
  ['Embed in a product you sell', false, false, true, true],
  ['Unlimited tenants and end users', '—', true, true, true],
  ['No KraftWizard marks (licence key)', '—', true, true, true],
  ['Redistribute to other companies', false, false, false, true],
  ['Updates', 'Always free', '12 months', '12 months', 'Agreed'],
  ['Support', 'Community', 'Email', 'Email', 'Priority'],
];

function Cell({ value }: { value: Value }) {
  if (value === true)
    return (
      <span className="site-yes" aria-label="Included" role="img">
        <Icon name="check" />
      </span>
    );
  if (value === false)
    return (
      <span className="site-no" aria-label="Not included" role="img">
        <Icon name="minus" />
      </span>
    );
  return <>{value}</>;
}

export default function PricingPage() {
  return (
    <SitePage>
      <section className="kws-pagehead"><div className="site-wrap">
        <p className="site-eyebrow">Pricing</p>
        <h1 className="site-h1">Run free. License the builder once.</h1>
        <p className="site-lede">A perpetual licence for the editor your users see, priced by where it’s deployed. The runtime that executes every workflow is MIT and free, forever.</p>
      </div></section>
      <div className="site-wrap kws-main">
        <div className="kws-free">
          <span className="site-tile"><Icon name="cpu" /></span>
          <div><h2>The runtime is MIT — free for any use.</h2><p><code>@kraftwizard/workflow-core</code>: the format, the runtime, {steps} built-in steps and the Postgres adapters. No key, no limits, no calls home. Your workflows keep running whether or not you buy anything.</p></div>
          <Link className="kw-btn" href="/docs#install">Install the runtime</Link>
        </div>
        <div className="kws-plans"><div className="kws-plan">
          <h3>Internal use</h3><p className="kws-plan-who">For tools your own team uses: back office, ops, internal portals.</p>
          <div className="kws-plan-amt"><b>By quote</b></div><div className="kws-plan-cad">One-time · per company</div>
          <ul><li><Icon name="check" /><span>The builder, run list and run inspector</span></li><li><Icon name="check" /><span>Unlimited developers and internal users</span></li><li><Icon name="check" /><span>Every v1 feature: approvals, test runs, versions, allowlists</span></li><li><Icon name="check" /><span>12 months of updates</span></li><li><Icon name="check" /><span>Renew for more updates, or keep the version you have</span></li></ul>
          <a className="kw-btn" href={contact('internal')}>Contact sales</a>
        </div><div className="kws-plan is-featured"><span className="kws-plan-flag">Most chosen</span>
          <h3>SaaS app</h3><p className="kws-plan-who">For one product you sell, with unlimited tenants and end users.</p>
          <div className="kws-plan-amt"><b>By quote</b></div><div className="kws-plan-cad">One-time · per SaaS app</div>
          <ul><li><Icon name="check" /><span>Everything in Internal use</span></li><li><Icon name="check" /><span>Embed in one customer-facing product</span></li><li><Icon name="check" /><span>Unlimited tenants, users and workflows — never priced by runs</span></li><li><Icon name="check" /><span>White-label: no KraftWizard marks</span></li><li><Icon name="check" /><span>12 months of updates, then renew or keep the version you have</span></li></ul>
          <a className="kw-btn kw-btn-primary" href={contact('saas')}>Contact sales</a>
        </div><div className="kws-plan">
          <h3>OEM</h3><p className="kws-plan-who">For products you sell to others to embed, or redistribute as a platform.</p>
          <div className="kws-plan-amt"><b>By quote</b></div><div className="kws-plan-cad">One-time · per agreement</div>
          <ul><li><Icon name="check" /><span>Everything in SaaS app</span></li><li><Icon name="check" /><span>Redistribution rights</span></li><li><Icon name="check" /><span>Several products or white-label platforms</span></li><li><Icon name="check" /><span>Priority support and a security review pack</span></li></ul>
          <a className="kw-btn" href={contact('oem')}>Contact sales</a>
        </div></div>
        <div className="kws-suite">
          <div><span className="kw-badge kw-flow">Suite</span><h2 style={{ marginTop: '8px' }}>Both builders, one licence.</h2><p>The Workflow builder with the Forms builder at a matching tier, on one key. Step settings already use the MIT form renderer, so a Workflow licence never needs Forms — the Suite is for teams who want people to design forms too. <a href={`${PRODUCT_LINKS.forms}/pricing`} style={{ color: 'var(--kw-accent)', fontWeight: '600' }}>Forms pricing</a></p></div>
          <a className="kw-btn" href={contactUrl('suite')}>Contact sales</a>
        </div>
        <section className="kws-compare" aria-labelledby="cmpTitle"><h2 id="cmpTitle">What each licence covers</h2><ScrollArea className="kws-table-wrap" label="What each licence covers"><table className="kws-table">
          <thead><tr><th scope="col">Compare</th><th scope="col">Runtime only</th><th scope="col">Internal use</th><th scope="col">SaaS app</th><th scope="col">OEM</th></tr></thead>
          <tbody>
            {ROWS.map(([label, ...cols]) => (
              <tr key={label}>
                <th scope="row" style={{ fontWeight: 400, color: 'var(--kw-text-2)' }}>{label}</th>
                {cols.map((value, i) => (
                  <td key={i}>
                    <Cell value={value} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table></ScrollArea></section>
        <section className="kws-compare" aria-labelledby="pfaq"><h2 id="pfaq">Questions</h2><div className="kws-prose">
          <h3>Is the runtime really free?</h3><p>Yes. <code>@kraftwizard/workflow-core</code> — the format, the runtime, all {steps} built-in steps and the Postgres adapters — is MIT licensed. Use it commercially, without a key and without ever paying us.</p>
          <h3>What happens when my updates run out?</h3><p>Nothing breaks. The licence is perpetual: keep using the version you have, or renew for 12 more months of updates. A version released after your updates end isn’t covered until you renew, but it doesn’t stop or show the badge: it notes in the browser console that your updates have ended. The runtime never checks a licence, so workflows keep running whatever you decide.</p>
          <h3>Do you charge per run, tenant or user?</h3><p>No. You pay for where the builder is deployed — internal tools, one SaaS app, or OEM — never for executions, tenants or seats.</p>
          <h3>Can we evaluate before buying?</h3><p>Yes. The <Link href="/builder">builder on this site</Link> is the real editor, running without a key. Installed, everything works with no time limit; a small “Unlicensed · evaluation” badge shows away from <code>localhost</code> until you add your key. Nothing is turned off.</p>
          <h3>How do we buy a licence?</h3><p>Through our sales team: every Workflow and Suite licence is quoted, so press Contact sales on the tier you want. Once it’s agreed we issue your key, which lists the domains you run on. Keys are checked offline, so there is nothing of ours to call at runtime.</p>
          <h3>Can we get a refund?</h3><p>No. The builder is fully usable without a key — the one difference is a small “Unlicensed · evaluation” badge — so you can try everything before you buy. We may make an exception in a case we think fair.</p>
        </div></section>
        <p className="site-fine">Every Workflow and Suite licence is quoted by our sales team, in US dollars, before tax.</p>
      </div>
    </SitePage>
  );
}
