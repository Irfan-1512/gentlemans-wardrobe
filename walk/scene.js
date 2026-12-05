import * as THREE from 'three';
import { EYE_HEIGHT, OUTSIDE } from './hotspots.js';
// ---------- tiny tween helper (shared with controls.js) ----------
const tweens = [];
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function tween(dur, fn, done) { tweens.push({ t: 0, dur: reduced ? 0.001 : Math.max(dur, 0.001), fn, done }); }
export function stepTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i]; w.t += dt;
    const k = Math.min(w.t / w.dur, 1);
    w.fn(ease(k));
    if (k >= 1) { tweens.splice(i, 1); if (w.done) w.done(); }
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
  const renderer = new THREE.WebGLRenderer({ antialias: !opts.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1 : 1.5));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120c09);
  scene.fog = new THREE.Fog(0x120c09, 12, 26);
  const fovFor = (a) => (a >= 1 ? 65 : Math.min(100, 65 + (1 - a) * 55));   // wider view on portrait phones
  const camera = new THREE.PerspectiveCamera(fovFor(host.clientWidth / host.clientHeight), host.clientWidth / host.clientHeight, 0.1, 60);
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

    // cupboards (built facing +z, then turned to face the room)
  const cupboards = {};
  const fallbackColors = [0x2a2a2a, 0x1f2a44, 0x111111, 0x8a8a8a, 0x556b2f, 0x2c4a8a, 0x5a1a24, 0x1f4a35, 0x4a3426, 0x2e2e36, 0x3a3f4a, 0xe8dcc0, 0xb98f5a, 0x3b6ea5, 0x59626b];
  function makeCupboard(id, side, z, fill, label, opts = {}) {
    const g = new THREE.Group();
    box(g, 2.4, 0.1, 1.0, 0, 0.05, 0, woodDark); box(g, 2.4, 0.1, 1.0, 0, 2.85, 0, wood);
    box(g, 0.08, 2.8, 1.0, -1.16, 1.4, 0, wood); box(g, 0.08, 2.8, 1.0, 1.16, 1.4, 0, wood);
    box(g, 2.4, 2.8, 0.06, 0, 1.4, -0.47, inner);
    fill(g);
    const doorH = opts.drawer ? 2.15 : 2.75, doorY = opts.drawer ? 1.7 : 1.45;   // with a drawer the doors start higher
    function door(px, dir) {
      const p = new THREE.Group(); p.position.set(px, doorY, 0.5); g.add(p);
      box(p, 1.2, doorH, 0.05, dir * -0.6, 0, 0, wood); box(p, 0.9, doorH - 0.45, 0.02, dir * -0.6, 0, 0.035, woodDark); box(p, 0.05, 0.25, 0.05, dir * -1.05, 0, 0.06, brass);
      return p;
    }
    const dl = door(-1.2, -1), dr = door(1.2, 1);
    const lb = textPlane(label, 2.2, 0.5, { size: 64 }); lb.position.set(0, 3.25, 0.5); g.add(lb);
    g.position.set(side * 3.5, 0, z); g.rotation.y = -side * Math.PI / 2;
    scene.add(g);
    cupboards[id] = { open: false, set(open) {
      if (this.open === open) return; this.open = open;
      const a0l = dl.rotation.y, a0r = dr.rotation.y, a1l = open ? -1.75 : 0, a1r = open ? 1.75 : 0;
      tween(0.7, (k) => { dl.rotation.y = a0l + (a1l - a0l) * k; dr.rotation.y = a0r + (a1r - a0r) * k; });
    } };
    if (opts.drawer) {   // a drawer under the doors that slides out toward you
      const drawer = new THREE.Group(); drawer.position.set(0, 0.34, 0.0); g.add(drawer);
      box(drawer, 2.2, 0.4, 0.05, 0, 0, 0.5, wood); box(drawer, 0.6, 0.04, 0.05, 0, 0, 0.55, brass);
      box(drawer, 2.1, 0.04, 0.9, 0, -0.16, 0.05, woodDark);
      box(drawer, 0.04, 0.2, 0.9, -1.03, -0.06, 0.05, woodDark); box(drawer, 0.04, 0.2, 0.9, 1.03, -0.06, 0.05, woodDark); box(drawer, 2.1, 0.2, 0.04, 0, -0.06, -0.4, woodDark);
      const cols = [0xc9a24d, 0x1f2a44, 0x6b1a1a, 0x24150f, 0x3a5a40, 0x8a6a3a, 0xd8c9a8, 0x2a2a2a];
      for (let i = 0; i < 8; i++) box(drawer, 0.18, 0.08, 0.42, -0.9 + i * 0.26, -0.1, 0.0 + (i % 2) * 0.12, mat(cols[i]));
      cupboards[opts.drawer] = { open: false, set(open) {
        if (this.open === open) return; this.open = open;
        const z0 = drawer.position.z, z1 = open ? 0.55 : 0;
        tween(0.6, (k) => { drawer.position.z = z0 + (z1 - z0) * k; });
      } };
    }
  }
  makeCupboard('suits', -1, -4, (g) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), brass); rail.rotation.z = Math.PI / 2; rail.position.set(0, 2.45, 0); g.add(rail);
    const n = 15;
    for (let i = 0; i < n; i++) {
      const c = outfits && outfits[i] && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(outfits[i].swatch || '') ? new THREE.Color(outfits[i].swatch) : new THREE.Color(fallbackColors[i % 15]);
      const x = -1.02 + i * (2.04 / (n - 1));
      const jacket = box(g, 0.1, 0.95, 0.4, x, 1.85, 0, mat(c)); jacket.rotation.y = 0.18;
      box(g, 0.02, 0.1, 0.02, x, 2.38, 0, brass);
    }
  }, 'SUITS');
  makeCupboard('style', 1, -4, (g) => {
    box(g, 1.5, 2.3, 0.03, 0, 1.45, -0.42, mat(0xaec3cf, { metalness: 0.9, roughness: 0.08 }));
    box(g, 1.6, 0.06, 0.05, 0, 2.62, -0.4, brass); box(g, 1.6, 0.06, 0.05, 0, 0.28, -0.4, brass);
    const form = mat(0x6b1a1a); const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.9, 16), form); torso.position.set(0, 1.35, 0.05); g.add(torso);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.15, 12), form); neck.position.set(0, 1.88, 0.05); g.add(neck);
    box(g, 0.05, 1.0, 0.05, 0, 0.55, 0.05, brass);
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
    const w = host.clientWidth, h = host.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.fov = fovFor(w / h); camera.updateProjectionMatrix();
  }
  return { renderer, scene, camera, cupboards, setLooks, openEntrance, resize, render: () => renderer.render(scene, camera) };
}