import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Minimal Three.js + art/asset stubs so real game + boss + physics modules run in Node without WebGL.
const threeStub = `
  export class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    lerp(v, t) { return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t); }
    lerpVectors(a, b, t) { return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); }
    normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.set(this.x / l, this.y / l, this.z / l); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  }
  export class Quaternion { setFromAxisAngle() { return this; } copy() { return this; } }
  export class Color { constructor(c = 0) { this.c = c; } setHex(c) { this.c = c; return this; } copy(o) { this.c = o.c; return this; } }
  class Obj {
    constructor() {
      this.position = new Vector3(); this.rotation = new Vector3(); this.quaternion = new Quaternion();
      this.scale = new Vector3(1, 1, 1); this.visible = true; this.userData = {}; this.children = []; this.parent = null;
    }
    add(...xs) { for (const x of xs) { x.parent = this; this.children.push(x); } }
    remove(x) { this.children = this.children.filter(c => c !== x); if (x) x.parent = null; }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn); }
    lookAt() {}
  }
  export class Group extends Obj {}
  export class Scene extends Obj {}
  export class Fog { constructor(c = 0, near = 1, far = 100) { this.color = new Color(c); this.near = near; this.far = far; } }
  export class PerspectiveCamera extends Obj {
    constructor(fov = 70) { super(); this.fov = fov; }
    updateProjectionMatrix() {}
  }
  export class HemisphereLight extends Obj { constructor(c = 0, g = 0, i = 1) { super(); this.color = new Color(c); this.groundColor = new Color(g); this.intensity = i; } }
  export class PointLight extends Obj { constructor(c = 0) { super(); this.color = new Color(c); } }
  export class DirectionalLight extends Obj { constructor(c = 0, i = 1) { super(); this.color = new Color(c); this.intensity = i; this.target = new Obj(); this.shadow = { mapSize: { set() {} }, camera: {} }; } }
  export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false; } }
  export class BufferGeometry {
    constructor() { this.attributes = {}; }
    setAttribute(k, v) { this.attributes[k] = v; }
    setFromPoints() { return this; }
    dispose() {}
  }
  export class BoxGeometry extends BufferGeometry {}
  export class PlaneGeometry extends BufferGeometry {}
  export class RingGeometry extends BufferGeometry {}
  export class MeshBasicMaterial { constructor(o = {}) { Object.assign(this, o); this.color = new Color(o.color); } dispose() {} }
  export class MeshStandardMaterial extends MeshBasicMaterial {}
  export class LineBasicMaterial extends MeshBasicMaterial {}
  export class Mesh extends Obj { constructor(g, m) { super(); this.geometry = g; this.material = m; } }
  export class Line extends Obj {}
  export class Ray { set() {} intersectBox() { return false; } }
  export class WebGLRenderer { constructor() { throw new Error('headless'); } }
  export const DoubleSide = 2;
  export const AdditiveBlending = 2;
  export const SRGBColorSpace = 'srgb';
`;
const artStub = `import { Group } from 'three';
  export function createAsset() { const g = new Group(); g.userData = { state: { anim: 'idle', animTime: 0, speed: 0, opacity: 1, pressed: false } }; return g; }`;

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

