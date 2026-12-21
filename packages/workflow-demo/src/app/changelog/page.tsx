import { BUILT_IN_STEPS } from '@kraftwizard/workflow-core';
import { Icon, SitePage } from '@kraftwizard/site-kit';

/**
 * The changelog, as the design prototype draws it (internal/prototypes/
 * kraftwizard/workflow-changelog.html). Both packages share one version
 * number. Nothing is published yet, so the one entry is the first preview as
 * the repository's changesets (.changeset/workflow-*.md) describe it; there
 * is no feed to subscribe to until there are releases.
 */
export default function ChangelogPage() {
  return (
    <SitePage>
      <section className="kws-pagehead"><div className="site-wrap">
        <div className="kws-pagehead-row"><div>
          <p className="site-eyebrow">Changelog</p>
          <h1 className="site-h1">What changed, release by release.</h1>
          <p className="site-lede">Both packages share a version number. Every release that changes the workflow format ships a migration, so definitions saved by any earlier release keep loading.</p>
        </div>
      </div>
      </div></section>
      <div className="site-wrap kws-main">
        <div className="kws-note is-warn" style={{ margin: '0 0 12px' }}><Icon name="info" /><p><strong>Not released yet.</strong> Nothing is published to npm. The entry below is what the first preview brings, from the changes in the repository; it gets a date when it ships.</p></div>
        <div className="kws-log"><article className="kws-release" id="v0-1-0">
            <div className="kws-release-meta"><b>0.1.0</b><span>Unreleased</span><span className="kws-pill">Preview</span></div>
            <div className="kws-prose"><h2>First preview</h2>
              <h3><code>@kraftwizard/workflow-core</code> <span className="kws-pill is-mit">MIT</span></h3>
              <h4>Added</h4><ul>
                <li>The workflow format at <code>schemaVersion: 1</code>, its JSON Schema, <code>migrate()</code> from every earlier shape, and <code>validate()</code> with stable issue codes and JSON Pointer paths.</li>
                <li>A durable runtime that saves the run after every step, over storage, queue and credentials adapters: in memory for development, and on Postgres, with storage and queue linked as a transactional outbox.</li>
                <li>{BUILT_IN_STEPS.length} built-in steps: seven triggers, branching, waits and loops, actions, AI steps and utilities, with handlers for HTTP, Slack, email through your transport and AI on your model.</li>
                <li>Approvals with approve and reject links, decision forms, several approvers with a rule, reminders and escalation, on single-use tokens stored as hashes.</li>
                <li>Parallel branches and Merge, For each and Repeat, Run workflow, error outputs on any step and an error path per workflow.</li>
                <li>Schedules in time zones with a missed-run policy, signed webhooks, received email, changed records and your app’s own events, and business calendars for waits and timeouts.</li>
                <li>Flow control per workflow — priority, throttle, debounce and batches — tenant-fair queuing, and limits per tenant.</li>
                <li>Run code behind a real isolation boundary (<code>./sandbox</code>), off until you turn it on; workflows as tools for AI agents (<code>./mcp</code>); definitions in Git (<code>./git</code>); and alerts, insights and an audit log (<code>./ops</code>).</li>
                <li>Personal data kept only as a hash once a run ends (<code>dontStore</code>), and every run of a person found and erased together.</li>
              </ul>
              <h3><code>@kraftwizard/workflow-builder</code> <span className="kws-pill is-paid">Licensed</span></h3>
              <h4>Added</h4><ul>
                <li>The embeddable editor: a step library from the registry, a canvas on React Flow, settings drawn by the forms renderer with <code>{'{{ }}'}</code> autocomplete, a problems list, undo and redo, and a command palette.</li>
                <li>Dry test runs in the browser and live test runs through your backend, with pinned outputs, chosen outcomes, breakpoints and saved test cases.</li>
                <li>Save with conflict handling, publish with a note, and versions you can compare, restore, make active and roll back, with a warning about runs waiting on a changed step.</li>
                <li>The run list and the run inspector, fed by your run history and kept live with <code>subscribe</code>.</li>
                <li>Co-editing with presence and comments through your transport, sticky notes and groups, and a copilot on your model.</li>
                <li>Custom elements for Vue, Angular and plain JavaScript (<code>./element</code>), English and Spanish, right-to-left layout, and draft packs for French, German, Brazilian Portuguese, Arabic and Hebrew.</li>
              </ul>
            </div>
        </article></div>
      </div>
    </SitePage>
  );
}
