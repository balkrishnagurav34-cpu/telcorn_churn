// TelecomIQ 3D scene: an enterprise-style "customer network" globe behind the interface.
// Blue dots = retained customers, rose = churned. Arcs + pulses = network traffic.
// Public API (unchanged): window.Scene3D.setMode('home'|'dash'), setChurn(rate 0..1), setRisk('Low'|'Medium'|'High')
(() => {
  const canvas = document.getElementById('scene3d');
  const fail = () => document.body.classList.add('no3d');
  if (!canvas || typeof THREE === 'undefined') return fail();
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return fail(); }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  const CAM_Z = 9.5;
  camera.position.z = CAM_Z;

  const BLUE = new THREE.Color('#5aa9ff'), ROSE = new THREE.Color('#ff6f91');
  const RISK = { low: '#34d399', medium: '#fbbf24', high: '#ff6f91' };
  const R = 2.35;

  // Soft round sprite used for dots, glows and pulses
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.4, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const globe = new THREE.Group();
  scene.add(globe);

  // Opaque core hides the dots on the far side -> reads as a solid globe
  const coreMat = new THREE.MeshBasicMaterial({ color: '#060a14' });
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * .985, 64, 64), coreMat));

  // Fresnel rim + outer atmosphere (colour reacts to predicted risk)
  const rimColor = new THREE.Color('#4f8bff'), rimTarget = new THREE.Color('#4f8bff');
  const vert = `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.0, 64, 64), new THREE.ShaderMaterial({
    uniforms: { c: { value: rimColor } }, vertexShader: vert, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    fragmentShader: `uniform vec3 c; varying vec3 vN; void main(){ float f = pow(1.0 - max(dot(vN, vec3(0.,0.,1.)), 0.0), 3.0); gl_FragColor = vec4(c, 1.0) * f * 0.75; }`
  })));
  globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 1.22, 64, 64), new THREE.ShaderMaterial({
    uniforms: { c: { value: rimColor } }, vertexShader: vert, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
    fragmentShader: `uniform vec3 c; varying vec3 vN; void main(){ float f = pow(max(0.62 - dot(vN, vec3(0.,0.,1.)), 0.0), 2.4); gl_FragColor = vec4(c, 1.0) * f * 1.1; }`
  })));

  // Faint graticule (latitude lines)
  [-60, -30, 0, 30, 60].forEach(lat => {
    const a = THREE.MathUtils.degToRad(lat), pts = [];
    for (let i = 0; i <= 96; i++) { const t = i / 96 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * Math.cos(a) * R * 1.002, Math.sin(a) * R * 1.002, Math.sin(t) * Math.cos(a) * R * 1.002)); }
    globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#7fa8ff', transparent: true, opacity: .07 })));
  });

  // Customer nodes (Fibonacci sphere)
  const N = 1900;
  const unit = [], pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rank = new Float32Array(N), lum = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
    const v = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    unit.push(v);
    pos.set([v.x * R * 1.006, v.y * R * 1.006, v.z * R * 1.006], i * 3);
    rank[i] = Math.random(); lum[i] = .45 + Math.random() * .55;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  globe.add(new THREE.Points(geo, new THREE.PointsMaterial({
    size: .062, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  })));
  let lastRate = .27;
  function setChurn(rate) {
    lastRate = rate;
    for (let i = 0; i < N; i++) {
      const churned = rank[i] < rate, c = churned ? ROSE : BLUE, k = churned ? 1 : lum[i];
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
    }
    geo.attributes.color.needsUpdate = true;
  }
  setChurn(.27);

  // Network arcs + travelling pulses
  const ARCS = 30, SEG = 48, arcs = [], lp = [];
  const bez = (A, M, B, t, out) => out.set(
    (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * M.x + t * t * B.x,
    (1 - t) * (1 - t) * A.y + 2 * (1 - t) * t * M.y + t * t * B.y,
    (1 - t) * (1 - t) * A.z + 2 * (1 - t) * t * M.z + t * t * B.z);
  for (let n = 0; n < 400 && arcs.length < ARCS; n++) {
    const a = unit[(Math.random() * N) | 0], b = unit[(Math.random() * N) | 0], ang = a.angleTo(b);
    if (ang < .5 || ang > 1.7) continue;
    const A = a.clone().multiplyScalar(R * 1.008), B = b.clone().multiplyScalar(R * 1.008);
    const M = a.clone().add(b).normalize().multiplyScalar(R * (1 + .28 * ang));
    const p = new THREE.Vector3(), q = new THREE.Vector3(); bez(A, M, B, 0, p);
    for (let s = 1; s <= SEG; s++) { bez(A, M, B, s / SEG, q); lp.push(p.x, p.y, p.z, q.x, q.y, q.z); p.copy(q); }
    arcs.push({ A, M, B, t: Math.random(), spd: .12 + Math.random() * .18 });
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  globe.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#79b4ff', transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })));
  const pp = new Float32Array(arcs.length * 3), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  globe.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: .16, map: tex, color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  const tmp = new THREE.Vector3();

  // One thin orbit ring with a satellite
  const ring = new THREE.Group(); ring.rotation.set(1.2, 0, .5);
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(R * 1.45, .004, 8, 260), new THREE.MeshBasicMaterial({ color: '#8fb8ff', transparent: true, opacity: .28 })));
  const sat = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 16), new THREE.MeshBasicMaterial({ color: '#dbe8ff' }));
  ring.add(sat); globe.add(ring);
  let satA = Math.random() * 6;

  // "Scored customer" marker
  const marker = new THREE.Group();
  marker.add(new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 16), new THREE.MeshBasicMaterial({ color: rimColor })));
  const mring = new THREE.Mesh(new THREE.RingGeometry(.14, .165, 40), new THREE.MeshBasicMaterial({ color: rimColor, side: THREE.DoubleSide, transparent: true, opacity: .85 }));
  marker.add(mring); marker.visible = false; globe.add(marker);

  // Sparse background dust
  const sp = new Float32Array(380 * 3);
  for (let i = 0; i < 380; i++) sp.set([(Math.random() - .5) * 44, (Math.random() - .5) * 28, -4 - Math.random() * 22], i * 3);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const dust = new THREE.Points(sg, new THREE.PointsMaterial({ size: .05, map: tex, color: '#9db9ff', transparent: true, opacity: .35, depthWrite: false }));
  scene.add(dust);

  // State
  let mode = 'home', kick = 0, px = 0, py = 0;
  addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  function layout() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  addEventListener('resize', layout); layout();
  function target() {
    const h = 2 * Math.tan(THREE.MathUtils.degToRad(21)) * CAM_Z, w = h * camera.aspect;
    if (mode === 'home') return innerWidth > 960 ? { x: w * .25, y: -.1, z: 0, s: 1 } : { x: 0, y: 1.6, z: -1.8, s: .8 };
    return { x: innerWidth > 960 ? w * .3 : 0, y: -.6, z: -5, s: .95 };
  }

  function setTheme(t) {
    BLUE.set(t.dots); ROSE.set(t.churn); coreMat.color.set(t.core); rimTarget.set(t.rim); rimColor.set(t.rim);
    scene.traverse(o => {
      const m = o.material; if (!m) return;
      if (m.userData.add === undefined) m.userData.add = m.blending === THREE.AdditiveBlending;
      m.blending = (t.light || !m.userData.add) ? THREE.NormalBlending : THREE.AdditiveBlending; m.needsUpdate = true;
      if (o.isLine || (o.geometry && o.geometry.type === 'TorusGeometry')) { m.color.set(t.line); if (o.isLineSegments) m.opacity = t.light ? .4 : .2; else if (o.isLine) m.opacity = t.light ? .16 : .07; }
      else if (o.isPoints && m.size === .16) m.color.set(t.pulse);
      else if (o.isPoints && m.size === .05) { m.color.set(t.line); m.opacity = t.light ? .5 : .35; }
      else if (o.geometry && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius === .05) m.color.set(t.pulse);
    });
    setChurn(lastRate);
  }

  window.Scene3D = {
    setMode(m) { mode = m; document.body.classList.toggle('mode-dash', m === 'dash'); kick = 1; },
    setChurn,
    setTheme,
    setRisk(level) {
      const k = String(level).toLowerCase(), key = k.includes('high') ? 'high' : k.includes('med') ? 'medium' : 'low';
      rimTarget.set(RISK[key]);
      const y = Math.random() * 1.6 - .8, r = Math.sqrt(1 - y * y), a = Math.random() * 6.28;
      marker.position.set(Math.cos(a) * r * R * 1.03, y * R * 1.03, Math.sin(a) * r * R * 1.03);
      marker.lookAt(marker.position.clone().multiplyScalar(2));
      marker.visible = true; kick = .8;
    }
  };

  const clock = new THREE.Clock();
  (function frame() {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
    const tg = target(), ease = 1 - Math.exp(-dt * 2.5);
    kick *= Math.exp(-dt * 2.2);
    if (!reduce) globe.rotation.y += dt * (.09 + kick * 1.2);
    globe.rotation.x += (py * .14 + .18 - globe.rotation.x) * ease;
    globe.position.x += (tg.x - globe.position.x) * ease;
    globe.position.y += (tg.y - globe.position.y) * ease;
    globe.position.z += (tg.z - globe.position.z) * ease;
    globe.scale.setScalar(globe.scale.x + (tg.s - globe.scale.x) * ease);
    camera.position.x += (px * .5 - camera.position.x) * ease;
    camera.position.y += (-py * .3 - camera.position.y) * ease;
    camera.position.z = CAM_Z - kick * 1.8;
    camera.lookAt(0, 0, 0);
    if (!reduce) {
      arcs.forEach((o, i) => { o.t = (o.t + dt * o.spd) % 1; bez(o.A, o.M, o.B, o.t, tmp); pp.set([tmp.x, tmp.y, tmp.z], i * 3); });
      pg.attributes.position.needsUpdate = true;
      satA += dt * .5; sat.position.set(Math.cos(satA) * R * 1.45, Math.sin(satA) * R * 1.45, 0);
      dust.rotation.y = t * .008;
    }
    rimColor.lerp(rimTarget, .05);
    if (marker.visible) { const p = 1 + .35 * Math.sin(t * 4); mring.scale.set(p, p, 1); }
    renderer.render(scene, camera);
  })();
})();
