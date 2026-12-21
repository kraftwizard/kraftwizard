import { contactUrl } from '@kraftwizard/site-kit';

/**
 * Early access: a Contact sales button to the account portal's contact form,
 * which collects the details and reaches sales as an enquiry. It used to be a
 * form here whose answers became an email in the visitor's mail app, which
 * failed with no mail app and never reached the portal.
 */
export function EarlyAccess() {
  return (
    <div className="ws-ea-form site-card">
      <h3 className="site-h3">Join early access</h3>
      <p className="site-p">For teams who want to give their users automation. Tell us about your team and what your users will automate on our contact form; we write back once, when the licence opens.</p>
      <a className="kw-btn kw-btn-primary" href={contactUrl('workflow')}>
        Contact sales
      </a>
    </div>
  );
}
