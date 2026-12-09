// Interactive lessons. Each mount* takes a host element and builds its own UI.
// Everything runs locally in the browser; nothing is sent anywhere.
import gsap from 'gsap';
import { modpow, gcd, modinv, randomPrime, isqrt, sci, sciLog } from './math.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const $ = (root, s) => root.querySelector(s);
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ---------- 1. Caesar ----------
const AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const caesar = (s, k) => s.toUpperCase().replace(/[A-Z]/g, (c) => AB[(AB.indexOf(c) + k + 26) % 26]);

export function mountCaesar(host) {
  const el = h(`<div class="mk-demo mk-caesar">
    <div class="mk-wheels" aria-hidden="true"><svg viewBox="-120 -120 240 240"><g class="mk-w-out"></g><g class="mk-w-in"></g><circle r="44" class="mk-w-hub"/><text class="mk-w-k" y="7" text-anchor="middle">+3</text></svg></div>
    <div class="mk-demo-body">
      <label class="mk-field">Ochiq matn<input type="text" maxlength="60" value="SALOM DUNYO" spellcheck="false" autocomplete="off"></label>
      <label class="mk-field">Kalit (siljish): <b class="mk-k">3</b><input type="range" min="0" max="25" value="3"></label>
      <p class="mk-out-l">Shifrlangan matn</p>
      <p class="mk-out mk-mono" aria-live="polite"></p>
      <button class="mk-btn mk-btn-ghost" type="button">Buzib ko'rish: 26 kalitni sinash</button>
      <ol class="mk-brute mk-mono" hidden></ol>
    </div></div>`);
  host.append(el);
  const [txt, rng] = el.querySelectorAll('input');
  const out = $(el, '.mk-out'), kEl = $(el, '.mk-k'), inner = $(el, '.mk-w-in'), outer = $(el, '.mk-w-out'), hubK = $(el, '.mk-w-k');
  const ring = (g, r, cls) => [...AB].forEach((c, i) => {
    const a = (i / 26) * Math.PI * 2 - Math.PI / 2;
    g.insertAdjacentHTML('beforeend', `<text class="${cls}" x="${(Math.cos(a) * r).toFixed(1)}" y="${(Math.sin(a) * r + 4).toFixed(1)}" text-anchor="middle">${c}</text>`);
  });
  ring(outer, 100, 'mk-w-a'); ring(inner, 68, 'mk-w-b');
  let rot = 0;
  const upd = () => {
    const k = +rng.value;
    kEl.textContent = k; hubK.textContent = `+${k}`;
    out.textContent = caesar(txt.value, k);
    const target = (-k / 26) * 360;
    if (motionOK()) gsap.to({ v: rot }, { v: target, duration: 0.5, ease: 'power3.out', onUpdate() { rot = this.targets()[0].v; inner.setAttribute('transform', `rotate(${rot})`); } });
    else { rot = target; inner.setAttribute('transform', `rotate(${rot})`); }
  };
  txt.addEventListener('input', upd); rng.addEventListener('input', upd);
  const list = $(el, '.mk-brute');
  $(el, 'button').addEventListener('click', () => {
    const c = out.textContent;
    list.replaceChildren(...AB.split('').map((_, k) => { const li = document.createElement('li'); li.textContent = `${String(k).padStart(2, '0')} → ${caesar(c, -k)}`; if (k === +rng.value) li.className = 'mk-hit'; return li; }));
    list.hidden = false;
    if (motionOK()) gsap.from(list.children, { opacity: 0, x: -8, stagger: 0.025, duration: 0.3 });
  });
  upd();
}

