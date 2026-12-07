import * as THREE from 'three';
import { EYE_HEIGHT, OUTSIDE } from './hotspots.js';
// ---------- tiny tween helper (shared with controls.js) ----------
const tweens = [];
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
export function tween(dur, fn, done) {
  const w = { t: 0, dur: reducedMotion() ? 0.001 : Math.max(dur, 0.001), fn, done, cancelled: false };
  tweens.push(w);
  return () => {
    w.cancelled = true;
    const idx = tweens.indexOf(w);
    if (idx !== -1) tweens.splice(idx, 1);
  };
}
export function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i];
    if (w.cancelled) { tweens.splice(i, 1); continue; }
    w.t += dt;
    const k = Math.min(w.t / w.dur, 1);
    w.fn(ease(k));
    if (k >= 1) {
      const idx = tweens.indexOf(w);
      if (idx !== -1) tweens.splice(idx, 1);
      if (w.done && !w.cancelled) w.done();
    }
  }
}

// ---------- helpers ----------
const H = 3.6;
const DZ = 4.5;        // how much shorter the room is than the original 14 m
const D = 14 - DZ;     // room depth in metres (door at z=0, back wall at z=-D)
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
function box(parent, w, h, d, x, y, z, m) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z); parent.add(mesh); return mesh;
}
function textPlane(text, w, h, opts = {}) {
  const tex = canvasTex(512, Math.round(512 * h / w), (g, cw, ch) => {
    g.fillStyle = opts.bg || 'rgba(0,0,0,0)'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = opts.color || '#e8d9b8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = (opts.weight || '600') + ' ' + (opts.size || 56) + 'px Georgia, serif';
    const lines = text.split('\n');
    lines.forEach((ln, i) => g.fillText(ln, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * (opts.size || 56) * 1.15));
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
}

export function createWorld(host, outfits, opts = {}) {
  const initW = host.clientWidth || window.innerWidth || 1;
  const initH = host.clientHeight || window.innerHeight || 1;
  const renderer = new THREE.WebGLRenderer({ antialias: !opts.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1 : 1.5));
  renderer.setSize(initW, initH);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environmentIntensity = 0.35;
    pmrem.dispose();
  } catch {}
  scene.background = new THREE.Color(0x120c09);
  scene.fog = new THREE.Fog(0x120c09, 12, 26);
  const fovFor = (a) => (a >= 1 ? 65 : Math.min(100, 65 + (1 - a) * 55));   // wider view on portrait phones
  const camera = new THREE.PerspectiveCamera(fovFor(initW / initH), initW / initH, 0.1, 60);
  camera.rotation.order = 'YXZ';
  camera.position.set(OUTSIDE.x, EYE_HEIGHT, OUTSIDE.z);

  // lights (kept few so phones stay smooth)
  scene.add(new THREE.HemisphereLight(0xffe9cc, 0x2a1a12, 0.55));
  [[0, 3.1, -2.5, 14], [0, 3.1, -5.5, 14], [0, 3.1, -8.2, 10]].forEach(([x, y, z, i]) => {
    const l = new THREE.PointLight(0xffd9a0, i, 12, 1.6); l.position.set(x, y, z); scene.add(l);
  });
  const porch = new THREE.PointLight(0xffd9a0, 14, 9, 1.6); porch.position.set(0, 3, 2.2); scene.add(porch);

  // materials
  const woodTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#3a2418'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#40281b' : '#34201a'; g.fillRect(0, i * 64, w, 62); }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  const floorTex = woodTex.clone(); floorTex.repeat.set(4, D / 2); floorTex.needsUpdate = true;
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b1a12'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  const floorM = mat(0xffffff, { map: floorTex, roughness: 0.6 });
  const wallM = (rx, ry) => { const t = wallTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return mat(0xffffff, { map: t, side: THREE.DoubleSide }); };
  const wood = mat(0x4a2f21), woodDark = mat(0x24150f), inner = mat(0x2f1d14), brass = mat(0xc9a24d, { metalness: 0.8, roughness: 0.35 });

  // floor, ceiling, side walls
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, D), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -D / 2); scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, D), mat(0x1c110b)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -D / 2); scene.add(ceil);
  [[-4, Math.PI / 2], [4, -Math.PI / 2]].forEach(([x, ry]) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(D, H), wallM(5 * D / 14, 1.3)); w.rotation.y = ry; w.position.set(x, H / 2, -D / 2); scene.add(w);
  });
  // ground outside
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mat(0x1b1511)); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, 18); scene.add(ground);

  // entrance wall with a doorway (x -0.8..0.8, y 0..2.4)
  const front = new THREE.Group(); scene.add(front);
  const fm = wallM(1.2, 1.3);
  box(front, 3.2, H, 0.2, -2.4, H / 2, 0, fm); box(front, 3.2, H, 0.2, 2.4, H / 2, 0, fm); box(front, 1.6, H - 2.4, 0.2, 0, 2.4 + (H - 2.4) / 2, 0, fm);
  box(front, 0.12, 2.4, 0.24, -0.86, 1.2, 0, woodDark); box(front, 0.12, 2.4, 0.24, 0.86, 1.2, 0, woodDark); box(front, 1.84, 0.12, 0.24, 0, 2.46, 0, woodDark);
  // FINAL-FIXES-FACADE: the entrance wall continues up and sideways, so tall portrait screens never show an empty dark band above the door
  box(front, 24, 6, 0.2, 0, H + 3, 0, wallM(9, 2.4));
  box(front, 8, H, 0.2, -8, H / 2, 0, wallM(3, 1.3)); box(front, 8, H, 0.2, 8, H / 2, 0, wallM(3, 1.3));
  const sign = textPlane("GENTLEMAN'S\nWARDROBE", 2.6, 0.95, { size: 70, color: '#e6c98a' }); sign.position.set(0, 3.0, 0.12); front.add(sign);
  function leaf(px, dir) {
    const pivot = new THREE.Group(); pivot.position.set(px, 1.2, 0); front.add(pivot);
    box(pivot, 0.8, 2.4, 0.07, -dir * 0.4, 0, 0, wood);
    box(pivot, 0.5, 0.9, 0.02, -dir * 0.4, 0.5, 0.045, woodDark); box(pivot, 0.5, 0.9, 0.02, -dir * 0.4, -0.6, 0.045, woodDark);
    box(pivot, 0.06, 0.2, 0.06, -dir * 0.72, 0, 0.07, brass);
    return pivot;
  }
  const doorL = leaf(-0.8, -1), doorR = leaf(0.8, 1);

  // back wall with a window (x -1.4..1.4, y 1.0..2.6)
  const back = new THREE.Group(); back.position.z = DZ; scene.add(back);   // built for a 14 m room, then moved forward
  const bm = wallM(1.2, 1.3);
  box(back, 2.6, H, 0.2, -2.7, H / 2, -14, bm); box(back, 2.6, H, 0.2, 2.7, H / 2, -14, bm);
  box(back, 2.8, 1.0, 0.2, 0, 0.5, -14, bm); box(back, 2.8, H - 2.6, 0.2, 0, 2.6 + (H - 2.6) / 2, -14, bm);
  const sky = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#16213e'); gr.addColorStop(0.55, '#8a4b5a'); gr.addColorStop(1, '#f0a35c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,230,170,.9)'; g.beginPath(); g.arc(300, 165, 22, 0, 7); g.fill();
    [['#2b2433', 190, 0.012], ['#1a1520', 215, 0.02]].forEach(([c, base, f]) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, base + Math.sin(x * f + base) * 16);
      g.lineTo(w, h); g.fill();
    });
  });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: sky, fog: false })); view.position.set(0, 1.9, -17); back.add(view);
  box(back, 3.0, 0.08, 0.1, 0, 1.0, -13.92, wood); box(back, 0.08, 1.7, 0.1, -1.4, 1.8, -13.92, wood); box(back, 0.08, 1.7, 0.1, 1.4, 1.8, -13.92, wood);
  box(back, 2.8, 0.06, 0.08, 0, 2.6, -13.92, wood); box(back, 0.05, 1.6, 0.06, 0, 1.8, -13.92, wood); box(back, 2.8, 0.05, 0.06, 0, 1.8, -13.92, wood);
  box(back, 3.2, 0.06, 0.3, 0, 0.98, -13.8, woodDark);
  const wl = new THREE.PointLight(0xffb27a, 6, 7, 1.6); wl.position.set(0, 2, -12.6 + DZ); scene.add(wl);
  
  // ---------- PREMIUM BOUTIQUE DETAILS ----------

  const carpetMat = mat(0x481923, { roughness: 1 });
  const carpetGold = mat(0xc9a24d, {
    metalness: 0.65,
    roughness: 0.4
  });

  // ---------- CENTRAL CARPET RUNNER ----------
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.25, D - 2.2),
    carpetMat
  );
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.018, -(D + 1.2) / 2);
  scene.add(runner);

  // Carpet borders
  box(scene, 0.025, 0.012, D - 2.2, -1.09, 0.027, -(D + 1.2) / 2, carpetGold);
  box(scene, 0.025, 0.012, D - 2.2, 1.09, 0.027, -(D + 1.2) / 2, carpetGold);

  // ---------- ENTRANCE WELCOME MAT ----------
  const welcomeMat = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.85),
    mat(0x302019, { roughness: 1 })
  );

  welcomeMat.rotation.x = -Math.PI / 2;
  welcomeMat.position.set(0, 0.025, -0.65);
  scene.add(welcomeMat);

  const welcomeText = textPlane('WELCOME', 1.5, 0.32, {
    size: 58,
    color: '#e8d9b8'
  });

  welcomeText.rotation.x = -Math.PI / 2;
  welcomeText.position.set(0, 0.032, -0.65);
  scene.add(welcomeText);

  // Gold welcome mat border
  box(scene, 2.2, 0.014, 0.025, 0, 0.03, -0.23, carpetGold);
  box(scene, 2.2, 0.014, 0.025, 0, 0.03, -1.07, carpetGold);
  box(scene, 0.025, 0.014, 0.85, -1.09, 0.03, -0.65, carpetGold);
  box(scene, 0.025, 0.014, 0.85, 1.09, 0.03, -0.65, carpetGold);

  // ---------- CEILING ARCHITECTURAL TRIM ----------
  const ceilingTrim = mat(0x60412b, { roughness: 0.75 });

  // Long side trims
  box(scene, 0.08, 0.07, D - 0.2, -3.84, 3.48, -D / 2, ceilingTrim);
  box(scene, 0.08, 0.07, D - 0.2, 3.84, 3.48, -D / 2, ceilingTrim);

  // Decorative ceiling beams
  for (const z of [-2.2, -5.0, -7.8]) {
    box(scene, 7.65, 0.075, 0.11, 0, 3.48, z, woodDark);

    // Gold centre detail
    box(scene, 0.035, 0.012, 0.11, 0, 3.435, z, carpetGold);
  }

  // ---------- WINDOW CURTAINS ----------
  const curtainMat = mat(0x451c26, { roughness: 0.95 });
  const curtainFold = mat(0x602733, { roughness: 0.95 });

  // Curtain panels
  box(scene, 0.38, 1.65, 0.09, -1.19, 1.85, -13.79 + DZ, curtainMat);
  box(scene, 0.38, 1.65, 0.09, 1.19, 1.85, -13.79 + DZ, curtainMat);

  // Decorative folds
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      box(
        scene,
        0.035,
        1.55,
        0.018,
        side * (1.08 + i * 0.105),
        1.85,
        -13.735 + DZ,
        curtainFold
      );
    }
  }

  // Curtain rail and finials
  box(scene, 3.05, 0.055, 0.055, 0, 2.72, -13.70 + DZ, carpetGold);

  for (const x of [-1.57, 1.57]) {
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      carpetGold
    );
    finial.position.set(x, 2.72, -13.70 + DZ);
    scene.add(finial);
  }

  // ---------- DECORATIVE WALL SCONCES ----------
  const sconceMetal = mat(0xc9a24d, {
    metalness: 0.8,
    roughness: 0.3
  });

  const sconceGlow = mat(0xffd9a0, {
    emissive: 0xffb45a,
    emissiveIntensity: 0.35,
    roughness: 0.6
  });

  for (const side of [-1, 1]) {
    for (const z of [-5.45, -8.9]) {
      // Wall mounting plate
      box(
        scene,
        0.07,
        0.32,
        0.22,
        side * 3.91,
        2.25,
        z,
        sconceMetal
      );

      // Decorative lamp body
      box(
        scene,
        0.13,
        0.16,
        0.16,
        side * 3.82,
        2.25,
        z,
        sconceGlow
      );

      // Small gold cap
      box(
        scene,
        0.10,
        0.035,
        0.18,
        side * 3.82,
        2.36,
        z,
        sconceMetal
      );
    }
  }

  // ---------- GOLD FLOOR ACCENTS ----------
  const floorAccent = mat(0x8a6338, {
    metalness: 0.45,
    roughness: 0.55
  });

  // Subtle decorative floor strips (kept below the runner height to prevent z-fighting)
  for (const z of [-3.2, -8.4]) {
    box(scene, 2.7, 0.012, 0.025, 0, 0.006, z, floorAccent);
  }

    // cupboards (built facing +z, then turned to face the room)
  const cupboards = {};
  const fallbackColors = [0x2a2a2a, 0x1f2a44, 0x111111, 0x8a8a8a, 0x556b2f, 0x2c4a8a, 0x5a1a24, 0x1f4a35, 0x4a3426, 0x2e2e36, 0x3a3f4a, 0xe8dcc0, 0xb98f5a, 0x3b6ea5, 0x59626b];
  function makeCupboard(id, side, z, fill, label, opts = {}) {
    const g = new THREE.Group();
    const upper = opts.drawer ? new THREE.Group() : g;
    if (opts.drawer) g.add(upper);

    box(g, 2.4, 0.1, 1.0, 0, 0.05, 0, woodDark); box(upper, 2.4, 0.1, 1.0, 0, 2.85, 0, wood);
    if (opts.drawer) {
      // Keep the lower drawer bay separate from the upper style group so raycasting never confuses them
      box(g, 0.08, 0.47, 1.0, -1.16, 0.335, 0, wood); box(g, 0.08, 0.47, 1.0, 1.16, 0.335, 0, wood);
      box(g, 2.4, 0.47, 0.06, 0, 0.335, -0.47, inner);
      box(upper, 0.08, 2.23, 1.0, -1.16, 1.685, 0, wood); box(upper, 0.08, 2.23, 1.0, 1.16, 1.685, 0, wood);
      box(upper, 2.4, 2.23, 0.06, 0, 1.685, -0.47, inner);
    } else {
      box(upper, 0.08, 2.8, 1.0, -1.16, 1.4, 0, wood); box(upper, 0.08, 2.8, 1.0, 1.16, 1.4, 0, wood);
      box(upper, 2.4, 2.8, 0.06, 0, 1.4, -0.47, inner);
    }
    fill(upper);
    const doorH = opts.drawer ? 2.15 : 2.68, doorY = opts.drawer ? 1.7 : 1.45;   // with a drawer the doors start higher
    function door(px, dir) {
      const p = new THREE.Group(); p.position.set(px, doorY, 0.5); upper.add(p);
      box(p, 1.2, doorH, 0.05, dir * -0.6, 0, 0, wood); box(p, 0.9, doorH - 0.45, 0.02, dir * -0.6, 0, 0.035, woodDark); box(p, 0.05, 0.25, 0.05, dir * -1.05, 0, 0.06, brass);
      return p;
    }
    const dl = door(-1.2, -1), dr = door(1.2, 1);
    const lb = textPlane(label, 2.2, 0.5, { size: 64 }); lb.position.set(0, 3.25, 0.5); upper.add(lb);
    g.position.set(side * 3.5, 0, z); g.rotation.y = -side * Math.PI / 2;
    scene.add(g);
    let doorTween = null;
    cupboards[id] = { group: upper, open: false, set(open) {
      if (this.open === open) return; this.open = open;
      if (doorTween) doorTween();
      const a0l = dl.rotation.y, a0r = dr.rotation.y, a1l = open ? -1.75 : 0, a1r = open ? 1.75 : 0;
      doorTween = tween(0.7, (k) => { dl.rotation.y = a0l + (a1l - a0l) * k; dr.rotation.y = a0r + (a1r - a0r) * k; }, () => { doorTween = null; });
    } };
    if (opts.drawer) {   // a drawer under the doors that slides out toward you
      const drawer = new THREE.Group(); drawer.position.set(0, 0.34, 0.0); g.add(drawer);
      box(drawer, 2.22, 0.42, 0.05, 0, 0, 0.5, wood); box(drawer, 0.6, 0.04, 0.05, 0, 0, 0.55, brass);
      box(drawer, 2.1, 0.04, 0.9, 0, -0.16, 0.05, woodDark);
      box(drawer, 0.04, 0.2, 0.9, -1.03, -0.06, 0.05, woodDark); box(drawer, 0.04, 0.2, 0.9, 1.03, -0.06, 0.05, woodDark); box(drawer, 2.1, 0.2, 0.04, 0, -0.06, -0.4, woodDark);

// ---------- PREMIUM ACCESSORIES DISPLAY ----------

const gold = mat(0xc9a24d, {
  metalness: 0.8,
  roughness: 0.3
});

const leather = mat(0x24150f, { roughness: 0.65 });
const burgundy = mat(0x6b1a1a, { roughness: 0.8 });
const navy = mat(0x1f2a44, { roughness: 0.8 });
const cream = mat(0xe8dcc0, { roughness: 0.9 });
const silver = mat(0xb9bcc4, {
  metalness: 0.85,
  roughness: 0.25
});

// Display base trays
box(drawer, 0.43, 0.025, 0.62, -0.68, -0.115, 0.05, wood);
box(drawer, 0.43, 0.025, 0.62, -0.18, -0.115, 0.05, wood);
box(drawer, 0.43, 0.025, 0.62, 0.32, -0.115, 0.05, wood);
box(drawer, 0.43, 0.025, 0.62, 0.78, -0.115, 0.05, wood);

// Gold tray borders
for (const x of [-0.68, -0.18, 0.32, 0.78]) {
  box(drawer, 0.43, 0.018, 0.018, x, -0.09, -0.26, gold);
}

// WATCH DISPLAY
const watch = new THREE.Group();
watch.position.set(-0.68, -0.085, 0.03);
drawer.add(watch);

// Watch strap lying flat along the tray
box(watch, 0.09, 0.02, 0.34, 0, 0, 0, leather);

// Watch face lying upward toward the viewer
const watchFace = new THREE.Mesh(
  new THREE.CylinderGeometry(0.085, 0.085, 0.028, 20),
  gold
);
watchFace.position.y = 0.018;
watch.add(watchFace);

// Watch dial
const dial = new THREE.Mesh(
  new THREE.CircleGeometry(0.068, 20),
  cream
);
dial.rotation.x = -Math.PI / 2;
dial.position.y = 0.034;
watch.add(dial);

// Watch hands
box(watch, 0.01, 0.006, 0.052, 0, 0.038, -0.018, leather);
box(watch, 0.042, 0.006, 0.01, 0.016, 0.038, 0, leather);

// BELT DISPLAY
const belt = new THREE.Mesh(
  new THREE.TorusGeometry(0.145, 0.018, 6, 28),
  leather
);
belt.rotation.x = Math.PI / 2;
belt.position.set(-0.18, -0.065, 0.03);
drawer.add(belt);

// Belt buckle
box(drawer, 0.09, 0.09, 0.025, -0.18, -0.065, 0.20, gold);
box(drawer, 0.045, 0.045, 0.03, -0.18, -0.065, 0.215, leather);

// TIE DISPLAY
const tieColors = [burgundy, navy, cream];

tieColors.forEach((color, i) => {
  const tie = new THREE.Group();
  tie.position.set(0.32, -0.065, -0.08 + i * 0.14);
  tie.rotation.z = -0.12;
  drawer.add(tie);

  // Folded tie
  box(tie, 0.22, 0.035, 0.055, 0, 0, 0, color);
  box(tie, 0.08, 0.045, 0.065, -0.08, 0, 0, color);
});

// SHOES DISPLAY
function createMiniShoe(x, z, rotation, material) {
  const shoe = new THREE.Group();
  shoe.position.set(x, -0.055, z);
  shoe.rotation.y = rotation;
  drawer.add(shoe);

  const sole = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.025, 0.34),
    leather
  );
  shoe.add(sole);

  const upper = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 8),
    material
  );
  upper.scale.set(0.85, 0.65, 1.65);
  upper.position.set(0, 0.045, 0);
  shoe.add(upper);

  box(shoe, 0.09, 0.012, 0.08, 0, 0.09, -0.035, material);
}

