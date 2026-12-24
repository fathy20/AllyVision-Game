// Detailed, deterministic props for Three.js r188; collision ownership stays with the game.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './perception.js';
import { surface } from './surfaces.js';

const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const models = new Map();
const materials = new Map();
const textures = new Map();
const surfaces = new Map();
const palettes = new Map();
const metricMaterials = new WeakSet();

// ================= Shared resources and deterministic variation =================
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texture(name, draw, size = 512, repeat = false) {
  if (textures.has(name)) return textures.get(name);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size, random(1947));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // World.dispose releases maps. Retain their canvas sources for subsequent worlds.
  t.addEventListener('dispose', () => { t.needsUpdate = true; });
  textures.set(name, t);
  return t;
}

function photo(name) {
  if (!surfaces.has(name)) {
    const maps = surface(name);
    for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) {
      if (!t) continue;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 2;
    }
    surfaces.set(name, maps);
  }
  return surfaces.get(name);
}

function material(key, color, kind = 'neutral', options = {}, metric = false) {
  if (!materials.has(key)) {
    const m = mat(color, kind, options);
    if (metric) metricMaterials.add(m);
    materials.set(key, m);
  }
  return materials.get(key);
}

function details() {
  return texture('details', (c, size, rng) => {
    const colors = ['#eee9dc', '#4b6d84', '#252c30', '#beab85', '#a36c4d', '#557467',
      '#a55245', '#edab37', '#426880', '#bd9b56', '#5e7251', '#786079',
      '#eeeadd', '#273a48', '#f4efe3', '#e9ddc8'];
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
      c.save(); c.beginPath(); c.rect(x, y, 128, 128); c.clip();
      c.fillStyle = colors[i]; c.fillRect(x, y, 128, 128);
      for (let k = 0; k < 520; k++) {
        c.fillStyle = k % 2 ? 'rgba(255,255,255,.055)' : 'rgba(0,0,0,.055)';
        c.fillRect(x + rng() * 128, y + rng() * 128, 1 + rng() * 2, 1);
      }
      if ([1, 2, 3, 5].includes(i)) {
        c.lineWidth = 0.6;
        for (let k = 2; k < 128; k += 3) {
          c.strokeStyle = 'rgba(255,255,255,.075)'; c.beginPath();
          c.moveTo(x + k, y); c.lineTo(x + k, y + 128); c.stroke();
          c.strokeStyle = 'rgba(0,0,0,.09)'; c.beginPath();
          c.moveTo(x, y + k); c.lineTo(x + 128, y + k); c.stroke();
        }
      }
      if ([6, 8, 9, 10, 11].includes(i)) {
        c.fillStyle = '#d8c9a5'; c.fillRect(x + 15, y + 18, 98, 2);
        c.fillRect(x + 15, y + 108, 98, 2);
        c.font = '11px Georgia'; c.textAlign = 'center';
        c.fillText(['FIELD NOTES', 'PLACES', 'DESIGN', 'GARDENS', 'STORIES'][[6, 8, 9, 10, 11].indexOf(i)], x + 64, y + 49);
      }
      if (i === 12) {
        c.fillStyle = '#38566a'; c.fillRect(x + 14, y + 16, 48, 5);
        for (let k = 0; k < 11; k++) {
          c.fillStyle = k % 3 ? '#a0a6a4' : '#748d92';
          c.fillRect(x + 14, y + 31 + k * 7, 60 + rng() * 35, 2);
        }
      }
      if (i === 13) {
        c.fillStyle = '#779caa'; c.fillRect(x + 7, y + 7, 114, 12);
        c.fillStyle = '#d9e3df'; c.fillRect(x + 8, y + 25, 29, 92);
        c.fillStyle = '#bacfcf'; c.fillRect(x + 43, y + 25, 76, 21);
        for (let k = 0; k < 5; k++) {
          c.fillStyle = ['#648c97', '#96afa5', '#c2b17c'][k % 3];
          c.fillRect(x + 47 + k * 13, y + 106 - k * 9, 8, 9 + k * 9);
        }
        c.fillStyle = '#c2d3d0'; c.fillRect(x + 46, y + 56, 65, 3);
      }
      if (i === 14) {
        c.translate(x + 64, y + 64); c.fillStyle = '#303b3c';
        for (let k = 0; k < 12; k++) {
          c.save(); c.rotate(k * PI / 6); c.fillRect(-1, -51, 2, k % 3 ? 5 : 9); c.restore();
        }
        c.lineCap = 'round'; c.strokeStyle = '#29383b'; c.lineWidth = 4;
        c.beginPath(); c.moveTo(-24, -17); c.lineTo(0, 0); c.lineTo(15, -38); c.stroke();
        c.fillStyle = '#ad6550'; c.beginPath(); c.arc(0, 0, 4, 0, PI * 2); c.fill();
      }
      if (i === 15) {
        c.fillStyle = '#d2ba90'; c.beginPath(); c.arc(x + 86, y + 38, 22, 0, PI * 2); c.fill();
        for (let k = 0; k < 4; k++) {
          c.fillStyle = ['#a8b8af', '#708f89', '#426968', '#334d50'][k];
          c.beginPath(); c.moveTo(x, y + 128); c.lineTo(x, y + 66 + k * 13);
          c.bezierCurveTo(x + 42, y + 18 + k * 24, x + 79, y + 111 - k * 9, x + 128, y + 54 + k * 16);
          c.lineTo(x + 128, y + 128); c.closePath(); c.fill();
        }
      }
      c.restore();
    }
  });
}

function leaves() {
  return texture('leaves', (c, size, rng) => {
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 128, y = Math.floor(i / 2) * 128;
      const g = c.createLinearGradient(x + 20, y, x + 105, y + 100);
      g.addColorStop(0, ['#779255', '#668748', '#88a267', '#547641'][i]);
      g.addColorStop(0.48, '#456d3a'); g.addColorStop(1, '#284e30');
      c.fillStyle = g; c.beginPath(); c.moveTo(x + 64, y + 6);
      c.bezierCurveTo(x + 122, y + 31, x + 118, y + 94, x + 64, y + 122);
      c.bezierCurveTo(x + 10, y + 94, x + 6, y + 31, x + 64, y + 6); c.fill();
      c.strokeStyle = '#8ca371'; c.lineWidth = 1.4; c.beginPath();
      c.moveTo(x + 64, y + 117); c.lineTo(x + 64, y + 12); c.stroke();
      c.lineWidth = 0.7;
      for (let j = 0; j < 7; j++) {
        const yy = y + 28 + j * 12, spread = 18 + Math.sin(j / 6 * PI) * 22;
        c.beginPath(); c.moveTo(x + 64 - spread, yy - 8); c.lineTo(x + 64, yy + 12);
        c.lineTo(x + 64 + spread, yy - 8); c.stroke();
      }
      for (let j = 0; j < 14; j++) {
        c.fillStyle = 'rgba(220,217,140,.13)';
        c.fillRect(x + 48 + rng() * 30, y + 30 + rng() * 65, 2, 2);
      }
    }
  }, 256);
}

function palette(kind = 'neutral') {
  if (!palettes.has(kind)) palettes.set(kind, {
    wood: material(`${kind}:wood`, 0xa78056, kind, { ...photo('wood_floor'), rough: 0.73 }, true),
    metal: material(`${kind}:metal`, 0x657074, kind, { rough: 0.43, metal: 0.75 }),
    dark: material(`${kind}:dark`, 0x22282a, kind, { rough: 0.82 }),
    ink: material(`${kind}:details`, 0xffffff, kind, { map: details(), rough: 0.78, side: THREE.DoubleSide }),
    leaf: material(`${kind}:leaf`, 0xffffff, kind, { map: leaves(), alphaTest: 0.48, rough: 0.96, side: THREE.DoubleSide })
  });
  return palettes.get(kind);
}

// ================= Local-space geometry batching =================
function metricUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) / 2, p.getY(i) / 2);
    else if (ay >= az) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    else uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2);
  }
}

function tileUV(g, index, columns = 4) {
  const uv = g.attributes.uv, padding = columns === 4 ? 0.025 : 0.015;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (index % columns + padding + uv.getX(i) * (1 - padding * 2)) / columns,
      1 - (Math.floor(index / columns) + 1 - padding - uv.getY(i) * (1 - padding * 2)) / columns);
  }
  return g;
}

