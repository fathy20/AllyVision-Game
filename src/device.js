// AllyVision: seven independently explodable assemblies, front facing -Z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mat } from './perception.js';

let serial = 0;
const TAU = Math.PI * 2;
const clamp = (v) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;

// ================= Geometry helpers =================
function outline(w, h, exponent = 4, count = 96) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = i / count * TAU, c = Math.cos(a), s = Math.sin(a);
    points.push(new THREE.Vector2(
      Math.sign(c) * Math.abs(c) ** (2 / exponent) * w / 2,
      Math.sign(s) * Math.abs(s) ** (2 / exponent) * h / 2
    ));
  }
  return points;
}

function shape(w, h, exponent = 4) {
  return new THREE.Shape(outline(w, h, exponent));
}

function hole(target, x, y, rx, ry = rx, count = 20) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = -i / count * TAU;
    points.push(new THREE.Vector2(x + Math.cos(a) * rx, y + Math.sin(a) * ry));
  }
  target.holes.push(new THREE.Path(points));
}

function extrude(s, depth, bevel = 0, bevelSegments = 3) {
  return new THREE.ExtrudeGeometry(s, {
    depth, steps: 1, curveSegments: 16, bevelEnabled: bevel > 0,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments
  });
}

/** Splits long triangles first, so flat extrusions follow the curve they are bent along. */
function bendSmooth(g, edge, fn) {
  return toCreasedNormals(deform(new TessellateModifier(edge, 7).modify(g.index ? g.toNonIndexed() : g), fn), 0.62);
}

function deform(g, fn) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = fn(p.getX(i), p.getY(i), p.getZ(i));
    p.setXYZ(i, v[0], v[1], v[2]);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function faceGeometry(s, depth, z, bevel = 0) {
  return bendSmooth(extrude(s, depth, bevel), 0.013, (x, y, d) => [x, y, z + d + 2.4 * x * x + 2 * y * y]);
}

function wrap(g, rx, rz, radius = 0.125) {
  return bendSmooth(g, 0.024, (u, y, d) => {
    const a = u / radius;
    return [(rx + d) * Math.sin(a), y, -(rz + d) * Math.cos(a)];
  });
}

function box(w, h, d, radius = 0.001) {
  return new RoundedBoxGeometry(w, h, d, 2, radius);
}

function surface(nu, nv, fn) {
  const positions = [], uv = [], indices = [];
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= nv; j++) {
      positions.push(...fn(i / nu, j / nv));
      uv.push(i / nu, j / nv);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function weaveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alternate = ((x + y) / 4) % 2;
      ctx.fillStyle = alternate ? '#a3a3a3' : '#656565';
      ctx.fillRect(x, y, alternate ? 3 : 2, alternate ? 2 : 3);
      ctx.fillStyle = '#b2b2b2';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 2);
  return texture;
}

