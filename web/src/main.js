import './style.css';
import gsap from 'gsap';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !new URLSearchParams(location.search).has('shot');
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

const SECTOR = {
  davlat: "Davlat",
  'soliq-edo': "Soliq va EDO",
  bank: 'Bank',
  fintex: 'Fintex',
  telekom: 'Telekom',
  talim: "Ta'lim",
  'media-savdo': 'Media va savdo',
};

// ---------- theme ----------
const root = document.documentElement;
let theme = localStorage.getItem('kr-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
root.dataset.theme = theme;
let radar = null;
$('[data-theme-toggle]').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = theme;
  localStorage.setItem('kr-theme', theme);
});

// run once when a section comes near the viewport
const whenNear = (el, fn) => {
  const io = new IntersectionObserver(([e]) => e.isIntersecting && (io.disconnect(), fn()), { rootMargin: '400px 0px' });
  io.observe(el);
};

// ---------- radar data ----------
async function loadRadar() {
  const res = await fetch(`${import.meta.env.BASE_URL}data/radar.json`);
  const data = await res.json();
  data.sectors.forEach((s) => (s.label = SECTOR[s.sector] || s.sector));
  return data;
}

function renderStats(data) {
  const t = data.total;
  const gov = data.sectors.find((s) => s.sector === 'davlat');
  if (gov) {
    const n = gov.pq_key_exchange;
    $('#kr-hook').innerHTML =
      n === 0
        ? `<b>${gov.reachable}</b> ta davlat saytidan <b class="kr-bad">birortasi ham</b> post-kvant himoyada emas.`
        : `<b>${gov.reachable}</b> ta davlat saytidan faqat <b class="kr-warn">${n}</b> tasi post-kvant himoyada.`;
  }
  const items = {
    pq: { v: pct(t.pq_key_exchange, t.reachable), suf: '%', sub: `${t.pq_key_exchange} / ${t.reachable}` },
    cert: { v: t.pq_cert, suf: '', sub: `${t.reachable} saytdan` },
    hosts: { v: t.reachable, suf: '', sub: `${data.sectors.length} sektor` },
  };
  for (const [k, it] of Object.entries(items)) {
    const dd = $(`[data-stat="${k}"]`);
    dd.innerHTML = `<span class="kr-num">0</span>${esc(it.suf)}<small>${esc(it.sub)}</small>`;
    const num = dd.querySelector('.kr-num');
    if (motionOK()) {
      const o = { v: 0 };
      gsap.to(o, { v: it.v, duration: 1.6, ease: 'power2.out', delay: 0.4, onUpdate: () => (num.textContent = Math.round(o.v)) });
    } else num.textContent = it.v;
  }
  const d = new Date(data.scanned_at);
  const ds = d.toISOString().slice(0, 10);
  $('#kr-scan-meta').textContent = `O'lchov: ${ds}, ${t.hosts} ta ochiq .uz domen, ${t.reachable} tasi javob berdi. Har ustun — bitta anonim sayt.`;
  $('#kr-foot-date').textContent = ds;
}

const CLASS_LABEL = { pq: 'PQ', 'pq-opt': 'PQ (standart emas)', tls13: 'TLS 1.3 klassik', legacy: 'TLS 1.2 / eski' };

function renderSectors(data) {
  const rows = [...data.sectors].sort((a, b) => b.avg_score - a.avg_score);
  const head = `<div class="kr-st-row kr-st-head" role="row"><span role="columnheader">Sektor</span><span role="columnheader">Taqsimot</span><span role="columnheader">PQ</span><span role="columnheader">TLS 1.3</span><span role="columnheader">O'rtacha</span></div>`;
  const body = rows
    .map((s) => {
      const c = { pq: 0, 'pq-opt': 0, tls13: 0, legacy: 0 };
      s.points.forEach((p) => c[p.c]++);
      const segs = Object.entries(c)
        .filter(([, n]) => n)
        .map(([k, n]) => `<i class="kr-seg kr-seg-${k}" style="flex:${n}" title="${esc(CLASS_LABEL[k])}: ${n}"></i>`)
        .join('');
      const p = pct(s.pq_key_exchange, s.reachable);
      return `<div class="kr-st-row" role="row">
        <span role="cell"><b>${esc(s.label)}</b><small>${s.reachable} sayt</small></span>
        <span role="cell" class="kr-bar" aria-label="${Object.entries(c).map(([k, n]) => `${CLASS_LABEL[k]} ${n}`).join(', ')}">${segs}</span>
        <span role="cell" class="kr-big ${p === 0 ? 'kr-bad' : p >= 50 ? 'kr-good' : ''}">${p}%</span>
        <span role="cell">${pct(s.tls13, s.reachable)}%</span>
        <span role="cell">${s.avg_score}</span>
      </div>`;
    })
    .join('');
  $('#kr-sector-table').innerHTML = `<div role="table" aria-label="Sektorlar bo'yicha post-kvant tayyorlik">${head}${body}</div>`;
}

