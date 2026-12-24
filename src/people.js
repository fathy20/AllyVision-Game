// Adam and the other people. The headset lives in device.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './perception.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- Head: one sculpted surface. az = 0 is the face (-z), el = 0 the eye line ----------
const BUMPS = [ // az, el, width, height, amount; mirrored when az > 0
  [0, -0.19, 0.1, 0.1, 0.021], [0, 0.0, 0.075, 0.17, 0.0125], [0.13, -0.225, 0.055, 0.05, 0.006],
  [0.36, 0.07, 0.17, 0.1, -0.0095], [0.36, 0.055, 0.1, 0.055, 0.0062], [0.34, 0.235, 0.22, 0.06, 0.0048],
  [0.66, -0.13, 0.2, 0.15, 0.0055], [0, -0.44, 0.19, 0.036, 0.0052], [0, -0.53, 0.16, 0.036, 0.0052], [0, -0.62, 0.2, 0.05, -0.003],
  [0, -0.8, 0.24, 0.13, 0.0085], [0.75, -0.6, 0.22, 0.2, -0.004],
];
function headRadius(az, el) {
  const cy = Math.sin(el), ch = Math.cos(el), x = Math.sin(az) * ch, z = Math.cos(az) * ch, low = smooth(0.05, -1.0, el);
  const ax = 0.094 * (1 - 0.24 * low), ay = 0.122, az2 = (z > 0 ? 0.1 : 0.112) * (1 - 0.1 * low * (z > 0 ? 0 : 1));
  let r = 1 / Math.sqrt((x / ax) ** 2 + (cy / ay) ** 2 + (z / az2) ** 2);
  for (const [a, e, w, h, k] of BUMPS) for (const s of a ? [1, -1] : [1]) r += k * Math.exp(-(((az - a * s) / w) ** 2) - ((el - e) / h) ** 2);
  return r;
}
const onHead = (az, el, lift = 0) => { const r = headRadius(az, el) + lift, c = Math.cos(el); return V(Math.sin(az) * c * r, Math.sin(el) * r, -Math.cos(az) * c * r); };
function headSurface(w, h, each) {
  const g = new THREE.SphereGeometry(1, w, h), p = g.attributes.position, col = new Float32Array(p.count * 3), v = V(0, 0, 0), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const el = Math.asin(Math.max(-1, Math.min(1, v.y))), az = Math.atan2(v.x, -v.z), lift = each(az, el, c), q = onHead(az, el, lift);
    p.setXYZ(i, q.x, q.y, q.z); c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const line = (pts, r, m) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r, 7), m);

