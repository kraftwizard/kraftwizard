#!/usr/bin/env node
// Sends a signed delivery to the support form's webhook, the way a Standard
// Webhooks sender would: HMAC-SHA256 over "id.timestamp.body".
//
//   npm run webhook                                   → a support request for Acme
//   npm run webhook -- '{"company":"Bo","message":"Hi"}'
//   WEBHOOK_URL=http://localhost:4192/hooks/initech/wf_support_request npm run webhook   → 429, Initech's runs are used up
import { createHmac, randomUUID } from 'node:crypto';

const url = process.env.WEBHOOK_URL ?? 'http://localhost:4192/hooks/acme/wf_support_request';
// The development secret in server/orbit.ts; set ORBIT_WEBHOOK_SECRET for both.
const secret = process.env.ORBIT_WEBHOOK_SECRET ?? 'whsec_b3JiaXQtZGV2ZWxvcG1lbnQtd2ViaG9vay1zZWNyZXQ=';
const body = process.argv[2] ?? JSON.stringify({ company: 'Northwind Labs', email: 'it@northwind.example', message: 'Our invoices page is blank' });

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