function fallbackSVG(data) {
  const rows = [...data.sectors].sort((a, b) => b.avg_score - a.avg_score);
  const w = 640, bw = w / rows.length;
  const bars = rows
    .map((s, i) => {
      const h = (s.avg_score / 100) * 160;
      const p = pct(s.pq_key_exchange, s.reachable);
      return `<g><rect x="${i * bw + 10}" y="${180 - h}" width="${bw - 20}" height="${h}" rx="4" class="kr-fb-bar"/>
        <text x="${i * bw + bw / 2}" y="198" text-anchor="middle">${esc(s.label)}</text>
        <text x="${i * bw + bw / 2}" y="${172 - h}" text-anchor="middle" class="kr-fb-val">${p}% PQ</text></g>`;
    })
    .join('');
  const fb = $('#kr-fallback');
  fb.hidden = false;
  fb.innerHTML = `<svg viewBox="0 0 ${w} 210" role="img" aria-label="Sektorlar bo'yicha o'rtacha baho">${bars}</svg>`;
  $('#kr-canvas').hidden = true;
}

function setupQday(data) {
  const year = $('#kr-year'), out = $('#kr-year-out'), q = $('#kr-qday'), verdict = $('#kr-verdict');
  let classical = 0, total = 0;
  data.sectors.forEach((s) => s.points.forEach((p) => (total++, (p.c === 'tls13' || p.c === 'legacy') && classical++)));
  const update = () => {
    const y = +year.value, qd = +q.value;
    out.textContent = y;
    radar?.setYear(y, qd);
    const left = qd - y;
    verdict.innerHTML =
      y >= qd
        ? `<b class="kr-bad">${classical} / ${total}</b> sayt trafigi ochiq: ${qd}-yilgacha yozib olingan ma'lumotni endi o'qish mumkin.`
        : `Q-Day'gacha <b>${left}</b> yil. Hozir <b class="kr-warn">${classical}</b> ta sayt trafigi yig'ib olinmoqda.`;
  };
  year.addEventListener('input', update);
  q.addEventListener('change', update);
  update();
}

async function initRadar() {
  const saveData = navigator.connection?.saveData;
  const sceneP = saveData ? Promise.reject(new Error('savedata')) : import('./scene.js');
  sceneP.catch(() => {});
  let data;
  try {
    data = await loadRadar();
  } catch {
    $('#kr-scan-meta').textContent = "O'lchov ma'lumotini yuklab bo'lmadi.";
    return;
  }
  renderStats(data);
  renderSectors(data);
  const canvas = $('#kr-canvas');
  try {
    const mod = await sceneP;
    radar = mod.mountRadar({ canvas, labels: $('#kr-labels'), data, motion: motionOK() });
    canvas.classList.add('kr-ready');
    canvas.addEventListener('kr-lost', () => {
      radar?.dispose();
      radar = null;
      fallbackSVG(data);
    });
  } catch {
    fallbackSVG(data);
  }
  setupQday(data);
}

