// The city street: buildings, cars, trees, lamps and the small things that make it real.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from './perception.js';
import { surface } from './surfaces.js';

const PI = Math.PI;
const TAU = PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const surfaces = new Map();
const facadeMaterials = [];
let shared, foliage, streetMaterials, carMaterials;

// ================= Deterministic geometry helpers =================
function random(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedAt(x, z, salt = 0) {
  return Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663) ^ salt;
}

function photo(name) {
  if (!surfaces.has(name)) {
    const result = surface(name);
    for (const texture of [result.map, result.normalMap, result.roughnessMap]) {
      if (!texture) continue;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 4;
    }
    surfaces.set(name, result);
  }
  return surfaces.get(name);
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function metricBox(width, height, depth, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i) / 2, p.getY(i) / 2);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    else uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2);
  }
  return g;
}

function cylinder(bottom, top, height, segments = 10) {
  const g = new THREE.CylinderGeometry(top, bottom, height, segments);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * PI * Math.max(top, bottom), uv.getY(i) * height / 2);
  return g;
}

function between(a, b, bottom, top = bottom, segments = 8) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = end.clone().sub(start);
  return cylinder(bottom, top, direction.length(), segments)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize()))
    .translate(...start.add(end).multiplyScalar(0.5).toArray());
}

function ellipsoid(x, y, z, rx, ry, rz, segments = 12) {
  return new THREE.SphereGeometry(1, segments, 8).scale(rx, ry, rz).translate(x, y, z);
}

function quad(a, b, c, d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

function atlas(g, index, columns, rows) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (index % columns + uv.getX(i)) / columns,
      1 - (Math.floor(index / columns) + 1 - uv.getY(i)) / rows);
  }
  return g;
}

function path(points, radius = 0.01, segments = 16, sides = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, segments, radius, sides, false);
}

