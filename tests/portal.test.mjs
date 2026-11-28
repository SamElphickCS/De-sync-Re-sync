import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Minimal Three.js + art/asset hooks so real js/features/portal.js runs in Node without WebGL.
const threeStub = `
  export class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    lerpVectors(a, b, t) { return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
  }
  export class Color { constructor(c = 0) { this.c = c; } setHex(c) { this.c = c; return this; } copy(o) { this.c = o.c; return this; } }
  class Obj {
    constructor() { this.position = new Vector3(); this.rotation = new Vector3(); this.scale = new Vector3(1, 1, 1); this.visible = true; this.userData = {}; this.children = []; }
    add(...xs) { this.children.push(...xs); }
    remove(x) { this.children = this.children.filter(c => c !== x); }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn); }
  }
  export class Group extends Obj {}
  export class Scene extends Obj {}
  export class Fog {}
  export class PerspectiveCamera extends Obj {
    constructor(fov = 70) { super(); this.fov = fov; this.lookedAt = null; }
    lookAt(v) { this.lookedAt = v.clone(); }
    updateProjectionMatrix() {}
  }
  export class HemisphereLight extends Obj {}
  export class DirectionalLight extends Obj { constructor() { super(); this.target = new Obj(); this.shadow = { mapSize: { set() {} }, camera: {} }; } }
  export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false; } }
  export class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(k, v) { this.attributes[k] = v; } dispose() {} }
  export class RingGeometry extends BufferGeometry {}
  export class MeshBasicMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } dispose() {} }
  export class LineBasicMaterial extends MeshBasicMaterial {}
  export class Mesh extends Obj {}
  export class Line extends Obj {}
  export class Ray { set() {} intersectBox() { return false; } }
  export class WebGLRenderer { constructor() { throw new Error('headless'); } }
  export const DoubleSide = 2;
`;
const artStub = `import { Group } from 'three';
  export function createAsset() { const g = new Group(); g.userData = { state: { anim: 'idle', animTime: 0, speed: 0, opacity: 1 } }; return g; }`;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { shortCircuit: true, url: 'stub://three' };
    if (specifier.startsWith('three/addons/')) return { shortCircuit: true, url: 'stub://addons' };
    if (specifier.includes('/art/assets/')) return { shortCircuit: true, url: 'stub://art' };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'stub://three') return { shortCircuit: true, format: 'module', source: threeStub };
    if (url === 'stub://addons') return { shortCircuit: true, format: 'module', source: 'export class EffectComposer{} export class RenderPass{} export class ShaderPass{} export class OutputPass{}' };
    if (url === 'stub://art') return { shortCircuit: true, format: 'module', source: artStub };
    return next(url, context);
  },
});

// Minimal browser globals before importing game modules
const elems = {};
const mkEl = (tag, id = '') => ({
  tag, id, style: { opacity: '0' }, innerHTML: '', textContent: '', dataset: {},
  children: [], parentNode: null, classList: { toggle() {}, add() {}, remove() {} },
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
  prepend(c) { c.parentNode = this; this.children.unshift(c); },
  insertBefore(c) { c.parentNode = this; this.children.unshift(c); },
  querySelector() { return mkEl('h1'); },
});
const body = mkEl('body'), head = mkEl('head');
elems.hud = body.appendChild(mkEl('div', 'hud'));
elems.ovText = body.appendChild(mkEl('p', 'ovText'));
Object.assign(globalThis, {
  window: globalThis, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  addEventListener() {},
  document: {
    head, body,
    getElementById: id => elems[id] || mkEl('div', id),
    createElement: tag => { const el = mkEl(tag); return el; },
  },
});

const { S } = await import('../js/state.js');
const { emit } = await import('../js/events.js');
const { camera, player, ghost } = await import('../js/scene.js');
const { cameraOverride } = await import('../js/visuals.js');
const { updateAnimations } = await import('../js/anim.js');
const { playerArt, echoArt } = await import('../js/characters.js');
const portal = await import('../js/features/portal.js');

const flashEl = body.children.find(c => c.id === 'portalFlash');
assert.ok(flashEl, 'portalFlash element inserted before #hud');

