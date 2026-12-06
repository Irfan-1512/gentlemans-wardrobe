// Adds life and detail to the walk: floating dust, window light shafts, drifting clouds and twinkling stars,
// a swinging pendant lamp, a steaming cup, a ticking wall clock, swaying curtains, gently flickering lights,
// a calmer mannequin, a soft vignette, and footstep sounds.
// Run once from the repo root AFTER apply-room-change.mjs:  node apply-polish.mjs
import fs from 'node:fs';

const plans = [];   // nothing is written until every file has been checked
function edit(file, steps, needs) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes('POLISH-APPLIED')) { console.log(file + ': already applied, skipped'); return; }
  if (needs && !s.includes(needs)) { console.error('STOPPED. Run apply-room-change.mjs first (it was not found in ' + file + ').'); process.exit(1); }
  for (const [from, to] of steps) {
    if (!s.includes(from)) { console.error('STOPPED. Could not find this text in ' + file + ':\n' + from); process.exit(1); }
    s = s.split(from).join(to);
  }
  plans.push([file, s + (file.endsWith('.css') ? '\n/* POLISH-APPLIED */\n' : '\n// POLISH-APPLIED\n')]);
}

const LIFE = `
  // ---------- LIFE: small moving details so the room does not feel frozen ----------
  const clock = new THREE.Clock();
  const live = [];          // run every frame (skipped when the visitor prefers reduced motion)
  const liveAlways = [];    // tiny things that are fine for everyone (the wall clock)
  const glowTex = canvasTex(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
  });

  // dust floating in the lamplight
  const DUST = 90, dust = new Float32Array(DUST * 3), dseed = [];
  for (let i = 0; i < DUST; i++) { dust[i * 3] = (Math.random() - 0.5) * 6.4; dust[i * 3 + 1] = 0.4 + Math.random() * 2.8; dust[i * 3 + 2] = -0.6 - Math.random() * (D - 1.2); dseed.push(Math.random() * 6.28); }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3));
  const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffe2b0, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  dustPts.frustumCulled = false; scene.add(dustPts);
  live.push((t, dt) => {
    for (let i = 0; i < DUST; i++) {
      dust[i * 3] += Math.sin(t * 0.2 + dseed[i]) * 0.04 * dt; dust[i * 3 + 1] += (0.03 + 0.02 * Math.sin(dseed[i])) * dt; dust[i * 3 + 2] += Math.cos(t * 0.17 + dseed[i]) * 0.04 * dt;
      if (dust[i * 3 + 1] > 3.3) dust[i * 3 + 1] = 0.4;
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  // two soft shafts of evening light falling from the window
  const shaftTex = canvasTex(64, 256, (g, w, h) => {   // fades along its length and softly at both edges, so it reads as light, not glass
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,190,120,0.9)'); gr.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const sx = g.createLinearGradient(0, 0, w, 0); sx.addColorStop(0, 'rgba(0,0,0,0)'); sx.addColorStop(0.5, 'rgba(0,0,0,1)'); sx.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sx; g.fillRect(0, 0, w, h);
  });
  const shafts = [-1, 1].map((side) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 3.2), new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.position.set(side * 0.85, 1.2, -D + 1.2); m.rotation.set(-0.75, 0, side * 0.2); scene.add(m); return m;
  });
  live.push((t) => shafts.forEach((m, i) => { m.material.opacity = 0.17 + 0.05 * Math.sin(t * 0.5 + i * 2); }));

  // outside the window: drifting clouds and twinkling stars
  const cloudTex = canvasTex(256, 96, (g) => {
    [[70, 56, 52, 22], [130, 48, 60, 26], [190, 58, 48, 20], [110, 62, 70, 18]].forEach(([x, y, rx, ry]) => {
      const r = g.createRadialGradient(x, y, 0, x, y, rx); r.addColorStop(0, 'rgba(255,214,200,0.55)'); r.addColorStop(1, 'rgba(255,214,200,0)');
      g.fillStyle = r; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
    });
  });
  const clouds = [{ y: 2.25, s: 1.6, v: 0.05, x: -3 }, { y: 1.75, s: 1.2, v: 0.03, x: 1.5 }].map((c) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6 * c.s, 1.0 * c.s), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false }));
    m.position.set(c.x, c.y, -16.7); back.add(m); return { m, v: c.v };
  });
  live.push((t, dt) => clouds.forEach((c) => { c.m.position.x += c.v * dt; if (c.m.position.x > 5) c.m.position.x = -5; }));
  const STARS = 28, sp = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) { sp[i * 3] = (Math.random() - 0.5) * 2.6; sp[i * 3 + 1] = 2.15 + Math.random() * 0.43; sp[i * 3 + 2] = -16.75; }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xfff1d6, size: 0.025, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat); back.add(stars);
  live.push((t) => { starMat.opacity = 0.55 + 0.3 * Math.sin(t * 1.7); });

  // pendant lamp over the display table
  const lamp = new THREE.Group(); lamp.position.set(0, H, -5.6); scene.add(lamp);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 6), brass); chain.position.y = -0.31; lamp.add(chain);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 18, 1, true), mat(0x1f3a2e, { side: THREE.DoubleSide, roughness: 0.5 })); shade.position.y = -0.72; lamp.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe6b0 })); bulb.position.y = -0.78; lamp.add(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(0.9, 0.9, 1); halo.position.y = -0.8; lamp.add(halo);
  live.push((t) => { lamp.rotation.z = Math.sin(t * 0.7) * 0.025; lamp.rotation.x = Math.cos(t * 0.5) * 0.018; halo.material.opacity = 0.5 + 0.06 * Math.sin(t * 9) * Math.sin(t * 3.1); });

  // a cup of tea on the table, with steam
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 16), mat(0xf1e7d6, { roughness: 0.4 })); saucer.position.set(0.4, 0.914, -5.38); scene.add(saucer);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.07, 14), mat(0xf1e7d6, { roughness: 0.4 })); cup.position.set(0.4, 0.953, -5.38); scene.add(cup);
  const steam = [0, 1, 2, 3, 4].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    s.position.set(0.4, 0.99, -5.38); scene.add(s); return s;
  });
  live.push((t) => steam.forEach((s, i) => {
    const k = (t * 0.25 + i / 5) % 1;
    s.position.y = 0.99 + k * 0.32; s.position.x = 0.4 + Math.sin(t * 1.3 + i * 2) * 0.06 * k;
    const sz = 0.05 + k * 0.16; s.scale.set(sz, sz, 1); s.material.opacity = Math.sin(k * Math.PI) * 0.32;
  }));

  // wall clock above the shoe shelf, showing the visitor's real time
  const faceTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#efe6d2'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = '#3a2418'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#3a2418';
    for (let i = 0; i < 12; i++) { g.save(); g.translate(128, 128); g.rotate(i * Math.PI / 6); g.fillRect(-3, -114, 6, i % 3 === 0 ? 24 : 12); g.restore(); }
  });
  const wallClock = new THREE.Group(); wallClock.position.set(-3.93, 2.4, -1.3); wallClock.rotation.y = Math.PI / 2; scene.add(wallClock);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 32), frameMat); rim.rotation.x = Math.PI / 2; wallClock.add(rim);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.25, 32), new THREE.MeshBasicMaterial({ map: faceTex })); face.position.z = 0.025; wallClock.add(face);
  function hand(len, w, col) { const p = new THREE.Group(); p.position.z = 0.035; wallClock.add(p); box(p, w, len, 0.008, 0, len / 2, 0, mat(col)); return p; }
  const hourHand = hand(0.12, 0.012, 0x2a1a14), minHand = hand(0.18, 0.008, 0x2a1a14), secHand = hand(0.2, 0.004, 0x7a1f2b);
  liveAlways.push(() => {
    const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, hr = (d.getHours() % 12) + m / 60;
    secHand.rotation.z = -s / 60 * Math.PI * 2; minHand.rotation.z = -m / 60 * Math.PI * 2; hourHand.rotation.z = -hr / 12 * Math.PI * 2;
  });

  // curtains breathe a little, and the lamps flicker like real bulbs
  const curtains = []; scene.traverse((o) => { if (o.isMesh && o.material === curtainMat) curtains.push([o, o.position.x, o.scale.x]); });
  live.push((t) => curtains.forEach(([o, x0, s0], i) => { o.position.x = x0 + Math.sin(t * 0.6 + i * 1.7) * 0.012; o.scale.x = s0 * (1 + Math.sin(t * 0.9 + i) * 0.02); }));
  const flick = []; scene.traverse((o) => { if (o.isPointLight && o !== porch) flick.push([o, o.intensity]); });
  live.push((t) => flick.forEach(([l, base], i) => { l.intensity = base * (1 + 0.035 * Math.sin(t * 5.3 + i * 2) * Math.sin(t * 1.7 + i)); }));

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    for (const f of liveAlways) f(t, dt);
    if (!reducedMotion()) for (const f of live) f(t, dt);
  }
`;

