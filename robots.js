// robots.js -- draws Harsh's robots from their own CAD, at true relative scale, and replays their own motion.
// Models: robots/<name>.glb (one node per link). robots/motion.json: joint axes + recorded clips.
// Home page: a posed line-up where everyone looks at the cursor. Let loose, Kim (the G1), Chhaya, Zing, Ming and the two cars chase it
// (drive.mjs plans the way round everything else). The walks are one averaged stride of each robot's own walking policy.
// On its own page each robot does its job instead:
//   g1     a recorded pick-and-place demonstration      arm    pick-and-place poses solved by inverse kinematics
//   chhaya a lap recorded from its policy               zing, ming   drive laps and swing a box all the way round (animated)
//   mingle Zing and Ming find each other, lock arms and carry a crate (animated)
//   others turn to the cursor here too
// Units are metres, z is up, and every robot faces +x (towards the viewer).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { drive, circles, wrap, CAR } from './drive.mjs?v=2';
import { grass } from './grass.js?v=3';
import { sky } from './sky.js?v=2';
import { lora } from './lora.js?v=2';
import { ARENA, BLOCKS, FIXED, MOVERS } from './layout.mjs?v=5';

const BASE = new URL('robots/', import.meta.url);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = THREE.MathUtils.clamp, ease = t => t * t * (3 - 2 * t);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let motion;
const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });   // some CAD shells are open

const prop = (geo, color, pos) => {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
  m.position.set(...pos); m.castShadow = m.receiveShadow = true;
  return m;
};
const cyl = (r, h) => new THREE.CylinderGeometry(r, r, h, 40).rotateX(Math.PI / 2);

// Ming is Zing's sister: the same file in her own colours, with sockets instead of tongues. Mingle is the two of them joined.
const TWIN = { ming: 'zing', mingle: 'zing' }, MATE = { mingle: 'ming' }, COLOURS = { ming: { navy: '#4a2a6b', teal: '#8a62cf', amber: '#7fd6b5', socket: '#7fd6b5', coral: '#4aa8e0' } };

// On the robots' own pages: Flux with his table, cart and cable post, and ADAPT in the silver of his picture.
const RIG = new Set(['gantry', 'bench']), SILVER = { body: '#a4a8ad', plate: '#4a4d52', 'post-0.046': '#d9dbde', 'post0.046': '#d9dbde' };
// Where the camera stood for each robot's picture: degrees round the robot (0 is straight ahead, + its left) and degrees up. The 3D takes over from there.
export const SHOT = { adapt: [37, 19], arm: [82, 6], lora: [38, 19], teleop: [-23, 15], g1: [-26, 12], chhaya: [1, 3], gantry: [-21, 9], bench: [-56, 16], zing: [64, 17], ming: [64, 17], mingle: [-26, 13] };
// The moment of the recording that the picture shows, and how far the camera then steps back for a robot that needs room to move.
const START = { arm: 18, g1: 8, chhaya: 3, mingle: 16.1 }, BACK = { arm: 1.3, teleop: 1.6, zing: 1.4, ming: 1.4, mingle: 2.2 };

async function loadRobot(name, solo, bare) {
  const file = TWIN[name] ?? name, paint = COLOURS[name] ?? (solo && name === 'adapt' ? SILVER : {});
  motion ??= fetch(new URL('motion.json?v=4', BASE)).then(r => { if (!r.ok) throw new Error('motion.json ' + r.status); return r.json(); });
  const not = { zing: 'socket', ming: 'tongue' }[name] ?? (name === 'mingle' ? 'socket' : null);
  const [{ scene }, { joints, clips }] = await Promise.all([name === 'lora' ? { scene: lora() } : loader.loadAsync(new URL(file + (solo && RIG.has(name) ? '-rig' : '') + '.glb', BASE).href), motion]);
  // Every file but Zing's holds screen colours where light belongs, which looks pale. Put right here; the home page keeps the look of its still pictures.
  if (solo && file !== 'zing' && name !== 'lora' && name !== 'teleop') new Set(scene.getObjectsByProperty('isMesh', true).map(o => o.material)).forEach(m => m.color.lerp(m.color.clone().convertSRGBToLinear(), 0.8));
  // One mesh per link, with its colours baked in: far fewer draw calls. Meshes that are joints themselves stay whole.
  const jointed = new Set(Object.values(joints[file]).map(j => THREE.PropertyBinding.sanitizeNodeName(j.body))), links = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o.isMesh && o.material.name !== not) { let k = o; while (k !== scene && !jointed.has(k.name)) k = k.parent; links.set(k, [...links.get(k) ?? [], o]); } });
  if (not) { const other = []; scene.traverse(o => { if (o.isMesh && o.material.name === not) other.push(o); }); other.forEach(o => o.removeFromParent()); }
  for (const [link, meshes] of links) {
    const geo = mergeVertices(mergeGeometries(meshes.map(o => {
      const from = toCreasedNormals(o.geometry, 0.55), p = from.attributes.position, n = p.count, c = (paint[o.material.name] ? new THREE.Color(paint[o.material.name]) : o.material.color).toArray(), at = new Float32Array(n * 3), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) v.fromBufferAttribute(p, i).toArray(at, i * 3);      // the file stores them as small integers
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('normal', from.attributes.normal)
        .setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3));
      if (o !== link) g.applyMatrix4(link.matrixWorld.clone().invert().multiply(o.matrixWorld));
      return g;
    })), 1e-5);
    const m = link.isMesh ? link : new THREE.Mesh();
    meshes.forEach(o => { if (o !== link) o.removeFromParent(); }); if (m !== link) link.add(m);
    m.geometry = geo; m.material = PAINT; m.castShadow = m.receiveShadow = true;
  }
  const group = new THREE.Group(), q = new THREE.Quaternion(), table = {};
  group.add(scene);
  for (const [n, j] of Object.entries(joints[file])) {
    const node = scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(j.body));
    if (node) table[n] = { node, slide: j.type === 'slide', axis: new THREE.Vector3(...j.axis), p0: node.position.clone(), q0: node.quaternion.clone() };
  }
  const set = (n, v) => {
    const j = table[n];
    if (!j) return;
    if (j.slide) j.node.position.copy(j.axis).multiplyScalar(v).applyQuaternion(j.q0).add(j.p0);
    else j.node.quaternion.copy(j.q0).multiply(q.setFromAxisAngle(j.axis, v));
  };
  const robot = { name, group, scene, set, solo, t: solo && START[name] || 0, tick() {} };
  if (bare) return robot;                                     // someone else moves this one
  if (solo && BEHAVIOUR[name]) BEHAVIOUR[name](robot, clips[name], MATE[name] ? await loadRobot(MATE[name], false, true) : null);
  else if (clips[name + 'gait']) walker(robot, clips[name + 'gait']);
  else AIM[name](robot, clips[name]);
  robot.tick(0, {});
  return robot;
}