// Minimal DOM globals
const elems = {};
const mkEl = (tag, id = '') => {
  const classes = new Set();
  const el = {
    tag, id, style: { opacity: '0', display: 'none', width: '100%' }, innerHTML: '', textContent: '', dataset: {},
    children: [], parentNode: null, offsetWidth: 0,
    classList: {
      toggle(c, v) { if (v === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (v) classes.add(c); else classes.delete(c); },
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      contains(c) { return classes.has(c); },
    },
    appendChild(c) { c.parentNode = el; el.children.push(c); return c; },
    append(...cs) { cs.forEach(c => el.appendChild(c)); },
    prepend(c) { c.parentNode = el; el.children.unshift(c); },
    insertBefore(c) { c.parentNode = el; el.children.unshift(c); },
    querySelector(sel) {
      if (!el._q) el._q = {};
      if (!el._q[sel]) el._q[sel] = mkEl('div', sel);
      return el._q[sel];
    },
  };
  return el;
};
const body = mkEl('body'), head = mkEl('head');
for (const id of ['hud', 'lvlname', 'delay', 'hint', 'overlay', 'ovText', 'ovMenu', 'ovGo', 'banner', 'buffer', 'barfill', 'echoWarn']) {
  elems[id] = body.appendChild(mkEl('div', id));
}
Object.assign(globalThis, {
  window: globalThis, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  addEventListener() {},
  document: {
    head, body,
    getElementById: id => elems[id] || mkEl('div', id),
    createElement: tag => mkEl(tag),
  },
});

const { S } = await import('../js/state.js');
const { STEP } = await import('../js/config.js');
const { on } = await import('../js/events.js');
const { loadLevel } = await import('../js/game.js');
const { physStep } = await import('../js/physics.js');
const { toggleTemporalAnchor, stepSpatialDesync, toggleUnderclock } = await import('../js/desync.js');
const { cameraOverride } = await import('../js/visuals.js');
await import('../js/features/boss.js');
await import('../js/features/bossfx.js');
await import('../js/features/portal.js');

const boss = window.__oosBoss;
const bossFx = window.__oosBossFx;

const hits = [];
let deaths = 0;
let wins = 0;
on('bossHit', e => hits.push(e));
on('bossDeath', () => deaths++);
on('win', () => wins++);

function stepSec(sec) {
  const n = Math.round(sec / STEP);
  for (let i = 0; i < n; i++) physStep(STEP);
}

// 1. Load Level 4 (main pack index 3)
loadLevel(3, 'main');
assert.equal(boss.stage, 'intro', 'starts in intro stage');
assert.equal(boss.activeButton, null, 'no buttons in intro');

// 2. Auto-unfold -> fold_square; sprint straight ahead and confirm player never falls through unfolding floor
stepSec(0.4);
assert.equal(boss.stage, 'fold_square', 'transitions to fold_square automatically without sword');

S.keys.add('KeyW');
S.keys.add('ShiftLeft');
S.yaw = Math.PI; // face +Z
let minY = Infinity;
let sawExpandedMidFold = false;
for (let i = 0; i < Math.round(5.0 / STEP); i++) {
  physStep(STEP);
  if (boss.stage === 'fold_square') {
    if (S.pos.y < minY) minY = S.pos.y;
    if (boss.lowerSolid.max.x >= 9.0) sawExpandedMidFold = true;
  } else {
    break;
  }
  assert.equal(S.failCount, 0, 'player must not fall and die during floor unfold');
}
S.keys.clear();
assert.ok(minY >= -0.001, `player never fell below floor during unfold (minY=${minY})`);
assert.ok(sawExpandedMidFold, 'lowerSolid expands progressively while floor is still unfolding');

// 3. Boss rises and upper partitioned octagon drops from sky + 12 ramps spawned
assert.equal(boss.stage, 'fold_arena', 'boss rises directly after floor unfold');
assert.equal(boss.botCount, 2, 'initial enemies deploy when boss rises');
assert.equal(boss.activeButton, null, 'no buttons before abilities are used');
assert.equal(S.solids.filter(s => Boolean(s.oct)).length, 2, 'lower and upper octagon solids present');
assert.equal(S.solids.filter(s => Boolean(s.ramp)).length, 12, '4 lower and 8 upper ramps present');

// Finish sky-drop & boss rise animation
stepSec(1.6);
assert.equal(boss.stage, 'boss_fight', 'enters boss_fight after rise');
assert.equal(boss.activeButton, null, 'still no button before [1] and [3]');

// Verify [3] alone before [1] does NOT spawn Button 1
toggleUnderclock();
stepSec(0.2);
toggleUnderclock();
assert.equal(boss.activeButton, null, 'using [3] before [1] does not reveal Button 1');

// 4. Use [1] temporal snap (evade enemies)
toggleTemporalAnchor();
S.pos.set(-5.0, 0, -3.0);
stepSec(0.5);
toggleTemporalAnchor(); // snap!
assert.equal(boss.usedTemporal, true, 'temporal snap registered');
assert.equal(boss.activeButton, null, 'Button 1 still hidden until escaping cage with [3]');

// 5. Wait for boss to cast laser cage
S.pos.set(-5.5, 0, 0);
for (let i = 0; i < Math.round(6.0 / STEP); i++) {
  physStep(STEP);
  if (boss.activeAttack?.kind === 'cage') break;
}
assert.equal(boss.activeAttack?.kind, 'cage', 'boss prioritizes laser cage after [1]');

// Confirm player cannot walk out without [3] and Button 1 stays hidden
const cageCx = boss.activeAttack.cx;
const cageCz = boss.activeAttack.cz;
const cageR = boss.activeAttack.r;
S.pos.set(cageCx, 0, cageCz);
S.yaw = -Math.PI / 2; // +X
S.keys.add('KeyW');
stepSec(0.6);
S.keys.clear();
assert.ok(S.pos.x < cageCx + cageR, 'cage wall blocks player without [3]');
assert.equal(boss.activeButton, null, 'Button 1 stays hidden while trapped');

// Phase out of the cage with [3] underclock
toggleUnderclock();
S.keys.add('KeyW');
stepSec(0.6);
S.keys.clear();
toggleUnderclock();
assert.equal(boss.escapedCage, true, 'escaping cage with [3] registered');
assert.ok(boss.activeButton && boss.activeButton.idx === 1, 'Button 1 revealed on main platform');
assert.equal(boss.activeButton.y, 0, 'Button 1 is on the main platform');
assert.equal(boss.slingshotActive, false, 'slingshot platform does not spawn before Button 1 is pressed');

// 6. Press Button 1 -> explosion + 50% HP + slingshot box, higher platform & Button 2 spawn
S.pos.set(boss.activeButton.x, boss.activeButton.y, boss.activeButton.z);
physStep(STEP);
assert.equal(boss.buttonsPressed, 1, 'Button 1 recorded');
assert.equal(hits.length, 1, 'bossHit emitted for Button 1');
assert.equal(hits[0].hp, 0.5, 'Button 1 reduces boss HP to 50%');
assert.equal(bossFx.hp, '50%', 'HUD bar reflects 50% HP');
assert.equal(boss.slingshotActive, true, 'slingshot box and higher platform spawned after Button 1');
assert.ok(boss.activeButton && boss.activeButton.idx === 2, 'Button 2 spawned');
assert.ok(boss.activeButton.y > 2.0, 'Button 2 is on the higher platform');

// 7. Verify real [2] slingshot from the climbable box onto the higher platform
S.pos.set(5.8, 1.15, -4.0);
S.vel.set(0, 0, 0);
S.grounded = true;
S.lastSnap = -9;
stepSpatialDesync(); // pin spatial anchor on top of the 1.15m box
S.pos.set(6.3, 0, -8.0); // drop down behind the box
S.grounded = true;
stepSpatialDesync(); // launch slingshot!

let landedOnHighPlat = false;
for (let i = 0; i < Math.round(1.6 / STEP); i++) {
  physStep(STEP);
  if (S.grounded && Math.abs(S.pos.y - 2.7) < 0.05 && S.pos.x >= 3.5 && S.pos.x <= 9.5 && S.pos.z >= 2.0 && S.pos.z <= 9.0) {
    landedOnHighPlat = true;
    break;
  }
}
assert.ok(landedOnHighPlat, `slingshot from box lands on higher platform (ended at ${S.pos.x.toFixed(2)}, ${S.pos.y.toFixed(2)}, ${S.pos.z.toFixed(2)})`);
assert.ok(boss.activeButton && boss.activeButton.idx === 2, 'Button 2 waiting on the higher platform');

// 8. Press Button 2 -> explosion + 0% HP -> automatic win
S.pos.set(boss.activeButton.x, boss.activeButton.y, boss.activeButton.z);
physStep(STEP);
assert.equal(boss.buttonsPressed, 2, 'Button 2 recorded');
assert.equal(hits.length, 2, 'bossHit emitted for Button 2');
assert.equal(hits[1].hp, 0, 'Button 2 reduces boss HP to 0%');
assert.equal(deaths, 1, 'bossDeath emitted');
assert.equal(bossFx.hp, '0%', 'HUD bar reflects 0% HP');
assert.equal(boss.stage, 'victory', 'entered victory stage');
assert.equal(boss.botCount, 0, 'all bots cleared on defeat');

// Wait ~2.05 s for explosion climax -> automatic win()
stepSec(2.05);
assert.equal(wins, 1, 'win() triggered automatically after 2nd button explosion');
assert.equal(S.state, 'won', 'game state transitioned to won');
assert.equal(cameraOverride.fn, null, 'portal.js skips hidden exit dive on boss win');

// 9. Verify ramp climb and 10 s bot despawn in a fresh Level 4 run
loadLevel(3, 'main');
stepSec(0.4); // fold_square
stepSec(3.0); // fold_arena
stepSec(1.6); // boss_fight
assert.equal(boss.botCount, 2, '2 initial bots active at start of boss_fight');

// Walk east onto lower +X ramp centered at (8.2, 0, 0)
S.pos.set(6.9, 0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
S.yaw = -Math.PI / 2; // +X
S.keys.add('KeyW');
stepSec(0.45);
S.keys.clear();
assert.ok(S.pos.x > 7.8 && S.pos.y > 0.3, `player walks smoothly up edge-aligned ramp (x=${S.pos.x.toFixed(2)}, y=${S.pos.y.toFixed(2)})`);

// Move safely onto East upper ring & verify bots despawn after 10 s
S.pos.set(16.0, 3.0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
stepSec(9.4); // total boss_fight time ~9.85 s (< 10 s)
assert.equal(boss.botCount, 2, 'bots remain alive before 10 s lifetime');
stepSec(0.7); // past 10.0 s + 0.45 s die anim
assert.equal(boss.botCount, 0, 'bots despawn after 10 s');

clearTimeout(S.winTimer);
console.log('boss.test.mjs: all assertions passed');
process.exit(0);