function tint(g, color) {
  const c = new THREE.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

class Batch {
  constructor() { this.groups = new Map(); }
  add(material, geometry) {
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(geometry);
    return geometry;
  }
  box(material, width, height, depth, x, y, z) {
    return this.add(material, metricBox(width, height, depth, x, y, z));
  }
  finish(emit) {
    const result = [];
    for (const [material, source] of this.groups) {
      const parts = source.map(g => {
        const part = g.index ? g.toNonIndexed() : g;
        if (part !== g) g.dispose();
        if (!part.attributes.color) tint(part, 0xffffff);
        return part;
      });
      const geometry = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      geometry.computeBoundingSphere();
      result.push(emit(geometry, material));
    }
    this.groups.clear();
    return result;
  }
  world(w, x = 0, y = 0, z = 0, rotation = 0) {
    return this.finish((g, m) => w.mesh(g, m, x, y, z, rotation, !m.transparent));
  }
  attach(group) {
    return this.finish((g, m) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = !m.transparent;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
  }
}

// ================= Shared facade atlases and materials =================
function commonMaterials() {
  if (shared) return shared;
  const signs = canvasTexture(1024, 512, ctx => {
    const names = [
      ['NOUR BAKERY', 'مخبز نور', '#33483e'],
      ['CITY BOOKS', 'مكتبة المدينة', '#293e50'],
      ['GREEN PHARMACY', 'صيدلية الخضرا', '#365c4b'],
      ['OLIVE CAFÉ', 'مقهى الزيتون', '#643d32']
    ];
    names.forEach(([en, ar, color], i) => {
      const y = i * 128;
      ctx.fillStyle = color; ctx.fillRect(0, y, 1024, 128);
      ctx.strokeStyle = '#bda77e'; ctx.lineWidth = 2; ctx.strokeRect(12, y + 10, 1000, 108);
      ctx.fillStyle = '#eee6d3'; ctx.textAlign = 'center'; ctx.direction = 'ltr';
      ctx.font = '600 39px Georgia, serif'; ctx.fillText(en, 512, y + 54);
      ctx.direction = 'rtl'; ctx.font = '31px Tahoma, Arial'; ctx.fillText(ar, 512, y + 99);
    });
  });
  const rooms = canvasTexture(1024, 256, ctx => {
    for (let i = 0; i < 4; i++) {
      const x = i * 256, lit = i === 2;
      const gradient = ctx.createLinearGradient(x, 0, x + 210, 256);
      gradient.addColorStop(0, lit ? '#aa8a57' : '#242b2c');
      gradient.addColorStop(1, lit ? '#4d4535' : '#0d151b');
      ctx.fillStyle = gradient; ctx.fillRect(x, 0, 256, 256);
      ctx.fillStyle = lit ? '#776141' : '#1a2125'; ctx.fillRect(x + 30, 150, 160, 92);
      ctx.fillStyle = '#343130'; ctx.fillRect(x + 150, 51, 47, 61);
      ctx.fillStyle = lit ? '#eedab0' : '#454642'; ctx.fillRect(x + 155, 56, 37, 51);
      if (i === 1) {
        for (let y = 0; y < 256; y += 13) {
          ctx.fillStyle = y % 26 ? '#797a70' : '#65685f'; ctx.fillRect(x, y, 256, 10);
        }
      } else {
        for (const edge of [0, 198]) for (let f = 0; f < 58; f += 6) {
          ctx.fillStyle = f % 12 ? '#aaa491' : '#827f71';
          ctx.fillRect(x + edge + f, 0, 6, i === 3 ? 238 : 228 - f * 0.12);
        }
      }
    }
  });
  shared = {
    stone: mat(0xc6bfb0, 'wall', { ...photo('plaster_grey_04'), rough: 0.95 }),
    frame: mat(0x9d9d8d, 'wall', { rough: 0.65, metal: 0.12 }),
    metal: mat(0x303935, 'neutral', { rough: 0.58, metal: 0.62 }),
    wood: mat(0x554337, 'wall', { rough: 0.72 }),
    glass: mat(0x9bb0b5, 'wall', { rough: 0.17, metal: 0.18, transparent: true, opacity: 0.24, depthWrite: false }),
    room: mat(0xffffff, 'wall', { map: rooms, rough: 1 }),
    sign: mat(0xffffff, 'wall', { map: signs, rough: 0.75 }),
    fabric: mat(0x46594c, 'wall', { rough: 1, side: THREE.DoubleSide }),
    light: mat(0xffe1a3, 'neutral', { emissive: 0xffc77e, emissiveIntensity: 0.55, rough: 0.4 }),
    dark: mat(0x171d1e, 'wall', { rough: 0.93 })
  };
  return shared;
}

function facade(style) {
  if (!facadeMaterials[style]) {
    const colors = [0xc6b39a, 0xe4dfcd, 0xbabeb5, 0xc8a18d, 0xb5c2bb];
    facadeMaterials[style] = mat(style === 3 ? 0xc7aa98 : colors[style], 'wall', {
      ...photo(style === 3 ? 'red_brick_03' : 'plaster_grey_04'), rough: 0.94
    });
  }
  return facadeMaterials[style];
}

// ================= Terrace buildings: perforated walls, recessed rooms =================
export function building(w, { side, z0, z1, floors = 4, style = 0, shop = false }) {
  style = ((Math.trunc(style) % 5) + 5) % 5;
  floors = THREE.MathUtils.clamp(Math.trunc(floors), 3, 5);
  const width = z0 - z1, height = 3.4 + (floors - 1) * 3.1;
  const b = new Batch(), m = commonMaterials(), wall = facade(style);
  const rng = random(seedAt(side, z0, style * 817));
  const count = Math.max(3, Math.round(width / 2.45)), bay = width / count;
  const box = (material, a, h, d, x, y, z) => b.box(material, a, h, d, x, y, z);
  box(wall, width, height, 6.35, 0, height / 2, -3.825);
  box(m.stone, width, 0.18, 0.38, 0, 0.09, -0.1);

  function opening(cx, bottom, ow, oh, isDoor, isShop, balcony) {
    const centerY = bottom + oh / 2, glassZ = isShop ? -0.22 : -0.145;
    if (isDoor) {
      box(m.wood, ow - 0.08, oh - 0.04, 0.07, cx, centerY, -0.15);
      for (const dy of [0.48, 1.2]) {
        box(m.frame, ow - 0.24, 0.52, 0.025, cx, bottom + dy, -0.1);
        box(m.wood, ow - 0.3, 0.45, 0.027, cx, bottom + dy, -0.083);
      }
      b.add(m.room, atlas(new THREE.PlaneGeometry(ow - 0.24, 0.42), 0, 4, 1)
        .translate(cx, bottom + oh - 0.33, -0.105));
      box(m.metal, 0.025, 0.19, 0.055, cx + ow * 0.3, bottom + 1, -0.035);
      box(m.metal, 0.25, 0.035, 0.018, cx, bottom + 0.72, -0.065);
    } else {
      b.add(m.room, atlas(new THREE.PlaneGeometry(ow - 0.05, oh - 0.05), Math.floor(rng() * 4), 4, 1)
        .translate(cx, centerY, -0.59));
      box(m.dark, ow, 0.035, 0.33, cx, bottom + 0.02, -0.405);
      b.add(m.glass, new THREE.PlaneGeometry(ow - 0.09, oh - 0.09).translate(cx, centerY, glassZ));
      box(m.frame, 0.045, oh, 0.06, cx, centerY, glassZ + 0.035);
      if (!isShop) box(m.frame, ow, 0.045, 0.06, cx, bottom + oh * 0.69, glassZ + 0.035);
      if (isShop) {
        box(m.wood, ow - 0.14, 0.1, 0.28, cx, bottom + 0.58, -0.42);
        for (let j = 0; j < 5; j++) {
          const itemHeight = 0.12 + rng() * 0.24;
          box(j % 2 ? m.stone : m.wood, 0.13 + rng() * 0.08, itemHeight, 0.12,
            cx - ow * 0.34 + j * ow * 0.17, bottom + 0.63 + itemHeight / 2, -0.4);
        }
        box(m.light, ow - 0.18, 0.025, 0.06, cx, bottom + oh - 0.06, -0.36);
      }
    }
    for (const sign of [-1, 1]) {
      box(m.stone, 0.1, oh + 0.17, 0.14, cx + sign * (ow / 2 + 0.04), centerY, -0.01);
      box(m.frame, 0.055, oh, 0.065, cx + sign * (ow / 2 - 0.032), centerY, -0.11);
    }
    box(m.frame, ow, 0.06, 0.075, cx, bottom + oh - 0.03, -0.105);
    box(m.stone, ow + 0.23, 0.09, 0.24, cx, bottom - 0.025, -0.04);
    box(m.stone, ow + 0.2, 0.11, 0.17, cx, bottom + oh + 0.055, -0.005);
    if (balcony) {
      const bw = ow + 0.44, by = bottom - 0.09;
      box(m.stone, bw, 0.12, 0.82, cx, by, 0.35);
      for (let i = 0; i <= 9; i++) box(m.metal, 0.018, 0.92, 0.018, cx - bw / 2 + i * bw / 9, by + 0.52, 0.73);
      for (const sy of [0.19, 0.98]) box(m.metal, bw, 0.027, 0.027, cx, by + sy, 0.73);
      for (const sx of [-1, 1]) {
        box(m.metal, 0.025, 0.025, 0.73, cx + sx * bw / 2, by + 0.98, 0.365);
        for (const depth of [0.18, 0.45]) box(m.metal, 0.018, 0.91, 0.018, cx + sx * bw / 2, by + 0.52, depth);
      }
    } else if (!isDoor && !isShop && bottom > 3 && rng() < 0.28) {
      for (const sx of [-1, 1]) {
        const shutterX = cx + sx * (ow / 2 + 0.25);
        box(m.wood, 0.32, oh, 0.065, shutterX, centerY, 0.045);
        for (let j = 0; j < 10; j++) box(m.frame, 0.26, 0.035, 0.025, shutterX, bottom + 0.12 + j * (oh - 0.24) / 9, 0.086);
      }
    }
  }

  for (let floor = 0; floor < floors; floor++) {
    const base = floor ? 3.4 + (floor - 1) * 3.1 : 0;
    const fh = floor ? 3.1 : 3.4;
    for (let col = 0; col < count; col++) {
      const left = -width / 2 + col * bay, cx = left + bay / 2;
      const door = floor === 0 && col === count - 1;
      const retail = floor === 0 && shop && !door;
      const balcony = floor > 0 && (style === 1 || style === 4) && (col + floor) % 2 === 0;
      const ow = door ? 1.08 : retail ? bay - 0.34 : Math.min(1.25, bay - 0.68);
      const bottom = base + (door ? 0.06 : retail ? 0.25 : balcony ? 0.34 : 0.67);
      const oh = door ? 2.57 : retail ? 2.36 : balcony ? 2.16 : 1.74;
      const pier = (bay - ow) / 2;
      box(wall, pier, fh, 0.28, left + pier / 2, base + fh / 2, -0.14);
      box(wall, pier, fh, 0.28, left + bay - pier / 2, base + fh / 2, -0.14);
      box(wall, ow, bottom - base, 0.28, cx, (base + bottom) / 2, -0.14);
      const lintel = base + fh - bottom - oh;
      box(wall, ow, lintel, 0.28, cx, bottom + oh + lintel / 2, -0.14);
      opening(cx, bottom, ow, oh, door, retail, balcony);
    }
    if (floor) {
      box(m.stone, width, 0.12, 0.3, 0, base, 0);
      box(m.stone, width, 0.045, 0.34, 0, base + 0.075, 0.015);
    }
  }

  box(m.stone, width, 0.17, 0.51, 0, height - 0.13, 0.09);
  box(m.stone, width, 0.1, 0.63, 0, height, 0.12);
  box(wall, width, 0.55, 0.25, 0, height + 0.3, -0.13);
  box(m.stone, width, 0.08, 0.43, 0, height + 0.61, -0.12);
  box(m.dark, width - 0.2, 0.05, 6.4, 0, height + 0.035, -3.55);
  for (const sx of [-1, 1]) box(wall, 0.2, 0.55, 6.6, sx * (width / 2 - 0.1), height + 0.3, -3.45);

  const pipeX = -width / 2 + 0.16;
  b.add(m.metal, cylinder(0.035, 0.035, height, 8).translate(pipeX, height / 2, 0.045));
  for (let y = 0.7; y < height; y += 2) box(m.metal, 0.1, 0.025, 0.08, pipeX, y, 0.04);

  if (shop) {
    box(m.wood, width - 0.42, 0.58, 0.1, 0, 3.04, 0.035);
    b.add(m.sign, atlas(new THREE.PlaneGeometry(width - 0.5, 0.5), style % 4, 1, 4).translate(0, 3.04, 0.091));
    if (style === 0 || style === 4) {
      const aw = width - bay - 0.32, ax = -bay / 2;
      b.add(m.fabric, quad([ax - aw / 2, 3.01, 0.03], [ax + aw / 2, 3.01, 0.03],
        [ax + aw / 2, 2.67, 0.82], [ax - aw / 2, 2.67, 0.82]));
      box(m.fabric, aw, 0.13, 0.025, ax, 2.615, 0.82);
      for (const sx of [-1, 1]) b.add(m.metal, between([ax + sx * aw / 2, 2.52, 0.04], [ax + sx * aw / 2, 2.68, 0.8], 0.014));
    }
  }
  for (const sx of [-1, 1]) {
    const lx = sx * (width / 2 - 0.38);
    box(m.metal, 0.1, 0.23, 0.08, lx, 2.65, 0.04);
    b.add(m.metal, between([lx, 2.73, 0.05], [lx, 2.78, 0.3], 0.02));
    box(m.metal, 0.23, 0.075, 0.23, lx, 2.78, 0.3);
    box(m.light, 0.16, 0.025, 0.16, lx, 2.73, 0.3);
  }
  if (style === 2 || style === 3) {
    const ax = width / 2 - 0.8, ay = height - 2.7;
    box(m.stone, 0.74, 0.48, 0.34, ax, ay, 0.23);
    b.add(m.dark, new THREE.CircleGeometry(0.17, 18).translate(ax - 0.1, ay, 0.405));
    b.add(m.metal, new THREE.TorusGeometry(0.17, 0.012, 5, 18).translate(ax - 0.1, ay, 0.413));
    for (let i = -3; i <= 3; i++) box(m.frame, 0.32, 0.012, 0.015, ax - 0.1, ay + i * 0.041, 0.425);
    b.add(m.metal, between([ax + 0.3, ay - 0.15, 0.17], [ax + 0.38, ay - 0.65, 0.06], 0.018));
  }
  return b.world(w, side < 0 ? -2.35 : 13.9, 0, (z0 + z1) / 2, side < 0 ? PI / 2 : -PI / 2);
}

// ================= Cars: smooth shell with genuine wheel cutouts =================
function loft(sections) {
  const positions = [], indices = [], uv = [], ringSize = sections[0].points.length;
  sections.forEach(({ z, points }) => {
    points.forEach(([x, y], j) => { positions.push(x, y, z); uv.push(j / ringSize, z / 2); });
  });
  for (let i = 0; i < sections.length - 1; i++) for (let j = 0; j < ringSize; j++) {
    const a = i * ringSize + j, b = i * ringSize + (j + 1) % ringSize;
    indices.push(a, b, b + ringSize, a, b + ringSize, a + ringSize);
  }
  for (let j = 1; j < ringSize - 1; j++) {
    indices.push(0, j + 1, j);
    const end = (sections.length - 1) * ringSize;
    indices.push(end, end + j, end + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function vehicleMaterials() {
  if (carMaterials) return carMaterials;
  const detailMap = canvasTexture(1024, 256, ctx => {
    ctx.fillStyle = '#17252e'; ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#dbe8e4' : '#9bb6bc'; ctx.fillRect(30 + i * 92, 32, 76, 66);
    }
    ctx.fillStyle = '#f4f4df'; ctx.fillRect(22, 105, 468, 10);
    ctx.fillStyle = '#5d0e17'; ctx.fillRect(512, 0, 512, 128);
    ctx.fillStyle = '#c73936'; ctx.fillRect(531, 25, 474, 24); ctx.fillRect(531, 76, 474, 24);
    for (const x of [0, 512]) {
      ctx.fillStyle = '#e4e1cf'; ctx.fillRect(x, 128, 512, 128);
      ctx.fillStyle = '#284e77'; ctx.fillRect(x + 7, 135, 37, 114);
      ctx.fillStyle = '#252b2e'; ctx.textAlign = 'center'; ctx.font = 'bold 78px monospace';
      ctx.fillText('NX 2047', x + 278, 221);
    }
  });
  carMaterials = {
    glass: mat(0x263c49, 'hazard', { rough: 0.12, metal: 0.48, side: THREE.DoubleSide }),
    black: mat(0x161b1d, 'hazard', { rough: 0.83 }),
    chrome: mat(0xaeb8bb, 'hazard', { rough: 0.28, metal: 0.85 }),
    detail: mat(0xffffff, 'hazard', { map: detailMap, rough: 0.34, metal: 0.18 }),
    tyre: mat(0x1c2022, 'hazard', { rough: 0.96 })
  };
  return carMaterials;
}

export function makeCar(paint) {
  const root = new THREE.Group(), b = new Batch(), m = vehicleMaterials();
  const body = mat(paint, 'hazard', { rough: 0.22, metal: 0.57 });
  const stations = [-2.12, -2.05, -1.9, -1.73, -1.71, -1.66, -1.57, -1.45, -1.32,
    -1.19, -1.07, -0.98, -0.93, -0.91, -0.65, 0, 0.65, 0.91, 0.93,
    0.98, 1.07, 1.19, 1.32, 1.45, 1.57, 1.66, 1.71, 1.73, 1.9, 2.05, 2.12];
  b.add(body, loft(stations.map(z => {
    const end = Math.max(0, (Math.abs(z) - 1.7) / 0.42);
    const width = 0.82 - end * 0.15, top = 0.94 - end * 0.2;
    let bottom = 0.26;
    for (const wheelZ of [-1.32, 1.32]) {
      const d = Math.abs(z - wheelZ) / 0.39;
      if (d < 1) bottom = Math.max(bottom, 0.26 + 0.43 * Math.sqrt(1 - d * d));
    }
    return { z, points: [[-width * 0.95, bottom], [width * 0.95, bottom],
      [width, bottom + (top - bottom) * 0.4], [width, top - 0.09],
      [width * 0.87, top], [0, top + 0.018], [-width * 0.87, top], [-width, top - 0.09],
      [-width, bottom + (top - bottom) * 0.4]] };
  })));
  b.add(body, loft([-0.54, -0.42, 0.1, 0.65, 0.79].map(z => {
    const edge = z < -0.5 || z > 0.7 ? 1.397 : 1.415;
    return { z, points: [[-0.6, edge - 0.025], [0.6, edge - 0.025], [0.62, edge],
      [0.49, edge + 0.027], [0, edge + 0.045], [-0.49, edge + 0.027], [-0.62, edge]] };
  })));

  function windscreen(front) {
    const bottomZ = front ? -1.13 : 1.35, roofZ = front ? -0.52 : 0.77;
    for (let i = 0; i < 12; i++) {
      const a = i / 6 - 1, c = (i + 1) / 6 - 1;
      const point = (s, upper) => [s * (upper ? 0.6 : 0.74),
        upper ? 1.405 + 0.035 * (1 - s * s) : 0.958 + 0.014 * (1 - s * s),
        (upper ? roofZ : bottomZ) + (front ? -1 : 1) * 0.035 * (1 - s * s)];
      b.add(m.glass, quad(point(a, false), point(a, true), point(c, true), point(c, false)));
    }
  }
  windscreen(true); windscreen(false);
  for (const sx of [-1, 1]) {
    const p = (x, y, z) => [sx * x, y, z];
    b.add(m.glass, quad(p(0.753, 0.963, -1.05), p(0.607, 1.394, -0.49),
      p(0.623, 1.405, 0.02), p(0.773, 0.963, 0.02)));
    b.add(m.glass, quad(p(0.773, 0.963, 0.09), p(0.623, 1.405, 0.09),
      p(0.608, 1.391, 0.73), p(0.749, 0.963, 1.25)));
    for (const [a, c] of [[p(0.75, 0.951, -1.13), p(0.6, 1.405, -0.52)],
      [p(0.6, 1.405, 0.77), p(0.75, 0.95, 1.35)]]) b.add(body, between(a, c, 0.027, 0.023));
    b.add(m.black, between(p(0.777, 0.952, 0.055), p(0.627, 1.414, 0.055), 0.028));
    b.add(m.chrome, path([p(0.758, 0.948, -1.1), p(0.785, 0.947, 0.1), p(0.755, 0.948, 1.3)], 0.008));
    b.add(body, ellipsoid(sx * 0.844, 1.005, -0.86, 0.046, 0.045, 0.1));
    b.add(m.black, between(p(0.746, 0.97, -0.84), p(0.84, 0.995, -0.86), 0.018));
    b.add(m.glass, quad(p(0.889, 0.982, -0.927), p(0.889, 1.027, -0.927),
      p(0.889, 1.027, -0.8), p(0.889, 0.982, -0.8)));
    for (const z of [-0.22, 0.94]) b.box(m.chrome, 0.022, 0.024, 0.14, sx * 0.823, 0.829, z);
    for (const z of [-0.06, 1.06]) b.add(m.black, path([p(0.82, 0.921, z),
      p(0.826, 0.7, z + 0.015), p(0.797, 0.345, Math.min(z, 0.84))], 0.004, 10, 4));
    b.add(m.black, path([p(0.796, 0.34, -0.87), p(0.807, 0.32, 0), p(0.796, 0.34, 0.85)], 0.005, 12, 4));
    for (const wz of [-1.32, 1.32]) {
      const arch = [];
      for (let i = 0; i <= 18; i++) arch.push(p(0.827, 0.26 + 0.43 * Math.sin(i * PI / 18), wz + 0.39 * Math.cos(i * PI / 18)));
      b.add(m.black, path(arch, 0.012, 24, 5));
    }
  }
  for (const sx of [-1, 1]) {
    b.add(m.detail, atlas(new THREE.PlaneGeometry(0.41, 0.13), 0, 2, 2)
      .rotateY(PI).translate(sx * 0.48, 0.732, -2.108));
    b.add(m.detail, atlas(new THREE.PlaneGeometry(0.38, 0.13), 1, 2, 2)
      .translate(sx * 0.48, 0.76, 2.108));
  }
  for (const dir of [-1, 1]) {
    b.box(m.black, 1.19, 0.105, 0.025, 0, 0.387, dir * 2.105);
    b.add(m.detail, atlas(new THREE.PlaneGeometry(0.47, 0.107), 2, 2, 2)
      .rotateY(dir < 0 ? PI : 0).translate(0, 0.545, dir * 2.125));
  }
  for (let i = 0; i < 5; i++) b.box(m.chrome, 0.77, 0.008, 0.018, 0, 0.64 + i * 0.023, -2.112);
  b.add(m.black, between([-0.54, 0.99, -1.125], [0.13, 1.045, -1.015], 0.008, 0.006, 5));
  b.attach(root);

  root.userData.wheels = [];
  for (const x of [-0.775, 0.775]) for (const z of [-1.32, 1.32]) {
    const wheel = new THREE.Group(), wb = new Batch();
    wheel.position.set(x, 0.315, z);
    wb.add(m.tyre, new THREE.TorusGeometry(0.245, 0.07, 10, 28).rotateY(PI / 2));
    wb.add(m.tyre, cylinder(0.215, 0.215, 0.115, 24).rotateZ(PI / 2));
    for (const face of [-1, 1]) {
      wb.add(m.chrome, new THREE.TorusGeometry(0.199, 0.012, 5, 24).rotateY(PI / 2).translate(face * 0.072, 0, 0));
      wb.add(m.chrome, cylinder(0.055, 0.055, 0.015, 12).rotateZ(PI / 2).translate(face * 0.074, 0, 0));
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8;
        wb.add(m.chrome, metricBox(0.016, 0.151, 0.025, face * 0.071, 0.116, 0).rotateX(angle));
      }
    }
    wb.attach(wheel); root.add(wheel); root.userData.wheels.push(wheel);
  }
  return root;
}

// ================= Trees: forked bark geometry and clustered leaf cards =================
function treeMaterials() {
  if (foliage) return foliage;
  const map = canvasTexture(256, 256, ctx => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = '#798260'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(126, 243); ctx.quadraticCurveTo(110, 130, 133, 15); ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? -1 : 1, y = 35 + i * 22;
      ctx.save(); ctx.translate(126 + side * 22, y); ctx.rotate(side * 0.8);
      const gradient = ctx.createLinearGradient(-18, 0, 20, 0);
      gradient.addColorStop(0, '#7d9e57'); gradient.addColorStop(1, '#b6c984');
      ctx.fillStyle = gradient; ctx.beginPath();
      ctx.moveTo(0, -34); ctx.bezierCurveTo(33, -13, 22, 19, 0, 36);
      ctx.bezierCurveTo(-25, 13, -23, -13, 0, -34); ctx.fill();
      ctx.strokeStyle = '#617d44'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, 29); ctx.stroke(); ctx.restore();
    }
  });
  foliage = {
    bark: mat(0x9b8b72, 'neutral', { ...photo('bark_brown_02'), rough: 1 }),
    leaf: mat(0xffffff, 'neutral', { map, alphaTest: 0.48, side: THREE.DoubleSide, vertexColors: true, rough: 1 }),
    metal: mat(0x414741, 'neutral', { rough: 0.88, metal: 0.4 }),
    fallen: mat(0xafa071, 'ground', { map, alphaTest: 0.48, side: THREE.DoubleSide, rough: 1 })
  };
  return foliage;
}

