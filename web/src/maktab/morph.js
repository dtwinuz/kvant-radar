// Background scene for /maktab/: one particle cloud that re-forms into the idea of each chapter.
// padlock -> two primes -> their product -> elliptic curve -> Bloch sphere -> noisy lattice -> globe.
// One Points object, two position buffers (from/to) and a shader mix, so a chapter change is one tween.
import * as THREE from 'three';
import gsap from 'gsap';

const TAU = Math.PI * 2;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// every builder fills n xyz triples into out
const SHAPES = {
  lock(out, n, r) {
    for (let i = 0; i < n; i++) {
      let x, y, z;
      if (i < n * 0.34) { // shackle: half torus with two legs
        const a = Math.PI * r(), b = TAU * r(), R = 1.55, t = 0.32;
        x = (R + t * Math.cos(b)) * Math.cos(a); y = 1.1 + (R + t * Math.cos(b)) * Math.sin(a); z = t * Math.sin(b);
        if (r() < 0.3) { x = (r() < 0.5 ? -1 : 1) * (R + t * Math.cos(b)); y = 1.1 - r() * 0.6; z = t * Math.sin(b); }
      } else { // body: box surface with a keyhole
        const f = Math.floor(r() * 6), u = r() * 2 - 1, v = r() * 2 - 1, W = 2.3, H = 1.75, D = 0.75;
        [x, y, z] = [[W, u * H, v * D], [-W, u * H, v * D], [u * W, H, v * D], [u * W, -H, v * D], [u * W, v * H, D], [u * W, v * H, -D]][f];
        y -= 0.8;
        if (Math.abs(z) === D && Math.hypot(x, y + 0.55) < 0.38) z *= 0.2;
      }
      out.set([x, y, z], i * 3);
    }
  },
  primes(out, n, r) {
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0, R = left ? 1.45 : 1.15;
      const u = r() * 2 - 1, a = TAU * r(), s = Math.sqrt(1 - u * u), k = Math.cbrt(0.75 + r() * 0.25) * R;
      out.set([(left ? -2.3 : 2.4) + k * s * Math.cos(a), k * u + (left ? 0.15 : -0.1), k * s * Math.sin(a)], i * 3);
    }
  },
  product(out, n, r) { // one sphere with seams: the two primes are hidden inside it
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = TAU * r(), s = Math.sqrt(1 - u * u);
      const band = Math.abs(Math.sin(a * 6) * s) < 0.05 ? 1.06 : 1;
      const R = 2.6 * band * (i % 9 === 0 ? 0.6 + r() * 0.35 : 1);
      out.set([R * s * Math.cos(a), R * u, R * s * Math.sin(a)], i * 3);
    }
  },
  curve(out, n, r) { // y^2 = x^3 - 2x + 2 as a tube, plus a floor of its points over a finite field
    const pts = [];
    for (let x = -1.77; x <= 2.3; x += 0.004) {
      const y2 = x * x * x - 2 * x + 2;
      if (y2 >= 0) { const y = Math.sqrt(y2); pts.push([x, y], [x, -y]); }
    }
    const P = 53, field = [];
    for (let x = 0; x < P; x++) for (let y = 0; y < P; y++) if ((((y * y - (x * x * x - 2 * x + 2)) % P) + P) % P === 0) field.push([x, y]);
    for (let i = 0; i < n; i++) {
      if (i < n * 0.72) {
        const [x, y] = pts[Math.floor(r() * pts.length)], a = TAU * r(), t = 0.07 * Math.sqrt(r());
        out.set([x * 1.35 + t * Math.cos(a), y * 0.75 + t * Math.sin(a), t * Math.sin(a * 2) * 0.6], i * 3);
      } else {
        const [fx, fy] = field[i % field.length];
        out.set([(fx / P - 0.5) * 7, -2.9 + (r() - 0.5) * 0.05, (fy / P - 0.5) * 5], i * 3);
      }
    }
  },
  bloch(out, n, r) { // qubit sphere: meridians, latitudes, axis, state vector
    for (let i = 0; i < n; i++) {
      const k = r(), R = 2.4;
      let x, y, z;
      if (k < 0.5) { const m = Math.floor(r() * 8) / 8 * Math.PI, t = TAU * r(); x = R * Math.sin(t) * Math.cos(m); y = R * Math.cos(t); z = R * Math.sin(t) * Math.sin(m); }
      else if (k < 0.8) { const l = (Math.floor(r() * 5) - 2) / 3, t = TAU * r(), q = R * Math.sqrt(1 - l * l); x = q * Math.cos(t); y = R * l; z = q * Math.sin(t); }
      else if (k < 0.88) { x = 0; y = (r() * 2 - 1) * R * 1.25; z = 0; }
      else { const t = r(); x = t * R * 0.62; y = t * R * 0.62; z = t * R * 0.48; }
      out.set([x + (r() - 0.5) * 0.03, y + (r() - 0.5) * 0.03, z + (r() - 0.5) * 0.03], i * 3);
    }
  },
  lattice(out, n, r) { // a skewed 3D lattice, every point pushed off by noise (LWE)
    const g = 9, s = 0.5, e = 0.15;
    for (let i = 0; i < n; i++) {
      const a = Math.floor(r() * g), b = Math.floor(r() * g), c = Math.floor(r() * 5);
      out.set([(a - (g - 1) / 2) * s + (b - 4) * 0.18 + (r() - 0.5) * e, (c - 2) * s + (r() - 0.5) * e, (b - (g - 1) / 2) * s + (r() - 0.5) * e], i * 3);
    }
  },
  globe(out, n, r) {
    for (let i = 0; i < n; i++) {
      if (r() < 0.82) {
        const y = 1 - (i / n) * 2, rad = Math.sqrt(1 - y * y), t = i * 2.399963;
        out.set([2.5 * rad * Math.cos(t), 2.5 * y, 2.5 * rad * Math.sin(t)], i * 3);
      } else { // orbit rings: traffic around the planet
        const ring = Math.floor(r() * 3), t = TAU * r(), R = 3.1 + ring * 0.35, tilt = [0.3, -0.5, 1.1][ring];
        out.set([R * Math.cos(t), R * Math.sin(t) * Math.sin(tilt), R * Math.sin(t) * Math.cos(tilt)], i * 3);
      }
    }
  },
};

