import Link from 'next/link';
import { ACCOUNT_ORIGIN, buyUrl, contactUrl, Icon, ScrollArea, SitePage } from '@kraftwizard/site-kit';

/**
 * Pricing, as the design prototype draws it (internal/prototypes/kraftwizard/
 * forms-pricing.html). Open core: the renderer and components are MIT and
 * free; the designer is licensed once, per domain, with a year of updates.
 * StartUp and Business are bought on the account portal; Enterprise is
 * Contact sales there.
 */

type Value = boolean | string;

const ROWS: [string, Value, Value, Value, Value][] = [
  ['MIT renderer, 64 components and five themes', true, true, true, true],
  ['Drag-and-drop designer', false, true, true, true],
  ['Production domains', 'Any', '1', '3', 'Unlimited, each listed'],
  ['Subdomains of a licensed domain', '—', 'If you choose', 'If you choose', 'If you choose'],
  ['Preview deployments on Vercel, Netlify or Pages', '—', '1', 'Up to 3', 'Up to 5'],
  ['Your own products and internal tools', true, true, true, true],
  ['Embed the designer in a product you sell', '—', false, false, true],
  ['Your customers’ own domains', '—', false, false, true],
  ['No evaluation watermark', '—', true, true, true],
  ['Developers and users', 'Unlimited', 'Unlimited', 'Unlimited', 'Unlimited'],
  ['Updates', 'Always free', '12 months', '12 months', '12 months'],
  ['Another 12 months of updates', '—', '$160', '$320', 'Contact sales'],
  ['Support', 'Community', 'Email', 'Priority email', 'Priority'],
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
        <h1 className="site-h1">Render free. License the designer once.</h1>
        <p className="site-lede">A perpetual licence for the visual designer, priced by the domains it runs on, with 12 months of updates. The renderer every form runs on is MIT and free, forever.</p>
      </div></section>
      <div className="site-wrap kws-main">
        <div className="kws-free">
          <span className="site-tile"><Icon name="shield" /></span>
          <div><h2>Rendering is free under MIT.</h2><p><code>@kraftwizard/forms-core</code>, <code>@kraftwizard/forms-components</code>, <code>@kraftwizard/forms-themes</code>, <code>@kraftwizard/expressions</code> and <code>@kraftwizard/sanitize-dompurify</code> render, validate and submit forms in any product, commercial ones included. No key, no limits, no calls home. You only pay if people build forms with the designer.</p></div>
          <Link className="kw-btn" href="/docs#install">Install the renderer</Link>
        </div>
        <div className="kws-plans"><div className="kws-plan">
        <h3>StartUp</h3><p className="kws-plan-who">For one product: your app, your site or your back office.</p>
        <div className="kws-plan-amt"><b>$399</b></div><div className="kws-plan-cad">One-time · 1 domain</div>
        <ul><li><Icon name="check" /><span>The designer: canvas, rules, themes, templates, preview, code and PDF export</span></li><li><Icon name="check" /><span>One production domain, and its subdomains if you choose</span></li><li><Icon name="check" /><span>Its preview deployment on Vercel, Netlify or Pages</span></li><li><Icon name="check" /><span>Unlimited developers and users</span></li><li><Icon name="check" /><span>12 months of updates</span></li><li><Icon name="check" /><span>Email support</span></li></ul>
        <a className="kw-btn" href={buyUrl('startup')}>Buy StartUp</a>
      </div><div className="kws-plan is-featured"><span className="kws-plan-flag">Most chosen</span>
        <h3>Business</h3><p className="kws-plan-who">For teams that ship several products.</p>
        <div className="kws-plan-amt"><b>$799</b></div><div className="kws-plan-cad">One-time · 3 domains</div>
        <ul><li><Icon name="check" /><span>Everything in StartUp</span></li><li><Icon name="check" /><span>Three production domains, and their subdomains if you choose</span></li><li><Icon name="check" /><span>Up to three preview deployments</span></li><li><Icon name="check" /><span>Priority email support</span></li><li><Icon name="check" /><span>12 months of updates</span></li></ul>
        <a className="kw-btn kw-btn-primary" href={buyUrl('business')}>Buy Business</a>
      </div><div className="kws-plan">
        <h3>Enterprise</h3><p className="kws-plan-who">For a SaaS product whose customers build their own forms in it.</p>
        <div className="kws-plan-amt"><b>Contact sales</b></div><div className="kws-plan-cad">One-time · unlimited domains</div>
        <ul><li><Icon name="check" /><span>Everything in Business</span></li><li><Icon name="check" /><span>SaaS rights: embed the designer in a product you sell</span></li><li><Icon name="check" /><span>Unlimited domains, each listed in your key, and your customers’ own domains</span></li><li><Icon name="check" /><span>Priority support</span></li><li><Icon name="check" /><span>12 months of updates</span></li></ul>
        <a className="kw-btn" href={contactUrl('forms', 'enterprise')}>Contact sales</a>
      </div></div>
        <p className="site-fine">Renew for another 12 months of updates at 40% of the price: $160 for StartUp, $320 for Business. Move from StartUp to Business for $400, keeping the date your updates run until.</p>
        <section className="kws-compare" aria-labelledby="cmpTitle"><h2 id="cmpTitle">What each licence covers</h2><ScrollArea className="kws-table-wrap" label="What each licence covers"><table className="kws-table">
          <thead><tr><th scope="col">Compare</th><th scope="col">Renderer only</th><th scope="col">StartUp</th><th scope="col">Business</th><th scope="col">Enterprise</th></tr></thead>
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
          <h3>What exactly is free?</h3><p>Everything you need to render forms: <code>@kraftwizard/forms-core</code>, <code>@kraftwizard/forms-components</code>, <code>@kraftwizard/forms-themes</code>, <code>@kraftwizard/expressions</code> and <code>@kraftwizard/sanitize-dompurify</code> are MIT licensed. Ship them in a commercial product without paying us anything.</p>
          <h3>What do I pay for, then?</h3><p>The drag-and-drop designer, <code>@kraftwizard/forms-builder</code>. If you write schemas by hand or generate them in code, you never need it.</p>
          <h3>Is it per developer or per domain?</h3><p>Per domain. Your whole team works under one licence. Your key lists each domain exactly, with no wildcards: a licence for <code>acme.com</code> covers <code>app.acme.com</code> when you choose subdomains. It can also list as many preview deployments on Vercel, Netlify or Cloudflare Pages as it has domains, at most five, and they don&apos;t count against your domains. <code>localhost</code>, <code>*.localhost</code> and loopback addresses (<code>127.0.0.1</code>, <code>[::1]</code>) never need a key; a <code>.local</code> name or <code>0.0.0.0</code> does.</p>
          <h3>Can I change my domains?</h3><p>Yes, twice a year in your account, and more often through support. Each change issues a new key.</p>
          <h3>When do I need Enterprise?</h3><p>When the designer is part of a product you sell, so your customers&apos; users build forms in it, often on their own domains. StartUp and Business cover the designer on your own domains: your app, your site, your internal tools. <a href={contactUrl('forms', 'enterprise')}>Contact sales</a> for Enterprise.</p>
          <h3>What happens after 12 months?</h3><p>Nothing breaks, and no watermark appears. The licence is perpetual, and a version released after your updates end still runs licensed, with a note in the browser console. Renew for another 12 months of updates at 40% of the price: $160 for StartUp, $320 for Business.</p>
          <h3>Can we try it before buying?</h3><p>Yes. The <Link href="/builder">builder on this site</Link> is the real designer, running without a key. Installed, it is fully functional with no time limit; away from local addresses it shows a small evaluation watermark until you add your key.</p>
          <h3>Can I get a refund?</h3><p>We don&apos;t offer refunds. The designer is fully usable for free, with a watermark, so you can try everything before you buy. If something went wrong with a purchase, <a href={contactUrl('forms')}>contact us</a>.</p>
          <h3>Does the licence check call home?</h3><p>No. Keys are verified offline against a public key in the package, so they work air-gapped, and a missing or expired key never breaks your build.</p>
          <h3>Do I need a Forms licence for the Workflow builder?</h3><p>No. They are separate licences, and the Workflow builder draws its step settings with the free renderer.</p>
          <h3>Who sells the licence?</h3><p>KraftWizard does, on <a href={ACCOUNT_ORIGIN}>{new URL(ACCOUNT_ORIGIN).host}</a>. Stripe takes the payment and the tax and issues your invoice, and your key arrives by email and in your account.</p>
        </div></section>
        <p className="site-fine">Prices in US dollars, before tax. Licences are perpetual: the version you buy keeps working.</p>
      </div>
    </SitePage>
  );
}
