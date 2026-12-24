// The three places in the story: the street, the office and the living room.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, U } from './perception.js';
import { makePerson } from './people.js';
import { L } from './text.js';

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
}
const speckle = (x, w, h, n, a) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${a * rnd()})`; x.fillRect(rnd() * w, rnd() * h, 2, 2); } };
const paving = (rx, ry) => canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = '#b9b3a8'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = `hsl(38 9% ${64 + rnd() * 9}%)`; x.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61); }
  speckle(x, w, h, 1600, 0.09);
}, rx, ry);
const asphalt = (rx, ry) => canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#4a4d52'; x.fillRect(0, 0, w, h); speckle(x, w, h, 6000, 0.13); }, rx, ry);
const wood = (rx, ry) => canvasTex(256, 256, (x, w, h) => {
  for (let i = 0; i < 4; i++) { x.fillStyle = `hsl(28 34% ${46 + rnd() * 8}%)`; x.fillRect(i * 64, 0, 63, h); x.fillStyle = 'rgba(0,0,0,.07)'; for (let k = 0; k < 14; k++) x.fillRect(i * 64 + rnd() * 62, 0, 1, h); }
}, rx, ry);
function facade(cols, floors, wallC) {
  return canvasTex(cols * 48, floors * 64, (x, w, h) => {
    x.fillStyle = wallC; x.fillRect(0, 0, w, h); speckle(x, w, h, w * h / 60, 0.07);
    for (let i = 0; i < cols; i++) for (let j = 0; j < floors - 1; j++) {
      const X = i * 48 + 11, Y = j * 64 + 12;
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(X - 3, Y - 3, 32, 44);
      const g = x.createLinearGradient(X, Y, X + 26, Y + 38); g.addColorStop(0, '#9cc3df'); g.addColorStop(1, rnd() > 0.7 ? '#e8c98d' : '#4d6b85');
      x.fillStyle = g; x.fillRect(X, Y, 26, 38); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(X + 12, Y, 2, 38);
    }
  });
}
function sign(en, ar, bg = '#1f4fb8', fg = '#fff', w = 512, h = 160) {
  return canvasTex(w, h, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 ${h * 0.36}px "Segoe UI", sans-serif`; x.fillText(en, w / 2, h * 0.31);
    x.font = `600 ${h * 0.32}px "Segoe UI", Tahoma, sans-serif`; x.fillText(ar, w / 2, h * 0.72);
  });
}

export class World {
  constructor() {
    this.group = new THREE.Group(); this.col = []; this.movers = []; this.cues = []; this.path = []; this.spawn = { x: 0, z: 0, yaw: 0 };
    this.sky = 0xa9cdec; this.indoor = false; this.range = 15; this.t = 0;
  }
  put(o, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); o.rotation.y = ry; this.group.add(o); return o; }
  mesh(g, m, x, y, z, ry = 0, shadow = true) { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return this.put(o, x, y, z, ry); }
  /** Register something Adam can touch and the headset can see. x,z centre, y bottom. */
  solid(x, y, z, w, h, d, label, o = {}) {
    const c = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, label, shape: 'box', ...o };
    this.col.push(c); return c;
  }
  box(w, h, d, x, y, z, m, label, o = {}) {
    const g = o.round ? new RoundedBoxGeometry(w, h, d, 4, o.round) : new THREE.BoxGeometry(w, h, d);
    const me = this.mesh(g, m, x, y + h / 2, z);
    if (label) this.solid(x, y, z, w, h, d, label, o.col);
    return me;
  }
  cyl(r0, r1, h, x, y, z, m, label, o = {}) {
    const me = this.mesh(new THREE.CylinderGeometry(r1, r0, h, o.seg || 20), m, x, y + h / 2, z);
    if (label) this.solid(x, y, z, r0 * 2, h, r0 * 2, label, o.col);
    return me;
  }
  cone(x, z) {
    const orange = mat(0xf0641e, 'hazard', { rough: 0.6 }), white = mat(0xf5f5f0, 'hazard', { rough: 0.5 });
    this.mesh(new RoundedBoxGeometry(0.42, 0.05, 0.42, 3, 0.02), orange, x, 0.025, z);
    this.mesh(new THREE.CylinderGeometry(0.03, 0.17, 0.68, 24), orange, x, 0.39, z);
    this.mesh(new THREE.CylinderGeometry(0.082, 0.122, 0.17, 24), white, x, 0.42, z);
    this.solid(x, 0, z, 0.42, 0.78, 0.42, L.cone, { shape: 'cone' });
  }
  tree(x, z) {
    const bark = mat(0x6b4f3a, 'neutral'), leaf = mat(0x5d8f45, 'neutral', { rough: 1 });
    this.cyl(0.15, 0.1, 2.6, x, 0, z, bark, L.tree);
    for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.62 : 0; this.mesh(new THREE.IcosahedronGeometry(0.72 + rnd() * 0.3, 2), leaf, x + Math.cos(a) * r, 3.1 + (i ? rnd() * 0.5 : 0.75), z + Math.sin(a) * r); }
    this.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 24), mat(0x5b4636, 'ground'), x, 0.012, z, 0, false);
  }
  person(x, z, yaw, o) { const p = makePerson(o); this.put(p.root, x, 0, z, yaw); return p; }
  update(dt, player) { this.t += dt; for (const m of this.movers) m(dt, player, this.t); }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isMesh && o.material.map) o.material.map.dispose(); }); }
}

