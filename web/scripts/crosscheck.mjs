// Cross-implementation check: a seal made by the browser code must verify in
// the .NET CLI (pqseal), and a seal made by the CLI must verify here.
// Usage: node scripts/crosscheck.mjs <path-to-pqseal-project>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keyFromSeed, newSeed, seal, verify, b64 } from '../src/crypto.js';

const proj = process.argv[2];
if (!proj) throw new Error('pass the pqseal project folder');
const dir = mkdtempSync(join(tmpdir(), 'pqseal-'));
const doc = JSON.stringify({ invoice: 'TEST-0001', seller: '000000000', total: '1250000.00', currency: 'UZS' }, null, 2);
const docPath = join(dir, 'invoice.json');
writeFileSync(docPath, doc);

const cli = (...a) => {
  try {
    return { code: 0, out: execFileSync('dotnet', ['run', '-c', 'Release', '--no-build', '--project', proj, '--', ...a], { encoding: 'utf8' }).trim() };
  } catch (e) {
    return { code: e.status, out: String(e.stdout).trim() };
  }
};

const results = [];
const check = (name, pass) => results.push([name, pass]);

// 1. JS seals, .NET verifies
const seed = newSeed();
const key = keyFromSeed(seed);
const jsSeal = seal(doc, 'invoice.json', key);
const jsSealPath = join(dir, 'js.pqseal.json');
writeFileSync(jsSealPath, JSON.stringify(jsSeal, null, 2));
check('JS seal -> .NET verify', cli('verify', docPath, jsSealPath, b64(key.publicKey)).code === 0);

// 2. .NET seals with the same seed, JS verifies
const keyPath = join(dir, 'key.json');
writeFileSync(keyPath, JSON.stringify({ alg: 'ML-DSA-65', seed: b64(seed), pub: b64(key.publicKey) }));
const netSealPath = join(dir, 'net.pqseal.json');
cli('seal', docPath, keyPath, netSealPath);
const netSeal = JSON.parse(readFileSync(netSealPath, 'utf8'));
check('same seed -> same public key', netSeal.pub === b64(key.publicKey));
check('.NET seal -> JS verify', verify(doc, netSeal, b64(key.publicKey)).ok);

// 3. tampering is caught on both sides
check('JS rejects changed document', !verify(doc.replace('1250000', '9250000'), netSeal).ok);
writeFileSync(docPath, doc.replace('1250000', '9250000'));
check('.NET rejects changed document', cli('verify', docPath, jsSealPath).code === 1);

for (const [n, p] of results) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}`);
process.exit(results.every(([, p]) => p) ? 0 : 1);
