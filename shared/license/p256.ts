/**
 * ECDSA P-256 verification without WebCrypto.
 *
 * Browsers expose `crypto.subtle` only to secure contexts. A builder served
 * over plain HTTP — an intranet host, a staging box without TLS — had no way
 * to check a licence, so a paying customer's valid key read as "unlicensed".
 * This verifies the same signatures in plain JavaScript: SHA-256, and the
 * curve arithmetic over BigInt. It is the fallback, used only when
 * `crypto.subtle` is missing.
 *
 * Verification handles nothing secret — the key, the message and the
 * signature are all public — so constant-time arithmetic is not needed.
 */

// ---- SHA-256 (FIPS 180-4) ---------------------------------------------------

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** The SHA-256 digest of `data`. */
export function sha256(data: Uint8Array): Uint8Array {
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  // Message, the 0x80 marker, zero padding, and the bit length in 64 bits.
  const length = Math.ceil((data.length + 9) / 64) * 64;
  const block = new Uint8Array(length);
  block.set(data);
  block[data.length] = 0x80;
  const view = new DataView(block.buffer);
  const bits = data.length * 8;
  view.setUint32(length - 8, Math.floor(bits / 0x100000000));
  view.setUint32(length - 4, bits >>> 0);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < length; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = W[i - 16] + s0 + W[i - 7] + s1;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    H[0] += a;
    H[1] += b;
    H[2] += c;
    H[3] += d;
    H[4] += e;
    H[5] += f;
    H[6] += g;
    H[7] += h;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  H.forEach((word, i) => outView.setUint32(i * 4, word));
  return out;
}

// ---- The P-256 curve (SEC 2, secp256r1) -------------------------------------

const P = BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const B = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
const GX = BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296');
const GY = BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5');
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const THREE = BigInt(3);
const FOUR = BigInt(4);
const EIGHT = BigInt(8);

const mod = (a: bigint, m: bigint) => {
  const r = a % m;
  return r < ZERO ? r + m : r;
};

/** `a⁻¹ mod m`, by the extended Euclidean algorithm. */
function invert(a: bigint, m: bigint): bigint {
  let [oldR, r] = [mod(a, m), m];
  let [oldS, s] = [ONE, ZERO];
  while (r !== ZERO) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  return mod(oldS, m);
}

/** A point in Jacobian coordinates: (X / Z², Y / Z³). Z = 0 is infinity. */
interface Point {
  x: bigint;
  y: bigint;
  z: bigint;
}

const INFINITY: Point = { x: ONE, y: ONE, z: ZERO };

/** 2·p, for a curve with a = −3 ("dbl-2001-b"). */
function double(p: Point): Point {
  if (p.z === ZERO || p.y === ZERO) return INFINITY;
  const delta = mod(p.z * p.z, P);
  const gamma = mod(p.y * p.y, P);
  const beta = mod(p.x * gamma, P);
  const alpha = mod(THREE * (p.x - delta) * (p.x + delta), P);
  const x = mod(alpha * alpha - EIGHT * beta, P);
  const z = mod((p.y + p.z) * (p.y + p.z) - gamma - delta, P);
  const y = mod(alpha * (FOUR * beta - x) - EIGHT * gamma * gamma, P);
  return { x, y, z };
}

/** p + q ("add-2007-bl"). */
function add(p: Point, q: Point): Point {
  if (p.z === ZERO) return q;
  if (q.z === ZERO) return p;
  const z1z1 = mod(p.z * p.z, P);
  const z2z2 = mod(q.z * q.z, P);
  const u1 = mod(p.x * z2z2, P);
  const u2 = mod(q.x * z1z1, P);
  const s1 = mod(p.y * q.z * z2z2, P);
  const s2 = mod(q.y * p.z * z1z1, P);
  const h = mod(u2 - u1, P);
  const r = mod(TWO * (s2 - s1), P);
  if (h === ZERO) return r === ZERO ? double(p) : INFINITY;
  const i = mod(FOUR * h * h, P);
  const j = mod(h * i, P);
  const v = mod(u1 * i, P);
  const x = mod(r * r - j - TWO * v, P);
  const y = mod(r * (v - x) - TWO * s1 * j, P);
  const z = mod(((p.z + q.z) * (p.z + q.z) - z1z1 - z2z2) * h, P);
  return { x, y, z };
}

/** k·p, by double-and-add. */
function multiply(p: Point, k: bigint): Point {
  let result = INFINITY;
  let addend = p;
  for (let n = k; n > ZERO; n >>= ONE) {
    if (n & ONE) result = add(result, addend);
    addend = double(addend);
  }
  return result;
}

const affineX = (p: Point) => mod(p.x * invert(mod(p.z * p.z, P), P), P);

const toBigInt = (bytes: Uint8Array) =>
  bytes.reduce((n, byte) => (n << EIGHT) | BigInt(byte), ZERO);

/** DER prefix of every P-256 public key in SubjectPublicKeyInfo form. */
const SPKI_PREFIX = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

/** The public point of a P-256 SPKI key, checked to lie on the curve. */
function publicPoint(spki: Uint8Array): Point | null {
  if (spki.length !== 91) return null;
  const prefix = Array.from(spki.subarray(0, 26), (b) => b.toString(16).padStart(2, '0')).join('');
  if (prefix !== SPKI_PREFIX || spki[26] !== 0x04) return null;
  const x = toBigInt(spki.subarray(27, 59));
  const y = toBigInt(spki.subarray(59, 91));
  if (x >= P || y >= P) return null;
  // y² = x³ − 3x + b
  if (mod(y * y - (x * x * x - THREE * x + B), P) !== ZERO) return null;
  return { x, y, z: ONE };
}

/**
 * Whether `signature` (raw r ‖ s, as WebCrypto produces) is a valid ECDSA
 * P-256 / SHA-256 signature of `message` under the SPKI public key `spki`.
 * Never throws.
 */
export function verifyP256(spki: Uint8Array, signature: Uint8Array, message: Uint8Array): boolean {
  try {
    const q = publicPoint(spki);
    if (!q || signature.length !== 64) return false;
    const r = toBigInt(signature.subarray(0, 32));
    const s = toBigInt(signature.subarray(32, 64));
    if (r <= ZERO || r >= N || s <= ZERO || s >= N) return false;

    const e = mod(toBigInt(sha256(message)), N);
    const w = invert(s, N);
    const sum = add(multiply({ x: GX, y: GY, z: ONE }, mod(e * w, N)), multiply(q, mod(r * w, N)));
    if (sum.z === ZERO) return false;
    return mod(affineX(sum), N) === r;
  } catch {
    return false;
  }
}
