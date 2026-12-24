// Live vision: what the headset cameras see, drawn beside the touch matrix.
import * as THREE from 'three';
import { U } from './perception.js';

const RECT = /* glsl */`
uniform sampler2D map; uniform vec2 size; varying vec2 vUv;
void main(){
  vec2 q = abs(vUv - .5)*size - size*.5 + 14.;
  if (length(max(q, 0.)) > 14.) discard;
  gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DEPTH = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix*p;
    #endif
    p = modelViewMatrix*p; vD = -p.z; gl_Position = projectionMatrix*p; }`,
  fragmentShader: `varying float vD; void main(){ float k = 1. - smoothstep(.6, 9., vD);
    vec3 c = mix(vec3(.004,.01,.05), vec3(.03,.16,.8), smoothstep(0., .45, k)); c = mix(c, vec3(1.,.42,.04), smoothstep(.4, .75, k)); c = mix(c, vec3(1.5,1.2,.6), smoothstep(.78, 1., k)); gl_FragColor = vec4(c, 1.); }`,
});

export class Feed {
  constructor(renderer, scene, light = false) { // light: fewer, smaller pictures for phones
    this.r = renderer; this.scene = scene; this.cam = new THREE.PerspectiveCamera(56, 16 / 9, 0.12, 60); this.clock = 0; this.rate = light ? 1 / 8 : 1 / 15;
    const o = { type: THREE.HalfFloatType, samples: light ? 0 : 4 }; this.view = new THREE.WebGLRenderTarget(light ? 384 : 576, light ? 216 : 324, o); this.depth = new THREE.WebGLRenderTarget(light ? 256 : 384, light ? 144 : 216, o);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null }, size: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: RECT, depthTest: false, depthWrite: false }));
    this.quad.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.quad); this.sky = new THREE.Color(); this.keep = [new THREE.Color(), new THREE.Color()];
  }
  aim(head, yaw, pitch, fov) { this.cam.position.copy(head); this.cam.rotation.set(pitch, yaw, 0, 'YXZ'); if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } this.cam.updateMatrixWorld(); }

  /** Renders the scene as a camera would see it: full daylight, without Adam himself. */
  shoot(dt, hide, skyHex, withDepth) {
    this.clock -= dt; if (this.clock > 0) return; this.clock = this.rate;
    const { r, scene } = this, sight = U.uSight.value, shown = hide.visible, bg = scene.background, fog = scene.fog.color;
    this.keep[0].copy(bg); this.keep[1].copy(fog); bg.setHex(skyHex); fog.copy(bg); hide.visible = false; U.uSight.value = 1; r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.view); r.render(scene, this.cam);
    if (withDepth) { bg.setRGB(0.004, 0.01, 0.05); scene.overrideMaterial = DEPTH; r.setRenderTarget(this.depth); r.render(scene, this.cam); scene.overrideMaterial = null; }
    r.setRenderTarget(null); hide.visible = shown; U.uSight.value = sight; bg.copy(this.keep[0]); fog.copy(this.keep[1]);
  }
  /** Draws a finished picture under a transparent element of the page. */
  put(target, el) {
    const b = el.getBoundingClientRect(), { r } = this; if (b.width < 2) return; const u = this.quad.material.uniforms; u.map.value = target.texture; u.size.value.set(b.width, b.height);
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.setViewport(b.left, innerHeight - b.bottom, b.width, b.height); r.render(this.flat, this.cam); r.setViewport(0, 0, innerWidth, innerHeight); r.autoClear = auto;
  }

  /** Marks what the camera recognised, in the bracket style of the project deck. */
  marks(cv, list, alpha = 1) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, p = new THREE.Vector3(); x.clearRect(0, 0, W, H); x.globalAlpha = alpha; x.lineWidth = 4; x.lineCap = 'round';
    for (const { k, d } of list) {
      let a = 1, b = 1, c = -1, e = -1, front = true;
      for (let i = 0; i < 8; i++) { p.set(i & 1 ? k.x1 : k.x0, i & 2 ? Math.min(k.y1, 2.6) : k.y0, i & 4 ? k.z1 : k.z0).project(this.cam); if (p.z > 1) front = false; a = Math.min(a, p.x); c = Math.max(c, p.x); b = Math.min(b, p.y); e = Math.max(e, p.y); }
      if (!front) continue; const X0 = Math.max(8, (a * 0.5 + 0.5) * W), X1 = Math.min(W - 8, (c * 0.5 + 0.5) * W), Y0 = Math.max(34, (0.5 - e * 0.5) * H), Y1 = Math.min(H - 8, (0.5 - b * 0.5) * H), w = X1 - X0, h = Y1 - Y0; if (w < 14 || h < 14) continue;
      const s = Math.min(26, w * 0.32, h * 0.32); x.strokeStyle = '#4fb4ff'; x.beginPath();
      for (const [px, py, sx, sy] of [[X0, Y0, 1, 1], [X1, Y0, -1, 1], [X0, Y1, 1, -1], [X1, Y1, -1, -1]]) { x.moveTo(px + sx * s, py); x.lineTo(px, py); x.lineTo(px, py + sy * s); } x.stroke();
      const t = `${k.label[0].split(',')[0]}  ${d.toFixed(1)} m`; x.font = '600 21px "Segoe UI", sans-serif'; const tw = x.measureText(t).width + 16, tx = Math.min(Math.max(4, X0 - 2), W - tw - 4); x.fillStyle = '#0a1222e0'; x.beginPath(); x.roundRect(tx, Y0 - 33, tw, 28, 7); x.fill(); x.fillStyle = '#eef3fb'; x.fillText(t, tx + 8, Y0 - 12);
    }
    x.globalAlpha = 1;
  }
}