edit('walk/scene.js', [
  ['\n  function openEntrance(done) {', LIFE + '\n  function openEntrance(done) {'],
  ['render: () => renderer.render(scene, camera) };', 'render: () => { tick(); renderer.render(scene, camera); } };'],
  ['const skinMat = mat(0xc49a78, { roughness: 0.95 });', 'const skinMat = mat(0x5a4636, { roughness: 0.9 });   // matte display-form finish instead of skin'],
], '// ROOM-CHANGE-APPLIED');

edit('walk/main.js', [
  ["tap: () => tone(520, 0, 0.08, 0.04, 'sine', 380) };", "tap: () => tone(520, 0, 0.08, 0.04, 'sine', 380) };\nsfx.step = () => tone(85 + Math.random() * 20, 0, 0.09, 0.045, 'sine', 55);"],
  ['  function frame(now) {', '  let lastStepT = 0;\n  function frame(now) {'],
  ['stepTweens(dt); controls.update(dt);', "stepTweens(dt); controls.update(dt);\n    if (controls.state.t < lastStepT) lastStepT = controls.state.t;\n    if (inside && !controls.state.locked && controls.state.t - lastStepT >= 14) { lastStepT = controls.state.t; sfx.step(); }"],
]);

{
  const css = fs.readFileSync('walk/walk.css', 'utf8');
  if (css.includes('POLISH-APPLIED')) console.log('walk/walk.css: already applied, skipped');
  else plans.push(['walk/walk.css', css + '\n#stage::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 55%,rgba(10,6,4,.5) 100%)}\n/* POLISH-APPLIED */\n']);
}
for (const [file, out] of plans) { fs.writeFileSync(file, out); console.log(file + ': updated'); }
console.log('\nDone. Now run: npm test   and   npm run test:e2e');