export function tree(w, x, z) {
  const b = new Batch(), m = treeMaterials(), rng = random(seedAt(x, z, 9173));
  const lean = (rng() - 0.5) * 0.2;
  b.add(m.bark, between([0, 0, 0], [lean, 2.65, 0.05], 0.145, 0.093, 12));
  const colors = [0x80905b, 0x73864c, 0x9caa6e, 0x667c46, 0xa4ac78];
  for (let branch = 0; branch < 9; branch++) {
    const angle = branch * 2.39996 + rng() * 0.35;
    const radius = branch === 8 ? 0.15 : 0.65 + rng() * 0.39;
    const center = [Math.cos(angle) * radius, 4.2 + rng() * 0.77, Math.sin(angle) * radius];
    const fork = [center[0] * 0.43, 3.15 + rng() * 0.35, center[2] * 0.43];
    b.add(m.bark, between([lean, 2.25 + rng() * 0.45, 0.05], fork, 0.065, 0.037));
    b.add(m.bark, between(fork, center, 0.037, 0.009));
    for (let twig = 0; twig < 3; twig++) {
      const end = [center[0] + (rng() - 0.5) * 1.1, center[1] + rng() * 0.5, center[2] + (rng() - 0.5) * 1.1];
      b.add(m.bark, between(fork, end, 0.018, 0.004, 6));
    }
    for (let i = 0; i < 112; i++) {
      const azimuth = rng() * TAU, vertical = rng() * 2 - 1, r = Math.cbrt(rng());
      const horizontal = Math.sqrt(1 - vertical * vertical) * r;
      const px = center[0] + Math.cos(azimuth) * horizontal * 0.83;
      const py = center[1] + vertical * r * 0.85;
      const pz = center[2] + Math.sin(azimuth) * horizontal * 0.83;
      const size = 0.3 + rng() * 0.27;
      const card = new THREE.PlaneGeometry(size, size * 1.12)
        .rotateX((rng() - 0.5) * PI).rotateY(rng() * TAU).rotateZ(rng() * TAU)
        .translate(px, py, pz);
      b.add(m.leaf, tint(card, colors[Math.floor(rng() * colors.length)]));
    }
  }
  b.add(m.metal, new THREE.RingGeometry(0.415, 0.47, 32).rotateX(-PI / 2).translate(0, 0.012, 0));
  b.add(m.metal, new THREE.RingGeometry(0.17, 0.21, 24).rotateX(-PI / 2).translate(0, 0.012, 0));
  for (let i = 0; i < 24; i++) b.add(m.metal, metricBox(0.016, 0.012, 0.24, 0, 0.006, 0.31).rotateY(i * TAU / 24));
  return b.world(w, x, 0, z);
}

