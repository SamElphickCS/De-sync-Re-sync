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
const { STEP, UNDERCLOCK_STEP } = await import('../js/config.js');
const { on } = await import('../js/events.js');
const { loadLevel } = await import('../js/game.js');
const { physStep } = await import('../js/physics.js');
const { toggleTemporalAnchor, stepSpatialDesync, toggleUnderclock } = await import('../js/desync.js');
const { cameraOverride } = await import('../js/visuals.js');
const { tick: tickBoss } = await import('../js/features/boss.js');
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
assert.equal(boss.buttonPairs.length, 0, 'no button pairs in intro');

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

// 3. Upper 13-20 ring + outer laser fence drop from sky at y = 2.0, zero ramps, zero initial bots, 4 button pairs
assert.equal(boss.stage, 'fold_arena', 'boss rises directly after floor unfold');
assert.equal(boss.botCount, 0, 'no initial bots spawned at start of fight');
assert.equal(boss.buttonPairs.length, 4, '4 quadrant button pairs spawned');
assert.equal(S.solids.filter(s => Boolean(s.oct)).length, 3, 'lower, upper ring, and outer fence octagon solids present');
assert.equal(S.solids.some(s => Boolean(s.ramp)), false, 'ramps removed');

// Finish sky-drop & boss rise animation
stepSec(1.6);
assert.equal(boss.stage, 'boss_fight', 'enters boss_fight after drop');
assert.equal(boss.ringSolid.max.y, 2.0, 'outer ring is 1 block (2.0 m) above lower level');
assert.ok(boss.fenceSolid && boss.fenceSolid.max.y === 4.0, 'outer 1-block-high laser fence active on upper rim');

// 4. Verify [2] spatial launch from lower deck reaches East upper ring and outer fence blocks flying off
S.pos.set(8.5, 1.0, 0);
S.vel.set(0, 0, 0);
S.lastSnap = -9;
stepSpatialDesync(); // pin spatial anchor near lower edge mid-jump
S.pos.set(5.0, 0, 0); // pull back on lower floor
S.grounded = true;
stepSpatialDesync(); // launch!

let landedOnUpper = false;
for (let i = 0; i < Math.round(1.6 / STEP); i++) {
  physStep(STEP);
  if (S.grounded && Math.abs(S.pos.y - 2.0) < 0.05 && S.pos.x >= 13.0 && S.pos.x <= 20.0) {
    landedOnUpper = true;
    break;
  }
}
assert.ok(landedOnUpper, `spatial launch lands on upper ring (ended at ${S.pos.x.toFixed(2)}, ${S.pos.y.toFixed(2)}, ${S.pos.z.toFixed(2)})`);

// Spatial desync enters a 2.0 s cooldown before next pin is allowed
const cdMsg = stepSpatialDesync();
assert.match(cdMsg, /RECHARGING/);
assert.equal(S.ds.spatialStage, 0, 'spatial pin blocked during post-spatial-desync cooldown');
stepSec(2.1);
stepSpatialDesync();
assert.equal(S.ds.spatialStage, 1, 'spatial pin allowed again after cooldown expires');
S.ds.spatialStage = 0;