createMiniShoe(0.72, -0.09, 0.1, leather);
createMiniShoe(0.85, 0.15, -0.1, navy);

// CUFFLINKS
for (let i = 0; i < 3; i++) {
  const cufflink = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    silver
  );
  cufflink.position.set(
    -0.70 + i * 0.10,
    -0.045,
    0.28
  );
  drawer.add(cufflink);
}

// Decorative gold details
for (let i = 0; i < 4; i++) {
  const stud = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 8, 6),
    gold
  );
  stud.position.set(
    -0.88 + i * 0.12,
    -0.055,
    0.31
  );
  drawer.add(stud);
}

      let drawerTween = null;
      cupboards[opts.drawer] = { group: drawer, open: false, set(open) {
        if (this.open === open) return; this.open = open;
        if (drawerTween) drawerTween();
        const z0 = drawer.position.z, z1 = open ? 0.55 : 0;
        drawerTween = tween(0.6, (k) => { drawer.position.z = z0 + (z1 - z0) * k; }, () => { drawerTween = null; });
      } };
    }
  }
  
  makeCupboard('suits', -1, -4, (g) => {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8),
      brass
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 2.45, 0);
    g.add(rail);

    // Shared geometry keeps the 15 suits lightweight.
    const jacketShape = new THREE.Shape();
    jacketShape.moveTo(-0.055, 0.36);
    jacketShape.lineTo(-0.10, 0.30);
    jacketShape.lineTo(-0.075, 0.08);
    jacketShape.lineTo(-0.09, 0.02);
    jacketShape.lineTo(-0.07, -0.40);
    jacketShape.lineTo(0.07, -0.40);
    jacketShape.lineTo(0.07, 0.02);
    jacketShape.lineTo(0.09, 0.02);
    jacketShape.lineTo(0.075, 0.08);
    jacketShape.lineTo(0.10, 0.30);
    jacketShape.lineTo(0.055, 0.36);
    jacketShape.closePath();

    const jacketGeo = new THREE.ExtrudeGeometry(jacketShape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.006,
      bevelThickness: 0.006
    });

    const shirtShape = new THREE.Shape();
    shirtShape.moveTo(-0.023, 0.32);
    shirtShape.lineTo(0, 0.23);
    shirtShape.lineTo(0.023, 0.32);
    shirtShape.lineTo(0, 0.12);
    shirtShape.closePath();
    const shirtGeo = new THREE.ShapeGeometry(shirtShape);

    const leftLapelShape = new THREE.Shape();
    leftLapelShape.moveTo(-0.052, 0.35);
    leftLapelShape.lineTo(-0.012, 0.22);
    leftLapelShape.lineTo(-0.038, 0.04);
    leftLapelShape.lineTo(-0.065, 0.27);
    leftLapelShape.closePath();

    const rightLapelShape = new THREE.Shape();
    rightLapelShape.moveTo(0.052, 0.35);
    rightLapelShape.lineTo(0.012, 0.22);
    rightLapelShape.lineTo(0.038, 0.04);
    rightLapelShape.lineTo(0.065, 0.27);
    rightLapelShape.closePath();

    const leftLapelGeo = new THREE.ShapeGeometry(leftLapelShape);
    const rightLapelGeo = new THREE.ShapeGeometry(rightLapelShape);
    const buttonGeo = new THREE.SphereGeometry(0.009, 6, 6);

    const hangerGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.61, 0),
      new THREE.Vector3(0, 0.52, 0),
      new THREE.Vector3(-0.065, 0.40, 0),
      new THREE.Vector3(0, 0.35, 0),
      new THREE.Vector3(0.065, 0.40, 0),
      new THREE.Vector3(0, 0.52, 0)
    ]);

    const shirtMat = mat(0xf1e7d6, { roughness: 0.9 });
    const hangerMat = new THREE.LineBasicMaterial({ color: 0xc9a24d });
    const buttonMat = mat(0xc9a24d, {
      metalness: 0.7,
      roughness: 0.35
    });

    const n = 15;

    for (let i = 0; i < n; i++) {
      const color =
        outfits && outfits[i] &&
        /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(outfits[i].swatch || '')
          ? new THREE.Color(outfits[i].swatch)
          : new THREE.Color(fallbackColors[i % 15]);

      const suit = new THREE.Group();
      suit.position.set(-1.02 + i * (2.04 / (n - 1)), 1.82, 0.02);
      suit.rotation.y = (i % 2 ? -1 : 1) * 0.04;
      g.add(suit);

      const jacketMat = mat(color, { roughness: 0.88 });
      const lapelMat = mat(color.clone().multiplyScalar(0.72));

      const body = new THREE.Mesh(jacketGeo, jacketMat);
      suit.add(body);

      const shirt = new THREE.Mesh(shirtGeo, shirtMat);
      shirt.position.z = 0.071;
      suit.add(shirt);

      const leftLapel = new THREE.Mesh(leftLapelGeo, lapelMat);
      leftLapel.position.z = 0.074;
      suit.add(leftLapel);

      const rightLapel = new THREE.Mesh(rightLapelGeo, lapelMat);
      rightLapel.position.z = 0.074;
      suit.add(rightLapel);

      for (let b = 0; b < 2; b++) {
        const button = new THREE.Mesh(buttonGeo, buttonMat);
        button.position.set(0, 0.00 - b * 0.12, 0.085);
        suit.add(button);
      }

      const hanger = new THREE.Line(hangerGeo, hangerMat);
      suit.add(hanger);
    }
  }, 'SUITS');

  