function setupWin(state = 'won') {
  S.L = { name: 'TEST', delay: 3 };
  S.state = state;
  S.pos.set(-0.4, 0, 23.0);
  S.vel.set(0, 0, 5);
  S.echo = { t: 0, x: -0.6, y: 0, z: 18.0, vx: 0, vy: 0, vz: 5 };
  S.exitPos.set(0, 0, 24);
  S.exitMesh = { userData: { state: { activated: false } } };
  S.exitLight = { intensity: 12, distance: 10 };
  camera.position.set(0, 3.9, 17);
  camera.fov = 70;
  emit('win', { index: 0 });
}

// 1. Natural 1.3 s portal warp lifecycle
setupWin('won');
assert.equal(S.exitMesh.userData.state.activated, true);
assert.equal(typeof cameraOverride.fn, 'function');

let sawImplode = false, sawMaxFov = 70, lightAt72 = 0;
for (let i = 0; i < 65; i++) {
  cameraOverride.fn(camera);
  portal.tick(0.02);
  updateAnimations(0.02);
  const t = (i + 1) * 0.02;
  if (Math.abs(t - 0.20) < 0.015) assert.equal(playerArt.userData.state.anim, 'run');
  if (Math.abs(t - 0.40) < 0.015) assert.equal(playerArt.userData.state.anim, 'victory');
  if (t > 0.58 && t < 0.65) {
    assert.ok(player.scale.x < 1 && player.scale.z > 1, 'player stretches along Z while narrowing');
    sawImplode = true;
  }
  if (Math.abs(t - 0.72) < 0.015) lightAt72 = S.exitLight.intensity;
  if (t >= 0.70) assert.equal(ghost.visible, false, 'echo vanishes by 0.70s');
  if (t >= 0.78) assert.equal(player.visible, false, 'player vanishes by 0.78s');
  sawMaxFov = Math.max(sawMaxFov, camera.fov);
  assert.ok(camera.lookedAt.z > camera.position.z, 'camera lookAt stays ahead of camera without flipping');
  if (t >= 0.40) assert.ok(camera.lookedAt.z > S.exitPos.z, 'camera lookAt aims past portal before dive');
}
assert.ok(sawImplode);
assert.ok(lightAt72 > 40, `exitLight peaks near 0.72s (got ${lightAt72})`);
assert.equal(S.exitLight.intensity, 0, 'exitLight dims to 0 after core flash');
assert.ok(camera.position.z > S.exitPos.z, 'camera passes through portal ring');
assert.ok(sawMaxFov > 100, `FOV warp widens past 100 (got ${sawMaxFov})`);
assert.equal(flashEl.style.opacity, 1);

// 2. levelStart after natural warp resets transforms and fades out flash over 0.45 s
S.state = 'play';
emit('levelUnload');
emit('levelStart', { index: 1 });
assert.equal(cameraOverride.fn, null);
assert.deepEqual([player.scale.x, player.scale.y, player.scale.z], [1, 1, 1]);
assert.equal(player.visible, true);
assert.deepEqual([ghost.scale.x, ghost.scale.y, ghost.scale.z], [1, 1, 1]);
assert.equal(ghost.visible, true);
assert.equal(camera.fov, 70);
assert.equal(flashEl.style.opacity, 1);
portal.tick(0.25);
assert.ok(flashEl.style.opacity > 0 && flashEl.style.opacity < 1);
portal.tick(0.25);
assert.equal(flashEl.style.opacity, 0);

// 3. Early abort (R restart at t=0.2s) immediately hides flash without fade-out
setupWin('won');
portal.tick(0.2);
S.state = 'play';
emit('levelUnload');
emit('levelStart', { index: 0 });
assert.equal(cameraOverride.fn, null);
assert.equal(flashEl.style.opacity, 0);

// 4. Final level transition to 'end' overlay cleans up immediately in tick()
setupWin('won');
portal.tick(0.8);
S.state = 'end';
portal.tick(0.02);
assert.equal(cameraOverride.fn, null);
assert.equal(flashEl.style.opacity, 0);
assert.equal(player.visible, true);
assert.equal(echoArt.userData.state.opacity, 1);

console.log('portal.test.mjs: all assertions passed');
