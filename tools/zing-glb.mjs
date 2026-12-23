// Zing and Ming for the site, step 2: node tools/zing-glb.mjs <folder from zing-parts.py> robots/zing.glb
// Needs: npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer (run it from a folder that has them)
import fs from 'fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, weld, simplifyPrimitive, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [dir, out] = process.argv.slice(2), { joint, files, rgb } = JSON.parse(fs.readFileSync(`${dir}/parts.json`));
const d = new Document(), buf = d.createBuffer(), mats = {}, mesh = {}, scene = d.createScene(), nodes = {};
for (const { link, color, file } of files) {
  const b = fs.readFileSync(`${dir}/${file}`), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  mats[color] ??= d.createMaterial(color).setBaseColorFactor([...rgb[color], 1]);
  (mesh[link] ??= d.createMesh(link)).addPrimitive(d.createPrimitive().setMaterial(mats[color]).setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(a).setBuffer(buf)));
}
const parent = { base: null, yoke: 'base', arm_L: 'yoke', arm_R: 'yoke', steer_L: 'base', steer_R: 'base', wheel_L: 'steer_L', wheel_R: 'steer_R' };
for (const [n, p] of Object.entries(parent)) {
  const at = joint[n].map((x, k) => x - (p ? joint[p][k] : 0) + (p || k < 2 ? 0 : .42));
  nodes[n] = d.createNode(n).setTranslation(at).addChild(d.createNode(n + '_mesh').setMesh(mesh[n]));
  (p ? nodes[p] : scene).addChild(nodes[n]);
}
const painted = new Set(['navy', 'teal', 'cream', 'coral']);              // stripes keep their edges; everything else may lose detail
await d.transform(weld(), doc => {
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const stripe = painted.has(p.getMaterial().getName()); simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: stripe ? .12 : .06, error: stripe ? .003 : .02, lockBorder: stripe });
  }
}, dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(out, d);
let tris = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const n = p.getIndices().getCount() / 3; tris += n; if (n > 700) console.log(m.getName(), p.getMaterial().getName(), n); }
console.log(out, fs.statSync(out).size, 'bytes', tris, 'triangles');
