import './maktab.css';
import gsap from 'gsap';
import * as D from './demos.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !params.has('shot');
const root = document.documentElement;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- theme ----------
let theme = localStorage.getItem('kr-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
root.dataset.theme = theme;
let scene = null;
$('[data-theme-toggle]').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = theme;
  localStorage.setItem('kr-theme', theme);
  scene?.setTheme(theme);
});

// ---------- 3D backdrop ----------
const canvas = $('#mk-canvas');
const hasGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
const saveData = navigator.connection?.saveData;
if (hasGL && !saveData) {
  import('./morph.js').then(({ mountMorph }) => {
    try { scene = mountMorph({ canvas, motion: motionOK(), theme }); scene.morph(currentShape); }
    catch { canvas.hidden = true; root.classList.add('mk-no3d'); }
  });
} else { canvas.hidden = true; root.classList.add('mk-no3d'); }

// ---------- chapters: shape, level, progress ----------
const chapters = $$('[data-shape]');
let currentShape = 'lock';
const levelEl = $('#mk-level'), levelName = $('#mk-level-name'), bar = $('#mk-progress i');
const LEVELS = ['Yangi boshlovchi', 'Shogird', 'Kalit egasi', 'Imzo ustasi', 'Egri chiziqchi', 'Kvant kuzatuvchi', 'Panjara quruvchi', 'Qahramon'];
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const s = e.target.dataset.shape;
    currentShape = s;
    scene?.morph(s);
    const lv = +(e.target.dataset.level || 0);
    levelEl.textContent = lv;
    levelName.textContent = LEVELS[lv];
    $$('.mk-toc a').forEach((a) => a.classList.toggle('mk-here', a.hash === `#${e.target.id}`));
  }
}, { rootMargin: '-45% 0px -50% 0px' });
chapters.forEach((c) => io.observe(c));
const onScroll = () => { const m = document.body.scrollHeight - innerHeight; bar.style.transform = `scaleX(${m > 0 ? (scrollY / m).toFixed(4) : 0})`; };
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// ---------- lazy demos ----------
const DEMOS = { caesar: D.mountCaesar, paint: D.mountPaint, factor: D.mountFactor, rsa: D.mountRsa, sign: D.mountSign, curve: D.mountCurve, race: D.mountRace, harvest: D.mountHarvest, lattice: D.mountLattice, kem: D.mountKem };
const demoIO = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    demoIO.unobserve(e.target);
    const f = DEMOS[e.target.dataset.demo];
    if (f) f(e.target);
  }
}, { rootMargin: '400px 0px' });
// the signature demo reuses the RSA key, so the RSA demo must exist first
$$('[data-demo]').forEach((d) => demoIO.observe(d));
const signHost = $('[data-demo="sign"]');
if (signHost) { demoIO.unobserve(signHost); new IntersectionObserver(([e], o) => { if (!e.isIntersecting) return; o.disconnect(); const rsa = $('[data-demo="rsa"]'); if (!rsa.children.length) { demoIO.unobserve(rsa); D.mountRsa(rsa); } D.mountSign(signHost); }, { rootMargin: '400px 0px' }).observe(signHost); }

// ---------- reveal ----------
if (motionOK()) {
  const rv = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { rv.unobserve(e.target); gsap.to(e.target, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }); }
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('.mk-reveal').forEach((el) => { gsap.set(el, { opacity: 0, y: 28 }); rv.observe(el); });
  gsap.from('.mk-hero-copy > *', { opacity: 0, y: 24, duration: 1, stagger: 0.09, ease: 'power3.out', delay: 0.15 });
}

