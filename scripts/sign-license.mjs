#!/usr/bin/env node
/**
 * Vendor-side licence tooling. Run this on a machine you control.
 *
 *   node scripts/sign-license.mjs keygen
 *   node scripts/sign-license.mjs sign --key <private.pem> \
 *        --customer "Acme Ltd" --tier business --domains acme.com,acme.io \
 *        --subdomains --previews acme.vercel.app
 *   node scripts/sign-license.mjs sign --key <private.pem> --product workflow \
 *        --customer "Acme Ltd" --tier saas --domains app.acme.com --allow customDomains
 *
 * Licence format 2 (see `LicensePayload` in shared/license/verify.ts). There
 * is no wildcard: each domain is listed, and covers exactly itself.
 * `--subdomains` (no value) makes each cover its subdomains too.
 * `--previews` lists preview projects, each a project's host on Vercel,
 * Netlify or Cloudflare Pages (`acme.vercel.app`), which covers its
 * per-deploy hosts too. They don't count against the tier's domains, but a
 * key lists no more of them than it has domains, and never more than 5: a
 * production site can itself run on `acme.vercel.app`.
 *
 * `--allow` (optional) lists what the key covers beyond its domains (G-34):
 * `customDomains` (any host, for a platform serving its tenants' own
 * domains: a Forms or Suite Enterprise key, or a Workflow SaaS or OEM one),
 * `file` (pages opened from a file) and `electron` (desktop apps).
 *
 * `--product` is `forms` (the default), `workflow` or `suite` (both builders);
 * a key only unlocks the builder of its product.
 *
 * `keygen` prints an ECDSA P-256 pair. The **public** half goes into the
 * `PUBLIC_KEYS` ring in shared/license/verify.ts, under the key
 * id printed with it. The private half must never enter this repository —
 * anyone holding it can mint licences.
 *
 * Every key `sign` issues records the id of the key that signed it (`kid`),
 * so the signing key can be rotated without invalidating licences issued
 * before: keep the previous public key in the ring.
 *
 *   node scripts/sign-license.mjs revoke <licence key>
 *
 * prints the line that revokes one licence (a refund, a chargeback, a leak)
 * in the next release.
 *
 * The tier only records what was sold; enforcement is the domain list, because
 * that is the thing the runtime can actually check.
 *
 * Domains are normalised (`https://Acme.com/app` is `acme.com`) and checked:
 * a scheme or a path used to make a key that never matched. A wildcard is
 * refused, quoted or not: unquoted, the shell replaces it with the file names
 * here, which is refused too.
 *
 * Every licence `sign` issues is recorded — payload and fingerprint, the line
 * `revoke` needs — in `issued-licences.jsonl` beside the private key (or the
 * file `--log` names), which is outside this repository like the key itself.
 */

import { createHash, createPublicKey, webcrypto as crypto } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const TIER_DOMAIN_LIMIT = {
  forms: { startup: 1, business: 3, enterprise: Infinity },
  // Workflow is priced by deployment: internal tools, one SaaS app (its app
  // and admin hosts), or OEM. Working limits until the pricing page (Phase C).
  workflow: { internal: 3, saas: 3, oem: Infinity },
};
const PRODUCTS = ['forms', 'workflow', 'suite'];
/** Previews a key may list at most, and never more than it has domains; they don't count against the tier's domains. */
const MAX_PREVIEWS = 5;
/** A preview project's host: one label on a standard preview platform. */
const PREVIEW_HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?\.(vercel\.app|netlify\.app|pages\.dev)$/;

const b64 = (buf) => Buffer.from(buf).toString('base64');

/**
 * The first 16 hex digits of the SHA-256 of `text`: a public key's id (of its
 * base64 SPKI text, as `pack:check` fingerprints it) or a revoked licence.
 */