// Plays a recorded clip and blends its end back into its start, so it loops without a jump.
function player(robot, clip, root, blend = 2) {
  const n = clip.q.length, len = (n - 1) * clip.dt, total = len + blend;
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  return time => {
    const t = time % total, tail = t > len;
    const f = tail ? ease((t - len) / blend) : t / clip.dt % 1;
    const a = tail ? n - 1 : Math.min(Math.floor(t / clip.dt), n - 2), b = tail ? 0 : a + 1;
    clip.joints.forEach((name, k) => robot.set(name, clip.q[a][k] + (clip.q[b][k] - clip.q[a][k]) * f));
    if (root) {
      const A = clip.root[a], B = clip.root[b], s = robot.scene;
      s.position.set(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f);
      s.quaternion.copy(qa.set(A[4], A[5], A[6], A[3])).slerp(qb.set(B[4], B[5], B[6], B[3]), f);
    }
    return { a, b, f, tail };
  };
}

// A walking robot. robot.body (from layout.mjs) says where it is and how fast it goes; the stride follows from that.
function walker(r, g) {
  const n = g.q.length, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), level = new THREE.Quaternion(), s = r.scene;
  let phase = 0, w = 0, look = 0;
  g.joints.forEach((name, k) => r.set(name, g.stand[k]));
  s.position.set(0, 0, 0); s.updateMatrixWorld(true);
  const height = -new THREE.Box3().setFromObject(s, true).min.z;
  r.tick = (dt, state) => {
    const b = r.body ?? { v: 0, w: 0 }, stride = Math.max(Math.abs(b.v) / g.speed, Math.min(Math.abs(b.w) * 0.45, 0.5));
    w += (Math.min(stride, 1) - w) * (1 - Math.exp(-8 * dt));
    phase = (phase + dt / g.period * Math.max(1, stride)) % 1;              // faster than the recording: quicker steps
    const at = phase * n, a = Math.floor(at) % n, c = (a + 1) % n, f = at % 1, A = g.root[a], B = g.root[c], mix = k => A[k] + (B[k] - A[k]) * f;
    g.joints.forEach((name, k) => r.set(name, g.stand[k] + (g.q[a][k] + (g.q[c][k] - g.q[a][k]) * f - g.stand[k]) * w));
    s.position.set(mix(0) * w, mix(1) * w, height + (mix(2) - height) * w);
    s.quaternion.copy(qa.set(A[3], A[4], A[5], A[6])).slerp(qb.set(B[3], B[4], B[5], B[6]), f).slerp(level, 1 - w);
    if (state.point && r.body) {                                            // the G1 also turns its waist to the cursor; Chhaya has none
      const to = wrap(Math.atan2(state.point.y - b.y, state.point.x - b.x) - b.yaw);
      look += (clamp(to, -0.9, 0.9) - look) * (1 - Math.exp(-4 * dt));
      if (r.name === 'g1') r.set('waist_yaw_joint', look);
    }
  };
}

// Zing and Ming balance. The lean is worked out, not recorded: it keeps the centre of mass over the axle, with the masses from Zing's CAD.
const HUB = 0.0503, LEG = 0.37, LEVEL = -0.115, LOAD = 1.5;                 // LEVEL: the arm angle at which an empty pair of arms is level, lean included
function balancer(r, load) {
  const TRACK = 0.1975, PIVOT = 0.1575, BODY = 3.787, ARMS = 1.013;                            // m and kg
  if (load) {
    const box = r.box = prop(new THREE.BoxGeometry(0.14, 0.14, 0.14), '#b98a55', [0.32, 0, 0]);
    box.add(prop(new THREE.BoxGeometry(0.142, 0.03, 0.142), '#e0c79a', [0, 0, 0])); r.scene.getObjectByName('yoke').add(box);      // 14 cm wide: the pads just touch it when open
  }
  r.load = load;
  // hold: 0 balancing on two wheels, 1 held upright by the other robot. swivel: 1 turns the wheels along the circle round the middle of the locked pair. Returns the lean.
  r.pose = (q, push, roll, spin, hold = 0, swivel = 0) => {
    const out = ARMS * 0.1406 + r.load * 0.32, x = BODY * -0.0014 + out * Math.cos(q), z = BODY * (LEG - 0.154) + (ARMS + r.load) * LEG + out * Math.sin(q);
    const lean = (push - Math.atan2(x, z)) * (1 - hold);
    const turn = Math.atan2(REACH, PIVOT), wide = swivel ? Math.hypot(REACH, PIVOT) + TRACK - PIVOT : TRACK;
    r.set('swing', q); r.set('steer_L', swivel * turn); r.set('steer_R', -swivel * turn); r.set('wheel_L', roll - spin * wide / HUB - lean); r.set('wheel_R', roll + spin * wide / HUB - lean);
    r.scene.rotation.y = lean; r.scene.position.set(-HUB * Math.sin(lean), 0, HUB * (1 - Math.cos(lean)));       // tips about the axle, not the floor
    return lean;
  };
}
// One full turn of the arms and back to where they were: up, over, behind, down between the legs. +-190 degrees: the cables don't like more.
const TURN = 6.4;
function fullTurn(t, from) {
  const end = 190 * Math.PI / 180, go = (a, b, f) => a + (b - a) * ease(clamp(f, 0, 1));
  return t < 1.6 ? go(from, end, t / 1.6) : t < 4.8 ? go(end, -end, (t - 1.6) / 3.2) : go(-end, from, (t - 4.8) / 1.6);
}

