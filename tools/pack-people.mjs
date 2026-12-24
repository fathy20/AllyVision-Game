// Turns the downloaded characters and movements (raw/, Microsoft Rocketbox, MIT) into small files for the game.
// Run: node tools/pack-people.mjs   then: python tools/pack-textures.py
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
globalThis.window = { innerWidth: 1, innerHeight: 1, URL }; globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) }; // textures are packed separately
const THREE = await import('three'); const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const load = (p) => { const b = readFileSync(p); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const FACE = /Eye|Jaw|Lip|Tongue|Mouth|Masseter|Caninus|Cheek|brow|Nose|lip/;
const MORPHS = { blinkL: 'AK_09_EyeBlinkLeft', blinkR: 'AK_10_EyeBlinkRight', smileL: 'AK_44_MouthSmileLeft', smileR: 'AK_45_MouthSmileRight', brow: 'AK_03_BrowInnerUp', aa: 'AA_VI_10_aa', ee: 'AA_VI_11_E', oh: 'AA_VI_13_O', pp: 'AA_VI_01_PP', ss: 'AA_VI_07_SS' };

/** File layout: length of the JSON part, the JSON part, then the raw arrays it points to. */
function write(path, meta, arrays) {
  let at = 0; meta.arrays = arrays.map((a) => { const e = { at, n: a.length, t: a.constructor.name }; at += Math.ceil(a.byteLength / 4) * 4; return e; });
  const head = Buffer.from(JSON.stringify(meta)), pad = (4 - ((head.length + 4) % 4)) % 4, out = Buffer.alloc(4 + head.length + pad + at);
  out.writeUInt32LE(head.length + pad, 0); head.copy(out, 4); out.fill(32, 4 + head.length, 4 + head.length + pad);
  arrays.forEach((a, i) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(out, 4 + head.length + pad + meta.arrays[i].at));
  writeFileSync(path, out); return out.length;
}
const arr = (list, a) => list.push(a) - 1;

function person(name, file, full) {
  const root = load(file); root.updateMatrixWorld(true); let mesh; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  const g = mesh.geometry, arrays = [], bones = [], all = []; root.traverse((o) => { if (o.isBone) all.push(o); });
  for (const b of all) bones.push({ n: b.name, p: all.indexOf(b.parent), t: b.position.toArray().map((v) => +v.toFixed(4)), q: b.quaternion.toArray().map((v) => +v.toFixed(6)) });
  const skin = mesh.skeleton.bones.map((b) => all.findIndex((x) => x.name === b.name)), inv = new Float32Array(mesh.skeleton.boneInverses.flatMap((m) => m.elements)), A = g.attributes, dict = mesh.morphTargetDictionary, parts = [], used = Object.entries(MORPHS).filter(([k]) => full || /^(blink|aa|oh)/.test(k));
  [mesh.material].flat().forEach((m, mi) => {
    const map = new Map(), idx = [], src = [];
    for (const r of g.groups.filter((q) => q.materialIndex === mi)) for (let i = r.start; i < r.start + r.count; i++) {
      const key = [A.position.getX(i), A.position.getY(i), A.position.getZ(i), A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i), A.uv.getX(i), A.uv.getY(i)].map((v) => v.toFixed(3)).join();
      let k = map.get(key); if (k === undefined) { k = src.length; map.set(key, k); src.push(i); } idx.push(k);
    }
    if (!src.length) return; const pick = (a, size, T, f = (v) => v) => { const o = new T(src.length * size); src.forEach((s, j) => { for (let c = 0; c < size; c++) o[j * size + c] = f(a.array[s * a.itemSize + c]); }); return o; };
    const w = new Uint8Array(src.length * 4); src.forEach((s, j) => { const v = [0, 1, 2, 3].map((c) => A.skinWeight.array[s * 4 + c]), t = v.reduce((x, y) => x + y, 0) || 1; const q = v.map((x) => Math.round((x / t) * 255)); q[q.indexOf(Math.max(...q))] += 255 - q.reduce((x, y) => x + y, 0); w.set(q, j * 4); });
    const part = { m: m.name.split('_').pop(), i: arr(arrays, new Uint16Array(idx)), pos: arr(arrays, pick(A.position, 3, Float32Array)), nor: arr(arrays, pick(A.normal, 3, Int8Array, (v) => Math.round(v * 127))), uv: arr(arrays, pick(A.uv, 2, Float32Array)), si: arr(arrays, pick(A.skinIndex, 4, Uint8Array)), sw: arr(arrays, w), morph: {} };
    for (const [k, n] of used) { const at = dict[`blendShape1.${n}`] ?? dict[n]; if (at === undefined) continue; const d = pick(g.morphAttributes.position[at], 3, Int16Array, (v) => Math.round(v * 2000)); if (d.some((v) => v)) part.morph[k] = arr(arrays, d); }
    parts.push(part);
  });
  const size = write(`assets/people/${name}.bin`, { bones, skin, inv: arr(arrays, inv), bind: mesh.bindMatrix.elements, parts }, arrays);
  console.log(name, parts.map((p) => `${p.m}:${arrays[p.pos].length / 3}v ${arrays[p.i].length / 3}t [${Object.keys(p.morph)}]`).join(' '), (size / 1024).toFixed(0), 'KB');
}

