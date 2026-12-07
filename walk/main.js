import { createWorld, stepTweens } from './scene.js';
import { createControls } from './controls.js';
import { initPanels } from './panels.js';
import { HOTSPOTS, OPEN_RADIUS } from './hotspots.js';
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- can this device run the walk? ----------
function webglOk() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    return !!(gl && (!gl.isContextLost || !gl.isContextLost()));
  } catch (e) { return false; }
}
const lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) || (navigator.deviceMemory && navigator.deviceMemory <= 2);
function showFallback(msg) { $('loading').hidden = true; $('fallback-msg').textContent = msg; $('fallback').hidden = false; }
if (!webglOk()) showFallback('Your browser cannot show the 3D walk.');
else if (lowPower && !params.has('force')) showFallback('This device may be too slow for the 3D walk.');
else start().catch(() => showFallback('The 3D walk could not start on this device.'));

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
sfx.step = () => tone(85 + Math.random() * 20, 0, 0.09, 0.045, 'sine', 55);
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
  const controls = createControls({ camera: world.camera, canvas: world.renderer.domElement, joyEl: $('joy'), knobEl: $('knob') });
  const act = $('act'), hint = $('hint');
  let inside = false, nearby = null, contextLost = false, loopActive = false, entering = false;
  let visitTimer = null, goTimer = null, doorTimer = null, hintTimer = null;

  const panels = initPanels({
    onOpen: () => { controls.setEnabled(false); act.hidden = true; },
    onClose: () => {
      if (inside && !contextLost) {
        controls.setEnabled(true);
        if (nearby) { act.textContent = 'Open: ' + nearby.label; act.hidden = false; }
      }
    },
    goTo: (id) => {
      panels.close();
      clearTimeout(goTimer);
      goTimer = setTimeout(() => visit(HOTSPOTS.find((h) => h.id === id)), 50);
    },
    onLooksChanged: (colors) => world.setLooks(colors),
  });
  panels.refreshLooks();   // fill the saved-looks board in the room

  function setLoop(on) {
    if (on) {
      if (contextLost || document.hidden || loopActive) return;
      last = performance.now();
      world.renderer.setAnimationLoop(frame);
      loopActive = true;
    } else {
      world.renderer.setAnimationLoop(null);
      loopActive = false;
    }
  }

  const canvas = world.renderer.domElement;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    clearTimeout(visitTimer); visitTimer = null;
    clearTimeout(goTimer); goTimer = null;
    if (doorTimer) { clearTimeout(doorTimer); doorTimer = null; entering = false; }
    clearTimeout(hintTimer); hintTimer = null;
    setLoop(false);
    controls.setEnabled(false);
    $('intro').hidden = true;
    $('hud').hidden = true;
    $('joy').hidden = true;
    act.hidden = true;
    hint.hidden = true;
    showFallback('The 3D view was interrupted.');
    panels.close();
  });

  canvas.addEventListener('webglcontextrestored', () => {
    if (!contextLost) return;
    contextLost = false;
    $('fallback').hidden = true;
    world.resize();
    if (inside) {
      $('hud').hidden = false;
      $('joy').hidden = false;
      controls.setEnabled(!panels.isOpen());
    } else if (!entering) {
      $('intro').hidden = false;
    }
    setLoop(true);
  });

  // ---------- direct 3D cupboard clicking ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickTargets = [
    { id: 'suits', group: world.cupboards.suits?.group },
    { id: 'style', group: world.cupboards.style?.group },
    { id: 'accessories', group: world.cupboards.accessories?.group }
  ].filter((t) => t.group);

  let pointerStart = null;

  canvas.addEventListener('pointerdown', (e) => {
    if (contextLost || !inside || controls.state.locked || panels.isOpen()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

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
    if (moved > 8 || contextLost || !inside || controls.state.locked || panels.isOpen()) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, world.camera);

    const hits = raycaster.intersectObjects(
      pickTargets.map((t) => t.group),
      true
    );

    if (!hits.length) return;

    let object = hits[0].object;
    let selected = null;

    while (object && !selected) {
      selected = pickTargets.find((t) => t.group === object);
      object = object.parent;
    }

    if (!selected) return;

    const h = HOTSPOTS.find((item) => item.id === selected.id);
    if (!h) return;

    sfx.tap();
    visit(h);
  });

  canvas.addEventListener('pointercancel', (e) => {
    if (pointerStart && pointerStart.id === e.pointerId) pointerStart = null;
  });

  function visit(h, openerEl) {   // walk to the spot, open the cupboard, then show its panel
    if (contextLost || !inside || !h || controls.state.locked) return;
    clearTimeout(visitTimer);
    clearTimeout(goTimer);
    panels.close(); act.hidden = true;
    const dist = controls.distanceTo(h);
    const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.goTo(h, Math.max(0.8, Math.min(2.4, dist * 0.3)), () => {
      if (contextLost || !inside) return;
      if (h.opens) { sfx.cupboard(); world.cupboards[h.opens].set(true); }
      visitTimer = setTimeout(() => {
        visitTimer = null;
        if (!contextLost && inside && !controls.state.locked) panels.open(h.panel, openerEl);
      }, reduced ? 30 : (h.opens ? 700 : 150));
    });
  }

  // jump menu (also the quickest way to record the demo video)
  HOTSPOTS.forEach((h) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = h.label;
    b.addEventListener('click', () => { sfx.tap(); visit(h, b); }); $('jump').append(b);
  });
  act.addEventListener('click', () => { if (nearby) { sfx.tap(); visit(nearby, act); } });
  // FINAL-FIXES-JUMP: hide the "more" arrow once the menu is scrolled to its end
  const jumpEl = $('jump');
  const syncJump = () => jumpEl.classList.toggle('at-end', jumpEl.scrollWidth <= jumpEl.clientWidth + 2 || jumpEl.scrollLeft + jumpEl.clientWidth >= jumpEl.scrollWidth - 4);
  jumpEl.addEventListener('scroll', syncJump, { passive: true });
  window.addEventListener('resize', syncJump);
  if (window.ResizeObserver) new ResizeObserver(syncJump).observe(jumpEl);
  syncJump();

  // ---------- intro: open the door ----------
  $('loading').hidden = true; $('intro').hidden = false;
  $('open-door').addEventListener('click', () => {
    if (entering || inside || contextLost) return;
    entering = true;
    $('intro').hidden = true; sfx.door();
    world.openEntrance(() => {});
    doorTimer = setTimeout(() => {
      doorTimer = null;
      if (contextLost) { entering = false; return; }
      controls.glideIn(() => {
        entering = false;
        if (contextLost) return;
        inside = true; controls.setEnabled(true); $('hud').hidden = false; $('joy').hidden = false;
        hint.textContent = matchMedia('(pointer:coarse)').matches ? 'Drag the joystick to walk. Drag the screen to look around.' : 'Walk with W A S D or the arrow keys. Drag the mouse to look around.';
        hint.hidden = false;
        clearTimeout(hintTimer);
        hintTimer = setTimeout(() => { hint.hidden = true; }, 6000);
      });
    }, 800);
  });

  // ---------- loop ----------
  let last = performance.now();
  let lastStepT = 0;
  function frame(now) {
    if (contextLost) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    stepTweens(dt); controls.update(dt);
    if (controls.state.t < lastStepT) lastStepT = controls.state.t;
    if (inside && !controls.state.locked && controls.state.t - lastStepT >= 14) { lastStepT = controls.state.t; sfx.step(); }
    if (inside && !controls.state.locked) {
      nearby = null; let best = OPEN_RADIUS;
      HOTSPOTS.forEach((h) => { const d = controls.distanceTo(h); if (d < best) { best = d; nearby = h; } });
      if (nearby && !panels.isOpen()) { act.textContent = 'Open: ' + nearby.label; act.hidden = false; } else act.hidden = true;
      HOTSPOTS.forEach((h) => { if (h.opens && controls.distanceTo(h) > OPEN_RADIUS + 1) world.cupboards[h.opens].set(false); });
    }
    world.render();
  }
  setLoop(true);
  document.addEventListener('visibilitychange', () => setLoop(!document.hidden));
  window.addEventListener('resize', () => { if (!contextLost) world.resize(); });
}
// POLISH-APPLIED