// ---------- status tracker ----------
const STATUS = {
  ok: ['Xavfsiz', 'mk-s-ok'], watch: ['Kuzatuvda', 'mk-s-watch'], legacy: ['Eskiryapti', 'mk-s-legacy'], risk: ['Shubha ostida', 'mk-s-risk'], broken: ['Buzilgan', 'mk-s-broken'],
};
const LEVEL = { rasmiy: ['Rasmiy manba', 'mk-l-off'], matbuot: ['Matbuot', 'mk-l-press'], mish: ['Tasdiqlanmagan', 'mk-l-rumor'] };
const dayMs = 864e5;
const OYLAR = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const fmtDate = (s) => { const [y, mo, d] = s.split('-').map(Number); return `${d}-${OYLAR[mo - 1]} ${y}`; };
const grp = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

fetch('../data/holat.json', { cache: 'no-cache' }).then((r) => r.json()).then((d) => {
  $('#mk-updated').textContent = fmtDate(d.updated);
  // algorithms board
  const board = $('#mk-board');
  board.innerHTML = d.algorithms.map((a) => {
    const [label, cls] = STATUS[a.status];
    return `<article class="mk-alg ${cls}" data-family="${esc(a.family)}">
      <header><h4>${esc(a.name)}</h4><span class="mk-pill">${label}</span></header>
      <p class="mk-alg-use">${esc(a.use)}</p>
      <dl><div><dt>Klassik hujum</dt><dd>${esc(a.classical)}</dd></div><div><dt>Kvant hujum</dt><dd>${esc(a.quantum)}</dd></div></dl>
      <p class="mk-alg-note">${esc(a.note)}</p>
      ${a.sources?.length ? `<p class="mk-src">${a.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join(' · ')}</p>` : ''}
    </article>`;
  }).join('');
  $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const f = b.dataset.filter;
    $$('.mk-alg', board).forEach((c) => { c.hidden = f !== 'all' && c.dataset.family !== f; });
  }));
  // timeline
  const tl = $('#mk-timeline');
  tl.innerHTML = d.events.map((e) => {
    const [lab, cls] = LEVEL[e.level];
    return `<li class="mk-ev ${cls}"><time datetime="${esc(e.date)}">${fmtDate(e.date)}</time>
      <div><p class="mk-ev-meta"><b>${esc(e.actor)}</b><span class="mk-pill">${lab}</span></p><h4>${esc(e.title)}</h4><p>${esc(e.detail)}</p>
      ${e.url ? `<a class="mk-src" href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source || 'Manba')}</a>` : ''}</div></li>`;
  }).join('');
  // deadlines with countdown
  const now = Date.now();
  $('#mk-deadlines').innerHTML = d.deadlines.map((x) => {
    const days = Math.ceil((new Date(`${x.date}T00:00:00`) - now) / dayMs);
    const when = days > 0 ? `${grp(days)} kun qoldi` : 'kuchga kirgan';
    return `<li class="${days <= 0 ? 'mk-past' : days < 400 ? 'mk-soon' : ''}"><b class="mk-cd">${when}</b><time>${fmtDate(x.date)}</time><span>${esc(x.what)}</span><em>${esc(x.who)}</em>${x.url ? `<a class="mk-src" href="${esc(x.url)}" target="_blank" rel="noopener">manba</a>` : ''}</li>`;
  }).join('');
}).catch(() => { $('#mk-board').innerHTML = '<p class="mk-note">Holat ma\'lumotini yuklab bo\'lmadi. Sahifani yangilang.</p>'; });

// ---------- checklists (stored only in this browser) ----------
const CK = 'mk-checks';
const saved = new Set(JSON.parse(localStorage.getItem(CK) || '[]'));
$$('.mk-check input').forEach((c) => {
  c.checked = saved.has(c.id);
  c.addEventListener('change', () => { c.checked ? saved.add(c.id) : saved.delete(c.id); localStorage.setItem(CK, JSON.stringify([...saved])); countChecks(); });
});
function countChecks() { $$('.mk-check').forEach((g) => { const all = $$('input', g), on = all.filter((x) => x.checked).length; const o = $('.mk-check-n', g.closest('.mk-role')); if (o) o.textContent = `${on}/${all.length}`; }); }
countChecks();

