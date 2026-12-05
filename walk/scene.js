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
  scene.background = new THREE.Color(0x120c09);
  scene.fog = new THREE.Fog(0x120c09, 12, 26);
  const fovFor = (a) => (a >= 1 ? 65 : Math.min(100, 65 + (1 - a) * 55));   // wider view on portrait phones
  const camera = new THREE.PerspectiveCamera(fovFor(initW / initH), initW / initH, 0.1, 60);
  camera.rotation.order = 'YXZ';
  camera.position.set(OUTSIDE.x, EYE_HEIGHT, OUTSIDE.z);

  // lights (kept few so phones stay smooth)
  scene.add(new THREE.HemisphereLight(0xffe9cc, 0x2a1a12, 0.55));
  [[0, 3.1, -3, 14], [0, 3.1, -8, 14], [0, 3.1, -12, 10]].forEach(([x, y, z, i]) => {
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
  const floorTex = woodTex.clone(); floorTex.repeat.set(4, 7); floorTex.needsUpdate = true;
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2b1a12'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  const floorM = mat(0xffffff, { map: floorTex, roughness: 0.6 });
  const wallM = (rx, ry) => { const t = wallTex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return mat(0xffffff, { map: t, side: THREE.DoubleSide }); };
  const wood = mat(0x4a2f21), woodDark = mat(0x24150f), inner = mat(0x2f1d14), brass = mat(0xc9a24d, { metalness: 0.8, roughness: 0.35 });

  // floor, ceiling, side walls
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -7); scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), mat(0x1c110b)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -7); scene.add(ceil);
  [[-4, Math.PI / 2], [4, -Math.PI / 2]].forEach(([x, ry]) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(14, H), wallM(5, 1.3)); w.rotation.y = ry; w.position.set(x, H / 2, -7); scene.add(w);
  });
  // ground outside
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mat(0x1b1511)); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, 18); scene.add(ground);

  // entrance wall with a doorway (x -0.8..0.8, y 0..2.4)
  const front = new THREE.Group(); scene.add(front);
  const fm = wallM(1.2, 1.3);
  box(front, 3.2, H, 0.2, -2.4, H / 2, 0, fm); box(front, 3.2, H, 0.2, 2.4, H / 2, 0, fm); box(front, 1.6, H - 2.4, 0.2, 0, 2.4 + (H - 2.4) / 2, 0, fm);
  box(front, 0.12, 2.4, 0.24, -0.86, 1.2, 0, woodDark); box(front, 0.12, 2.4, 0.24, 0.86, 1.2, 0, woodDark); box(front, 1.84, 0.12, 0.24, 0, 2.46, 0, woodDark);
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
  const back = new THREE.Group(); scene.add(back);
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
  const wl = new THREE.PointLight(0xffb27a, 6, 7, 1.6); wl.position.set(0, 2, -12.6); scene.add(wl);
  
  // ---------- PREMIUM BOUTIQUE DETAILS ----------

  const carpetMat = mat(0x481923, { roughness: 1 });
  const carpetGold = mat(0xc9a24d, {
    metalness: 0.65,
    roughness: 0.4
  });

  // ---------- CENTRAL CARPET RUNNER ----------
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(2.25, 11.8),
    carpetMat
  );
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0, 0.018, -7.1);
  scene.add(runner);

  // Carpet borders
  box(scene, 0.025, 0.012, 11.8, -1.09, 0.027, -7.1, carpetGold);
  box(scene, 0.025, 0.012, 11.8, 1.09, 0.027, -7.1, carpetGold);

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
  box(scene, 0.08, 0.07, 13.8, -3.84, 3.48, -7, ceilingTrim);
  box(scene, 0.08, 0.07, 13.8, 3.84, 3.48, -7, ceilingTrim);

  // Decorative ceiling beams
  for (const z of [-2.2, -5.5, -8.8, -12.1]) {
    box(scene, 7.65, 0.075, 0.11, 0, 3.48, z, woodDark);

    // Gold centre detail
    box(scene, 0.035, 0.012, 0.11, 0, 3.435, z, carpetGold);
  }

  // ---------- WINDOW CURTAINS ----------
  const curtainMat = mat(0x451c26, { roughness: 0.95 });
  const curtainFold = mat(0x602733, { roughness: 0.95 });

  // Curtain panels
  box(scene, 0.38, 1.65, 0.09, -1.19, 1.85, -13.79, curtainMat);
  box(scene, 0.38, 1.65, 0.09, 1.19, 1.85, -13.79, curtainMat);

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
        -13.735,
        curtainFold
      );
    }
  }

  // Curtain rail and finials
  box(scene, 3.05, 0.055, 0.055, 0, 2.72, -13.70, carpetGold);

  for (const x of [-1.57, 1.57]) {
    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      carpetGold
    );
    finial.position.set(x, 2.72, -13.70);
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
    for (const z of [-3.7, -10.5]) {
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
  for (const z of [-3.2, -11.8]) {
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
  const skinMat = mat(0xc49a78, { roughness: 0.95 });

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
  ironWall.position.set(-3.9, 0, -9); ironWall.rotation.y = Math.PI / 2; scene.add(ironWall);

  // saved-looks board on the right wall: six card slots that fill with the colour of each saved suit
  const board = new THREE.Group();
  box(board, 2.6, 1.8, 0.06, 0, 1.7, 0, wood); box(board, 2.4, 1.6, 0.03, 0, 1.7, 0.04, mat(0x8a6a45));
  const slots = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x5a432f });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.62), m); card.position.set(-0.75 + (i % 3) * 0.75, 2.02 - Math.floor(i / 3) * 0.78, 0.07); board.add(card); slots.push(m);
  }
  const bl = textPlane('SAVED LOOKS', 2.4, 0.5, { size: 56 }); bl.position.set(0, 2.9, 0.05); board.add(bl);
  board.position.set(3.9, 0, -9); board.rotation.y = -Math.PI / 2; scene.add(board);
  function setLooks(colors) {
    slots.forEach((m, i) => { if (colors[i]) m.color.set(colors[i]); else m.color.set(0x5a432f); });
  }
  const wlabel = textPlane('WINDOW', 1.6, 0.4, { size: 56 }); wlabel.position.set(0, 3.2, -13.88); scene.add(wlabel);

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
  return { renderer, scene, camera, cupboards, setLooks, openEntrance, resize, dispose, render: () => renderer.render(scene, camera) };
}