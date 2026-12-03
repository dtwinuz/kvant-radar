// Browser side of the PQ archive seal and the ML-KEM handshake demo.
// The seal format and the signed bytes match pqseal/PqSealCore.cs exactly,
// so a seal made here verifies in the .NET CLI and the other way round.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { ml_kem768 } from '@noble/post-quantum/ml-kem.js';
import { sha512 } from '@noble/hashes/sha2.js';

const enc = new TextEncoder();
export const ALG = 'ML-DSA-65';
export const HASH = 'SHA-512';

export const b64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function newSeed() {
  return crypto.getRandomValues(new Uint8Array(32));
}

export function keyFromSeed(seed) {
  const { publicKey, secretKey } = ml_dsa65.keygen(seed);
  return { seed, publicKey, secretKey };
}

export const digest = (bytes) => b64(sha512(bytes));

export const message = (s) =>
  enc.encode(`pqseal/v1\n${s.alg}\n${s.hash}\n${s.digest}\n${s.sealed_at}\n${s.doc_name}`);

export function seal(docText, docName, key, now = new Date()) {
  const s = {
    v: 1,
    alg: ALG,
    hash: HASH,
    digest: digest(enc.encode(docText)),
    sealed_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    doc_name: docName,
    pub: b64(key.publicKey),
    sig: '',
  };
  s.sig = b64(ml_dsa65.sign(message(s), key.secretKey));
  return s;
}

export function verify(docText, s, trustedPub) {
  if (!s || s.v !== 1 || s.alg !== ALG || s.hash !== HASH) return { ok: false, reason: 'format' };
  if (trustedPub && trustedPub !== s.pub) return { ok: false, reason: 'key' };
  if (digest(enc.encode(docText)) !== s.digest) return { ok: false, reason: 'digest' };
  let ok = false;
  try {
    ok = ml_dsa65.verify(unb64(s.sig), message(s), unb64(s.pub));
  } catch {
    return { ok: false, reason: 'format' };
  }
  return ok ? { ok: true, reason: 'ok' } : { ok: false, reason: 'signature' };
}

export function kemRoundTrip() {
  const t0 = performance.now();
  const bob = ml_kem768.keygen();
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(bob.publicKey);
  const bobSecret = ml_kem768.decapsulate(cipherText, bob.secretKey);
  const ms = performance.now() - t0;
  const same = sharedSecret.length === bobSecret.length && sharedSecret.every((v, i) => v === bobSecret[i]);
  return {
    ms,
    same,
    publicKey: bob.publicKey.length,
    cipherText: cipherText.length,
    secret: sharedSecret.length,
    aliceSecret: sharedSecret,
    bobSecret,
  };
}

export const hex = (u8, n = 16) =>
  Array.from(u8.slice(0, n), (b) => b.toString(16).padStart(2, '0')).join('');