// ---------- 2. Diffie–Hellman with paint, then with numbers ----------
export function mountPaint(host) {
  const el = h(`<div class="mk-demo mk-paint">
    <div class="mk-paint-stage" aria-hidden="true">
      <div class="mk-person"><b>Ali</b><span class="mk-blob" data-k="a-sec"></span><span class="mk-blob" data-k="a-pub"></span><span class="mk-blob mk-big" data-k="a-fin"></span></div>
      <div class="mk-wire"><span class="mk-blob" data-k="common"></span><span class="mk-blob mk-fly" data-k="fly-a"></span><span class="mk-blob mk-fly" data-k="fly-b"></span><em>Ochiq kanal · Eva hammasini ko'radi</em></div>
      <div class="mk-person"><b>Vali</b><span class="mk-blob" data-k="b-sec"></span><span class="mk-blob" data-k="b-pub"></span><span class="mk-blob mk-big" data-k="b-fin"></span></div>
    </div>
    <p class="mk-step-text" aria-live="polite"></p>
    <div class="mk-row"><button class="mk-btn" type="button" data-next>Keyingi qadam</button><button class="mk-btn mk-btn-ghost" type="button" data-reset>Qaytadan</button><span class="mk-dots"></span></div>
    <details class="mk-more"><summary>Endi raqamlar bilan (haqiqiy Diffie–Hellman)</summary>
      <div class="mk-dh">
        <p>Ochiq: tub son <b>p = 23</b>, asos <b>g = 5</b>. Har kim o'z sirini tanlaydi:</p>
        <label class="mk-field">Ali siri a = <b data-v="a">6</b><input type="range" min="2" max="21" value="6" data-in="a"></label>
        <label class="mk-field">Vali siri b = <b data-v="b">15</b><input type="range" min="2" max="21" value="15" data-in="b"></label>
        <div class="mk-dh-grid mk-mono"></div>
      </div></details></div>`);
  host.append(el);
  const COL = { yellow: '#f2c94c', red: '#e8524a', blue: '#3a7bd5' };
  const mix = (...cs) => { const v = cs.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))); const m = [0, 1, 2].map((i) => Math.round(v.reduce((s, x) => s + x[i], 0) / v.length)); return `#${m.map((x) => x.toString(16).padStart(2, '0')).join('')}`; };
  const aPub = mix(COL.yellow, COL.red), bPub = mix(COL.yellow, COL.blue), fin = mix(COL.yellow, COL.red, COL.blue);
  const steps = [
    ['Ali va Vali bir-birini hech qachon ko\'rmagan. Ular hamma eshitib turgan kanal orqali umumiy sir kelishib olishi kerak.', {}],
    ['1. Ikkalasi ochiq rang tanlaydi: sariq. Buni Eva ham ko\'radi.', { common: COL.yellow }],
    ['2. Har biri o\'z SIR rangini tanlaydi va hech kimga aytmaydi: Ali qizil, Vali ko\'k.', { common: COL.yellow, 'a-sec': COL.red, 'b-sec': COL.blue }],
    ['3. Har biri sariqni o\'z siri bilan aralashtiradi. Aralashmani qayta ajratib bo\'lmaydi: bu "bir tomonlama" amal.', { common: COL.yellow, 'a-sec': COL.red, 'b-sec': COL.blue, 'a-pub': aPub, 'b-pub': bPub }],
    ['4. Aralashmalarni almashadi. Eva ikkala aralashmani ko\'radi, lekin sirlarni ajrata olmaydi.', { common: COL.yellow, 'a-sec': COL.red, 'b-sec': COL.blue, 'a-pub': aPub, 'b-pub': bPub, fly: true }],
    ['5. Har biri olgan aralashmaga o\'z sirini qo\'shadi. Ikkalasida bir xil rang chiqdi: bu umumiy kalit. Eva uni yasay olmaydi.', { common: COL.yellow, 'a-sec': COL.red, 'b-sec': COL.blue, 'a-pub': aPub, 'b-pub': bPub, 'a-fin': fin, 'b-fin': fin }],
  ];
  let i = 0;
  const blobs = Object.fromEntries([...el.querySelectorAll('[data-k]')].map((b) => [b.dataset.k, b]));
  const dots = $(el, '.mk-dots');
  const show = () => {
    const [text, st] = steps[i];
    $(el, '.mk-step-text').textContent = text;
    for (const [k, b] of Object.entries(blobs)) {
      if (k.startsWith('fly')) continue;
      const c = st[k];
      b.style.background = c || 'transparent';
      b.classList.toggle('mk-on', !!c);
    }
    const fa = blobs['fly-a'], fb = blobs['fly-b'];
    if (st.fly && motionOK()) {
      fa.style.background = aPub; fb.style.background = bPub;
      gsap.fromTo(fa, { x: '-9rem', opacity: 1 }, { x: '9rem', opacity: 0, duration: 1.4, ease: 'power2.inOut' });
      gsap.fromTo(fb, { x: '9rem', opacity: 1 }, { x: '-9rem', opacity: 0, duration: 1.4, ease: 'power2.inOut' });
    }
    dots.textContent = `${i + 1} / ${steps.length}`;
    $(el, '[data-next]').disabled = i === steps.length - 1;
  };
  $(el, '[data-next]').addEventListener('click', () => { i = Math.min(i + 1, steps.length - 1); show(); });
  $(el, '[data-reset]').addEventListener('click', () => { i = 0; show(); });
  show();

  const grid = $(el, '.mk-dh-grid');
  const dh = () => {
    const a = +$(el, '[data-in="a"]').value, b = +$(el, '[data-in="b"]').value;
    $(el, '[data-v="a"]').textContent = a; $(el, '[data-v="b"]').textContent = b;
    const A = modpow(5, a, 23), B = modpow(5, b, 23), s1 = modpow(B, a, 23), s2 = modpow(A, b, 23);
    grid.innerHTML = `<div><span>Ali yuboradi</span>A = 5^${a} mod 23 = <b>${A}</b></div>
      <div><span>Vali yuboradi</span>B = 5^${b} mod 23 = <b>${B}</b></div>
      <div><span>Ali hisoblaydi</span>B^a = ${B}^${a} mod 23 = <b class="mk-good">${s1}</b></div>
      <div><span>Vali hisoblaydi</span>A^b = ${A}^${b} mod 23 = <b class="mk-good">${s2}</b></div>
      <div class="mk-eve"><span>Eva ko'radi</span>p=23, g=5, A=${A}, B=${B}. Sirni topish uchun "5 ning qaysi darajasi ${A} beradi?" savoliga javob kerak. Bu <b>diskret logarifm</b> muammosi: kichik sonda oson, 600 xonali sonda imkonsiz.</div>`;
  };
  el.querySelectorAll('[data-in]').forEach((r) => r.addEventListener('input', dh));
  dh();
}

