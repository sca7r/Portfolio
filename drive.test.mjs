// node drive.test.mjs [seed] -- random cursor spots. Alone, each loose robot must get there; together, nobody may ever touch anything.
import assert from 'node:assert';
import { drive, clear, circles } from './drive.mjs';
import { ARENA, BLOCKS, MOVERS } from './layout.mjs';
let seed = +(process.argv[2] ?? 7); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, dt = 1 / 60;
const spot = () => ({ x: ARENA[0] + rnd() * (ARENA[1] - ARENA[0]), y: ARENA[2] + rnd() * (ARENA[3] - ARENA[2]) });
const fresh = () => Object.entries(MOVERS).map(([name, m]) => ({ name, ...m, v: 0, w: 0, turn: 0 }));
const fixed = m => BLOCKS[m.name];

for (const m of fresh()) {
  let ok = 0; const runs = 20, reach = Math.max(...m.body.map(b => b[1]));
  for (let i = 0; i < runs; i++) {
    let g; do g = spot(); while (!clear({ ...m, ...g, body: [[0, reach + 0.1]] }, fixed(m), ARENA));
    const time = 6 + 2 * Math.hypot(m.x - g.x, m.y - g.y) / m.top;          // Chhaya is small and slow
    for (let t = 0; t < time; t += dt) drive(m, g, fixed(m), ARENA, dt);
    if (Math.hypot(m.x - g.x, m.y - g.y) < (m.car ? 0.75 : 0.3)) ok++;
  }
  console.log(`${m.name} alone: ${ok} of ${runs} spots reached`); assert(ok >= runs * 0.85, m.name + ' gets stuck');
}
const all = fresh(), blocks = m => [...fixed(m), ...all.filter(o => o !== m).flatMap(circles)];
for (const m of all) assert(clear(m, blocks(m), ARENA), `${m.name} starts in a collision`);
for (let run = 0; run < 15; run++) {
  const g = spot();
  for (let t = 0; t < 12; t += dt) for (const m of all) { drive(m, g, blocks(m), ARENA, dt); assert(clear(m, blocks(m), ARENA), `${m.name} hit something in run ${run}`); }
}
console.log('together: 3 minutes of chasing, no contact');