export const SHAPE_NAMES = Object.keys(SHAPES);

const COLORS = {
  lock: [0x2ee6c5, 0x7cc9ff], primes: [0xf3b440, 0x9d92ff], product: [0xf3b440, 0xff6a55],
  curve: [0x7cc9ff, 0x9d92ff], bloch: [0x9d92ff, 0xff6a55], lattice: [0x2ee6c5, 0x7cc9ff], globe: [0x7cc9ff, 0x2ee6c5],
};

export function mountMorph({ canvas, motion = true, theme = 'dark' }) {
  const small = innerWidth < 760 || matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) { renderer.dispose(); throw new Error('webgl'); }
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.25 : 1.6));
  renderer.setClearColor(0, 0);
  renderer.debug.checkShaderErrors = false;

  const N = small ? 7000 : (navigator.hardwareConcurrency || 4) >= 8 ? 15000 : 10000;
  const targets = {};
  SHAPE_NAMES.forEach((name, i) => {
    targets[name] = new Float32Array(N * 3);
    SHAPES[name](targets[name], N, rng(7 + i * 101));
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0.4, 11);
  const group = new THREE.Group();
  scene.add(group);

  const geo = new THREE.BufferGeometry();
  const from = new THREE.BufferAttribute(new Float32Array(targets.lock), 3);
  const to = new THREE.BufferAttribute(new Float32Array(targets.lock), 3);
  const seed = new Float32Array(N);
  const rr = rng(99);
  for (let i = 0; i < N; i++) seed[i] = rr();
  geo.setAttribute('position', from);
  geo.setAttribute('aTo', to);
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);

  const uni = {
    uMix: { value: 1 }, uTime: { value: 0 }, uSize: { value: (small ? 26 : 24) * renderer.getPixelRatio() },
    uA: { value: new THREE.Color(COLORS.lock[0]) }, uB: { value: new THREE.Color(COLORS.lock[1]) },
    uA2: { value: new THREE.Color(COLORS.lock[0]) }, uB2: { value: new THREE.Color(COLORS.lock[1]) },
    uAlpha: { value: 0.9 }, uLight: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 aTo; attribute float aSeed;
      uniform float uMix, uTime, uSize;
      varying float vSeed; varying float vDepth;
      void main() {
        float d = clamp(uMix * 1.35 - aSeed * 0.35, 0.0, 1.0);
        d = d * d * (3.0 - 2.0 * d);
        vec3 p = mix(position, aTo, d);
        float swirl = sin(d * 3.14159) * (0.6 + aSeed);
        p += vec3(sin(aSeed * 40.0), cos(aSeed * 31.0), sin(aSeed * 17.0)) * swirl * 0.55;
        p += 0.035 * vec3(sin(uTime * 0.9 + aSeed * 60.0), cos(uTime * 0.7 + aSeed * 45.0), sin(uTime * 0.8 + aSeed * 30.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.45 + aSeed * 0.8) / -mv.z;
        vSeed = aSeed; vDepth = clamp((-mv.z - 7.0) / 8.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uA, uB, uA2, uB2; uniform float uMix, uAlpha, uLight;
      varying float vSeed; varying float vDepth;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float r = length(c);
        if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r);
        vec3 col = mix(mix(uA, uB, vSeed), mix(uA2, uB2, vSeed), clamp(uMix, 0.0, 1.0));
        col = mix(col, col * 0.6, uLight);
        gl_FragColor = vec4(col, a * uAlpha * (1.0 - vDepth * 0.55));
      }`,
  });
  group.add(new THREE.Points(geo, mat));

  let raf = 0, visible = true, last = 0, idleFrames = 0;
  const wake = () => { idleFrames = 0; if (!raf && visible) raf = requestAnimationFrame(frame); };

  let current = 'lock', tween = null;
  function morph(name) {
    if (!targets[name] || name === current) return;
    // freeze the cloud where it is now, then aim it at the new shape
    const m = uni.uMix.value, f = from.array, t = to.array;
    if (m < 1) {
      for (let i = 0; i < N; i++) {
        let d = Math.min(1, Math.max(0, m * 1.35 - seed[i] * 0.35)); d = d * d * (3 - 2 * d);
        for (let k = 0; k < 3; k++) f[i * 3 + k] += (t[i * 3 + k] - f[i * 3 + k]) * d;
      }
    } else f.set(t);
    from.needsUpdate = true;
    t.set(targets[name]);
    to.needsUpdate = true;
    uni.uA.value.copy(uni.uA2.value); uni.uB.value.copy(uni.uB2.value);
    uni.uA2.value.setHex(COLORS[name][0]); uni.uB2.value.setHex(COLORS[name][1]);
    current = name;
    tween?.kill();
    if (motion) {
      uni.uMix.value = 0; tween = gsap.to(uni.uMix, { value: 1, duration: 2.1, ease: 'power2.inOut' });
      gsap.fromTo(group.scale, { x: 0.82, y: 0.82, z: 0.82 }, { x: 1, y: 1, z: 1, duration: 2.1, ease: 'elastic.out(1, 0.6)', overwrite: true });
    }
    else uni.uMix.value = 1;
    wake();
  }

  function setTheme(th) {
    const light = th === 'light';
    mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    uni.uLight.value = light ? 1 : 0;
    uni.uAlpha.value = light ? 0.7 : 0.9;
    mat.needsUpdate = true;
    wake();
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // on wide screens keep the shape in the right half, beside the text column
    if (w > 980) camera.setViewOffset(w, h, -w * 0.22, 0, w, h); else camera.clearViewOffset();
    camera.position.z = w / h < 0.8 ? 16 : 11;
    camera.updateProjectionMatrix();
    wake();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const pointer = { x: 0, y: 0 };
  const onMove = (e) => { if (e.pointerType !== 'mouse') return; pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; wake(); };
  addEventListener('pointermove', onMove, { passive: true });

  const timer = new THREE.Timer();
  function frame(now) {
    raf = 0;
    if (!visible) return;
    if (motion && now - last < 30) { raf = requestAnimationFrame(frame); return; } // ~30 fps is plenty for a backdrop
    last = now;
    timer.update(now);
    const t = timer.getElapsed();
    uni.uTime.value = motion ? t : 0;
    // scroll drives the turn so the shape visibly travels with the reader
    const sc = motion ? scrollY / Math.max(1, innerHeight) : 0;
    const spin = motion ? t * 0.07 + sc * 0.55 : 0.5;
    group.rotation.y += (spin + pointer.x * 0.6 - group.rotation.y) * (motion ? 0.08 : 1);
    group.rotation.x += (pointer.y * 0.25 + 0.08 + Math.sin(sc * 0.9) * 0.18 - group.rotation.x) * (motion ? 0.08 : 1);
    group.rotation.z = motion ? Math.sin(sc * 0.45) * 0.12 : 0;
    renderer.render(scene, camera);
    if (motion || ++idleFrames < 3) raf = requestAnimationFrame(frame);
  }

  const onVis = () => { visible = !document.hidden; wake(); };
  document.addEventListener('visibilitychange', onVis);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); canvas.hidden = true; });

  setTheme(theme);
  resize();
  requestAnimationFrame(() => canvas.classList.add('mk-ready'));

  return {
    morph, setTheme,
    get shape() { return current; },
    dispose() {
      cancelAnimationFrame(raf); tween?.kill(); ro.disconnect();
      removeEventListener('pointermove', onMove); document.removeEventListener('visibilitychange', onVis);
      geo.dispose(); mat.dispose(); renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
