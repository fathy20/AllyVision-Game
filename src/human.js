// Realistic people: Microsoft Rocketbox characters (MIT licence) with recorded movement.
import * as THREE from 'three';
import { mat } from './perception.js';
import MOVES from '../assets/people/moves.bin';
import ADAM from '../assets/people/adam.bin';
import SALMA from '../assets/people/salma.bin';
import OMAR from '../assets/people/omar.bin';
import KARIM from '../assets/people/karim.bin';
import { PICTURES } from './pictures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TYPES = { Float32Array, Int16Array, Uint16Array, Int8Array, Uint8Array };

/** Reads the files written by tools/pack-people.mjs. */
function open(bytes) {
  const b = bytes.buffer, o = bytes.byteOffset, n = new DataView(b, o).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, o + 4, n)));
  const src = o % 4 ? { b: bytes.slice().buffer, o: 0 } : { b, o }; meta.arrays = meta.arrays.map((a) => new TYPES[a.t](src.b, src.o + 4 + n + a.at, a.n)); return meta;
}
const FILES = { adam: ADAM, salma: SALMA, omar: OMAR, karim: KARIM }, opened = {}, WOMAN = new Set(['salma']);
const person = (k) => (opened[k] ||= open(FILES[k]));

let clips;
function moves() {
  if (clips) return clips; const f = open(MOVES); clips = {};
  for (const [name, c] of Object.entries(f.clips)) {
    const n = f.arrays[c.pos].length / 3, times = Float32Array.from({ length: n }, (_, i) => i / c.fps);
    const tracks = c.tracks.map((t) => new THREE.QuaternionKeyframeTrack(`${t.b}.quaternion`, times, Float32Array.from(f.arrays[t.a], (v) => v / 32767)));
    clips[name] = { clip: new THREE.AnimationClip(name, c.d, tracks), speed: c.speed, root: c.root, pos: f.arrays[c.pos], fps: c.fps, n };
  }
  return clips;
}

