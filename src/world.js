// The three places in the story: the street, the office and the living room.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat, U } from './perception.js';
import { makeHuman } from './human.js';
import { L } from './text.js';
import { building, makeCar, streetDetails, streetLamp, tree } from './city.js';
import { surface } from './surfaces.js';
import * as props from './props.js';

const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function canvasTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  return t;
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
    this.sky = 0xb9cad8; this.indoor = false; this.range = 15; this.t = 0;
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
    props.cone(this, x, z);
    this.solid(x, 0, z, 0.42, 0.78, 0.42, L.cone, { shape: 'cone' });
  }
  person(x, z, yaw, who) { const p = makeHuman(who); this.put(p.root, x, 0, z, yaw); this.movers.push((dt) => { if (!p.busy) p.walk(dt, 0); }); return p; }
  update(dt, player) { this.t += dt; for (const m of this.movers) m(dt, player, this.t); }
  dispose() { this.group.traverse((o) => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isMesh && o.material.map && !o.isSkinnedMesh) o.material.map.dispose(); }); }
}

const moveCol = (c, x, z, w, d) => { c.x0 = x - w / 2; c.x1 = x + w / 2; c.z0 = z - d / 2; c.z1 = z + d / 2; };

/** Someone walking back and forth on a line. Waits politely if Adam is right in front. */
function stroller(w, person, axis, a, b, fixed, speed, label) {
  const c = w.solid(0, 0, 0, 0.5, 1.75, 0.5, label, { live: true }); person.busy = true;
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

export function buildStreet() {
  const w = new World();
  const metal = mat(0x4b5563, 'neutral', { rough: 0.4, metal: 0.6 });
  // Ground
  const plane = (W, D, x, y, z, m) => { const o = w.mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), m, x, y, z, 0, false); return o; };
