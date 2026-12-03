// Writes .br / .gz (and .zst when Node supports it) next to every text asset in dist/,
// so Caddy's `file_server { precompressed }` serves maximum compression without CPU at request time.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';

const dir = process.argv[2] || 'dist';
const TEXT = /\.(js|css|html|json|svg|xml|txt)$/;
const files = [];
const walk = (d) => readdirSync(d).forEach((n) => {
  const p = join(d, n);
  if (statSync(p).isDirectory()) walk(p);
  else if (TEXT.test(n) && statSync(p).size > 512) files.push(p);
});
walk(dir);

let before = 0, after = 0;
for (const f of files) {
  const buf = readFileSync(f);
  const br = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } });
  writeFileSync(`${f}.br`, br);
  writeFileSync(`${f}.gz`, zlib.gzipSync(buf, { level: 9 }));
  if (zlib.zstdCompressSync) writeFileSync(`${f}.zst`, zlib.zstdCompressSync(buf, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 19 } }));
  before += buf.length;
  after += br.length;
}
console.log(`precompress: ${files.length} files, ${(before / 1024).toFixed(0)} KB -> br ${(after / 1024).toFixed(0)} KB${zlib.zstdCompressSync ? ' (+zst, gz)' : ' (+gz)'}`);
