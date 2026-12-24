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

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = V(), b = V(), c = V(), d = V(), t2 = V(), m4 = new THREE.Matrix4(), UP = V(0, 1, 0);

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

  const P = { root, body, rig, head, stick, skull, look: { x: 0, y: 0 }, bones: by, talkFor: 0, eyes: self ? 1 : 0, sitting: 0, busy: false, joints: [] }, want = [null, null], tip = V(), grips = [];
  const quat = () => new THREE.Quaternion(), DEG = Math.PI / 180, spin = (bone, axis, angle) => { const pw = bone.parent.getWorldQuaternion(quat()), bw = bone.getWorldQuaternion(quat()).premultiply(quat().setFromAxisAngle(axis, angle)); bone.quaternion.copy(pw.invert().multiply(bw)); bone.updateMatrixWorld(true); };
  const basis = (x, y) => { const z = V().crossVectors(x, y).normalize(); return quat().setFromRotationMatrix(m4.makeBasis(x, V().crossVectors(z, x), z)); };

  // Arms. Measured on the recorded movement: every arm bone runs along its own x axis; the elbow is a pure hinge
  // that folds about -z; finger joints fold about +z; the palm faces the hand's own +y.
  const ARMS = ['L_', 'R_'].map((k1) => ({ clav: by[k1 + 'Clavicle'], upper: by[k1 + 'UpperArm'], fore: by[k1 + 'Forearm'], hand: by[k1 + 'Hand'], fingers: [0, 1, 2, 3, 4].map((f1) => ['', '1', '2'].map((x) => by[`${k1}Finger${f1}${x}`])) }));
  const LIMITS = { elbow: 148 * DEG, bend: [-60 * DEG, 65 * DEG], tilt: [-22 * DEG, 32 * DEG], roll: 82 * DEG, rest: [-64 * DEG, 56 * DEG] }, PALM = 0.096; // wrist to knuckles
  const GRIPS = { // degrees for knuckle, middle and tip joints of index, middle, ring and little finger, then the thumb
    hold: [[14, 22, 12], [16, 24, 14], [18, 28, 16], [20, 32, 18], [6, 14, 22]], stick: [[10, 22, 12], [48, 78, 38], [54, 82, 40], [58, 84, 40], [16, 24, 34]],
    cup: [[26, 44, 22], [28, 46, 24], [30, 48, 26], [32, 50, 28], [10, 16, 18]], pad: [[30, 52, 30], [36, 58, 32], [38, 60, 34], [40, 60, 34], [14, 20, 26]],
  };
  /**
   * Places a hand like a person would: i 0 left, 1 right. `at` is where the knuckles go, `fingers` where they point
   * and `palm` where the palm faces, all in world space. w blends from the recorded pose (0) to this one (1).
   */
  function place(i, at, fingers, palm, grip, w) {
    const { clav, upper, fore, hand } = ARMS[i], chain = [clav, upper, fore, hand, ...ARMS[i].fingers.flat()], from = chain.map((o) => o.quaternion.clone()), ry = root.getWorldQuaternion(quat());
    const out = V(i ? 1 : -1, 0, 0).applyQuaternion(ry), ahead = V(0, 0, -1).applyQuaternion(ry), wrist = V().copy(at).addScaledVector(fingers, -PALM), S = V(), E = V(), dir = V(), x = V(), y = V(), f1 = V();
    const l1 = upper.getWorldPosition(S).distanceTo(fore.getWorldPosition(E)), l2 = E.distanceTo(hand.getWorldPosition(V()));
    for (let pass = 0; pass < 2; pass++) {
      upper.getWorldPosition(S); dir.copy(wrist).sub(S); const len = clamp(dir.length(), 0.13, l1 + l2 - 0.004); dir.normalize();
      // Hands low: elbow hangs down beside the ribs. Hands at the head: elbow comes forward and out, never behind the back.
      const h = clamp((wrist.y - S.y + 0.26) / 0.44, 0, 1), up = h * h * (3 - 2 * h), pole = V().addScaledVector(out, 0.34 + 0.4 * up).addScaledVector(UP, -1 + 0.62 * up).addScaledVector(ahead, -0.4 + 1.12 * up);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize(); const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len); E.copy(S).addScaledVector(dir, along).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
      if (pass) { x.copy(E).sub(S).normalize(); f1.copy(S).addScaledVector(dir, len).sub(E).normalize(); break; }
      // The collarbone lifts and comes forward with the upper arm
      const raised = Math.acos(clamp(-(E.y - S.y) / l1, -1, 1)), forward = clamp(E.clone().sub(S).dot(ahead) / l1, 0, 1); spin(clav, V().crossVectors(out, UP), clamp((raised - 35 * DEG) * 0.3, 0, 26 * DEG)); spin(clav, V().crossVectors(out, ahead), forward * 12 * DEG);
    }
    y.copy(f1).addScaledVector(x, -f1.dot(x)); if (y.lengthSq() < 1e-5) y.copy(ahead).addScaledVector(x, -ahead.dot(x)); y.normalize().negate();
    upper.quaternion.copy(clav.getWorldQuaternion(quat()).invert().multiply(basis(x, y))); fore.quaternion.setFromAxisAngle(V(0, 0, 1), -Math.min(LIMITS.elbow, Math.acos(clamp(x.dot(f1), -1, 1)))); clav.updateMatrixWorld(true);
    const e1 = new THREE.Euler().setFromQuaternion(fore.getWorldQuaternion(quat()).invert().multiply(basis(fingers, palm)), 'XYZ'), roll = Math.atan2(Math.sin(e1.x - LIMITS.rest[i]), Math.cos(e1.x - LIMITS.rest[i]));
    P.joints[i] = { elbow: -fore.quaternion.z, roll: roll / DEG, tilt: e1.y / DEG, bend: e1.z / DEG, elbowAhead: E.clone().sub(S).dot(ahead) };
    e1.set(LIMITS.rest[i] + clamp(roll, -LIMITS.roll, LIMITS.roll), clamp(e1.y, ...LIMITS.tilt), clamp(e1.z, ...LIMITS.bend)); hand.quaternion.setFromEuler(e1);
    if (grip) ARMS[i].fingers.forEach((j, n1) => { const g = GRIPS[grip][n1 ? n1 - 1 : 4]; j[0].quaternion.multiply(q1.setFromAxisAngle(t2.set(0, 0, 1), g[0] * DEG)); for (const k1 of [1, 2]) j[k1].quaternion.setFromAxisAngle(t2, g[k1] * DEG); });
    if (w < 1) chain.forEach((o, n1) => o.quaternion.slerpQuaternions(from[n1], o.quaternion.clone(), w)); clav.updateMatrixWorld(true);
  }
  /** The middle of a closed hand, where a stick runs through it. */
  const ring = (i, o) => { const m = ARMS[i].fingers[2]; m[0].getWorldPosition(o).add(m[1].getWorldPosition(c)).add(m[2].getWorldPosition(d)); return o.multiplyScalar(1 / 3); };
  /** Turns the head. The collarbones hang from the neck bone, so they are turned back to keep the shoulders still. */
  function lookAround(ry) {
    const neck = by.Neck, old = neck.quaternion.clone(), right = V(1, 0, 0).applyQuaternion(ry); spin(neck, UP, P.look.y * 0.35); right.applyAxisAngle(UP, P.look.y * 0.35); spin(neck, right, P.look.x * 0.4);
    const back = old.invert().multiply(neck.quaternion).invert(); for (const { clav } of ARMS) { clav.position.copy(clav.userData.home).applyQuaternion(back); clav.quaternion.premultiply(back); }
    spin(by.Head, UP, P.look.y * 0.65); right.applyAxisAngle(UP, P.look.y * 0.65); spin(by.Head, right, P.look.x * 0.6);
  }
  for (const { clav } of ARMS) clav.userData.home = clav.position.clone();
  // Hands, neck and head are posed on top of the recording, so its own values are put back before every step
  const posed = [by.Neck, by.Head, ...ARMS.flatMap((o) => [o.clav, o.upper, o.fore, o.hand, ...o.fingers.flat()])], recorded = posed.map((o) => o.quaternion.clone());

  /** A place in the palm for something held (0 left, 1 right), in metres: x along the fingers, y out of the palm. */
  P.grip = (i) => { if (!grips[i]) { const g = new THREE.Group(); g.scale.setScalar(100); ARMS[i].hand.add(g); grips[i] = g; } return grips[i]; };
  /** Hand i (0 left, 1 right): knuckles at v, fingers along `fingers`, both in body space. Palms face each other unless given. */
  P.handTo = (i, v, fingers, grip = 'hold', w = 1, palm = null) => { want[i] = { at: v.clone(), fingers: fingers.clone().normalize(), grip, w, palm: palm ? palm.clone() : V(i ? -1 : 1, 0, 0) }; };
  P.headAt = (out) => { root.updateMatrixWorld(true); return body.worldToLocal(head.getWorldPosition(out)); };
  P.talk = (s) => { P.talkFor = s; };
  let phase = 0, clock = Math.random() * 9;
  P.walk = (dt, speed) => {
    const go = P.sitting > 0 ? 0 : clamp(speed / 0.7, 0, 1), k1 = 1 - Math.exp(-dt * 9), to = { idle: (1 - go) * (P.sitting > 0 ? 0 : 1), walk: go, sit: P.sitting > 0 ? 1 : 0 }; clock += dt;
    for (const x in act) { weight[x] += (to[x] - weight[x]) * (dt > 0.3 ? 1 : k1); act[x].setEffectiveWeight(weight[x]); }
    if (act.walk) act.walk.setEffectiveTimeScale(Math.max(0.6, speed / (set.walk.speed || 1.2))); posed.forEach((o, n1) => o.quaternion.copy(recorded[n1])); mixer.update(dt); posed.forEach((o, n1) => recorded[n1].copy(o.quaternion)); P.sitting = Math.max(0, P.sitting - 1);
    let px = 0, py = 0, pz = 0, sum = 0; for (const x in act) { const s = set[x], i = Math.min(s.n - 1, Math.floor(act[x].time * s.fps)) * 3, v = weight[x]; px += s.pos[i] * v; py += s.pos[i + 1] * v; pz += s.pos[i + 2] * v; sum += v; } if (sum > 0.01) by.Bip01 ? by.Bip01.position.set(px / sum, py / sum, pz / sum) : bones[0].position.set(px / sum, py / sum, pz / sum);
    if (act.walk) phase = (act.walk.time / set.walk.clip.duration) * Math.PI * 2; if (!self) P.pose(dt);
  };
  P.sit = () => { P.sitting = 2; if (stick) stick.visible = false; if (!self) P.walk(1 / 60, 0); };
  /** Last step of a frame: head, hands and face on top of the recorded movement. */
  P.pose = (dt = 0) => {
    posed.forEach((o, n1) => o.quaternion.copy(recorded[n1])); for (const { clav } of ARMS) clav.position.copy(clav.userData.home); root.updateMatrixWorld(true); const ry = root.getWorldQuaternion(quat());
    if (P.look.y || P.look.x) lookAround(ry);
    if (stick?.visible && !want[1]) {
      const sway = Math.sin(phase) * 0.42 * weight.walk; tip.set(sway + 0.08, 0.02, -1.14 + Math.abs(sway) * 0.18); const knuckles = V(0.2 + sway * 0.05, 0.965, -0.31), shaft = tip.clone().sub(knuckles).normalize();
      // The hand lies along the shaft with the index finger pointing down it, palm in, as cane users are taught
      place(1, root.localToWorld(knuckles.clone()), shaft.clone().add(V(0, 0.42, -0.3)).normalize().applyQuaternion(ry), V(-1, -0.12, 0).applyQuaternion(ry), 'stick', 1);
      root.worldToLocal(ring(1, b)); d.copy(b).sub(tip).normalize(); stick.position.copy(tip); stick.quaternion.setFromUnitVectors(UP, d);
    }
    for (const i of [0, 1]) if (want[i]) { const o = want[i]; place(i, body.localToWorld(o.at), o.fingers.applyQuaternion(ry), o.palm.applyQuaternion(ry), o.grip, o.w); want[i] = null; }
    P.talkFor -= dt; const say = P.talkFor > 0 ? 1 : 0, s1 = Math.abs(Math.sin(clock * 8.3)) * say, s2 = Math.max(0, Math.sin(clock * 5.1 + 1)) * say; morph('aa', s1 * 0.36); morph('oh', s2 * 0.4); morph('ee', Math.max(0, Math.sin(clock * 6.7 + 2)) * 0.45 * say); morph('pp', Math.max(0, Math.sin(clock * 9.7)) ** 6 * 0.7 * say);
    const blink = self ? P.eyes : clock % 4.1 < 0.13 ? 1 : 0; morph('blinkL', blink); morph('blinkR', blink); root.updateMatrixWorld(true);
  };
  P.walk(0.5, 0); P.pose(0); return P;
}
