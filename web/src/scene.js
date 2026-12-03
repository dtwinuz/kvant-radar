// Hero scene. Every scanned host is one column (anonymous), grouped by sector on a radar ring.
// Classical columns leak encrypted traffic into the adversary's archive, a silo of ciphertext
// blocks that grows while you watch ("harvest now, decrypt later"). Past Q-Day the silo bursts
// and the harvested blocks spill as plaintext. The ground is a lattice: under post-quantum
// columns it shivers with noise (LWE hides the secret in noise) and it ripples under the cursor.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';

const PAL = { pq: 0x2ee6c5, 'pq-opt': 0x7cc9ff, tls13: 0xf3b440, legacy: 0xff6a55, broken: 0xff2d55, lattice: 0x35587a, plate: 0x0f2236, archive: 0x8fa6c4 };
const LEAKS = ['parol', 'e-faktura', 'karta raqami', 'pasport', 'shartnoma', 'SMS kod', 'tibbiy karta', "bank ko'chirmasi"];
const isClassical = (c) => c === 'tls13' || c === 'legacy';

export function mountRadar({ canvas, labels, data, motion = true }) {
  const small = window.innerWidth < 700;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('webgl');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0, 0);

  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(0, 13, 21);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2.4, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.35;
  controls.autoRotate = motion;
  controls.autoRotateSpeed = 0.3;

  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x0a1220, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(6, 14, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7cc9ff, 0.8);
  rim.position.set(-8, 6, -10);
  scene.add(rim);

  // ---- layout: sectors on a radar ring ----
  const sectors = [...data.sectors].sort((a, b) => b.avg_score - a.avg_score);
  const perRow = 4, gap = 0.6, R = 6.6;
  const columns = [];
  const plates = [];
  sectors.forEach((s, si) => {
    const ang = (si / sectors.length) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(ang) * R, cz = Math.sin(ang) * R;
    const rows = Math.ceil(s.points.length / perRow);
    const tx = -Math.sin(ang), tz = Math.cos(ang), nx = Math.cos(ang), nz = Math.sin(ang);
    s.points.forEach((p, i) => {
      const u = ((i % perRow) - (perRow - 1) / 2) * gap;
      const w = (Math.floor(i / perRow) - (rows - 1) / 2) * gap;
      const x = cx + tx * u + nx * w, z = cz + tz * u + nz * w;
      columns.push({ x, z, az: Math.atan2(z, x), h: 0.35 + (p.s / 100) * 3.4, cls: p.c });
    });
    const lr = R + rows * gap * 0.5 + 1.1;
    plates.push({ x: cx, z: cz, ang, az: Math.atan2(cz, cx), w: perRow * gap + 0.45, d: rows * gap + 0.45, lx: Math.cos(ang) * lr, lz: Math.sin(ang) * lr, sector: s });
  });

  // ---- lattice ground (shader points) ----
  const pqCols = columns.filter((c) => !isClassical(c.cls));
  const lp = [], seeds = [], pqN = [];
  for (let x = -14; x <= 14; x += 0.5) {
    for (let z = -14; z <= 14; z += 0.5) {
      if (x * x + z * z > 196) continue;
      let m = 0;
      for (const c of pqCols) m = Math.max(m, Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / 0.9));
      lp.push(x, -0.02, z);
      seeds.push(Math.random());
      pqN.push(m);
    }
  }
  const latticeGeo = new THREE.BufferGeometry();
  latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  latticeGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  latticeGeo.setAttribute('aPq', new THREE.Float32BufferAttribute(pqN, 1));
  const latticeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector3(99, 0, 99) },
      uHover: { value: 0 },
      uProj: { value: 500 },
      uBreak: { value: 0 },
      uBase: { value: new THREE.Color(PAL.lattice) },
      uPq: { value: new THREE.Color(PAL.pq) },
      uBroken: { value: new THREE.Color(PAL.broken) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aPq;
      uniform float uTime, uHover, uProj;
      uniform vec3 uPointer;
      varying float vPq;
      varying float vGlow;
      void main() {
        vec3 p = position;
        float n = sin(uTime * 1.7 + aSeed * 40.0);
        float m = cos(uTime * 1.3 + aSeed * 27.0);
        p.xz += vec2(n, m) * 0.12 * aPq;
        float d = distance(p.xz, uPointer.xz);
        float ring = sin(d * 2.6 - uTime * 3.4) * exp(-d * 0.36) * uHover;
        p.y += ring * 0.24 + aPq * abs(n) * 0.05;
        vGlow = max(ring, 0.0) + exp(-d * 0.9) * uHover * 0.7;
        vPq = aPq;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 0.055 * (1.0 + vGlow * 1.6 + aPq * 0.7) * uProj / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase, uPq, uBroken;
      uniform float uBreak;
      varying float vPq;
      varying float vGlow;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;
        vec3 col = mix(uBase, uPq, clamp(vPq * 1.2, 0.0, 1.0));
        col = mix(col, uBroken, uBreak * (1.0 - vPq) * 0.6);
        col += vGlow * 0.5;
        float a = smoothstep(0.5, 0.08, r) * (0.55 + vPq * 0.4 + vGlow * 0.5);
        gl_FragColor = vec4(col, a);
      }`,
  });
  world.add(new THREE.Points(latticeGeo, latticeMat));

  const ringMat = new THREE.LineBasicMaterial({ color: PAL.lattice, transparent: true, opacity: 0.55 });
  for (const r of [3.2, R - 1.6, R + 1.9, 12.5]) {
    const pts = [];
    for (let i = 0; i <= 128; i++) pts.push(new THREE.Vector3(Math.cos((i / 128) * Math.PI * 2) * r, 0, Math.sin((i / 128) * Math.PI * 2) * r));
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }
  const SWEEP = Math.PI / 7;
  const sweepMat = new THREE.MeshBasicMaterial({ color: PAL.pq, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  const sweep = new THREE.Mesh(new THREE.CircleGeometry(12.5, 48, 0, SWEEP), sweepMat);
  sweep.rotation.x = -Math.PI / 2;
  sweep.position.y = 0.01;
  world.add(sweep);

  const plateGeo = new THREE.PlaneGeometry(1, 1);
  const plateMat = new THREE.MeshBasicMaterial({ color: PAL.plate, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  plates.forEach((pl) => {
    const m = new THREE.Mesh(plateGeo, plateMat);
    m.rotation.set(-Math.PI / 2, 0, -pl.ang + Math.PI / 2);
    m.scale.set(pl.w, pl.d, 1);
    m.position.set(pl.x, 0, pl.z);
    world.add(m);
  });

  // ---- columns (one draw call); the radar beam lights each column as it passes ----
  const colGeo = new THREE.BoxGeometry(0.44, 1, 0.44);
  colGeo.translate(0, 0.5, 0);
  const colMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
  const inst = new THREE.InstancedMesh(colGeo, colMat, columns.length);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.add(inst);
  const m4 = new THREE.Matrix4();
  const cA = new THREE.Color(), cB = new THREE.Color(PAL.broken), cW = new THREE.Color(0xffffff);
  const state = { grow: motion ? 0 : 1, broken: 0, year: 2026, qday: 2033, lead: 0 };
  const TAU = Math.PI * 2;
  const since = (az) => (((state.lead - az) % TAU) + TAU) % TAU;

  function paintColumns() {
    columns.forEach((c, i) => {
      cA.setHex(PAL[c.cls]);
      if (isClassical(c.cls) && state.broken > 0) cA.lerp(cB, state.broken);
      if (motion) cA.lerp(cW, Math.exp(-since(c.az) * 4) * 0.55);
      inst.setColorAt(i, cA);
    });
    inst.instanceColor.needsUpdate = true;
  }
  function layoutColumns() {
    columns.forEach((c, i) => {
      const sink = isClassical(c.cls) ? state.broken * 0.55 : 0;
      m4.makeScale(1, Math.max(0.02, c.h * state.grow * (1 - sink)), 1).setPosition(c.x, 0, c.z);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
  }
  paintColumns();
  layoutColumns();

  // ---- the adversary's archive: a silo of harvested ciphertext blocks ----
  const PER_LAYER = 12, LAYERS = 14, ARCH = PER_LAYER * LAYERS, STEP = 0.34;
  const archGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  const archMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.45, emissive: PAL.broken, emissiveIntensity: 0 });
  const arch = new THREE.InstancedMesh(archGeo, archMat, ARCH);
  arch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  world.add(arch);
  const home = [], burst = [], spin = [], born = new Float32Array(ARCH), tint = [];
  for (let i = 0; i < ARCH; i++) {
    const layer = Math.floor(i / PER_LAYER), k = i % PER_LAYER;
    const a = (k / PER_LAYER) * TAU + layer * 0.26;
    const hx = Math.cos(a) * 0.78, hz = Math.sin(a) * 0.78, hy = 0.3 + layer * STEP;
    home.push(new THREE.Vector3(hx, hy, hz));
    const out = new THREE.Vector3(hx, 0.4 + Math.random() * 1.2, hz).normalize().multiplyScalar(4 + Math.random() * 6);
    burst.push(out);
    spin.push(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    tint.push(PAL.tls13);
  }
  let stored = motion ? 36 : Math.round(ARCH * 0.7);
  for (let i = 0; i < stored; i++) born[i] = -10;
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), eul = new THREE.Euler();
  const ease = (x) => 1 - (1 - x) ** 3;
  function layoutArchive(t) {
    const e = ease(state.broken);
    for (let i = 0; i < ARCH; i++) {
      const s = i < Math.floor(stored) ? Math.min(1, (t - born[i]) / 0.35) : 0;
      pv.copy(home[i]).addScaledVector(burst[i], e);
      pv.y -= e * e * 1.4;
      eul.set(spin[i].x * e, spin[i].y * e, spin[i].z * e);
      q.setFromEuler(eul);
      sc.setScalar(ease(Math.max(0, s)));
      m4.compose(pv, q, sc);
      arch.setMatrixAt(i, m4);
      cA.setHex(tint[i]).lerp(cB, state.broken);
      arch.setColorAt(i, cA);
    }
    arch.instanceMatrix.needsUpdate = true;
    arch.instanceColor.needsUpdate = true;
    archMat.emissiveIntensity = state.broken * 0.8;
  }
  const siloTop = () => 0.3 + Math.min(LAYERS, Math.floor(stored / PER_LAYER) + 1) * STEP + 0.4;

  // ---- harvest particles: classical column top -> silo top ----
  const sources = columns.filter((c) => isClassical(c.cls));
  const perSource = small ? 3 : 5;
  const count = sources.length * perSource;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pSeed = new Float32Array(count).map(() => Math.random());
  const prevU = new Float32Array(count);
  const pMat = new THREE.PointsMaterial({ size: 0.09, color: PAL.tls13, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  world.add(new THREE.Points(pGeo, pMat));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ctrl = new THREE.Vector3(), tmp = new THREE.Vector3();

  function stepParticles(t) {
    b.set(0, siloTop(), 0);
    for (let i = 0; i < count; i++) {
      const src = sources[Math.floor(i / perSource)];
      let u = (pSeed[i] + t * 0.12) % 1;
      if (state.broken < 0.5 && u < prevU[i] && stored < ARCH) {
        const n = Math.floor(stored);
        stored += 0.18;
        if (Math.floor(stored) > n && n < ARCH) {
          born[n] = t;
          tint[n] = PAL[src.cls];
        }
      }
      prevU[i] = u;
      if (state.broken > 0.5) u = 1 - u;
      a.set(src.x, src.h * state.grow, src.z);
      ctrl.set(a.x * 0.5, a.y + 4.2, a.z * 0.5);
      tmp.copy(a).multiplyScalar((1 - u) * (1 - u)).addScaledVector(ctrl, 2 * u * (1 - u)).addScaledVector(b, u * u);
      pos[i * 3] = tmp.x;
      pos[i * 3 + 1] = tmp.y;
      pos[i * 3 + 2] = tmp.z;
    }
    pGeo.attributes.position.needsUpdate = true;
  }
  stepParticles(0);

  // ---- labels (sector names + leaked plaintext after Q-Day) ----
  const labelEls = plates.map((pl) => {
    const el = document.createElement('div');
    el.className = 'kr-label';
    const nb = document.createElement('b');
    nb.textContent = pl.sector.label || pl.sector.sector;
    const sp = document.createElement('span');
    sp.textContent = `${pl.sector.pq_key_exchange}/${pl.sector.reachable} PQ`;
    el.append(nb, sp);
    labels.appendChild(el);
    return el;
  });
  const leaks = LEAKS.map((text, i) => {
    const el = document.createElement('div');
    el.className = 'kr-leak';
    el.textContent = text;
    labels.appendChild(el);
    return { el, idx: (i * 37 + 11) % ARCH };
  });
  const v = new THREE.Vector3();
  let cw = 0, ch = 0;
  const toScreen = (el, vec) => {
    vec.applyMatrix4(world.matrixWorld).project(camera);
    el.style.transform = `translate(-50%,0) translate(${((vec.x * 0.5 + 0.5) * cw).toFixed(1)}px,${((-vec.y * 0.5 + 0.5) * ch).toFixed(1)}px)`;
    return vec.z < 1;
  };
  function placeLabels() {
    plates.forEach((pl, i) => {
      const el = labelEls[i];
      el.style.opacity = toScreen(el, v.set(pl.lx, 0, pl.lz)) ? '1' : '0';
      if (motion) el.classList.toggle('kr-hot', since(pl.az) < 0.9);
    });
    const show = state.broken > 0.55;
    leaks.forEach((l, i) => {
      const on = show && l.idx < stored;
      l.el.classList.toggle('kr-on', on);
      if (!on) return;
      arch.getMatrixAt(l.idx, m4);
      v.setFromMatrixPosition(m4);
      v.y += 0.4 + (i % 3) * 0.25;
      toScreen(l.el, v);
    });
  }

  // ---- pointer: lattice ripple + gentle parallax ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ground = new THREE.Plane();
  const hit = new THREE.Vector3();
  const look = { x: 0, y: 0, tx: 0, ty: 0, hover: 0, th: 0 };
  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) {
      look.th = 0;
      return;
    }
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (e.pointerType === 'mouse') {
      look.tx = ndc.x;
      look.ty = ndc.y;
    }
    ray.setFromCamera(ndc, camera);
    ground.set(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(world.matrixWorld);
    if (ray.ray.intersectPlane(ground, hit)) {
      world.worldToLocal(hit);
      if (hit.lengthSq() < 15 * 15) {
        latticeMat.uniforms.uPointer.value.copy(hit);
        look.th = 1;
        return;
      }
    }
    look.th = 0;
  }
  const onLeave = () => (look.th = 0, (look.tx = 0), (look.ty = 0));
  if (motion) {
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    document.addEventListener('pointerleave', onLeave);
  }

  // ---- loop ----
  function resize() {
    cw = canvas.clientWidth;
    ch = canvas.clientHeight;
    if (!cw || !ch) return;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    const wide = cw / ch > 1.25 && cw > 900;
    const dist = cw / ch < 1 ? 36 : wide ? 32 : 34;
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    if (wide) camera.setViewOffset(cw, ch, -cw * 0.2, ch * 0.13, cw, ch);
    else camera.setViewOffset(cw, ch, 0, ch * 0.08, cw, ch);
    camera.updateProjectionMatrix();
    latticeMat.uniforms.uProj.value = (ch * renderer.getPixelRatio()) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  }
  const ro = new ResizeObserver(() => {
    resize();
    if (!running) frame(performance.now());
  });
  ro.observe(canvas);
  resize();

  let running = false, raf = 0, visible = true, last = 0, prevT = 0;
  const timer = new THREE.Timer();
  timer.connect(document);
  function frame(now) {
    timer.update(now);
    const t = timer.getElapsed();
    const dt = Math.min(0.1, t - prevT);
    prevT = t;
    const k = 1 - Math.exp(-dt * 2.6);
    look.x += (look.tx - look.x) * k;
    look.y += (look.ty - look.y) * k;
    look.hover += (look.th - look.hover) * (1 - Math.exp(-dt * 4));
    world.rotation.y = look.x * 0.22;
    world.rotation.x = -look.y * 0.05;
    controls.update();
    state.lead = motion ? (t * 0.6) % TAU : 0;
    sweep.rotation.z = -state.lead;
    latticeMat.uniforms.uTime.value = motion ? t : 0;
    latticeMat.uniforms.uHover.value = look.hover;
    latticeMat.uniforms.uBreak.value = state.broken;
    if (motion) stepParticles(t);
    paintColumns();
    layoutArchive(t);
    renderer.render(scene, camera);
    placeLabels();
    last = now;
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / 45) return;
    frame(now);
  }
  function start() {
    if (running || !motion || !visible || document.hidden) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    visible ? start() : stop();
  });
  io.observe(canvas);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  const onLost = (e) => {
    e.preventDefault();
    stop();
    canvas.dispatchEvent(new CustomEvent('kr-lost', { bubbles: true }));
  };
  canvas.addEventListener('webglcontextlost', onLost);
  controls.addEventListener('start', () => (controls.autoRotate = false));

  if (motion) {
    gsap.to(state, { grow: 1, duration: 2.4, ease: 'power3.out', delay: 0.2, onUpdate: layoutColumns });
    start();
  } else {
    frame(0);
  }

  function setYear(year, qday) {
    state.year = year;
    state.qday = qday;
    const target = year >= qday ? 1 : 0;
    const apply = () => {
      layoutColumns();
      pMat.color.setHex(state.broken > 0.5 ? PAL.broken : PAL.tls13);
      if (!running) frame(performance.now());
    };
    if (motion) gsap.to(state, { broken: target, duration: target ? 1.8 : 1.4, ease: target ? 'power3.out' : 'power2.inOut', overwrite: 'auto', onUpdate: apply });
    else {
      state.broken = target;
      apply();
    }
  }

  function dispose() {
    stop();
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('pointerdown', onPointer);
    document.removeEventListener('pointerleave', onLeave);
    canvas.removeEventListener('webglcontextlost', onLost);
    controls.dispose();
    gsap.killTweensOf(state);
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    labelEls.forEach((el) => el.remove());
    leaks.forEach((l) => l.el.remove());
    renderer.renderLists.dispose();
    timer.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setYear, dispose, classical: sources.length, total: columns.length };
}
