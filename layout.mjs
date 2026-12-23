// layout.js -- where everyone stands on the home page. Metres; x towards the viewer, y to the right, yaw in radians.
const deg = Math.PI / 180;
export const ARENA = [-0.9, 1.5, -2.05, 2.15];                  // the floor the loose robots may use: in front of the gantry
// fixed robots: [x, y, turn in degrees, label height]
export const FIXED = { gantry: [-1.55, 0, -90, 1.9], teleop: [-1.5, 1.35, 0, 0.92], arm: [-1, -1.6, 0, 0.8], bench: [-0.5, 1.75, -90, 0.74] };
// What each loose robot keeps away from, [x, y, radius]. Radii are the fixed arms' measured reach at that robot's height;
// the G1's also cover its own outstretched hands.
const around = (teleop, arm, bench) => [[...FIXED.teleop.slice(0, 2), teleop], [...FIXED.arm.slice(0, 2), arm], [...FIXED.bench.slice(0, 2), bench]];
export const BLOCKS = { zing: around(0.6, 0.5, 0.55), ming: around(0.6, 0.5, 0.55), adapt: around(0.2, 0.42, 0.5), lora: around(0.2, 0.42, 0.5), chhaya: around(0.42, 0.42, 0.5), g1: around(0.7, 0.6, 0.68) };
export const MOVERS = {
  g1: { x: -0.3, y: -0.95, yaw: 0, body: [[0, 0.3]], top: 0.6, label: 1.36 },
  chhaya: { x: 0.7, y: 0.3, yaw: 0, body: [[0, 0.18]], top: 0.22, label: 0.58 },
  adapt: { x: 0.8, y: 1.0, yaw: -35 * deg, body: [[-0.2, 0.27], [0, 0.2], [0.2, 0.27]], top: 0.6, car: true, base: 0.5, wheel: 0.066, label: 0.38 },
  lora: { x: 1.05, y: -0.7, yaw: 20 * deg, body: [[-0.15, 0.16], [0, 0.13], [0.15, 0.16]], top: 0.7, car: true, base: 0.3125, wheel: 0.041, label: 0.22 },
  zing: { x: -0.1, y: 0.75, yaw: 0, body: [[0, 0.23], [0.2, 0.22]], top: 0.6, label: 0.86 },
  ming: { x: -0.2, y: -0.1, yaw: 0, body: [[0, 0.23], [0.2, 0.22]], top: 0.6, label: 0.86 },
};
Object.values(MOVERS).forEach((m, i) => Object.assign(m, { wait: i / 30, want: [0, 0] }));      // they take turns to plan, or one frame carries all six