class Batch {
  constructor() { this.groups = new Map(); this.matrix = new THREE.Matrix4(); }
  add(m, g, tile = null, project = true) {
    if (tile !== null) tileUV(g, tile);
    else if (project && metricMaterials.has(m)) metricUV(g);
    g.applyMatrix4(this.matrix);
    if (!this.groups.has(m)) this.groups.set(m, []);
    this.groups.get(m).push(g);
    return g;
  }
  at(x, y, z, rx, ry, rz, build) {
    const old = this.matrix;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    this.matrix = old.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)));
    try { build(); } finally { this.matrix = old; }
  }
  box(m, w, h, d, x, y, z, tile = null, radius = 0) {
    const g = radius ? new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
    return this.add(m, g.translate(x, y, z), tile);
  }
  cyl(m, bottom, top, h, x, y, z, tile = null, segments = 12, open = false) {
    const g = new THREE.CylinderGeometry(top, bottom, h, segments, 1, open);
    if (tile === null && metricMaterials.has(m)) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * PI * Math.max(top, bottom), uv.getY(i) * h / 2);
    }
    return this.add(m, g.translate(x, y, z), tile, false);
  }
  rod(m, a, end, radius = 0.012, tile = null, segments = 8) {
    const start = new THREE.Vector3(...a), finish = new THREE.Vector3(...end);
    const delta = finish.clone().sub(start), length = delta.length();
    if (length < 0.00001) return;
    const g = new THREE.CylinderGeometry(radius, radius, length, segments);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize()));
    return this.add(m, g.translate(...start.add(finish).multiplyScalar(0.5).toArray()), tile);
  }
  tube(m, points, radius = 0.012, tile = null, segments = 16) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return this.add(m, new THREE.TubeGeometry(curve, segments, radius, 6, false), tile);
  }
  plane(m, w, h, x, y, z, rx = 0, ry = 0, tile = null) {
    return this.add(m, new THREE.PlaneGeometry(w, h).rotateX(rx).rotateY(ry).translate(x, y, z), tile);
  }
  leaf(m, x, y, z, width, height, rx, ry, rz, variant) {
    const g = new THREE.PlaneGeometry(width, height, 1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getY(i) / height + 0.5) * PI) * width * 0.24);
    g.computeVertexNormals(); tileUV(g, variant, 2);
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
    return this.add(m, g.translate(x, y, z), null, false);
  }
  finish(meshLimit = 5, triangleLimit = 6000) {
    let triangles = 0;
    for (const parts of this.groups.values()) for (const g of parts) triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (this.groups.size > meshLimit || triangles > triangleLimit) throw new Error('Prop exceeds its rendering budget.');
    const result = [];
    for (const [m, source] of this.groups) {
      const parts = source.map(g => {
        const part = g.index ? g.toNonIndexed() : g;
        if (part !== g) g.dispose();
        for (const name of Object.keys(part.attributes)) if (!['position', 'normal', 'uv'].includes(name)) part.deleteAttribute(name);
        part.clearGroups();
        return part;
      });
      const geometry = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      geometry.userData.keep = true;
      result.push({ geometry, material: m });
    }
    this.groups.clear();
    return result;
  }
}

function model(name, build, meshLimit = 5, triangleLimit = 6000) {
  if (!models.has(name)) {
    const b = new Batch(); build(b);
    models.set(name, b.finish(meshLimit, triangleLimit));
  }
  return models.get(name);
}

function place(w, parts, x = 0, y = 0, z = 0, ry = 0) {
  return parts.map(p => w.mesh(p.geometry, p.material, x, y, z, ry, !p.material.transparent));
}

function ring(b, m, radius, tube, x, y, z, rx = 0, ry = 0, tile = null) {
  b.add(m, new THREE.TorusGeometry(radius, tube, 5, 16).rotateX(rx).rotateY(ry).translate(x, y, z), tile);
}

function cup(b, m, x, y, z, tile = 0, scale = 1) {
  b.at(x, y, z, 0, 0, 0, () => {
    b.cyl(m, 0.032 * scale, 0.043 * scale, 0.09 * scale, 0, 0.045 * scale, 0, tile, 12, true);
    ring(b, m, 0.041 * scale, 0.003 * scale, 0, 0.09 * scale, 0, PI / 2, 0, tile);
    b.cyl(m, 0.037 * scale, 0.037 * scale, 0.004 * scale, 0, 0.076 * scale, 0, 2);
    b.tube(m, [[0.036 * scale, 0.073 * scale, 0], [0.065 * scale, 0.07 * scale, 0],
      [0.065 * scale, 0.032 * scale, 0], [0.035 * scale, 0.025 * scale, 0]], 0.005 * scale, tile, 8);
  });
}

function chair(b, p, x, z, yaw = 0) {
  b.at(x, 0, z, 0, yaw, 0, () => {
    b.box(p.wood, 0.42, 0.045, 0.42, 0, 0.4725, 0, null, 0.018);
    for (const a of [-1, 1]) for (const s of [-1, 1]) b.rod(p.metal, [a * 0.18, 0.02, s * 0.18], [a * 0.145, 0.45, s * 0.14], 0.014);
    b.tube(p.metal, [[-0.18, 0.46, 0.18], [-0.18, 0.83, 0.195], [-0.12, 0.95, 0.195],
      [0.12, 0.95, 0.195], [0.18, 0.83, 0.195], [0.18, 0.46, 0.18]], 0.018, null, 16);
    b.box(p.wood, 0.34, 0.14, 0.025, 0, 0.82, 0.197, null, 0.012);
    b.rod(p.metal, [-0.17, 0.23, 0.17], [0.17, 0.23, 0.17]);
    b.rod(p.metal, [-0.17, 0.23, -0.17], [-0.17, 0.23, 0.17]);
    b.rod(p.metal, [0.17, 0.23, -0.17], [0.17, 0.23, 0.17]);
  });
}

function pedestal(b, p, radius, x, z) {
  b.cyl(p.ink, radius, radius, 0.05, x, 0.745, z, 0, 32);
  b.cyl(p.metal, 0.048, 0.035, 0.68, x, 0.38, z);
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2;
    b.rod(p.metal, [x, 0.12, z], [x + Math.cos(a) * radius * 0.75, 0.035, z + Math.sin(a) * radius * 0.75], 0.025);
  }
}

// ================= Street entrance and café =================
export function homeDoor(w) {
  return place(w, model('homeDoor', b => {
    const p = palette();
    b.box(p.wood, 0.065, 2.08, 0.91, 0, 1.04, 0);
    for (const z of [-0.49, 0.49]) b.box(p.wood, 0.12, 2.15, 0.07, 0, 1.075, z);
    b.box(p.wood, 0.12, 0.08, 1.05, 0, 2.11, 0);
    for (const y of [0.46, 1.2, 1.78]) for (const z of [-0.225, 0.225]) {
      b.box(p.dark, 0.006, y === 1.78 ? 0.35 : 0.52, 0.35, 0.036, y, z);
      b.box(p.wood, 0.022, y === 1.78 ? 0.30 : 0.47, 0.30, 0.045, y, z, null, 0.008);
    }
    b.box(p.metal, 0.012, 0.17, 0.05, 0.051, 1.03, -0.35);
    b.rod(p.metal, [0.077, 1.07, -0.36], [0.077, 1.07, -0.25], 0.013);
    b.box(p.ink, 0.20, 0.035, 1.08, 0, 0.0175, 0, 3);
    b.box(p.ink, 0.15, 0.006, 0.67, 0.015, 0.038, 0, 2);
    const number = material('door-number', 0xffffff, 'neutral', { map: texture('door-number', c => {
      c.fillStyle = '#b8a27b'; c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#293333'; c.textAlign = 'center'; c.font = 'bold 65px Georgia'; c.fillText('12', 64, 86);
    }, 128), rough: 0.5, metal: 0.3 });
    b.plane(number, 0.13, 0.13, 0.058, 1.94, 0, 0, PI / 2);
  }), -2.28);
}