const moveCol = (c, x, z, w, d) => { c.x0 = x - w / 2; c.x1 = x + w / 2; c.z0 = z - d / 2; c.z1 = z + d / 2; };

/** Someone walking back and forth on a line. Waits politely if Adam is right in front. */
function stroller(w, person, axis, a, b, fixed, speed, label) {
  const c = w.solid(0, 0, 0, 0.5, 1.75, 0.5, label, { live: true });
  let p = a, dir = Math.sign(b - a);
  w.movers.push((dt, pl) => {
    const x = axis === 'x' ? p : fixed, z = axis === 'z' ? p : fixed;
    const dx = pl.x - x, dz = pl.z - z, ahead = (axis === 'x' ? dx : dz) * dir;
    const stop = Math.hypot(dx, dz) < 1.15 && ahead > 0;
    if (!stop) { p += dir * speed * dt; if ((dir > 0) === (p > Math.max(a, b)) && (p > Math.max(a, b) || p < Math.min(a, b))) dir = p > Math.max(a, b) ? -1 : 1; }
    const X = axis === 'x' ? p : fixed, Z = axis === 'z' ? p : fixed;
    person.root.position.set(X, 0, Z);
    person.root.rotation.y = axis === 'z' ? (dir < 0 ? 0 : Math.PI) : (dir < 0 ? Math.PI / 2 : -Math.PI / 2);
    person.walk(dt, stop ? 0 : speed); moveCol(c, X, Z, 0.5, 0.5);
  });
}

function car(color) {
  const g = new THREE.Group(), body = mat(color, 'hazard', { rough: 0.28, metal: 0.35 }), glass = mat(0x1d2a36, 'neutral', { rough: 0.1, metal: 0.4 }), tyre = mat(0x17181b, 'neutral'), rim = mat(0xc4cad2, 'neutral', { metal: 0.7, rough: 0.3 });
  const m = (geo, ma, x, y, z) => { const o = new THREE.Mesh(geo, ma); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  m(new RoundedBoxGeometry(1.76, 0.62, 4.2, 6, 0.2), body, 0, 0.62, 0);
  m(new RoundedBoxGeometry(1.5, 0.58, 2.2, 6, 0.22), glass, 0, 1.12, 0.15); m(new RoundedBoxGeometry(1.42, 0.08, 1.6, 4, 0.03), body, 0, 1.4, 0.15);
  for (const x of [-0.8, 0.8]) for (const z of [-1.3, 1.3]) { m(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 28).rotateZ(Math.PI / 2), tyre, x, 0.33, z); m(new THREE.CylinderGeometry(0.19, 0.19, 0.235, 20).rotateZ(Math.PI / 2), rim, x, 0.33, z); }
  const lamp = mat(0xfff3cf, 'person', { emissive: 0xffe9b0, emissiveIntensity: 1.5 }), tail = mat(0xb01c22, 'hazard', { emissive: 0xb01c22, emissiveIntensity: 0.8 });
  for (const x of [-0.6, 0.6]) { m(new RoundedBoxGeometry(0.34, 0.14, 0.08, 3, 0.03), lamp, x, 0.68, -2.08); m(new RoundedBoxGeometry(0.34, 0.12, 0.08, 3, 0.03), tail, x, 0.7, 2.08); }
  return g;
}