const loader = new THREE.TextureLoader(), textures = {}, looks = {}, shapes = {};
function picture(name, color) {
  if (!PICTURES[name]) return undefined; if (textures[name]) return textures[name];
  const t = loader.load(PICTURES[name]); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (textures[name] = t);
}
function skin(k, part, kind) {
  const id = `${k}_${part}`; if (looks[id + kind]) return looks[id + kind];
  const o = part === 'opacity' ? { map: picture(id, true), alphaTest: 0.35, side: THREE.DoubleSide, rough: 0.8 } : { map: picture(id, true), normalMap: picture(`${id}_n`), roughnessMap: picture(`${id}_r`), rough: PICTURES[`${id}_r`] ? 1 : part === 'head' ? 0.62 : 0.85 };
  if (!o.roughnessMap) delete o.roughnessMap; if (!o.normalMap) delete o.normalMap; return (looks[id + kind] = mat(0xffffff, kind, o));
}
function shape(k, i) {
  const id = k + i; if (shapes[id]) return shapes[id]; const f = person(k), p = f.parts[i], A = f.arrays, g = new THREE.BufferGeometry(), at = (n, s, norm) => new THREE.BufferAttribute(A[n], s, norm);
  g.setIndex(at(p.i, 1)); g.setAttribute('position', at(p.pos, 3)); g.setAttribute('normal', at(p.nor, 3, true)); g.setAttribute('uv', at(p.uv, 2)); g.setAttribute('skinIndex', at(p.si, 4)); g.setAttribute('skinWeight', at(p.sw, 4, true));
  const names = Object.keys(p.morph); if (names.length) { g.morphTargetsRelative = true; g.morphAttributes.position = names.map((n) => { const a = new THREE.BufferAttribute(Float32Array.from(A[p.morph[n]], (v) => v / 2000), 3); a.name = n; return a; }); }
  g.userData.keep = true; return (shapes[id] = g);
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = V(), b = V(), c = V(), d = V(), e = V(), n = V(), t2 = V(), m4 = new THREE.Matrix4(), UP = V(0, 1, 0);

/** Stands facing -z with feet at y = 0, in metres. */
export function makeHuman(k, { self = false, cane = false } = {}) {
  const f = person(k), kind = self ? 'self' : 'person', root = new THREE.Group(), body = new THREE.Group(), rig = new THREE.Group(); root.add(body, rig); rig.scale.setScalar(0.01); rig.rotation.y = Math.PI;
  const bones = f.bones.map((x) => { const o = new THREE.Bone(); o.name = x.n; o.position.fromArray(x.t); o.quaternion.fromArray(x.q); return o; }); f.bones.forEach((x, i) => (x.p < 0 ? rig : bones[x.p]).add(bones[i]));
  const by = Object.fromEntries(bones.map((x) => [x.name.replace('Bip01_', ''), x])), inv = f.arrays[f.inv], skeleton = new THREE.Skeleton(f.skin.map((i) => bones[i]), f.skin.map((_, i) => new THREE.Matrix4().fromArray(inv, i * 16))), bind = new THREE.Matrix4().fromArray(f.bind), faces = [];
  f.parts.forEach((p, i) => { const s = new THREE.SkinnedMesh(shape(k, i), skin(k, p.m, kind)); s.bind(skeleton, bind); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; rig.add(s); if (s.morphTargetInfluences?.length) faces.push(s); });
  const morph = (name, v) => { for (const s of faces) { const i = s.morphTargetDictionary[name]; if (i !== undefined) s.morphTargetInfluences[i] = v; } };

  // An anchor in the middle of the skull, in metres and facing forward, for the headset
  const hi = f.skin.findIndex((i) => bones[i].name === 'Bip01_Head'), headBind = new THREE.Matrix4().fromArray(inv, hi * 16).invert(), hp = f.arrays[f.parts.find((p) => p.m === 'head').pos], box = new THREE.Box3(); headBind.decompose(a, q1, b);
  for (let i = 0; i < hp.length; i += 3) { c.set(hp[i], hp[i + 1], hp[i + 2]).applyMatrix4(bind); if (c.y > a.y - 1) box.expandByPoint(c); }
  const mid = box.getCenter(V()), head = new THREE.Group(); m4.compose(mid, q2.setFromAxisAngle(UP, Math.PI), V(100, 100, 100)); headBind.clone().invert().multiply(m4).decompose(head.position, head.quaternion, head.scale); by.Head.add(head);
  const skull = box.getSize(V()).multiplyScalar(0.01);

  const mixer = new THREE.AnimationMixer(rig), M = moves(), w = WOMAN.has(k), set = { idle: M[w ? 'idleF' : 'idle'], walk: M[w ? 'walkF' : self ? 'brisk' : 'walk'], sit: M[w ? 'sitF' : 'sit'] }, act = {}, weight = { idle: 1, walk: 0, sit: 0 };
  for (const x in set) if (set[x]) { act[x] = mixer.clipAction(set[x].clip); act[x].play(); act[x].time = Math.random() * set[x].clip.duration; act[x].setEffectiveWeight(weight[x]); }

  let stick = null;
  if (cane) {
    const part = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = true; return o; }; stick = new THREE.Group();
    stick.add(part(new THREE.CylinderGeometry(0.0085, 0.0075, 0.84, 14), mat(0xf4f6f8, kind, { rough: 0.3 }), 0.62), part(new THREE.CylinderGeometry(0.0085, 0.0085, 0.2, 14), mat(0xc8232e, kind, { rough: 0.35 }), 0.11), part(new THREE.SphereGeometry(0.019, 16, 12), mat(0xf4f6f8, kind, { rough: 0.35 }), 0.012), part(new THREE.CapsuleGeometry(0.0145, 0.2, 6, 14), mat(0x141518, kind, { rough: 0.8 }), 1.12)); root.add(stick);
  }

  const P = { root, body, rig, head, stick, skull, look: { x: 0, y: 0 }, bones: by, talkFor: 0, eyes: self ? 1 : 0, sitting: 0, busy: false }, want = [null, null], tip = V(), grips = [];
  const turn = (bone, axis, angle) => { bone.parent.getWorldQuaternion(q2); bone.getWorldQuaternion(q1); q1.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)); bone.quaternion.copy(q2.invert().multiply(q1)); bone.updateMatrixWorld(true); };
  const swing = (bone, from, to) => { bone.parent.getWorldQuaternion(q2); bone.getWorldQuaternion(q1); q1.premultiply(new THREE.Quaternion().setFromUnitVectors(from, to)); bone.quaternion.copy(q2.invert().multiply(q1)); bone.updateMatrixWorld(true); };
  /** Two-bone reach in world space: i 0 left, 1 right. */
  function reach(i, target) {
    const s = i ? 'R_' : 'L_', U = by[s + 'UpperArm'], F = by[s + 'Forearm'], H = by[s + 'Hand']; U.getWorldPosition(a); F.getWorldPosition(b); H.getWorldPosition(c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    d.copy(target).sub(a); const len = clamp(d.length(), 0.08, l1 + l2 - 0.006), x = (l1 * l1 - l2 * l2 + len * len) / (2 * len), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); d.normalize();
    n.set(i ? 0.55 : -0.55, -1, 0.45).applyQuaternion(root.getWorldQuaternion(q1)); n.addScaledVector(d, -n.dot(d)).normalize(); e.copy(a).addScaledVector(d, x).addScaledVector(n, h);
    swing(U, t2.copy(b).sub(a).normalize(), n.copy(e).sub(a).normalize()); F.getWorldPosition(b); H.getWorldPosition(c); e.copy(target); swing(F, t2.copy(c).sub(b).normalize(), n.copy(e).sub(b).normalize());
  }
  /** Turns the palm: `fingers` is where they point, `inward` where the palm faces (world space). */
  const mx = new THREE.Matrix4(), my = new THREE.Matrix4(), side = V(), palm = V();
  const frame = (m, f, p) => { side.crossVectors(p, f).normalize(); return m.makeBasis(f, side, t2.crossVectors(f, side)); };
  function orient(i, fingers, inward) {
    const s = i ? 'R_' : 'L_', H = by[s + 'Hand']; H.getWorldPosition(a); by[s + 'Finger2'].getWorldPosition(b).sub(a).normalize(); by[s + 'Finger1'].getWorldPosition(c); by[s + 'Finger4'].getWorldPosition(d); c.sub(d);
    palm.crossVectors(i ? c : b, i ? b : c).normalize(); frame(mx, b, palm); d.copy(inward).addScaledVector(fingers, -inward.dot(fingers)).normalize(); frame(my, fingers, d);
    q1.setFromRotationMatrix(my.multiply(mx.invert())); H.getWorldQuaternion(q2); q1.multiply(q2); H.parent.getWorldQuaternion(q2); H.quaternion.copy(q2.invert().multiply(q1)); H.updateMatrixWorld(true);
  }
  const curl = (i, k1, first = 1) => { const s = i ? 'R_Finger' : 'L_Finger'; for (let j = first; j < 5; j++) for (const x of ['', '1', '2']) { const o = by[`${s}${j}${x}`]; if (o) o.quaternion.multiply(q1.setFromAxisAngle(t2.set(0, 0, 1), -k1 * (x ? 0.95 : 0.75))); } };

  /** Something held in the hand (0 left, 1 right), in metres. */
  P.grip = (i) => { if (!grips[i]) { const g = new THREE.Group(); g.scale.setScalar(100); g.position.set(9, 0, 0); by[i ? 'R_Hand' : 'L_Hand'].add(g); grips[i] = g; } return grips[i]; };
  /** Hand i (0 left, 1 right) to a point in body space; `grip` is where the fingers point, palms facing each other. */
  P.handTo = (i, v, grip) => { want[i] = (want[i] || V()).copy(v); want[i].on = true; want[i].grip = grip; };
  P.headAt = (out) => { root.updateMatrixWorld(true); return body.worldToLocal(head.getWorldPosition(out)); };
  P.talk = (s) => { P.talkFor = s; };
  let phase = 0, clock = Math.random() * 9;
  P.walk = (dt, speed) => {
    const go = P.sitting > 0 ? 0 : clamp(speed / 0.7, 0, 1), k1 = 1 - Math.exp(-dt * 9), to = { idle: (1 - go) * (P.sitting > 0 ? 0 : 1), walk: go, sit: P.sitting > 0 ? 1 : 0 }; clock += dt;
    for (const x in act) { weight[x] += (to[x] - weight[x]) * (dt > 0.3 ? 1 : k1); act[x].setEffectiveWeight(weight[x]); }
    if (act.walk) act.walk.setEffectiveTimeScale(Math.max(0.6, speed / (set.walk.speed || 1.2))); mixer.update(dt); P.sitting = Math.max(0, P.sitting - 1);
    let px = 0, py = 0, pz = 0, sum = 0; for (const x in act) { const s = set[x], i = Math.min(s.n - 1, Math.floor(act[x].time * s.fps)) * 3, v = weight[x]; px += s.pos[i] * v; py += s.pos[i + 1] * v; pz += s.pos[i + 2] * v; sum += v; } if (sum > 0.01) by.Bip01 ? by.Bip01.position.set(px / sum, py / sum, pz / sum) : bones[0].position.set(px / sum, py / sum, pz / sum);
    if (act.walk) phase = (act.walk.time / set.walk.clip.duration) * Math.PI * 2; if (!self) P.pose(dt);
  };
  P.sit = () => { P.sitting = 2; if (stick) stick.visible = false; if (!self) P.walk(1 / 60, 0); };
  /** Last step of a frame: head, hands and face on top of the recorded movement. */
  P.pose = (dt = 0) => {
    root.updateMatrixWorld(true); const ry = root.getWorldQuaternion(new THREE.Quaternion()), right = V(1, 0, 0).applyQuaternion(ry);
    if (P.look.y || P.look.x) { turn(by.Neck, UP, P.look.y * 0.4); turn(by.Head, UP, P.look.y * 0.6); right.applyAxisAngle(UP, P.look.y); turn(by.Neck, right, P.look.x * 0.4); turn(by.Head, right, P.look.x * 0.6); }
    if (stick?.visible && !want[1]?.on) {
      const sway = Math.sin(phase) * 0.42 * weight.walk; tip.set(sway + 0.08, 0.02, -1.12 + Math.abs(sway) * 0.18); const wrist = V(0.21, 1.0, -0.24), dir = tip.clone().sub(wrist).normalize(); reach(1, root.localToWorld(wrist.clone())); orient(1, dir.clone().applyQuaternion(ry), V(-1, -0.25, 0).applyQuaternion(ry)); curl(1, 1.05, 2); curl(1, 0.35); root.updateMatrixWorld(true);
      root.worldToLocal(by.R_Finger2.getWorldPosition(b)); b.x -= 0.022; d.copy(b).sub(tip).normalize(); stick.position.copy(tip); stick.quaternion.setFromUnitVectors(UP, d);
    }
    for (const i of [0, 1]) if (want[i]?.on) { reach(i, body.localToWorld(e.copy(want[i])).clone()); if (want[i].grip) { orient(i, want[i].grip.clone().normalize().applyQuaternion(ry), V(i ? -1 : 1, 0, 0).applyQuaternion(ry)); curl(i, 0.4); } else curl(i, 0.5); want[i].on = false; }
    P.talkFor -= dt; const say = P.talkFor > 0 ? 1 : 0, s1 = Math.abs(Math.sin(clock * 8.3)) * say, s2 = Math.max(0, Math.sin(clock * 5.1 + 1)) * say; morph('aa', s1 * 0.55); morph('oh', s2 * 0.5); morph('ee', Math.max(0, Math.sin(clock * 6.7 + 2)) * 0.45 * say); morph('pp', Math.max(0, Math.sin(clock * 9.7)) ** 6 * 0.7 * say);
    const blink = self ? P.eyes : clock % 4.1 < 0.13 ? 1 : 0; morph('blinkL', blink); morph('blinkR', blink); root.updateMatrixWorld(true);
  };
  P.walk(0.5, 0); P.pose(0); return P;
}