export function cafeSign(w, x, z) {
  return place(w, model('cafeSign', b => {
    const p = palette('hazard');
    const chalk = material('chalk-menu', 0xffffff, 'hazard', { map: texture('chalk-menu', (c, size, rng) => {
      c.fillStyle = '#202c2a'; c.fillRect(0, 0, size, size);
      for (let i = 0; i < 2200; i++) {
        c.fillStyle = 'rgba(232,235,207,.035)'; c.fillRect(rng() * size, rng() * size, 2, 1);
      }
      c.fillStyle = '#eee8cd'; c.textAlign = 'center'; c.font = 'italic 57px Georgia';
      c.fillText('Café', 256, 77); c.font = '40px Tahoma'; c.direction = 'rtl'; c.fillText('كافيه', 256, 130); c.direction = 'ltr';
      c.strokeStyle = '#d9ddc2'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(190, 171); c.lineTo(202, 234); c.quadraticCurveTo(253, 252, 291, 234);
      c.lineTo(304, 171); c.closePath(); c.stroke();
      c.beginPath(); c.moveTo(304, 183); c.bezierCurveTo(352, 172, 347, 225, 295, 218); c.stroke();
      c.beginPath(); c.moveTo(181, 253); c.quadraticCurveTo(250, 267, 318, 253); c.stroke();
      for (const xx of [223, 254, 281]) {
        c.beginPath(); c.moveTo(xx, 159); c.bezierCurveTo(xx - 14, 143, xx + 13, 139, xx, 124); c.stroke();
      }
      c.font = '28px Georgia'; c.textAlign = 'left';
      [['Espresso', '35'], ['Cappuccino', '50'], ['Tea', '25']].forEach(([name, price], i) => {
        c.fillText(name, 47, 320 + i * 59); c.textAlign = 'right'; c.fillText(price, 463, 320 + i * 59); c.textAlign = 'left';
      });
      c.lineWidth = 2; c.strokeRect(22, 18, 468, 474);
    }), rough: 1 });
    for (const s of [-1, 1]) b.at(0, 0.475, s * 0.118, -s * 0.26, 0, 0, () => {
      b.box(p.dark, 0.57, 0.83, 0.023, 0, 0, 0);
      for (const xx of [-0.302, 0.302]) b.box(p.wood, 0.045, 0.93, 0.045, xx, -0.01, 0);
      for (const yy of [-0.405, 0.425]) b.box(p.wood, 0.56, 0.045, 0.045, 0, yy, 0);
      b.plane(chalk, 0.54, 0.77, 0, 0.005, s * 0.014, 0, s < 0 ? PI : 0);
    });
    for (const xx of [-0.235, 0.235]) {
      b.box(p.metal, 0.05, 0.026, 0.065, xx, 0.929, 0);
      b.rod(p.metal, [xx, 0.29, -0.17], [xx, 0.29, 0.17], 0.006);
    }
  }), x, 0, z);
}

export function cafeSet(w, x, z) {
  return place(w, model('cafeSet', b => {
    const p = palette('hazard');
    pedestal(b, p, 0.42, 0, 0); chair(b, p, 0, -0.85, PI); chair(b, p, 0, 0.85);
    for (const xx of [-0.17, 0.17]) {
      b.cyl(p.ink, 0.073, 0.073, 0.008, xx, 0.774, 0, 0, 16);
      cup(b, p.ink, xx, 0.778, 0);
    }
    b.at(0.04, 0.778, -0.22, 0, 0.25, 0, () => b.box(p.ink, 0.16, 0.006, 0.20, 0, 0, 0, 12));
    b.cyl(p.ink, 0.025, 0.023, 0.055, 0.03, 0.80, 0.21, 0);
  }), x, 0, z);
}

// ================= Roadworks =================
export function cone(w, x, z) {
  return place(w, model('cone', b => {
    const p = palette('hazard');
    const skin = material('cone-skin', 0xffffff, 'hazard', { rough: 0.61, map: texture('cone-skin', (c, size, rng) => {
      c.fillStyle = '#e77930'; c.fillRect(0, 0, size, size);
      c.fillStyle = '#deded1'; c.fillRect(0, 116, size, 64); c.fillRect(0, 258, size, 80);
      for (let i = 0; i < 2100; i++) {
        const y = rng() * size;
        c.fillStyle = `rgba(58,43,30,${0.025 + y / size * 0.18})`;
        c.fillRect(rng() * size, y, 1 + rng() * 7, 1 + rng() * 3);
      }
      for (let i = 0; i < 24; i++) {
        c.strokeStyle = 'rgba(250,214,171,.38)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(rng() * size, 350 + rng() * 130); c.lineTo(rng() * size, 400 + rng() * 100); c.stroke();
      }
    }) });
    b.box(p.dark, 0.42, 0.05, 0.42, 0, 0.025, 0, null, 0.016);
    b.cyl(skin, 0.17, 0.028, 0.73, 0, 0.415, 0, null, 24, true);
    ring(b, p.dark, 0.024, 0.004, 0, 0.776, 0, PI / 2);
    for (const a of [-1, 1]) for (const s of [-1, 1]) b.box(p.ink, 0.035, 0.003, 0.027, a * 0.16, 0.051, s * 0.16, 3);
  }), x, 0, z);
}

function stripeMaterial() {
  return material('barrier-stripes', 0xffffff, 'hazard', { rough: 0.48, map: texture('barrier-stripes', (c, size, rng) => {
    c.fillStyle = '#e9e6d9'; c.fillRect(0, 0, size, size); c.fillStyle = '#be4838';
    for (let i = -2; i < 5; i++) {
      const x = i * 256;
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 128, 0); c.lineTo(x + 384, size); c.lineTo(x + 256, size); c.fill();
    }
    for (let i = 0; i < 1200; i++) {
      c.fillStyle = i % 3 ? 'rgba(255,255,255,.08)' : 'rgba(56,44,29,.11)';
      c.fillRect(rng() * size, rng() * size, 1 + rng() * 6, 1);
    }
  }, 512, true) });
}

export function barrier(w, x, z) {
  return place(w, model('barrier', b => {
    const p = palette('hazard'), stripes = stripeMaterial();
    for (const yy of [0.60, 0.90]) {
      b.box(p.ink, 2.4, 0.20, 0.05, 0, yy, 0, 0);
      for (const s of [-1, 1]) {
        const g = new THREE.PlaneGeometry(2.38, 0.18);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 4);
        b.add(stripes, g.rotateY(s < 0 ? PI : 0).translate(0, yy, s * 0.026));
      }
    }
    for (const xx of [-1.15, 1.15]) {
      b.box(p.metal, 0.055, 0.91, 0.055, xx, 0.48, 0);
      b.box(p.dark, 0.10, 0.055, 0.40, xx, 0.0275, 0, null, 0.012);
      b.rod(p.metal, [xx, 0.05, -0.15], [xx, 0.30, 0], 0.014);
      b.rod(p.metal, [xx, 0.05, 0.15], [xx, 0.30, 0], 0.014);
      b.cyl(p.dark, 0.035, 0.035, 0.07, xx, 0.94, 0);
      b.add(p.ink, new THREE.SphereGeometry(0.075, 12, 8).scale(1, 1, 0.53).translate(xx, 0.975, 0), 7);
      for (const yy of [0.6, 0.9]) b.add(p.metal, new THREE.SphereGeometry(0.012, 6, 4).scale(1, 1, 0.4).translate(xx, yy, 0.031));
    }
  }), x, 0, z);
}

export function roadHole(w, x, z) {
  return place(w, model('roadHole', b => {
    const p = palette('hazard'), rng = random(8951);
    const soil = material('excavation-soil', 0xffffff, 'hazard', { rough: 1, map: texture('soil', (c, size, r) => {
      const g = c.createRadialGradient(256, 270, 35, 256, 256, 320);
      g.addColorStop(0, '#25241e'); g.addColorStop(0.55, '#453c2d'); g.addColorStop(1, '#706049');
      c.fillStyle = g; c.fillRect(0, 0, size, size);
      for (let i = 0; i < 9000; i++) {
        c.fillStyle = ['#897b5d', '#3c362c', '#a19576', '#5a4d39'][i % 4];
        c.globalAlpha = 0.2 + r() * 0.35; c.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 2);
      }
      c.globalAlpha = 1;
    }) });
    const slab = material('broken-pavement', 0xa6a092, 'hazard', { ...photo('concrete_pavement'), rough: 0.97 }, true);
    b.plane(soil, 1.7, 1.6, 0, 0.012, 0, -PI / 2);
    for (let i = 0; i < 26; i++) {
      const edge = i % 4, r = 0.075 + rng() * 0.055, h = 0.025 + rng() * 0.08;
      const xx = edge < 2 ? (edge ? 1 : -1) * (0.84 - r) : (rng() - 0.5) * 1.35;
      const zz = edge >= 2 ? (edge === 2 ? -1 : 1) * (0.79 - r) : (rng() - 0.5) * 1.25;
      b.add(slab, new THREE.CylinderGeometry(r, r * 0.82, h, 5).rotateY(rng() * PI).translate(xx, 0.013 + h / 2, zz));
    }
    for (let i = 0; i < 85; i++) {
      const r = 0.008 + rng() * 0.022;
      b.add(p.ink, new THREE.IcosahedronGeometry(r, 0).scale(1.2, 0.45, 0.85).translate((rng() - 0.5) * 1.45, 0.017 + r * 0.45, (rng() - 0.5) * 1.32), i % 3 ? 3 : 2);
    }
    b.add(p.metal, new THREE.CylinderGeometry(0.038, 0.038, 0.98, 12, 1, true).rotateZ(PI / 2).translate(0, 0.067, 0.08));
    for (const xx of [-0.49, 0.49]) ring(b, p.metal, 0.035, 0.005, xx, 0.067, 0.08, 0, PI / 2);
    b.rod(p.ink, [-0.18, 0.108, 0.08], [0.13, 0.108, 0.08], 0.008, 4);
  }), x, 0, z);
}