const REACH = 0.356;                                        // locked: from the middle of the pair to a hip
function bigCrate() {
  const crate = prop(new THREE.BoxGeometry(0.46, 0.3, 0.2), '#b98a55', [0, 0, 0]);
  for (const x of [-0.15, 0.15]) crate.add(prop(new THREE.BoxGeometry(0.04, 0.304, 0.204), '#8a6238', [x, 0, 0]));
  return crate;
}

// Zing and Ming on their own pages: laps with a box, and a full turn of the arms every 12 seconds.
function carry(r) {
  const R = 0.12, at = new THREE.Group(); balancer(r, LOAD); at.add(r.scene); r.group.add(at); r.roams = 0.46;
  r.tick = () => {
    const t = reduced.matches ? 0 : r.t, way = t * 0.6 + 0.5, turn = t % 12 - 3;
    r.pose(turn > 0 && turn < TURN ? fullTurn(turn, 0.6) : 0.6, Math.sin(t * 2.1) * 0.006, R * way / HUB, way);
    at.rotation.z = way; at.position.set(R * Math.sin(way), -R * Math.cos(way), 0);
  };
}

// Mingle's page: Zing and Ming drive two laps each with a full turn of the arms, then they lock arms into one body on four legs,
// take a crate on top, swivel their wheels to turn on the spot, and part again.
function duo(r, _, mate) {
  const GAP = 0.22, R = 0.2, END = 28, crate = bigCrate();
  const pair = [r, mate].map(o => { const at = new THREE.Group(), ming = o.name === 'ming'; balancer(o, LOAD); at.add(o.scene); r.group.add(at); return { o, at, s: ming ? 1 : -1 }; });
  r.group.add(crate); r.roams = 0.74;
  const step = (t, from, to) => ease(clamp((t - from) / (to - from), 0, 1));
  r.tick = () => {
    const t = reduced.matches ? 16 : r.t % END, way = 4 * Math.PI * step(t, 0, 11.5), gap = GAP * (1 - step(t, 12, 14) + step(t, 25.5, 27.5));
    const hold = step(t, 14, 14.8) - step(t, 24.7, 25.5), on = step(t, 14.9, 16.1) - step(t, 23.5, 24.7), yaw = 2 * Math.PI * step(t, 16.8, 22.9), parcel = 1 - step(t, 11.3, 12) + step(t, 27.3, 28);
    for (const { o, at, s } of pair) {
      if (o.box) { o.load = LOAD * parcel; o.box.scale.setScalar(Math.max(parcel, 0.001)); }
      const level = LEVEL * (1 - hold), turn = t - 4.2, swivel = step(t, 16.1, 16.7) - step(t, 23, 23.5);
      const lean = o.pose(turn > 0 && turn < TURN ? fullTurn(turn, level) : level, Math.sin(r.t * 2.1 + s) * 0.006 * (1 - hold), (R * way - gap) / HUB, t < 13 || t > 25 ? way : yaw, hold, swivel);
      const back = LEG * Math.sin(lean), face = way + (s > 0 ? Math.PI : 0);      // the hips follow the path, so the arms line up whatever the lean
      at.rotation.z = face;
      at.position.set(s * (REACH + gap) - s * R * Math.sin(way) - back * Math.cos(face), -s * R * (1 - Math.cos(way)) - back * Math.sin(face), 0);
    }
    crate.position.z = 0.554 + 0.3 * (1 - on); crate.scale.setScalar(Math.max(on, 0.001)); r.group.rotation.z = yaw + 0.5;
  };
}

