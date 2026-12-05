import { createWorld, stepTweens } from './scene.js';
import { createControls } from './controls.js';
import { initPanels } from './panels.js';
import { HOTSPOTS, OPEN_RADIUS } from './hotspots.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- can this device run the walk? ----------
function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
const lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || (navigator.deviceMemory && navigator.deviceMemory <= 2);
function showFallback(msg) { $('loading').hidden = true; $('fallback-msg').textContent = msg; $('fallback').hidden = false; }
if (!webglOk()) showFallback('Your browser cannot show the 3D walk.');
else if (lowPower && !params.has('force')) showFallback('This device may be too slow for the 3D walk.');
else start();

// ---------- sound (own small Web Audio tones, switchable) ----------
let soundOn = true; try { soundOn = localStorage.getItem('gw_walk_sound') !== 'off'; } catch (e) {}
let ac = null;
function tone(f, at, dur, vol, type, to) {
  if (!soundOn) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch (e) {}
}
const sfx = { door: () => { tone(110, 0, 1.2, 0.05, 'sawtooth', 70); tone(220, 0.1, 1, 0.02, 'triangle', 150); }, cupboard: () => tone(170, 0, 0.3, 0.05, 'sine', 90), tap: () => tone(520, 0, 0.08, 0.04, 'sine', 380) };
function paintSound() { const b = $('sound-toggle'); b.textContent = 'Sound: ' + (soundOn ? 'on' : 'off'); b.setAttribute('aria-pressed', String(soundOn)); }
$('sound-toggle').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('gw_walk_sound', soundOn ? 'on' : 'off'); } catch (e) {} paintSound(); sfx.tap(); });
paintSound();

// ---------- the walk ----------
async function start() {
  let outfits = null;
  try { outfits = await (await fetch('../data/outfits.json')).json(); } catch (e) { /* suits still render in grey */ }
  const host = $('stage');
  let world;
  try { world = createWorld(host, outfits, { lowPower }); } catch (e) { showFallback('The 3D walk could not start on this device.'); return; }
  world.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); showFallback('The 3D view was interrupted.'); });
  const controls = createControls({ camera: world.camera, canvas: world.renderer.domElement, joyEl: $('joy'), knobEl: $('knob') });
    // ---------- direct 3D cupboard clicking ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const canvas = world.renderer.domElement;

  let pointerStart = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (!inside || controls.state.locked || panels.isOpen()) return;

    pointerStart = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId
    };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!pointerStart || pointerStart.id !== e.pointerId) return;

    const moved = Math.hypot(
      e.clientX - pointerStart.x,
      e.clientY - pointerStart.y
    );

    pointerStart = null;

    // Ignore mouse/touch dragging used for looking around.
    if (moved > 8 || !inside || controls.state.locked || panels.isOpen()) return;

    const rect = canvas.getBoundingClientRect();

    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, world.camera);

    const targets = [
      { id: 'suits', group: world.cupboards.suits?.group },
      { id: 'style', group: world.cupboards.style?.group },
      { id: 'accessories', group: world.cupboards.accessories?.group }
    ];

    const groups = targets.filter(t => t.group);

    const hits = raycaster.intersectObjects(
      groups.map(t => t.group),
      true
    );

    if (!hits.length) return;

    let object = hits[0].object;
    let selected = null;

    while (object && !selected) {
      selected = groups.find(t => t.group === object);
      object = object.parent;
    }

    if (!selected) return;

    // Style and Accessories share a cupboard.
    // Use the clicked position to distinguish its drawer.
    const h = HOTSPOTS.find(item => item.id === selected.id);
    if (!h) return;

    sfx.tap();
    visit(h);
  });

  canvas.addEventListener('pointercancel', () => {
    pointerStart = null;
  });
  const act = $('act'), hint = $('hint');
  let inside = false, nearby = null;

  const panels = initPanels({
    onOpen: () => { controls.setEnabled(false); act.hidden = true; },
    onClose: () => { if (inside) controls.setEnabled(true); },
    goTo: (id) => { panels.close(); setTimeout(() => visit(HOTSPOTS.find((h) => h.id === id)), 50); },
    onLooksChanged: (colors) => world.setLooks(colors),
  });
  panels.refreshLooks();   // fill the saved-looks board in the room
  function visit(h) {   // walk to the spot, open the cupboard, then show its panel
    if (!inside || !h || controls.state.locked) return;
    panels.close(); act.hidden = true;
    const dist = controls.distanceTo(h);
    controls.goTo(h, Math.max(0.8, Math.min(2.4, dist * 0.3)), () => {
    if (h.opens) { sfx.cupboard(); world.cupboards[h.opens].set(true); }
    setTimeout(() => panels.open(h.panel), h.opens ? 700 : 150);
    });
  }

  // jump menu (also the quickest way to record the demo video)
  HOTSPOTS.forEach((h) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = h.label;
    b.addEventListener('click', () => { sfx.tap(); visit(h); }); $('jump').append(b);
  });
  act.addEventListener('click', () => { if (nearby) { sfx.tap(); visit(nearby); } });

  // ---------- intro: open the door ----------
  $('loading').hidden = true; $('intro').hidden = false;
  $('open-door').addEventListener('click', () => {
    $('intro').hidden = true; sfx.door();
    world.openEntrance(() => {});
    setTimeout(() => controls.glideIn(() => {
      inside = true; controls.setEnabled(true); $('hud').hidden = false; $('joy').hidden = false;
      hint.textContent = matchMedia('(pointer:coarse)').matches ? 'Drag the joystick to walk. Drag the screen to look around.' : 'Walk with W A S D or the arrow keys. Drag the mouse to look around.';
      hint.hidden = false; setTimeout(() => { hint.hidden = true; }, 6000);
    }), 800);
  });

  // ---------- loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    stepTweens(dt); controls.update(dt);
    if (inside && !controls.state.locked) {
      nearby = null; let best = OPEN_RADIUS;
      HOTSPOTS.forEach((h) => { const d = controls.distanceTo(h); if (d < best) { best = d; nearby = h; } });
      if (nearby && !panels.isOpen()) { act.textContent = 'Open: ' + nearby.label; act.hidden = false; } else act.hidden = true;
      HOTSPOTS.forEach((h) => { if (h.opens && controls.distanceTo(h) > OPEN_RADIUS + 1) world.cupboards[h.opens].set(false); });    }
    world.render();
  }
  world.renderer.setAnimationLoop(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) world.renderer.setAnimationLoop(null); else { last = performance.now(); world.renderer.setAnimationLoop(frame); } });
  window.addEventListener('resize', () => world.resize());
}