// ================= Street lighting =================
export function streetLamp(w, x, z) {
  const b = new Batch(), m = commonMaterials();
  b.add(m.metal, cylinder(0.115, 0.087, 0.19, 12).translate(0, 0.095, 0));
  b.add(m.metal, cylinder(0.065, 0.039, 4.44, 12).translate(0, 2.37, 0));
  b.add(m.metal, path([[0, 4.47, 0], [-0.08, 4.66, 0], [-0.3, 4.71, 0], [-0.83, 4.71, 0]], 0.036, 16, 8));
  b.add(m.metal, ellipsoid(-0.91, 4.735, 0, 0.31, 0.065, 0.125, 16));
  b.add(m.light, new THREE.PlaneGeometry(0.44, 0.16).rotateX(PI / 2).translate(-0.94, 4.684, 0));
  b.box(m.metal, 0.068, 0.28, 0.014, 0, 0.65, 0.063);
  return b.world(w, x, 0, z);
}

// ================= Surface wear, paving and small street details =================
function detailMaterials() {
  if (streetMaterials) return streetMaterials;
  const wear = canvasTexture(128, 128, ctx => {
    const rng = random(5821);
    const gradient = ctx.createRadialGradient(64, 64, 5, 64, 64, 63);
    gradient.addColorStop(0, 'rgba(60,48,34,0.22)');
    gradient.addColorStop(1, 'rgba(60,48,34,0)');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 85; i++) {
      ctx.fillStyle = `rgba(44,38,27,${0.04 + rng() * 0.13})`;
      ctx.beginPath(); ctx.ellipse(22 + rng() * 84, 22 + rng() * 84, 1 + rng() * 8, 1 + rng() * 4, rng() * PI, 0, TAU); ctx.fill();
    }
  });
  const paintMap = canvasTexture(128, 256, ctx => {
    const rng = random(7619);
    ctx.fillStyle = '#d8d4bc'; ctx.fillRect(0, 0, 128, 256);
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.25 + rng() * 0.75})`;
      ctx.fillRect(rng() * 128, rng() * 256, 1 + rng() * 6, 1 + rng() * 10);
    }
    for (const x of [0, 121]) ctx.clearRect(x, 0, 7, 256);
  });
  streetMaterials = {
    paving: mat(0xd1cec4, 'ground', { ...photo('concrete_pavement'), rough: 1 }),
    asphalt: mat(0x989b9c, 'ground', { ...photo('asphalt_02'), rough: 0.97 }),
    curb: mat(0xbcb9ac, 'ground', { ...photo('concrete_pavement'), rough: 1 }),
    iron: mat(0x444946, 'neutral', { rough: 0.84, metal: 0.4 }),
    seam: mat(0x62645d, 'ground', { rough: 1 }),
    stain: mat(0xffffff, 'ground', { map: wear, transparent: true, depthWrite: false, rough: 1 }),
    marking: mat(0xffffff, 'ground', { map: paintMap, alphaTest: 0.45, rough: 1 }),
    litter: mat(0xffffff, 'neutral', { vertexColors: true, side: THREE.DoubleSide, rough: 1 }),
    cable: mat(0x272d2c, 'neutral', { rough: 0.8 }),
    bird: mat(0x555c5d, 'neutral', { rough: 1 })
  };
  return streetMaterials;
}

export function streetDetails(w) {
  const b = new Batch(), m = detailMaterials(), rng = random(226741), leaves = treeMaterials();
  const clearCrossing = (z, half = 0) => z - half > -40 || z + half < -44;
  function ground(material, width, depth, x, y, z, angle = 0, metric = false) {
    const g = new THREE.PlaneGeometry(width, depth);
    if (metric) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width / 2, uv.getY(i) * depth / 2);
    }
    return b.add(material, g.rotateX(-PI / 2).rotateY(angle).translate(x, y, z));
  }

  for (const [near, far] of [[8, -40], [-44, -60]]) {
    const depth = near - far, z = (near + far) / 2;
    ground(m.asphalt, 6.7, depth, 5.7, -0.086, z, 0, true);
    ground(m.paving, 4.7, depth, 0, 0.002, z, 0, true);
    ground(m.paving, 4.85, depth, 11.475, 0.002, z, 0, true);
    for (let end = near; end > far; end -= 0.92) {
      const length = Math.min(0.92, end - far), center = end - length / 2;
      for (const x of [2.35, 9.05]) {
        b.box(m.curb, 0.16, 0.14, Math.max(0.02, length - 0.012), x, -0.028, center);
        ground(m.seam, 0.157, 0.009, x, 0.043, end - 0.005);
      }
    }
  }
  for (let z = 7; z > -60; z -= 4) if (clearCrossing(z, 1.2)) ground(m.marking, 0.14, 1.9, 5.7, -0.083, z);
  for (let i = 0; i < 14; i++) {
    const z = 5 - i * 4.6;
    if (!clearCrossing(z, 0.4)) continue;
    for (const x of [2.65, 8.75]) {
      ground(m.iron, 0.32, 0.5, x, -0.081, z);
      for (let slot = 0; slot < 7; slot++) ground(m.seam, 0.25, 0.026, x, -0.079, z - 0.2 + slot * 0.066);
    }
  }
  for (const [x, z] of [[4.2, -4], [7.2, -26], [4.5, -51], [-1.2, -7], [10.8, -34]]) {
    const y = x > 2.35 && x < 9.05 ? -0.08 : 0.008;
    b.add(m.iron, new THREE.CircleGeometry(0.32, 32).rotateX(-PI / 2).translate(x, y, z));
    b.add(m.seam, new THREE.RingGeometry(0.32, 0.345, 32).rotateX(-PI / 2).translate(x, y + 0.001, z));
    for (let row = -3; row <= 3; row++) for (let col = -3; col <= 3; col++) {
      if (row * row + col * col > 12) continue;
      b.box(m.seam, 0.033, 0.002, 0.013, x + col * 0.077, y + 0.002, z + row * 0.077);
    }
  }
  for (let i = 0; i < 90; i++) {
    const z = 7 - rng() * 66, left = rng() < 0.6;
    const x = left ? -2.1 + rng() * 4.15 : 9.35 + rng() * 4.25;
    if (!clearCrossing(z, 0.8)) continue;
    if (i % 8 === 0) {
      const width = 0.35 + rng() * 0.65, depth = 0.3 + rng() * 0.6;
      ground(m.seam, width + 0.018, depth + 0.018, x, 0.004, z);
      ground(m.curb, width, depth, x, 0.005, z, 0, true);
    }
    ground(m.stain, 0.3 + rng() * 1.1, 0.3 + rng() * 1.2, x, 0.007, z, rng() * TAU);
    if (i % 5 === 0) {
      const g = new THREE.PlaneGeometry(0.045 + rng() * 0.05, 0.07 + rng() * 0.06);
      g.rotateX(-PI / 2 + 0.1).rotateY(rng() * TAU).translate(x, 0.016, z);
      b.add(m.litter, tint(g, i % 2 ? 0xc6b89a : 0xd7d4c7));
    }
    for (let j = 0; j < 3; j++) {
      const lx = left ? 2.12 - rng() * 0.4 : 9.25 + rng() * 0.4;
      ground(leaves.fallen, 0.075, 0.105, lx, 0.009, z + (rng() - 0.5) * 0.25, rng() * TAU);
    }
  }
  const signage = commonMaterials().sign;
  for (const [side, z, index] of [[-1, -9, 1], [-1, -30, 0], [1, -18, 2], [1, -52, 3]]) {
    b.add(signage, atlas(new THREE.PlaneGeometry(0.62, 0.3), index, 1, 4)
      .rotateY(side < 0 ? PI / 2 : -PI / 2)
      .translate(side < 0 ? -2.338 : 13.888, 1.88, z));
  }
  for (const z of [-6, -28, -54]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.3, 7.7, z), new THREE.Vector3(2.5, 6.95, z + 0.35),
      new THREE.Vector3(8.6, 6.9, z + 0.6), new THREE.Vector3(13.85, 7.6, z + 0.8)
    ]);
    b.add(m.cable, new THREE.TubeGeometry(curve, 32, 0.012, 5, false));
    for (let i = 0; i < 3; i++) {
      const p = curve.getPoint(0.28 + i * 0.055);
      b.add(m.bird, ellipsoid(p.x, p.y + 0.13, p.z, 0.065, 0.095, 0.12, 8));
      b.add(m.bird, ellipsoid(p.x, p.y + 0.23, p.z - 0.055, 0.047, 0.05, 0.048, 8));
      b.add(m.bird, between([p.x, p.y + 0.12, p.z + 0.06], [p.x, p.y + 0.075, p.z + 0.23], 0.036, 0.005, 5));
      for (const dx of [-0.026, 0.026]) b.add(m.bird, between([p.x + dx, p.y, p.z], [p.x + dx, p.y + 0.08, p.z], 0.006, 0.006, 4));
    }
  }
  return b.world(w);
}