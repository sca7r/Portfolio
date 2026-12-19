// grass.js -- a patch of meadow in the wind. Scenery only: the planner in drive.mjs knows nothing about it.
import * as THREE from 'three';

const RX = 2.75, RY = 2.9, MID = [-0.15, 0.25];       // an oval with a ragged, fading edge
const WIND = new THREE.Vector2(0.4, 1).normalize();                   // from the left, a little towards the viewer

export function grass(still, light) {
  const BLADES = light ? 5000 : 20000, SEEDS = light ? 20 : 90;
  const blade = new THREE.InstancedBufferGeometry(), pos = [], index = [], rows = [0, 0.55];
  for (const h of rows) pos.push(-1 + h * 0.5, 0, h, 1 - h * 0.5, 0, h);
  pos.push(0, 0, 1); index.push(0, 1, 2, 1, 3, 2, 2, 3, 4);
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
  blade.setIndex(index);
  const root = new Float32Array(BLADES * 4), tint = new Float32Array(BLADES);
  let n = 0;
  while (n < BLADES) {
    const a = Math.random() * 2 * Math.PI, r = Math.sqrt(Math.random()), edge = 0.86 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7);
    const fade = Math.min(1, (edge - r) / 0.3);
    if (fade <= 0 || Math.random() > fade + 0.15) continue;
    root.set([MID[0] + Math.cos(a) * r * RX, MID[1] + Math.sin(a) * r * RY, (0.045 + Math.random() ** 2 * 0.075) * (0.35 + 0.65 * fade), Math.random() * Math.PI], n * 4);
    tint[n++] = Math.random();
  }
  blade.setAttribute('root', new THREE.InstancedBufferAttribute(root, 4));
  blade.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 1));
  blade.instanceCount = BLADES;

  const uniforms = { time: { value: 0 }, wind: { value: WIND }, feet: { value: Array.from({ length: 8 }, () => new THREE.Vector3(99, 99, 0.1)) } };
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 root; attribute float tint; uniform float time; uniform vec2 wind; uniform vec3 feet[8]; varying vec3 vGrass;
      float gust(vec2 p) {                                     // long fronts rolling through, bent so they never look ruled
        float along = dot(p, wind), across = dot(p, vec2(-wind.y, wind.x));
        float front = sin(along * 1.7 - time * 2.9 + 0.9 * sin(across * 1.4 + time * 0.35));
        return pow(0.5 + 0.5 * front, 2.5) * (0.65 + 0.35 * sin(time * 0.47 + across * 0.6));
      }`).replace('#include <begin_vertex>', `
      float h = position.z, g = gust(root.xy), tall = root.z;
      float lean = 0.28 + 1.05 * g + (0.07 + 0.12 * g) * sin(time * 9.0 + tint * 40.0 + root.x * 6.0);
      vec2 away = vec2(0.0);
      for (int i = 0; i < 8; i++) {                            // the grass parts round whoever is standing in it
        vec2 d = root.xy - feet[i].xy; float k = 1.0 - smoothstep(feet[i].z * 0.55, feet[i].z * 1.15, length(d));
        away += normalize(d + 1e-4) * k; tall *= 1.0 - 0.45 * k;
      }
      vec2 dir = normalize(wind + away * 1.5 + 0.35 * vec2(cos(tint * 50.0), sin(tint * 50.0)));
      float bend = lean * h;
      vec3 transformed = vec3(root.xy + vec2(cos(root.w), sin(root.w)) * position.x * ${light ? '0.01' : '0.006'} + dir * tall * h * sin(bend), tall * h * cos(bend));
      vec3 low = vec3(0.035, 0.075, 0.018), high = mix(vec3(0.16, 0.33, 0.05), vec3(0.42, 0.45, 0.12), tint * tint);
      vGrass = mix(low, high, h) * (1.0 + 1.1 * g * h);        // a gust shows its pale side`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrass;').replace('#include <color_fragment>', 'diffuseColor.rgb = vGrass;');
  };
  const field = new THREE.Mesh(blade, material); field.frustumCulled = false; field.receiveShadow = true;

  // earth under the blades, fading out before they do
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), x = c.getContext('2d'), soil = x.createRadialGradient(128, 128, 60, 128, 128, 104);
  soil.addColorStop(0, 'rgba(48,66,26,1)'); soil.addColorStop(1, 'rgba(48,66,26,0)'); x.fillStyle = soil; x.fillRect(0, 0, 256, 256);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, RY * 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  earth.position.set(...MID, -0.002); earth.renderOrder = -1;

  // an invisible lid: the soil is see-through at its edge, and some robots' mounts reach below the floor
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40 }));
  lid.position.z = -0.004; lid.renderOrder = -2;

  // seeds torn loose by the gusts
  const seed = new THREE.BufferGeometry(), at = new Float32Array(SEEDS * 3), own = Array.from({ length: SEEDS }, () => [Math.random(), Math.random(), Math.random()]);
  seed.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const seeds = new THREE.Points(seed, new THREE.PointsMaterial({ color: '#b98a35', size: 0.016, transparent: true, opacity: 0.85 })); seeds.frustumCulled = false; seeds.visible = !still;

  const group = new THREE.Group(); group.add(lid, earth, field, seeds);
  return {
    group,
    night(on) { earth.material.color.set(on ? '#5c6f8c' : '#ffffff'); seeds.material.color.set(on ? '#ffe680' : '#b98a35'); seeds.material.size = on ? 0.04 : 0.016; },   // seeds by day, fireflies by night
    thin(part) { blade.instanceCount = Math.round(BLADES * part); },
    tick(dt, circles) {
      if (!still) uniforms.time.value += dt;
      circles.slice(0, 8).forEach(([px, py, r], i) => uniforms.feet.value[i].set(px, py, r));
      const t = uniforms.time.value;
      own.forEach(([a, b, d], i) => {
        const run = (a + t * (0.16 + 0.12 * d)) % 1, y = -2.3 + run * 5.2;
        at.set([-1.9 + b * 3.4 + run * 1.1, y, 0.06 + d * 0.5 * Math.sin(run * Math.PI) + 0.05 * Math.sin(t * 3 + i)], i * 3);
      });
      seed.attributes.position.needsUpdate = true;
    },
  };
}
