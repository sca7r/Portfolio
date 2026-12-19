// drive.js -- how the loose robots chase the cursor without touching anything. Plain maths, no three.js.
// A cost-to-go grid leads round obstacles; each robot then tries a few short moves and takes the best one that stays clear.
// Check: node drive.test.mjs
export const CAR = { steer: 0.52 };                           // the cars' 30 degree steering limit
const CELL = 0.1, STEP = 0.2;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// m: { x, y, yaw, v, w, body: [[ahead, radius], ...], top, car, base }   (base: a car's wheelbase)   obstacles: [x, y, radius]   arena: [x0, x1, y0, y1]
export function clear(m, obstacles, arena, gap = 0) {
  return m.body.every(([d, r]) => {
    const x = m.x + Math.cos(m.yaw) * d, y = m.y + Math.sin(m.yaw) * d;
    return x - r >= arena[0] && x + r <= arena[1] && y - r >= arena[2] && y + r <= arena[3]
      && obstacles.every(o => Math.hypot(x - o[0], y - o[1]) >= r + o[2] + gap);
  });
}
export const circles = m => m.body.map(([d, r]) => [m.x + Math.cos(m.yaw) * d, m.y + Math.sin(m.yaw) * d, r]);

function field(m, goal, obstacles, arena) {
  const nx = Math.ceil((arena[1] - arena[0]) / CELL), ny = Math.ceil((arena[3] - arena[2]) / CELL), r = Math.max(...m.body.map(b => b[1]));
  const at = (x, y) => clamp(Math.floor((x - arena[0]) / CELL), 0, nx - 1) * ny + clamp(Math.floor((y - arena[2]) / CELL), 0, ny - 1);
  const toll = new Float32Array(nx * ny), cost = new Float32Array(nx * ny).fill(Infinity);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = arena[0] + (i + 0.5) * CELL, y = arena[2] + (j + 0.5) * CELL;
    const edge = Math.min(x - arena[0], arena[1] - x, y - arena[2], arena[3] - y) < r - CELL / 2;
    if (edge || obstacles.some(o => Math.hypot(x - o[0], y - o[1]) < o[2] + r)) toll[i * ny + j] = 3;    // dear, not shut: a goal may lie inside
  }
  const queue = [at(goal.x, goal.y)]; cost[queue[0]] = 0;
  for (let k = 0; k < queue.length; k++) {                    // relax until nothing improves; the grid is about 1000 cells
    const c = queue[k], i = Math.floor(c / ny), j = c % ny;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      if (!a && !b || i + a < 0 || i + a >= nx || j + b < 0 || j + b >= ny) continue;
      const n = (i + a) * ny + j + b, d = cost[c] + Math.hypot(a, b) * CELL + toll[n];
      if (d < cost[n] - 1e-4) { cost[n] = d; queue.push(n); }
    }
  }
  return (x, y) => {                                          // bilinear, so short moves still show progress
    const u = clamp((x - arena[0]) / CELL - 0.5, 0, nx - 1.001), w = clamp((y - arena[2]) / CELL - 0.5, 0, ny - 1.001), i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j;
    const c = (a, b) => cost[(i + a) * ny + j + b];
    return (c(0, 0) * (1 - f) + c(1, 0) * f) * (1 - g) + (c(0, 1) * (1 - f) + c(1, 1) * f) * g;
  };
}

const move = (m, v, w, dt) => { m.yaw = wrap(m.yaw + w * dt / 2); m.x += Math.cos(m.yaw) * v * dt; m.y += Math.sin(m.yaw) * v * dt; m.yaw = wrap(m.yaw + w * dt / 2); };

export function drive(m, goal, obstacles, arena, dt) {
  m.wait = (m.wait ?? 0) - dt;
  if (m.wait <= 0) {                                          // think five times a second, move every frame
    m.wait = 0.2;
    const cost = field(m, goal, obstacles, arena);
    const score = p => {
      let way = 0, low = Infinity;                              // downhill: the cheapest spot 25 cm away
      for (let a = 0; a < 2 * Math.PI; a += Math.PI / 8) { const c = cost(p.x + Math.cos(a) * 0.25, p.y + Math.sin(a) * 0.25); if (c < low) { low = c; way = a; } }
      const near = Math.min(1, Math.hypot(p.x - goal.x, p.y - goal.y) / 0.5);
      return cost(p.x, p.y) + near * (m.car ? 0.3 : 0.12) * Math.abs(wrap(way - p.yaw));
    };
    const moves = [];
    if (m.car) {                                              // two arcs in a row, so it can back up first and then swing round
      const arcs = [m.top, -m.top * 0.7].flatMap(v => [0, -0.5, 0.5, -1, 1].map(s => [v, v * Math.tan(s * CAR.steer) / m.base]));
      for (const a of arcs) for (const b of [[0, 0], ...arcs]) moves.push([a, b]);
    } else for (const v of [m.top, m.top / 2, 0]) for (const w of [0, -0.7, 0.7, -1.5, 1.5]) if (v || w) moves.push([[v, w]]);
    let best = score(m) - 0.05; m.want = [0, 0];              // standing still wins unless a move gains something
    const gap = clear(m, obstacles, arena, 0.03) ? 0.03 : 0;  // already closer than that? then any move that clears will do
    for (const parts of moves) {
      const p = { ...m }; let ok = true, fee = 0;
      for (const [v, w] of parts) for (let k = 0; k < 6 && ok; k++) { move(p, v, w, STEP); ok = clear(p, obstacles, arena, gap); }
      if (!ok) continue;
      if (m.car) fee = (parts[0][0] * m.v < 0 ? 0.08 : 0) + (parts[0][0] * parts[1][0] < 0 ? 0.05 : 0);    // changing gear costs a little
      const s = score(p) + fee;
      if (s < best) { best = s; m.want = parts[0]; }
    }
  }
  const k = 1 - Math.exp(-7 * dt), p = { ...m };
  m.v += (m.want[0] - m.v) * k;
  if (m.car) {                                                // a car turns only through its front wheels
    const [v, w] = m.want;
    m.turn += ((v ? Math.atan(w * m.base / v) : m.turn) - m.turn) * k;
    m.w = m.v * Math.tan(m.turn) / m.base;
  } else m.w += (m.want[1] - m.w) * k;
  move(p, m.v, m.w, dt);
  if (clear(p, obstacles, arena)) { m.x = p.x; m.y = p.y; m.yaw = p.yaw; }
  else { m.v = 0; if (m.car) m.w = 0; m.wait = Math.min(m.wait, 0.05); }      // never step into anything
}