// ---------- glossary search ----------
const gq = $('#mk-gq');
gq?.addEventListener('input', () => {
  const q = gq.value.trim().toLowerCase();
  let shown = 0;
  $$('#mk-gloss > div').forEach((row) => { const hit = !q || row.textContent.toLowerCase().includes(q); row.hidden = !hit; shown += hit; });
  $('#mk-gn').textContent = `${shown} ta atama`;
});

// ---------- quiz ----------
const QUIZ = [
  ['Ochiq kalit bilan nima qilinadi?', ['Faqat egasi xabarni o\'qiydi', 'Har kim egasiga shifrlangan xabar yubora oladi yoki uning imzosini tekshiradi', 'Parolni tiklaydi'], 1, 'Ochiq kalit hammaga beriladi: u bilan shifrlash va imzoni tekshirish mumkin. Ochish va imzolash faqat yopiq kalit bilan.'],
  ['RSA xavfsizligi qaysi muammoga tayanadi?', ['Katta sonni tub ko\'paytuvchilarga ajratish', 'Parolni eslab qolish', 'Elliptik egri ustida bo\'lish'], 0, 'n = p × q ni hisoblash oson, n dan p va q ni topish esa katta sonlarda amalda imkonsiz.'],
  ['P-256 va Ed25519 nimaga asoslangan?', ['Panjaralarga', 'Elliptik egri chiziqlarga', 'Xesh funksiyalarga'], 1, 'Ikkalasi ham elliptik egri kriptografiyasi (ECC): xavfsizlik egri ustidagi diskret logarifm muammosiga tayanadi.'],
  ['Katta kvant kompyuter AES-256 ga qanday ta\'sir qiladi?', ['To\'liq buzadi', 'Taxminan 128 bitlik kuch qoladi: xavfsiz', 'Hech qanday ta\'sir yo\'q'], 1, 'Grover algoritmi kalitni qidirishni faqat kvadrat ildiz marta tezlatadi. AES-256 xavfsiz hisoblanadi.'],
  ['"Hozir yig\', keyin och" hujumi nimaga xavfli?', ['Imzolarga', 'Bugun yozib olingan shifrlangan trafikka', 'Faqat parollarga'], 1, 'Hujumchi trafikni bugun saqlab qo\'yadi va kvant kompyuter paydo bo\'lganda ochadi. Shuning uchun kalit almashinuvini hozir post-kvantga o\'tkazish kerak.'],
  ['ML-KEM nima?', ['Yangi xesh', 'NIST standartlashtirgan post-kvant kalit almashinuvi (panjara asosida)', 'Kvant kompyuter turi'], 1, 'ML-KEM (FIPS 203) panjara muammosiga tayanadi. Brauzerlar uni X25519 bilan birga gibrid rejimda ishlatadi.'],
  ['Dekabr 2026 xabarlaridan qaysi biri rasmiy tasdiqlangan?', ['RSA-2048 buzildi', 'AI laboratoriyalari ba\'zi klassik kriptografiyada zaiflik topgani va tafsilot yopiqligi', 'Barcha shifrlash ishlamay qoldi'], 1, 'Rasmiy bayonotlar zaiflik topilganini aytadi, lekin algoritmni nomlamaydi va "darhol xavf yo\'q" deydi. "RSA buzildi" degan rasmiy manba yo\'q.'],
  ['Oddiy foydalanuvchi uchun eng foydali qadam qaysi?', ['Brauzer, telefon va ilovalarni yangilab turish', 'Internetdan voz kechish', 'Parolni har kuni almashtirish'], 0, 'Post-kvant himoya ko\'pincha yangilanish bilan avtomatik keladi: zamonaviy brauzerlar uni allaqachon yoqqan.'],
];
D.mountQuiz($('#mk-quiz'), QUIZ, (pct) => { if (pct >= 80) { levelEl.textContent = 7; levelName.textContent = LEVELS[7]; } });