export function buildStreet() {
  const w = new World();
  const curb = mat(0xd5d2ca, 'ground'), metal = mat(0x4b5563, 'neutral', { rough: 0.4, metal: 0.6 }), glassy = mat(0x6e93ad, 'wall', { rough: 0.12, metal: 0.4 });
  // Ground
  const plane = (W, D, x, y, z, m) => { const o = w.mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), m, x, y, z, 0, false); return o; };
  plane(4.7, 70, 0, 0, -25, mat(0xffffff, 'ground', { map: paving(3, 44) })); plane(6.7, 90, 5.7, -0.1, -25, mat(0xffffff, 'ground', { map: asphalt(4, 50) })); plane(5, 70, 11.55, 0, -25, mat(0xffffff, 'ground', { map: paving(3, 44) }));
  for (const [a, b] of [[10, -39.8], [-44.2, -60]]) for (const x of [2.35, 9.05]) w.mesh(new THREE.BoxGeometry(0.16, 0.14, a - b), curb, x, -0.03, (a + b) / 2, 0, false);
  const white = mat(0xf1f1ec, 'goal', { rough: 0.7 }), lane = mat(0xe8e4d8, 'ground');
  for (let i = 0; i < 7; i++) plane(0.52, 3.6, 2.95 + i * 0.92, -0.09, -42, white);
  for (let z = 8; z > -60; z -= 4) if (z > -39 || z < -46) plane(0.14, 2, 5.7, -0.09, z, lane);

  // Buildings, both sides
  let z = 8; const tones = ['#c9a27e', '#b8c0c6', '#d9c7a4', '#a9786a', '#c4cbb8', '#cdb7a6', '#9fb0bf'];
  for (let i = 0; z > -58; i++) {
    const d = 7 + rnd() * 4, fl = 3 + Math.floor(rnd() * 3), h = fl * 3.2, cz = z - d / 2, cols = Math.round(d / 2);
    w.box(7, h, d - 0.04, -5.85, 0, cz, mat(0xffffff, 'wall', { map: facade(cols, fl, tones[i % 7]) }), L.wall);
    w.box(0.1, 2.1, d * 0.62, -2.32, 0.35, cz, glassy); w.box(0.5, 0.09, d * 0.74, -2.1, 2.75, cz, mat([0x9c2f2f, 0x23574e, 0x274a86, 0xb5792a][i % 4], 'neutral'));
    if (cz > -36 || cz < -47) w.box(7, h + 2, d - 0.04, 17.4, 0, cz, mat(0xffffff, 'wall', { map: facade(cols, fl, tones[(i + 3) % 7]) }), L.wall);
    z -= d;
  }
  // Office building across the road
  w.box(7, 17, 11, 17.4, 0, -41.8, mat(0xffffff, 'wall', { map: facade(6, 6, '#8fa5bb') }), L.wall);
  w.box(0.2, 2.6, 2.2, 13.85, 0, -42, mat(0x17314f, 'goal', { rough: 0.1, metal: 0.4 }));
  w.mesh(new THREE.BoxGeometry(0.12, 0.75, 3), mat(0xffffff, 'goal', { map: sign('Nour Office', 'مكتب نور') }), 13.8, 3.1, -42);
  // Home door
  w.box(0.12, 2.15, 1.05, -2.28, 0, 0, mat(0x7c4a2d, 'neutral', { rough: 0.6 }));

  // Obstacles on the way, same in both runs
  const steel = mat(0xd9dde2, 'hazard', { rough: 0.4, metal: 0.4 }), board = mat(0x23272e, 'hazard');
  for (const s of [-1, 1]) { const b = w.mesh(new RoundedBoxGeometry(0.62, 0.98, 0.04, 3, 0.015), board, 0.45, 0.48, -5.5 + s * 0.17); b.rotation.x = s * -0.3; }
  w.solid(0.45, 0, -5.5, 0.66, 0.95, 0.5, L.sign);
  const table = mat(0xe6dfd2, 'hazard', { rough: 0.5 }), chair = mat(0x8a5a36, 'hazard');
  w.cyl(0.42, 0.42, 0.05, -1.35, 0.72, -10, table); w.cyl(0.05, 0.04, 0.72, -1.35, 0, -10, metal); w.solid(-1.35, 0, -10, 0.84, 0.77, 0.84, L.table);
  for (const dz of [-0.85, 0.85]) { w.box(0.42, 0.05, 0.42, -1.35, 0.45, -10 + dz, chair, null, { round: 0.02 }); w.box(0.42, 0.5, 0.05, -1.35, 0.48, -10 + dz * 1.23, chair, null, { round: 0.02 }); w.solid(-1.35, 0, -10 + dz * 1.1, 0.44, 0.98, 0.5, L.chair); for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) w.cyl(0.015, 0.015, 0.45, -1.35 + a, 0, -10 + dz + b, metal, null, { seg: 8 }); }
  for (const pz of [-8.2, -20, -35.5]) { w.cyl(0.075, 0.05, 4.6, 1.85, 0, pz, metal, L.pole); w.box(0.9, 0.08, 0.24, 1.5, 4.55, pz, metal, null, { round: 0.03 }); w.cyl(0.13, 0.13, 0.2, 1.85, 0, pz, metal); }
  w.tree(1.75, -13); w.tree(1.75, -31.2); w.tree(11.9, -20); w.tree(11.9, -31); w.tree(11.9, -8); w.tree(11.2, -50);
  // Road works: cones and barrier, pass on the left
  w.cone(-0.35, -15.8); w.cone(0.55, -15.5); w.cone(1.5, -15.8);
  for (const y of [0.5, 0.82]) for (let i = 0; i < 6; i++) w.box(0.4, 0.2, 0.05, -0.2 + i * 0.4, y, -17, i % 2 ? steel : mat(0xe2561b, 'hazard'));
  w.box(0.06, 1.05, 0.4, -0.35, 0, -17, metal); w.box(0.06, 1.05, 0.4, 1.95, 0, -17, metal); w.solid(0.8, 0, -17, 2.4, 1.05, 0.3, L.barrier);
  plane(1.7, 1.6, 0.9, 0.012, -18.2, mat(0x3a2f27, 'hazard')); w.solid(0.95, 0, -18.2, 1.9, 0.3, 1.6, L.hole);
  // The low beam: a cane passes underneath, a forehead does not
  const pipe = mat(0xe0b02c, 'hazard', { rough: 0.4, metal: 0.4 });
  for (const x of [-2.1, 0.55]) for (const dz of [-0.5, 0.5]) w.cyl(0.035, 0.035, 3.4, x, 0, -23 + dz, pipe, x > 0 ? L.pole : null);
  for (const dz of [-0.5, 0.5]) w.mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.75, 14).rotateZ(Math.PI / 2), pipe, -0.78, 1.62, -23 + dz);
  w.box(2.7, 0.06, 1.1, -0.78, 3.0, -23, mat(0xa97c4e, 'neutral')); w.solid(-0.8, 1.5, -23, 2.7, 0.24, 1.1, L.beam, { head: true });
  // Scooter left across the pavement
  const sc = new THREE.Group(), scM = mat(0x2aa38a, 'hazard', { rough: 0.4 });
  const sp = (g, m, x, y, zz) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, zz); o.castShadow = true; sc.add(o); };
  sp(new RoundedBoxGeometry(0.95, 0.07, 0.16, 3, 0.03), scM, 0, 0.17, 0); sp(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 12), metal, 0.52, 0.66, 0); sp(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 12).rotateX(Math.PI / 2), scM, 0.52, 1.16, 0);
  for (const x of [-0.55, 0.55]) sp(new THREE.TorusGeometry(0.1, 0.035, 12, 24), mat(0x17181b, 'hazard'), x, 0.13, 0);
  w.put(sc, 0.85, 0, -28.4, 0.15); w.solid(0.85, 0, -28.4, 1.35, 1.15, 0.36, L.scooter);
  // Bench: the first destination
  const slat = mat(0x9a6a3f, 'goal', { rough: 0.7 });
  for (let i = 0; i < 4; i++) w.box(0.11, 0.04, 1.7, -1.9 + i * 0.13, 0.44, -34, slat); for (let i = 0; i < 3; i++) w.box(0.04, 0.11, 1.7, -2.02, 0.58 + i * 0.15, -34, slat);
  for (const dz of [-0.7, 0.7]) w.box(0.5, 0.44, 0.05, -1.72, 0, -34 + dz, metal); w.solid(-1.75, 0, -34, 0.6, 0.95, 1.75, L.bench);
  // Planters close the ends
  for (const [x, zz] of [[-1.4, -47], [0.2, -47], [1.6, -47], [10.2, -46.8], [12, -46.8], [10.2, -37.2], [12, -37.2], [-1.2, 2.6], [0.4, 2.6], [1.8, 2.6]]) { w.box(1.45, 0.6, 0.6, x, 0, zz, mat(0x8d8577, 'neutral'), L.planter, { round: 0.05 }); for (let i = 0; i < 4; i++) w.mesh(new THREE.IcosahedronGeometry(0.26, 1), mat(0x4e8547, 'neutral', { rough: 1 }), x - 0.5 + i * 0.33, 0.72, zz); }

  // Curb: a soft edge you feel, not a crash. The gate opens with the walk signal.
  w.solid(2.55, 0, -18.4, 0.1, 0.4, 43.2, L.curb, { soft: true, unseen: true }); w.solid(2.55, 0, -47, 0.1, 0.4, 5.6, L.curb, { soft: true, unseen: true });
  const gate = w.solid(2.55, 0, -42, 0.1, 0.4, 4.4, L.redlight, { soft: true, unseen: true });
  for (const zz of [-39.7, -44.3]) w.solid(5.8, 0, zz, 6.4, 0.4, 0.1, L.curb, { soft: true, unseen: true });

  // Signal
  const lights = [];
  for (const [x, zz] of [[2.0, -39.3], [9.6, -44.8]]) {
    w.cyl(0.06, 0.06, 3, x, 0, zz, metal, L.pole); w.box(0.26, 0.7, 0.24, x, 2.5, zz, mat(0x15181d, 'neutral'), null, { round: 0.04 });
    const r = new THREE.MeshBasicMaterial({ color: 0xff3b30 }), g = new THREE.MeshBasicMaterial({ color: 0x2bff88 });
    for (const [m, y] of [[r, 3.03], [g, 2.72]]) for (const dz of [-0.13, 0.13]) { const o = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), m); o.rotation.y = dz < 0 ? Math.PI : 0; w.put(o, x, y, zz + dz, o.rotation.y); }
    lights.push({ r, g });
  }
  w.walkOpen = false;
  w.movers.push((dt, p, t) => {
    const k = (t + 4) % 19, onRoad = p.x > 2.5 && p.x < 9.1 && p.z < -39 && p.z > -45;
    w.walkOpen = (k > 9.5 && k < 17) || onRoad; gate.off = w.walkOpen; w.carsStop = k > 7.5 || onRoad;
    const seen = Math.max(U.uMode.value, U.uSight.value); // a cane cannot tell him the colour of a light
    for (const l of lights) { l.r.color.setHex(w.walkOpen ? 0x2a0907 : 0xff3b30).multiplyScalar(seen); l.g.color.setHex(w.walkOpen ? 0x2bff88 : 0x06240f).multiplyScalar(seen); }
  });

  // Traffic
  w.cars = [];
  const paint = [0xc8443a, 0x2f62b5, 0xe8e6df, 0x3a3f47, 0xd9a02e, 0x5f8f77];
  for (let i = 0; i < 6; i++) {
    const dir = i < 3 ? -1 : 1, x = i < 3 ? 4.05 : 7.35, g = car(paint[i]);
    w.put(g, x, -0.1, 0, dir < 0 ? 0 : Math.PI);
    w.cars.push({ g, x, z: (i % 3) * 24 - 30 + (dir > 0 ? 9 : 0), dir, v: 8, col: w.solid(x, 0, 0, 1.8, 1.45, 4.2, L.car, { live: true }) });
  }
  w.movers.push((dt) => {
    for (const c of w.cars) {
      const stop = c.dir < 0 ? -37.2 : -46.8; let free = w.carsStop ? (stop - c.z) * c.dir : 99; if (free < -0.5) free = 99;
      for (const o of w.cars) if (o !== c && o.dir === c.dir) { const gap = (o.z - c.z) * c.dir - 6; if (gap > -5.9 && gap < free) free = gap; }
      const want = Math.min(8.5, Math.max(0, (free - 0.3) * 1.5)); c.v += Math.max(-14 * dt, Math.min(4 * dt, want - c.v)); c.v = Math.max(0, c.v);
      c.z += c.v * c.dir * dt; if (c.dir < 0 && c.z < -62) c.z = 16; if (c.dir > 0 && c.z > 16) c.z = -62;
      c.g.position.z = c.z; moveCol(c.col, c.x, c.z, 1.8, 4.2);
    }
  });
  stroller(w, w.person(0, 0, 0, { coat: 0xb4553f, pants: 0x39455a, hair: 0x1c1512, bun: true }), 'z', -25.5, -39, 0.75, 1.0, L.person);
  stroller(w, w.person(0, 0, 0, { coat: 0x4c6b52, hair: 0x6b5a48, skin: 0xe0ac86 }), 'z', -30, 4, 10.8, 1.2, L.person);

  w.path = [[0, 0], [-0.55, -3.6], [-0.65, -6.6], [0.25, -8.6], [0.3, -11.6], [-0.9, -14.2], [-1.25, -15.6], [-1.25, -19], [0.2, -20.4], [1.4, -21.7], [1.4, -24.4], [-0.3, -26.8], [-0.7, -29.4], [-0.4, -33.5], [0.2, -38], [0.6, -41.6], [2.2, -42], [9.6, -42], [12.6, -42]];
  w.bench = { x: -0.6, z: -33.6 }; w.door = { x: 12.4, z: -42 };
  w.bounds = [-2.2, 13.6, -46.6, 2.2];
  return w;
}