const BEHAVIOUR = {
  zing: carry, ming: carry, mingle: duo,

  chhaya(r, clip) {
    const play = player(r, clip, true, 0.12);
    r.tick = () => { play(r.t); r.scene.position.x = r.scene.position.y = 0; };      // the camera walks along, or the lap leaves the picture
  },

  g1(r, clip) {
    // the URDF root is the pelvis; the clip carries its pose, so it drives the whole model
    const play = player(r, clip, true), [gx, gy] = clip.goal, object = prop(cyl(0.025, 0.15), '#d43d2a', [0, 0, 0]);
    r.group.add(prop(new THREE.BoxGeometry(0.5, 0.47, 0.03), '#b9bcc2', [0.45, -0.215, 0.71]), object);
    for (const x of [0.23, 0.67]) for (const y of [-0.42, -0.01]) r.group.add(prop(new THREE.BoxGeometry(0.03, 0.03, 0.695), '#8b8f97', [x, y, 0.3475]));
    const goal = prop(cyl(0.04, 0.002), '#3aa76d', [gx, gy, 0.7265]); goal.castShadow = false; r.group.add(goal);
    r.tick = () => {
      const { a, tail, f } = play(r.t), o = clip.object[tail && f > 0.5 ? 0 : a];
      object.position.set(o[0], o[1], o[2]); object.quaternion.set(o[4], o[5], o[6], o[3]);
      object.scale.setScalar(tail ? Math.max(Math.abs(f - 0.5) * 2, 0.001) : 1);      // the cylinder goes back to its start
    };
  },

  arm(r, { joints, keys, a, b, grab, drop }) {
    // the URDF bolts the arm to a 75 cm bench; here it is bolted to the floor
    const tcp = r.scene.getObjectByName('tcp');
    r.scene.position.set(-0.05, 0.3, -0.75);
    const S = 0.04, rest = p => new THREE.Vector3(p[0] - 0.05, p[1] + 0.3, S / 2);
    const cube = prop(new THREE.BoxGeometry(S, S, S), '#d43d2a', rest(a).toArray()); r.group.add(cube);
    const len = keys.reduce((s, k) => s + k.t, 0), A = rest(a), B = rest(b), v = new THREE.Vector3(), w = new THREE.Vector3();
    const jaw = r.scene.getObjectByName('jaw1');
    const grip = () => {                                      // where the fingertips are, and which way the jaws close
      r.group.updateWorldMatrix(true, true); r.group.worldToLocal(tcp.getWorldPosition(v));
      r.group.worldToLocal(jaw.localToWorld(w.set(0, 1, 0))).sub(r.group.worldToLocal(jaw.getWorldPosition(new THREE.Vector3())));
      return Math.atan2(w.y, w.x);
    };
    const at = k => { joints.forEach((n, i) => r.set(n, keys[k].q[i])); return grip(); };
    const turnB = at(drop), turnA = at(grab), low = v.z - S / 2;     // the cube waits square to the jaws, at the height they grip it
    // a lap there with the cube, then the same lap backwards, so it never has to teleport home
    r.tick = () => {
      let t = r.t % (2 * len); const back = t > len; if (back) t = 2 * len - t;
      let i = 0; while (i < keys.length - 1 && t > keys[i].t) t -= keys[i++].t;
      const from = keys[i].q, to = keys[(i + 1) % keys.length].q, f = ease(clamp(t / keys[i].t, 0, 1));
      joints.forEach((n, k) => r.set(n, from[k] + (to[k] - from[k]) * f));
      const held = i >= grab && i < drop - 1;
      if (held) { cube.rotation.z = grip(); cube.position.copy(v); cube.position.z -= low; }
      else { cube.position.copy(i < grab ? A : B); cube.rotation.z = i < grab ? turnA : turnB; }
    };
  },

  teleop(r) {
    // Same idea as the real project: shoulder and elbow angles are copied straight across, with no inverse kinematics.
    const cur = { x: 0, y: -0.4, idle: 1 };
    r.tick = (dt, { pointer, loose }) => {
      const t = r.t, box = loose && r.live && !r.turns;          // on the home page a punch could reach Chhaya
      const want = pointer ?? { x: Math.sin(t * 0.6) * 0.4, y: -0.1 };
      const k = dt ? 1 - Math.exp(-6 * dt) : 1;
      cur.x += (want.x - cur.x) * k; cur.y += (want.y - cur.y) * k; cur.idle += ((pointer ? 0 : 1) - cur.idle) * k;
      for (const [side, s] of [['left', 1], ['right', -1]]) {       // left = the robot's left = screen right
        const punch = box ? Math.max(0, Math.sin(t * 5 + (s > 0 ? 0 : Math.PI))) ** 3 : 0;
        const idle = cur.idle * Math.sin(t * 0.43 + s * 1.2) * 0.3;            // nobody at the controls: each arm reaches about on its own
        const up = clamp(0.75 + cur.y * 1.15 + idle, -0.2, 2.1), lift = up + (1.5 - up) * punch, out = r.turns ? 0.16 : clamp(0.18 + s * cur.x * 0.75, 0, 1.2);
        r.set(`openarm_${side}_joint1`, -s * lift);
        r.set(`openarm_${side}_joint2`, -s * out);
        r.set(`openarm_${side}_joint4`, clamp(1.5 - cur.y * 0.5 - idle * 1.5, 0.1, 2.3) * (1 - punch) + 0.1 * punch);
        r.set(`openarm_${side}_finger_joint1`, 0.25); r.set(`openarm_${side}_finger_joint2`, 0.25);
      }
    };
  },
};