export function scaffold(w, z) {
  return place(w, model('scaffold', b => {
    const p = palette('hazard'), wood = palette().wood;
    const tape = material('scaffold-tape', 0xffffff, 'hazard', { rough: 0.55, map: texture('scaffold-tape', (c, size) => {
      c.fillStyle = '#d8b632'; c.fillRect(0, 0, size, size); c.fillStyle = '#292d29';
      for (let x = -size; x < size * 2; x += 128) {
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 60, 0); c.lineTo(x + size + 60, size); c.lineTo(x + size, size); c.fill();
      }
    }, 256, true) });
    const net = material('scaffold-net', 0x52745a, 'hazard', { rough: 1, alphaTest: 0.45, side: THREE.DoubleSide,
      map: texture('net', (c, size) => {
        c.clearRect(0, 0, size, size); c.strokeStyle = '#789477'; c.lineWidth = 2;
        for (let a = 0; a <= size; a += 16) {
          c.beginPath(); c.moveTo(a, 0); c.lineTo(a, size); c.moveTo(0, a); c.lineTo(size, a); c.stroke();
        }
      }, 128, true) });
    for (const xx of [-2.1, 0.55]) for (const zz of [-0.5, 0.5]) {
      b.cyl(p.metal, 0.035, 0.035, 3.38, xx, 1.71, zz);
      b.box(p.metal, 0.14, 0.02, 0.14, xx, 0.01, zz);
      for (const yy of [0.12, 1.62, 2.98]) {
        b.cyl(p.metal, 0.049, 0.049, 0.07, xx, yy, zz);
        b.box(p.dark, 0.024, 0.03, 0.022, xx + 0.049, yy, zz);
      }
    }
    for (const zz of [-0.5, 0.5]) {
      b.rod(p.metal, [-2.15, 1.62, zz], [0.6, 1.62, zz], 0.045, null, 14);
      const g = new THREE.CylinderGeometry(0.046, 0.046, 2.65, 14, 1, true);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * 6);
      b.add(tape, g.rotateZ(PI / 2).translate(-0.775, 1.62, zz));
      b.rod(p.metal, [-2.1, 2.94, zz], [0.55, 2.94, zz], 0.035);
    }
    for (let i = 0; i < 5; i++) b.box(wood, 2.7, 0.06, 0.205, -0.78, 3.03, -0.44 + i * 0.22);
    b.rod(p.metal, [-2.1, 0.25, -0.5], [-2.1, 2.93, 0.5], 0.023);
    b.rod(p.metal, [-2.1, 3.37, -0.5], [0.55, 3.37, -0.5], 0.025);
    const g = new THREE.PlaneGeometry(2.65, 0.30, 8, 1), pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 8) * 0.025);
    g.computeVertexNormals(); b.add(net, g.translate(-0.775, 3.22, -0.51));
  }), 0, 0, z);
}

// ================= Street furniture and foliage =================
export function scooter(w, x, z) {
  return place(w, model('scooter', b => {
    const p = palette('hazard'), paint = material('scooter-paint', 0x3a8d80, 'hazard', { rough: 0.43, metal: 0.35 });
    b.box(paint, 0.95, 0.07, 0.16, 0, 0.17, 0, null, 0.025);
    b.box(p.ink, 0.77, 0.006, 0.135, -0.035, 0.208, 0, 2);
    for (const xx of [-0.54, 0.54]) {
      ring(b, p.dark, 0.092, 0.032, xx, 0.126, 0);
      b.add(p.metal, new THREE.CylinderGeometry(0.065, 0.065, 0.045, 12).rotateX(PI / 2).translate(xx, 0.126, 0));
      for (const zz of [-0.027, 0.027]) ring(b, p.metal, 0.07, 0.009, xx, 0.126, zz);
    }
    b.rod(paint, [0.40, 0.19, 0], [0.52, 0.34, 0], 0.034);
    b.rod(p.metal, [0.52, 0.15, 0], [0.49, 1.105, 0], 0.025);
    b.cyl(paint, 0.038, 0.038, 0.085, 0.515, 0.32, 0);
    b.rod(paint, [0.49, 1.125, -0.17], [0.49, 1.125, 0.17], 0.018);
    for (const s of [-1, 1]) b.rod(p.dark, [0.49, 1.125, s * 0.11], [0.49, 1.125, s * 0.19], 0.025);
    b.tube(p.dark, [[0.48, 1.10, 0.10], [0.38, 0.95, 0.10], [0.46, 0.44, 0.07], [0.53, 0.19, 0.03]], 0.005, null, 16);
    b.rod(p.metal, [-0.12, 0.17, 0.02], [-0.19, 0.015, 0.14], 0.009);
    b.box(p.ink, 0.055, 0.025, 0.09, -0.48, 0.25, 0, 6, 0.007);
    b.box(p.ink, 0.04, 0.022, 0.06, 0.49, 1.10, 0, 13);
  }), x, 0, z, 0.15);
}

export function bench(w, x, z) {
  return place(w, model('bench', b => {
    const wood = palette('goal').wood, p = palette();
    for (let i = 0; i < 4; i++) b.box(wood, 0.11, 0.04, 1.7, -0.15 + i * 0.13, 0.46, 0, null, 0.008);
    for (let i = 0; i < 3; i++) b.box(wood, 0.04, 0.10, 1.7, -0.27, 0.63 + i * 0.135, 0, null, 0.008);
    for (const zz of [-0.70, 0.70]) {
      b.tube(p.dark, [[0.24, 0.025, zz], [0.19, 0.32, zz], [0.09, 0.43, zz], [-0.21, 0.45, zz], [-0.27, 0.92, zz]], 0.025);
      b.tube(p.dark, [[-0.23, 0.025, zz], [-0.18, 0.26, zz], [0.06, 0.43, zz]], 0.025, null, 10);
      b.tube(p.dark, [[0.19, 0.46, zz], [0.19, 0.66, zz], [-0.05, 0.69, zz], [-0.25, 0.64, zz]], 0.021);
      ring(b, p.dark, 0.088, 0.013, -0.02, 0.29, zz);
      for (const xx of [-0.22, 0.23]) b.box(p.dark, 0.11, 0.025, 0.08, xx, 0.0125, zz);
      for (let i = 0; i < 4; i++) b.cyl(p.metal, 0.007, 0.007, 0.003, -0.15 + i * 0.13, 0.481, zz, null, 6);
    }
  }), x, 0, z);
}

export function planter(w, x, z) {
  return place(w, model('planter', b => {
    const p = palette(), rng = random(921);
    const stone = material('planter-stone', 0xa6a292, 'neutral', { ...photo('plaster_grey_04'), rough: 0.96 }, true);
    b.box(stone, 1.39, 0.08, 0.54, 0, 0.05, 0, null, 0.02);
    for (const zz of [-0.268, 0.268]) b.box(stone, 1.45, 0.53, 0.064, 0, 0.335, zz, null, 0.022);
    for (const xx of [-0.693, 0.693]) b.box(stone, 0.064, 0.53, 0.49, xx, 0.335, 0, null, 0.02);
    b.box(p.dark, 1.31, 0.02, 0.46, 0, 0.54, 0);
    for (let i = 0; i < 11; i++) {
      const xx = -0.61 + i * 0.122;
      b.rod(p.wood, [xx, 0.54, 0], [xx + 0.025, 0.80, 0.03], 0.009);
    }
    for (let i = 0; i < 310; i++) {
      const xx = (rng() - 0.5) * 1.29, yy = 0.62 + rng() * 0.25, zz = (rng() - 0.5) * 0.43;
      b.leaf(p.leaf, xx, yy, zz, 0.07 + rng() * 0.045, 0.10 + rng() * 0.05,
        (rng() - 0.5) * 2.4, rng() * PI * 2, (rng() - 0.5) * 2, i % 4);
    }
  }), x, 0, z);
}

