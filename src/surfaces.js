// Photo materials (Poly Haven, CC0) and the sky.
import * as THREE from 'three';
import { PICTURES } from './pictures.js';
import LIGHT from '../assets/surfaces/skylight.bin';

const loader = new THREE.TextureLoader(), cache = {};
function load(name, color) {
  if (!PICTURES[name]) return undefined; const t = loader.load(PICTURES[name]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Colour, bump and roughness of a real surface. One UV unit is one tile of about 2 m. */
export function surface(name) {
  const c = (cache[name] ||= { map: load(name, true), normalMap: load(`${name}_n`), roughnessMap: load(`${name}_r`) }); return Object.fromEntries(Object.entries(c).filter(([, v]) => v));
}
export function skyPicture() { const t = load('sky', true); t.mapping = THREE.EquirectangularReflectionMapping; return t; }
/** The light of the whole sky, for reflections and soft daylight. */
export function skyLight() {
  const f = new Float32Array(256 * 128 * 4); for (let i = 0; i < 256 * 128; i++) { const s = 2 ** (LIGHT[i * 4 + 3] - 136); for (let k = 0; k < 3; k++) f[i * 4 + k] = LIGHT[i * 4 + k] * s; f[i * 4 + 3] = 1; }
  const t = new THREE.DataTexture(f, 256, 128, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true; return t;
}