// ---------- Mosca ----------
function setupMosca() {
  const x = $('#kr-x'), y = $('#kr-y'), z = $('#kr-z');
  const svg = $('#kr-mosca-svg');
  const verdict = $('#kr-mosca-verdict');
  const start = 2026;
  const fmt = (v) => (v < 1 ? `${Math.round(v * 12)} oy` : `${v} yil`);
  const draw = () => {
    const X = +x.value, Y = +y.value, Z = +z.value;
    $('#kr-x-out').textContent = fmt(X);
    $('#kr-y-out').textContent = fmt(Y);
    $('#kr-z-out').textContent = `${Z} yil (${start + Z})`;
    const span = Math.max(X + Y, Z) + 2;
    const L = 30, R = 610, sx = (v) => L + (v / span) * (R - L);
    const late = X + Y > Z;
    const ticks = [];
    for (let i = 0; i <= span; i += span > 20 ? 5 : 2) ticks.push(`<g class="kr-tick"><line x1="${sx(i)}" x2="${sx(i)}" y1="168" y2="174"/><text x="${sx(i)}" y="190" text-anchor="middle">${start + i}</text></g>`);
    svg.innerHTML = `
      <title id="kr-mosca-title">Mosca vaqt chizig'i</title>
      <desc id="kr-mosca-desc">O'tish ${Y} yil, sir qolish ${X} yil, Q-Day ${Z} yildan keyin.</desc>
      <line x1="${L}" x2="${R}" y1="168" y2="168" class="kr-axis"/>
      ${ticks.join('')}
      <text x="${L}" y="34" class="kr-lab">y · o'tish</text>
      <rect x="${sx(0)}" y="42" width="${Math.max(2, sx(Y) - sx(0))}" height="30" rx="6" class="kr-m-y"/>
      <text x="${sx(Y)}" y="94" class="kr-lab" text-anchor="${Y / span > 0.7 ? 'end' : 'start'}">x · ma'lumot sir qolishi kerak</text>
      <rect x="${sx(Y)}" y="102" width="${Math.max(2, sx(X + Y) - sx(Y))}" height="30" rx="6" class="kr-m-x"/>
      ${late ? `<rect x="${sx(Z)}" y="102" width="${sx(X + Y) - sx(Z)}" height="30" rx="0" class="kr-m-risk"/>` : ''}
      <line x1="${sx(Z)}" x2="${sx(Z)}" y1="22" y2="168" class="kr-m-q"/>
      <text x="${sx(Z)}" y="16" text-anchor="middle" class="kr-m-qt">Q-Day ${start + Z}</text>`;
    verdict.className = 'kr-mosca-verdict ' + (late ? 'kr-v-bad' : 'kr-v-ok');
    verdict.innerHTML = late
      ? `<b>Kechikkansiz: ${fmt(+(X + Y - Z).toFixed(1))}.</b> Bugun shifrlangan ma'lumot ${start + Z}-yildan keyin ham sir bo'lishi kerak, lekin unda allaqachon ochiq bo'ladi. O'tishni hozir boshlang va ma'lumot umrini qisqartiring.`
      : `<b>Hozircha ulgurasiz: ${fmt(+(Z - X - Y).toFixed(1))} zaxira.</b> Lekin Q-Day taxmini yaqinlashsa, zaxira yo'qoladi.`;
  };
  [x, y, z].forEach((el) => el.addEventListener('input', draw));
  document.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      const [px, py] = b.dataset.preset.split(',');
      x.value = px;
      y.value = py;
      draw();
    }),
  );
  draw();
}

// ---------- seal ----------
const SAMPLE_DOC = JSON.stringify(
  {
    hujjat: 'hisob-faktura',
    raqam: 'TEST-2026-0001',
    sana: '2026-12-03',
    sotuvchi_stir: '000000000',
    xaridor_stir: '000000001',
    summa: '12500000.00',
    qqs: '1500000.00',
    valyuta: 'UZS',
    izoh: 'Sintetik namuna, real hujjat emas',
  },
  null,
  2,
);