const real = (W, D, x, y, z, name, tile, tint = 0xffffff) => { const g = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * W / tile, uv.getY(n) * D / tile); return w.mesh(g, mat(tint, 'ground', { ...surface(name) }), x, y, z, 0, false); };
  real(4.7, 70, 0, 0, -25, 'concrete_pavement', 2.2, 0xd8d2c8); real(6.7, 90, 5.7, -0.1, -25, 'asphalt_02', 2.6, 0xb4b4b8); real(5, 70, 11.55, 0, -25, 'concrete_pavement', 2.2, 0xd8d2c8);
  const white = mat(0xf1f1ec, 'goal', { rough: 0.7 }), lane = mat(0xe8e4d8, 'ground');
  for (let i = 0; i < 7; i++) plane(0.52, 3.6, 2.95 + i * 0.92, -0.09, -42, white);
  for (let z = 8; z > -60; z -= 4) if (z > -39 || z < -46) plane(0.14, 2, 5.7, -0.09, z, lane);

  // Buildings, both sides
  let z = 8;
  for (let i = 0; z > -58; i++) {
    const d = 7 + rnd() * 4, floors = 3 + Math.floor(rnd() * 3), z1 = z - d, cz = z - d / 2, home = z > 0 && z1 < 0;
    building(w, { side: -1, z0: z, z1, floors, style: i % 5, shop: !home }); w.solid(-5.85, 0, cz, 7, floors * 3.2, d, L.wall);
    if (cz > -36 || cz < -47) { building(w, { side: 1, z0: z, z1, floors: 3 + ((floors + i) % 3), style: (i + 3) % 5, shop: i % 3 !== 1 }); w.solid(17.4, 0, cz, 7, floors * 3.2, d, L.wall); }
    z = z1;
  }
  // Office building across the road
  building(w, { side: 1, z0: -36.4, z1: -47.2, floors: 5, style: 2, shop: true }); w.solid(17.4, 0, -41.8, 7, 17, 11, L.wall);
  w.box(0.2, 2.6, 2.2, 13.85, 0, -42, mat(0x17314f, 'goal', { rough: 0.1, metal: 0.4 }));
  w.mesh(new THREE.BoxGeometry(0.12, 0.75, 3), mat(0xffffff, 'goal', { map: sign('Nour Office', 'مكتب نور') }), 13.74, 3.1, -42);
  streetDetails(w);
  // Home door
  props.homeDoor(w);

  // Obstacles on the way, same in both runs
  props.cafeSign(w, 0.45, -5.5);
  w.solid(0.45, 0, -5.5, 0.66, 0.95, 0.5, L.sign);
  props.cafeSet(w, -1.35, -10); w.solid(-1.35, 0, -10, 0.84, 0.77, 0.84, L.table);
  for (const dz of [-0.935, 0.935]) w.solid(-1.35, 0, -10 + dz, 0.44, 0.98, 0.5, L.chair);
  for (const pz of [-8.2, -20, -35.5]) { streetLamp(w, 1.85, pz); w.solid(1.85, 0, pz, 0.24, 4.6, 0.24, L.pole); }
  for (const [x, tz] of [[1.75, -13], [1.75, -31.2], [11.9, -20], [11.9, -31], [11.9, -8], [11.2, -50]]) { tree(w, x, tz); w.solid(x, 0, tz, 0.34, 2.6, 0.34, L.tree); }
  // Road works: cones and barrier, pass on the left
  w.cone(-0.35, -15.8); w.cone(0.55, -15.5); w.cone(1.5, -15.8);
  props.barrier(w, 0.8, -17); w.solid(0.8, 0, -17, 2.4, 1.05, 0.3, L.barrier);
  props.roadHole(w, 0.9, -18.2); w.solid(0.95, 0, -18.2, 1.9, 0.3, 1.6, L.hole);
  // The low beam: a cane passes underneath, a forehead does not
  props.scaffold(w, -23); for (const dz of [-0.5, 0.5]) w.solid(0.55, 0, -23 + dz, 0.07, 3.4, 0.07, L.pole);
  w.solid(-0.8, 1.5, -23, 2.7, 0.24, 1.1, L.beam, { head: true });
  // Scooter left across the pavement
  props.scooter(w, 0.85, -28.4); w.solid(0.85, 0, -28.4, 1.35, 1.15, 0.36, L.scooter);
  // Bench: the first destination
  props.bench(w, -1.75, -34); w.solid(-1.75, 0, -34, 0.6, 0.95, 1.75, L.bench);
  // Planters close the ends
  for (const [x, zz] of [[-1.4, -47], [0.2, -47], [1.6, -47], [10.2, -46.8], [12, -46.8], [10.2, -37.2], [12, -37.2], [-1.2, 2.6], [0.4, 2.6], [1.8, 2.6]]) { props.planter(w, x, zz); w.solid(x, 0, zz, 1.45, 0.6, 0.6, L.planter); }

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
    const dir = i < 3 ? -1 : 1, x = i < 3 ? 4.05 : 7.35, g = makeCar(paint[i]);
    w.put(g, x, -0.1, 0, dir < 0 ? 0 : Math.PI);
    w.cars.push({ g, x, z: (i % 3) * 24 - 30 + (dir > 0 ? 9 : 0), dir, v: 8, col: w.solid(x, 0, 0, 1.8, 1.45, 4.2, L.car, { live: true }) });
  }
  w.movers.push((dt) => {
    for (const c of w.cars) {
      const stop = c.dir < 0 ? -37.2 : -46.8; let free = w.carsStop ? (stop - c.z) * c.dir : 99; if (free < -0.5) free = 99;
      for (const o of w.cars) if (o !== c && o.dir === c.dir) { const gap = (o.z - c.z) * c.dir - 6; if (gap > -5.9 && gap < free) free = gap; }
      const want = Math.min(8.5, Math.max(0, (free - 0.3) * 1.5)); c.v += Math.max(-14 * dt, Math.min(4 * dt, want - c.v)); c.v = Math.max(0, c.v);
      c.z += c.v * c.dir * dt; if (c.dir < 0 && c.z < -62) c.z = 16; if (c.dir > 0 && c.z > 16) c.z = -62;
      c.g.position.z = c.z; for (const o of c.g.userData.wheels) o.rotation.x -= (c.v * dt) / 0.32; moveCol(c.col, c.x, c.z, 1.8, 4.2);
    }
  });
  stroller(w, w.person(0, 0, 0, 'omar'), 'z', -25.5, -39, 0.75, 1.0, L.person);
  stroller(w, w.person(0, 0, 0, 'karim'), 'z', -30, 4, 10.8, 1.2, L.person); stroller(w, w.person(0, 0, 0, 'salma'), 'z', -2, -36, 12.6, 1.15, L.person); stroller(w, w.person(0, 0, 0, 'omar'), 'z', -20, 6, 9.9, 1.05, L.person);

  w.path = [[0, 0], [-0.55, -3.6], [-0.65, -6.6], [0.25, -8.6], [0.3, -11.6], [-0.9, -14.2], [-1.25, -15.6], [-1.25, -19], [0.2, -20.4], [1.4, -21.7], [1.4, -24.4], [-0.3, -26.8], [-0.7, -29.4], [-0.4, -33.5], [0.2, -38], [0.6, -41.6], [2.2, -42], [9.6, -42], [12.6, -42]];
  w.bench = { x: -0.6, z: -33.6 }; w.door = { x: 12.4, z: -42 };
  w.bounds = [-2.2, 13.6, -46.6, 2.2];
  return w;
}