function pottedPlant(b, p, x, z, tall = false) {
  b.at(x, 0, z, 0, 0, 0, () => {
    b.cyl(p.ink, 0.20, 0.26, 0.43, 0, 0.235, 0, 0, 24, true);
    ring(b, p.ink, 0.251, 0.012, 0, 0.446, 0, PI / 2, 0, 0);
    b.cyl(p.ink, 0.238, 0.238, 0.012, 0, 0.425, 0, 2, 20);
    const rng = random(228);
    for (let i = 0; i < 15; i++) {
      const angle = i * 2.39996, reach = 0.12 + rng() * 0.12;
      const yy = 0.77 + (i % 4) * 0.13 + (tall ? 0.14 : 0), xx = Math.cos(angle) * reach, zz = Math.sin(angle) * reach;
      b.rod(p.wood, [0, 0.43, 0], [xx, yy, zz], 0.006);
      b.leaf(p.leaf, xx, yy + 0.055, zz, 0.14 + rng() * 0.07, 0.32 + rng() * 0.09, 0.35, angle, Math.sin(angle) * 0.38, i % 4);
    }
  });
}

export function plant(w, x, z) {
  return place(w, model('plant', b => pottedPlant(b, palette(), 0, 0)), x, 0, z);
}

// ================= Office architectural detail =================
function framed(b, p, x, y, z, yaw, width = 0.65, height = 0.8, tile = 15) {
  b.at(x, y, z, 0, yaw, 0, () => {
    b.box(p.wood, width, height, 0.034, 0, 0, 0);
    b.box(p.ink, width - 0.035, height - 0.035, 0.008, 0, 0, 0.020, 0);
    b.plane(p.ink, width - 0.12, height - 0.12, 0, 0, 0.025, 0, 0, tile);
  });
}

function doorFrame(b, p, x, z, yaw, width = 0.95, leaf = true) {
  b.at(x, 0, z, 0, yaw, 0, () => {
    for (const xx of [-width / 2 - 0.025, width / 2 + 0.025]) b.box(p.wood, 0.06, 2.16, 0.075, xx, 1.08, 0);
    b.box(p.wood, width + 0.11, 0.06, 0.075, 0, 2.13, 0);
    if (!leaf) return;
    b.box(p.wood, width, 2.10, 0.045, 0, 1.05, 0);
    b.box(p.ink, width - 0.10, 0.13, 0.005, 0, 0.10, 0.025, 2);
    b.box(p.metal, 0.04, 0.16, 0.008, width / 2 - 0.10, 1.02, 0.027);
    b.rod(p.metal, [width / 2 - 0.10, 1.06, 0.05], [width / 2 - 0.22, 1.06, 0.05], 0.012);
    for (const yy of [0.25, 1.80]) b.cyl(p.metal, 0.009, 0.009, 0.075, -width / 2, yy, 0.025, null, 8);
  });
}

export function officeShell(w) {
  return place(w, model('officeShell', b => {
    const p = palette();
    const trim = material('office-trim', 0xb7c0bc, 'neutral', { rough: 0.68 });
    const glass = material('office-glass', 0x99b5b6, 'neutral', { rough: 0.17, metal: 0.15, transparent: true, opacity: 0.24, depthWrite: false });
    const carpet = material('office-carpet', 0xffffff, 'neutral', { rough: 1, map: texture('carpet', (c, size, rng) => {
      c.fillStyle = '#747e7d'; c.fillRect(0, 0, size, size);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const x = col * 128, y = row * 128;
        c.fillStyle = (row + col) % 2 ? '#697673' : '#7b8480'; c.fillRect(x + 1, y + 1, 126, 126);
        for (let i = 0; i < 1700; i++) {
          c.fillStyle = i % 2 ? 'rgba(220,224,202,.12)' : 'rgba(20,30,30,.14)';
          const a = x + rng() * 126, d = y + rng() * 126;
          c.fillRect(a, d, (row + col) % 2 ? 1 : 5, (row + col) % 2 ? 5 : 1);
        }
      }
    }, 512, true) }, true);
    const tiles = material('kitchen-tiles', 0xffffff, 'neutral', { rough: 0.34, map: texture('tiles', (c, size) => {
      c.fillStyle = '#aeb6b1'; c.fillRect(0, 0, size, size);
      for (let y = -64; y < size; y += 64) for (let x = -128; x < size; x += 128) {
        const xx = x + (Math.abs(y / 64) % 2) * 64;
        c.fillStyle = '#e1e6de'; c.fillRect(xx + 2, y + 2, 124, 60);
        c.fillStyle = '#f0f0e7'; c.fillRect(xx + 3, y + 3, 122, 2);
      }
    }, 512, true) }, true);
    const walls = [[-5,.4,5,.4],[-5,.4,-5,-6],[5,.4,5,-6],[-6.6,-6,-1.6,-6],[1.6,-6,5,-6],
      [-1.6,-6,-1.6,-8.2],[-1.6,-10.2,-1.6,-20],[1.6,-6,1.6,-20],[-6.6,-6,-6.6,-12.6],
      [-6.6,-12.6,-1.6,-12.6],[-7,-20,-1.6,-20],[1.6,-20,7,-20],[-7,-20,-7,-30],[7,-20,7,-30],[-7,-30,7,-30]];
    for (const [x0,z0,x1,z1] of walls) {
      const width = Math.abs(x1 - x0) + 0.18, depth = Math.abs(z1 - z0) + 0.18;
      b.box(trim, width, 0.035, depth, (x0 + x1) / 2, 0.13, (z0 + z1) / 2);
      b.box(p.ink, width, 0.045, depth, (x0 + x1) / 2, 1.08, (z0 + z1) / 2, 5);
    }
    b.plane(carpet, 13.82, 9.82, 0, 0.006, -25, -PI / 2);
    b.plane(tiles, 4.50, 0.58, -6.519, 1.23, -9.30, 0, PI / 2);
    for (const zz of [-9, -13.2, -17]) doorFrame(b, p, 1.493, zz, -PI / 2);
    doorFrame(b, p, -1.60, -9.20, PI / 2, 1.86, false);
    b.box(p.wood, 0.09, 0.045, 1.86, -1.60, 2.64, -9.20);
    b.plane(glass, 1.84, 0.44, -1.60, 2.39, -9.20, 0, PI / 2);
    for (const xx of [-1.56, 1.56]) b.box(trim, 0.06, 2.40, 0.18, xx, 1.20, -20);
    b.box(trim, 3.18, 0.05, 0.18, 0, 2.38, -20);
    for (const zz of [-7.0, -11.4, -15.5, -18.8]) framed(b, p, -1.505, 1.73, zz, PI / 2, 0.61, 0.75);
    framed(b, p, -4.90, 1.65, -2, PI / 2, 1.25, 0.78);
    framed(b, p, 6.90, 1.75, -25.7, -PI / 2, 1.20, 0.85);
    framed(b, p, -4.2, 1.83, -29.90, 0, 1.30, 0.85);
    b.at(2.8, 1.78, -5.90, 0, 0, 0, () => {
      b.box(p.wood, 1.55, 0.85, 0.035, 0, 0, 0);
      b.box(p.ink, 1.48, 0.78, 0.012, 0, 0, 0.025, 3);
      for (let i = 0; i < 6; i++) {
        const xx = -0.51 + (i % 3) * 0.49, yy = i < 3 ? 0.18 : -0.18;
        b.plane(p.ink, 0.34, 0.29, xx, yy, 0.033, 0, 0, 12);
        b.add(p.ink, new THREE.SphereGeometry(0.009, 6, 4).translate(xx, yy + 0.12, 0.037), i % 2 ? 6 : 8);
      }
    });
    b.at(0, 2.05, 0.303, 0, PI, 0, () => {
      ring(b, p.metal, 0.23, 0.018, 0, 0, 0);
      b.add(p.ink, new THREE.CircleGeometry(0.218, 32).translate(0, 0, 0.003), 14);
    });
    for (const [xx, zz, yaw] of [[1.493,-8.25,-PI/2],[1.493,-12.45,-PI/2],[-1.493,-7.9,PI/2],[4.90,-4.9,-PI/2],[-6.90,-24,PI/2],[6.90,-28,-PI/2]]) {
      b.at(xx, 0, zz, 0, yaw, 0, () => {
        b.box(p.ink, 0.085, 0.12, 0.014, 0, 1.18, 0, 0, 0.006);
        b.box(trim, 0.043, 0.065, 0.008, 0, 1.18, 0.011);
        b.box(p.ink, 0.14, 0.075, 0.014, 0, 0.30, 0, 0);
        for (const a of [-0.035, 0.035]) for (const s of [-1, 1]) b.box(p.dark, 0.005, 0.014, 0.003, a + s * 0.011, 0.30, 0.009);
      });
    }
    for (const zz of [-2.0, -4.1]) {
      b.box(p.metal, 0.018, 1.5, 1.5, 4.904, 1.65, zz);
      b.plane(glass, 1.46, 1.46, 4.89, 1.65, zz, 0, -PI / 2);
      b.plane(p.ink, 1.37, 0.035, 4.88, 1.63, zz, 0, -PI / 2, 0);
    }
  }, 12, 30000));
}