function setupSeal() {
  const doc = $('#kr-doc');
  doc.value = SAMPLE_DOC;
  const status = $('#kr-seal-status'), kv = $('#kr-seal-kv'), pre = $('#kr-seal-json');
  const bKey = $('#kr-keygen'), bSeal = $('#kr-seal'), bTamper = $('#kr-tamper'), bVerify = $('#kr-verify'), bDl = $('#kr-seal-dl');
  let C = null, key = null, sealObj = null;
  const lib = async () => (C ??= await import('./crypto.js'));
  const stat = (cls, text) => (status.className = `kr-seal-status ${cls}`, (status.innerHTML = `<span>${text}</span>`));
  const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
  const metrics = {};
  const renderKV = () => (kv.innerHTML = Object.entries(metrics).map(([k, v]) => row(k, v)).join(''));
  metrics['Ochiq kalit'] = `1 952 B <small>FIPS 204 · ECDSA P-256: 64 B</small>`;
  metrics['Imzo'] = `3 309 B <small>FIPS 204 · ECDSA P-256: ~72 B</small>`;
  renderKV();

  bKey.addEventListener('click', async () => {
    stat('kr-busy', 'Kalit yaratilmoqda…');
    const c = await lib();
    const t = performance.now();
    key = c.keyFromSeed(c.newSeed());
    metrics['Kalit yaratish'] = `${(performance.now() - t).toFixed(1)} ms`;
    metrics['Ochiq kalit'] = `${key.publicKey.length.toLocaleString('uz')} B <small>ECDSA P-256: 64 B</small>`;
    renderKV();
    stat('kr-idle', 'Kalit tayyor. Hujjatni muhrlang.');
    bSeal.disabled = false;
  });

  bSeal.addEventListener('click', async () => {
    const c = await lib();
    const t = performance.now();
    sealObj = c.seal(doc.value, 'faktura-TEST-2026-0001.json', key);
    metrics['Muhrlash'] = `${(performance.now() - t).toFixed(1)} ms`;
    metrics['Imzo'] = `${c.unb64(sealObj.sig).length.toLocaleString('uz')} B <small>ECDSA P-256: ~72 B</small>`;
    metrics['SHA-512'] = `<code>${esc(sealObj.digest.slice(0, 22))}…</code>`;
    renderKV();
    pre.textContent = JSON.stringify(sealObj, null, 2);
    stat('kr-ok', 'Muhrlandi. Endi tekshiring yoki hujjatni buzib ko\'ring.');
    [bTamper, bVerify, bDl].forEach((b) => (b.disabled = false));
  });

  bTamper.addEventListener('click', () => {
    doc.value = doc.value.replace(/"summa": "(\d)/, (_, d) => `"summa": "${d === '9' ? '1' : '9'}`);
    doc.classList.remove('kr-flash');
    void doc.offsetWidth;
    doc.classList.add('kr-flash');
    stat('kr-idle', "Summa o'zgartirildi. Tekshirib ko'ring.");
  });

  bVerify.addEventListener('click', async () => {
    const c = await lib();
    const t = performance.now();
    const r = c.verify(doc.value, sealObj);
    metrics['Tekshirish'] = `${(performance.now() - t).toFixed(1)} ms`;
    renderKV();
    const msg = { ok: "✓ Muhr haqiqiy: hujjat o'zgarmagan.", digest: "✗ Hujjat o'zgartirilgan: SHA-512 mos emas.", signature: '✗ Muhr soxta.', format: "✗ Muhr formati noto'g'ri.", key: '✗ Begona kalit.' };
    stat(r.ok ? 'kr-ok' : 'kr-bad', msg[r.reason]);
  });

  bDl.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(sealObj, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'faktura.pqseal.json' });
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#kr-ext-verify').addEventListener('click', async () => {
    const out = $('#kr-ext-result');
    let s;
    try {
      s = JSON.parse($('#kr-ext-seal').value);
    } catch {
      out.textContent = "JSON noto'g'ri.";
      return;
    }
    const c = await lib();
    const r = c.verify(doc.value, s);
    out.textContent = r.ok ? '✓ CLI muhri brauzerda tasdiqlandi.' : `✗ Tasdiqlanmadi (${r.reason}).`;
  });

  const kemFlow = (pk, ct, ss, ok, note) => `
      <div class="kr-kem-flow">
        <div><b>Bob</b><span>ochiq kalit</span><code>${pk} B</code></div>
        <svg viewBox="0 0 60 12" aria-hidden="true"><path class="kr-flow-line" d="M0 6h56m-6-5 6 5-6 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
        <div><b>Alisa</b><span>shifrmatn</span><code>${ct} B</code></div>
        <svg viewBox="0 0 60 12" aria-hidden="true"><path class="kr-flow-line" d="M60 6H4m6-5-6 5 6 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
        <div><b>Umumiy sir</b><span>${ss} B</span><code>${ok}</code></div>
      </div>
      <p class="kr-note">${note}</p>`;
  $('#kr-kem-out').innerHTML = kemFlow('1 184', '1 088', 32, '?', 'FIPS 203 o\'lchamlari. Tugmani bossangiz, shu brauzerda haqiqiy kalitlar yaratiladi. X25519 ochiq kaliti: 32 B.');
  $('#kr-kem-run').addEventListener('click', async () => {
    const c = await lib();
    const r = c.kemRoundTrip();
    const out = $('#kr-kem-out');
    out.innerHTML = kemFlow(r.publicKey.toLocaleString('uz'), r.cipherText.toLocaleString('uz'), r.secret, r.same ? '✓ teng' : '✗ farq', `Alisa: <code>${c.hex(r.aliceSecret, 12)}…</code> · Bob: <code>${c.hex(r.bobSecret, 12)}…</code> · ${r.ms.toFixed(1)} ms · X25519 ochiq kaliti: 32 B`);
    out.classList.remove('kr-live');
    void out.offsetWidth;
    out.classList.add('kr-live');
  });
}

// ---------- CBOM ----------
const RISK = {
  'quantum-broken': { t: 'Kvant sindiradi', c: 'kr-r-broken' },
  'classically-weak': { t: 'Bugun ham zaif', c: 'kr-r-weak' },
  review: { t: 'Tekshirish kerak', c: 'kr-r-review' },
  'grover-reduced': { t: 'Yetarli', c: 'kr-r-ok' },
  'quantum-safe': { t: 'Kvantga chidamli', c: 'kr-r-safe' },
};
const prop = (c, n) => c.properties?.find((p) => p.name === n)?.value;

function riskOf(c) {
  const r = prop(c, 'kvant-radar:risk');
  if (r && RISK[r]) return r;
  const ap = c.cryptoProperties?.algorithmProperties;
  if (!ap) return 'review';
  const lvl = ap.nistQuantumSecurityLevel ?? 0;
  if (lvl >= 3) return 'quantum-safe';
  if (lvl >= 1) return 'grover-reduced';
  return ['signature', 'pke', 'key-agree', 'kem'].includes(ap.primitive) ? 'quantum-broken' : 'review';
}

function renderCBOM(doc, label) {
  const out = $('#kr-cbom-out');
  if (doc?.bomFormat !== 'CycloneDX') {
    out.innerHTML = `<p class="kr-note kr-bad">Bu CycloneDX fayli emas.</p>`;
    return;
  }
  const comps = (doc.components || []).filter((c) => c.type === 'cryptographic-asset');
  const order = Object.keys(RISK);
  comps.sort((a, b) => order.indexOf(riskOf(a)) - order.indexOf(riskOf(b)));
  const counts = Object.fromEntries(order.map((k) => [k, 0]));
  comps.forEach((c) => counts[riskOf(c)]++);
  const bar = order
    .filter((k) => counts[k])
    .map((k) => `<i class="kr-seg ${RISK[k].c}" style="flex:${counts[k]}" title="${RISK[k].t}: ${counts[k]}"></i>`)
    .join('');
  const chips = order
    .filter((k) => counts[k])
    .map((k) => `<span class="kr-chip ${RISK[k].c}">${RISK[k].t} <b>${counts[k]}</b></span>`)
    .join('');
  const rows = comps
    .map((c) => {
      const r = riskOf(c);
      const occ = c.evidence?.occurrences || [];
      const n = prop(c, 'kvant-radar:occurrences') ?? occ.length;
      const files = prop(c, 'kvant-radar:files') ?? new Set(occ.map((o) => o.location)).size;
      const fix = prop(c, 'kvant-radar:fix') || '';
      const list = occ
        .slice(0, 6)
        .map((o) => `<li><code>${esc(o.location)}:${esc(o.line)}</code>${o.additionalContext ? ` <span>${esc(o.additionalContext)}</span>` : ''}</li>`)
        .join('');
      return `<details class="kr-cb-row">
        <summary><span class="kr-chip ${RISK[r].c}">${RISK[r].t}</span><b>${esc(c.name)}</b><span class="kr-cb-n">${esc(n)} joy · ${esc(files)} fayl</span></summary>
        ${fix ? `<p class="kr-cb-fix">${esc(fix)}</p>` : ''}
        ${list ? `<ul class="kr-cb-occ">${list}</ul>` : ''}
      </details>`;
    })
    .join('');
  const name = doc.metadata?.component?.name || label;
  out.innerHTML = `
    <div class="kr-cb-head"><b>${esc(name)}</b><span>${comps.length} kriptografik aktiv · CycloneDX ${esc(doc.specVersion)}</span></div>
    <div class="kr-bar kr-bar-lg">${bar}</div>
    <div class="kr-chips">${chips}</div>
    <div class="kr-cb-list">${rows || '<p class="kr-note">Kriptografik aktiv topilmadi.</p>'}</div>`;
}

function setupCBOM() {
  const drop = $('#kr-drop'), file = $('#kr-cbom-file');
  const read = (f) => f.text().then((t) => {
    try {
      renderCBOM(JSON.parse(t), f.name);
    } catch {
      $('#kr-cbom-out').innerHTML = `<p class="kr-note kr-bad">JSON o'qilmadi.</p>`;
    }
  });
  $('#kr-cbom-pick').addEventListener('click', () => file.click());
  file.addEventListener('change', () => file.files[0] && read(file.files[0]));
  drop.addEventListener('dragover', (e) => (e.preventDefault(), drop.classList.add('kr-over')));
  drop.addEventListener('dragleave', () => drop.classList.remove('kr-over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('kr-over');
    e.dataTransfer.files[0] && read(e.dataTransfer.files[0]);
  });
  const sample = async () => {
    const r = await fetch(`${import.meta.env.BASE_URL}data/sample-cbom.json`);
    renderCBOM(await r.json(), 'namuna');
  };
  $('#kr-cbom-sample').addEventListener('click', sample);
  whenNear($('#cbom'), () => !$('#kr-cbom-out').childElementCount && sample().catch(() => {}));
}

