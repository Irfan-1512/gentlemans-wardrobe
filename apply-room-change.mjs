// Shortens the walk room (14 m to 9.5 m), adds furniture in the middle and by the walls, and adds simple collisions.
// Run once from the repo root:  node apply-room-change.mjs
// It edits walk/scene.js, walk/hotspots.js and walk/controls.js, and stops without saving if any expected line is missing.
import fs from 'node:fs';

function edit(file, steps) {
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes('// ROOM-CHANGE-APPLIED')) { console.log(file + ': already applied, skipped'); return; }
  for (const [from, to] of steps) {
    if (!s.includes(from)) { console.error('STOPPED. Could not find this text in ' + file + ':\n' + from); process.exit(1); }
    s = s.split(from).join(to);
  }
  fs.writeFileSync(file, s + '\n// ROOM-CHANGE-APPLIED\n');
  console.log(file + ': updated');
}

const FURNITURE = `
  // ---------- FURNITURE: boutique details that fill the room (walls first, then the middle) ----------
  const leather = mat(0x5a2a1c, { roughness: 0.55 });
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
`;

edit('walk/scene.js', [
  ['const H = 3.6;', 'const H = 3.6;\nconst DZ = 4.5;        // how much shorter the room is than the original 14 m\nconst D = 14 - DZ;     // room depth in metres (door at z=0, back wall at z=-D)'],
  ['[[0, 3.1, -3, 14], [0, 3.1, -8, 14], [0, 3.1, -12, 10]]', '[[0, 3.1, -2.5, 14], [0, 3.1, -5.5, 14], [0, 3.1, -8.2, 10]]'],
  ['floorTex.repeat.set(4, 7)', 'floorTex.repeat.set(4, D / 2)'],
  ['new THREE.PlaneGeometry(8, 14), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -7)', 'new THREE.PlaneGeometry(8, D), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -D / 2)'],
  ['new THREE.PlaneGeometry(8, 14), mat(0x1c110b)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -7)', 'new THREE.PlaneGeometry(8, D), mat(0x1c110b)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -D / 2)'],
  ['new THREE.PlaneGeometry(14, H), wallM(5, 1.3)); w.rotation.y = ry; w.position.set(x, H / 2, -7)', 'new THREE.PlaneGeometry(D, H), wallM(5 * D / 14, 1.3)); w.rotation.y = ry; w.position.set(x, H / 2, -D / 2)'],
  ['const back = new THREE.Group(); scene.add(back);', 'const back = new THREE.Group(); back.position.z = DZ; scene.add(back);   // built for a 14 m room, then moved forward'],
  ['wl.position.set(0, 2, -12.6)', 'wl.position.set(0, 2, -12.6 + DZ)'],
  ['new THREE.PlaneGeometry(2.25, 11.8),', 'new THREE.PlaneGeometry(2.25, D - 2.2),'],
  ['runner.position.set(0, 0.018, -7.1);', 'runner.position.set(0, 0.018, -(D + 1.2) / 2);'],
  ['box(scene, 0.025, 0.012, 11.8, -1.09, 0.027, -7.1, carpetGold);', 'box(scene, 0.025, 0.012, D - 2.2, -1.09, 0.027, -(D + 1.2) / 2, carpetGold);'],
  ['box(scene, 0.025, 0.012, 11.8, 1.09, 0.027, -7.1, carpetGold);', 'box(scene, 0.025, 0.012, D - 2.2, 1.09, 0.027, -(D + 1.2) / 2, carpetGold);'],
  ['box(scene, 0.08, 0.07, 13.8, -3.84, 3.48, -7, ceilingTrim);', 'box(scene, 0.08, 0.07, D - 0.2, -3.84, 3.48, -D / 2, ceilingTrim);'],
  ['box(scene, 0.08, 0.07, 13.8, 3.84, 3.48, -7, ceilingTrim);', 'box(scene, 0.08, 0.07, D - 0.2, 3.84, 3.48, -D / 2, ceilingTrim);'],
  ['for (const z of [-2.2, -5.5, -8.8, -12.1]) {', 'for (const z of [-2.2, -5.0, -7.8]) {'],
  ['-13.79, curtainMat', '-13.79 + DZ, curtainMat'],
  ['        -13.735,\n', '        -13.735 + DZ,\n'],
  ['box(scene, 3.05, 0.055, 0.055, 0, 2.72, -13.70, carpetGold);', 'box(scene, 3.05, 0.055, 0.055, 0, 2.72, -13.70 + DZ, carpetGold);'],
  ['finial.position.set(x, 2.72, -13.70);', 'finial.position.set(x, 2.72, -13.70 + DZ);'],
  ['for (const z of [-3.7, -10.5]) {', 'for (const z of [-5.45, -8.9]) {'],
  ['for (const z of [-3.2, -11.8]) {', 'for (const z of [-3.2, -8.4]) {'],
  ['ironWall.position.set(-3.9, 0, -9)', 'ironWall.position.set(-3.9, 0, -7)'],
  ['board.position.set(3.9, 0, -9)', 'board.position.set(3.9, 0, -7)'],
  ['wlabel.position.set(0, 3.2, -13.88)', 'wlabel.position.set(0, 3.2, -13.88 + DZ)'],
  ['\n  function openEntrance(done) {', FURNITURE + '\n  function openEntrance(done) {'],
]);

edit('walk/hotspots.js', [
  ['z=-14 at the window', 'z=-9.5 at the window'],
  ['x: -1.6, z: -9,    yaw:  Math.PI / 2 }', 'x: -1.6, z: -7,    yaw:  Math.PI / 2 }'],
  ['x:  1.6, z: -9,    yaw: -Math.PI / 2 }', 'x:  1.6, z: -7,    yaw: -Math.PI / 2 }'],
  ['x:  0,   z: -11.8, yaw: 0 }', 'x:  0,   z: -6.7,  yaw: 0 }'],
  ['minZ: -13, maxZ: -0.9 };', 'minZ: -8.6, maxZ: -0.9 };\n// Solid furniture the visitor cannot walk through: rectangles { x0, x1, z0, z1 } on the floor.\nexport const OBSTACLES = [\n  { x0: -2.7, x1: -2.1, z0: -2.7, z1: -2.1 },     // valet stand\n  { x0: 2.1, x1: 2.7, z0: -2.7, z1: -2.1 },       // plant\n  { x0: -0.65, x1: 0.65, z0: -6.05, z1: -5.15 },  // display table\n];'],
]);

edit('walk/controls.js', [
  ["import { BOUNDS, EYE_HEIGHT, OUTSIDE, INSIDE } from './hotspots.js';", "import { BOUNDS, OBSTACLES, EYE_HEIGHT, OUTSIDE, INSIDE } from './hotspots.js';"],
  ['s.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, s.z));', 's.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, s.z));\n    for (const o of OBSTACLES) {   // slide around furniture instead of walking through it\n      if (s.x > o.x0 && s.x < o.x1 && s.z > o.z0 && s.z < o.z1) {\n        const l = s.x - o.x0, r = o.x1 - s.x, f = s.z - o.z0, b = o.z1 - s.z, m = Math.min(l, r, f, b);\n        if (m === l) s.x = o.x0; else if (m === r) s.x = o.x1; else if (m === f) s.z = o.z0; else s.z = o.z1;\n      }\n    }'],
]);
console.log('\nDone. Now run: npm test   and   npm run test:e2e');