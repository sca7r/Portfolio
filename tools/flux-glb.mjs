// Flux with his whole rig (table, cart, cable post), for his own page: node tools/flux-glb.mjs <flux repo> robots
// Takes the arm from robots/gantry.glb and bench.glb and puts the rest of the rig from the URDF around it. Same needs as zing-glb.mjs.
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, meshopt, weld, simplifyPrimitive, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [repo, out] = process.argv.slice(2), urdf = `${repo}/sim/urdf`, io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const stl = file => { const b = fs.readFileSync(file), n = b.readUInt32LE(80), a = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) a[i * 9 + k] = b.readFloatLE(96 + i * 50 + k * 4); return a; };
for (const [name, kind] of [['gantry', 'overhead'], ['bench', 'mobile']]) {
  const d = await io.read(`${out}/${name}.glb`); await d.transform(dequantize());
  const root = d.getRoot(), buf = root.listBuffers()[0], node = Object.fromEntries(root.listNodes().map(n => [n.getName(), n])), mats = Object.fromEntries(root.listMaterials().map(m => [m.getName(), m])), fresh = new Set();
  const add = (link, file, rgb, at, move = [0, 0, 0]) => {
    const key = 'c_' + rgb.map(c => Math.round(c * 255)).join('_'), a = stl(`${urdf}/meshes/${file}`).map((v, i) => v + at[i % 3]);
    mats[key] ??= d.createMaterial(key).setBaseColorFactor([...rgb, 1]);                    // screen values, like the rest of this file: robots.js converts every c_ colour
    const p = d.createPrimitive().setMaterial(mats[key]).setAttribute('POSITION', d.createAccessor().setType('VEC3').setArray(a).setBuffer(buf)); fresh.add(p);
    node[link].addChild(d.createNode(file.slice(0, -4)).setTranslation(move).setMesh(d.createMesh(file.slice(0, -4)).addPrimitive(p)));
  };
  for (const link of ['cell', 'bridge', 'carriage']) node[link]?.listChildren().filter(n => n.getMesh()).forEach(n => n.dispose());       // the light version's few frame parts
  const text = fs.readFileSync(`${urdf}/flux_${kind}.urdf`, 'utf8');
  for (const [, link, body] of text.matchAll(/<link name="([^"]+)">(.*?)<\/link>/gs)) {
    if (!/^(cell|bridge|carriage)$/.test(link)) continue;
    for (const [, xyz, file, rgba] of body.matchAll(/<visual><origin xyz="([^"]+)"\/><geometry><mesh filename="([^"]+)"\/><\/geometry><material name="[^"]*"><color rgba="([^"]+)"/g)) {
      add(link, file.slice(7), rgba.split(' ').slice(0, 3).map(Number), xyz.split(' ').map(Number));
    }
  }
  for (const m of JSON.parse(fs.readFileSync(`${repo}/web/assets/${kind}.json`)).moving) if (m.file) add(m.link, m.file, m.rgb, [0, 0, 0], m.centre);      // pulleys and hose wheels
  await d.transform(weld(), () => { for (const p of fresh) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: .3, error: .002 }); }, dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const file = `${out}/${name}-rig.glb`; await io.write(file, d); console.log(file, fs.statSync(file).size >> 10, 'KB', root.listMeshes().flatMap(m => m.listPrimitives()).reduce((s, p) => s + p.getIndices().getCount() / 3, 0), 'triangles');
}
