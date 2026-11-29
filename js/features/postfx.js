// Final-look post-processing: a subtle half-res bloom plus a per-theme colour grade + mild vignette + light grain.
// Inserted into the composer from js/scene.js AFTER the RenderPass and BEFORE the glitch pass, so the order is:
//   RenderPass -> UnrealBloom -> Grade -> Glitch -> OutputPass
// Readability first: strongly saturated, bright pixels (magenta hazards, amber buttons, cyan echo) are protected
// from the grade and mostly from the vignette, so they keep their exact hue and punch.
// Debug: window.__oosPostFx = { enabled, toggle() }. No key bindings.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { composer, renderer, glitchPass } from '../scene.js';
import { S } from '../state.js';
import { on } from '../events.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uContrast: { value: 1.0 },
    uSat: { value: 1.0 },
    uVignette: { value: 0.12 },
    uGrain: { value: 0.0 },
    uProtect: { value: 0.9 },
    uTime: { value: 0.0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform float uContrast;
    uniform float uSat;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uProtect;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 src = texture2D(tDiffuse, vUv);
      // the composer buffer is linear; grade in an approximate display (gamma 2.2) space
      vec3 orig = pow(max(src.rgb, vec3(0.0)), vec3(1.0 / 2.2));
      vec3 c = orig;

      // lift / gamma / gain
      c = c * uGain + uLift * (1.0 - c);
      c = pow(max(c, vec3(0.0)), 1.0 / max(uGamma, vec3(0.01)));
      // contrast around a mid-grey pivot
      c = (c - 0.45) * uContrast + 0.45;
      // saturation
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = max(c, vec3(0.0));

      // protect neon / hazard colours: highly saturated AND bright pixels keep their original look
      float mx = max(orig.r, max(orig.g, orig.b));
      float mn = min(orig.r, min(orig.g, orig.b));
      float sat = (mx - mn) / max(mx, 1e-4);
      float protect = smoothstep(0.55, 0.9, sat) * smoothstep(0.35, 0.75, mx) * uProtect;
      c = mix(c, orig, protect);

      // mild vignette (weaker on protected pixels)
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.85);
      float r = length(d) * 1.414;
      c *= 1.0 - uVignette * smoothstep(0.45, 1.25, r) * (1.0 - 0.6 * protect);

      // very light film grain, strongest in the mid-tones
      if (uGrain > 0.0) {
        float n = hash(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5;
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c += n * uGrain * (1.0 - abs(lum * 2.0 - 1.0) * 0.7);
      }

      gl_FragColor = vec4(pow(max(c, vec3(0.0)), vec3(2.2)), src.a);
    }`,
};

// [lift r,g,b, gamma r,g,b, gain r,g,b, contrast, saturation, vignette, grain, bloomStrength, bloomRadius, bloomThreshold]
const LOOKS = {
  neutral: [0, 0, 0,          1, 1, 1,          1, 1, 1,          1.00, 1.00, 0.12, 0.010, 0.18, 0.35, 0.92],
  meadow:  [0.012, 0.006, 0,  1.02, 1.0, 0.97,  1.04, 1.01, 0.95, 1.05, 1.12, 0.16, 0.010, 0.18, 0.40, 0.92],
  desert:  [0.028, 0.0, 0.04, 1.0, 0.98, 0.98,  1.06, 0.98, 0.90, 1.06, 1.06, 0.22, 0.014, 0.24, 0.45, 0.88],
  winter:  [0.0, 0.012, 0.03, 0.98, 1.0, 1.03,  0.93, 1.00, 1.06, 1.04, 0.92, 0.20, 0.012, 0.16, 0.40, 0.96],
  boss:    [-0.022, -0.02, -0.014, 1.0, 1.02, 1.03, 0.96, 1.03, 1.05, 1.10, 1.05, 0.24, 0.012, 0.32, 0.45, 0.58],
};
const N = LOOKS.neutral.length;
const cur = LOOKS.neutral.slice();
let target = LOOKS.neutral;
let snapNext = true;      // the very first level appears already graded (no fade from neutral at boot)

function lookFor(level) {
  if (!level) return LOOKS.neutral;
  if (level.theme && LOOKS[level.theme]) return LOOKS[level.theme];
  if (!level.theme && level.boss) return LOOKS.boss;
  return LOOKS.neutral;
}

let bloomPass = null, gradePass = null, enabled = true;

function setBloomSize() {
  if (!bloomPass || !renderer) return;
  const pr = renderer.getPixelRatio();
  // half resolution (UnrealBloomPass halves again internally for its first mip)
  bloomPass.setSize(Math.max(1, Math.round(innerWidth * pr * 0.5)), Math.max(1, Math.round(innerHeight * pr * 0.5)));
}

function apply() {
  if (!gradePass) return;
  const u = gradePass.uniforms;
  u.uLift.value.set(cur[0], cur[1], cur[2]);
  u.uGamma.value.set(cur[3], cur[4], cur[5]);
  u.uGain.value.set(cur[6], cur[7], cur[8]);
  u.uContrast.value = cur[9];
  u.uSat.value = cur[10];
  u.uVignette.value = cur[11];
  u.uGrain.value = cur[12];
  if (bloomPass) {
    bloomPass.strength = cur[13];
    bloomPass.radius = cur[14];
    bloomPass.threshold = cur[15];
  }
}

if (composer && renderer) {
  try {
    const pr = renderer.getPixelRatio();
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth * pr * 0.5, innerHeight * pr * 0.5), 0.18, 0.35, 0.92);
    gradePass = new ShaderPass(GradeShader);
    let idx = composer.passes.indexOf(glitchPass);
    if (idx < 0) idx = Math.max(1, composer.passes.length - 1);   // fallback: just before OutputPass
    composer.insertPass(bloomPass, idx);
    composer.insertPass(gradePass, idx + 1);
    setBloomSize();          // insertPass sized the bloom at full res; drop it back to half
    addEventListener('resize', setBloomSize);   // runs after scene.js's composer.setSize (registered earlier)
    apply();
  } catch (e) {
    console.warn('postfx disabled:', e);
    if (bloomPass) { const i = composer.passes.indexOf(bloomPass); if (i >= 0) composer.passes.splice(i, 1); }
    if (gradePass) { const i = composer.passes.indexOf(gradePass); if (i >= 0) composer.passes.splice(i, 1); }
    bloomPass = null; gradePass = null;
  }
}

on('levelStart', (d) => {
  target = lookFor((d && d.level) || S.L);
  if (snapNext) {
    for (let i = 0; i < N; i++) cur[i] = target[i];
    snapNext = false;
    apply();
  }
});

export function tick(dt, t) {
  if (!gradePass) return;
  gradePass.uniforms.uTime.value = t;
  const k = 1 - Math.exp(-dt * 2.5);    // ~1 s to settle
  let moving = false;
  for (let i = 0; i < N; i++) {
    const diff = target[i] - cur[i];
    if (diff === 0) continue;
    moving = true;
    if (diff > 1e-4 || diff < -1e-4) cur[i] += diff * k;
    else cur[i] = target[i];
  }
  if (moving) apply();
}

function setEnabled(v) {
  enabled = !!v;
  if (bloomPass) bloomPass.enabled = enabled;
  if (gradePass) gradePass.enabled = enabled;
}

window.__oosPostFx = {
  get enabled() { return enabled; },
  set enabled(v) { setEnabled(v); },
  toggle() { setEnabled(!enabled); return enabled; },
};