// ---------- 3. multiply is easy, factoring is hard ----------
export function mountFactor(host) {
  const el = h(`<div class="mk-demo mk-factor">
    <label class="mk-field">Har bir tub son uzunligi: <b data-v>7</b> xona<input type="range" min="2" max="13" value="7"></label>
    <div class="mk-row"><button class="mk-btn" type="button" data-gen>1. Ikki tub son yarat va ko'paytir</button><button class="mk-btn mk-btn-warn" type="button" data-fac disabled>2. Endi n ni ajratib ko'r</button><button class="mk-btn mk-btn-ghost" type="button" data-stop hidden>To'xtat</button></div>
    <div class="mk-factor-out mk-mono">
      <div><span>p</span><b data-o="p">—</b></div><div><span>q</span><b data-o="q">—</b></div>
      <div class="mk-n"><span>n = p × q</span><b data-o="n">—</b><em data-o="mt"></em></div>
      <div class="mk-meter"><i></i></div>
      <div><span>Sinalgan bo'luvchilar</span><b data-o="tried">0</b></div>
      <div><span>Tezlik</span><b data-o="rate">—</b></div>
      <div><span>Vaqt</span><b data-o="time">—</b></div>
    </div>
    <p class="mk-verdict" aria-live="polite"></p></div>`);
  host.append(el);
  const rng = $(el, 'input'), o = (k) => $(el, `[data-o="${k}"]`), bar = $(el, '.mk-meter i');
  let p, q, n, job = null;
  rng.addEventListener('input', () => { $(el, '[data-v]').textContent = rng.value; });
  $(el, '[data-gen]').addEventListener('click', () => {
    stop();
    const d = +rng.value;
    p = randomPrime(d); q = randomPrime(d);
    const t0 = performance.now(); n = p * q; const dt = performance.now() - t0;
    o('p').textContent = p; o('q').textContent = q; o('n').textContent = n;
    o('mt').textContent = `ko'paytirish: ${dt < 0.01 ? '< 0.01' : dt.toFixed(3)} ms`;
    o('tried').textContent = '0'; o('rate').textContent = '—'; o('time').textContent = '—'; bar.style.transform = 'scaleX(0)';
    $(el, '[data-fac]').disabled = false;
    $(el, '.mk-verdict').textContent = `n ${String(n).length} xonali. Endi p va q ni "unutamiz" va faqat n dan qaytadan topishga urinamiz.`;
    el.classList.remove('mk-solved');
  });
  function stop() { if (job) { job.stop = true; job = null; } $(el, '[data-stop]').hidden = true; }
  $(el, '[data-stop]').addEventListener('click', () => { stop(); $(el, '.mk-verdict').textContent += ' To\'xtatildi.'; });
  $(el, '[data-fac]').addEventListener('click', () => {
    stop();
    o('p').textContent = '?'; o('q').textContent = '?';
    const limit = isqrt(n), total = Number(limit) / 2;
    const me = (job = { stop: false });
    let dvs = 3n, tried = 0, found = n % 2n === 0n ? 2n : null;
    const t0 = performance.now();
    $(el, '[data-stop]').hidden = false;
    $(el, '[data-fac]').disabled = true;
    const tick = () => {
      if (me.stop) return;
      const end = performance.now() + 24;
      while (!found && dvs <= limit && performance.now() < end) {
        for (let k = 0; k < 4000 && dvs <= limit; k++, dvs += 2n, tried++) if (n % dvs === 0n) { found = dvs; break; }
      }
      const el2 = (performance.now() - t0) / 1000, rate = tried / Math.max(el2, 1e-3);
      o('tried').textContent = sci(tried); o('rate').textContent = `${sci(rate)} / s`; o('time').textContent = `${el2.toFixed(1)} s`;
      bar.style.transform = `scaleX(${Math.min(1, tried / total).toFixed(4)})`;
      if (found) {
        o('p').textContent = found; o('q').textContent = n / found;
        el.classList.add('mk-solved');
        verdict(el2, rate);
        stop(); return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  function verdict(sec, rate) {
    // the same naive method against a 2048-bit modulus (617 digits): about 10^308 / 2 tries
    const yearsLog = 308 - Math.log10(2) - Math.log10(rate) - Math.log10(3.156e7);
    $(el, '.mk-verdict').innerHTML = `Topildi: ${sec.toFixed(1)} s. Ko'paytirish millisekunddan kam vaqt oldi, ajratish esa ming-million marta ko'p.<br>Shu usul bilan RSA-2048 (617 xonali n) uchun taxminan <b>${sciLog(yearsLog)} yil</b> kerak. Koinot yoshi esa 1.4 × 10^10 yil. Eng yaxshi ma'lum usul (GNFS) bundan ancha tez, lekin RSA-2048 uchun u ham amalda imkonsiz.`;
  }
}

// ---------- 4 + 5. toy RSA and signature ----------
const PRIMES = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131];
export const rsaState = { key: null, listeners: new Set() };

export function mountRsa(host) {
  const opts = PRIMES.map((p) => `<option>${p}</option>`).join('');
  const el = h(`<div class="mk-demo mk-rsa">
    <div class="mk-row">
      <label class="mk-field mk-sel">p<select data-p>${opts}</select></label>
      <label class="mk-field mk-sel">q<select data-q>${opts}</select></label>
    </div>
    <ol class="mk-steps mk-mono"></ol>
    <label class="mk-field">Xabar (lotin harflari)<input type="text" maxlength="24" value="SIR" spellcheck="false" autocomplete="off" data-m></label>
    <div class="mk-rsa-run mk-mono"></div>
    <details class="mk-more"><summary>Xaker nima qiladi?</summary><p class="mk-hack"></p></details></div>`);
  host.append(el);
  $(el, '[data-p]').value = '61'; $(el, '[data-q]').value = '53';
  const run = $(el, '.mk-rsa-run');
  const calc = () => {
    const p = BigInt($(el, '[data-p]').value), q = BigInt($(el, '[data-q]').value);
    const steps = $(el, '.mk-steps');
    if (p === q) { steps.innerHTML = '<li class="mk-bad">p va q har xil bo\'lishi kerak.</li>'; run.textContent = ''; return; }
    const n = p * q, phi = (p - 1n) * (q - 1n);
    const e = [3n, 5n, 7n, 11n, 13n, 17n, 65537n].find((x) => x < phi && gcd(x, phi) === 1n);
    const d = modinv(e, phi);
    rsaState.key = { p, q, n, phi, e, d };
    steps.innerHTML = `<li><span>Ochiq modul</span>n = p × q = ${p} × ${q} = <b>${n}</b></li>
      <li><span>Eyler funksiyasi</span>φ = (p−1)(q−1) = ${p - 1n} × ${q - 1n} = <b>${phi}</b></li>
      <li><span>Ochiq daraja</span>e = <b>${e}</b> <em>(φ bilan umumiy bo'luvchisi yo'q)</em></li>
      <li><span>Yopiq daraja</span>d = e⁻¹ mod φ = <b class="mk-secret">${d}</b> <em>(e × d mod φ = ${(e * d) % phi})</em></li>
      <li class="mk-keys"><span>Ochiq kalit</span><b>(n=${n}, e=${e})</b><span>Yopiq kalit</span><b class="mk-secret">(n=${n}, d=${d})</b></li>`;
    enc();
    $(el, '.mk-hack').innerHTML = `Ochiq kalitda n = ${n}. Uni ajratish: ${n} = ${p} × ${q} (bir zumda, son kichik). Shundan φ va d = ${d} chiqadi va hamma xabar ochiladi. Haqiqiy RSA'da n 617 xonali: aynan shuning uchun xavfsiz.`;
    rsaState.listeners.forEach((f) => f());
  };
  function enc() {
    const { n, e, d } = rsaState.key;
    const msg = $(el, '[data-m]').value.toUpperCase().replace(/[^A-Z ]/g, '');
    const ms = [...msg].map((c) => (c === ' ' ? 0n : BigInt(AB.indexOf(c) + 1)));
    const cs = ms.map((m) => modpow(m, e, n)), back = cs.map((c) => modpow(c, d, n));
    const word = back.map((m) => (m === 0n ? ' ' : AB[Number(m) - 1] || '?')).join('');
    run.innerHTML = `<div><span>Harf → son (A=1 … Z=26)</span>${ms.join(' · ') || '—'}</div>
      <div><span>Shifrlash: c = m^${e} mod ${n}</span><b class="mk-warnc">${cs.join(' · ') || '—'}</b></div>
      <div><span>Ochish: m = c^${d} mod ${n}</span>${back.join(' · ') || '—'} → <b class="mk-good">${word || '—'}</b></div>`;
  }
  el.querySelectorAll('select').forEach((s) => s.addEventListener('change', calc));
  $(el, '[data-m]').addEventListener('input', enc);
  calc();
}

const toyHash = (s, n) => { let x = 7n; for (const c of s) x = (x * 31n + BigInt(c.codePointAt(0))) % n; return x === 0n ? 1n : x; };

export function mountSign(host) {
  const el = h(`<div class="mk-demo mk-sign">
    <label class="mk-field">Hujjat<textarea rows="2" maxlength="140" spellcheck="false" data-doc>Valiga 100 000 so'm o'tkazilsin.</textarea></label>
    <div class="mk-row"><button class="mk-btn" type="button" data-sign>Yopiq kalit bilan imzolash</button><button class="mk-btn mk-btn-warn" type="button" data-tamper>Firibgar: summani o'zgartir</button></div>
    <div class="mk-sign-out mk-mono"></div>
    <p class="mk-badge" aria-live="polite" hidden></p></div>`);
  host.append(el);
  const doc = $(el, '[data-doc]'), out = $(el, '.mk-sign-out'), badge = $(el, '.mk-badge');
  let sig = null;
  const verify = () => {
    const k = rsaState.key; if (!k || sig === null) return;
    const hNow = toyHash(doc.value, k.n), back = modpow(sig, k.e, k.n), ok = back === hNow;
    out.innerHTML = `<div><span>Imzo (s = h^d mod n)</span><b>${sig}</b></div>
      <div><span>Tekshiruvchi: s^e mod n</span>${back}</div>
      <div><span>Hujjatning hozirgi xeshi</span>${hNow}</div>`;
    badge.hidden = false;
    badge.className = `mk-badge ${ok ? 'mk-ok' : 'mk-no'}`;
    badge.textContent = ok ? 'Imzo to\'g\'ri: hujjat o\'zgarmagan va uni yopiq kalit egasi imzolagan.' : 'Imzo NOTO\'G\'RI: hujjat imzodan keyin o\'zgartirilgan.';
    if (motionOK()) gsap.fromTo(badge, { scale: 0.96, opacity: 0.4 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2)' });
  };
  $(el, '[data-sign]').addEventListener('click', () => { const k = rsaState.key; sig = modpow(toyHash(doc.value, k.n), k.d, k.n); verify(); });
  $(el, '[data-tamper]').addEventListener('click', () => { doc.value = doc.value.replace(/\d[\d ]*/, '900 000 '); if (sig === null) $(el, '[data-sign]').click(); else verify(); });
  doc.addEventListener('input', verify);
  rsaState.listeners.add(() => { sig = null; badge.hidden = true; out.textContent = ''; });
}

// ---------- 6. elliptic curve ----------
export function mountCurve(host) {
  const el = h(`<div class="mk-demo mk-curve">
    <div class="mk-tabs" role="tablist"><button role="tab" aria-selected="true" data-mode="real">Haqiqiy sonlarda (geometriya)</button><button role="tab" aria-selected="false" data-mode="field">Chekli maydonda (amalda)</button></div>
    <canvas class="mk-curve-c" width="640" height="440" aria-label="Elliptik egri chizmasi"></canvas>
    <div class="mk-curve-real">
      <p class="mk-hint">Egri ustidagi ikki nuqtani bosing (P, keyin Q). Ular orqali to'g'ri chiziq egrini uchinchi nuqtada kesadi; uni o'qqa nisbatan aks ettirsak P + Q chiqadi.</p>
      <div class="mk-row"><label class="mk-field">a = <b data-v="a">-2</b><input type="range" min="-3" max="2" step="0.5" value="-2" data-in="a"></label><label class="mk-field">b = <b data-v="b">2</b><input type="range" min="0.5" max="3" step="0.5" value="2" data-in="b"></label><button class="mk-btn mk-btn-ghost" type="button" data-dbl>P + P (urinma)</button></div>
    </div>
    <div class="mk-curve-field" hidden>
      <p class="mk-hint">Amalda egri chekli maydonda olinadi (bu yerda mod 97). Nuqtalar tartibsiz sochiladi. G nuqtani k marta qo'shsak Q = k·G chiqadi: oldinga hisoblash oson, Q dan k ni topish (ECDLP) esa juda qiyin.</p>
      <div class="mk-row"><label class="mk-field">Sir k = <b data-v="k">23</b><input type="range" min="2" max="90" value="23" data-in="k"></label><button class="mk-btn" type="button" data-walk>k·G ni chizish</button></div>
    </div>
    <p class="mk-curve-out mk-mono" aria-live="polite"></p></div>`);
  host.append(el);
  const cv = $(el, 'canvas'), ctx = cv.getContext('2d'), out = $(el, '.mk-curve-out');
  let mode = 'real', a = -2, b = 2, P = null, Q = null, anim = null;
  const W = 640, H = 440, X0 = -3, X1 = 3.4, Y0 = -3.4, Y1 = 3.4;
  const sx = (x) => ((x - X0) / (X1 - X0)) * W, sy = (y) => H - ((y - Y0) / (Y1 - Y0)) * H;
  const ix = (px) => X0 + (px / W) * (X1 - X0);
  const col = () => ({ line: cssVar('--line'), text: cssVar('--muted'), curve: cssVar('--opt'), p: cssVar('--pq'), q: cssVar('--warn'), r: cssVar('--bad'), v: cssVar('--violet') });
  const add = (A, B) => {
    if (!A) return B; if (!B) return A;
    let m;
    if (Math.abs(A[0] - B[0]) < 1e-9) { if (Math.abs(A[1] + B[1]) < 1e-9) return null; m = (3 * A[0] * A[0] + a) / (2 * A[1]); }
    else m = (B[1] - A[1]) / (B[0] - A[0]);
    const x = m * m - A[0] - B[0], y = m * (A[0] - x) - A[1];
    return [x, y];
  };
  function drawReal(t = 1, R = null) {
    const c = col();
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = c.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, sy(0)); ctx.lineTo(W, sy(0)); ctx.moveTo(sx(0), 0); ctx.lineTo(sx(0), H); ctx.stroke();
    ctx.strokeStyle = c.curve; ctx.lineWidth = 2.5;
    for (const sgn of [1, -1]) {
      ctx.beginPath(); let pen = false;
      for (let px = 0; px <= W; px += 1) {
        const x = ix(px), y2 = x * x * x + a * x + b;
        if (y2 < 0) { pen = false; continue; }
        const y = sgn * Math.sqrt(y2);
        if (!pen) { ctx.moveTo(px, sy(y)); pen = true; } else ctx.lineTo(px, sy(y));
      }
      ctx.stroke();
    }
    const dot = (pt, color, label) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(sx(pt[0]), sy(pt[1]), 6, 0, 7); ctx.fill(); ctx.font = '600 15px system-ui'; ctx.fillText(label, sx(pt[0]) + 9, sy(pt[1]) - 9); };
    if (P) dot(P, c.p, 'P');
    if (Q && Q !== P) dot(Q, c.q, 'Q');
    if (R && P) {
      const neg = [R[0], -R[1]], from = P, to = neg;
      const dx = to[0] - from[0], dy = to[1] - from[1];
      ctx.strokeStyle = c.text; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(sx(from[0] - dx * 0.6), sy(from[1] - dy * 0.6)); ctx.lineTo(sx(from[0] + dx * 1.6 * Math.min(1, t * 1.6)), sy(from[1] + dy * 1.6 * Math.min(1, t * 1.6))); ctx.stroke();
      if (t > 0.55) {
        dot(neg, c.v, '−(P+Q)');
        const k = Math.min(1, (t - 0.55) / 0.4);
        ctx.beginPath(); ctx.moveTo(sx(neg[0]), sy(neg[1])); ctx.lineTo(sx(neg[0]), sy(neg[1] + (R[1] - neg[1]) * k)); ctx.stroke();
      }
      ctx.setLineDash([]);
      if (t >= 1) dot(R, c.r, P === Q ? '2P' : 'P+Q');
    }
  }
  const play = (R) => {
    anim?.kill();
    if (!motionOK()) { drawReal(1, R); return; }
    const s = { t: 0 }; anim = gsap.to(s, { t: 1, duration: 1.4, ease: 'power1.inOut', onUpdate: () => drawReal(s.t, R) });
  };
  const fmt = (pt) => (pt ? `(${pt[0].toFixed(2)}, ${pt[1].toFixed(2)})` : 'cheksizlik nuqtasi O');
  cv.addEventListener('click', (e) => {
    if (mode !== 'real') return;
    const r = cv.getBoundingClientRect(), x = ix(((e.clientX - r.left) / r.width) * W), py = ((e.clientY - r.top) / r.height) * H;
    const y2 = x * x * x + a * x + b;
    if (y2 < 0) { out.textContent = 'Bu x da egri yo\'q. Egriga yaqinroq bosing.'; return; }
    const y = Math.sqrt(y2), yc = (Y1 - (py / H) * (Y1 - Y0)) >= 0 ? y : -y;
    if (!P || (P && Q)) { P = [x, yc]; Q = null; drawReal(); out.textContent = `P = ${fmt(P)}. Endi Q ni tanlang.`; return; }
    Q = [x, yc];
    const R = add(P, Q);
    if (!R) { drawReal(); out.textContent = 'Q = −P: chiziq vertikal, natija "cheksizlik nuqtasi" (nol kabi).'; return; }
    play(R); out.textContent = `P + Q = ${fmt(R)}`;
  });
  $(el, '[data-dbl]').addEventListener('click', () => {
    if (!P) { const x = 1, y2 = x * x * x + a * x + b; P = [x, Math.sqrt(Math.max(y2, 0.01))]; }
    Q = P; const R = add(P, P);
    if (!R) { out.textContent = 'Bu nuqtada urinma vertikal: 2P = O.'; drawReal(); return; }
    play(R); out.textContent = `2P = ${fmt(R)}`;
  });
  el.querySelectorAll('.mk-curve-real [data-in]').forEach((r) => r.addEventListener('input', () => {
    a = +$(el, '[data-in="a"]').value; b = +$(el, '[data-in="b"]').value;
    $(el, '[data-v="a"]').textContent = a; $(el, '[data-v="b"]').textContent = b;
    P = Q = null; drawReal();
    out.textContent = 4 * a ** 3 + 27 * b ** 2 === 0 ? 'Bu egri "singulyar": kriptografiyada ishlatilmaydi.' : `y² = x³ ${a < 0 ? '−' : '+'} ${Math.abs(a)}x + ${b}`;
  }));

  // finite field mode: y^2 = x^3 + 2x + 3 mod 97
  const p = 97, fa = 2, fb = 3, md = (x) => ((x % p) + p) % p;
  const inv = (x) => Number(modinv(md(x), p));
  const fpts = [];
  for (let x = 0; x < p; x++) for (let y = 0; y < p; y++) if (md(y * y - (x * x * x + fa * x + fb)) === 0) fpts.push([x, y]);
  const fadd = (A, B) => {
    if (!A) return B; if (!B) return A;
    let m;
    if (A[0] === B[0]) { if (md(A[1] + B[1]) === 0) return null; m = md((3 * A[0] * A[0] + fa) * inv(2 * A[1])); }
    else m = md((B[1] - A[1]) * inv(B[0] - A[0]));
    const x = md(m * m - A[0] - B[0]);
    return [x, md(m * (A[0] - x) - A[1])];
  };
  const G = [3, 6];
  const fx = (x) => 30 + (x / p) * (W - 60), fy = (y) => H - 24 - (y / p) * (H - 48);
  function drawField(path = [], t = 1) {
    const c = col();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = c.text; ctx.globalAlpha = 0.55;
    for (const [x, y] of fpts) { ctx.beginPath(); ctx.arc(fx(x), fy(y), 2.6, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    const shown = Math.floor(path.length * t);
    ctx.strokeStyle = c.v; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.6;
    ctx.beginPath();
    path.slice(0, shown).forEach((pt, i) => (i ? ctx.lineTo(fx(pt[0]), fy(pt[1])) : ctx.moveTo(fx(pt[0]), fy(pt[1]))));
    ctx.stroke(); ctx.globalAlpha = 1;
    ctx.fillStyle = c.p; ctx.beginPath(); ctx.arc(fx(G[0]), fy(G[1]), 6, 0, 7); ctx.fill(); ctx.font = '600 14px system-ui'; ctx.fillText('G', fx(G[0]) + 8, fy(G[1]) - 8);
    if (shown && path[shown - 1]) { const e2 = path[shown - 1]; ctx.fillStyle = c.r; ctx.beginPath(); ctx.arc(fx(e2[0]), fy(e2[1]), 6.5, 0, 7); ctx.fill(); ctx.fillText(`${shown}·G`, fx(e2[0]) + 8, fy(e2[1]) - 8); }
  }
  $(el, '[data-in="k"]').addEventListener('input', (e) => { $(el, '[data-v="k"]').textContent = e.target.value; });
  $(el, '[data-walk]').addEventListener('click', () => {
    const k = +$(el, '[data-in="k"]').value, path = [];
    let R = null;
    for (let i = 0; i < k; i++) { R = fadd(R, G); path.push(R); }
    const valid = path.filter(Boolean);
    anim?.kill();
    if (motionOK()) { const s = { t: 0 }; anim = gsap.to(s, { t: 1, duration: Math.min(3, 0.6 + k * 0.03), ease: 'none', onUpdate: () => drawField(valid, s.t) }); } else drawField(valid);
    out.textContent = R ? `Q = ${k}·G = (${R[0]}, ${R[1]}). Egrida ${fpts.length + 1} ta nuqta bor. Haqiqiy P-256 egrisida esa ~1.16 × 10^77 ta: k ni sanab topish imkonsiz.` : `${k}·G = O (cheksizlik nuqtasi)`;
  });
  el.querySelectorAll('[data-mode]').forEach((b2) => b2.addEventListener('click', () => {
    mode = b2.dataset.mode;
    el.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-selected', String(x === b2)));
    $(el, '.mk-curve-real').hidden = mode !== 'real'; $(el, '.mk-curve-field').hidden = mode !== 'field';
    out.textContent = '';
    anim?.kill();
    if (mode === 'real') drawReal(); else drawField();
  }));
  drawReal();
  out.textContent = 'y² = x³ − 2x + 2';
  new MutationObserver(() => (mode === 'real' ? drawReal() : drawField())).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// ---------- 8. race: brute force vs Grover vs factoring vs Shor ----------
export function mountRace(host) {
  const el = h(`<div class="mk-demo mk-race">
    <label class="mk-field">Kalit uzunligi: <b data-v>2048</b> bit<input type="range" min="0" max="6" value="3" step="1"></label>
    <div class="mk-race-rows"></div>
    <p class="mk-note">Shkala logarifmik: har chiziq 10 ning darajasi (amallar soni). 10^30 dan yuqorisi bugungi barcha kompyuterlar uchun ham amalda imkonsiz. Raqamlar taxminiy tartibni ko'rsatadi.</p></div>`);
  host.append(el);
  const SIZES = [128, 256, 1024, 2048, 3072, 4096, 8192];
  const rows = $(el, '.mk-race-rows');
  const gnfs = (bits) => { const lnN = bits * Math.LN2; return Math.exp(1.923 * Math.cbrt(lnN) * Math.cbrt(Math.log(lnN) ** 2)) ; };
  const upd = () => {
    const bits = SIZES[+$(el, 'input').value];
    $(el, '[data-v]').textContent = bits;
    const sym = Math.min(bits, 256);
    const items = [
      ['AES-' + sym + ': hamma kalitni sinash', sym * Math.log10(2), 'warn', 'Simmetrik kalit (bit = ' + sym + ')'],
      ['AES-' + sym + ': Grover (kvant)', (sym / 2) * Math.log10(2), 'violet', 'Kvant faqat ildiz oladi: AES-256 xavfsiz qoladi'],
      ['RSA-' + bits + ': GNFS (klassik)', Math.log10(gnfs(bits)), 'warn', 'Eng yaxshi ma\'lum klassik usul'],
      ['RSA-' + bits + ': Shor (kvant)', Math.log10(bits ** 3), 'bad', 'Polinomial: katta kvant kompyuter bo\'lsa, bir necha soat-kun'],
    ];
    rows.innerHTML = items.map(([label, lg, tone, sub]) => `<div class="mk-race-row"><div class="mk-race-l"><b>${label}</b><span>${sub}</span></div><div class="mk-race-bar"><i class="mk-t-${tone}" style="--w:${Math.min(100, (lg / 80) * 100).toFixed(1)}%"></i><em>${sciLog(lg)}</em></div></div>`).join('');
    if (motionOK()) gsap.from(rows.querySelectorAll('i'), { scaleX: 0, transformOrigin: 'left', duration: 0.7, stagger: 0.08, ease: 'power3.out' });
  };
  $(el, 'input').addEventListener('input', upd);
  upd();
}

// ---------- 9. harvest now, decrypt later ----------
export function mountHarvest(host) {
  const DATA = [['SMS bir martalik kod', 0.01], ['Bank karta raqami', 4], ['Yozishmalar', 15], ['Soliq / e-faktura hujjati', 10], ['Tibbiy karta', 50], ['Pasport va biometriya', 70], ['Davlat siri', 75]];
  const NOW = 2026;
  const el = h(`<div class="mk-demo mk-harvest">
    <label class="mk-field">Q-Day (kvant kompyuter shifrni ochadigan yil) — faraz: <b data-v>2035</b><input type="range" min="2029" max="2050" value="2035"></label>
    <div class="mk-hv-rows"></div>
    <p class="mk-note">Har chiziq: ma'lumot bugun (${NOW}) yozib olinsa, qancha yil sir qolishi kerak. Qizil qism: Q-Day'dan keyin ham sir bo'lishi kerak, lekin ochilib qoladi. Q-Day yilini hech kim aniq bilmaydi: surgichni suring.</p></div>`);
  host.append(el);
  const rows = $(el, '.mk-hv-rows'), span = 50;
  const upd = () => {
    const q = +$(el, 'input').value;
    $(el, '[data-v]').textContent = q;
    rows.innerHTML = DATA.map(([name, life]) => {
      const end = NOW + life, exposed = end > q, safe = Math.min(life, q - NOW), bad = Math.max(0, end - q);
      return `<div class="mk-hv-row ${exposed ? 'mk-exp' : ''}"><span>${name}</span><div class="mk-hv-bar"><i class="mk-hv-safe" style="width:${(Math.min(safe, span) / span) * 100}%"></i><i class="mk-hv-bad" style="width:${(Math.min(bad, span - Math.min(safe, span)) / span) * 100}%"></i><b class="mk-hv-q" style="left:${((q - NOW) / span) * 100}%"></b></div><em>${exposed ? 'ochiladi' : 'ulguradi'}</em></div>`;
    }).join('');
  };
  $(el, 'input').addEventListener('input', upd);
  upd();
}

// ---------- 10a. lattice: good basis vs bad basis ----------
export function mountLattice(host) {
  const el = h(`<div class="mk-demo mk-lattice">
    <canvas width="560" height="400" aria-label="Panjara va shovqinli nuqta"></canvas>
    <p class="mk-hint">Kulrang nuqtalar: panjara. Qizil nuqta: panjara nuqtasi + kichik shovqin. Vazifa: eng yaqin panjara nuqtasini topish. Yopiq kalit = "yaxshi" (qisqa, to'g'ri burchakka yaqin) vektorlar. Ochiq kalit = xuddi shu panjaraning "yomon" (uzun, qiyshiq) vektorlari.</p>
    <div class="mk-row"><button class="mk-btn" type="button" data-new>Yangi shovqinli nuqta</button><button class="mk-btn mk-btn-good" type="button" data-good>Yaxshi kalit bilan yechish</button><button class="mk-btn mk-btn-warn" type="button" data-bad>Yomon kalit bilan yechish</button></div>
    <p class="mk-lat-out" aria-live="polite"></p></div>`);
  host.append(el);
  const cv = $(el, 'canvas'), ctx = cv.getContext('2d'), out = $(el, '.mk-lat-out');
  const W = 560, H = 400, S = 34;
  const g1 = [1, 0.12], g2 = [0.18, 1]; // good basis (in units)
  const U = [[7, 4], [5, 3]]; // unimodular: det = 1, same lattice
  const b1 = [U[0][0] * g1[0] + U[0][1] * g2[0], U[0][0] * g1[1] + U[0][1] * g2[1]];
  const b2 = [U[1][0] * g1[0] + U[1][1] * g2[0], U[1][0] * g1[1] + U[1][1] * g2[1]];
  const px = (v) => [W / 2 + v[0] * S, H / 2 - v[1] * S];
  let target = null, truth = null;
  const babai = (B1, B2, t) => {
    const det = B1[0] * B2[1] - B2[0] * B1[1];
    const c1 = Math.round((t[0] * B2[1] - B2[0] * t[1]) / det), c2 = Math.round((B1[0] * t[1] - t[0] * B1[1]) / det);
    return [c1 * B1[0] + c2 * B2[0], c1 * B1[1] + c2 * B2[1]];
  };
  function draw(guess, tone) {
    const c = { line: cssVar('--line'), dot: cssVar('--faint'), good: cssVar('--pq'), bad: cssVar('--warn'), t: cssVar('--bad') };
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = c.dot;
    for (let i = -14; i <= 14; i++) for (let j = -10; j <= 10; j++) { const [x, y] = px([i * g1[0] + j * g2[0], i * g1[1] + j * g2[1]]); if (x > -5 && x < W + 5 && y > -5 && y < H + 5) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill(); } }
    const arrow = (v, color) => { const [x0, y0] = px([0, 0]), [x1, y1] = px(v); ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x1, y1, 4, 0, 7); ctx.fill(); };
    arrow(g1, c.good); arrow(g2, c.good); arrow(b1, c.bad); arrow(b2, c.bad);
    if (target) { const [x, y] = px(target); ctx.fillStyle = c.t; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); }
    if (guess) { const [x, y] = px(guess), [tx, ty] = px(target); ctx.strokeStyle = tone; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); }
  }
  const fresh = () => {
    const i = Math.floor(Math.random() * 9) - 4, j = Math.floor(Math.random() * 7) - 3;
    truth = [i * g1[0] + j * g2[0], i * g1[1] + j * g2[1]];
    const ang = Math.random() * 6.283, r = 0.2 + Math.random() * 0.18;
    target = [truth[0] + r * Math.cos(ang), truth[1] + r * Math.sin(ang)];
    draw(); out.textContent = 'Qaysi panjara nuqtasi eng yaqin? Ikkala kalit bilan sinab ko\'ring.';
  };
  const solve = (good) => {
    const g = good ? babai(g1, g2, target) : babai(b1, b2, target);
    const ok = Math.hypot(g[0] - truth[0], g[1] - truth[1]) < 1e-6;
    draw(g, ok ? cssVar('--pq') : cssVar('--bad'));
    out.textContent = ok ? (good ? 'Yaxshi kalit: to\'g\'ri nuqta darhol topildi. Shifrni ochish shunday ishlaydi.' : 'Bu safar omad kuldi. Yana bir necha marta sinang: yomon kalit ko\'pincha adashadi.') : 'Yomon kalit: noto\'g\'ri nuqta. 2 o\'lchamda qo\'lda tuzatsa bo\'ladi, ML-KEM esa 768 o\'lchamda ishlaydi: u yerda kvant kompyuter ham yordam bermaydi.';
  };
  $(el, '[data-new]').addEventListener('click', fresh);
  $(el, '[data-good]').addEventListener('click', () => solve(true));
  $(el, '[data-bad]').addEventListener('click', () => solve(false));
  fresh();
  new MutationObserver(() => draw()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

// ---------- 10b. real ML-KEM-768 in the browser ----------
const hex = (u8, n = 24) => [...u8.slice(0, n)].map((b) => b.toString(16).padStart(2, '0')).join('') + (u8.length > n ? '…' : '');
export function mountKem(host) {
  const el = h(`<div class="mk-demo mk-kem">
    <div class="mk-row"><button class="mk-btn" type="button" data-run>Haqiqiy ML-KEM-768 ni brauzeringizda ishga tushirish</button></div>
    <ol class="mk-kem-steps mk-mono"></ol>
    <p class="mk-badge" hidden aria-live="polite"></p></div>`);
  host.append(el);
  const list = $(el, 'ol'), badge = $(el, '.mk-badge');
  $(el, '[data-run]').addEventListener('click', async () => {
    list.innerHTML = '<li>Kutubxona yuklanmoqda…</li>';
    const { ml_kem768 } = await import('@noble/post-quantum/ml-kem.js');
    const t = () => performance.now();
    let t0 = t(); const ali = ml_kem768.keygen(); const tk = t() - t0;
    t0 = t(); const { cipherText, sharedSecret: sv } = ml_kem768.encapsulate(ali.publicKey); const te = t() - t0;
    t0 = t(); const sa = ml_kem768.decapsulate(cipherText, ali.secretKey); const td = t() - t0;
    const same = sa.length === sv.length && sa.every((x, i) => x === sv[i]);
    const rows = [
      ['1. Ali kalit juftini yaratadi', `ochiq kalit ${ali.publicKey.length} bayt: ${hex(ali.publicKey)}`, tk],
      ['2. Vali ochiq kalit bilan sirni "o\'raydi"', `shifrmatn ${cipherText.length} bayt: ${hex(cipherText)}`, te],
      ['3. Vali qo\'lida umumiy sir', `${sv.length} bayt: ${hex(sv, 32)}`, null],
      ['4. Ali yopiq kaliti bilan ochadi', `${sa.length} bayt: ${hex(sa, 32)}`, td],
    ];
    list.innerHTML = rows.map(([a, b, ms]) => `<li><span>${a}${ms !== null ? ` · ${ms.toFixed(1)} ms` : ''}</span>${b}</li>`).join('');
    badge.hidden = false;
    badge.className = `mk-badge ${same ? 'mk-ok' : 'mk-no'}`;
    badge.textContent = same ? 'Ikkala tomonda bir xil 32 baytlik sir: endi u bilan AES-256 shifrlash boshlanadi. Bu Chrome, Firefox va Safari\'dagi X25519MLKEM768 ning post-kvant yarmi.' : 'Sirlar mos kelmadi (kutilmagan holat).';
    if (motionOK()) gsap.from(list.children, { opacity: 0, y: 8, stagger: 0.12, duration: 0.4 });
  });
}

// ---------- quiz ----------
export function mountQuiz(host, questions, onDone) {
  const el = h(`<div class="mk-demo mk-quiz"><div class="mk-q"></div><div class="mk-row"><span class="mk-dots"></span></div></div>`);
  host.append(el);
  let i = 0, score = 0;
  const q = $(el, '.mk-q'), dots = $(el, '.mk-dots');
  const show = () => {
    if (i >= questions.length) {
      const pct = Math.round((score / questions.length) * 100);
      q.innerHTML = `<p class="mk-q-final">${score} / ${questions.length} · ${pct}%</p><p>${pct >= 80 ? 'Tabriklaymiz: siz kriptografiya bo\'yicha "qahramon" darajasiga yetdingiz. Endi yangiliklarni o\'zingiz baholay olasiz.' : 'Yaxshi boshlanish. Xato qilingan boblarga qaytib, imtihonni qayta topshiring.'}</p><button class="mk-btn" type="button">Qaytadan</button>`;
      q.querySelector('button').addEventListener('click', () => { i = 0; score = 0; show(); });
      onDone?.(pct);
      dots.textContent = '';
      return;
    }
    const [text, answers, right, why] = questions[i];
    q.innerHTML = `<p class="mk-q-text"></p><div class="mk-q-opts"></div><p class="mk-q-why" hidden></p>`;
    q.querySelector('.mk-q-text').textContent = `${i + 1}. ${text}`;
    const opts = q.querySelector('.mk-q-opts');
    answers.forEach((a, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mk-q-opt'; b.textContent = a;
      b.addEventListener('click', () => {
        opts.querySelectorAll('button').forEach((x, j) => { x.disabled = true; if (j === right) x.classList.add('mk-right'); });
        if (k === right) score++; else b.classList.add('mk-wrong');
        const w = q.querySelector('.mk-q-why'); w.textContent = why; w.hidden = false;
        const nx = document.createElement('button'); nx.type = 'button'; nx.className = 'mk-btn'; nx.textContent = i + 1 < questions.length ? 'Keyingi savol' : 'Natija';
        nx.addEventListener('click', () => { i++; show(); });
        w.after(nx); nx.focus();
      });
      opts.append(b);
    });
    dots.textContent = `${i + 1} / ${questions.length}`;
  };
  show();
}