// Sprinting outward past x = 19.3 on upper ring is stopped by outer laser fence
S.pos.set(19.3, 2.0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
S.yaw = -Math.PI / 2; // +X
S.keys.add('KeyW');
S.keys.add('ShiftLeft');
stepSec(0.4);
S.keys.clear();
assert.ok(S.pos.x < 20.0, `outer laser fence stops player before rim (x=${S.pos.x.toFixed(2)})`);

// 5. Ghost on button A while player on B does NOT trigger; quick succession (via [1]) locks pair, deals 25% & heals
S.hp = 40;
const ePair = boss.buttonPairs.find(p => p.id === 'E');
S.ds.temporalActive = true;
S.echo = { t: S.simTime, x: ePair.a.x, y: 2.0, z: ePair.a.z, vx: 0, vy: 0, vz: 0 };
S.pos.set(ePair.b.x, 2.0, ePair.b.z);
physStep(STEP);
assert.equal(boss.pairsLocked, 0, 'ghost alone cannot press the paired button');

// Sprinting straight across from button A to button B cannot lock within the 0.81 s window
S.pos.set(ePair.a.x, 2.0, 0); // step off B so its timer expires
S.vel.set(0, 0, 0);
stepSec(0.9);
S.pos.set(ePair.a.x, 2.0, ePair.a.z);
S.vel.set(0, 0, 10);
S.grounded = true;
S.yaw = Math.PI; // +Z
S.keys.add('KeyW');
S.keys.add('ShiftLeft');
let reachedB = false;
for (let i = 0; i < Math.round(1.5 / STEP); i++) {
  physStep(STEP);
  if (Math.hypot(S.pos.x - ePair.b.x, S.pos.z - ePair.b.z) < 1.0) {
    reachedB = true;
    break;
  }
}
S.keys.clear();
assert.ok(reachedB, 'sprinting player reaches button B');
assert.equal(boss.pairsLocked, 0, 'sprinting straight across does not lock pair');

// Ability [3] framerate desync (4 Hz ticks) does not extend the button hold window past 0.81 s
S.pos.set(ePair.a.x, 2.0, 0); // step off B so its timer expires
S.vel.set(0, 0, 0);
S.grounded = true;
stepSec(0.9);
toggleUnderclock();
assert.equal(S.ds.underclockThinWall, true, 'framerate desync enabled');
S.pos.set(ePair.a.x, 2.0, ePair.a.z);
physStep(UNDERCLOCK_STEP); // pressTimer = 0.81
S.pos.set(ePair.a.x, 2.0, 0); // move off A
physStep(UNDERCLOCK_STEP); // +0.25 s (0.56 left)
physStep(UNDERCLOCK_STEP); // +0.50 s (0.31 left)
physStep(UNDERCLOCK_STEP); // +0.75 s (0.06 left)
S.pos.set(ePair.b.x, 2.0, ePair.b.z);
physStep(UNDERCLOCK_STEP); // +1.00 s elapsed: A has timed out
assert.equal(boss.pairsLocked, 0, 'framerate desync does not keep button pressed past 0.81 s');
toggleUnderclock(); // restore 120 Hz

// Quick succession (via [1] snap) within 0.81 s still locks pair, deals 25% HP & heals
S.pos.set(ePair.a.x, 2.0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
stepSec(0.9);
S.pos.set(ePair.a.x, 2.0, ePair.a.z);
physStep(STEP);
S.pos.set(ePair.a.x, 2.0, 0); // step off A so its 0.81 s timer starts counting down
stepSec(0.6);
S.pos.set(ePair.b.x, 2.0, ePair.b.z);
S.vel.set(0, 0, 0);
S.grounded = true;
physStep(STEP);
assert.equal(boss.pairsLocked, 1, 'quick succession within 0.81 s locks East quadrant');
assert.equal(hits.length, 1, 'bossHit emitted for quadrant 1');
assert.equal(hits[0].hp, 0.75, 'first quadrant reduces boss HP to 75%');
assert.equal(bossFx.hp, '75%', 'HUD bar reflects 75% HP');
assert.equal(S.hp, 100, 'player health restored to full on button pair completion');

// Locked pair cannot be re-triggered
S.pos.set(ePair.a.x, 2.0, ePair.a.z);
physStep(STEP);
stepSec(0.1);
S.pos.set(ePair.b.x, 2.0, ePair.b.z);
physStep(STEP);
assert.equal(boss.pairsLocked, 1, 'already locked quadrant cannot be triggered twice');

// 6. Periodic 10 s bot spawns (2 upper / 4 lower), 5 s despawn, 2-quadrant + gap purge & damage stun
toggleTemporalAnchor(); // reset temporal state cleanly
loadLevel(3, 'main');
stepSec(0.4); // fold_square
stepSec(3.0); // fold_arena
stepSec(1.6); // boss_fight
S.ds.invincibleUntil = S.simTime + 100; // keep stationary test runner alive across spawn/attack cycles
S.pos.set(16.5, 2.0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
stepSec(10.1);
assert.equal(boss.botCount, 2, 'spawns 2 bots on current upper quadrant after 10 s');
assert.ok(boss.botZones.every(z => z === 'E'), 'upper quadrant bots spawn on active quadrant');
stepSec(5.6);
assert.equal(boss.botCount, 0, 'upper quadrant bots despawn after 5 s');

// Move to lower deck before next 10 s spawn
S.pos.set(0, 0, 5.0);
S.vel.set(0, 0, 0);
S.grounded = true;
stepSec(4.6);
assert.equal(boss.botCount, 4, 'spawns 4 bots when player is on lower level');
assert.ok(boss.botZones.every(z => z === 'lower'), 'lower bots stay in lower zone');
stepSec(5.6);
assert.equal(boss.botCount, 0, 'lower bots despawn after 5 s');

// Wait for rare 2-quadrant attack while in SE corner (+X, +Z), test longer 4.5 s warn, void gap miss, bridging gap hit + stun
S.pos.set(6.0, 0, 6.0);
for (let i = 0; i < Math.round(35.0 / STEP); i++) {
  physStep(STEP);
  if (boss.activeAttack?.kind === 'quadrant') break;
}
assert.equal(boss.activeAttack?.kind, 'quadrant', 'quadrant attack triggers');
assert.deepEqual(boss.activeAttack.secs, ['E', 'S'], 'quadrant purge covers two adjacent quadrants around player');
S.ds.invincibleUntil = -1;
const preHp = S.hp;
S.pos.set(11.0, 2.0, 0); // inner void gap (radius 11 between 9 and 13) -> untouched at t < 4.5 s warn and blast
stepSec(4.4);
assert.equal(boss.activeAttack?.kind, 'quadrant', 'longer 4.5 s warning stays active past 4.4 s');
S.pos.set(11.5, 2.0, 11.5); // bridging diagonal gap between East and South upper ring sections (octDist ~16.26)
stepSec(0.3);
assert.ok(S.hp < preHp, 'quadrant purge hits bridging gap between two targeted ring sections');
assert.ok(S.stunUntil > S.simTime, 'taking damage applies brief stun');
const stunStartX = S.pos.x;
S.yaw = -Math.PI / 2;
S.keys.add('KeyW');
stepSec(0.15);
S.keys.clear();
assert.ok(Math.abs(S.pos.x - stunStartX) < 0.25, 'player movement halted during brief damage stun');
stepSec(0.35);
assert.ok(S.simTime >= S.stunUntil, 'damage stun clears cleanly after brief duration');

// Touching the boss launches the player outward and upward inside the lower octagon
S.pos.set(2.35, 0, 0);
S.vel.set(0, 0, 0);
S.grounded = true;
physStep(STEP);
assert.ok(S.vel.x > 8.5 && S.vel.y > 8.5 && !S.grounded, 'touching boss launches player far outward and upward');
stepSec(1.2);
assert.ok(S.pos.x > 7.0 && Math.abs(S.pos.x) < 9.0 && Math.abs(S.pos.z) < 9.0, `boss launch lands far inside lower octagon (x=${S.pos.x.toFixed(2)})`);

// Enemies update smoothly via render-frame tickBoss(dt) even while [3] framerate desync pauses physStep
S.pos.set(0, 0, 5.0);
S.vel.set(0, 0, 0);
S.grounded = true;
S.ds.invincibleUntil = S.simTime + 30;
toggleUnderclock();
for (let i = 0; i < 620 && boss.botCount === 0; i++) tickBoss(1 / 60);
assert.ok(boss.botCount > 0, 'bots spawn cleanly via frame tick while framerate desync is active');
const botBefore = { ...boss.botList[0] };
tickBoss(1 / 60);
assert.ok(Math.hypot(boss.botList[0].x - botBefore.x, boss.botList[0].z - botBefore.z) > 0.01, 'bots move smoothly on render frames without physStep framerate desync stutter');
toggleUnderclock();
S.ds.invincibleUntil = -1;

// 7. Lock all 4 quadrant pairs -> victory -> automatic win()
hits.length = 0;
deaths = 0;
wins = 0;
for (const p of boss.buttonPairs) {
  S.pos.set(p.a.x, 2.0, p.a.z);
  physStep(STEP);
  S.pos.set(p.b.x, 2.0, p.b.z);
  physStep(STEP);
}
assert.equal(boss.pairsLocked, 4, 'all 4 quadrant pairs locked');
assert.equal(hits.length, 4, '4 bossHit events emitted');
assert.equal(hits[3].hp, 0, '4th quadrant reduces boss HP to 0%');
assert.equal(deaths, 1, 'bossDeath emitted');
assert.equal(bossFx.hp, '0%', 'HUD bar reflects 0% HP');
assert.equal(boss.stage, 'victory', 'entered victory stage');
assert.equal(boss.botCount, 0, 'all bots cleared on defeat');

stepSec(2.05);
assert.equal(wins, 1, 'win() triggered automatically after 4th quadrant explosion');
assert.equal(S.state, 'won', 'game state transitioned to won');
assert.equal(cameraOverride.fn, null, 'portal.js skips hidden exit dive on boss win');

clearTimeout(S.winTimer);
console.log('boss.test.mjs: all assertions passed');
process.exit(0);