// ================= Reception and office furniture =================
export function receptionDesk(w) {
  return place(w, model('receptionDesk', b => {
    const p = palette();
    b.box(p.dark, 2.19, 0.09, 0.59, 0, 0.045, 0);
    b.box(p.wood, 2.3, 0.96, 0.7, 0, 0.57, 0, null, 0.025);
    b.box(p.ink, 2.4, 0.05, 0.8, 0, 1.075, 0, 0, 0.018);
    for (let i = 0; i < 25; i++) b.box(p.wood, 0.045, 0.76, 0.018, -1.08 + i * 0.09, 0.58, 0.358);
    b.box(p.metal, 1.75, 0.035, 0.014, 0, 0.22, 0.37);
    b.box(p.dark, 0.35, 0.018, 0.17, 0.48, 1.11, -0.12);
    b.rod(p.metal, [0.48, 1.12, -0.17], [0.48, 1.30, -0.17], 0.02);
    b.box(p.dark, 0.43, 0.27, 0.025, 0.48, 1.36, -0.17, null, 0.008);
    b.plane(p.ink, 0.39, 0.23, 0.48, 1.36, -0.184, 0, PI, 13);
    b.box(p.ink, 0.32, 0.012, 0.20, -0.55, 1.11, 0.08, 12);
    b.box(p.metal, 0.11, 0.012, 0.14, -0.03, 1.11, 0.12);
    b.box(p.ink, 0.10, 0.12, 0.008, -0.03, 1.17, 0.12, 12);
  }), 3, 0, -3.2);
}

export function waitingSofa(w) {
  return place(w, model('waitingSofa', b => {
    const p = palette();
    for (const xx of [-0.30, 0.30]) for (const zz of [-0.88, 0.88]) b.cyl(p.metal, 0.022, 0.018, 0.10, xx, 0.05, zz);
    b.box(p.ink, 0.83, 0.23, 2.08, 0, 0.205, 0, 1, 0.065);
    b.box(p.ink, 0.25, 0.67, 2.10, -0.42, 0.465, 0, 1, 0.065);
    for (const zz of [-0.52, 0.52]) {
      b.box(p.ink, 0.69, 0.12, 1.0, 0.04, 0.36, zz, 1, 0.045);
      b.box(p.ink, 0.14, 0.39, 0.98, -0.25, 0.59, zz, 1, 0.04);
      b.rod(p.ink, [0.385, 0.401, zz - 0.45], [0.385, 0.401, zz + 0.45], 0.003, 3);
    }
    for (const zz of [-0.99, 0.99]) b.box(p.ink, 0.75, 0.18, 0.12, 0, 0.47, zz, 1, 0.04);
  }), -4.3, 0, -2);
}

function officeChair(b, p) {
  b.box(p.ink, 0.48, 0.07, 0.48, 0, 0.475, 0.85, 2, 0.028);
  b.box(p.ink, 0.46, 0.55, 0.06, 0, 0.825, 1.10, 2, 0.025);
  b.box(p.metal, 0.055, 0.37, 0.035, 0, 0.65, 1.135);
  b.cyl(p.metal, 0.028, 0.023, 0.35, 0, 0.275, 0.85);
  for (let i = 0; i < 5; i++) {
    const a = i * PI * 2 / 5, xx = Math.cos(a) * 0.21, zz = 0.85 + Math.sin(a) * 0.21;
    b.rod(p.metal, [0, 0.14, 0.85], [xx, 0.065, zz], 0.017);
    b.add(p.dark, new THREE.CylinderGeometry(0.03, 0.03, 0.035, 8).rotateZ(PI / 2).translate(xx, 0.035, zz));
  }
  for (const xx of [-0.247, 0.247]) {
    b.rod(p.metal, [xx, 0.48, 0.92], [xx, 0.67, 0.92], 0.012);
    b.box(p.ink, 0.045, 0.025, 0.25, xx, 0.68, 0.88, 2, 0.01);
  }
}

export function workDesk(w, x, z, mine = false) {
  return place(w, model(mine ? 'workDesk:mine' : 'workDesk', b => {
    const p = palette(), wood = palette(mine ? 'goal' : 'neutral').wood;
    b.box(wood, 1.7, 0.05, 0.8, 0, 0.745, 0, null, 0.017);
    for (const xx of [-0.78, 0.78]) {
      b.box(p.dark, 0.05, 0.69, 0.06, xx, 0.375, -0.27);
      b.box(p.dark, 0.05, 0.69, 0.06, xx, 0.375, 0.27);
      b.box(p.dark, 0.05, 0.035, 0.70, xx, 0.025, 0);
    }
    b.box(p.metal, 1.42, 0.035, 0.10, 0, 0.60, -0.24);
    b.box(p.dark, 1.40, 0.045, 0.025, 0, 0.63, -0.28);
    b.box(p.dark, 0.25, 0.018, 0.18, 0, 0.779, -0.19, null, 0.006);
    b.box(p.dark, 0.06, 0.2, 0.06, 0, 0.87, -0.19);
    b.box(p.dark, 0.72, 0.42, 0.03, 0, 1.16, -0.18, null, 0.009);
    b.plane(p.ink, 0.66, 0.36, 0, 1.16, -0.163, 0, 0, 13);
    b.box(p.dark, 0.44, 0.02, 0.15, 0, 0.78, 0.13, null, 0.006);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 12; col++) b.box(p.ink, 0.027, 0.004, 0.021, -0.186 + col * 0.033, 0.792, 0.083 + row * 0.029, 0);
    b.box(p.ink, 0.20, 0.003, 0.19, 0.38, 0.772, 0.14, 2);
    b.add(p.dark, new THREE.SphereGeometry(1, 12, 6).scale(0.03, 0.018, 0.052).translate(0.38, 0.788, 0.13));
    b.box(p.ink, 0.25, 0.008, 0.29, -0.55, 0.776, 0.09, 12);
    b.rod(p.metal, [-0.66, 0.785, 0.16], [-0.51, 0.785, 0.20], 0.004);
    cup(b, p.ink, 0.61, 0.77, -0.16);
    b.tube(p.dark, [[0, 1.03, -0.20], [0.08, 0.79, -0.27], [0.10, 0.64, -0.28], [0.65, 0.62, -0.28]], 0.004);
    officeChair(b, p);
  }), x, 0, z);
}

// ================= Kitchen; the removable cup retains its own mesh =================
export function kitchen(w) {
  const parts = model('kitchen', b => {
    const p = palette(), goal = palette('goal');
    b.box(p.ink, 0.64, 0.08, 4.30, -6.1, 0.04, -9.3, 2);
    b.box(p.ink, 0.70, 0.80, 4.40, -6.1, 0.48, -9.3, 5);
    b.box(p.ink, 0.76, 0.05, 4.50, -6.1, 0.905, -9.3, 0, 0.012);
    for (let i = 0; i < 7; i++) {
      const zz = -11.18 + i * 0.625;
      b.box(p.ink, 0.015, 0.70, 0.593, -5.742, 0.49, zz, 5);
      b.rod(p.metal, [-5.72, 0.74, zz - 0.13], [-5.72, 0.74, zz + 0.13], 0.009);
    }
    // A dark inset and raised stainless rim suggest a recessed sink without extra floor geometry.
    b.box(p.ink, 0.47, 0.004, 0.57, -6.09, 0.932, -10.54, 2, 0.025);
    for (const xx of [-6.34, -5.84]) b.box(p.metal, 0.018, 0.008, 0.61, xx, 0.938, -10.54);
    for (const zz of [-10.84, -10.24]) b.box(p.metal, 0.51, 0.008, 0.018, -6.09, 0.938, zz);
    b.box(p.metal, 0.33, 0.004, 0.39, -6.09, 0.936, -10.54);
    b.cyl(p.ink, 0.025, 0.025, 0.004, -6.09, 0.940, -10.54, 2);
    b.tube(p.metal, [[-6.36, 0.94, -10.52], [-6.36, 1.21, -10.52], [-6.21, 1.25, -10.52], [-6.10, 1.18, -10.52]], 0.013);
    b.rod(p.metal, [-6.36, 1.01, -10.48], [-6.36, 1.05, -10.39], 0.009);
    for (let i = 0; i < 5; i++) {
      const zz = -10.94 + i * 0.76;
      b.box(p.wood, 0.31, 0.62, 0.72, -6.35, 1.90, zz);
      b.box(p.ink, 0.012, 0.57, 0.67, -6.188, 1.90, zz, 0);
      b.rod(p.metal, [-6.17, 1.67, zz - 0.12], [-6.17, 1.67, zz + 0.12], 0.008);
    }
    b.box(goal.ink, 0.40, 0.50, 0.40, -6.15, 1.18, -9.2, 2, 0.035);
    b.box(goal.ink, 0.008, 0.085, 0.19, -5.946, 1.32, -9.2, 13);
    b.box(goal.ink, 0.05, 0.16, 0.23, -5.94, 1.10, -9.2, 2);
    b.box(p.metal, 0.19, 0.014, 0.28, -5.88, 0.943, -9.2);
    b.rod(p.metal, [-5.92, 1.23, -9.2], [-5.88, 1.23, -9.2], 0.013);
    b.box(p.ink, 0.80, 1.90, 0.75, -2.3, 0.95, -6.6, 0, 0.025);
    b.box(p.ink, 0.73, 0.012, 0.012, -2.3, 1.30, -6.217, 2);
    for (const yy of [0.85, 1.58]) b.rod(p.metal, [-2.59, yy - 0.14, -6.19], [-2.59, yy + 0.14, -6.19], 0.012);
    b.plane(p.ink, 0.17, 0.23, -2.12, 1.62, -6.219, 0, 0, 12);
    pedestal(b, p, 0.55, -3.7, -11.4);
    chair(b, p, -4.55, -11.4, -PI / 2); chair(b, p, -2.85, -11.4, PI / 2);
    b.box(p.ink, 0.20, 0.008, 0.24, -3.62, 0.776, -11.4, 12);
    cup(b, p.ink, -3.88, 0.77, -11.4);
  }, 4, 5000);
  const emitted = place(w, parts);
  const cupParts = model('kitchenCup', b => cup(b, palette('goal').ink, 0, 0, 0), 1, 1000);
  w.cup = place(w, cupParts, -5.88, 0.951, -9.2)[0];
  return [...emitted, w.cup];
}

