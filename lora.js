// lora.js -- Lora, the red Audi TT that Harsh's MPC drives in CARLA. She has no CAD, so she is drawn here by hand from the
// real car's proportions, at 1:8. Same link names as the ADAPT car, so both drive with the same code.
import * as THREE from 'three';

const SCALE = 1 / 8, AXLES = [1.235, -1.265], TRACK = 0.79, WHEEL = 0.33, ARCH = 0.385;     // metres on the real car; x forward, z up
const RED = '#c3121f', GLASS = '#1c242c', BLACK = '#15171a', SILVER = '#c9ced4';
// a smooth curve through [x, value] points
const curve = pts => x => {
  const n = pts.length - 1, slope = i => { const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  let i = 0; while (i < n - 1 && x > pts[i + 1][0]) i++;
  const [x0, a] = pts[i], [x1, b] = pts[i + 1], h = x1 - x0, t = Math.min(Math.max((x - x0) / h, 0), 1);
  return a + t * (h * slope(i) + t * (3 * (b - a) - h * (2 * slope(i) + slope(i + 1)) + t * (2 * (a - b) + h * (slope(i) + slope(i + 1)))));
};
const deck = curve([[-2.09, 0.84], [-1.98, 0.97], [-1.6, 1.01], [-0.8, 0.98], [0, 0.95], [0.8, 0.93], [1.3, 0.86], [1.75, 0.74], [2, 0.61], [2.09, 0.52]]);
const roof = curve([[-1.88, 0], [-1.4, 0.17], [-0.9, 0.31], [-0.35, 0.385], [0.1, 0.365], [0.5, 0.22], [0.98, 0]]);            // height above the deck
const half = curve([[-2.09, 0.7], [-1.95, 0.83], [-1.3, 0.92], [-0.1, 0.885], [1.2, 0.92], [1.75, 0.83], [2, 0.69], [2.09, 0.54]]);

// half a slice through the body at x, from the sill up to the centre line
function slice(x) {
  const w = half(x), d = deck(x), g = x > -1.88 && x < 0.98 ? Math.max(roof(x), 0) : 0, k = Math.min(g / 0.385, 1), end = Math.max(Math.abs(x) - 1.8, 0);
  let low = 0.19 + end * 0.25;
  for (const a of AXLES) if (Math.abs(x - a) < ARCH) low = Math.max(low, WHEEL + Math.sqrt(ARCH ** 2 - (x - a) ** 2));
  const edge = w * (0.8 - 0.14 * k);
  return [[w * 0.96, low], [w, Math.max(low + 0.02, 0.48 - end * 0.3)], [w * 0.985, d - 0.14], [w * 0.93, d - 0.035], [w * 0.86, d],
    [edge, d + g * 0.86 + 0.012 * (1 - k)], [edge * 0.6, d + g * 0.975 + 0.028 * (1 - k)], [0, d + g + 0.035 * (1 - k)]];
}
const isGlass = (x, row) => row === 4 ? (x > -1.28 && x < -0.62) || (x > -0.54 && x < 0.5)              // side windows, with the pillar between
  : row > 4 && ((x > 0.2 && x < 0.9) || (x > -1.72 && x < -0.98));                                      // windscreen and rear window

export function lora() {
  const car = new THREE.Group(), body = new THREE.Group(); car.name = 'car'; body.scale.setScalar(SCALE); car.add(body);
  const mesh = (geo, color, pos = [0, 0, 0], to = body) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color })); m.position.set(...pos); to.add(m); return m; };
  const xs = Array.from({ length: 96 }, (_, i) => -2.09 + 4.18 * i / 95);
  for (const a of AXLES) for (const s of [-1, 1]) xs.push(a + s * ARCH, a + s * (ARCH - 0.002));         // crisp wheel arches
  xs.sort((a, b) => a - b);
  const rows = xs.map(slice), red = [], glass = [];
  for (const side of [1, -1]) {
    const at = (i, j) => [xs[i], rows[i][j][0] * side, rows[i][j][1]];
    const quad = (to, a, b, c, d) => to.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < 7; j++)
      quad(isGlass((xs[i] + xs[i + 1]) / 2, j) ? glass : red, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    for (const i of [0, xs.length - 1]) for (let j = 0; j < 7; j++) {                                    // nose and tail
      const a = at(i, j), b = at(i, j + 1); quad(red, a, b, [xs[i], 0, b[2]], [xs[i], 0, a[2]]);
    }
  }
  const skin = pts => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g;
  };
  mesh(skin(red), RED); mesh(skin(glass), GLASS);
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), blob = (x, y, z) => new THREE.SphereGeometry(1, 16, 10).scale(x, y, z);
  mesh(box(3.9, 1.16, 0.3), BLACK, [0, 0, 0.36]);                                                        // floor pan
  mesh(box(0.04, 0.8, 0.2), BLACK, [2.085, 0, 0.4]); mesh(box(0.03, 0.46, 0.1), '#f1f1ee', [2.11, 0, 0.36]);      // grille, plates
  mesh(box(0.03, 0.46, 0.1), '#f1f1ee', [-2.1, 0, 0.62]); mesh(box(0.06, 0.9, 0.14), BLACK, [-2.08, 0, 0.3]);
  for (const s of [1, -1]) {
    mesh(blob(0.17, 0.13, 0.055), '#f4f7fa', [1.9, s * 0.6, 0.615]).rotation.set(0, 0.42, -s * 0.5);     // headlights
    mesh(blob(0.06, 0.2, 0.06), '#5a0710', [-2.03, s * 0.58, 0.82]).rotation.z = s * 0.35;               // tail lights
    mesh(blob(0.07, 0.1, 0.065), RED, [0.62, s * 0.93, 1]);                                             // mirrors
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 14).rotateZ(Math.PI / 2), SILVER, [-2.1, s * 0.34, 0.29]);
  }
  for (const [k, x] of [['f', AXLES[0]], ['r', AXLES[1]]]) for (const [l, s] of [['l', 1], ['r', -1]]) {
    const hub = new THREE.Group(), wheel = new THREE.Group(); hub.name = 'hub_' + k + l; wheel.name = 'wheel_' + k + l;
    hub.position.set(x, s * TRACK, WHEEL).multiplyScalar(SCALE); wheel.scale.setScalar(SCALE); car.add(hub.add(wheel));
    mesh(new THREE.CylinderGeometry(WHEEL, WHEEL, 0.22, 36), BLACK, [0, 0, 0], wheel);
    mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.01, 30), '#3a3e44', [0, s * 0.111, 0], wheel);
    for (let i = 0; i < 5; i++) mesh(box(0.23, 0.02, 0.07).translate(0.12, 0, 0), SILVER, [0, s * 0.12, 0], wheel).rotation.y = i * Math.PI * 0.4;
  }
  return car;
}