// ---------- recipes ----------
const RECIPES = [
  {
    id: 'nginx',
    name: 'nginx',
    need: 'nginx OpenSSL 3.5+ bilan qurilgan bo\'lishi kerak (<code>nginx -V</code> → "built with OpenSSL 3.5").',
    code: `server {
    listen 443 ssl;
    http2 on;

    ssl_protocols   TLSv1.2 TLSv1.3;
    # Avval hybrid post-kvant, keyin klassik (eski mijozlar uchun)
    ssl_ecdh_curve  X25519MLKEM768:X25519:prime256v1;
}`,
  },
  {
    id: 'caddy',
    name: 'Caddy',
    need: 'Go 1.24+ bilan qurilgan Caddy (2.10+) da hybrid guruh standart yoqilgan. Aniq belgilash uchun:',
    code: `example.uz {
    tls {
        protocols tls1.2 tls1.3
        curves x25519mlkem768 x25519 secp256r1
    }
    reverse_proxy 127.0.0.1:8080
}`,
  },
  {
    id: 'haproxy',
    name: 'HAProxy',
    need: 'HAProxy OpenSSL 3.5+ bilan.',
    code: `global
    ssl-default-bind-options ssl-min-ver TLSv1.2
    ssl-default-bind-curves  X25519MLKEM768:X25519:P-256`,
  },
  {
    id: 'go',
    name: 'Go',
    need: 'Go 1.24+ da <code>CurvePreferences</code> bo\'sh bo\'lsa X25519MLKEM768 standart. Ro\'yxatni o\'zingiz bersangiz, uni ham qo\'shing:',
    code: `cfg := &tls.Config{
    MinVersion: tls.VersionTLS12,
    CurvePreferences: []tls.CurveID{
        tls.X25519MLKEM768, tls.X25519, tls.CurveP256,
    },
}`,
  },
  {
    id: 'iis',
    name: 'IIS / Windows',
    need: '⚠ Windows SChannel\'da hybrid TLS holatini o\'z Windows versiyangiz hujjatidan tekshiring. Tez va xavfsiz yo\'l — IIS oldiga OpenSSL 3.5 li reverse proxy yoki PQ qo\'llaydigan CDN qo\'yish:',
    code: `# IIS ichki tarmoqda qoladi, tashqi TLS'ni proxy tugatadi
Internet ──TLS 1.3 + X25519MLKEM768──> nginx/Caddy ──> IIS (127.0.0.1)

# .NET Framework klientida kamida TLS 1.2, eski protokollarni o'chiring:
ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;`,
  },
  {
    id: 'dotnet',
    name: '.NET imzo',
    need: 'Uzoq saqlanadigan hujjatlar uchun ML-DSA muhr. BouncyCastle 2.7 <code>net461</code> ni ham qo\'llaydi — .NET Framework monolitlarga ham qo\'shiladi:',
    code: `// pqseal/PqSealCore.cs (C# 7.3, .NET Framework 4.6.1 da kompilyatsiya bo'ladi)
var key  = PqSealCore.GenerateKey();               // seed 32 B, ochiq kalit 1952 B
var seal = PqSealCore.Create(bytes, "faktura.xml", key, DateTime.UtcNow);
var ok   = PqSealCore.Verify(bytes, seal, trustedPub).Ok;`,
  },
  {
    id: 'check',
    name: 'Tekshirish',
    need: 'O\'zgarishdan keyin natijani tekshiring:',
    code: `# OpenSSL 3.5+
openssl s_client -connect example.uz:443 -groups X25519MLKEM768 </dev/null 2>&1 | grep -i negotiated

# Kvant Radar skaneri (bitta sayt)
echo '[{"host":"example.uz","sector":"test"}]' > t.json
go run ./scanner -targets t.json -out natija.json

# Brauzer: Chrome DevTools → Security → "Key exchange: X25519MLKEM768"`,
  },
];

