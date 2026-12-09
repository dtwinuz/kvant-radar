// Small exact number helpers for the toy demos (BigInt, so nothing silently rounds).

export const modpow = (b, e, m) => {
  b = BigInt(b) % BigInt(m); e = BigInt(e); m = BigInt(m);
  let r = 1n;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
};

export const gcd = (a, b) => { a = BigInt(a); b = BigInt(b); while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };

export const modinv = (a, m) => {
  a = BigInt(a); m = BigInt(m);
  let [r0, r1, s0, s1] = [a % m, m, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  return r0 === 1n ? ((s0 % m) + m) % m : null;
};

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
export function isProbablePrime(n) {
  n = BigInt(n);
  if (n < 2n) return false;
  for (const p of SMALL) { if (n === p) return true; if (n % p === 0n) return false; }
  let d = n - 1n, s = 0;
  while (!(d & 1n)) { d >>= 1n; s++; }
  outer: for (const a of SMALL) {
    let x = modpow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 1; i < s; i++) { x = (x * x) % n; if (x === n - 1n) continue outer; }
    return false;
  }
  return true;
}

export function randomPrime(digits) {
  const lo = 10n ** BigInt(digits - 1), span = 9n * lo;
  for (;;) {
    const buf = crypto.getRandomValues(new Uint32Array(Math.ceil(digits / 9) + 1));
    let r = 0n;
    for (const w of buf) r = (r << 32n) | BigInt(w);
    let c = lo + (r % span);
    if (!(c & 1n)) c += 1n;
    if (isProbablePrime(c)) return c;
  }
}

export const isqrt = (n) => {
  if (n < 2n) return n;
  let x = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (x * x > n) x--;
  while ((x + 1n) * (x + 1n) <= n) x++;
  return x;
};

// numbers too large for words: 3.2 × 10^41
export function sci(x) {
  if (!isFinite(x)) return '∞';
  if (Math.abs(x) < 1e6) return Math.round(x).toLocaleString('uz-UZ').replace(/,/g, ' ');
  const e = Math.floor(Math.log10(x));
  return `${(x / 10 ** e).toFixed(1)} × 10^${e}`;
}
export function sciLog(log10) {
  if (log10 < 6) return Math.round(10 ** log10).toLocaleString('uz-UZ').replace(/,/g, ' ');
  const e = Math.floor(log10);
  return `${(10 ** (log10 - e)).toFixed(1)} × 10^${e}`;
}
