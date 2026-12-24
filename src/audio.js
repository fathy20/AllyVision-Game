// Effects and music are synthesised; Ally's voice is recorded in voices.js.
import { VOICES } from './voices.js';
let ac, out, noiseBuf, amb, padGain; const engines = [];
export const sound = { muted: false };

// iPhones mute web games while the ring switch is on silent, unless the page says it plays media.
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); let keeper;
function claimSpeaker() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iPhone */ }
  if (!APPLE) return;
  if (!keeper) { // a silent looping track keeps the media channel open on every iOS version
    const n = 8000, b = new DataView(new ArrayBuffer(44 + n)), str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); b.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); str(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
    keeper = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); keeper.loop = true; keeper.setAttribute('playsinline', '');
  }
  if (keeper.paused) keeper.play().catch(() => {});
}
/** Phones start, or later put, the sound engine to sleep. Any touch wakes it. */
function wake() { if (!ac || ac.state === 'running') return; claimSpeaker(); ac.resume().catch(() => {}); }
for (const e of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(e, wake, { capture: true, passive: true });
export const audioState = () => (ac ? ac.state : 'none');

export function startAudio() {
  claimSpeaker(); if (ac) { ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  out = ac.createDynamicsCompressor(); const master = ac.createGain(); master.gain.value = 0.8; out.connect(master).connect(ac.destination); sound.master = master;
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  amb = ac.createGain(); amb.gain.value = 0; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; loop().connect(f).connect(amb).connect(out);
  padGain = ac.createGain(); padGain.gain.value = 0; padGain.connect(out);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(padGain);
  const voices = [0, 1, 2, 3].map((i) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = i % 2 ? 'triangle' : 'sawtooth'; o.detune.value = i * 4 - 6; g.gain.value = i % 2 ? 0.1 : 0.03; o.connect(g).connect(lp); o.start(); return o; });
  const chords = [[130.8, 196, 246.9, 329.6], [110, 164.8, 261.6, 329.6], [87.3, 174.6, 220, 329.6], [98, 196, 246.9, 293.7]]; let n = 0;
  const change = () => { chords[n++ % 4].forEach((h, i) => voices[i].frequency.setTargetAtTime(h, ac.currentTime, 0.5)); }; change(); setInterval(change, 5200);
}
const loop = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(0, Math.random()); return s; };
const ramp = (p, v, t = 0.4) => p.setTargetAtTime(v, ac.currentTime, t);

function burst({ type = 'bandpass', f = 1000, q = 1, g = 0.3, d = 0.08, pan = 0 }) {
  if (!ac) return; const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), a = ac.createGain(), p = ac.createStereoPanner();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q; p.pan.value = pan; a.gain.setValueAtTime(g, ac.currentTime); a.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
  s.connect(fl).connect(a).connect(p).connect(out); s.start(0, Math.random()); s.stop(ac.currentTime + d + 0.05);
}
function tone(f, d = 0.15, g = 0.15, type = 'sine', at = 0, to = 0) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.008); a.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d + 0.05);
}
export const sfx = {
  tap: (pan = 0, big) => { burst({ f: 2600, q: 6, g: big ? 0.9 : 0.35, d: 0.05, pan }); burst({ f: 900, q: 4, g: big ? 0.5 : 0.16, d: 0.07, pan }); },
  step: () => burst({ type: 'lowpass', f: 420, g: 0.16, d: 0.09 }),
  thud: () => { tone(120, 0.28, 0.6, 'sine', 0, 45); burst({ type: 'lowpass', f: 700, g: 0.6, d: 0.14 }); },
  ok: () => [523, 659, 784].forEach((f, i) => tone(f, 0.4, 0.11, 'triangle', i * 0.09)),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.6, 0.12, 'triangle', i * 0.1)),
  power: () => { tone(180, 1.4, 0.14, 'sine', 0, 720); [523, 784, 1047].forEach((f, i) => tone(f, 0.9, 0.08, 'sine', 0.9 + i * 0.12)); },
  click: (i = 0) => tone(320 + i * 70, 0.09, 0.16, 'square'), gate: () => tone(880, 0.12, 0.1, 'triangle'), hit: () => tone(150, 0.3, 0.25, 'sawtooth', 0, 60), ui: () => tone(660, 0.07, 0.06),
};
export const ambience = (street, pad) => { if (ac) { ramp(amb.gain, street, 0.8); ramp(padGain.gain, pad, 1.6); } };

/** Engine noise placed in 3D around the listener. */
export function cars(list, head, yaw) {
  if (!ac) return; const l = ac.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (l.positionX) { l.positionX.value = head.x; l.positionY.value = head.y; l.positionZ.value = head.z; l.forwardX.value = fx; l.forwardZ.value = fz; l.forwardY.value = 0; } else { l.setPosition(head.x, head.y, head.z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  (list || []).forEach((c, i) => {
    let e = engines[i];
    if (!e) { const g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 2.5; p.rolloffFactor = 1.6; f.type = 'lowpass'; loop().connect(f).connect(g).connect(p).connect(out); e = engines[i] = { g, f, p }; }
    e.p.positionX.value = c.x; e.p.positionY.value = 0.5; e.p.positionZ.value = c.z; e.g.gain.value = 0.12 + c.v * 0.075; e.f.frequency.value = 220 + c.v * 85;
  });
  if (!list) for (const e of engines) e.g.gain.value = 0;
}

const clips = new Map(); let turn = 0, talking = [];
const clip = (text) => { if (!clips.has(text)) clips.set(text, ac.decodeAudioData(Uint8Array.from(atob(VOICES[text]), (c) => c.charCodeAt(0)).buffer)); return clips.get(text); };
/** Stops Ally mid-sentence. */
export function hush() { turn++; for (const s of talking) try { s.stop(); } catch { /* already finished */ } talking = []; }
/** Plays recorded sentences one after another and returns how long they last. */
export async function speak(parts) {
  hush(); const mine = turn; if (!ac) return 0; const buffers = await Promise.all(parts.filter((t) => VOICES[t]).map(clip)); if (mine !== turn) return 0;
  let t = ac.currentTime + 0.02; for (const b of buffers) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = 1.15; s.connect(g).connect(out); s.start(t); t += b.duration; talking.push(s); }
  return buffers.reduce((n, b) => n + b.duration, 0);
}
export function mute(m) { sound.muted = m; if (ac) sound.master.gain.value = m ? 0 : 0.8; }
// Phones pause sound when the game goes to the background.
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