makeCupboard('style', 1, -4, (g) => {
  // ---------- MIRROR ----------
  const mirrorFrame = mat(0xc9a24d, {
    metalness: 0.75,
    roughness: 0.3
  });

  const mirrorGlass = mat(0x8299a5, {
    metalness: 0.85,
    roughness: 0.16
  });

  // Mirror backing and glass (sits above the drawer divider shelf)
  box(g, 1.02, 1.94, 0.05, -0.55, 1.69, -0.40, woodDark);
  box(g, 0.91, 1.82, 0.025, -0.55, 1.69, -0.365, mirrorGlass);

  // Gold mirror frame
  box(g, 1.05, 0.055, 0.06, -0.55, 2.65, -0.35, mirrorFrame);
  box(g, 1.05, 0.055, 0.06, -0.55, 0.73, -0.35, mirrorFrame);
  box(g, 0.055, 1.92, 0.06, -1.05, 1.69, -0.35, mirrorFrame);
  box(g, 0.055, 1.92, 0.06, -0.05, 1.69, -0.35, mirrorFrame);

  // Small decorative mirror details
  const mirrorLight = mat(0xe8d9b8, {
    metalness: 0.5,
    roughness: 0.3
  });

  box(g, 0.08, 0.08, 0.025, -0.55, 2.72, -0.34, mirrorLight);
  box(g, 0.08, 0.08, 0.025, -0.55, 0.66, -0.34, mirrorLight);

  // ---------- MANNEQUIN ----------
  const mannequin = new THREE.Group();
  mannequin.position.set(0.48, 0.62, 0.05);
  mannequin.scale.setScalar(0.85);
  g.add(mannequin);

  const bodyMat = mat(0x6b1a1a, { roughness: 0.85 });
  const jacketMat = mat(0x292a32, { roughness: 0.9 });
  const lapelMat = mat(0x17181d, { roughness: 0.85 });
  const shirtMat = mat(0xf1e7d6, { roughness: 0.9 });
  const tieMat = mat(0x8a2432, { roughness: 0.75 });
  const trouserMat = mat(0x252630, { roughness: 0.9 });
  const shoeMat = mat(0x21150f, { roughness: 0.45 });
  const skinMat = mat(0x5a4636, { roughness: 0.9 });   // matte display-form finish instead of skin

  // Helper for mannequin arms and legs
  function limb(start, end, radius, material) {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const direction = new THREE.Vector3().subVectors(b, a);
    const length = direction.length();

    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.82, radius, length, 10),
      material
    );

    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize()
    );

    mannequin.add(mesh);
    return mesh;
  }

  // Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.08, 0.17, 12),
    skinMat
  );
  neck.position.set(0, 2.08, 0);
  mannequin.add(neck);

  // Head
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 12),
    skinMat
  );
  head.scale.set(0.88, 1.18, 0.9);
  head.position.set(0, 2.29, 0);
  mannequin.add(head);

  // Torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.29, 0.82, 16),
    bodyMat
  );
  torso.position.set(0, 1.62, 0);
  mannequin.add(torso);

  // Shoulders
  const shoulders = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 12),
    bodyMat
  );
  shoulders.scale.set(0.32, 0.15, 0.15);
  shoulders.position.set(0, 1.99, 0);
  mannequin.add(shoulders);

  // ---------- JACKET ----------
  const jacketShape = new THREE.Shape();
  jacketShape.moveTo(-0.29, 0.38);
  jacketShape.lineTo(-0.37, 0.30);
  jacketShape.lineTo(-0.27, -0.40);
  jacketShape.lineTo(0.27, -0.40);
  jacketShape.lineTo(0.37, 0.30);
  jacketShape.lineTo(0.29, 0.38);
  jacketShape.lineTo(0.16, 0.42);
  jacketShape.lineTo(-0.16, 0.42);
  jacketShape.closePath();

  const jacketGeo = new THREE.ExtrudeGeometry(jacketShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012
  });

  const jacket = new THREE.Mesh(jacketGeo, jacketMat);
  jacket.position.set(0, 1.63, 0.075);
  mannequin.add(jacket);

  // Shirt front
  const shirtShape = new THREE.Shape();
  shirtShape.moveTo(-0.11, 0.35);
  shirtShape.lineTo(0, 0.22);
  shirtShape.lineTo(0.11, 0.35);
  shirtShape.lineTo(0.07, -0.25);
  shirtShape.lineTo(-0.07, -0.25);
  shirtShape.closePath();

  const shirt = new THREE.Mesh(
    new THREE.ShapeGeometry(shirtShape),
    shirtMat
  );
  shirt.position.set(0, 1.63, 0.205);
  mannequin.add(shirt);

  // Lapels
  const leftLapelShape = new THREE.Shape();
  leftLapelShape.moveTo(-0.25, 0.38);
  leftLapelShape.lineTo(-0.04, 0.17);
  leftLapelShape.lineTo(-0.13, -0.10);
  leftLapelShape.lineTo(-0.30, 0.25);
  leftLapelShape.closePath();

  const rightLapelShape = new THREE.Shape();
  rightLapelShape.moveTo(0.25, 0.38);
  rightLapelShape.lineTo(0.04, 0.17);
  rightLapelShape.lineTo(0.13, -0.10);
  rightLapelShape.lineTo(0.30, 0.25);
  rightLapelShape.closePath();

  const leftLapel = new THREE.Mesh(
    new THREE.ShapeGeometry(leftLapelShape),
    lapelMat
  );
  leftLapel.position.set(0, 1.63, 0.22);
  mannequin.add(leftLapel);

  const rightLapel = new THREE.Mesh(
    new THREE.ShapeGeometry(rightLapelShape),
    lapelMat
  );
  rightLapel.position.set(0, 1.63, 0.22);
  mannequin.add(rightLapel);

  // Tie
  const tieShape = new THREE.Shape();
  tieShape.moveTo(-0.045, 0.16);
  tieShape.lineTo(0.045, 0.16);
  tieShape.lineTo(0.025, -0.27);
  tieShape.lineTo(0, -0.34);
  tieShape.lineTo(-0.025, -0.27);
  tieShape.closePath();

  const tie = new THREE.Mesh(
    new THREE.ShapeGeometry(tieShape),
    tieMat
  );
  tie.position.set(0, 1.62, 0.225);
  mannequin.add(tie);

  // Jacket buttons
  const buttonMat = mat(0xc9a24d, {
    metalness: 0.7,
    roughness: 0.35
  });

  for (let i = 0; i < 3; i++) {
    const button = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 8, 6),
      buttonMat
    );

    button.position.set(
      0.12,
      1.58 - i * 0.13,
      0.235
    );

    mannequin.add(button);
  }

  // Jacket pocket details
  box(mannequin, 0.12, 0.018, 0.018, -0.22, 1.64, 0.23, lapelMat);
  box(mannequin, 0.12, 0.018, 0.018, 0.22, 1.64, 0.23, lapelMat);

  // ---------- ARMS ----------
  limb([-0.29, 1.96, 0], [-0.38, 1.58, 0.015], 0.085, jacketMat);
  limb([-0.38, 1.58, 0.015], [-0.35, 1.25, 0.07], 0.065, jacketMat);

  limb([0.29, 1.96, 0], [0.38, 1.58, 0.015], 0.085, jacketMat);
  limb([0.38, 1.58, 0.015], [0.35, 1.25, 0.07], 0.065, jacketMat);

  // Hands
  for (const x of [-0.35, 0.35]) {
    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      skinMat
    );
    hand.position.set(x, 1.18, 0.07);
    mannequin.add(hand);
  }

  // ---------- TROUSERS ----------
  limb([-0.13, 1.24, 0], [-0.14, 0.57, 0.02], 0.105, trouserMat);
  limb([0.13, 1.24, 0], [0.14, 0.57, 0.02], 0.105, trouserMat);

  // Shoes
  for (const x of [-0.14, 0.14]) {
    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.09, 0.32),
      shoeMat
    );
    shoe.position.set(x, 0.51, 0.09);
    mannequin.add(shoe);
  }

  // Mannequin stand
  const standMat = mat(0xc9a24d, {
    metalness: 0.8,
    roughness: 0.3
  });

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.035, 0.42, 10),
    standMat
  );
  pole.position.set(0, 0.27, 0);
  mannequin.add(pole);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.23, 0.045, 20),
    woodDark
  );
  base.position.set(0, 0.045, 0);
  mannequin.add(base);

  // ---------- DISPLAY SHELF (divides upper Style bay from lower Accessories drawer) ----------
  box(g, 2.24, 0.05, 0.94, 0, 0.59, 0.0, woodDark);
  box(g, 2.24, 0.025, 0.04, 0, 0.59, 0.48, brass);

  // Decorative gold trim
  box(g, 0.025, 1.92, 0.025, 1.08, 1.69, -0.35, mirrorFrame);
  box(g, 0.025, 1.92, 0.025, -1.13, 1.69, -0.35, mirrorFrame);

}, 'STYLE', { drawer: 'accessories' });

  // iron on the left wall: the "Iron & Info" station (ironing guide, reviews, FAQ, terms, privacy)
  const ironWall = new THREE.Group();
  box(ironWall, 2.6, 2.0, 0.06, 0, 1.75, 0, wood); box(ironWall, 2.4, 1.8, 0.03, 0, 1.75, 0.04, mat(0x34221a));
  box(ironWall, 1.6, 0.06, 0.55, 0, 1.15, 0.28, woodDark);   // shelf
  const sole = new THREE.Shape(); sole.moveTo(-0.4, -0.2); sole.lineTo(0.15, -0.2); sole.lineTo(0.42, 0); sole.lineTo(0.15, 0.2); sole.lineTo(-0.4, 0.2); sole.closePath();
  const soleMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(sole, { depth: 0.04, bevelEnabled: false }), mat(0xb9bcc4, { metalness: 0.85, roughness: 0.3 }));
  soleMesh.rotation.x = -Math.PI / 2; soleMesh.position.set(0, 1.18, 0.28); ironWall.add(soleMesh);
  const shell = new THREE.Shape(); shell.moveTo(-0.36, -0.17); shell.lineTo(0.12, -0.17); shell.lineTo(0.36, 0); shell.lineTo(0.12, 0.17); shell.lineTo(-0.36, 0.17); shell.closePath();
  const shellMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shell, { depth: 0.14, bevelEnabled: false }), mat(0x7a1f2b, { roughness: 0.5 }));
  shellMesh.rotation.x = -Math.PI / 2; shellMesh.position.set(0, 1.22, 0.28); ironWall.add(shellMesh);
  box(ironWall, 0.05, 0.2, 0.05, -0.28, 1.46, 0.28, woodDark); box(ironWall, 0.05, 0.2, 0.05, 0.05, 1.46, 0.28, woodDark); box(ironWall, 0.4, 0.05, 0.07, -0.12, 1.58, 0.28, woodDark);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16), brass); dial.position.set(0.22, 1.37, 0.28); ironWall.add(dial);
  [['REVIEWS', -0.8, 2.35, 0.03], ['FAQ', -0.25, 2.4, -0.04], ['TERMS', 0.3, 2.35, 0.05], ['PRIVACY', 0.85, 2.4, -0.03]].forEach(([t, x, y, rz]) => {
    const note = textPlane(t, 0.5, 0.34, { bg: '#efe6d2', color: '#3a2418', size: 40 }); note.position.set(x, y, 0.07); note.rotation.z = rz; ironWall.add(note);
  });
  const il = textPlane('IRON & INFO', 2.4, 0.5, { size: 56 }); il.position.set(0, 3.1, 0.05); ironWall.add(il);
  ironWall.position.set(-3.9, 0, -7); ironWall.rotation.y = Math.PI / 2; scene.add(ironWall);

  // saved-looks board on the right wall: six card slots that fill with the colour of each saved suit
  const board = new THREE.Group();
  box(board, 2.6, 1.8, 0.06, 0, 1.7, 0, wood); box(board, 2.4, 1.6, 0.03, 0, 1.7, 0.04, mat(0x8a6a45));
  const slots = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x5a432f });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.62), m); card.position.set(-0.75 + (i % 3) * 0.75, 2.02 - Math.floor(i / 3) * 0.78, 0.07); board.add(card); slots.push(m);
  }
  const bl = textPlane('SAVED LOOKS', 2.4, 0.5, { size: 56 }); bl.position.set(0, 2.9, 0.05); board.add(bl);
  board.position.set(3.9, 0, -7); board.rotation.y = -Math.PI / 2; scene.add(board);
  function setLooks(colors) {
    slots.forEach((m, i) => { if (colors[i]) m.color.set(colors[i]); else m.color.set(0x5a432f); });
  }
  const wlabel = textPlane('WINDOW', 1.6, 0.4, { size: 56 }); wlabel.position.set(0, 3.2, -13.88 + DZ); scene.add(wlabel);


  // ---------- FURNITURE: boutique details that fill the room (walls first, then the middle) ----------
  const leather = mat(0x5a2a1c, { roughness: 0.36, metalness: 0.05 });
  const cream = mat(0xe8dcc0, { roughness: 0.9 });
  const leafGreen = mat(0x2f5a3a, { roughness: 0.9 });
  const potMat = mat(0x3a2a22, { roughness: 0.7 });
  const frameMat = mat(0x8a6a3a, { metalness: 0.5, roughness: 0.45 });
  const artTex = canvasTex(256, 320, (g, w, h) => {   // a simple abstract painting in the brand colours
    g.fillStyle = '#2b1a12'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a1f2b'; g.fillRect(24, 30, 130, 170);
    g.fillStyle = '#c9a24d'; g.beginPath(); g.arc(170, 210, 58, 0, 7); g.fill();
    g.fillStyle = '#e8d9b8'; g.fillRect(40, 235, 110, 12);
  });
  function plant(x, z, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.15 * s, 0.4 * s, 10), potMat); p.position.y = 0.2 * s; g.add(p);
    [[0, 0.95, 0, 0.3], [0.14, 0.75, 0.05, 0.2], [-0.14, 0.8, -0.05, 0.22]].forEach(([dx, y, dz, r]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(r * s, 8, 6), leafGreen); b.position.set(dx * s, y * s, dz * s); g.add(b);
    });
  }
  function frameArt(x, y, z, ry, w, h) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    box(g, w + 0.1, h + 0.1, 0.05, 0, 0, 0, frameMat);
    const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.9 })); art.position.z = 0.03; g.add(art);
  }
  // right wall near the door: bench with a picture above it
  box(scene, 0.5, 0.12, 1.3, 3.65, 0.46, -1.3, leather);
  [[-0.55, 0.2], [-0.55, -0.2], [0.55, 0.2], [0.55, -0.2]].forEach(([dz, dx]) => box(scene, 0.06, 0.4, 0.06, 3.65 + dx, 0.2, -1.3 + dz, woodDark));
  frameArt(3.95, 1.75, -1.3, -Math.PI / 2, 0.9, 1.2);
  // left wall near the door: shoe shelf
  box(scene, 0.5, 1.25, 0.04, -3.9 + 0.25, 0.625, -1.3 - 0.63, wood); box(scene, 0.5, 1.25, 0.04, -3.9 + 0.25, 0.625, -1.3 + 0.63, wood);
  box(scene, 0.04, 1.25, 1.3, -3.9 + 0.02, 0.625, -1.3, woodDark);
  [0.04, 0.46, 0.88, 1.24].forEach((y) => box(scene, 0.5, 0.04, 1.3, -3.65, y, -1.3, wood));
  [0.06, 0.48, 0.9].forEach((y, r) => { for (let i = 0; i < 4; i++) { const col = [0x1a1a1a, 0x5a2a1c, 0x8a6a3a, 0x2a1a14][(i + r) % 4]; box(scene, 0.34, 0.09, 0.1, -3.62, y + 0.07, -1.3 - 0.46 + i * 0.3, mat(col)); box(scene, 0.34, 0.09, 0.1, -3.62, y + 0.07, -1.3 - 0.46 + i * 0.3 + 0.11, mat(col)); } });
  // jacket on a valet stand by the entrance, and a plant opposite
  const valet = new THREE.Group(); valet.position.set(-2.4, 0, -2.4); scene.add(valet);
  const vbase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.04, 14), woodDark); vbase.position.y = 0.02; valet.add(vbase);
  const vpole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 8), brass); vpole.position.y = 0.8; valet.add(vpole);
  box(valet, 0.5, 0.03, 0.03, 0, 1.52, 0, brass);
  box(valet, 0.46, 0.62, 0.12, 0, 1.2, 0, mat(0x2b2f3a)); box(valet, 0.16, 0.5, 0.04, 0, 1.25, 0.07, cream);
  plant(2.4, -2.4);
  // the middle: display table on a rug, with folded shirts and rolled ties
  box(scene, 2.0, 0.006, 1.5, 0, 0.03, -5.6, mat(0xd8c9a8, { roughness: 1 })); box(scene, 1.8, 0.006, 1.3, 0, 0.036, -5.6, mat(0x5a1a24, { roughness: 1 }));
  box(scene, 1.0, 0.06, 0.7, 0, 0.88, -5.6, wood); box(scene, 0.9, 0.04, 0.6, 0, 0.3, -5.6, woodDark);
  [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]].forEach(([dx, dz]) => box(scene, 0.06, 0.88, 0.06, dx, 0.44, -5.6 + dz, woodDark));
  [0xf1e7d6, 0x8fa4c4, 0xe8dcc0].forEach((c, i) => box(scene, 0.34, 0.05, 0.28, -0.25, 0.94 + i * 0.055, -5.6, mat(c, { roughness: 0.95 })));
  [0x7a1f2b, 0x1f2a44, 0x3a5a40, 0x8a6a3a].forEach((c, i) => { const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 10), mat(c)); roll.rotation.x = Math.PI / 2; roll.position.set(0.12 + (i % 2) * 0.14, 0.95, -5.6 - 0.12 + Math.floor(i / 2) * 0.24); scene.add(roll); });
  // back wall: a picture on each side of the window, and a plant in each corner
  frameArt(-2.95, 1.9, -D + 0.12, 0, 0.8, 1.1); frameArt(2.95, 1.9, -D + 0.12, 0, 0.8, 1.1);
  plant(-3.3, -D + 0.6, 1.3); plant(3.3, -D + 0.6, 1.3);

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

  // ---------- REALISM: contact shadows, architectural trim, window glass & tailor props ----------
  const shadowTex = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, w * 0.08, w / 2, h / 2, w * 0.5);
    r.addColorStop(0, 'rgba(8, 4, 2, 0.62)');
    r.addColorStop(0.65, 'rgba(8, 4, 2, 0.25)');
    r.addColorStop(1, 'rgba(8, 4, 2, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  function contactShadow(x, z, w, d, y = 0.004) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    scene.add(m);
  }

  // Ground every piece of furniture & corner plant
  contactShadow(0, -5.6, 1.35, 1.05, 0.041);   // display table on rug
  contactShadow(3.65, -1.3, 0.72, 1.52);        // leather bench
  contactShadow(-3.65, -1.3, 0.72, 1.52);       // shoe shelf
  contactShadow(-2.4, -2.4, 0.68, 0.68);        // valet stand
  contactShadow(2.4, -2.4, 0.65, 0.65);         // front-right plant
  contactShadow(-3.3, -D + 0.6, 0.85, 0.85);    // back-left plant
  contactShadow(3.3, -D + 0.6, 0.85, 0.85);     // back-right plant

  // Tufted buttons along the leather bench cushion
  const buttonMat = mat(0x2d120b, { roughness: 0.4 });
  [-0.38, 0, 0.38].forEach((dz) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), buttonMat);
    btn.scale.set(1, 0.45, 1);
    btn.position.set(3.65, 0.522, -1.3 + dz);
    scene.add(btn);
  });

  // Perimeter wooden skirting boards (baseboards) so walls meet the floor cleanly
  box(scene, 0.04, 0.13, D - 0.1, -3.96, 0.065, -D / 2, woodDark);
  box(scene, 0.04, 0.13, D - 0.1, 3.96, 0.065, -D / 2, woodDark);
  box(scene, 7.9, 0.13, 0.04, 0, 0.065, -D + 0.04, woodDark);

  // Subtle reflective glass pane & wooden mullions inside the back window
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.45),
    new THREE.MeshPhysicalMaterial({
      color: 0xffe8cc,
      transparent: true,
      opacity: 0.13,
      roughness: 0.08,
      metalness: 0.1,
      reflectivity: 0.9,
      depthWrite: false,
    })
  );
  glassPane.position.set(0, 1.88, -D + 0.04);
  scene.add(glassPane);
  box(scene, 0.035, 1.45, 0.035, 0, 1.88, -D + 0.05, woodDark);
  box(scene, 2.35, 0.035, 0.035, 0, 1.88, -D + 0.05, woodDark);

  // Tailor's props on the display table: fabric swatch cards, brass shears & measuring tape
  const swatchColors = [0x1c2536, 0x3b4438, 0x5c1f28, 0x3a3a3e, 0xc8b99e];
  swatchColors.forEach((col, i) => {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.004, 0.15),
      mat(col, { roughness: 0.92 })
    );
    card.position.set(-0.22 + i * 0.018, 0.914 + i * 0.0045, -5.33 + i * 0.012);
    card.rotation.y = -0.35 + i * 0.14;
    scene.add(card);
  });

  // Brass tailor shears resting beside the ties
  const shearMat = mat(0xd4af5a, { metalness: 0.85, roughness: 0.22 });
  [-0.22, 0.22].forEach((ang, idx) => {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.004, 0.19), shearMat);
    blade.position.set(0.24, 0.914 + idx * 0.003, -5.78);
    blade.rotation.y = 0.4 + ang;
    scene.add(blade);
  });

  // Tailor's measuring tape draped across the front-left corner of the table
  const tapeTex = canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#e7d7b1';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a1a12';
    for (let x = 4; x < w; x += 8) {
      g.fillRect(x, 0, 2, x % 32 === 4 ? 16 : 9);
    }
  });
  const tapeMat = new THREE.MeshStandardMaterial({ map: tapeTex, roughness: 0.75 });
  const tapeTop = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.003, 0.26), tapeMat);
  tapeTop.position.set(-0.38, 0.913, -5.36);
  tapeTop.rotation.y = 0.18;
  scene.add(tapeTop);
  const tapeDrop = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.18, 0.003), tapeMat);
  tapeDrop.position.set(-0.402, 0.822, -5.245);
  scene.add(tapeDrop);

  function openEntrance(done) {
    tween(1.4, (k) => { doorL.rotation.y = 1.65 * k; doorR.rotation.y = -1.65 * k; }, done);
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.fov = fovFor(w / h); camera.updateProjectionMatrix();
  }
  function dispose() {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      mats.forEach((m) => {
        materials.add(m);
        if (m.map) textures.add(m.map);
      });
    });
    textures.forEach((t) => t.dispose());
    materials.forEach((m) => m.dispose());
    geometries.forEach((g) => g.dispose());
    renderer.dispose();
  }
  return { renderer, scene, camera, cupboards, setLooks, openEntrance, resize, dispose, render: () => { tick(); renderer.render(scene, camera); } };
}
// ROOM-CHANGE-APPLIED

// POLISH-APPLIED

// REALISM-APPLIED
