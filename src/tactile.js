// Camera -> depth -> tactile: casts 6 x 12 rays from the forehead and raises pins by distance.
export const COLS = 12, ROWS = 6;

/** Distance along a ray to a collider, or Infinity. */
export function hit(c, ox, oy, oz, dx, dy, dz) {
  let t0 = 0, t1 = 60;
  for (const [o, d, a, b] of [[ox, dx, c.x0, c.x1], [oy, dy, c.y0, c.y1], [oz, dz, c.z0, c.z1]]) {
    if (Math.abs(d) < 1e-6) { if (o < a || o > b) return Infinity; continue; }
    let p = (a - o) / d, q = (b - o) / d; if (p > q) [p, q] = [q, p];
    t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return Infinity;
  }
  if (c.shape === 'cone') {
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, h2 = dx * dx + dz * dz, t = ((cx - ox) * dx + (cz - oz) * dz) / h2;
    const y = (oy + dy * t - c.y0) / (c.y1 - c.y0), off = Math.hypot(ox + dx * t - cx, oz + dz * t - cz);
    if (y < 0 || y > 1 || off > ((c.x1 - c.x0) / 2) * (1.05 - y)) return Infinity;
    return t;
  }
  return t0;
}

const bits = (rows) => Float32Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));
/** The three shapes shown in the project deck. */
export const SHAPES = {
  box: bits(['............', '..########..', '..#......#..', '..#......#..', '..########..', '............']),
  cone: bits(['.....##.....', '....#..#....', '...#....#...', '..#......#..', '.##########.', '............']),
  path: bits(['##........##', '##........##', '##........##', '##........##', '##........##', '##........##']),
};

export class Tactile {
  constructor() { this.goal = new Float32Array(72); this.pin = new Float32Array(72); this.near = null; this.clock = 0; }

  /** Refreshes at 10 Hz, the target in the project deck. */
  sense(dt, head, yaw, colliders, range = 6) {
    this.clock -= dt; if (this.clock > 0) return; this.clock = 0.1;
    let best = null, bd = range;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const az = yaw - (c / (COLS - 1) - 0.5) * 1.75, el = 0.3 - (r / (ROWS - 1)) * 0.98;
      const dx = -Math.sin(az) * Math.cos(el), dy = Math.sin(el), dz = -Math.cos(az) * Math.cos(el);
      let d = Infinity, w = null;
      for (const k of colliders) { if (k.unseen || k.off) continue; const t = hit(k, head.x, head.y, head.z, dx, dy, dz); if (t < d) { d = t; w = k; } }
      const flat = d * Math.cos(el);
      this.goal[r * COLS + c] = flat < range ? Math.min(1, 1.25 - flat / range) : 0;
      if (c > 2 && c < 9 && w && flat < bd) { bd = flat; best = w; }
    }
    this.near = best && { c: best, d: bd };
  }
  show(values) { this.goal.set(values); }
  clear() { this.goal.fill(0); this.near = null; }
  step(dt) { const k = Math.min(1, dt * 16); for (let i = 0; i < 72; i++) this.pin[i] += (this.goal[i] - this.pin[i]) * k; }

  draw(cv) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, sx = W / (COLS + 0.6), sy = H / (ROWS + 0.6), R = Math.min(sx, sy) * 0.33;
    x.clearRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = this.pin[r * COLS + c], cx = (c + 0.8) * sx, cy = (r + 0.8) * sy;
      x.beginPath(); x.arc(cx, cy, R * 0.62, 0, 7); x.fillStyle = '#4a3a1c'; x.fill();
      if (v < 0.04) continue;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, R * 2); g.addColorStop(0, `rgba(255,170,40,${v * 0.75})`); g.addColorStop(1, 'rgba(255,150,20,0)');
      x.fillStyle = g; x.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
      x.beginPath(); x.arc(cx, cy, R * (0.62 + v * 0.42), 0, 7); x.fillStyle = `rgb(${190 + 65 * v},${130 + 85 * v},${50 + 90 * v * v})`; x.fill();
    }
  }
}
