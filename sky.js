// sky.js -- a painted sky behind the robots: a summer day with a few birds, or a moonlit night. Scenery only.
import * as THREE from 'three';

const RED = new THREE.Vector3(), HEAD = new THREE.Vector3(), SIDE = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1);

export function sky(still, light) {
  const BIRDS = light ? 3 : 9; let loaded; const ready = new Promise(ok => { loaded = ok; });
  const painted = {}, paint = name => {                        // the one in view loads first, then the other, so switching is instant
    if (!painted[name]) { painted[name] = new THREE.TextureLoader().load(new URL(`robots/${name}.webp`, import.meta.url).href, () => { loaded(); paint('sky'); paint('sky-night'); }, undefined, loaded); painted[name].colorSpace = THREE.SRGBColorSpace; }
    return painted[name];
  };
  // it stands just behind the grass, facing the visitor
  const back = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.67).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ map: paint(document.documentElement.dataset.theme === 'dark' ? 'sky-night' : 'sky'), transparent: true, depthWrite: false }));
  back.position.set(-2.4, 0.3, 1.70); back.renderOrder = -3;

  // each bird: two wings of two triangles, rewritten every frame
  const at = new Float32Array(BIRDS * 12 * 3), geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3));
  const flock = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#2b3340', side: THREE.DoubleSide })); flock.frustumCulled = false;
  const own = Array.from({ length: BIRDS }, (_, i) => ({ lag: i * 0.2 + Math.random() * 0.15, out: (i % 3 - 1) * 0.16, up: Math.random() * 0.25 - 0.1, beat: 7 + Math.random() * 2, size: 0.05 + Math.random() * 0.03 }));
  const path = (a, b, to) => to.set(-1.7 + Math.cos(a) * (0.7 + b.out), 0.15 + Math.sin(a) * (1.5 + b.out), 2.0 + b.up + 0.16 * Math.sin(a * 2 + b.lag));
  let t = 2;
  const tick = dt => {
    if (!still) t += dt;
    own.forEach((b, i) => {
      const a = t * 0.3 - b.lag; path(a, b, RED); path(a + 0.02, b, HEAD).sub(RED).normalize(); SIDE.crossVectors(UP, HEAD).normalize();
      const glide = Math.sin(t * 0.7 + b.lag * 9) > 0.45 ? 0.15 : 1, flap = 0.25 + Math.sin(t * b.beat + i) * 0.75 * glide, s = b.size;
      const put = (k, along, side, up) => { for (let c = 0; c < 3; c++) at[(i * 12 + k) * 3 + c] = RED.getComponent(c) + s * (HEAD.getComponent(c) * along + SIDE.getComponent(c) * side + (c === 2 ? up : 0)); };
      for (const [k, d] of [[0, 1], [6, -1]]) {                // body, elbow, then the swept-back tip
        put(k, 0.35, 0, 0); put(k + 1, -0.3, 0, 0); put(k + 2, 0.22, d * 0.6, flap * 0.5);
        put(k + 3, 0.22, d * 0.6, flap * 0.5); put(k + 4, -0.3, 0, 0); put(k + 5, -0.35, d * 1.35, flap * 0.55 - 0.1);
      }
    });
    geo.attributes.position.needsUpdate = true;
  };
  const group = new THREE.Group(); group.add(back, flock);
  return { group, ready, tick, night(on) { back.material.map = paint(on ? 'sky-night' : 'sky'); flock.visible = !on; } };
}