function room(w, x0, x1, z0, z1, tint, map) {
  const m = w.mesh(new THREE.PlaneGeometry(x1 - x0, z0 - z1).rotateX(-Math.PI / 2), mat(tint, 'ground', { map }), (x0 + x1) / 2, 0, (z0 + z1) / 2, 0, false); return m;
}

export function buildOffice() {
  const w = new World(); w.indoor = true; w.sky = 0xdfe6ec; w.range = 11;
  const plaster = mat(0xeef0ee, 'wall', { rough: 0.95 }), trim = mat(0x8a949e, 'wall'), oak = mat(0xb98b5a, 'neutral', { rough: 0.6 }), dark = mat(0x23272e, 'neutral', { rough: 0.5 }), metal = mat(0xaab2bb, 'hazard', { rough: 0.35, metal: 0.6 });
  room(w, -7, 7, 0.4, -30, 0xffffff, wood(7, 6));
  const wall = (x0, z0, x1, z1) => {
    const W = Math.abs(x1 - x0) + 0.14, D = Math.abs(z1 - z0) + 0.14, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    w.box(W, 2.7, D, x, 0, z, plaster, L.wall); w.box(W + 0.03, 0.12, D + 0.03, x, 0, z, trim);
  };
  wall(-5, 0.4, 5, 0.4); wall(-5, 0.4, -5, -6); wall(5, 0.4, 5, -6); wall(-6.6, -6, -1.6, -6); wall(1.6, -6, 5, -6);
  wall(-1.6, -6, -1.6, -8.2); wall(-1.6, -10.2, -1.6, -20); wall(1.6, -6, 1.6, -20);
  wall(-6.6, -6, -6.6, -12.6); wall(-6.6, -12.6, -1.6, -12.6);
  wall(-7, -20, -1.6, -20); wall(1.6, -20, 7, -20); wall(-7, -20, -7, -30); wall(7, -20, 7, -30); wall(-7, -30, 7, -30);
  // Reception
  w.box(2.3, 1.05, 0.7, 3, 0, -3.2, oak, L.desk, { round: 0.04 }); w.box(2.4, 0.05, 0.8, 3, 1.05, -3.2, mat(0xf4f4f0, 'neutral', { rough: 0.3 }));
  w.person(3, -4.1, Math.PI, { coat: 0x7a4f8c, hair: 0x1a1412, bun: true });
  const plant = (x, z) => { w.cyl(0.2, 0.26, 0.45, x, 0, z, mat(0xe8e2d6, 'neutral'), L.plant); for (let i = 0; i < 7; i++) { const l = w.mesh(new THREE.SphereGeometry(0.3, 12, 8), mat(0x47794a, 'neutral', { rough: 1 }), x + Math.cos(i) * 0.17, 0.85 + (i % 3) * 0.17, z + Math.sin(i * 1.3) * 0.17); l.scale.set(0.4, 1, 0.5); l.rotation.set(Math.sin(i) * 0.6, i, Math.cos(i) * 0.6); } };
  plant(-4.3, -5.3); plant(6.3, -20.8); plant(-6.3, -29.3);
  w.box(0.85, 0.42, 2.1, -4.3, 0, -2, mat(0x3f6f8f, 'neutral'), L.sofa, { round: 0.1 }); w.box(0.25, 0.8, 2.1, -4.72, 0, -2, mat(0x3f6f8f, 'neutral'), null, { round: 0.1 });
  // Doors and signs along the corridor
  for (const z of [-9, -13.2, -17]) { w.box(0.05, 2.1, 0.95, 1.5, 0, z, oak); w.mesh(new THREE.SphereGeometry(0.035, 12, 10), metal, 1.45, 1.02, z + 0.38); }
  const plate = (en, ar, x, y, z, ry, c) => w.mesh(new THREE.PlaneGeometry(0.9, 0.28), mat(0xffffff, 'goal', { map: sign(en, ar, c) }), x, y, z, ry, false);
  plate('Kitchen', 'المطبخ', -1.5, 2.35, -9.2, Math.PI / 2, '#1d6b52'); plate('Open office', 'المكاتب', 0, 2.45, -19.9, 0);
  w.box(3.2, 0.3, 0.1, 0, 2.4, -20, plaster);
  // Kitchen
  const top = mat(0xdfe3e6, 'neutral', { rough: 0.25 });
  w.box(0.7, 0.88, 4.4, -6.1, 0, -9.3, mat(0x3d5a66, 'neutral'), L.counter, { round: 0.02 }); w.box(0.76, 0.05, 4.5, -6.1, 0.88, -9.3, top);
  w.box(0.4, 0.5, 0.4, -6.15, 0.93, -9.2, mat(0x1b1d21, 'goal', { rough: 0.3 }), null, { round: 0.05 }); w.box(0.05, 0.08, 0.2, -5.95, 1.3, -9.2, mat(0x2bff88, 'goal', { emissive: 0x2bff88, emissiveIntensity: 1 }));
  w.cup = w.cyl(0.035, 0.045, 0.1, -5.88, 0.93, -9.2, mat(0xffffff, 'goal', { rough: 0.3 }));
  w.cyl(0.55, 0.55, 0.05, -3.7, 0.72, -11.4, oak); w.cyl(0.05, 0.05, 0.72, -3.7, 0, -11.4, metal); w.solid(-3.7, 0, -11.4, 1.1, 0.77, 1.1, L.table);
  w.box(0.8, 1.9, 0.75, -2.3, 0, -6.6, mat(0xd6dade, 'neutral', { rough: 0.3, metal: 0.3 }), L.fridge, { round: 0.04 });
  // Corridor hazards
  const yellow = mat(0xf2c51d, 'hazard', { rough: 0.5 });
  for (const s of [-1, 1]) { const b = w.mesh(new RoundedBoxGeometry(0.4, 0.75, 0.03, 3, 0.012), yellow, 0.5, 0.36, -12 + s * 0.13); b.rotation.x = s * -0.32; } w.solid(0.5, 0, -12, 0.44, 0.72, 0.42, L.wet, { shape: 'cone' });
  for (const y of [0.2, 0.62, 1.0]) w.box(0.62, 0.04, 1.0, -1.05, y, -16, metal); for (const a of [-0.28, 0.28]) for (const b of [-0.47, 0.47]) w.cyl(0.016, 0.016, 1.08, -1.05 + a, 0.05, -16 + b, metal, null, { seg: 8 });
  w.box(0.4, 0.26, 0.4, -1.05, 0.64, -16.1, mat(0xb98d5f, 'hazard')); w.solid(-1.05, 0, -16, 0.66, 1.12, 1.04, L.trolley);
  // Desks
  const station = (x, z, mine) => {
    const k = mine ? 'goal' : 'neutral';
    w.box(1.7, 0.05, 0.8, x, 0.72, z, mine ? mat(0xb98b5a, 'goal', { rough: 0.6 }) : oak, null, { round: 0.02 }); for (const a of [-0.78, 0.78]) w.box(0.05, 0.72, 0.7, x + a, 0, z, dark); w.solid(x, 0, z, 1.7, 0.77, 0.8, mine ? L.mydesk : L.desk);
    w.box(0.72, 0.42, 0.03, x, 0.95, z - 0.18, dark, null, { round: 0.01 }); w.box(0.66, 0.36, 0.01, x, 0.98, z - 0.16, mat(0x9ec5ea, k, { emissive: 0x5c8fc0, emissiveIntensity: 0.35 })); w.box(0.06, 0.2, 0.06, x, 0.77, z - 0.19, dark); w.box(0.44, 0.02, 0.15, x, 0.77, z + 0.13, dark);
    w.box(0.48, 0.07, 0.48, x, 0.44, z + 0.85, dark, null, { round: 0.03 }); w.box(0.46, 0.55, 0.06, x, 0.55, z + 1.1, dark, null, { round: 0.03 }); w.cyl(0.03, 0.03, 0.44, x, 0, z + 0.85, metal); if (!mine) w.solid(x, 0, z + 0.9, 0.5, 1.05, 0.55, L.chair);
  };
  station(-4.2, -23); station(-4.2, -27); station(4.2, -23); station(4.6, -28.2, true);
  w.person(-4.2, -23.95, 0, { coat: 0x355c7d, hair: 0x2b2019 });
  stroller(w, w.person(0, 0, 0, { coat: 0x2f6f6a, hair: 0x120e0c, skin: 0xa8714f }), 'x', -2.2, 2.0, -21.7, 0.8, L.colleague);
  w.spawn = { x: 0, z: -0.6, yaw: 0 };
  w.kitchen = { x: -5.1, z: -9.2 }; w.desk = { x: 4.1, z: -26.6 };
  w.path1 = [[0, -0.6], [0, -6.4], [-0.3, -8.4], [-0.9, -9.2], [-5.1, -9.2]];
  w.path2 = [[-5.1, -9.2], [-1.2, -9.2], [-0.6, -10.4], [-0.55, -13], [0.55, -14.6], [0.6, -17.4], [0.1, -19.4], [0.2, -22.8], [1.4, -25.2], [4.1, -26.6]];
  w.path = w.path1; w.bounds = [-7, 7, -30, 0.4];
  return w;
}

