/* Globe 3D : pays d'origine des membres reliés à Kalouga */
import * as THREE from './vendor/three.module.min.js';

const DEG = Math.PI / 180;
function vec(lat, lon, r = 1) {
  const phi = (90 - lat) * DEG, th = (lon + 180) * DEG;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

export function createGlobe(box, land, kaluga) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  box.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0, 3.6);
  const world = new THREE.Group();
  scene.add(world);

  // sphère
  world.add(new THREE.Mesh(new THREE.SphereGeometry(0.995, 64, 64), new THREE.MeshBasicMaterial({ color: 0x0b3346, transparent: true, opacity: 0.92 })));
  // halo atmosphérique
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.18, 64, 64), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vN; void main(){ float i = pow(0.72 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.36,0.75,0.88,1.0) * i; }',
  }));
  scene.add(glow);

  // continents en points
  const lp = new Float32Array(land.length * 3);
  land.forEach(([la, lo], i) => { const v = vec(la, lo, 1.002); lp.set([v.x, v.y, v.z], i * 3); });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  world.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0x5cc0e0, size: 0.016, transparent: true, opacity: 0.75 })));

  // Kalouga
  const kv = vec(kaluga.lat, kaluga.lon, 1.01);
  const kDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 16), new THREE.MeshBasicMaterial({ color: 0xf2b632 }));
  kDot.position.copy(kv); world.add(kDot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.04, 0.05, 40), new THREE.MeshBasicMaterial({ color: 0xf2b632, transparent: true, side: THREE.DoubleSide }));
  ring.position.copy(kv); ring.lookAt(kv.clone().multiplyScalar(2)); world.add(ring);

  const dyn = new THREE.Group(); world.add(dyn);
  let travellers = [];

  function setPoints(list, ambient = []) {
    dyn.clear(); travellers = [];
    const real = new Set(list.map(p => p.lat + ',' + p.lon));
    const all = [...list.map(p => ({ ...p, real: true })), ...ambient.filter(p => !real.has(p.lat + ',' + p.lon)).map(p => ({ ...p, n: 0, real: false }))];
    all.forEach((p, i) => {
      const v = vec(p.lat, p.lon, 1.01);
      const size = p.real ? 0.02 + Math.min(p.n, 20) * 0.003 : 0.014;
      const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 12), new THREE.MeshBasicMaterial({ color: p.real ? 0xe2603f : 0x9fd3e6 }));
      m.position.copy(v); dyn.add(m);
      if (p.lat === kaluga.lat && p.lon === kaluga.lon) return;
      const dist = v.distanceTo(kv);
      if (dist < 0.02) return;
      const mid = v.clone().add(kv).multiplyScalar(0.5).normalize().multiplyScalar(1 + dist * 0.45);
      const curve = new THREE.QuadraticBezierCurve3(v, mid, kv);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(64));
      const line = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: p.real ? 0xf2b632 : 0x9fd3e6, dashSize: 0.04, gapSize: 0.025, transparent: true, opacity: p.real ? 0.95 : 0.45 }));
      line.computeLineDistances(); dyn.add(line);
      const t = new THREE.Mesh(new THREE.SphereGeometry(p.real ? 0.016 : 0.011, 8, 8), new THREE.MeshBasicMaterial({ color: p.real ? 0xffffff : 0xf2b632 }));
      dyn.add(t); travellers.push({ curve, mesh: t, off: (i * 0.37) % 1, speed: 0.12 + (i % 5) * 0.02 });
    });
  }

  // orientation de départ : Europe / Afrique / Asie centrale face caméra
  world.rotation.y = -(kaluga.lon + 90) * DEG + 0.35;
  world.rotation.x = 0.35;
  let dragging = false, lx = 0, ly = 0, vy = 0.0018, vx = 0, last = performance.now();
  const el = renderer.domElement;
  el.style.touchAction = 'pan-y';
  el.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; el.setPointerCapture(e.pointerId); box.style.cursor = 'grabbing'; });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    world.rotation.y += dx * 0.006; world.rotation.x = Math.max(-1, Math.min(1, world.rotation.x + dy * 0.004));
    vy = dx * 0.0006; vx = 0;
  });
  const up = () => { dragging = false; box.style.cursor = ''; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  const resize = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(box); resize();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let alive = true, visible = true;
  const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); io.observe(box);
  function loop(now) {
    if (!alive) return;
    requestAnimationFrame(loop);
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!dragging && !reduce) { world.rotation.y += vy; vy += (0.0018 - vy) * 0.02; }
    const s = 1 + 0.5 * Math.sin(now / 400); ring.scale.set(s, s, s); ring.material.opacity = 1.2 - s * 0.6;
    for (const tr of travellers) { tr.off = (tr.off + dt * tr.speed) % 1; tr.mesh.position.copy(tr.curve.getPoint(tr.off)); }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
  return { setPoints, destroy() { alive = false; ro.disconnect(); io.disconnect(); renderer.dispose(); el.remove(); } };
}