// Face the pointer. Returns the eased heading of `point` in the frame of `node`, whose x axis is "straight ahead".
function follower(node, limit, rate = 5) {
  const v = new THREE.Vector3(); let yaw = 0;
  return (dt, point) => {
    if (point) {
      node.worldToLocal(v.copy(point));
      yaw += (clamp(Math.atan2(v.y, v.x), -limit, limit) - yaw) * (1 - Math.exp(-rate * dt));
    }
    return yaw;
  };
}
// Flux looks with its torch, which sits 45 degrees below the wrist. The elbow swings the forearm towards the cursor, the shoulder
// leans the other way (so the bench arm stays inside its 0.5 m in layout.mjs), the wrist does the rest. Worked out in the arm's own frame, so it also holds for the gantry arm, which hangs upside down. J2-J4 pitch up.
const fluxAim = (r, slides, low = 0.9) => {
  const base = r.scene.getObjectByName('arm_base'), aim = follower(base, 2.6, 10), at = slides.map(() => 0), v = new THREE.Vector3(); let up = 0;
  r.tick = (dt, s) => {
    if (s.point) {
      base.worldToLocal(v.copy(s.point));
      up += (clamp(Math.atan2(v.z - 0.3, Math.hypot(v.x, v.y) - 0.4), -0.8, low) - up) * (1 - Math.exp(-10 * dt));   // seen from the torch
    }
    const lift = clamp(up / 0.35, -1, 1), upper = 1.55 - 0.25 * lift, fore = 0.25 + 0.65 * lift, torch = up + Math.PI / 4;
    r.set('J1', aim(dt, s.point)); r.set('J2', upper); r.set('J3', fore - upper); r.set('J4', torch - fore);
    slides.forEach(([n, axis, reach], k) => {
      at[k] += ((s.pointer?.[axis] ?? 0) * reach - at[k]) * (1 - Math.exp(-7 * dt));
      r.set(n, at[k]);
    });
  };
};
const AIM = {
  adapt(r) {
    const aim = follower(r.group, CAR.steer); let roll = 0;
    r.tick = (dt, s) => {                                     // parked, the front wheels point at the cursor; driving, they steer it
      const turn = r.body?.busy ? r.body.turn : aim(dt, s.point);
      if (r.body && !r.body.busy) r.body.turn = turn;
      roll += (r.body?.v ?? 0) * dt / (r.body?.wheel ?? 1);
      for (const w of ['fl', 'fr']) r.set('steer_' + w, turn);
      for (const w of ['fl', 'fr', 'rl', 'rr']) r.set('roll_' + w, roll);
    };
  },
  teleop(r) {
    r.turns = true; BEHAVIOUR.teleop(r);                      // the whole body turns, so the arms stay square to it
    const aim = follower(r.group, 1.2), arms = r.tick;
    r.tick = (dt, s) => { r.scene.rotation.z = aim(dt, s.point); arms(dt, s); };
  },
  arm(r, clip) {
    // turned so the arm's working side faces the visitor, bolted to the floor
    const aim = follower(r.group, 1.5), pose = [0, 0.3, 0.1, 0, 0.6, 0, -0.045, 0.045]; let reach = 0;
    r.scene.rotation.z = Math.PI / 2; r.scene.position.set(-0.2127, -0.0756, -0.75);
    r.tick = (dt, s) => {
      const yaw = aim(dt, s.point);
      reach += ((s.pointer?.y ?? 0) - reach) * (1 - Math.exp(-5 * dt));
      clip.joints.forEach((n, k) => r.set(n, pose[k]));
      r.set(clip.joints[0], yaw); r.set(clip.joints[1], pose[1] - reach * 0.35); r.set(clip.joints[4], pose[4] - reach * 0.5);
    };
  },
  zing(r) {
    const ming = r.name === 'ming'; balancer(r, LOAD);
    const wait = ming ? 12 : 4;                                // every 16 seconds, one after the other
    let turn = -1, done = -1, q = 0.6, lift = 0.6, push = 0, was = 0, roll = 0, spin = 0;
    r.tick = (dt, s) => {                                     // the box follows the cursor up and down; on the move it goes overhead
      const b = r.body, k = 1 - Math.exp(-5 * dt);
      lift += ((b?.busy ? 1.35 : 0.6 + (s.pointer?.y ?? 0) * 0.7) - lift) * k;
      if (dt && b) { push += (clamp((b.v - was) / dt / 9.81, -0.2, 0.2) - push) * k; was = b.v; roll += b.v * dt / 0.05; spin += b.w * dt; }
      // a full turn of the arms, but only with room all round; if someone comes close, the arms go back up
      const slot = Math.floor((r.t - wait) / 16), room = s.room?.(r) ?? 1;
      if (turn < 0 && slot > done && !reduced.matches && room > (b?.busy ? 0.15 : 0)) { turn = 0; done = slot; }
      if (turn >= 0) { turn += dt; if (turn > TURN || room < (b?.busy ? 0.06 : -0.04)) turn = -1; }
      q = turn >= 0 ? fullTurn(turn, lift) : q + (lift - q) * (1 - Math.exp(-8 * dt));
      r.pose(q, push + (reduced.matches ? 0 : Math.sin(r.t * 2.1) * 0.012), roll, spin);
    };
  },
  bench(r) {
    if (!r.solo) r.scene.position.set(0, 0.18, -1.17);          // on the home page: bolted to the floor instead of its bench
    fluxAim(r, []);
  },
  gantry(r) { fluxAim(r, [['slide_x', 'x', 0.4], ['slide_y', 'y', -0.12]], r.solo ? 0 : 0.9); },          // his own page has the table: stay above it
};
AIM.lora = AIM.adapt; AIM.ming = AIM.zing;

/**
 * stage(canvas, names, opts) -> { setLoose, ready }
 * The robots start held: they look at the cursor from their places. setLoose(true) sends the six free ones after it.
 * opts.labels: { name: element } is moved over each robot; opts.orbit: the visitor can turn the robot (story pages);
 * opts.light: phones and tablets: no shadows, a quarter of the grass, fewer birds and fireflies. `ready` waits for the first drawn frame.
 * opts.shift(): how far right of centre the scene sits, as a fraction of the width.
 */
