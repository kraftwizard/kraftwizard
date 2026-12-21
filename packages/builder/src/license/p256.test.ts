import { describe, it, expect, beforeAll } from 'vitest';
import { createHash, webcrypto } from 'node:crypto';
import { sha256, verifyP256 } from './p256';

/**
 * The plain-JavaScript verifier is checked against Node's own SHA-256 and
 * against signatures WebCrypto made, so it accepts exactly what the WebCrypto
 * path accepts.
 */

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (data: Uint8Array) => Buffer.from(data).toString('hex');

describe('sha256', () => {
  it.each([
    ['', 0],
    ['abc', 0],
    ['a', 55],
    ['a', 56],
    ['a', 63],
    ['a', 64],
    ['a', 1000],
  ])('matches Node for %j × %i', (unit, times) => {
    const input = times ? bytes(unit.repeat(times)) : bytes(unit);
    expect(hex(sha256(input))).toBe(createHash('sha256').update(input).digest('hex'));
  });

  it('matches Node for random bytes', () => {
    const input = new Uint8Array(4099).map((_, i) => (i * 131 + 7) % 256);
    expect(hex(sha256(input))).toBe(createHash('sha256').update(input).digest('hex'));
  });
});

describe('verifyP256', () => {
  let spki: Uint8Array;
  let otherSpki: Uint8Array;
  let privateKey: CryptoKey;

  const sign = async (message: Uint8Array, key = privateKey) =>
    new Uint8Array(await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, message));

  beforeAll(async () => {
    const pair = (await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    privateKey = pair.privateKey;
    spki = new Uint8Array(await webcrypto.subtle.exportKey('spki', pair.publicKey));
    const other = (await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    otherSpki = new Uint8Array(await webcrypto.subtle.exportKey('spki', other.publicKey));
  });

  it('accepts signatures WebCrypto made', async () => {
    for (const text of ['', 'licence payload', JSON.stringify({ customer: 'Acme', domains: ['acme.com'] })]) {
      const message = bytes(text);
      expect(verifyP256(spki, await sign(message), message)).toBe(true);
    }
  });

  it('rejects an edited message, another key, and a mangled signature', async () => {
    const message = bytes('{"tier":"startup"}');
    const signature = await sign(message);
    expect(verifyP256(spki, signature, bytes('{"tier":"enterprise"}'))).toBe(false);
    expect(verifyP256(otherSpki, signature, message)).toBe(false);

    const flipped = signature.slice();
    flipped[10] ^= 1;
    expect(verifyP256(spki, flipped, message)).toBe(false);
  });

  it('rejects out-of-range and malformed input without throwing', async () => {
    const message = bytes('x');
    expect(verifyP256(spki, new Uint8Array(64), message)).toBe(false);
    expect(verifyP256(spki, new Uint8Array(64).fill(0xff), message)).toBe(false);
    expect(verifyP256(spki, new Uint8Array(10), message)).toBe(false);
    expect(verifyP256(new Uint8Array(91), await sign(message), message)).toBe(false);
    // A point that is not on the curve.
    const offCurve = spki.slice();
    offCurve[90] ^= 1;
    expect(verifyP256(offCurve, await sign(message), message)).toBe(false);
  });
});
