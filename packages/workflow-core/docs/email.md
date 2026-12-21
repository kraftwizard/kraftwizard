# Sending email

The Send email step (`email.send`) renders the message and hands it to
a mail transport you supply; the runtime never talks to a mail server itself.
To, Cc, Subject and the body take templates. Values inserted into the HTML
version are escaped, so a form answer can't add markup; recipients
take one address per inserted value, and header fields never hold a line
break.

A transport is one function:

```ts
import type { MailMessage } from '@kraftwizard/workflow-core/steps';

interface MailTransport {
  send(message: MailMessage, context: { tenantId: string; runId: string }): Promise<{ messageId: string; accepted?: string[]; rejected?: string[] }>;
}
```

`message` has `to`, `cc`, `bcc?`, `replyTo?`, `fromName?`, `subject`, `text`,
`html` and `idempotencyKey`, which is the same on every retry of the step
: pass it on where the provider de-duplicates. The sender's address is
yours to choose, per tenant if you like, from `context.tenantId`. Throw
`RetryableError` for a failure worth trying again (a timeout, a 429, a 4xx SMTP
reply) and `FatalError` for one that isn't (a refused address, a 5xx SMTP
reply); anything else is retried. Give the transport to `builtInHandlers({
mail })`; without one, the step isn't available.

## SMTP, with Nodemailer

```ts
import nodemailer from 'nodemailer';
import { FatalError, RetryableError } from '@kraftwizard/workflow-core';
import { builtInHandlers, type MailTransport } from '@kraftwizard/workflow-core/steps';

const smtp = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: 587, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } });

export const smtpMail: MailTransport = {
  async send(m) {
    try {
      const info = await smtp.sendMail({
        from: { name: m.fromName || 'Acme', address: 'workflows@acme.example' },
        to: m.to,
        cc: m.cc,
        bcc: m.bcc,
        replyTo: m.replyTo,
        subject: m.subject,
        text: m.text,
        html: m.html,
        // SMTP can't de-duplicate a retry; a stable Message-ID lets receiving servers and inboxes do it.
        messageId: `<${m.idempotencyKey.replace(/[^\w.-]/g, '.')}@acme.example>`,
      });
      return { messageId: info.messageId, accepted: info.accepted.map(String), rejected: info.rejected.map(String) };
    } catch (e) {
      const code = (e as { responseCode?: number }).responseCode ?? 0;
      // 5xx replies are permanent; 4xx and connection failures are worth another try.
      if (code >= 500) throw new FatalError(`The mail server refused the message: ${(e as Error).message}`, { code: 'email.refused' });
      throw new RetryableError(`Couldn’t send the message: ${(e as Error).message}`, { code: 'email.unavailable' });
    }
  },
};

const handlers = builtInHandlers({ mail: smtpMail });
```

## An HTTP provider, such as Resend

Providers with an HTTP API take the idempotency key as a header, so a retried
step never sends twice:

```ts
import { FatalError, RetryableError } from '@kraftwizard/workflow-core';
import type { MailTransport } from '@kraftwizard/workflow-core/steps';

export const resendMail: MailTransport = {
  async send(m) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json', 'idempotency-key': m.idempotencyKey },
      body: JSON.stringify({ from: `${m.fromName || 'Acme'} <workflows@acme.example>`, to: m.to, cc: m.cc, bcc: m.bcc, reply_to: m.replyTo, subject: m.subject, text: m.text, html: m.html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429 || res.status >= 500) throw new RetryableError(`The mail provider answered ${res.status}`, { code: `email.${res.status}` });
    if (!res.ok) throw new FatalError(`The mail provider refused the message: ${await res.text()}`, { code: `email.${res.status}` });
    const { id } = (await res.json()) as { id: string };
    return { messageId: id, accepted: [...m.to, ...m.cc] };
  },
};
```

Postmark, SendGrid, Mailgun and SES work the same way: map the message to
their request, put the idempotency key where they accept one, and classify
their errors.

## Previewing

The editor previews the message with test data, and dry runs never call the
transport: they return sample output (`messageId`, `accepted`, `rejected`).
`createTestRuntime` with a transport that keeps what it sends tests the
whole step, as in the [quick start](quick-start.md).
