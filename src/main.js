import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { U, pulse, mat } from './perception.js';
import { makeHuman } from './human.js';
import { makeDevice } from './device.js';
import { Feed } from './feed.js';
import { World, buildStreet, buildOffice, buildHome } from './world.js';
import { Tactile, SHAPES, hit, COLS, ROWS } from './tactile.js';
import { T, L } from './text.js';
import { skyLight, skyPicture } from './surfaces.js';
import * as A from './audio.js';

const $ = (s) => document.querySelector(s), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k), V3 = (x, y, z) => new THREE.Vector3(x, y, z);

let TOUCH = matchMedia('(pointer: coarse)').matches; const PHONE = TOUCH;

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.05, 140);
scene.background = new THREE.Color(0); scene.fog = new THREE.Fog(0, 16, 75);
const pm = new THREE.PMREMGenerator(renderer), ROOM = pm.fromScene(new RoomEnvironment(), 0.04).texture, OPEN = pm.fromEquirectangular(skyLight()).texture, SKY = skyPicture(), SUN = V3(0.554, 0.742, 0.377), NIGHT = new THREE.Color(0); scene.environment = ROOM;
const hemi = new THREE.HemisphereLight(0xdcebff, 0x9a8a78, 1.0), sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.castShadow = true; sun.shadow.mapSize.setScalar(PHONE ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
scene.add(hemi, sun, sun.target);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: PHONE ? 2 : 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 0.7);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
// Film look for the real street: gentle contrast, warm light, cool shadow, darker corners, a little grain
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uK: { value: 0 }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uK, uT; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.3, .59, .11));
    vec3 g = mix(vec3(l), c, 1.1); g = mix(g, g*g*(3. - 2.*g), .2); g *= mix(vec3(.96, .99, 1.05), vec3(1.05, 1.01, .95), smoothstep(.15, .75, l)); vec2 p = vUv - .5; g *= 1. - dot(p, p)*.42; g += (fract(sin(dot(vUv*917. + uT, vec2(12.9898, 78.233)))*43758.5453) - .5)*.022; gl_FragColor = vec4(mix(c, g, uK), 1.); }`,
}); composer.addPass(film);
let quality = Math.min(devicePixelRatio, 1.5);
function resize() { const w = innerWidth || 1, h = innerHeight || 1; camera.aspect = w / h; camera.fov = clamp(THREE.MathUtils.radToDeg(Math.atan(Math.tan(0.42) / camera.aspect)) * 2, 58, 84); camera.updateProjectionMatrix(); renderer.setPixelRatio(quality); renderer.setSize(w, h, false); composer.setPixelRatio(quality); composer.setSize(w, h); }
addEventListener('resize', resize); resize();

// ---------- State ----------
const adam = makeHuman('adam', { self: true, cane: true });
const device = makeDevice(), WORN = V3(0, 0.05, 0.012);
device.group.traverse((o) => { o.castShadow = false; }); // fifty small parts, too costly to shadow every frame
function seat() { adam.head.add(device.group); device.group.position.copy(WORN); device.group.rotation.set(0, 0, 0); device.group.scale.setScalar(0.81); device.setExplode(0); for (const p of device.parts) p.obj.rotation.set(0, 0, 0); device.setPower(1); }
seat();
scene.add(adam.root);
const pl = { x: 0, z: 0, yaw: 0, speed: 0, control: false, bumps: 0, step: 0, hasDevice: false }, cam = { yaw: 0, pitch: 0.2, dist: 3.2, pos: V3(0, 2, 4), look: V3(0, 1, 0), idle: 0, shake: 0 };
const tac = new Tactile(), feed = new Feed(renderer, scene, PHONE), head = V3(0, 1.69, 0);
const G = { ch: 0, world: null, cine: null, sight: 0, mode: 0, hold: 0, stats: { before: null, after: null }, timing: null, auto: false, tick: null };
let clock = 0, run = 0, skip = false;

// ---------- Input ----------
const keys = new Set(), pressed = new Set();
const CODES = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnL', ArrowRight: 'turnR', Space: 'tap', KeyE: 'act', KeyQ: 'ask', KeyV: 'sight', KeyM: 'mute', Enter: 'skip', Escape: 'menu', KeyR: 'restart' };
const press = (k) => { pressed.add(k); keys.add(k); };
addEventListener('keydown', (e) => { const k = CODES[e.code]; if (!k || (G.ch === 0 && k !== 'mute')) return; if (e.code !== 'Escape') e.preventDefault(); if (!e.repeat) press(k); });
addEventListener('keyup', (e) => keys.delete(CODES[e.code])); addEventListener('blur', () => keys.clear());
const cv = $('#gl');
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touchDown(e); return; } if (G.ch === 2) press('act'); else if (pl.control) cv.requestPointerLock?.()?.catch?.(() => {}); });
addEventListener('pointerup', () => { if (G.ch === 2) keys.delete('act'); });
addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') { touchMove(e); return; } if (document.pointerLockElement !== cv && !(e.buttons & 1 && pl.control)) return; cam.yaw -= e.movementX * 0.0026; cam.pitch = clamp(cam.pitch + e.movementY * 0.0018, -0.05, 0.7); cam.idle = 0; });

// Touch: left half of the screen is a joystick, right half turns the head, buttons do the rest.
const joy = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, drag = { id: null, x: 0, y: 0 }, stickEl = $('#stick'), btns = $('#btns');
const LABEL = { tap: ['Tap cane', 'دق بالعصاية'], ask: ['Ask Ally', 'اسأل آلي'], sight: ['Reality', 'شوف الحقيقة'], feel: ['Feel it', 'حس زي آدم'], act: ['Hold', 'اضغط باستمرار'], skip: ['Skip', 'تخطي'] };
let keyList = [];
function touchUi() {
  document.body.classList.toggle('touch', TOUCH); $('#touch').classList.toggle('on', G.ch > 0); stickEl.classList.toggle('on', keyList.includes('move')); $('#hud').classList.toggle('still', !keyList.includes('move'));
  btns.innerHTML = keyList.flatMap((k) => (k === 'fly' ? ['<button data-k="up" aria-label="Up / فوق">▲</button>', '<button data-k="down" aria-label="Down / تحت">▼</button>'] : LABEL[k] ? [`<button data-k="${k === 'feel' ? 'sight' : k}"><span>${LABEL[k][0]}</span><span lang="ar">${LABEL[k][1]}</span></button>`] : [])).join('');
}
function joyReset() { joy.id = null; joy.x = joy.y = 0; stickEl.style.cssText = ''; stickEl.firstElementChild.style.transform = ''; }
function touchDown(e) {
  if (!TOUCH) { TOUCH = true; touchUi(); } if (G.ch === 2) press('act'); if (!pl.control) return;
  if (joy.id === null && e.clientX < innerWidth * 0.5) { Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY }); stickEl.style.cssText = `left:${e.clientX - 60}px;bottom:${innerHeight - e.clientY - 60}px`; } else if (drag.id === null) Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
}
function touchMove(e) {
  if (e.pointerId === joy.id) { let x = (e.clientX - joy.ox) / 50, y = (e.clientY - joy.oy) / 50; const n = Math.hypot(x, y), m = Math.max(1, n); x /= m; y /= m; joy.x = n > 0.16 ? x : 0; joy.y = n > 0.16 ? y : 0; stickEl.firstElementChild.style.transform = `translate(${x * 42}px,${y * 42}px)`; }
  if (e.pointerId === drag.id) { cam.yaw -= (e.clientX - drag.x) * 0.0055; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.0035, -0.05, 0.7); cam.idle = 0; drag.x = e.clientX; drag.y = e.clientY; }
}
const touchUp = (e) => { if (e.pointerId === joy.id) joyReset(); if (e.pointerId === drag.id) drag.id = null; };
addEventListener('pointerup', touchUp); addEventListener('pointercancel', touchUp);
$('#touch').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); b.classList.add('down'); press(b.dataset.k); const up = (u) => { if (u.pointerId !== e.pointerId) return; keys.delete(b.dataset.k); b.classList.remove('down'); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); });
addEventListener('contextmenu', (e) => { if (TOUCH) e.preventDefault(); });
/** Phones that can vibrate buzz as things get closer, like the pins on the forehead. */
const buzz = (ms) => { if (TOUCH) navigator.vibrate?.(ms); };

const pad = { x: 0, y: 0, lx: 0, b: [] };
function readPad() {
  if (TOUCH && pl.hasDevice && pl.control && tac.near?.d < 1.6 && clock - (pad.v || 0) > 0.32) { pad.v = clock; buzz(Math.round(10 + 32 * (1 - tac.near.d / 1.6))); }
  const p = [...(navigator.getGamepads?.() || [])].find(Boolean); pad.x = pad.y = pad.lx = 0; if (!p) return;
  const dz = (v) => (Math.abs(v) > 0.18 ? v : 0); pad.x = dz(p.axes[0] || 0); pad.y = dz(p.axes[1] || 0); pad.lx = dz(p.axes[2] || 0);
  const map = { 0: 'tap', 2: 'act', 3: 'ask', 5: 'sight', 9: 'menu', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
  for (const i in map) { const on = p.buttons[i]?.pressed; if (on && !pad.b[i]) { if (G.ch) press(map[i]); if (i === '0') pressed.add('skip'); } if (!on && pad.b[i]) keys.delete(map[i]); pad.b[i] = on; }
  // The controller buzzes harder as things get closer, like the pins on the forehead.
  if (pl.hasDevice && pl.control && tac.near?.d < 1.8 && clock - (pad.t || 0) > 0.22) { pad.t = clock; p.vibrationActuator?.playEffect?.('dual-rumble', { duration: 90, strongMagnitude: 0, weakMagnitude: clamp(1.1 - tac.near.d / 1.8, 0.1, 0.8) }).catch(() => {}); }
}

// ---------- Story helpers ----------
class Stop {}
const waits = new Set();
const until = (f, limit = Infinity) => new Promise((res, rej) => waits.add({ f, res, rej, run, end: clock + limit }));
const wait = (s) => { const e = clock + s; return until(() => clock >= e); };
function runWaits() { for (const w of [...waits]) { if (w.run !== run) { waits.delete(w); w.rej(new Stop()); } else if (w.f() || clock >= w.end) { waits.delete(w); w.res(); } } }
const setText = (el, l, a = '.en', b = '.ar') => { el.querySelector(a).textContent = l ? l[0] : ''; el.querySelector(b).textContent = l ? l[1] : ''; };
let subEnd = 0;
function say(line, who = 'adam', hold, spoken = [line[0]]) {
  const d = hold ?? Math.max(2.3, 1.2 + line[0].length * 0.054), e = clock + d; skip = false;
  setText($('#sub'), line); $('#sub').className = `${who} on`; subEnd = e + 0.25; const mouth = who === 'device' || hold === 1.6 ? null : line[0].startsWith('Salma:') ? G.salma : line[0].startsWith('Colleague:') ? null : adam; A.speak(spoken).then((t) => mouth?.talk(t || d * 0.8)).catch(() => {});
  const done = until(() => clock >= e || skip); done.catch(() => {}); return done; // leaving a chapter mid-sentence is fine
}
const goal = (l) => { setText($('#goal'), l); $('#goal').classList.toggle('off', !l); };
const fade = (on) => $('#fade').classList.toggle('clear', !on);
async function card(l, s) {
  const c = $('#card'); setText(c, l); setText(c, s, '.en2', '.ar2'); c.classList.add('on'); hud({}); goal(null); skip = false;
  const e = clock + 3.2; await until(() => clock >= e || (skip && clock > e - 2.4)); c.classList.remove('on'); fade(false);
}
const KEYS = { move: ['W A S D', 'move', 'حركة'], look: ['Mouse / ← →', 'look around', 'لف'], tap: ['Space', 'tap the cane', 'دق بالعصاية'], ask: ['Q', 'ask Ally', 'اسأل آلي'], sight: ['V', 'see what is really there', 'شوف الحقيقة'], feel: ['V', 'feel it like Adam', 'حس زي آدم'], act: ['E', 'hold', 'اضغط باستمرار'], fly: ['↑ ↓', 'move up and down', 'فوق وتحت'], skip: ['Enter', 'skip', 'تخطي'], menu: ['Esc', 'chapters', 'الفصول'] };
function hud({ matrix = false, live = false, pipe = false, k = [], bar = false, arcade = false }) {
  G.live = live || pipe; G.pipe = pipe; $('#live').classList.toggle('off', !G.live); $('#depth').classList.toggle('off', !pipe); $('#hud').classList.toggle('pipe', pipe);
  $('#matrix').classList.toggle('off', !matrix); $('#bar').classList.toggle('off', !bar); $('#hud').classList.toggle('arcade', arcade);
  $('#keys').innerHTML = k.map((n) => `<li>${KEYS[n][1]} · <span lang="ar">${KEYS[n][2]}</span><kbd>${KEYS[n][0]}</kbd></li>`).join('');
  keyList = k; touchUi();
}

function load(w) {
  if (G.world) { scene.remove(G.world.group); G.world.dispose(); }
  G.world = w; scene.add(w.group); setPath(w.path); touching.clear(); joyReset(); drag.id = null; G.cine = null; G.tick = null; pl.control = false; G.timing = null;
  place(w.spawn.x, w.spawn.z, w.spawn.yaw); adam.root.visible = true; adam.stick.visible = true; seat(); adam.look.x = adam.look.y = 0; G.moon = null; G.aim = null;
  scene.environment = w.indoor ? ROOM : OPEN; renderer.toneMappingExposure = w.indoor ? 1.05 : 1.22; scene.environmentIntensity = w.indoor ? 0.55 : 1; hemi.intensity = w.indoor ? 0.45 : 0.25; sun.intensity = w.indoor ? 1.9 : 3.6; scene.fog.near = w.indoor ? 16 : 28; scene.fog.far = w.indoor ? 75 : 150; U.uRange.value = w.range; tac.clear();
}
function place(x, z, yaw) { Object.assign(pl, { x, z, yaw, speed: 0 }); cam.yaw = yaw; cam.pitch = 0.2; adam.root.position.set(x, 0, z); adam.root.rotation.y = yaw; adam.walk(0.5, 0); camSnap = true; }
function wear(on) { pl.hasDevice = on; device.group.visible = on; }
let camSnap = true;

// ---------- Guide path ----------
const chevG = new THREE.BufferGeometry(); chevG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.2, 0.34, 0, 0.1, 0.34, 0, 0.22, 0, 0, -0.08, -0.34, 0, 0.22, -0.34, 0, 0.1], 3)); chevG.setIndex([0, 3, 1, 1, 3, 2, 0, 5, 3, 5, 4, 3]);
const chev = new THREE.InstancedMesh(chevG, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 18);
chev.frustumCulled = false; scene.add(chev);
let samples = [], at = 0;
function setPath(p) {
  samples = []; at = 0;
  for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 0.55)); for (let j = 0; j < n; j++) samples.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n), Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))]); }
  if (p.length) samples.push([...p.at(-1), samples.at(-1)?.[2] ?? 0]);
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = V3(0, 1, 0), ONE = V3(1, 1, 1), C = new THREE.Color();
function drawPath() {
  let bd = 1e9; for (let i = Math.max(0, at - 6); i < Math.min(samples.length, at + 26); i++) { const d = Math.hypot(samples[i][0] - pl.x, samples[i][1] - pl.z); if (d < bd - 1e-6) { bd = d; at = i; } }
  const show = pl.hasDevice && (pl.control || G.ch === 0) && G.ch !== 5;
  for (let i = 0; i < 18; i++) {
    const s = samples[at + 2 + i], k = s && show ? G.mode * (1 - i / 18) * (0.3 + 0.7 * Math.max(0, Math.sin(clock * 5 - i * 0.7)) ** 2) : 0;
    if (s) M.compose(V3(s[0], G.ch === 3 && s[0] > 2.4 && s[0] < 9 ? -0.05 : 0.035, s[1]), Q.setFromAxisAngle(UP, s[2]), ONE); chev.setMatrixAt(i, M); chev.setColorAt(i, C.setRGB(0.1 * k, 1.1 * k, 0.5 * k));
  }
  chev.instanceMatrix.needsUpdate = true; chev.instanceColor.needsUpdate = true;
  const left = (samples.length - 1 - at) * 0.55; $('#dist').textContent = pl.control && samples.length ? `${Math.max(1, Math.round(G.goalDist?.() ?? left))} m` : '';
}

// ---------- Movement ----------
const touching = new Map(), R = 0.27;
function bump(c, px, pz) {
  const last = touching.get(c) ?? -9; touching.set(c, clock); if (clock - last < 1.4) return;
  const y = c.head ? 1.6 : 0.5, wall = c.label[0] === 'Wall';
  if (c.soft) { sayStatus(c.label); return; }
  pulse(px, y, pz, wall ? 1.6 : 3, 9); if (wall) { A.sfx.tap(0); return; }
  A.sfx.thud(); buzz(140); cam.shake = 0.5; pl.bumps++;
  if (!pl.hasDevice && G.ch === 1) say(c.head ? T.bHead : c.live ? T.bBump : [`${T.bumped[0]}: ${c.label[0]}. ${pl.bumps % 2 ? T.bBump2[0] : ''}`, `${T.bumped[1]} ${c.label[1]}. ${pl.bumps % 2 ? T.bBump2[1] : ''}`], 'adam', undefined, c.head ? [T.bHead[0]] : c.live ? [T.bBump[0]] : pl.bumps % 2 ? [T.bBump2[0]] : []);
  else sayStatus(c.label);
}
const sayStatus = (l) => { if (clock > subEnd) say(l, 'adam', 1.6); };
function move(dt) {
  let f = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0) - pad.y - joy.y, s = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + pad.x + joy.x;
  const turn = (keys.has('turnL') ? 1 : 0) - (keys.has('turnR') ? 1 : 0) - pad.lx; if (turn) { cam.yaw += turn * dt * 1.9; cam.idle = 0; }
  let vx = 0, vz = 0;
  if (pl.control) {
    if (G.auto && samples.length) { const t = samples[Math.min(samples.length - 1, at + 2)], dx = t[0] - pl.x, dz = t[1] - pl.z, d = Math.hypot(dx, dz); if (d > 0.15) { vx = dx / d; vz = dz / d; cam.yaw += Math.atan2(Math.sin(Math.atan2(-dx, -dz) - cam.yaw), Math.cos(Math.atan2(-dx, -dz) - cam.yaw)) * dt * 3; } }
    else { const n = Math.max(1, Math.hypot(f, s)); f /= n; s /= n; const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw); vx = -sy * f + cy * s; vz = -cy * f - sy * s; }
  }
  const want = Math.hypot(vx, vz) * 1.9; pl.speed += (want - pl.speed) * Math.min(1, dt * 10); if (pl.speed < 0.02) pl.speed = 0;
  if (want > 0.1) { const t = Math.atan2(-vx, -vz); pl.yaw += Math.atan2(Math.sin(t - pl.yaw), Math.cos(t - pl.yaw)) * Math.min(1, dt * 9); cam.idle += dt; if (cam.idle > 1.2 && f >= 0 && !G.auto) cam.yaw += Math.atan2(Math.sin(pl.yaw - cam.yaw), Math.cos(pl.yaw - cam.yaw)) * dt * 0.7; }
  pl.x += vx * 1.9 * dt; pl.z += vz * 1.9 * dt;
  const w = G.world;
  if (pl.control) for (const c of w.col) {
    if (c.off) continue; const nx = clamp(pl.x, c.x0, c.x1), nz = clamp(pl.z, c.z0, c.z1); let dx = pl.x - nx, dz = pl.z - nz, d = Math.hypot(dx, dz); if (d >= R) continue;
    if (d < 1e-5) { const o = [[pl.x - c.x0, -1, 0], [c.x1 - pl.x, 1, 0], [pl.z - c.z0, 0, -1], [c.z1 - pl.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; pl.x += o[1] * (o[0] + R); pl.z += o[2] * (o[0] + R); } else { pl.x += dx / d * (R - d); pl.z += dz / d * (R - d); }
    bump(c, nx, nz);
  }
  if (w.bounds) { pl.x = clamp(pl.x, w.bounds[0] + R, w.bounds[1] - R); pl.z = clamp(pl.z, w.bounds[2] + R, w.bounds[3] - R); }
  // Steps and cane
  if (pl.speed > 0.3 && pl.control) {
    pl.step += dt * pl.speed; if (pl.step > 0.72) { pl.step = 0; pl.side = !pl.side; A.sfx.step(); if (!pl.cup) { A.sfx.tap(pl.side ? 0.4 : -0.4); if (!pl.hasDevice) caneTap(pl.side ? 0.35 : -0.35, 1.15); } }
  }
  if (pressed.has('tap') && pl.control && clock - (pl.lastTap || -9) > 0.7) { pl.lastTap = clock; A.sfx.tap(0, true); caneTap(0, 3.2); }
  if (G.timing) G.timing.t += dt;
}
function caneTap(side, r) { const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw); pulse(pl.x - s * 1.1 + c * side, 0.03, pl.z - c * 1.1 - s * side, r, 0.95); }

// ---------- Camera ----------
const cp = V3(0, 0, 0), cl = V3(0, 0, 0), CUP = V3(-0.17, 1.1, -0.34), CUPWAY = V3(0, 0.12, -1);
function moveCamera(dt) {
  if (G.cine) { G.cine(cp, cl); } else {
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), hx = pl.x + c * 0.32, hz = pl.z - s * 0.32, hy = 1.5, cpit = Math.cos(cam.pitch), dx = s * cpit, dy = Math.sin(cam.pitch), dz = c * cpit;
    let d = cam.dist; for (const k of G.world.col) if (!k.unseen && !k.live && k.y1 > 1.3) { const t = hit(k, hx, hy, hz, dx, dy, dz); if (t < d + 0.2) d = Math.max(0.5, t - 0.2); }
    cp.set(hx + dx * d, hy + dy * d, hz + dz * d); cl.set(hx - s * 2.4, 1.32, hz - c * 2.4);
  }
  const k = camSnap || G.cine ? 1 : 1 - Math.exp(-dt * 14); camSnap = false; cam.pos.lerp(cp, k); cam.look.lerp(cl, k);
  cam.shake = Math.max(0, cam.shake - dt * 1.6); const j = cam.shake * 0.09; camera.position.copy(cam.pos).add(V3(Math.sin(clock * 61) * j, Math.sin(clock * 53) * j, 0)); camera.lookAt(cam.look);
  // The console chapter shifts the room to the right, beside the big matrix.
  const tall = camera.aspect < 1, ox = G.ch === 5 && !tall ? -0.2 : 0, oy = G.ch === 5 && tall ? 0.24 : G.pipe && TOUCH ? (tall ? 0.21 : 0.12) : G.sight && G.ch === 2 && tall ? 0.07 : 0;
  if (ox || oy) camera.setViewOffset(innerWidth, innerHeight, ox * innerWidth, oy * innerHeight, innerWidth, innerHeight); else if (camera.view?.enabled) camera.clearViewOffset();
}

// ---------- Labels ----------
const tags = Array.from({ length: 7 }, () => { const t = document.createElement('div'); t.className = 'tag'; t.hidden = true; $('#labels').append(t); return t; }), pv = V3(0, 0, 0);
function tag(i, x, y, z, l, d) {
  pv.set(x, y, z).project(camera); const t = tags[i]; if (pv.z > 1 || Math.abs(pv.x) > 0.96 || Math.abs(pv.y) > 0.92) { t.hidden = true; return; }
  t.hidden = false; const h = `${l[0]}${d ? `<b>${d.toFixed(1)} m</b>` : ''}<span lang="ar">${l[1]}</span>`; if (t.h !== h) t.innerHTML = t.h = h;
  t.style.transform = `translate(${(pv.x * 0.5 + 0.5) * innerWidth}px,${(-pv.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-115%)`;
}
/** True when a wall stands between the headset and a point. */
function hidden(x, y, z) {
  const dx = x - head.x, dy = y - head.y, dz = z - head.z, d = Math.hypot(dx, dy, dz) || 1;
  return G.world.col.some((k) => k.label[0] === 'Wall' && hit(k, head.x, head.y, head.z, dx / d, dy / d, dz / d) < d - 0.25);
}
/** Nearest recognised objects in front of the headset, one per kind. */
function seen(max, find, reach = 6.5) {
  const yaw = feed.cam.rotation.y, s = Math.sin(yaw), c = Math.cos(yaw), kinds = new Set(), out = [];
  for (const k of G.world.col) {
    if (k.soft || k.unseen || k.off || k.label[0] === 'Wall' || (find && k.label !== find)) continue; const x = (k.x0 + k.x1) / 2, z = (k.z0 + k.z1) / 2, d = Math.hypot(clamp(pl.x, k.x0, k.x1) - pl.x, clamp(pl.z, k.z0, k.z1) - pl.z), a = (-(x - pl.x) * s - (z - pl.z) * c) / (Math.hypot(x - pl.x, z - pl.z) || 1);
    if (d < reach && a > 0.55 && !hidden(x, Math.min(k.y1, 1.6), z)) out.push({ k, x, z, d, a });
  }
  return out.sort((p, q) => (find ? q.a - p.a : p.d - q.d)).filter((o) => !kinds.has(o.k.label[0]) && kinds.add(o.k.label[0])).slice(0, max);
}
function objectTags() {
  if (G.ch === 2) return; let n = 0;
  if (pl.hasDevice && pl.control && G.mode > 0.5) for (const o of seen(TOUCH ? 2 : 3)) tag(n++, o.x, Math.min(o.k.y1, 2.1) + 0.08, o.z, o.k.label, o.d);
  for (; n < tags.length; n++) tags[n].hidden = true;
}
function ask() {
  const n = tac.near, d = n && Math.max(1, Math.round(n.d)), l = n?.c.label;
  if (!n) { say(T.clear, 'device'); return; }
  const far = `${d} ${d > 1 ? 'metres' : 'metre'} ahead.`; say([`${l[0]}, ${far}`, `${l[1]} قدامك على بعد ${d} متر.`], 'device', undefined, [`${l[0]},`, far]);
}
const cue = (list) => { for (const c of list) if (!c.done && Math.hypot(c.x - pl.x, c.z - pl.z) < c.r) { c.done = true; say(c.line, c.who || 'device'); } };
const near = (p, r) => Math.hypot(p.x - pl.x, p.z - pl.z) < r;
/** Runs f(0..1) for s seconds. A skippable shot jumps to its end on Enter. */
const animate = (s, f, canSkip) => { const t0 = clock; return until(() => { const k = canSkip && skip ? 1 : Math.min(1, (clock - t0) / s); f(ease(k)); return k >= 1; }); };

/** What Adam feels turns into what is there. */
const reveal = () => { animate(1.2, () => {}).then(() => animate(2.2, (k) => { G.sight = Math.max(G.sight, k); })).catch(() => {}); };

// ---------- Putting the headset on: five shots ----------
async function putOn() {
  const w = buildStreet(), crate = w.box(0.62, 0.62, 0.62, -0.95, 0, -14.1, mat(0xb98d5f, 'hazard'), T.crate, { round: 0.03 });
  load(w); G.mode = 0; G.sight = 0; place(-0.75, -11.6, 0); wear(true); adam.stick.visible = false; adam.body.add(device.group); device.setPower(0); tac.clear();
  scene.environmentIntensity = 1.15; hemi.intensity = 0.8; sun.intensity = 3; G.moon = V3(-3.2, 3.4, -5); hud({ k: ['skip'] });
  pulse(pl.x, 0.03, pl.z - 0.6, 4, 9);
  const X = pl.x, Z = pl.z, S = { hold: 1, turn: 0, over: 0, down: 0, strap: 1, let: 0, visor: 0 }, H = V3(0, 0, 0), HOLD = V3(0, 0, 0), g = device.group, [lens, , board, ribs] = device.parts, strap = device.parts[6];
  const WAY = V3(0, 0, 0), WAYS = [V3(0, 0.12, -1), V3(0, 1, -0.35), V3(0, 0.8, 0.5)], held = V3(0, 1.2, -0.36), above = V3(0, 1.95, -0.05), on = adam.headAt(V3()).add(WORN);
  G.tick = () => {
    g.position.lerpVectors(held, above, S.over).lerp(on, S.down); g.position.z -= Math.sin(S.over * Math.PI) * 0.09;
    g.rotation.set(lerp(lerp(0.12, 0.3, S.over), 0, S.down), Math.sin(S.turn * Math.PI * 2) * 0.45 * (1 - S.over), 0); adam.look.x = lerp(-0.34, 0, S.over) - 0.16 * Math.sin(S.down * Math.PI);
    strap.obj.position.y = 0.035 * S.strap; for (const [part, up, out, tilt] of [[lens, 0.2, -0.1, 0.45], [board, 0.142, -0.04, 0.3], [ribs, 0.09, -0.012, 0.15]]) { part.obj.position.set(0, up * S.visor, out * S.visor); part.obj.rotation.x = tilt * S.visor; }
// Hands on the sides of the visor. Fingers point ahead at the chest, up over the head, and back along the temples once it is on
    WAY.lerpVectors(WAYS[0], WAYS[1], Math.min(1, S.over * 1.15)).lerp(WAYS[2], S.down).normalize();
    if (S.let < 1) for (const i of [0, 1]) { H.set((i ? 1 : -1) * (0.13 + 0.006 * S.down), -0.012, -0.062).applyEuler(g.rotation).add(g.position); adam.handTo(i, H, HOLD.set((i ? -1 : 1) * 0.1, WAY.y, WAY.z).applyEuler(g.rotation), 'hold', 1 - S.let); }
  };
  const shot = (f) => { G.cine = f; camSnap = true; }, DAY = SUN.clone().multiplyScalar(9);

  // 1. He weighs it in his hands
  let q = 0; shot((p, l) => { p.set(X - 0.55 + 0.3 * q, 1.5, Z - 1.3 + 0.22 * q); l.set(X, 1.31, Z - 0.14); }); await wait(0.1); fade(false); say(T.d2, 'adam', 3.6).catch(() => {}); await animate(3.6, (k) => { q = k; S.turn = k; }, true);
  // 2. Over the head and down
  q = 0; shot((p, l) => { const a = 0.42 + q * 0.62, d = (1.16 - q * 0.26) * (camera.aspect < 1 ? 1.25 : 1); p.set(X - Math.sin(a) * d, 1.72 + 0.06 * q, Z - Math.cos(a) * d); l.set(X, 1.66 - 0.02 * q, Z - 0.05); });
  await animate(1.5, (k) => { S.over = k; q = k * 0.45; }); await animate(1.1, (k) => { S.down = k; q = 0.45 + k * 0.3; }); A.sfx.click(1); await wait(0.25); A.sfx.click(4); await animate(0.7, (k) => { S.strap = 1 - k; q = 0.75 + k * 0.25; });
  // 3. Power
  q = 0; shot((p, l) => { p.set(X - 0.28 + 0.16 * q, 1.7 + 0.02 * q, Z - 0.6 + 0.08 * q); l.set(X, 1.655, Z - 0.1); }); A.sfx.power(); say(T.d3, 'device', 3.2).catch(() => {});
  await animate(3.2, (k) => { q = k; device.setPower(clamp(k * 1.7, 0, 1)); S.let = clamp(k * 1.5 - 0.1, 0, 1); }, true); S.let = 1; device.setPower(1);
  // 4. The visor lifts away: camera, depth, touch
  q = 0; let drift = 0; shot((p, l) => { const far = camera.aspect < 1 ? 1.4 : TOUCH ? 1.25 : 1; p.set(X - (0.5 - 0.12 * drift) * far, 1.79, Z - (0.98 - 0.1 * q) * far); l.set(X, 1.6, Z); }); hud({ matrix: true, pipe: true, k: [] });
  const views = [[SHAPES.box, T.s1, { yaw: 0.08, pitch: -0.5, fov: 36, find: T.crate }], [SHAPES.cone, T.s2, { yaw: -0.095, pitch: -0.31, fov: 19, find: L.cone }], [SHAPES.path, T.s3, { yaw: 0.04, pitch: -0.2, fov: 50 }]];
  G.aim = { ...views[0][2] }; await animate(1.1, (k) => { S.visor = k; q = k; });
  for (const [i, [shape, text, aim]] of views.entries()) {
    const from = { ...G.aim }; if (i) { tac.clear(); if (i === 2) { crate.visible = false; w.col.find((c) => c.label === T.crate).off = true; } await animate(0.7, (k) => { for (const n of ['yaw', 'pitch', 'fov']) G.aim[n] = lerp(from[n], aim[n], k); G.aim.find = aim.find; adam.look.y = G.aim.yaw * 1.5; }); }
    tac.show(shape); A.sfx.gate(); device.setPower(1); const t = say(text, 'adam', 4); t.catch(() => {}); await animate(4, (k) => { drift = i + k; }, true);
  }
  await animate(0.8, (k) => { S.visor = 1 - k; }); tac.clear(); G.aim = null;
  // 5. The street arrives
  hud({ matrix: true, live: true, k: ['skip'] }); U.uRange.value = 0.6; q = 0; shot((p, l) => { p.set(X + 0.55 + 0.85 * q, 1.75 + 2.5 * q, Z - 1.6 - 2.9 * q); l.set(X + 0.2 * q, 1.5 - 0.7 * q, Z - 0.45 * q); });
  A.ambience(0.1, 0.12); A.sfx.power(); say(T.d4, 'adam', 6).catch(() => {}); await animate(5, (k) => { q = k * 0.8; G.mode = Math.min(1, k * 3); U.uRange.value = 0.6 + 14.4 * k; cam.yaw = pl.yaw + Math.sin(k * 7) * 0.55; }, true);
  await animate(3.4, (k) => { q = 0.8 + k * 0.2; G.sight = k; sun.intensity = lerp(3, 3.6, k); G.moon.lerp(DAY, k * 0.12); }, true);
  await wait(0.8); fade(true); await wait(0.7);
}

function gamepad() {
  const g = new THREE.Group(), white = mat(0xe9ecf1, 'self', { rough: 0.4 }), dark = mat(0x17191e, 'self', { rough: 0.55 }), glow = mat(0x3d7bff, 'self', { emissive: 0x2a66ff, emissiveIntensity: 1.4 });
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; g.add(o); };
  add(new RoundedBoxGeometry(0.112, 0.03, 0.058, 4, 0.014), white, 0, 0, 0); add(new RoundedBoxGeometry(0.05, 0.006, 0.03, 3, 0.003), dark, 0, 0.015, -0.008); add(new RoundedBoxGeometry(0.052, 0.003, 0.002, 2, 0.001), glow, 0, 0.012, -0.029);
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.0155, 0.045, 8, 16), white, s * 0.057, -0.007, 0.022, 1.25, 0, s * 0.3); add(new THREE.CylinderGeometry(0.0085, 0.007, 0.012, 18), dark, s * 0.022, 0.02, 0.014); add(new RoundedBoxGeometry(0.03, 0.012, 0.012, 3, 0.005), dark, s * 0.038, 0.006, -0.03); }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.004, 12), dark, 0.042 + Math.cos(a) * 0.0085, 0.0165, -0.005 + Math.sin(a) * 0.0085); add(new RoundedBoxGeometry(0.006, 0.004, 0.006, 2, 0.001), dark, -0.042 + Math.cos(a) * 0.0075, 0.0165, -0.005 + Math.sin(a) * 0.0075); }
  return g;
}

// ---------- Chapters ----------
const chapters = {
  0() {
    load(buildStreet()); wear(true); G.mode = 1; G.sight = 1; hud({}); goal(null); $('#title').classList.remove('gone'); $('#result').hidden = true; A.ambience(0.05, 0.05); fade(false);
    place(0.2, -5.9, 0); pl.x = -0.5; G.cine = (p, l) => { const a = Math.sin(clock * 0.16) * 0.35; if (camera.aspect < 1) { p.set(pl.x + 0.2 + a, 1.95, pl.z + 2.7); l.set(pl.x + 0.1, 0.35, pl.z - 1); return; } p.set(pl.x - 1.25 + a, 1.72, pl.z + 2.1); l.set(pl.x - 1.15 + a * 0.4, 1.42, pl.z - 3); };
  },
  async 1() {
    load(buildStreet()); wear(false); G.mode = 0; A.ambience(0.16, 0); G.stats.before = null; await card(T.c1, T.c1s);
    hud({ k: ['move', 'look', 'tap', 'sight', 'menu'] }); goal(T.g1); setPath(G.world.path.filter((p) => p[1] > -34)); pl.bumps = 0; pl.control = true; G.timing = { t: 0 };
    say(T.b1).then(() => say(T.b2)).catch(() => {});
    await until(() => pl.z < -33.1); G.stats.before = { t: G.timing.t, b: pl.bumps }; G.timing = null; pl.control = false; A.sfx.ok(); goal(null); hud({ k: ['skip'] });
    await say(T.bEnd);
    const salma = G.salma = G.world.person(pl.x + 0.95, pl.z - 1.3, Math.PI - 0.6, 'salma'); pulse(pl.x + 0.6, 1, pl.z - 1, 3, 9);
    await say(T.bSalma); pulse(pl.x + 0.6, 1, pl.z - 1, 3, 9); await say(T.bSalma2); await say(T.bAsk); salma.root.visible = false; fade(true); await wait(0.7); go(2);
  },
  async 2() {
    const w = new World(); w.sky = 0x070a10; w.indoor = true; load(w); wear(true); adam.root.visible = false; G.mode = 1; G.sight = 1; A.ambience(0, 0.05); hemi.intensity = 2.6; sun.intensity = 3.2; scene.environmentIntensity = 1.5; G.moon = V3(-5, 5, -3);
    const show = makeDevice(); w.group.add(show.group); show.group.scale.setScalar(5); show.group.position.y = 1.4; show.setExplode(1);
    let k = 1, clicks = 7; G.cine = (p, l) => { if (camera.aspect < 1) { const a = 0.5 + Math.sin(clock * 0.25) * 0.14, d = 3 + 4.7 * k; p.set(-Math.sin(a) * d, 1.9, -Math.cos(a) * d); l.set(0, 1.15, 0); return; } const a = 1.0 + Math.sin(clock * 0.25) * 0.14; const d = (2.3 + 2.9 * k) * Math.max(1, 1.78 / camera.aspect); p.set(-Math.sin(a) * d, 1.4 + 0.55 + 0.5 * k, -Math.cos(a) * d); l.set(0, 1.3, -0.3 * k); };
    G.tick = (dt) => { if ((keys.has('act') || G.auto) && !$('#card').classList.contains('on')) k = Math.max(0, k - dt * 0.2); show.setExplode(ease(k)); const tall = camera.aspect < 1; show.group.rotation.x = tall ? ease(k) * 1.45 : 0; $('#bar i').style.transform = `scaleX(${1 - k})`; const n = Math.ceil(k * 7); if (n < clicks) { clicks = n; A.sfx.click(7 - n); } show.parts.forEach((p, i) => { p.obj.getWorldPosition(pv); if (k > 0.45) { if (tall) tag(i, pv.x + (i % 2 ? 1.35 : -1.35), pv.y - 0.25, pv.z, [p.en, p.ar]); else tag(i, pv.x, pv.y + (i % 2 ? (TOUCH && i === 3 ? -1.2 : -0.62) : i === 6 ? 0.68 : 0.42), pv.z, [p.en, p.ar]); } else tags[i].hidden = true; }); };
    await card(T.c2, T.c2s); hud({ bar: true, k: ['act', 'menu'] }); goal(TOUCH ? T.g2t : T.g2); say(T.d1, 'adam', 6).catch(() => {});
    await until(() => k <= 0); G.tick = null; A.sfx.power(); goal(null); hud({ k: ['skip'] }); await wait(0.6); await say(T.d2); fade(true); await wait(0.7);

    await putOn(); go(3);
  },
  async 3() {
    load(buildStreet()); wear(true); G.mode = 1; A.ambience(0.1, 0.09); G.stats.after = null; await card(T.c3, T.c3s); const w = G.world;
    hud({ matrix: true, live: true, k: ['move', 'look', 'ask', 'feel', 'menu'] }); reveal(); goal(T.g3); pl.bumps = 0; pl.control = true; G.timing = { t: 0 }; say(T.w1, 'device').catch(() => {});
    const cues = [[0, -3, 1.4, T.wSign], [0, -7, 1.3, T.wTable], [0, -12.4, 1.5, T.wCone], [0, -20.2, 1.7, T.wBeam], [1.4, -24.6, 1.3, T.wBeam2, 'adam'], [0, -26, 1.5, T.wScoot]].map(([x, z, r, line, who]) => ({ x, z, r, line, who })); G.tick = () => cue(cues);
    await until(() => pl.z < -33.1); G.stats.after = { t: G.timing.t, b: pl.bumps }; G.timing = null; A.sfx.ok(); goal(T.g3b); say(T.wBench).catch(() => {});
    await until(() => pl.z < -39.6); if (!w.walkOpen) { say(T.wWait, 'device').catch(() => {}); await until(() => w.walkOpen); } A.sfx.ok(); say(T.wGo, 'device').catch(() => {});
    await until(() => near(w.door, 1.5)); pl.control = false; A.sfx.win(); await say(T.wIn, 'device'); fade(true); await wait(0.7); go(4);
  },
  async 4() {
    load(buildOffice()); wear(true); G.mode = 1; A.ambience(0.02, 0.1); await card(T.c4, T.c4s); const w = G.world;
    hud({ matrix: true, live: true, k: ['move', 'look', 'ask', 'feel', 'menu'] }); reveal(); goal(T.g4a); pl.control = true; say(T.o1, 'device').catch(() => {});
    await until(() => near(w.kitchen, 0.8)); pl.control = false; A.sfx.ok(); await say(T.o2, 'device'); w.cup.removeFromParent(); adam.grip(0).add(w.cup); w.cup.position.set(0.1, 0.052, 0); w.cup.rotation.set(-Math.PI / 2, 0, 0); pl.cup = true; await say(T.o3);
    setPath(w.path2); goal(T.g4b); pl.control = true;
    const cues = [[-0.6, -10.6, 1.2, T.oWet], [0, -14, 1.1, T.oTrol], [0, -19.3, 1.2, T.oCol]].map(([x, z, r, line]) => ({ x, z, r, line })); G.tick = () => cue(cues);
    await until(() => near(w.desk, 1.0)); pl.control = false; A.sfx.win(); goal(null); await say(T.oEnd); await say(T.oEnd2); fade(true); await wait(0.7); w.cup.removeFromParent(); pl.cup = false; go(5);
  },
  async 5() {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360; const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const w = buildHome(tx); load(w); wear(true); G.mode = 1; A.ambience(0, 0.12); adam.stick.visible = false;
    const pd = gamepad(); pd.position.set(0, 0.868, -0.435); pd.rotation.x = 0.5; adam.root.add(pd);
    const PAD = [V3(-0.088, 0.862, -0.405), V3(0.088, 0.862, -0.405)], friend = w.person(0.95, -1.8, 0, 'salma');
    G.cine = (p, l) => { p.set(-1.15, 1.85, 1.05); l.set(0.35, 0.95, -5); };
    const g = { row: 2, y: 2, gates: [], score: 0, spawn: 0, off: 0, on: false, flash: 0 }; const grid = new Float32Array(72);
    G.tick = (dt) => {
      friend.busy = true; adam.sit(); friend.sit(); adam.handTo(0, PAD[0], CUPWAY, 'pad'); adam.handTo(1, PAD[1], CUPWAY, 'pad');
      if (g.on) {
        const next = g.gates.find((q) => q.x > 0.6); if (G.auto && next && next.x < 7) { const m = next.gap + 0.5; if (g.row < Math.floor(m)) pressed.add('down'); else if (g.row > Math.ceil(m)) pressed.add('up'); }
        if (pressed.has('up') || (pad.y < -0.5 && !g.held)) g.row = Math.max(0, g.row - 1); if (pressed.has('down') || (pad.y > 0.5 && !g.held)) g.row = Math.min(ROWS - 1, g.row + 1); g.held = Math.abs(pad.y) > 0.5;
        g.spawn -= dt * 3.3; if (g.spawn <= 0) { g.spawn = 6.4; g.gates.push({ x: COLS + 0.5, gap: Math.floor(Math.random() * (ROWS - 1)) }); }
        for (const q of g.gates) { q.x -= dt * 3.3; if (!q.done && q.x < 0.9) { q.done = true; const ok = g.row === q.gap || g.row === q.gap + 1; if (ok) { g.score++; A.sfx.gate(); } else { A.sfx.hit(); cam.shake = 0.35; g.flash = 0.5; } goal([`${T.g5[0]}: ${g.score} / 12`, `${T.g5[1]}: ${g.score} / 12`]); } } g.gates = g.gates.filter((q) => q.x > -1.5);
      }
      g.y += (g.row - g.y) * Math.min(1, dt * 14); g.flash = Math.max(0, g.flash - dt); grid.fill(0); grid[g.row * COLS] = 1; grid[g.row * COLS + 1] = 0.7;
      for (const q of g.gates) { const cI = Math.round(q.x); if (cI >= 0 && cI < COLS) for (let r = 0; r < ROWS; r++) if (r !== q.gap && r !== q.gap + 1) grid[r * COLS + cI] = Math.max(grid[r * COLS + cI], 0.85); } tac.show(grid);
      const x = c.getContext('2d'), sx = 640 / COLS, sy = 360 / ROWS; x.fillStyle = g.flash ? '#571d26' : '#0d1838'; x.fillRect(0, 0, 640, 360); x.fillStyle = '#ffffff55'; for (let i = 0; i < 40; i++) x.fillRect((i * 97 - clock * (20 + i % 5 * 14)) % 640 + (((i * 97 - clock * (20 + i % 5 * 14)) % 640) < 0 ? 640 : 0), (i * 53) % 360, 3, 3);
      x.fillStyle = '#ff9d3c'; for (const q of g.gates) { x.beginPath(); x.roundRect(q.x * sx + 8, -20, sx - 16, q.gap * sy + 20, 10); x.roundRect(q.x * sx + 8, (q.gap + 2) * sy, sx - 16, 400, 10); x.fill(); }
      x.save(); x.translate(sx * 0.95, (g.y + 0.5) * sy); x.fillStyle = '#e9f1ff'; x.beginPath(); x.moveTo(36, 0); x.quadraticCurveTo(0, -20, -32, -16); x.lineTo(-20, 0); x.lineTo(-32, 16); x.quadraticCurveTo(0, 20, 36, 0); x.fill(); x.fillStyle = '#6ea2ff'; x.beginPath(); x.arc(6, 0, 7, 0, 7); x.fill(); x.restore();
      tx.needsUpdate = true; w.screen.material.color.setScalar(lerp(1, 0.012, g.off));
    };
    await card(T.c5, T.c5s); hud({ matrix: true, arcade: true, k: ['fly', 'menu'] }); reveal(); await say(T.p1); await say(T.p2, 'device'); goal([`${T.g5[0]}: 0 / 12`, `${T.g5[1]}: 0 / 12`]); g.on = true;
    await until(() => g.score >= 4); say(T.p3).catch(() => {}); animate(1.6, (q) => { g.off = q; }).catch(() => {});
    await until(() => g.score >= 12); g.on = false; g.gates = []; A.sfx.win(); animate(0.8, (q) => { g.off = 1 - q; }).catch(() => {}); await say(T.p4); fade(true); await wait(0.7); go(6);
  },
  async 6() {
    load(buildStreet()); wear(true); G.mode = 0; G.sight = 0; A.ambience(0.08, 0.13); await card(T.c6, T.c6s); place(-0.9, -13.9, 0); hud({ k: ['skip'] });
    let o = 0; G.cine = (p, l) => { const a = 0.55 - o * 0.35; p.set(pl.x + Math.sin(a) * 2.9 - 0.6, 1.75 + o * 0.3, pl.z + Math.cos(a) * 2.9); l.set(pl.x - 0.5 - o * 0.35, 1.45, pl.z - 3); };
    pulse(pl.x, 0.03, pl.z - 1, 3, 0.95); say(T.e1, 'adam', 5).catch(() => {}); await wait(2); await animate(2.6, (q) => { G.mode = q; o = q * 0.4; }); say(T.e2, 'adam', 6).catch(() => {}); await animate(5, (q) => { G.sight = q; o = 0.4 + q * 0.6; });
    const { before: b, after: a } = G.stats, f = (v) => (v == null ? '–' : v), s = (v) => (v ? `${Math.round(v.t)} s` : '–'); $('#b1').textContent = f(b?.b); $('#a1').textContent = f(a?.b); $('#b2').textContent = s(b); $('#a2').textContent = s(a);
    $('#note').innerHTML = (b && a ? '' : 'Play chapters 1 and 3 to fill in both columns. ') + 'These numbers come from your own run of this game. They are not test results of the device.<br><span lang="ar" dir="rtl">الأرقام دي من لعبك انت، مش نتايج اختبار للجهاز.</span>'; $('#result').hidden = false; hud({}); subEnd = clock; document.exitPointerLock?.();
  },
};
function go(n) {
  run++; runWaits(); G.ch = n; G.sight = 0; subEnd = 0; setText($('#sub'), null); $('#sub').classList.remove('on'); goal(null); $('#card').classList.remove('on'); $('#result').hidden = true; if (n) $('#title').classList.add('gone'); else document.exitPointerLock?.();
  A.hush(); for (const c of [...adam.root.children]) if (c !== adam.body && c !== adam.stick && c !== adam.rig) c.removeFromParent(); adam.grip(0).clear(); pl.cup = false; keys.clear(); adam.root.position.y = 0;
  Promise.resolve(chapters[n]()).catch((e) => { if (!(e instanceof Stop)) { console.error(e); throw e; } });
}

// ---------- Loop ----------
function tick(dt) {
  clock += dt; U.uTime.value = clock; readPad(); const w = G.world;
  if (pressed.has('menu') && G.ch) { pressed.clear(); go(0); return; }
  if (pressed.has('restart') && pl.control) { pressed.clear(); go(G.ch); return; }
  if (pressed.has('skip')) skip = true; if (pressed.has('mute')) A.mute(!A.sound.muted);
  if (pressed.has('sight') && pl.control) { const to = G.sight > 0.5 ? 0 : 1, from = G.sight; animate(0.7, (k) => { G.sight = lerp(from, to, k); }).catch(() => {}); }
  if (pressed.has('ask') && pl.hasDevice && pl.control) ask();
  w.update(dt, pl); move(dt); adam.root.position.x = pl.x; adam.root.position.z = pl.z; adam.root.rotation.y = pl.yaw; adam.walk(dt, pl.speed); if (pl.cup) { adam.stick.visible = true; adam.handTo(0, CUP, CUPWAY, 'cup'); }
  if (w.carsStop !== undefined && pl.x > 2.6 && pl.x < 9) adam.root.position.y = -0.09; else if (G.ch !== 5) adam.root.position.y = 0;
  const look = G.ch === 0 ? pl.yaw + Math.sin(clock * 0.5) * 0.35 : cam.yaw, rel = clamp(Math.atan2(Math.sin(look - pl.yaw), Math.cos(look - pl.yaw)), -1.1, 1.1); adam.look.y += (rel - adam.look.y) * Math.min(1, dt * 8);
  if (G.tick) G.tick(dt); runWaits();
  adam.pose(dt); const hy = pl.yaw + adam.look.y; head.set(pl.x, 1.69, pl.z); U.uHead.value.copy(head); U.uDir.value.set(-Math.sin(hy), -0.16, -Math.cos(hy)).normalize(); U.uMode.value = G.mode; U.uSight.value = G.sight;
  if (G.aim) feed.aim(head, G.aim.yaw, G.aim.pitch, G.aim.fov); else feed.aim(head, hy, -0.2, 56);
  if (pl.hasDevice && G.mode > 0.3 && G.ch !== 5 && !G.pipe) tac.sense(dt, head, hy, w.col); tac.step(dt);
  drawPath(); moveCamera(dt); objectTags(); A.cars(G.ch && w.cars, head, cam.yaw);
  if (clock > subEnd && subEnd) { setText($('#sub'), null); $('#sub').classList.remove('on'); subEnd = 0; }
  pressed.clear();
}
/** 0 shows the dark world Adam senses, 1 the real sky and haze. */
function daylight(k) {
  const w = G.world; scene.fog.color.setHex(w.sky).multiplyScalar(k);
  if (w.indoor || k < 0.01) { NIGHT.copy(scene.fog.color); scene.background = NIGHT; } else { scene.background = SKY; scene.backgroundIntensity = k; }
}
const matrixCanvas = $('#matrix canvas'), liveCanvas = $('#live canvas'), depthBox = $('#depth div'); let frameDt = 0, frameNo = 0;
function render() {
  film.uniforms.uK.value = G.sight; film.uniforms.uT.value = clock % 7; daylight(G.sight); bloom.strength = lerp(0.55, 0.1, G.sight); bloom.threshold = lerp(0.6, 0.95, G.sight);
  if (G.moon) { sun.target.position.set(pl.x, 1.4, pl.z); sun.position.copy(G.moon).add(sun.target.position); } else { sun.target.position.set(pl.x, 0, pl.z - 5); sun.position.copy(SUN).multiplyScalar(28).add(sun.target.position); } const shade = G.sight > 0.01 && (!PHONE || ++frameNo % 3 === 0); renderer.shadowMap.needsUpdate = shade;
  $('#hud').classList.toggle('lit', G.sight > 0.35); tac.draw(matrixCanvas); if (device.group.visible) device.setPins(tac.pin);
  if (G.live && G.world.col.length) { feed.shoot(frameDt, adam.root, daylight, G.pipe); renderer.shadowMap.needsUpdate = shade; }
  composer.render();
  if (G.live && G.world.col.length) { feed.put(feed.view, liveCanvas); if (G.pipe) feed.put(feed.depth, depthBox); feed.marks(liveCanvas, !G.pipe ? seen(2) : G.aim?.find ? seen(1, G.aim.find) : []); }
}
let last = performance.now(), slow = 0, frames = 0, before = 0, settled = false;
/** Lower the resolution only if it really makes the game faster; otherwise put it back and stop. */
function adapt(f) {
  if (settled) return;
  if (before) { if (f > before * 0.9) { quality = Math.min(devicePixelRatio, 1.5); resize(); settled = true; return; } before = 0; }
  if (f > 0.024) { if (quality > 0.65) { before = f; quality = Math.max(0.6, quality * 0.75); resize(); } else { bloom.enabled = false; settled = true; } }
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (G.freeze) return; frameDt = raw; tick(Math.min(raw, 0.05)); render();
  if (raw < 0.25) { slow += raw; if (++frames === 90) { adapt(slow / 90); slow = frames = 0; } }
}

const NAMES = [T.c1, T.c2, T.c3, T.c4, T.c5, T.c6];
$('#chapters').innerHTML = NAMES.map((n, i) => `<li><button data-c="${i + 1}"><span>${n[0]}</span><span lang="ar">${n[1]}</span></button></li>`).join('');
const start = (n) => { A.startAudio(); if (TOUCH && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); A.sfx.ui(); go(n); cv.focus(); };
$('#chapters').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) start(+b.dataset.c); });
$('#play').onclick = $('#again').onclick = () => start(1); $('#menu').onclick = () => go(0);
window.__av = { G, pl, cam, tac, go, tick, render, U, keys, press, feed, device, adam, joy, setTouch() { TOUCH = true; touchUi(); resize(); }, get clock() { return clock; }, get waits() { return waits.size; }, renderer, get quality() { return quality; } };
go(0); document.body.classList.remove('loading'); requestAnimationFrame(loop);
