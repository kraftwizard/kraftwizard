#!/usr/bin/env node
// Sends a signed test delivery to the example's webhook route, the way a
// Standard Webhooks sender would: HMAC-SHA256 over "id.timestamp.body".
//
//   npm run webhook                      → a lead with a company
//   npm run webhook -- '{"name":"Bo"}'   → your own body
import { createHmac, randomUUID } from 'node:crypto';

const url = process.env.WEBHOOK_URL ?? 'http://localhost:4191/api/hooks/acme/wf_leads';
// The development secret in lib/backend.ts; set KW_WEBHOOK_SECRET for both.
const secret = process.env.KW_WEBHOOK_SECRET ?? 'whsec_ZXhhbXBsZS1zZWNyZXQtZm9yLWxvY2FsLWRldmVsb3BtZW50';
const body = process.argv[2] ?? JSON.stringify({ name: 'Grace Hopper', email: 'grace@example.com', company: 'Navy' });

const id = `msg_${randomUUID()}`;
const timestamp = Math.floor(Date.now() / 1000);
const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret);
const signature = `v1,${createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64')}`;

const res = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(timestamp), 'webhook-signature': signature },
  body,
});
console.log(res.status, await res.text());