function makeHead(k, skinC, hairC, detail, bun) {
  const g = new THREE.Group(), skin = new THREE.Color(skinC), lip = new THREE.Color(skinC).lerp(new THREE.Color(0x9c4a45), 0.5), shade = new THREE.Color(skinC).multiplyScalar(0.72), hair = new THREE.Color(hairC);
  const face = headSurface(detail ? 128 : 56, detail ? 96 : 42, (az, el, c) => {
    const a = Math.abs(az); c.copy(skin);
    c.lerp(shade, 0.5 * Math.exp(-(((a - 0.36) / 0.17) ** 2) - ((el - 0.09) / 0.09) ** 2)); c.lerp(lip, 0.85 * Math.exp(-((a / 0.2) ** 2) - ((el + 0.485) / 0.075) ** 2));
    if (!bun) c.lerp(hair, 0.24 * smooth(-0.28, -0.5, el) * smooth(1.5, 0.9, a)); // stubble
    return 0;
  });
  const scalp = headSurface(detail ? 112 : 48, detail ? 80 : 36, (az, el, c) => {
    const a = Math.abs(az), edge = 0.66 + 0.13 * Math.exp(-(((a - 0.55) / 0.2) ** 2)) - 0.98 * smooth(0.85, 1.42, a) - (bun ? 0.5 : 0.22) * smooth(1.6, 2.4, a), m = smooth(edge - 0.05, edge + 0.15, el);
    const tuft = Math.sin(az * 9 + Math.sin(el * 6) * 2.1) * 0.5 + Math.sin(az * 17 - el * 11) * 0.3 + (Math.random() - 0.5) * 0.7; c.copy(hair).multiplyScalar(0.92 + tuft * 0.09).multiplyScalar(0.72 + 0.28 * m);
    return -0.012 + m * (0.0195 + tuft * 0.0011 + 0.005 * smooth(0.6, 1.3, el));
  });
  const mSkin = mat(0xffffff, k, { rough: 0.62, vertexColors: true }), mHair = mat(hairC, k, { rough: 0.95 });
  g.add(mesh(face, mSkin), mesh(scalp, mat(0xffffff, k, { rough: 0.9, vertexColors: true })));
  const flat = mat(skinC, k, { rough: 0.62 }), dark = mat(0x3a2622, k);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.TorusGeometry(0.018, 0.0062, 10, 24), flat, s * 0.0965, -0.006, 0.012), lobe = mesh(new THREE.SphereGeometry(0.0165, 16, 12), mat(shade.getHex(), k, { rough: 0.7 }), s * 0.0945, -0.008, 0.012);
    ear.rotation.y = s * 1.25; ear.scale.set(0.82, 1.35, 1); lobe.scale.set(0.42, 1.3, 0.85); g.add(ear, lobe);
    if (!detail) continue;
    g.add(line([0.16, 0.27, 0.4, 0.53].map((a, i) => onHead(a * s, [0.2, 0.245, 0.25, 0.19][i], 0.0012)), 0.0036, mHair));
    g.add(line([0.23, 0.31, 0.41, 0.5].map((a, i) => onHead(a * s, [0.03, 0.008, 0.008, 0.035][i], 0.0004)), 0.0014, dark)); // closed eyes
  }
  if (detail) g.add(line([-0.19, -0.09, 0, 0.09, 0.19].map((a, i) => onHead(a, [-0.478, -0.487, -0.483, -0.487, -0.478][i], -0.0004)), 0.0014, dark));
  if (bun) g.add(mesh(new THREE.SphereGeometry(0.046, 20, 16), mHair, 0, 0.055, 0.118));
  return g;
}