// ================= Assembly =================
export function makeDevice() {
  const id = `allyvision-${serial++}`, group = new THREE.Group(), parts = [];
  group.name = 'AllyVision';
  const material = (color, options = {}) => mat(color, 'self', options);
  const black = material(0x111318, { rough: 0.23, metal: 0.38 });
  const rubber = material(0x17191c, { rough: 0.86 });
  const frame = material(0x24292d, { rough: 0.48, metal: 0.25 });
  const silver = material(0xaeb8c2, { rough: 0.32, metal: 0.94 });
  const gold = material(0xc69b50, { rough: 0.37, metal: 0.85 });
  const copper = material(0xc6a25e, { rough: 0.46, metal: 0.75 });
  const board = material(0x103e30, { rough: 0.6 });
  const glass = material(0x111426, { rough: 0.075, metal: 0.48 });
  const violet = material(0x463772, { rough: 0.18, metal: 0.65 });
  const fabric = material(0x73777c, { rough: 1, map: weaveTexture(), side: THREE.DoubleSide });
  const iris = material(0x192946, { name: `${id}-iris`, rough: 0.17, metal: 0.45, emissive: 0x187bff, emissiveIntensity: 0 });
  const status = material(0x173749, { name: `${id}-status`, rough: 0.3, emissive: 0x38bdff, emissiveIntensity: 0 });
  const highlight = material(0xb7d9ed, { rough: 0.08, emissive: 0x689cbf, emissiveIntensity: 0.35 });
  const add = (en, ar, z) => {
    const obj = new THREE.Group();
    obj.name = en;
    group.add(obj);
    parts.push({ obj, off: new THREE.Vector3(0, 0, z), en, ar });
    return obj;
  };
  const put = (parent, geometry, m, x = 0, y = 0, z = 0) => {
    const obj = new THREE.Mesh(geometry, m);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  };
  const batch = (parent, geometries, m) => {
    const normalized = geometries.map(g => g.index ? g.toNonIndexed() : g);
    const merged = mergeGeometries(normalized, false);
    for (const g of new Set([...geometries, ...normalized])) g.dispose();
    return put(parent, merged, m);
  };

  // ================= 1. Sculpted face and optical recess =================
  const lens = add('Lens Module', 'وحدة العدسات', -0.56);
  put(lens, faceGeometry(shape(0.230, 0.077), 0.019, -0.165, 0.003), black);
  put(lens, faceGeometry(shape(0.232, 0.080), 0.0015, -0.168, 0.0007), silver);
  // Glossy fascia: a smooth ring from the camera opening to the bezel, swelling slightly in between
  const outer0 = outline(0.2305, 0.0785), inner0 = outline(0.143, 0.041, 2.8);
  put(lens, surface(96, 14, (u, v) => {
    const i = Math.round(u * 96) % 96, x = THREE.MathUtils.lerp(inner0[i].x, outer0[i].x, v), y = THREE.MathUtils.lerp(inner0[i].y - 0.004, outer0[i].y, v);
    return [x, y, -0.1702 + 2.4 * x * x + 2 * y * y - 0.0026 * Math.sin(v * Math.PI) - 0.0012 * (1 - v)];
  }), black);
  const pocket = shape(0.143, 0.041, 2.8);
  put(lens, faceGeometry(pocket, 0.0007, -0.1695), rubber, 0, -0.004);
  const lip = shape(0.148, 0.046, 2.8);
  lip.holes.push(new THREE.Path(outline(0.139, 0.037, 2.8).reverse()));
  put(lens, faceGeometry(lip, 0.0014, -0.174, 0.0005), frame, 0, -0.004);
  for (const x of [-0.045, 0.045]) {
    const camera = new THREE.Group();
    camera.position.set(x, -0.004, -0.173 + 2.4 * x * x);
    camera.rotation.y = -Math.atan(4.8 * x);
    lens.add(camera);
    put(camera, new THREE.CylinderGeometry(0.016, 0.016, 0.006, 48).rotateX(Math.PI / 2), rubber);
    put(camera, new THREE.TorusGeometry(0.0138, 0.00075, 8, 48), silver, 0, 0, -0.0034);
    put(camera, new THREE.TorusGeometry(0.0117, 0.0013, 10, 48), black, 0, 0, -0.004);
    put(camera, new THREE.SphereGeometry(0.011, 36, 20).scale(1, 1, 0.32), glass, 0, 0, -0.004);
    put(camera, new THREE.TorusGeometry(0.0069, 0.0012, 10, 40), violet, 0, 0, -0.007);
    put(camera, new THREE.TorusGeometry(0.0049, 0.0011, 10, 40), iris, 0, 0, -0.0077);
    put(camera, new THREE.SphereGeometry(0.0038, 24, 12).scale(1, 1, 0.3), glass, 0, 0, -0.0078);
    put(camera, new THREE.SphereGeometry(0.0014, 12, 8).scale(1, 0.65, 0.25), highlight, -0.003, 0.004, -0.008);
  }
  put(lens, new THREE.SphereGeometry(0.0115, 32, 20).scale(1, 1, 0.36), rubber, 0, -0.004, -0.171);
  put(lens, faceGeometry(shape(0.022, 0.0013, 3), 0.0004, -0.172), status, 0, -0.029);
  const ventHoles = [];
  for (const x of [-0.066, 0.066]) {
    put(lens, box(0.058, 0.006, 0.015, 0.0025), rubber, x, 0.039, -0.139);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 14; c++) {
      ventHoles.push(new THREE.TorusGeometry(0.00105, 0.00028, 4, 8)
        .rotateX(Math.PI / 2).translate(x + (c - 6.5) * 0.0037, 0.0421, -0.139 + (r - 1) * 0.0038));
    }
  }
  batch(lens, ventHoles, frame);

  // ================= 2. Perforated curved gold plate and driven pins =================
  const matrix = add('Gold-Plate Haptic Matrix', 'مصفوفة اللمس المطلية بالذهب', -0.36);
  const plate = shape(0.195, 0.055, 5);
  const bases = new Float32Array(72 * 16), directions = new Float32Array(72 * 3);
  const pinMaterial = material(0xffffff, { name: `${id}-pins`, rough: 0.35, metal: 0.7, emissive: 0x492200, emissiveIntensity: 0.3 });
  const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.00132, 0.00132, 0.004, 12).rotateX(Math.PI / 2), pinMaterial, 72);
  const transform = new THREE.Matrix4(), rotation = new THREE.Quaternion();
  const position = new THREE.Vector3(), inward = new THREE.Vector3(), axis = new THREE.Vector3(0, 0, 1);
  const scale = new THREE.Vector3(1, 1, 1), color = new THREE.Color();
  for (let i = 0; i < 72; i++) {
    const col = i % 12, row = Math.floor(i / 12);
    const a = (col / 11 - 0.5) * 1.42, y = 0.021 - row * 0.0084;
    hole(plate, a * 0.125, y, 0.0019, 0.0019, 8);
    inward.set(-Math.sin(a) / 0.118, 0, Math.cos(a) / 0.135).normalize();
    position.set(0.118 * Math.sin(a), y, -0.135 * Math.cos(a)).addScaledVector(inward, 0.001);
    rotation.setFromUnitVectors(axis, inward);
    transform.compose(position, rotation, scale).toArray(bases, i * 16);
    inward.toArray(directions, i * 3);
    pins.setMatrixAt(i, transform);
    pins.setColorAt(i, color.setRGB(0.38, 0.23, 0.075));
  }
  put(matrix, wrap(extrude(plate, 0.0015, 0.00025, 1), 0.118, 0.135), gold);
  const plateRim = shape(0.201, 0.061, 5);
  plateRim.holes.push(new THREE.Path(outline(0.195, 0.055, 5).reverse()));
  put(matrix, wrap(extrude(plateRim, 0.002, 0.0003), 0.118, 0.135), frame);
  pins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pins.instanceColor.setUsage(THREE.DynamicDrawUsage);
  pins.castShadow = pins.receiveShadow = true;
  pins.frustumCulled = false;
  matrix.add(pins);
  // Light spilling out of each raised pin's hole, so the shape also reads from the front
  const glow = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0027, 12).rotateY(Math.PI), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 72);
  for (let i = 0; i < 72; i++) {
    transform.fromArray(bases, i * 16);
    for (let n = 0; n < 3; n++) transform.elements[12 + n] -= directions[i * 3 + n] * 0.0045;
    glow.setMatrixAt(i, transform);
    glow.setColorAt(i, color.setRGB(0, 0, 0));
  }
  glow.instanceColor.setUsage(THREE.DynamicDrawUsage);
  glow.frustumCulled = false;
  matrix.add(glow);

  // ================= 3. Populated PCB, routed traces and flexible cable =================
  const circuitry = add('Circuitry', 'الدوائر الإلكترونية', -0.18);
  put(circuitry, wrap(extrude(shape(0.172, 0.047), 0.0016), 0.121, 0.143), board);
  const chips = [], contacts = [], traces = [], components = [];
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) * 0.022, y = i % 2 ? 0.006 : -0.004;
    chips.push(wrap(new THREE.BoxGeometry(i === 3 ? 0.022 : 0.013, 0.015, 0.003).translate(u, y, 0.003), 0.121, 0.143));
    for (let p = 0; p < 6; p++) {
      for (const side of [-1, 1]) contacts.push(wrap(new THREE.BoxGeometry(0.001, 0.0025, 0.0005)
        .translate(u + (p - 2.5) * 0.0018, y + side * 0.0085, 0.002), 0.121, 0.143));
      traces.push(wrap(new THREE.BoxGeometry(0.015, 0.00035, 0.0002, 6, 1, 1)
        .translate(u, -0.019 + p * 0.001, 0.0018), 0.121, 0.143));
    }
    components.push(wrap(new THREE.BoxGeometry(0.003, 0.002, 0.0013).translate(u, 0.019, 0.002), 0.121, 0.143));
  }
  batch(circuitry, chips, rubber);
  batch(circuitry, contacts, silver);
  batch(circuitry, traces, copper);
  batch(circuitry, components, gold);
  put(circuitry, box(0.023, 0.005, 0.005), frame, 0, 0.023, -0.146);
  const ribbon = new THREE.Shape();
  ribbon.moveTo(-0.010, 0); ribbon.lineTo(0.010, 0);
  ribbon.lineTo(0.010, 0.026); ribbon.lineTo(-0.010, 0.026); ribbon.closePath();
  const flex = g => deform(g, (x, y, z) => [x, 0.024 + y * 0.42, -0.145 + Math.sin(y / 0.026 * Math.PI) * 0.006 + z]);
  put(circuitry, flex(extrude(ribbon, 0.0004)), copper);
  const flexLines = [];
  for (let i = 0; i < 9; i++) flexLines.push(flex(new THREE.BoxGeometry(0.00035, 0.025, 0.00015, 1, 20, 1).translate((i - 4) * 0.002, 0.013, -0.00015)));
  batch(circuitry, flexLines, gold);

  // ================= 4. Structural rails and strengthening ribs =================
  const inner = add('Inner Support Frame', 'الإطار الداخلي', -0.01), ribs = [];
  for (const y of [-0.030, 0.030]) {
    ribs.push(wrap(new THREE.BoxGeometry(0.231, 0.004, 0.004, 64, 1, 1).translate(0, y, 0), 0.120, 0.138));
  }
  for (const u of [-0.113, -0.083, -0.040, 0.040, 0.083, 0.113]) {
    ribs.push(wrap(box(0.004, 0.061, 0.004).translate(u, 0, 0), 0.120, 0.138));
  }
  batch(inner, ribs, frame);

  // ================= 5. Tapering side arms with genuine oval apertures =================
  const outer = add('Outer Head Frame', 'الإطار الخارجي', 0.19);
  const arms = new THREE.Shape(), start = 0.90, end = TAU - start;
  const halfHeight = a => 0.015 + 0.010 * Math.abs(Math.cos(a / 2));
  for (let i = 0; i <= 80; i++) {
    const a = start + (end - start) * i / 80;
    if (i === 0) arms.moveTo(a * 0.125, halfHeight(a));
    else arms.lineTo(a * 0.125, halfHeight(a));
  }
  for (let i = 80; i >= 0; i--) {
    const a = start + (end - start) * i / 80;
    arms.lineTo(a * 0.125, -halfHeight(a));
  }
  arms.closePath();
  for (let c = 0; c < 34; c++) {
    const a = start + 0.09 + c * (end - start - 0.18) / 33;
    for (let r = -1; r <= 1; r++) hole(arms, a * 0.125 + (r === 0 ? 0.002 : 0), r * 0.009, 0.0037, 0.0032, 10);
  }
  put(outer, wrap(extrude(arms, 0.003, 0.00035, 1), 0.119, 0.134), frame);
  for (const side of [-1, 1]) {
    put(outer, box(0.011, 0.024, 0.029, 0.003), black, side * 0.108, 0, -0.093);
    put(outer, new THREE.CylinderGeometry(0.0034, 0.0034, 0.012, 24).rotateZ(Math.PI / 2), silver, side * 0.110, 0, -0.094);
  }

  // ================= 6. Soft woven brow cushion =================
  const cushion = add('Fabric Head Cushion', 'بطانة قماش للراحة', 0.42);
  put(cushion, surface(128, 20, (u, v) => {
    const a = u * TAU, b = v * TAU, front = (1 + Math.cos(a)) / 2;
    const radial = 0.004 * Math.cos(b), height = 0.016 + 0.009 * front;
    return [(0.117 + radial) * Math.sin(a), 0.026 + height * Math.sin(b), -(0.130 + radial) * Math.cos(a)];
  }), fabric);

  // ================= 7. Flat overhead strap, backing and crown adjuster =================
  const strap = add('Head Strap', 'حزام الرأس', 0.63);
  const strapLayer = (lift, thickness, width) => surface(72, 4, (u, v) => {
    const a = u * Math.PI;
    const edge = Math.round(v * 4) % 4;
    const depth = edge < 2 ? -width / 2 : width / 2;
    const radius = lift + (edge === 1 || edge === 2 ? thickness : 0);
    return [(0.119 + radius) * Math.cos(a), 0.012 + (0.078 + radius) * Math.sin(a), 0.012 + depth];
  });
  put(strap, strapLayer(0, 0.0018, 0.034), rubber);
  put(strap, strapLayer(0.0018, 0.0012, 0.030), frame);
  const buckle = shape(0.048, 0.041, 5);
  buckle.holes.push(new THREE.Path(outline(0.035, 0.027, 4).reverse()));
  put(strap, extrude(buckle, 0.004, 0.001).rotateX(Math.PI / 2), black, 0, 0.1, 0.012);
  put(strap, box(0.006, 0.005, 0.032), frame, 0, 0.098, 0.012);
  const teeth = [];
  for (let i = 0; i < 7; i++) teeth.push(new THREE.BoxGeometry(0.002, 0.0012, 0.008).translate((i - 3) * 0.005, 0.101, 0.028));
  batch(strap, teeth, rubber);

  // ================= Allocation-free animation controls =================
  const setExplode = (k) => {
    k = clamp(k);
    for (const part of parts) part.obj.position.copy(part.off).multiplyScalar(k);
  };
  const setPower = (k) => {
    k = clamp(k);
    iris.emissiveIntensity = k * 3.8;
    status.emissiveIntensity = k * 5;
  };
  const setPins = (values) => {
    for (let i = 0; i < 72; i++) {
      const value = clamp(values[i]), offset = i * 3;
      transform.fromArray(bases, i * 16);
      transform.elements[12] += directions[offset] * value * 0.006;
      transform.elements[13] += directions[offset + 1] * value * 0.006;
      transform.elements[14] += directions[offset + 2] * value * 0.006;
      pins.setMatrixAt(i, transform);
      color.setRGB(0.38 + value * 5.5, 0.23 + value * 2.4, 0.075 + value * 0.3);
      pins.setColorAt(i, color);
      glow.setColorAt(i, color.setRGB(3.2 * value * value, 1.35 * value * value, 0.2 * value * value));
    }
    pins.instanceMatrix.needsUpdate = true;
    pins.instanceColor.needsUpdate = true;
    glow.instanceColor.needsUpdate = true;
  };
  return { group, parts, setExplode, setPower, setPins };
}