/** Gives a box real-size texture coordinates, so photo surfaces are not stretched. */
function metres(g, W, H, D, tile = 2) {
  const uv = g.attributes.uv, size = [[D, H], [D, H], [W, D], [W, D], [W, H], [W, H]]; for (let i = 0; i < uv.count; i++) { const [a, b] = size[Math.floor(i / 4)]; uv.setXY(i, uv.getX(i) * a / tile, uv.getY(i) * b / tile); } return g;
}
function floor(w, x0, x1, z0, z1, tint = 0xffffff) {
  const W = x1 - x0, D = z0 - z1, g = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 2.4, uv.getY(i) * D / 2.4);
  return w.mesh(g, mat(tint, 'ground', { ...surface('wood_floor'), rough: 0.7 }), (x0 + x1) / 2, 0, (z0 + z1) / 2, 0, false);
}
/** A painted wall with real plaster grain. */
function painted(w, W, H, D, x, y, z, m) { w.mesh(metres(new THREE.BoxGeometry(W, H, D), W, H, D), m, x, y + H / 2, z); w.solid(x, y, z, W, H, D, L.wall); }

export function buildOffice() {
  const w = new World(); w.indoor = true; w.sky = 0xdfe6ec; w.range = 11;
  const plaster = mat(0xe9e8e3, 'wall', { normalMap: surface('plaster_grey_04').normalMap, rough: 0.92 }), trim = mat(0x8a949e, 'wall'), metal = mat(0xaab2bb, 'hazard', { rough: 0.35, metal: 0.6 });
  floor(w, -7, 7, 0.4, -30, 0xe8dccb);
  const wall = (x0, z0, x1, z1) => {
    const W = Math.abs(x1 - x0) + 0.14, D = Math.abs(z1 - z0) + 0.14, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    painted(w, W, 2.7, D, x, 0, z, plaster); w.box(W + 0.03, 0.12, D + 0.03, x, 0, z, trim);
  };
  wall(-5, 0.4, 5, 0.4); wall(-5, 0.4, -5, -6); wall(5, 0.4, 5, -6); wall(-6.6, -6, -1.6, -6); wall(1.6, -6, 5, -6);
  wall(-1.6, -6, -1.6, -8.2); wall(-1.6, -10.2, -1.6, -20); wall(1.6, -6, 1.6, -20);
  wall(-6.6, -6, -6.6, -12.6); wall(-6.6, -12.6, -1.6, -12.6);
  wall(-7, -20, -1.6, -20); wall(1.6, -20, 7, -20); wall(-7, -20, -7, -30); wall(7, -20, 7, -30); wall(-7, -30, 7, -30);
  // Reception
  props.officeShell(w); props.receptionDesk(w); w.solid(3, 0, -3.2, 2.3, 1.05, 0.7, L.desk);
  w.person(3, -4.1, Math.PI, 'salma');
  for (const [x, z] of [[-4.3, -5.3], [6.3, -20.8], [-6.3, -29.3]]) { props.plant(w, x, z); w.solid(x, 0, z, 0.44, 1.2, 0.44, L.plant); }
  props.waitingSofa(w); w.solid(-4.4, 0, -2, 1.05, 0.8, 2.1, L.sofa);
  // Doors and signs along the corridor
  const plate = (en, ar, x, y, z, ry, c) => w.mesh(new THREE.PlaneGeometry(0.9, 0.28), mat(0xffffff, 'goal', { map: sign(en, ar, c) }), x, y, z, ry, false);
  plate('Kitchen', 'المطبخ', -1.5, 2.35, -9.2, Math.PI / 2, '#1d6b52'); plate('Open office', 'المكاتب', 0, 2.45, -19.9, 0);
  w.mesh(metres(new THREE.BoxGeometry(3.2, 0.3, 0.1), 3.2, 0.3, 0.1), plaster, 0, 2.55, -20);
  // Kitchen
  props.kitchen(w); w.solid(-6.1, 0, -9.3, 0.7, 0.92, 4.4, L.counter); w.solid(-3.7, 0, -11.4, 1.1, 0.77, 1.1, L.table); w.solid(-2.3, 0, -6.6, 0.8, 1.9, 0.75, L.fridge);
  w.cup = w.cyl(0.035, 0.045, 0.1, -5.88, 0.93, -9.2, mat(0xffffff, 'goal', { rough: 0.3 }));
  // Corridor hazards
  props.wetSign(w, 0.5, -12); w.solid(0.5, 0, -12, 0.44, 0.72, 0.42, L.wet, { shape: 'cone' });
  props.trolley(w, -1.05, -16); w.solid(-1.05, 0, -16, 0.66, 1.12, 1.04, L.trolley);
  // Desks
  const station = (x, z, mine) => { props.workDesk(w, x, z, mine); w.solid(x, 0, z, 1.7, 0.77, 0.8, mine ? L.mydesk : L.desk); if (!mine) w.solid(x, 0, z + 0.9, 0.5, 1.05, 0.55, L.chair); };
  station(-4.2, -23); station(-4.2, -27); station(4.2, -23); station(4.6, -28.2, true);
  w.person(-4.2, -24.3, 0, 'karim');
  stroller(w, w.person(0, 0, 0, 'omar'), 'x', -2.2, 2.0, -21.7, 0.8, L.colleague);
  w.spawn = { x: 0, z: -0.6, yaw: 0 };
  w.kitchen = { x: -5.1, z: -9.2 }; w.desk = { x: 4.1, z: -26.6 };
  w.path1 = [[0, -0.6], [0, -6.4], [-0.3, -8.4], [-0.9, -9.2], [-5.1, -9.2]];
  w.path2 = [[-5.1, -9.2], [-1.2, -9.2], [-0.6, -10.4], [-0.55, -13], [0.55, -14.6], [0.6, -17.4], [0.1, -19.4], [0.2, -22.8], [1.4, -25.2], [4.1, -26.6]];
  w.path = w.path1; w.bounds = [-7, 7, -30, 0.4];
  return w;
}

export function buildHome(screenTexture) {
  const w = new World(); w.indoor = true; w.sky = 0xf0dcc0; w.range = 9;
  const paint = mat(0xe4d2b8, 'wall', { normalMap: surface('plaster_grey_04').normalMap, rough: 0.92 });
  floor(w, -4, 4, 1, -7, 0xd9c3a5);
  painted(w, 8, 3, 0.15, 0, 0, -7, paint); painted(w, 0.15, 3, 8, -4, 0, -3, paint); painted(w, 0.15, 3, 8, 4, 0, -3, paint);
  props.livingRoom(w);
  w.screen = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: screenTexture })); w.put(w.screen, 0, 1.445, -6.68);
  w.spawn = { x: 0, z: -1.85, yaw: 0 }; w.bounds = [-4, 4, -7, 1];
  return w;
}