export function stage(canvas, names, { labels = {}, orbit = false, light = false, shift = () => 0 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });   // throws without WebGL: the caller keeps the still image
  let sharp = Math.min(devicePixelRatio, 1.5), frames = 0, spent = 0, before = Infinity;
  renderer.setPixelRatio(sharp);
  renderer.shadowMap.enabled = !light; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40), target = new THREE.Vector3();
  camera.up.set(0, 0, 1);
  const air = new THREE.HemisphereLight('#ffffff', '#b9bdc6', 2.1); scene.add(air);
  const sun = new THREE.DirectionalLight('#fff6ea', 2.6); sun.position.set(3, -2.6, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.01; sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 0.5, far: 12 });
  const rim = new THREE.DirectionalLight('#dfe8ff', 1.4); rim.position.set(-3, 3, 2.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.2 })); floor.receiveShadow = true; floor.visible = !light;
  scene.add(sun, rim, floor);

  const robots = [], solo = names.length === 1, state = { pointer: null, point: null, floor: null, loose: solo };
  const meadow = solo ? null : grass(reduced.matches, light), heaven = solo ? null : sky(reduced.matches, light);
  if (meadow) {                                               // a bright, breezy day
    floor.geometry = new THREE.CircleGeometry(1, 64); floor.scale.set(2.3, 2.45, 1); floor.position.set(-0.15, 0.25, 0);   // shadows end where the grass does
    scene.add(heaven.group, meadow.group); floor.material.opacity = 0.42; sun.position.set(2.6, -4.2, 3.4);
    Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.2, bottom: -3.2 });
    const lamps = () => {                                     // dark mode is a moonlit night
      const night = document.documentElement.dataset.theme === 'dark';
      heaven.night(night); meadow.night(night);
      air.color.set(night ? '#a9c0ee' : '#ffffff'); air.groundColor.set(night ? '#39455c' : '#b9bdc6'); air.intensity = night ? 1.25 : 2.1;
      sun.color.set(night ? '#c3d4ff' : '#fff1d6'); sun.intensity = night ? 1.7 : 3.2;
      rim.color.set(night ? '#d6e4ff' : '#dfe8ff'); rim.intensity = night ? 3.2 : 2.4;
    };
    lamps(); new MutationObserver(lamps).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  }
  if (solo) {                                                 // the light of the pictures: softer from all round, the key light over the camera's left shoulder
    const a = THREE.MathUtils.degToRad(SHOT[names[0]][0] - 50);
    air.intensity = 2.2; air.groundColor.set('#8d9199'); sun.color.set('#ffffff'); sun.intensity = 2.5; sun.position.set(3.6 * Math.cos(a), 3.6 * Math.sin(a), 5.4); sun.shadow.radius = 5;
    rim.intensity = 0.9; rim.position.set(-3 * Math.cos(a), -3 * Math.sin(a), 2.5); floor.material.opacity = 0.12;
  }
  let controls, pull, hover = null, visible = true, raf = 0, last = 0, drawn;
  const bounds = new THREE.Box3();

  function frame() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.clearViewOffset();
    if (!controls) {
      if (solo) { if (robots[0]) shoot(); }
      else {
        target.set(0, 0.12, 0.74);
        const room = 1 - 2 * Math.abs(shift()), tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        camera.position.copy(target).add(new THREE.Vector3(1, 0, 0.2).normalize().multiplyScalar(Math.max(1.06 / tan, 1.72 / (tan * camera.aspect * Math.max(room, 0.3))) + 1));
        camera.lookAt(target);
      }
    }
    if (shift()) camera.setViewOffset(w, h, -shift() * w, 0, w, h);
    camera.updateProjectionMatrix();
  }

  // A robot's own page: the camera stands where it stood for the still picture and the robot fills the canvas as much as the picture does (92%, see .view img).
  // A robot that needs more room than that (BACK) gets it a moment later: the camera steps back.
  function shoot() {
    const [round, up] = SHOT[names[0]].map(THREE.MathUtils.degToRad), dir = new THREE.Vector3(Math.cos(round) * Math.cos(up), Math.sin(round) * Math.cos(up), Math.sin(up));
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), dots = [], p = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    for (const r of robots) r.group.traverse(o => { const a = o.isMesh && o.getWorldScale(p).x > 0.01 && o.geometry.attributes.position; for (let i = 0; a && i < a.count; i += a.count < 500 ? 1 : 5) dots.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); });
    camera.updateProjectionMatrix(); new THREE.Box3().setFromPoints(dots).getCenter(target);
    let far = 5;
    for (let i = 0; i < 8; i++) {
      camera.position.copy(target).addScaledVector(dir, far); camera.lookAt(target); camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(X, Y, p);
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
      for (const d of dots) { p.copy(d).project(camera); l = Math.min(l, p.x); r = Math.max(r, p.x); b = Math.min(b, p.y); t = Math.max(t, p.y); }
      target.addScaledVector(X, (l + r) / 2 * far * tan * camera.aspect).addScaledVector(Y, (b + t) / 2 * far * tan);
      far *= Math.max(r - l, t - b) / 2 / 0.92;
    }
    camera.position.copy(target).addScaledVector(dir, far); camera.lookAt(target);
    const back = BACK[names[0]]; if (!back || reduced.matches) return;
    const to = robots[0].roams ? bounds.getCenter(new THREE.Vector3()) : target.clone();
    pull = { f: -0.3, a: camera.position.clone(), b: to.clone().addScaledVector(dir, far * back), from: target.clone(), to };
  }

  // how far the circle swept by a robot's arms is from everyone else
  if (!solo) state.room = r => Math.min(...[...BLOCKS[r.name], ...robots.filter(o => o.body && o !== r).flatMap(o => circles(o.body))].map(([x, y, R]) => Math.hypot(r.body.x - x, r.body.y - y) - R - 0.42));
  const v = new THREE.Vector3();
  function steer(r, dt) {
    const b = r.body;
    if (b.intro > 0) {                                        // the entrance: straight ahead to its mark
      b.busy = true; b.turn = 0; b.w = 0; b.v = Math.min(b.top, b.intro * 4 + 0.03);
      const d = Math.min(b.v * dt, b.intro); b.intro -= d; b.x += Math.cos(b.yaw) * d; b.y += Math.sin(b.yaw) * d;
    } else if (state.loose && state.floor) {
      const others = robots.filter(o => o.body && o !== r).flatMap(o => circles(o.body));
      b.busy = true; drive(b, state.floor, [...BLOCKS[r.name], ...others], ARENA, dt);
    } else {
      b.busy = false; b.v = 0; b.w = 0;
      if ((['chhaya', 'zing', 'ming'].includes(r.name)) && state.point) {      // no waist joint: they turn on the spot to look
        const to = wrap(Math.atan2(state.point.y - b.y, state.point.x - b.x) - b.yaw);
        b.looking = Math.abs(to) > (b.looking ? 0.08 : 0.4);
        if (b.looking) { b.w = clamp(to * 2, -1, 1); b.yaw += b.w * dt; }
      }
    }
    r.group.position.set(b.x, b.y, 0); r.group.rotation.z = b.yaw;
  }
  // Slow machine? Draw fewer pixels and less grass until it keeps up. The first frames don't count: shaders are still compiling.
  function settle(gone) {
    if (++frames < 10) return;
    spent += gone;
    const span = light ? 30 : 10;                             // phones: judged over a second, again and again, as they slow down when warm
    if (frames % span || !gone) return;
    const each = spent / span; spent = 0;
    if (light && each < 35) before = Infinity;
    if (each < (light ? 35 : 26) || sharp <= 0.5 || each > before * 0.9) return;      // fast enough, or the last cut didn't help (a 30 Hz screen, say)
    before = each; if (each > 200) meadow?.thin(0);           // no graphics chip at all: the grass is most of the work
    else meadow?.thin(clamp(sharp, 0.5, 1));
    sharp = Math.max(0.5, sharp * clamp(Math.sqrt(20 / each), 0.5, 0.9));
    renderer.setPixelRatio(sharp); frame();
  }
  function draw(now) {
    raf = 0;
    const gone = last ? now - last : 0, dt = Math.min(gone / 1000, 0.25); last = now;
    settle(gone);
    for (const r of robots) {
      r.live = state.loose;
      if (r.live || !solo) r.t += dt;
      if (r.body && !solo) for (let left = dt; left > 1e-6; left -= 0.05) steer(r, Math.min(left, 0.05));   // small steps even when frames are slow
      r.tick(dt, state);
    }
    heaven?.tick(dt);
    meadow?.tick(dt, robots.filter(r => r.body).flatMap(r => circles(r.body)));
    if (pull && controls) {
      const f = ease(clamp(pull.f += dt / 2, 0, 1)); camera.position.lerpVectors(pull.a, pull.b, f); controls.target.lerpVectors(pull.from, pull.to, f); if (f === 1) pull = null;
    }
    controls?.update();
    renderer.shadowMap.needsUpdate = frames % 2 === 1;
    renderer.render(scene, camera); drawn?.();
    for (const r of robots) {
      const el = labels[r.name];
      if (!el) continue;
      v.copy(r.group.position).setZ(r.body?.label ?? FIXED[r.name][3]).project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2 * canvas.clientWidth).toFixed(1)}px, ${((1 - v.y) / 2 * canvas.clientHeight).toFixed(1)}px) translate(-50%, -100%)`;
    }
    request();
  }
  // the spot the robots look at: where the pointer's ray meets an upright plane in front of them
  const ray = new THREE.Raycaster(), p = new THREE.Vector2(), front = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 2.1),
    ground = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), back = new THREE.Plane(new THREE.Vector3(-1, 0, 0), ARENA[0]);
  const cast = e => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(p.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), camera);
  };
  const request = () => {
    if (visible && !document.hidden) raf ||= requestAnimationFrame(draw);
    else last = spent = 0;                                    // time spent out of sight is not a slow frame
  };
  document.addEventListener('visibilitychange', request);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; request(); }).observe(canvas);
  new ResizeObserver(frame).observe(canvas);

  const look = e => {
    const b = canvas.getBoundingClientRect(), cx = b.left + b.width * (0.5 + shift());
    state.pointer = { x: clamp((e.clientX - cx) / (b.width * 0.35), -1, 1), y: clamp(1 - 2 * (e.clientY - b.top) / b.height, -1, 1) };
    cast(e); state.point = ray.ray.intersectPlane(front, state.point ?? new THREE.Vector3()) ?? state.point;
    if (!solo) {                                              // the spot on the floor under the cursor; above the horizon, as far back as they can go
      const far = new THREE.Vector3(), hit = ray.ray.intersectPlane(ground, far);
      const at = hit && hit.x > ARENA[0] ? hit : ray.ray.intersectPlane(back, far);
      if (at) state.floor = { x: clamp(at.x, ARENA[0], ARENA[1]), y: clamp(at.y, ARENA[2], ARENA[3]) };
    }
  };
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') look(e); }, { passive: true });

  if (!solo) {
    let touch = false;                                        // a finger turns the robots: tap or drag sideways. Up and down still scrolls the page
    canvas.style.touchAction = 'pan-y';
    for (const type of ['pointerdown', 'pointermove']) canvas.addEventListener(type, e => { touch = e.pointerType === 'touch'; if (touch) look(e); }, { passive: true });
    const box = new THREE.Box3();
    const pick = e => {                                       // boxes, not triangles: cheap, and easier to hit
      cast(e);
      let best = null, near = Infinity;
      for (const r of robots) {
        const hit = ray.ray.intersectBox(box.setFromObject(r.group), v);
        if (hit && hit.distanceTo(camera.position) < near) { near = hit.distanceTo(camera.position); best = r.name; }
      }
      return best;
    };
    const point = name => {
      if (hover === name) return;
      labels[hover]?.classList.remove('on'); labels[name]?.classList.add('on');
      hover = name; canvas.style.cursor = name ? 'pointer' : '';
    };
    canvas.addEventListener('pointermove', e => { if (!touch) point(pick(e)); });
    canvas.addEventListener('pointerleave', () => point(null));
    canvas.addEventListener('click', e => { if (touch) return; const n = pick(e); if (n) labels[n]?.click(); });
    for (const [n, el] of Object.entries(labels)) {
      el.addEventListener('pointerenter', () => point(n)); el.addEventListener('focus', () => point(n));
      el.addEventListener('pointerleave', () => point(null)); el.addEventListener('blur', () => point(null));
    }
  }

  const ready = Promise.all([Promise.all(names.map(n => loadRobot(n, solo))), heaven?.ready]).then(([list]) => {
    for (const r of list) {
      if (solo) r.group.rotation.z = r.name === 'bench' || r.name === 'gantry' ? -Math.PI / 2 : 0;
      else if (MOVERS[r.name]) {
        const b = r.body = { ...MOVERS[r.name], v: 0, w: 0, turn: 0, intro: reduced.matches ? 0 : Math.min(0.8, MOVERS[r.name].x + 0.9) };
        b.x -= Math.cos(b.yaw) * b.intro; b.y -= Math.sin(b.yaw) * b.intro; steer(r, 0);
      } else { const [x, y, deg] = FIXED[r.name]; r.group.position.set(x, y, 0); r.group.rotation.z = THREE.MathUtils.degToRad(deg); }
      scene.add(r.group); robots.push(r);
    }
    scene.updateMatrixWorld(true);
    for (const r of robots) { bounds.union(new THREE.Box3().setFromObject(r.group)); if (r.roams) bounds.set(new THREE.Vector3(-r.roams, -r.roams, 0), new THREE.Vector3(r.roams, r.roams, 0.9)); }
    frame();
    if (orbit) {
      controls = new OrbitControls(camera, canvas);
      controls.target.copy(target); controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false;
      controls.addEventListener('start', () => { pull = null; });      // the visitor takes over
      controls.maxPolarAngle = Math.PI * 0.495; canvas.style.touchAction = 'pan-y';
    }
    request();
    return new Promise(ok => { drawn = ok; });
  });
  return { ready, robots, setLoose(on) { state.loose = on; request(); } };
}

/**
 * stroll(lanes): the robots that can move walk along each lane (an element with data-walkers="name name"), left to right, for ever.
 * One hidden WebGL canvas draws whichever lanes are on screen and is copied into them, so nothing lags behind when the page scrolls.
 */
export async function stroll(lanes) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }), scene = new THREE.Scene(), tilt = 0.14;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30); camera.up.set(0, 0, 1); camera.position.set(0, -10 * Math.cos(tilt), 10 * Math.sin(tilt)); camera.lookAt(0, 0, 0);
  const sun = new THREE.DirectionalLight('#fff6ea', 2.6); sun.position.set(2, -4, 5);
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9bdc6', 2.1), sun);
  const names = [...new Set(lanes.flatMap(l => l.dataset.walkers.split(' ')))], blob = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.16, depthWrite: false });
  const walkers = Object.fromEntries((await Promise.all(names.map(n => loadRobot(n, false)))).map(r => {
    const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 32), blob); shade.scale.set(MOVERS[r.name].car ? 0.3 : 0.2, 0.14, 1); shade.renderOrder = -1;
    r.body = { ...MOVERS[r.name], x: 0, y: 0, yaw: 0, w: 0, turn: 0, busy: true }; r.group.add(shade); scene.add(r.group); r.group.visible = false;
    return [r.name, r];
  }));
  const GAP = 1.1, still = { pointer: null, point: null }, seen = new Set(); let raf = 0, last = 0, t = 0, best = 1.5, n = 0, spent = 0;
  const all = lanes.map(el => {
    const view = document.createElement('canvas'), list = el.dataset.walkers.split(' '); el.append(view);
    return { el, pen: view.getContext('2d'), view, list, speed: Math.min(0.45, ...list.map(n => list.length > 2 ? 1 : MOVERS[n].top * 1.4)) };
  });
  // Zing and Ming's lane: apart for the first half, with a full turn of the arms; then Ming stops and turns round, Zing drives up,
  // they lock in the middle of the page and leave as one, with the crate on top. p: where the middle of the locked pair is.
  const crate = bigCrate(); crate.visible = false; scene.add(crate);
  function meet(lane, dt, wide) {
    const v = lane.speed, APART = 0.8, T = 1.5 * APART / v, UP = 1.2, span = wide + 3, step = (x, a, b) => ease(clamp((x - a) / (b - a), 0, 1));
    lane.t = (lane.t ?? Math.max(wide / 2 + 1.9 - 4, 0) / v) + dt;
    const p = (lane.t * v) % span - wide / 2 - 1.9, s = p / v, f = s / T + 1;      // s: seconds since they locked, f: 0 to 1 while they close up
    const hold = step(s, 0, 0.8), on = step(s, 0.9, 2.1), parcel = 1 - step(s, -T - 0.7, -T), turn = s + T + TURN + 0.8;
    for (const n of lane.list) {
      const r = walkers[n], ming = n === 'ming', level = LEVEL * (1 - hold), face = ming ? Math.PI * step(f, 0.2, 0.62) : 0;
      const hip = p - REACH + (ming ? 2 * REACH + APART * (1 - step(f, 0, 1)) : 0), down = ming ? step(f, 0.58, 0.8) : step(f, 0.1, 0.6);
      if (r.box) { r.load = LOAD * parcel; r.box.scale.setScalar(Math.max(parcel, 0.001)); }
      const moved = hip - (r.hip ?? hip); r.hip = hip; r.roll = (r.roll ?? 0) + moved * Math.cos(face) / HUB;
      const lean = r.pose(turn > 0 && turn < TURN ? fullTurn(turn, UP) : UP + (level - UP) * down, 0, r.roll, face, hold);
      r.group.rotation.z = face; r.group.position.x = hip - LEG * Math.sin(lean) * Math.cos(face); r.group.visible = true;
    }
    crate.visible = on > 0; crate.scale.setScalar(Math.max(on, 0.001)); crate.position.set(p, 0, 0.554 + 0.3 * (1 - on));
    return lane.list.map(n => walkers[n]);
  }
  // both also walk in the last lane, as themselves
  const part = r => { r.group.rotation.z = 0; if (r.box) { r.load = LOAD; r.box.scale.setScalar(1); } };
  function draw(now) {
    raf = 0; const dt = last ? Math.min((now - last) / 1000, 0.1) : 0; last = now; t += dt;
    const taken = new Set(), sharp = Math.min(devicePixelRatio, best);
    if (dt && ++n > 10) spent += dt;                          // slow device? fewer pixels first, then everyone stops where they are
    if (n === 50) { const each = spent / 40; n = spent = 0; if (each > 0.034) { if (best <= 0.75) return; best *= 0.7; } }
    for (const lane of all) {
      if (!seen.has(lane.el)) continue;
      const w = lane.el.clientWidth, h = lane.el.clientHeight, W = Math.round(w * sharp), H = Math.round(h * sharp), m = h / 1.45;       // m: pixels to a metre
      if (!W || !H) continue;
      if (lane.view.width !== W || lane.view.height !== H) { lane.view.width = W; lane.view.height = H; }
      const size = renderer.getSize(new THREE.Vector2()); if (size.x !== W || size.y !== H) renderer.setSize(W, H, false);
      camera.left = -w / m / 2; camera.right = w / m / 2; camera.bottom = -0.08; camera.top = h / m - 0.08; camera.updateProjectionMatrix();
      const span = w / m + 1.2 + GAP * (lane.list.length - 1), here = [], duet = lane.el.dataset.walkers === 'zing ming';
      if (duet) { here.push(...meet(lane, dt, w / m)); lane.list.forEach(n => taken.add(n)); }
      else lane.list.forEach((n, i) => {
        const r = walkers[n]; if (taken.has(n)) return;
        taken.add(n); here.push(r); r.body.v = lane.speed; r.t += dt; r.tick(dt, still);
        r.group.position.x = (t * lane.speed + span * 0.45 + GAP * (lane.list.length - 1 - i)) % span - span / 2; r.group.visible = true;
      });
      renderer.render(scene, camera); here.forEach(r => { r.group.visible = false; if (duet) part(r); }); crate.visible = false;
      lane.pen.clearRect(0, 0, W, H); lane.pen.drawImage(renderer.domElement, 0, 0);
    }
    request();
  }
  const request = () => { if (seen.size && !document.hidden) raf ||= requestAnimationFrame(draw); else last = 0; };
  document.addEventListener('visibilitychange', request);
  const eye = new IntersectionObserver(list => { for (const e of list) seen[e.isIntersecting ? 'add' : 'delete'](e.target); request(); });
  lanes.forEach(l => eye.observe(l));
}