const fingerprint = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const b64url = (buf) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing --${name}`);
  }
  // `--customer --tier business` took "--tier" as the customer's name.
  const value = process.argv[i + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
  return value;
}

/** Whether a value-less flag, such as `--subdomains`, was given. */
const flag = (name) => process.argv.includes(`--${name}`);

/** A comma-separated list's entries, trimmed, with empty ones left out. */
const list = (value) => value.split(',').map((d) => d.trim()).filter(Boolean);

/** A hostname as the verifier compares it, from whatever was typed. */
function normaliseDomain(raw) {
  const host = raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
  if (host.includes('*')) throw new Error(`No wildcard: "${raw}". List each domain, with --subdomains for their subdomains`);
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/.test(host)) {
    throw new Error(`Not a domain: "${raw}"`);
  }
  return host;
}

async function keygen() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);

  console.log('PUBLIC KEY — add to PUBLIC_KEYS in shared/license/verify.ts:\n');
  console.log(`  '${fingerprint(b64(spki))}':\n    '${b64(spki)}',\n`);
  console.log('PRIVATE KEY — store outside this repo, in a secret manager:\n');
  console.log(`-----BEGIN PRIVATE KEY-----\n${b64(pkcs8).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----`);
}

async function sign() {
  const pem = readFileSync(arg('key'), 'utf8');
  const der = Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64');

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  // The id of the matching public key, so a verifier with several trusted
  // keys knows which one to check against.
  const kid = fingerprint(b64(createPublicKey(pem).export({ type: 'spki', format: 'der' })));

  const product = arg('product', 'forms');
  if (!PRODUCTS.includes(product)) throw new Error(`Unknown product: ${product} (forms, workflow or suite)`);
  const tier = arg('tier', product === 'workflow' ? 'internal' : 'startup');
  const listed = list(arg('domains'));
  // An unquoted `*` arrives as the names of the files in this directory.
  const files = listed.filter((d) => existsSync(d));
  if (files.length) {
    throw new Error(`--domains names files here (${files.join(', ')}): did the shell expand an unquoted *? There is no wildcard: list each domain`);
  }
  const domains = [...new Set(listed.map(normaliseDomain))];
  if (domains.length === 0) throw new Error('--domains lists no domain');

  // A Suite key carries the Forms tier; the Workflow tier at the same level is implied.
  const limit = TIER_DOMAIN_LIMIT[product === 'workflow' ? 'workflow' : 'forms'][tier];
  if (limit === undefined) throw new Error(`Unknown tier: ${tier}`);
  if (domains.length > limit) {
    throw new Error(`Tier "${tier}" allows ${limit} domain(s); ${domains.length} given`);
  }

  const previews = [...new Set(list(arg('previews', '')).map(normaliseDomain))];
  const notPreviews = previews.filter((p) => !PREVIEW_HOST.test(p));
  if (notPreviews.length) {
    throw new Error(`--previews takes a project's host on vercel.app, netlify.app or pages.dev (acme.vercel.app); not ${notPreviews.join(', ')}`);
  }
  // As many as its domains, at most 5: one on a StartUp key, which a production site on acme.vercel.app would otherwise double.
  const previewLimit = Math.min(domains.length, MAX_PREVIEWS);
  if (previews.length > previewLimit) throw new Error(`This key lists ${domains.length} domain(s), so at most ${previewLimit} preview(s); ${previews.length} given`);

  const ALLOW = ['customDomains', 'file', 'electron'];
  const allow = [...new Set(list(arg('allow', '')))];
  const unknown = allow.filter((a) => !ALLOW.includes(a));
  if (unknown.length) throw new Error(`--allow takes ${ALLOW.join(', ')}; not ${unknown.join(', ')}`);
  // Any host: for a platform whose tenants bring their own domains, sold only at these tiers.
  if (allow.includes('customDomains') && !(product === 'workflow' ? tier === 'saas' || tier === 'oem' : tier === 'enterprise')) {
    throw new Error(`--allow customDomains is for a Forms or Suite Enterprise key, or a Workflow SaaS or OEM one; not ${product} ${tier}`);
  }

  const issued = new Date();
  const updatesUntil = new Date(issued);
  updatesUntil.setFullYear(updatesUntil.getFullYear() + 1);

  // Format 2, in this key order (LicensePayload in shared/license/verify.ts), optional keys left out when empty.
  const payload = {
    v: 2,
    kid,
    customer: arg('customer'),
    tier,
    ...(product === 'forms' ? {} : { product }),
    domains,
    ...(flag('subdomains') ? { subdomains: true } : {}),
    ...(previews.length ? { previews } : {}),
    ...(allow.length ? { allow } : {}),
    issued: issued.toISOString().slice(0, 10),
    updatesUntil: updatesUntil.toISOString().slice(0, 10),
  };

  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    payloadBytes
  );

  const key = `${b64url(payloadBytes)}.${b64url(signature)}`;

  // The issuance record: what was sold to whom, and the fingerprint that
  // revokes it. There was none.
  const log = arg('log', join(dirname(arg('key')), 'issued-licences.jsonl'));
  appendFileSync(log, `${JSON.stringify({ ...payload, fingerprint: fingerprint(key) })}\n`);
  console.error(`Recorded in ${log}`);

  console.log(`\n${JSON.stringify(payload, null, 2)}\n`);
  console.log('Licence key:\n');
  console.log(`${key}\n`);
}

function revoke() {
  const key = (process.argv[3] ?? '').trim();
  if (!key.includes('.')) throw new Error('Usage: sign-license.mjs revoke <licence key>');
  console.log('Add to REVOKED_KEYS in shared/license/verify.ts:\n');
  console.log(`  '${fingerprint(key)}',\n`);
}

const command = process.argv[2];
try {
  if (command === 'keygen') await keygen();
  else if (command === 'sign') await sign();
  else if (command === 'revoke') revoke();
  else {
    console.error(
      'Usage: sign-license.mjs keygen | sign --key <pem> --customer <name> --tier <t> --domains <a,b> [--subdomains] [--previews <a.vercel.app,…>] [--allow <…>] | revoke <licence key>'
    );
    process.exit(1);
  }
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exit(1);
}
