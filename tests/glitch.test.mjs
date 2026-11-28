import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Minimal Three.js stub so GlitchShader, devtools, visuals, and art/assets/player.js run in Node.
const threeStub = `
  export class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    lerpVectors(a, b, t) { return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  }
  export class Color {
    constructor(c = 0) { this.c = c; }
    setHex(c) { this.c = c; return this; }
    copy(o) { this.c = o.c; return this; }
    lerp(o, t) { if (t >= 0.5) this.c = o.c; return this; }
  }
  class Obj {
    constructor() { this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3(1, 1, 1); this.visible = true; this.userData = {}; this.children = []; this.castShadow = false; this.receiveShadow = false; }
    add(...xs) { this.children.push(...xs); }
    remove(x) { this.children = this.children.filter(c => c !== x); }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn); }
  }
  export class Group extends Obj {}
  export class Scene extends Obj {}
  export class Fog {}
  export class PerspectiveCamera extends Obj {
    constructor(fov = 70) { super(); this.fov = fov; }
    lookAt() {}
    updateProjectionMatrix() {}
  }
  export class HemisphereLight extends Obj {}
  export class DirectionalLight extends Obj { constructor() { super(); this.target = new Obj(); this.shadow = { mapSize: { set() {} }, camera: {} }; } }
  export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false; } }
  export class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }
  export class BoxGeometry extends BufferGeometry {}
  export class CylinderGeometry extends BufferGeometry {}
  export class SphereGeometry extends BufferGeometry {}
  export class RingGeometry extends BufferGeometry {}
  export class EdgesGeometry extends BufferGeometry {}
  export class MeshBasicMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } dispose() {} }
  export class MeshStandardMaterial extends MeshBasicMaterial { constructor(o = {}) { super(o); this.emissive = new Color(o.emissive); } }
  export class LineBasicMaterial extends MeshBasicMaterial {}
  export class ShaderMaterial extends MeshBasicMaterial { constructor(o = {}) { super(o); this.uniforms = o.uniforms || {}; } }
  export class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  export class Line extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  export class LineSegments extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  export class Ray { set() {} intersectBox() { return false; } }
  export class WebGLRenderer { constructor() { throw new Error('headless'); } }
  export const DoubleSide = 2;
  export const AdditiveBlending = 2;
  export const NormalBlending = 1;
  export const UniformsUtils = { merge: arr => Object.assign({}, ...arr) };
  export const UniformsLib = { fog: {} };
`;

const artStub = `import { Group } from 'three';
  export function createAsset() { const g = new Group(); g.userData = { state: { anim: 'idle', animTime: 0, speed: 0, opacity: 1 } }; return g; }`;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { shortCircuit: true, url: 'stub://three' };
    if (specifier.startsWith('three/addons/')) return { shortCircuit: true, url: 'stub://addons' };
    if (specifier.includes('/art/assets/') && !specifier.endsWith('/player.js')) return { shortCircuit: true, url: 'stub://art' };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'stub://three') return { shortCircuit: true, format: 'module', source: threeStub };
    if (url === 'stub://addons') return { shortCircuit: true, format: 'module', source: 'export class EffectComposer{} export class RenderPass{} export class ShaderPass{} export class OutputPass{}' };
    if (url === 'stub://art') return { shortCircuit: true, format: 'module', source: artStub };
    return next(url, context);
  },
});

const elems = {};
const mkEl = (tag, id = '') => ({
  tag, id, style: { opacity: '0', setProperty(k, v) { this[k] = v; } }, innerHTML: '', textContent: '', dataset: {},
  children: [], parentNode: null, classList: { classes: new Set(), toggle(c, f) { if (f) this.classes.add(c); else this.classes.delete(c); }, add(c) { this.classes.add(c); }, remove(c) { this.classes.delete(c); } },
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
  prepend(c) { c.parentNode = this; this.children.unshift(c); },
  insertBefore(c) { c.parentNode = this; this.children.unshift(c); },
  querySelector() { return mkEl('h1'); },
});
const body = mkEl('body'), head = mkEl('head');
const docEl = mkEl('html');
elems.hud = body.appendChild(mkEl('div', 'hud'));
elems.ovText = body.appendChild(mkEl('p', 'ovText'));
Object.assign(globalThis, {
  window: globalThis, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  addEventListener() {},
  document: {
    head, body, documentElement: docEl,
    getElementById: id => elems[id] || mkEl('div', id),
    createElement: tag => mkEl(tag),
  },
});

const {
  DEFAULT_GLITCH_CONFIG,
  glitchConfig,
  applyGlitchPreset,
  resetGlitchConfig,
  exportGlitchConfig,
  onGlitchConfigChange,
} = await import('../js/glitchConfig.js');
const { GlitchShader } = await import('../js/glitchShader.js');
const { createChordDetector } = await import('../js/features/devtools.js');
const { createAsset: createPlayer } = await import('../art/assets/player.js');
const { S } = await import('../js/state.js');
const { glitchPass } = await import('../js/scene.js');
const { updateVisuals } = await import('../js/visuals.js');

