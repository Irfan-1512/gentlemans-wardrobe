// Positions and rules for the walk. Other tools can edit numbers here safely.
// Axes: x is left/right, z is depth (the room runs from z=0 at the door to z=-9.5 at the window).
// yaw 0 looks at the window, +PI/2 looks at the left wall, -PI/2 looks at the right wall.
// optional pitch tilts the view (negative looks down). "opens" names the cupboard or drawer in scene.js that opens when you arrive.
export const HOTSPOTS = [
  { id: 'suits',       label: 'Suits',        panel: 'suits',       opens: 'suits',       x: -1.0, z: -4,    yaw:  Math.PI / 2 },
  { id: 'style',       label: 'Style',        panel: 'style',       opens: 'style',       x:  1.4, z: -4,    yaw: -Math.PI / 2 },
  { id: 'accessories', label: 'Accessories',  panel: 'accessories', opens: 'accessories', x:  0.6, z: -4,    yaw: -Math.PI / 2, pitch: -0.38 },
  { id: 'iron',        label: 'Iron & Info',  panel: 'iron',        opens: null,          x: -1.6, z: -7,    yaw:  Math.PI / 2 },
  { id: 'looks',       label: 'Saved looks',  panel: 'looks',       opens: null,          x:  1.6, z: -7,    yaw: -Math.PI / 2 },
  { id: 'window',      label: 'Window',       panel: 'window',      opens: null,          x:  0,   z: -6.7,  yaw: 0 },
];
export const BOUNDS = { minX: -2.5, maxX: 2.5, minZ: -8.6, maxZ: -0.9 };
// Solid furniture the visitor cannot walk through: rectangles { x0, x1, z0, z1 } on the floor.
export const OBSTACLES = [
  { x0: -2.7, x1: -2.1, z0: -2.7, z1: -2.1 },     // valet stand
  { x0: 2.1, x1: 2.7, z0: -2.7, z1: -2.1 },       // plant
  { x0: -0.65, x1: 0.65, z0: -6.05, z1: -5.15 },  // display table
];
export const OPEN_RADIUS = 2.2;               // how close you must be to see the Open button
export const OUTSIDE = { x: 0, z: 3.8, yaw: 0 };   // where the visitor stands before the door opens
export const INSIDE = { x: 0, z: -2, yaw: 0 };     // where the glide ends
export const EYE_HEIGHT = 1.6;
// ROOM-CHANGE-APPLIED
