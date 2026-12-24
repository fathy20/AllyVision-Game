// How the world looks through touch, sound and the device.
// Every world material is a normal lit material whose final colour is replaced by what Adam can perceive.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uMode: { value: 0 },            // 0 = cane and hearing only, 1 = AllyVision on
  uSight: { value: 0 },           // 0 = what Adam perceives, 1 = what is really there
  uScan: { value: 1 },             // the headset's sweep over the real street, off for its own camera picture
  uRange: { value: 15 },
  uHead: { value: new THREE.Vector3() },
  uDir: { value: new THREE.Vector3(0, 0, -1) },
  uPulse: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, -99)) }, // xyz, start time
  uPulseP: { value: Array.from({ length: 6 }, () => new THREE.Vector2(1, 1)) },          // radius, height limit
};

let next = 0;
/** A tap or a bump: reveals the world briefly. The cane only knows what is below `capY`. */
export function pulse(x, y, z, radius, capY) {
  U.uPulse.value[next].set(x, y, z, U.uTime.value);
  U.uPulseP.value[next].set(radius, capY);
  next = (next + 1) % 6;
}

const KIND = {
  ground: [0.07, 0.2, 0.62], neutral: [0.13, 0.42, 1.0], wall: [0.09, 0.28, 0.85],
  hazard: [1.0, 0.5, 0.07], person: [0.45, 0.85, 1.0], goal: [0.12, 1.0, 0.5], self: [0.2, 0.5, 1.0],
};

const FRAG_HEAD = /* glsl */`
uniform float uTime, uMode, uSight, uRange, uSelf, uScan;
uniform vec3 uHead, uDir, uKind;
uniform vec4 uPulse[6];
uniform vec2 uPulseP[6];
varying vec3 vWP; varying vec3 vWN;
float avDots(vec3 p, vec3 n, float cell){
  vec3 a = abs(n);
  vec2 q = (a.y > .6 ? p.xz : (a.x > a.z ? p.zy : p.xy)) / cell;
  vec2 w2 = fwidth(q); float w = max(w2.x, w2.y);
  float d = length(fract(q) - .5);
  float s = 1. - smoothstep(.17 - w*.6, .17 + w*.6, d);
  return mix(s, .1, smoothstep(.45, 1.1, w));
}
vec3 perceive(vec3 lit){
  vec3 toEye = normalize(cameraPosition - vWP);
  float rim = pow(1. - abs(dot(normalize(vWN), toEye)), 2.5);
  if (uSelf > .5) return mix(lit*.62 + uKind*rim*(.25 + .5*uMode), lit, uSight);
  float dots = avDots(vWP, normalize(vWN), .15);
  float ring = 0.;
  for (int i = 0; i < 6; i++) {
    float age = uTime - uPulse[i].w, R = uPulseP[i].x, cap = uPulseP[i].y;
    if (age < 0. || age > 5.) continue;
    float dd = distance(vWP, uPulse[i].xyz), front = age*7.;
    float inside = 1. - smoothstep(front - .05, front + .05, dd);
    float edge = inside * smoothstep(front - .9, front, dd);
    ring += (edge*1.1 + inside*.55) * exp(-age*1.15) * smoothstep(R, R*.35, dd) * smoothstep(cap + .1, cap - .1, vWP.y);
  }
  vec3 d = vWP - uHead; float dist = length(d);
  float cone = smoothstep(.2, .72, dot(d/max(dist, .001), uDir));
  cone = max(cone, .55*(1. - smoothstep(.8, 2.6, dist)));
  float fall = 1. - smoothstep(uRange*.3, uRange, dist);
  float scan = exp(-pow((dist - fract(uTime*.32)*uRange*1.15)*1.1, 2.));
  vec3 dev = uKind*(dots*(1.35 + 2.8*scan) + .05 + rim*.22)*cone*fall;
  vec3 touch = mix(vec3(.62,.7,.82), uKind, .3)*ring*(.12 + dots*1.1);
  // In daylight the headset still sweeps the street: a thin wave of dots, warmer on obstacles
  float hot = step(.9, uKind.r);
  vec3 sweep = uKind*dots*cone*fall*uMode*uScan*(scan*(1.1 + .9*hot) + .22*hot*(1. - smoothstep(1.5, 5., dist)));
  return mix(touch + dev*uMode, lit + sweep, uSight);
}
`;

function patch(m, kind) {
  const uKind = { value: new THREE.Vector3(...KIND[kind]) };
  const uSelf = { value: kind === 'self' ? 1 : 0 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uKind, uSelf });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 avP = vec4(transformed, 1.); vec3 avN = objectNormal;
        #ifdef USE_INSTANCING
          avP = instanceMatrix*avP; avN = mat3(instanceMatrix)*avN;
        #endif
        vWP = (modelMatrix*avP).xyz; vWN = mat3(modelMatrix)*avN;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = perceive(gl_FragColor.rgb);');
  };
  m.customProgramCacheKey = () => 'av';
  return m;
}

const cache = new Map();
export function mat(color, kind = 'neutral', o = {}) {
  const key = o.map || o.alphaMap || o.normalMap ? null : `${color}|${kind}|${JSON.stringify(o)}`;
  if (key && cache.has(key)) return cache.get(key);
  const { rough = 0.85, metal = 0, ...rest } = o;
  const m = patch(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...rest }), kind);
  if (key) cache.set(key, m);
  return m;
}