function setupRecipes() {
  const tabs = $('#kr-tabs'), panel = $('#kr-tabpanel');
  tabs.innerHTML = RECIPES.map((r, i) => `<button type="button" role="tab" id="kr-tab-${r.id}" aria-controls="kr-tabpanel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${r.name}</button>`).join('');
  const show = (i) => {
    const r = RECIPES[i];
    tabs.querySelectorAll('[role=tab]').forEach((b, j) => (b.setAttribute('aria-selected', j === i), (b.tabIndex = j === i ? 0 : -1)));
    panel.setAttribute('aria-labelledby', `kr-tab-${r.id}`);
    panel.innerHTML = `<p>${r.need}</p><div class="kr-code"><button type="button" class="kr-copy" aria-label="Nusxa olish">Nusxa</button><pre class="kr-pre" tabindex="0"><code></code></pre></div>`;
    panel.querySelector('pre code').textContent = r.code;
    panel.querySelector('.kr-copy').addEventListener('click', async (e) => {
      await navigator.clipboard?.writeText(r.code);
      e.target.textContent = 'Olindi ✓';
      setTimeout(() => (e.target.textContent = 'Nusxa'), 1500);
    });
  };
  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[role=tab]');
    if (b) show([...tabs.children].indexOf(b));
  });
  tabs.addEventListener('keydown', (e) => {
    const cur = [...tabs.children].findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const n = e.key === 'ArrowRight' ? (cur + 1) % RECIPES.length : e.key === 'ArrowLeft' ? (cur - 1 + RECIPES.length) % RECIPES.length : -1;
    if (n >= 0) (show(n), tabs.children[n].focus());
  });
  show(0);
  document.querySelectorAll('[data-open-tab]').forEach((a) =>
    a.addEventListener('click', () => {
      const i = RECIPES.findIndex((r) => r.id === a.dataset.openTab);
      if (i >= 0) show(i);
    }),
  );
  document.querySelectorAll('[data-copy]').forEach((b) =>
    b.addEventListener('click', async () => {
      await navigator.clipboard?.writeText($(b.dataset.copy).textContent);
      b.textContent = 'Olindi ✓';
      setTimeout(() => (b.textContent = 'Nusxa'), 1500);
    }),
  );
}

initRadar();
setupMosca();
setupSeal();
setupCBOM();
setupRecipes();