// ================= Corridor hazards =================
export function wetSign(w, x, z) {
  return place(w, model('wetSign', b => {
    const p = palette('hazard'), yellow = material('wet-sign-yellow', 0xe8bf25, 'hazard', { rough: 0.58 });
    const warning = material('wet-sign-print', 0xffffff, 'hazard', { map: texture('wet-sign-print', (c, size) => {
      c.fillStyle = '#e8bf25'; c.fillRect(0, 0, size, size);
      c.strokeStyle = '#252c29'; c.fillStyle = '#252c29'; c.lineWidth = 15; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(256, 43); c.lineTo(69, 310); c.lineTo(443, 310); c.closePath(); c.stroke();
      c.beginPath(); c.arc(260, 142, 18, 0, PI * 2); c.fill(); c.lineCap = 'round'; c.lineWidth = 13;
      c.beginPath(); c.moveTo(254, 173); c.lineTo(225, 211); c.lineTo(279, 233); c.lineTo(312, 277);
      c.moveTo(225, 211); c.lineTo(182, 250); c.lineTo(148, 251);
      c.moveTo(241, 189); c.lineTo(294, 184); c.lineTo(323, 207); c.stroke();
      c.lineWidth = 5; c.beginPath(); c.moveTo(157, 286); c.lineTo(350, 286); c.stroke();
      c.font = 'bold 39px Arial'; c.textAlign = 'center'; c.fillText('CAUTION', 256, 372);
      c.font = 'bold 31px Arial'; c.fillText('WET FLOOR', 256, 419);
      c.direction = 'rtl'; c.font = '31px Tahoma'; c.fillText('أرضية مبلولة', 256, 468);
    }), rough: 0.65 });
    for (const s of [-1, 1]) b.at(0, 0.355, s * 0.115, -s * 0.32, 0, 0, () => {
      b.box(yellow, 0.40, 0.54, 0.027, 0, -0.035, 0, null, 0.01);
      for (const xx of [-0.17, 0.17]) {
        b.box(yellow, 0.06, 0.16, 0.027, xx, 0.245, 0);
        b.box(yellow, 0.07, 0.09, 0.027, xx, -0.335, 0);
      }
      b.box(yellow, 0.40, 0.045, 0.027, 0, 0.325, 0);
      b.plane(warning, 0.33, 0.48, 0, -0.04, s * 0.0145, 0, s < 0 ? PI : 0);
    });
    b.rod(p.dark, [-0.14, 0.687, 0], [0.14, 0.687, 0], 0.01);
    for (const xx of [-0.17, 0.17]) b.rod(p.dark, [xx, 0.22, -0.16], [xx, 0.22, 0.16], 0.004);
  }), x, 0, z);
}

export function trolley(w, x, z) {
  return place(w, model('trolley', b => {
    const p = palette('hazard');
    for (const yy of [0.22, 0.64, 1.02]) {
      b.box(p.metal, 0.62, 0.04, 1.0, 0, yy, 0, null, 0.009);
      for (const xx of [-0.30, 0.30]) b.box(p.metal, 0.016, 0.035, 0.98, xx, yy + 0.03, 0);
      for (const zz of [-0.49, 0.49]) b.box(p.metal, 0.59, 0.035, 0.016, 0, yy + 0.03, zz);
    }
    for (const xx of [-0.28, 0.28]) for (const zz of [-0.47, 0.47]) {
      b.cyl(p.metal, 0.016, 0.016, 1.06, xx, 0.60, zz, null, 8);
      b.box(p.metal, 0.035, 0.075, 0.025, xx, 0.12, zz);
      b.add(p.dark, new THREE.CylinderGeometry(0.052, 0.052, 0.036, 10).rotateZ(PI / 2).translate(xx, 0.055, zz));
    }
    for (const zz of [-0.47, 0.47]) b.rod(p.metal, [-0.28, 1.11, zz], [0.28, 1.11, zz], 0.016);
    b.box(p.ink, 0.40, 0.24, 0.40, 0, 0.78, -0.10, 3);
    b.box(p.ink, 0.045, 0.002, 0.40, 0, 0.901, -0.10, 0);
    b.plane(p.ink, 0.17, 0.10, 0, 0.79, 0.101, 0, 0, 12);
    for (let i = 0; i < 3; i++) b.box(p.ink, 0.35, 0.035, 0.28, 0.02, 0.28 + i * 0.037, 0.15, 0, 0.008);
    b.box(p.ink, 0.23, 0.025, 0.30, -0.08, 1.052, 0.04, 12);
  }), x, 0, z);
}

// ================= Home textiles, books and window =================
function rugMaterial() {
  return material('home-rug', 0xffffff, 'ground', { rough: 1, map: texture('rug', (c, size, rng) => {
    c.fillStyle = '#a95d51'; c.fillRect(0, 0, size, size);
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = ['#d2b28a', '#6f7062', '#cf9e77', '#824d44', '#d2b28a'][i];
      c.lineWidth = i === 1 ? 9 : 3; c.strokeRect(12 + i * 8, 12 + i * 8, size - 24 - i * 16, size - 24 - i * 16);
    }
    for (let y = 78; y < 450; y += 58) for (let x = 80; x < 450; x += 58) {
      c.strokeStyle = '#c59d78'; c.lineWidth = 2; c.beginPath();
      c.moveTo(x, y - 17); c.lineTo(x + 13, y); c.lineTo(x, y + 17); c.lineTo(x - 13, y); c.closePath(); c.stroke();
    }
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = i % 2 ? 'rgba(238,218,173,.10)' : 'rgba(45,34,29,.12)';
      c.fillRect(rng() * size, rng() * size, 1, 2 + rng() * 4);
    }
  }) });
}

function book(b, p, x, y, z, width, height, tile) {
  b.box(p.ink, 0.25, height - 0.012, width - 0.012, x - 0.005, y + height / 2, z, 0);
  for (const s of [-1, 1]) b.box(p.ink, 0.27, height, 0.006, x, y + height / 2, z + s * (width / 2 - 0.003), tile);
  b.box(p.ink, 0.013, height, width, x + 0.13, y + height / 2, z, tile);
  b.box(p.ink, 0.002, 0.025, width * 0.7, x + 0.138, y + height * 0.72, z, 0);
}

