// 3D "lattice skyline": every scanned host is one column (anonymous), grouped
// by sector. Classical columns leak a stream of particles into the adversary's
// archive ("harvest now, decrypt later"). When the timeline passes Q-Day the
// archive cracks and the classical columns turn red.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';

const PAL = {
  dark: { pq: 0x2ee6c5, 'pq-opt': 0x7cc9ff, tls13: 0xf3b440, legacy: 0xff6a55, broken: 0xff2d55, lattice: 0x3a5a78, plate: 0x0f2236, vault: 0x8a7dff, vaultBroken: 0xff2d55, fog: 0x060b14 },
  light: { pq: 0x0e9f86, 'pq-opt': 0x2f86c9, tls13: 0xc98a12, legacy: 0xd8452f, broken: 0xd0103a, lattice: 0x9db3c8, plate: 0xdfe8f1, vault: 0x5b4ed6, vaultBroken: 0xd0103a, fog: 0xf3f6fa },
};

export function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function mountRadar({ canvas, labels, data, theme = 'dark', motion = true }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: window.innerWidth > 700, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('webgl');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(0, 13, 21);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2.2, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minPolarAngle = 0.55;
  controls.maxPolarAngle = 1.35;
  controls.autoRotate = motion;
  controls.autoRotateSpeed = 0.35;

  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x0a1220, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(6, 14, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7cc9ff, 0.8);
  rim.position.set(-8, 6, -10);
  scene.add(rim);

  let pal = PAL[theme];

  // ---- layout: sectors on a radar ring, the adversary archive in the middle ----
  const sectors = [...data.sectors].sort((a, b) => b.avg_score - a.avg_score);
  const perRow = 4;
  const gap = 0.6;
  const R = 6.6;
  const columns = [];
  const plates = [];
  sectors.forEach((s, si) => {
    const ang = (si / sectors.length) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(ang) * R, cz = Math.sin(ang) * R;
    const rows = Math.ceil(s.points.length / perRow);
    const tx = -Math.sin(ang), tz = Math.cos(ang);
    const nx = Math.cos(ang), nz = Math.sin(ang);
    s.points.forEach((p, i) => {
      const u = ((i % perRow) - (perRow - 1) / 2) * gap;
      const w = (Math.floor(i / perRow) - (rows - 1) / 2) * gap;
      columns.push({ x: cx + tx * u + nx * w, z: cz + tz * u + nz * w, h: 0.35 + (p.s / 100) * 3.4, cls: p.c });
    });
    plates.push({ x: cx, z: cz, ang, w: perRow * gap + 0.45, d: rows * gap + 0.45, lx: Math.cos(ang) * (R + rows * gap * 0.5 + 1.1), lz: Math.sin(ang) * (R + rows * gap * 0.5 + 1.1), sector: s });
  });

  // ---- ground lattice (disc) + radar rings + sweep ----
  const latticeGeo = new THREE.BufferGeometry();
  const lp = [];
  for (let x = -14; x <= 14; x += 0.7) for (let z = -14; z <= 14; z += 0.7) if (x * x + z * z < 196) lp.push(x, -0.02, z);
  latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const latticeMat = new THREE.PointsMaterial({ size: 0.05, color: pal.lattice, transparent: true, opacity: 0.8, depthWrite: false });
  scene.add(new THREE.Points(latticeGeo, latticeMat));

  const ringMat = new THREE.LineBasicMaterial({ color: pal.lattice, transparent: true, opacity: 0.55 });
  for (const r of [3.2, R - 1.6, R + 1.9, 12.5]) {
    const pts = [];
    for (let i = 0; i <= 128; i++) pts.push(new THREE.Vector3(Math.cos((i / 128) * Math.PI * 2) * r, 0, Math.sin((i / 128) * Math.PI * 2) * r));
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }
  const sweepMat = new THREE.MeshBasicMaterial({ color: pal.pq, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false });
  const sweep = new THREE.Mesh(new THREE.CircleGeometry(12.5, 48, 0, Math.PI / 7), sweepMat);
  sweep.rotation.x = -Math.PI / 2;
  sweep.position.y = 0.01;
  scene.add(sweep);

  const plateGeo = new THREE.PlaneGeometry(1, 1);
  const plateMat = new THREE.MeshBasicMaterial({ color: pal.plate, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  plates.forEach((pl) => {
    const m = new THREE.Mesh(plateGeo, plateMat);
    m.rotation.set(-Math.PI / 2, 0, -pl.ang + Math.PI / 2);
    m.scale.set(pl.w, pl.d, 1);
    m.position.set(pl.x, 0, pl.z);
    scene.add(m);
  });

  // ---- columns (one draw call) ----
  const colGeo = new THREE.BoxGeometry(0.44, 1, 0.44);
  colGeo.translate(0, 0.5, 0);
  const colMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15, emissive: 0x000000 });
  const inst = new THREE.InstancedMesh(colGeo, colMat, columns.length);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(inst);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const state = { grow: motion ? 0 : 1, broken: 0, year: 2026, qday: 2033 };

  function paintColumns() {
    columns.forEach((c, i) => {
      const classical = c.cls === 'tls13' || c.cls === 'legacy';
      col.setHex(pal[c.cls]);
      if (classical && state.broken > 0) col.lerp(new THREE.Color(pal.broken), state.broken);
      inst.setColorAt(i, col);
    });
    inst.instanceColor.needsUpdate = true;
  }
  function layoutColumns() {
    columns.forEach((c, i) => {
      const classical = c.cls === 'tls13' || c.cls === 'legacy';
      const sink = classical ? state.broken * 0.55 : 0;
      const h = Math.max(0.02, c.h * state.grow * (1 - sink));
      m4.makeScale(1, h, 1).setPosition(c.x, 0, c.z);
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
  }
  paintColumns();
  layoutColumns();

  // ---- adversary archive ("vault") ----
  const vault = new THREE.Group();
  vault.position.set(0, 6.4, 0);
  const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), new THREE.MeshBasicMaterial({ color: pal.vault, wireframe: true, transparent: true, opacity: 0.7 }));
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 2), new THREE.MeshStandardMaterial({ color: pal.vault, emissive: pal.vault, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0.55 }));
  vault.add(shell, core);
  scene.add(vault);

  // ---- harvest particles: classical column top -> vault ----
  const sources = columns.filter((c) => c.cls === 'tls13' || c.cls === 'legacy');
  const perSource = 5;
  const count = sources.length * perSource;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const seeds = new Float32Array(count).map(() => Math.random());
  const pMat = new THREE.PointsMaterial({ size: 0.09, color: pal.tls13, transparent: true, opacity: 0.9, depthWrite: false, blending: theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), ctrl = new THREE.Vector3(), tmp = new THREE.Vector3();

  function stepParticles(t) {
    for (let i = 0; i < count; i++) {
      const src = sources[Math.floor(i / perSource)];
      let u = (seeds[i] + t * 0.12) % 1;
      if (state.broken > 0.5) u = 1 - u;
      a.set(src.x, src.h * state.grow, src.z);
      b.copy(vault.position);
      ctrl.set(a.x * 0.55, a.y + 4.2, a.z * 0.55);
      tmp.copy(a).multiplyScalar((1 - u) * (1 - u)).addScaledVector(ctrl, 2 * u * (1 - u)).addScaledVector(b, u * u);
      pos[i * 3] = tmp.x;
      pos[i * 3 + 1] = tmp.y;
      pos[i * 3 + 2] = tmp.z;
    }
    pGeo.attributes.position.needsUpdate = true;
  }
  stepParticles(0);

  // ---- labels ----
  const labelEls = plates.map((pl) => {
    const el = document.createElement('div');
    el.className = 'kr-label';
    const pq = pl.sector.pq_key_exchange;
    const b = document.createElement('b');
    b.textContent = pl.sector.label || pl.sector.sector;
    const sp = document.createElement('span');
    sp.textContent = `${pq}/${pl.sector.reachable} PQ`;
    el.append(b, sp);
    labels.appendChild(el);
    return el;
  });
  const v = new THREE.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    plates.forEach((pl, i) => {
      v.set(pl.lx, 0, pl.lz).project(camera);
      const el = labelEls[i];
      el.style.transform = `translate(-50%,0) translate(${(v.x * 0.5 + 0.5) * w}px,${(-v.y * 0.5 + 0.5) * h}px)`;
      el.style.opacity = v.z < 1 ? '1' : '0';
    });
  }

  // ---- loop ----
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = w / h > 1.25 && w > 900;
    const dist = w / h < 1 ? 35 : wide ? 31 : 34;
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    if (wide) camera.setViewOffset(w, h, -w * 0.21, h * 0.09, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.1, w, h);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => {
    resize();
    if (!running) frame(performance.now());
  });
  ro.observe(canvas);
  resize();

  let running = false, raf = 0, visible = true, last = 0;
  const timer = new THREE.Timer();
  timer.connect(document);
  function frame(now) {
    timer.update(now);
    const t = timer.getElapsed();
    controls.update();
    if (motion) stepParticles(t);
    const pulse = 1 + Math.sin(t * 2) * 0.04 * (1 + state.broken * 3);
    vault.scale.setScalar(pulse);
    sweep.rotation.z = -t * 0.6;
    shell.rotation.y = t * 0.2;
    shell.rotation.x = t * 0.1;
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
    gsap.to(state, { grow: 1, duration: 2.2, ease: 'power3.out', delay: 0.2, onUpdate: layoutColumns });
    start();
  } else {
    frame(0);
  }

  function setYear(year, qday) {
    state.year = year;
    state.qday = qday;
    const target = year >= qday ? 1 : 0;
    const apply = () => {
      paintColumns();
      layoutColumns();
      const vc = new THREE.Color(pal.vault).lerp(new THREE.Color(pal.vaultBroken), state.broken);
      shell.material.color.copy(vc);
      core.material.color.copy(vc);
      core.material.emissive.copy(vc);
      core.material.emissiveIntensity = 0.35 + state.broken * 0.9;
      pMat.color.setHex(state.broken > 0.5 ? pal.broken : pal.tls13);
      if (!running) frame(performance.now());
    };
    if (motion) gsap.to(state, { broken: target, duration: 0.9, ease: 'power2.inOut', overwrite: 'auto', onUpdate: apply });
    else {
      state.broken = target;
      apply();
    }
  }

  function setTheme(next) {
    pal = PAL[next];
    latticeMat.color.setHex(pal.lattice);
    plateMat.color.setHex(pal.plate);
    ringMat.color.setHex(pal.lattice);
    sweepMat.color.setHex(pal.pq);
    pMat.blending = next === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
    pMat.needsUpdate = true;
    setYear(state.year, state.qday);
  }

  function dispose() {
    stop();
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('webglcontextlost', onLost);
    controls.dispose();
    gsap.killTweensOf(state);
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    labelEls.forEach((el) => el.remove());
    renderer.renderLists.dispose();
    timer.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return { setYear, setTheme, dispose, classical: sources.length, total: columns.length };
}
