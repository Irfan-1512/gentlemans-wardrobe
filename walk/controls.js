import { BOUNDS, OBSTACLES, EYE_HEIGHT, OUTSIDE, INSIDE } from './hotspots.js';
import { tween } from './scene.js';

// Walking: on-screen joystick (touch), WASD or arrow keys, drag anywhere on the scene to look.
export function createControls({ camera, canvas, joyEl, knobEl }) {
  const s = { x: OUTSIDE.x, z: OUTSIDE.z, yaw: OUTSIDE.yaw, pitch: 0, enabled: false, locked: false, t: 0 };
  const keys = new Set(); const joy = { x: 0, y: 0 };
  const SPEED = 2.2, R = 40;
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function apply(moving) {
    const bob = moving && !reducedMotion() ? Math.sin(s.t * 0.25) * 0.02 : 0;
    camera.position.set(s.x, EYE_HEIGHT + bob, s.z);
    camera.rotation.set(s.pitch, s.yaw, 0);
  }
  apply(false);

  // joystick
  let joyId = null;
  function joyMove(e) {
    const r = joyEl.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy) || 1, k = Math.min(len, R) / len; dx *= k; dy *= k;
    joy.x = dx / R; joy.y = dy / R; knobEl.style.transform = `translate(${dx}px,${dy}px)`;
  }
  function joyEnd() { joyId = null; joy.x = joy.y = 0; knobEl.style.transform = 'translate(0,0)'; }
  joyEl.addEventListener('pointerdown', (e) => {
    if (!s.enabled || s.locked || joyId !== null) return;
    joyId = e.pointerId;
    try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
    joyMove(e); e.preventDefault();
  });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
  ['pointerup', 'pointercancel'].forEach((n) => joyEl.addEventListener(n, (e) => { if (e.pointerId === joyId) joyEnd(); }));

  // drag to look
  let lookId = null, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (!s.enabled || s.locked || lookId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    s.yaw += (e.clientX - lx) * 0.0045; s.pitch = Math.max(-0.6, Math.min(0.6, s.pitch + (e.clientY - ly) * 0.0045));
    lx = e.clientX; ly = e.clientY;
  });
  ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, (e) => { if (e.pointerId === lookId) lookId = null; }));

  // keyboard
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  window.addEventListener('keydown', (e) => {
    if (!typing(e) && s.enabled && !e.ctrlKey && !e.metaKey && !e.altKey) keys.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); lookId = null; joyEnd(); });

  function update(dt) {
    if (!s.enabled || s.locked) { apply(false); return; }
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    let fwd = k('w', 'arrowup') - k('s', 'arrowdown') - joy.y;
    let str = k('d', 'arrowright') - k('a', 'arrowleft') + joy.x;
    const len = Math.hypot(fwd, str); if (len > 1) { fwd /= len; str /= len; }
    const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw);
    s.x += (-sin * fwd + cos * str) * SPEED * dt; s.z += (-cos * fwd - sin * str) * SPEED * dt;
    s.x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, s.x)); s.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, s.z));
    for (const o of OBSTACLES) {   // slide around furniture instead of walking through it
      if (s.x > o.x0 && s.x < o.x1 && s.z > o.z0 && s.z < o.z1) {
        const l = s.x - o.x0, r = o.x1 - s.x, f = s.z - o.z0, b = o.z1 - s.z, m = Math.min(l, r, f, b);
        if (m === l) s.x = o.x0; else if (m === r) s.x = o.x1; else if (m === f) s.z = o.z0; else s.z = o.z1;
      }
    }
    if (len > 0.05) s.t += dt * 60;
    apply(len > 0.05);
  }

  let activeMoveTween = null;
  function goTo(t, dur, done) {
    if (activeMoveTween) activeMoveTween();
    s.locked = true; joyEnd(); keys.clear(); lookId = null;
    const from = { x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch };
    let dy = ((t.yaw - from.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // shortest turn
    activeMoveTween = tween(dur, (k) => { s.x = from.x + (t.x - from.x) * k; s.z = from.z + (t.z - from.z) * k; s.yaw = from.yaw + dy * k; s.pitch = from.pitch + ((t.pitch || 0) - from.pitch) * k; apply(false); }, () => { activeMoveTween = null; s.locked = false; if (done) done(); });
  }
  return {
    state: s, update, goTo,
    glideIn: (done) => goTo(INSIDE, 2.4, done),
    setEnabled(v) { s.enabled = v; if (!v) { joyEnd(); keys.clear(); lookId = null; } },
    distanceTo: (h) => Math.hypot(s.x - h.x, s.z - h.z),
  };
}
// ROOM-CHANGE-APPLIED