function curtains(b, p) {
  const window = material('home-window', 0xffffff, 'neutral', { rough: 0.32, map: texture('home-window', (c, size) => {
    const g = c.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#adc4cf'); g.addColorStop(0.62, '#d4dbd4'); g.addColorStop(1, '#899c8a');
    c.fillStyle = g; c.fillRect(0, 0, size, size);
    c.fillStyle = '#839487'; c.fillRect(0, 360, size, 152);
    c.fillStyle = '#bbc8c5'; c.fillRect(40, 240, 160, 272); c.fillRect(300, 185, 160, 327);
    c.fillStyle = 'rgba(243,244,225,.28)';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(130, 0); c.lineTo(410, size); c.lineTo(280, size); c.fill();
  }) });
  b.at(3.906, 1.65, -3.5, 0, -PI / 2, 0, () => {
    b.box(p.wood, 2.05, 1.65, 0.035, 0, 0, 0);
    b.plane(window, 1.93, 1.53, 0, 0, 0.020);
    b.box(p.ink, 0.045, 1.56, 0.03, 0, 0, 0.038, 0);
    b.box(p.ink, 1.97, 0.045, 0.03, 0, 0, 0.038, 0);
    b.box(p.wood, 2.12, 0.045, 0.15, 0, -0.83, 0.04);
    b.rod(p.metal, [-1.20, 0.94, 0.14], [1.20, 0.94, 0.14], 0.016);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.49, 2.22, 12, 5), pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const xx = pos.getX(i), yy = pos.getY(i);
        pos.setZ(i, Math.cos((xx + 0.245) / 0.49 * PI * 8) * 0.038);
        pos.setX(i, xx * (0.92 + 0.08 * (1.11 - yy) / 2.22));
      }
      g.computeVertexNormals(); b.add(p.ink, g.translate(s * 0.93, -0.20, 0.15), 3);
      for (let i = 0; i < 5; i++) ring(b, p.metal, 0.022, 0.003, s * 0.93 - 0.20 + i * 0.10, 0.92, 0.14, 0, PI / 2);
    }
  });
}

// ================= Living room; the game supplies the TV picture and people =================
export function livingRoom(w) {
  return place(w, model('livingRoom', b => {
    const p = palette(), rng = random(4983);
    b.plane(rugMaterial(), 4, 3, 0, 0.011, -3.7, -PI / 2);
    for (const xx of [-1.12, 1.12]) for (const zz of [-2.04, -1.42]) b.cyl(p.wood, 0.035, 0.028, 0.11, xx, 0.055, zz);
    b.box(p.ink, 2.60, 0.22, 0.94, 0, 0.22, -1.75, 1, 0.055);
    b.box(p.ink, 2.60, 0.60, 0.28, 0, 0.65, -1.25, 1, 0.065);
    for (const xx of [-0.65, 0.65]) {
      b.box(p.ink, 1.27, 0.13, 0.90, xx, 0.385, -1.75, 1, 0.045);
      b.at(xx, 0.68, -1.43, -0.10, 0, 0, () => b.box(p.ink, 1.22, 0.47, 0.18, 0, 0, 0, 1, 0.055));
      b.rod(p.ink, [xx - 0.57, 0.418, -2.194], [xx + 0.57, 0.418, -2.194], 0.003, 3);
    }
    for (const s of [-1, 1]) {
      b.box(p.ink, 0.30, 0.62, 0.95, s * 1.4, 0.36, -1.75, 1, 0.075);
      b.at(s * 1.02, 0.64, -1.63, 0.08, s * 0.16, -s * 0.15, () => b.box(p.ink, 0.35, 0.35, 0.14, 0, 0, 0, s < 0 ? 3 : 5, 0.045));
    }
    b.box(p.wood, 2.60, 0.055, 0.45, 0, 0.3925, -6.6, null, 0.012);
    b.box(p.wood, 2.60, 0.055, 0.45, 0, 0.0475, -6.6);
    for (const xx of [-1.275, -0.43, 0.43, 1.275]) b.box(p.wood, 0.05, 0.29, 0.44, xx, 0.22, -6.6);
    b.box(p.dark, 2.50, 0.30, 0.025, 0, 0.22, -6.80);
    for (const xx of [-0.86, 0.86]) {
      b.box(p.wood, 0.78, 0.27, 0.03, xx, 0.22, -6.36);
      b.rod(p.metal, [xx - 0.12, 0.30, -6.337], [xx + 0.12, 0.30, -6.337], 0.008);
    }
    b.box(p.dark, 0.50, 0.045, 0.29, 0, 0.11, -6.55, null, 0.008);
    for (const xx of [-1.225, 1.225]) b.box(p.dark, 0.05, 1.45, 0.06, xx, 1.445, -6.72);
    for (const yy of [0.745, 2.145]) b.box(p.dark, 2.40, 0.05, 0.06, 0, yy, -6.72);
    b.box(p.dark, 2.40, 1.35, 0.012, 0, 1.445, -6.747);
    for (const xx of [-0.75, 0.75]) b.rod(p.dark, [xx, 0.75, -6.72], [xx + 0.12, 0.425, -6.56], 0.018);
    b.box(p.ink, 0.30, 0.07, 0.24, 0.85, 0.455, -6.55, 0, 0.016);
    b.box(p.dark, 0.22, 0.009, 0.01, 0.85, 0.458, -6.424);
    b.tube(p.dark, [[0.85, 0.45, -6.68], [0.95, 0.34, -6.79], [0.45, 0.22, -6.79], [0.1, 0.77, -6.76]], 0.005);
    b.box(p.wood, 0.90, 0.05, 0.50, 0, 0.385, -3.9, null, 0.018);
    for (const xx of [-0.38, 0.38]) for (const zz of [-0.18, 0.18]) b.rod(p.dark, [xx, 0.015, -3.9 + zz], [xx, 0.36, -3.9 + zz], 0.018);
    b.cyl(p.ink, 0.055, 0.12, 0.055, -0.18, 0.439, -3.9, 0, 20, true);
    b.cyl(p.ink, 0.071, 0.071, 0.005, -0.18, 0.430, -3.9, 3, 16);
    ring(b, p.ink, 0.118, 0.004, -0.18, 0.466, -3.9, PI / 2, 0, 0);
    for (let i = 0; i < 3; i++) b.add(p.ink, new THREE.SphereGeometry(0.028, 10, 6).translate(-0.22 + i * 0.036, 0.455, -3.9), i % 2 ? 9 : 6);
    b.at(0.21, 0.425, -3.91, 0, -0.16, 0, () => {
      b.box(p.ink, 0.21, 0.025, 0.28, 0, 0, 0, 8);
      b.box(p.ink, 0.196, 0.016, 0.263, 0.003, 0, 0, 0);
      b.box(p.ink, 0.21, 0.003, 0.28, 0, 0.014, 0, 8);
    });
    for (const zz of [-5.525, -4.075]) b.box(p.wood, 0.50, 1.90, 0.05, -3.65, 0.95, zz);
    b.box(p.wood, 0.025, 1.90, 1.50, -3.89, 0.95, -4.8);
    for (const yy of [0.06, 0.46, 0.88, 1.30, 1.88]) b.box(p.wood, 0.49, 0.035, 1.40, -3.65, yy, -4.8);
    for (let row = 0; row < 4; row++) {
      let zz = -5.40;
      for (let i = 0; i < (row === 3 ? 5 : 7); i++) {
        const width = 0.045 + rng() * 0.04, height = 0.22 + rng() * 0.10;
        book(b, p, -3.47, [0.08, 0.48, 0.90, 1.32][row], zz + width / 2, width, height, [6,8,9,10,11][(i + row) % 5]);
        zz += width + 0.012;
      }
    }
    b.cyl(p.ink, 0.055, 0.04, 0.16, -3.57, 1.40, -4.43, 4, 16);
    framed(b, p, -3.42, 1.55, -4.24, PI / 2, 0.20, 0.28);
    b.cyl(p.dark, 0.18, 0.18, 0.03, 3.2, 0.015, -5.9, null, 24);
    b.cyl(p.dark, 0.018, 0.018, 1.55, 3.2, 0.79, -5.9);
    const shade = material('lamp-shade', 0xf3dfb6, 'neutral', { rough: 0.92, side: THREE.DoubleSide, emissive: 0xe7b965, emissiveIntensity: 0.28 });
    b.cyl(shade, 0.30, 0.20, 0.32, 3.2, 1.66, -5.9, null, 24, true);
    for (const yy of [1.5, 1.82]) ring(b, p.ink, yy === 1.5 ? 0.30 : 0.20, 0.004, 3.2, yy, -5.9, PI / 2, 0, 3);
    b.tube(p.dark, [[3.2, 0.03, -5.9], [3.45, 0.015, -6.0], [3.82, 0.015, -6.4], [3.91, 0.20, -6.4]], 0.004);
    pottedPlant(b, p, 3.3, -1.6, true);
    curtains(b, p);
    framed(b, p, -2.55, 1.85, -6.905, 0, 0.74, 0.95);
    framed(b, p, 2.25, 1.90, -6.905, 0, 0.65, 0.80);
    framed(b, p, -3.905, 1.82, -1.55, PI / 2, 0.84, 0.65);
  }, 12, 30000));
}