// ---------- Body ----------
/** Turned profile [radius, height] smoothed; `gap` leaves the front open like an unbuttoned jacket. */
function turned(points, m, gap = 0, depth = 0.7) {
  const c = new THREE.CatmullRomCurve3(points.map(([r, y]) => V(r, y, 0))).getPoints(40).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  const o = mesh(new THREE.LatheGeometry(c, 56, Math.PI + gap, Math.PI * 2 - gap * 2), m); o.scale.set(1.1, 1, depth); return o;
}
/** Lapel: a strip folded back along the open edge, lying on the jacket. */
function lapel(profile, side, m) {
  const pos = [], idx = [], N = 28, at = (y) => { for (let i = 1; i < profile.length; i++) if (y <= profile[i][1]) { const [r0, y0] = profile[i - 1], [r1, y1] = profile[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return profile.at(-1)[0]; };
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = 1.47 - t * 0.36, notch = t < 0.24 ? 0.62 + t * 0.7 : 1, w = 0.46 * notch * Math.pow(1 - t, 0.62) + 0.02;
    for (const [j, lift] of [[0, 0.004], [0.5, 0.013], [1, 0.006]]) { const az = 0.33 + w * j, r = at(y) + lift; pos.push(Math.sin(az) * r * 1.1 * side, y, -Math.cos(az) * r * 0.7); }
    if (i) for (const j of [0, 1]) { const a = (i - 1) * 3 + j, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, m);
}
function makeHand(side, m) {
  const h = new THREE.Group(), palm = mesh(new RoundedBoxGeometry(0.03, 0.078, 0.07, 5, 0.014), m, 0, -0.032, 0); h.add(palm);
  for (let i = 0; i < 4; i++) {
    const a = new THREE.Group(); a.position.set(0, -0.066, -0.026 + i * 0.0172); a.rotation.z = -side * 0.35;
    const l = [0.026, 0.03, 0.028, 0.02][i], b = new THREE.Group(); a.add(mesh(new THREE.CapsuleGeometry(0.0085, l, 5, 10), m, 0, -l / 2, 0)); b.position.y = -l - 0.003; b.rotation.z = -side * 0.55; b.add(mesh(new THREE.CapsuleGeometry(0.0078, l * 0.8, 5, 10), m, 0, -l * 0.42, 0)); a.add(b); h.add(a);
  }
  const t = mesh(new THREE.CapsuleGeometry(0.01, 0.034, 5, 10), m, -side * 0.012, -0.038, -0.045); t.rotation.set(0.6, 0, -side * 0.4); h.add(t);
  return h;
}

/** Stands facing -z, feet at y = 0. `open` wears the jacket open over a sweater. */
export function makePerson({ self = false, coat = 0x2b3442, pants = 0x20242c, skin = 0xc98f6b, hair = 0x2a211c, sweater = 0x7d848e, open = false, cane = false, bun = false } = {}) {
  const k = self ? 'self' : 'person', two = { side: THREE.DoubleSide };
  const mCoat = mat(coat, k, { rough: 0.88, ...two }), mPants = mat(pants, k), mSkin = mat(skin, k, { rough: 0.62 }), mShoe = mat(0x15161a, k, { rough: 0.45 }), mSweater = mat(sweater, k, { rough: 1 });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);

  const J = [[0.176, 0.76], [0.171, 0.86], [0.162, 1.0], [0.164, 1.14], [0.176, 1.28], [0.172, 1.37], [0.128, 1.44], [0.074, 1.475]];
  body.add(turned(J, mCoat, open ? 0.33 : 0));
  body.add(turned([[0.078, 1.462], [0.074, 1.488], [0.079, 1.515]], mCoat, open ? 0.5 : 0.16, 0.92));
  if (open) {
    body.add(turned(J.slice(1).map(([r, y]) => [r - 0.012, y]), mSweater), turned([[0.075, 1.45], [0.063, 1.475], [0.06, 1.5], [0.058, 1.528]], mSweater, 0, 0.96));
    body.add(lapel(J, 1, mCoat), lapel(J, -1, mCoat));
  }
  body.add(mesh(new THREE.CylinderGeometry(0.047, 0.054, 0.14, 24), mSkin, 0, 1.5, 0.004));
  const head = new THREE.Group(); head.position.set(0, 1.628, 0); head.add(makeHead(k, skin, hair, self, bun)); body.add(head);

  const limb = (x, y, r1, l1, r2, l2, m) => {
    const a = new THREE.Group(), b = new THREE.Group(); a.position.set(x, y, 0); b.position.y = -(l1 + r1 * 1.2);
    a.add(mesh(new THREE.CapsuleGeometry(r1, l1, 8, 20), m, 0, -(l1 / 2 + r1 * 0.6), 0), b); b.add(mesh(new THREE.CapsuleGeometry(r2, l2, 8, 20), m, 0, -(l2 / 2 + r2 * 0.4), 0));
    body.add(a); return { a, b };
  };
  const legs = [-1, 1].map((s) => { const l = limb(s * 0.082, 0.93, 0.075, 0.32, 0.06, 0.32, mPants); l.b.add(mesh(new RoundedBoxGeometry(0.094, 0.085, 0.26, 4, 0.036), mShoe, 0, -0.44, -0.045)); return l; });
  const arms = [-1, 1].map((s) => {
    const l = limb(s * 0.186, 1.39, 0.053, 0.22, 0.043, 0.19, mCoat); l.a.add(mesh(new THREE.SphereGeometry(0.064, 24, 18), mCoat, -s * 0.012, -0.006, 0));
    l.b.add(mesh(new THREE.CylinderGeometry(0.045, 0.047, 0.03, 20), mCoat, 0, -0.232, 0)); l.hand = makeHand(s, mSkin); l.hand.position.y = -0.236; l.b.add(l.hand); return l;
  });

  let stick = null;
  if (cane) {
    stick = new THREE.Group(); const white = mat(0xf4f6f8, k, { rough: 0.35 }), red = mat(0xd1303a, k, { rough: 0.4 }), black = mat(0x16181c, k);
    stick.add(mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.8, 12), white, 0, 0.62, 0), mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.2, 12), red, 0, 0.12, 0), mesh(new THREE.SphereGeometry(0.022, 14, 10), white, 0, 0.012, 0), mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 12), black, 0, 1.1, 0));
    root.add(stick);
  }

  const P = { root, body, head, legs, arms, stick, tip: V(0, 0, 0), phase: 0, amt: 0 }, A = V(0, 0, 0), D = V(0, 0, 0), UP = V(0, 1, 0), DOWN = V(0, -1, 0);

  /** Walking pose. speed is metres per second. */
  P.walk = (dt, speed) => {
    P.phase += dt * (2.2 + speed * 2.4) * (speed > 0.05 ? 1 : 0); P.amt += ((speed > 0.05 ? Math.min(1, speed / 2) : 0) - P.amt) * Math.min(1, dt * 9);
    const s = Math.sin(P.phase), c = Math.cos(P.phase), a = P.amt; body.position.y = -0.012 + Math.abs(c) * 0.03 * a; body.rotation.set(-0.04 * a, s * 0.06 * a, 0);
    legs[0].a.rotation.x = s * 0.52 * a; legs[1].a.rotation.x = -s * 0.52 * a; legs[0].b.rotation.x = -Math.max(0, -c) * 0.85 * a - 0.04; legs[1].b.rotation.x = -Math.max(0, c) * 0.85 * a - 0.04;
    arms[0].a.rotation.set(-s * 0.42 * a, 0, -0.09); arms[0].b.rotation.set(0.22 + 0.2 * a, 0, 0); arms[1].a.rotation.set(cane ? 0.36 : s * 0.42 * a, 0, 0.09); arms[1].b.rotation.set(cane ? 0.78 : 0.22 + 0.2 * a, 0, 0);
    if (stick) { const x = Math.sin(P.phase) * 0.42 * a; P.tip.set(x + 0.06, 0.02, -1.12 + Math.abs(x) * 0.18); A.set(0.226, 0.995, -0.36); D.copy(A).sub(P.tip).normalize(); stick.position.copy(P.tip); stick.quaternion.setFromUnitVectors(UP, D); }
  };
  P.sit = (t) => {
    body.position.y = -0.4; body.rotation.set(0.1, 0, 0); for (const l of legs) { l.a.rotation.x = 1.42; l.b.rotation.x = -1.5; }
    arms.forEach((l, i) => { l.a.rotation.set(0.42 + Math.sin(t * 2 + i) * 0.02, i ? -0.25 : 0.25, 0); l.b.rotation.set(1.0, 0, 0); }); if (stick) stick.visible = false;
  };
  /** Two-bone reach: puts hand i (0 left, 1 right) at t, a point in body space. */
  const E = V(0, 0, 0), N = V(0, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), L1 = 0.22 + 0.053 * 1.2, L2 = 0.27;
  P.handTo = (i, t) => {
    const l = arms[i], o = l.a.position; D.copy(t).sub(o); const d = Math.min(D.length(), L1 + L2 - 0.004), x = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)); D.normalize();
    N.set(i ? 0.6 : -0.6, -1, 0.2); N.addScaledVector(D, -N.dot(D)).normalize(); E.copy(o).addScaledVector(D, x).addScaledVector(N, h);
    qa.setFromUnitVectors(DOWN, A.copy(E).sub(o).normalize()); A.copy(o).addScaledVector(D, d).sub(E).normalize(); qb.setFromUnitVectors(DOWN, A); l.a.quaternion.copy(qa); l.b.quaternion.copy(qa.invert().multiply(qb));
  };
  P.walk(0, 0);
  return P;
}