export function buildHome(screenTexture) {
  const w = new World(); w.indoor = true; w.sky = 0xf0dcc0; w.range = 9;
  const paint = mat(0xe9dccb, 'wall', { rough: 1 }), oak = mat(0xa87548, 'neutral', { rough: 0.6 }), cloth = mat(0x4a6a86, 'neutral', { rough: 1 }), dark = mat(0x17191d, 'neutral', { rough: 0.4 });
  room(w, -4, 4, 1, -7, 0xffffff, wood(4, 2));
  w.box(8, 3, 0.15, 0, 0, -7, paint); w.box(0.15, 3, 8, -4, 0, -3, paint); w.box(0.15, 3, 8, 4, 0, -3, paint);
  w.mesh(new THREE.PlaneGeometry(4, 3).rotateX(-Math.PI / 2), mat(0xb5524a, 'ground', { rough: 1 }), 0, 0.01, -3.7, 0, false);
  w.box(2.6, 0.4, 0.95, 0, 0.05, -1.75, cloth, null, { round: 0.1 }); w.box(2.6, 0.6, 0.28, 0, 0.35, -1.25, cloth, null, { round: 0.1 }); for (const s of [-1, 1]) w.box(0.3, 0.62, 0.95, s * 1.4, 0.05, -1.75, cloth, null, { round: 0.1 });
  w.box(2.6, 0.42, 0.45, 0, 0, -6.6, oak, null, { round: 0.03 });
  w.box(2.5, 1.45, 0.06, 0, 0.72, -6.72, dark, null, { round: 0.02 }); w.box(0.3, 0.07, 0.24, 0.85, 0.42, -6.55, mat(0xf2f4f8, 'person', { rough: 0.3 }), null, { round: 0.02 });
  w.screen = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: screenTexture })); w.put(w.screen, 0, 1.445, -6.68);
  w.box(0.9, 0.05, 0.5, 0, 0.36, -3.9, oak, null, { round: 0.02 }); for (const a of [-0.38, 0.38]) for (const b of [-0.18, 0.18]) w.cyl(0.02, 0.02, 0.36, a, 0, -3.9 + b, dark);
  w.box(0.5, 1.9, 1.5, -3.65, 0, -4.8, oak); for (let i = 0; i < 26; i++) w.box(0.2, 0.2 + rnd() * 0.12, 0.04, -3.38, 0.25 + (i % 4) * 0.42, -5.4 + rnd() * 1.2, mat([0x9c3d3d, 0x3d6b9c, 0xc79a3f, 0x4c7d56, 0xe6e0d2][i % 5], 'neutral'));
  w.cyl(0.02, 0.02, 1.55, 3.2, 0, -5.9, dark); w.cyl(0.3, 0.2, 0.32, 3.2, 1.5, -5.9, mat(0xffe2ab, 'person', { emissive: 0xffc870, emissiveIntensity: 1.2 }));
  w.cyl(0.2, 0.27, 0.45, 3.3, 0, -1.6, mat(0xe8e2d6, 'neutral')); for (let i = 0; i < 6; i++) { const l = w.mesh(new THREE.SphereGeometry(0.34, 12, 8), mat(0x47794a, 'neutral', { rough: 1 }), 3.3 + Math.cos(i) * 0.18, 0.95 + (i % 3) * 0.2, -1.6 + Math.sin(i * 1.3) * 0.18); l.scale.set(0.38, 1, 0.5); l.rotation.set(Math.sin(i) * 0.6, i, 0); }
  w.spawn = { x: 0, z: -1.85, yaw: 0 }; w.bounds = [-4, 4, -7, 1];
  return w;
}