// 1. Default config removes constant full-screen glitch while keeping flashes, player, and text glitch
assert.equal(DEFAULT_GLITCH_CONFIG.screenAmbient.enabled, false);
assert.equal(DEFAULT_GLITCH_CONFIG.screenAmbient.spikesEnabled, false);
assert.equal(DEFAULT_GLITCH_CONFIG.screenShader.rgbSplitBase, 0);
assert.equal(DEFAULT_GLITCH_CONFIG.screenFlash.enabled, true);
assert.equal(DEFAULT_GLITCH_CONFIG.player.enabled, true);
assert.equal(DEFAULT_GLITCH_CONFIG.text.enabled, true);

// 2. Presets and reset + listeners
let notifications = 0;
const unsub = onGlitchConfigChange(() => { notifications++; });
assert.equal(applyGlitchPreset('classic'), true);
assert.equal(glitchConfig.screenAmbient.enabled, true);
assert.equal(glitchConfig.screenAmbient.spikesEnabled, true);
assert.equal(glitchConfig.screenShader.rgbSplitBase, 0.0012);
assert.equal(glitchConfig.player.enabled, false);
assert.equal(notifications, 1);

assert.equal(applyGlitchPreset('playerOnly'), true);
assert.equal(glitchConfig.screenFlash.enabled, false);
assert.equal(glitchConfig.screenAmbient.enabled, false);
assert.equal(glitchConfig.player.enabled, true);
assert.equal(glitchConfig.text.enabled, true);

resetGlitchConfig();
assert.deepEqual(glitchConfig, DEFAULT_GLITCH_CONFIG);
assert.equal(notifications, 3);
assert.deepEqual(JSON.parse(exportGlitchConfig()), DEFAULT_GLITCH_CONFIG);
unsub();

// 3. GlitchShader uniforms & parameterization
for (const u of ['amount', 'time', 'uSliceAmount', 'uSliceBands', 'uRgbAmount', 'uRgbBase', 'uNoiseAmount', 'uScanlineAmount', 'uTintAmount']) {
  assert.ok(u in GlitchShader.uniforms, `missing uniform ${u}`);
  assert.ok(GlitchShader.fragmentShader.includes(u), `shader missing ${u}`);
}

// 4. L+T+1 chord detector (order-independent, rising-edge, latches until release)
const chord = createChordDetector(['KeyL', 'KeyT', 'Digit1']);
const held = new Set();
held.add('KeyL');
assert.equal(chord.update(held), false);
held.add('KeyT');
assert.equal(chord.update(held), false);
held.add('Digit1');
assert.equal(chord.update(held), true);  // rising edge!
assert.equal(chord.update(held), false); // latched while all 3 held
held.delete('KeyT');
assert.equal(chord.update(held), false); // released one key -> re-arms
held.add('KeyT');
assert.equal(chord.update(held), true);  // triggers again on next simultaneous hold

// 5. Visuals screen glitch behavior: clean by default at idle, spikes on flash, classic restores ambient
resetGlitchConfig();
S.L = { delay: 3 };
S.history = [{ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }];
S.desync = 0.5;
S.glitch = 0;
S.spike = 0;
updateVisuals(0.016, 1.0);
assert.equal(glitchPass.uniforms.amount.value, 0, 'idle screen glitch should be 0 with default config');

S.glitch = 1.0;
updateVisuals(0.016, 1.1);
assert.ok(glitchPass.uniforms.amount.value > 0.9, 'big screen flash should still fire on S.glitch');

applyGlitchPreset('classic');
S.glitch = 0;
S.spike = 0;
updateVisuals(0.016, 1.2);
assert.ok(glitchPass.uniforms.amount.value > 0, 'classic preset restores ambient screen glitch');
assert.equal(glitchPass.uniforms.uRgbBase.value, 0.0012);
resetGlitchConfig();

// 6. Player glitch asset shader hooks & update()
const playerGroup = createPlayer();
const compiledUniforms = [];
playerGroup.traverse(o => {
  if (o.material && typeof o.material.onBeforeCompile === 'function') {
    const fakeShader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>\n',
      fragmentShader: '#include <common>\n#include <emissivemap_fragment>\n',
    };
    o.material.onBeforeCompile(fakeShader);
    assert.ok(fakeShader.vertexShader.includes('uPlayerGlitch'));
    assert.ok(fakeShader.fragmentShader.includes('uScanBars'));
    compiledUniforms.push(fakeShader.uniforms);
  }
});
assert.ok(compiledUniforms.length >= 3, 'player armor/suit/accent should attach glitch shader');

playerGroup.userData.update(1.5, {
  desync: 0.75,
  rawGlitch: 0.5,
  glitch: 0.5,
  color: 0x00f0ff,
  corrupt: false,
  sinceSnap: 0.1,
  playerGlitchCfg: { ...DEFAULT_GLITCH_CONFIG.player, enabled: true, intensity: 1.2 },
});
assert.ok(compiledUniforms[0].uPlayerGlitch.value > 0, 'player glitch uniform active when enabled');

playerGroup.userData.update(1.6, {
  desync: 0.75,
  rawGlitch: 0.5,
  glitch: 0.5,
  color: 0x00f0ff,
  corrupt: false,
  sinceSnap: 0.1,
  playerGlitchCfg: { ...DEFAULT_GLITCH_CONFIG.player, enabled: false },
});
assert.equal(compiledUniforms[0].uPlayerGlitch.value, 0, 'player glitch uniform zeroed when disabled');

console.log('glitch.test.mjs passed');
