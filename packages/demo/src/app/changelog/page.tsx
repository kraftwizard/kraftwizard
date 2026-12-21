import { Icon, SitePage } from '@kraftwizard/site-kit';

/**
 * The changelog, as the design prototype draws it (internal/prototypes/
 * kraftwizard/forms-changelog.html). The packages share one version number.
 */
export default function ChangelogPage() {
  return (
    <SitePage>
      <section className="kws-pagehead"><div className="site-wrap">
        <div className="kws-pagehead-row"><div>
          <p className="site-eyebrow">Changelog</p>
          <h1 className="site-h1">What changed, release by release.</h1>
          <p className="site-lede">All six packages share a version number. Saved forms keep loading across releases: <code className="site-code-inline">migrateSchema</code> brings an older schema up to date when it loads.</p>
        </div>
      </div>
      </div></section>
      <div className="site-wrap kws-main">
        <div className="kws-note is-warn" style={{ margin: '0 0 12px' }}><Icon name="info" /><p><strong>Placeholder releases.</strong> Nothing is published to npm yet. These entries show the format the real changelog will use, filled with changes made in the repository.</p></div>
        <div className="kws-log"><article className="kws-release" id="v0-2-0">
            <div className="kws-release-meta"><b>0.2.0</b><time dateTime="2026-10-22">22 Oct 2026</time><span className="kws-pill">Preview</span></div>
            <div className="kws-prose"><h2>Forms that behave the way they look</h2>
              <h3><code>@kraftwizard/forms-core</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li><code>formRef</code>: a handle with <code>getValues</code>, <code>setValues</code>, <code>reset(values?)</code>, <code>validate</code> and <code>submit</code>. A record that arrives after the form is on screen now loads, until the user starts editing.</li>
                <li><code>validateSchema</code> and <code>migrateSchema</code> for schemas that arrive at run time, and a JSON Schema for form files: <code>@kraftwizard/forms-core/schema.json</code>.</li>
                <li>Right-to-left layout for Arabic, Hebrew, Persian and Urdu, plural forms in messages, and locale fallback from <code>de-AT</code> to <code>de-DE</code>.</li>
                <li>Each field&apos;s DOM id carries a prefix unique to its form, so two forms on a page never repeat an id. <code>idPrefix</code> chooses it.</li>
              </ul>
              <h4>Changed</h4><ul>
                <li>Validation and submission follow what conditions put on screen. A hidden field, or one in a hidden section, is neither checked nor submitted; <code>settings.submitHiddenFields</code> sends hidden values anyway.</li>
                <li>A <code>show</code> rule without <code>else</code> hides its field until the rule holds, as the designer always drew it.</li>
                <li>Errors set with <code>setError</code> or <code>setErrors</code>, such as your server&apos;s, stay on their field until it changes and block submit meanwhile.</li>
                <li>A rule naming a validator that isn&apos;t registered fails with “This field could not be checked” instead of passing silently.</li>
              </ul>
              <h4>Fixed</h4><ul>
                <li>Fields with an explicit <code>row</code> no longer vanish when an unrowed field follows them.</li>
                <li>Computed values settle in the form store, so two fields that depend on each other can&apos;t freeze the page.</li>
                <li>One submit runs at a time: a double click while <code>onSubmit</code> waits no longer posts twice.</li>
                <li>A field that throws while rendering shows a short notice, and the rest of the form keeps working.</li>
              </ul>
              <h3><code>@kraftwizard/forms-components</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li><code>toFormData(values)</code> to post forms with files, and size limits written with their unit, such as <code>&quot;5MB&quot;</code>.</li>
              </ul>
              <h4>Fixed</h4><ul>
                <li><code>styles.css</code> no longer restyles your app: its classes apply only inside a form, and Tailwind&apos;s or Bootstrap&apos;s <code>.hidden</code>, <code>.flex</code> and <code>.container</code> behave as before.</li>
                <li>Importing one export no longer brings the whole package into your bundle.</li>
                <li>HTML fields show on server-rendered pages: their text first, the sanitized HTML once the page is live.</li>
                <li>Phone numbers are stored as valid E.164, without the national trunk prefix.</li>
              </ul>
              <h3><code>@kraftwizard/forms-builder</code> <span className="kws-pill is-paid">Licensed</span></h3>
              <h4>Added</h4><ul>
                <li>The canvas and structure tree work by keyboard and screen reader: one tab stop per field, Alt with the arrows to move, and drags announced by field name.</li>
                <li>Each designer has its own state, and its draft its own <code>storageKey</code>.</li>
                <li>PDF export in any script with a <code>font</code> of your choice, mirrored for right-to-left forms, with the answers printed through <code>values</code>.</li>
              </ul>
              <h4>Fixed</h4><ul>
                <li><code>@kraftwizard/forms-builder/styles.css</code> ships every utility the designer uses, so it no longer depends on your Tailwind build.</li>
                <li>Shortcuts act only on keys pressed inside the designer, never in your page&apos;s own fields.</li>
                <li>Licence keys verify on pages served over plain HTTP, signing keys can rotate, and a single key can be revoked.</li>
                <li>Every exported block checks the licence, inside <code>BuilderLicense</code> or on its own.</li>
              </ul>
              <h3><code>@kraftwizard/expressions</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Changed</h4><ul>
                <li>Every evaluation is bounded in time and in the size of the text and lists it produces, as well as in steps.</li>
                <li><code>today()</code>, <code>year()</code> and <code>daysBetween()</code> work in local time.</li>
              </ul>
              <h4>Migration</h4><ul>
                <li>Stored schemas load as they are. If your backend expects every key, including those of hidden fields, set <code>settings.submitHiddenFields: true</code>.</li>
              </ul>
            </div>
          </article><article className="kws-release" id="v0-1-1">
            <div className="kws-release-meta"><b>0.1.1</b><time dateTime="2026-10-09">9 Oct 2026</time><span className="kws-pill">Preview</span></div>
            <div className="kws-prose"><h2>Cleaner installs, a smaller designer</h2>
              <h3><code>@kraftwizard/forms-builder</code> <span className="kws-pill is-paid">Licensed</span></h3>
              <h4>Fixed</h4><ul>
                <li>The package no longer ships source maps carrying the designer&apos;s full source: 850 kB of its 1,459 kB.</li>
              </ul>
              <h3><code>@kraftwizard/forms-components</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Fixed</h4><ul>
                <li>Installs and type-checks cleanly on React 19, with no peer-dependency warnings.</li>
              </ul>
              <h3><code>@kraftwizard/sanitize-dompurify</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Fixed</h4><ul>
                <li>Requires DOMPurify 3.4.16 or later, the first release with fixes for both GHSA-p98j-92pf-mc4p and GHSA-6688-9rhm-gjv2.</li>
              </ul>
            </div>
          </article><article className="kws-release" id="v0-1-0">
            <div className="kws-release-meta"><b>0.1.0</b><time dateTime="2026-09-25">25 Sep 2026</time><span className="kws-pill">Preview</span></div>
            <div className="kws-prose"><h2>First preview</h2>
              <h3><code>@kraftwizard/forms-core</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li>One renderer for the designer&apos;s canvas, its preview, your production form and the PDF export.</li>
                <li>Values keyed by each field&apos;s <code>name</code>: a submission is <code>{'{'}&quot;email&quot;: &quot;…&quot;{'}'}</code>, not a generated id.</li>
                <li>A registry of field types: <code>registerFieldType</code> drives the palette, the properties panel, default values and export.</li>
                <li>Conditions with 17 operators, 6 actions and <code>and</code> / <code>or</code> nesting; field actions with debounce, scoped to each form.</li>
                <li>HTML escaped by default, a <code>navigate</code> action that refuses <code>javascript:</code> URLs, and <code>callApi</code> off until you list its hosts.</li>
              </ul>
              <h3><code>@kraftwizard/forms-components</code>, <code>@kraftwizard/forms-themes</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li>64 accessible field components, tested with axe for every registered type, and five themes on <code>--kwf-*</code> tokens.</li>
              </ul>
              <h3><code>@kraftwizard/expressions</code>, <code>@kraftwizard/sanitize-dompurify</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li>An expression evaluator with no <code>eval</code>, so computed fields run under a strict CSP, and a DOMPurify sanitizer for HTML fields.</li>
              </ul>
              <h3><code>@kraftwizard/forms-builder</code> <span className="kws-pill is-paid">Licensed</span></h3>
              <h4>Added</h4><ul>
                <li>The drag-and-drop designer: palette, canvas, properties panel, templates, preview, generated React and Zod code, and an offline licence check.</li>
              </ul>
            </div>
          </article></div>
      </div>
    </SitePage>
  );
}