function moves(list) {
  const arrays = [], clips = {}, FPS = 30;
  for (const [name, file] of Object.entries(list)) {
    if (!existsSync(file)) { console.log('missing', file); continue; }
    const c = load(file).animations.reduce((a, b) => (b.tracks.length > (a?.tracks.length || 0) ? b : a), null), n = Math.max(2, Math.round(c.duration * FPS) + 1), tracks = [], at = (t) => t.createInterpolant(new t.values.constructor(t.getValueSize()));
    for (const t of c.tracks) { const [bone, prop] = [t.name.slice(0, t.name.lastIndexOf('.')), t.name.split('.').pop()]; if (prop !== 'quaternion' || FACE.test(bone)) continue; const f = at(t), o = new Int16Array(n * 4); for (let i = 0; i < n; i++) { const v = f.evaluate(Math.min(c.duration, i / FPS)); for (let k = 0; k < 4; k++) o[i * 4 + k] = Math.round(v[k] * 32767); } tracks.push({ b: bone, a: arr(arrays, o) }); }
    const p = c.tracks.find((t) => t.name === 'Bip01.position') || c.tracks.find((t) => /Pelvis\.position/.test(t.name)), f = at(p), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set(f.evaluate(Math.min(c.duration, i / FPS)), i * 3);
    const go = [0, 2].map((k) => pos[(n - 1) * 3 + k] - pos[k]); for (let i = 0; i < n; i++) for (const [j, k] of [[0, 0], [1, 2]]) pos[i * 3 + k] -= pos[k] * 0 + go[j] * (i / (n - 1)); // walk on the spot
    const mid = [0, 2].map((k) => { let s = 0; for (let i = 0; i < n; i++) s += pos[i * 3 + k]; return s / n; }); for (let i = 0; i < n; i++) { pos[i * 3] -= mid[0]; pos[i * 3 + 2] -= mid[1]; }
    clips[name] = { d: (n - 1) / FPS, fps: FPS, root: p.name.split('.')[0], pos: arr(arrays, pos), speed: +(Math.hypot(...go) / 100 / c.duration).toFixed(3), tracks };
    console.log(name, `${c.duration.toFixed(2)}s ${tracks.length} bones, ${clips[name].speed} m/s, height ${pos[1].toFixed(1)}`);
  }
  console.log('moves', (write('assets/people/moves.bin', { clips }, arrays) / 1024).toFixed(0), 'KB');
}

mkdirSync('assets/people', { recursive: true }); const P = 'raw/people', M = 'raw/moves';
if (process.argv[2] !== 'moves') { person('adam', `${P}/Male_Adult_03/Male_Adult_03_facial.fbx`, true); person('salma', `${P}/Female_Adult_07/Female_Adult_07_facial.fbx`); person('omar', `${P}/Male_Adult_12/Male_Adult_12_facial.fbx`); person('karim', `${P}/Business_Male_06/Business_Male_06_facial.fbx`); }
moves({ walk: `${M}/m_walk_neutral_01.fbx`, brisk: `${M}/m_walk_fast_01.fbx`, walkF: `${M}/f_walk_neutral_01.fbx`, idle: `${M}/m_idle_breathe_01.fbx`, idleF: `${M}/f_idle_breathe_01.fbx`, sit: `${M}/m_sit_chair_breathe_01.fbx`, sitF: `${M}/f_sit_chair_breathe_01.fbx` });
