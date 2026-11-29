import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Minimal Three.js + art/asset stubs (preserving info_sign options.text on userData.sign)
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
  export function createAsset() {
    const g = new Group();
    g.userData = { state: { anim: 'idle', animTime: 0, speed: 0, opacity: 1, pressed: false } };
    return g;
  }`;
const infoSignStub = `import { Group } from 'three';
  export function createAsset(opts = {}) {
    const g = new Group();
    g.userData = { sign: { title: opts.title || '', text: opts.text || '', theme: opts.theme || 'meadow' } };
    return g;
  }`;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { shortCircuit: true, url: 'stub://three' };
    if (specifier.startsWith('three/addons/')) return { shortCircuit: true, url: 'stub://addons' };
    if (specifier.endsWith('/art/assets/info_sign.js')) return { shortCircuit: true, url: 'stub://info_sign' };
    if (specifier.includes('/art/assets/')) return { shortCircuit: true, url: 'stub://art' };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === 'stub://three') return { shortCircuit: true, format: 'module', source: threeStub };
    if (url === 'stub://addons') return { shortCircuit: true, format: 'module', source: 'export class EffectComposer{} export class RenderPass{} export class ShaderPass{} export class OutputPass{}' };
    if (url === 'stub://info_sign') return { shortCircuit: true, format: 'module', source: infoSignStub };
    if (url === 'stub://art') return { shortCircuit: true, format: 'module', source: artStub };
    return next(url, context);
  },
});

// Minimal DOM + event hub
const winListeners = new Map();
const elems = {};
const mkEl = (tag, id = '') => {
  const classes = new Set();
  const listeners = new Map();
  const el = {
    tag, id, style: { opacity: '0', display: 'none', width: '100%', setProperty() {} },
    innerHTML: '', textContent: '', dataset: {}, title: '', disabled: false, value: '',
    children: [], parentNode: null, offsetWidth: 0,
    get childNodes() { return el.children; },
    get firstChild() { return el.children[0] || null; },
    classList: {
      toggle(c, v) { if (v === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (v) classes.add(c); else classes.delete(c); },
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      contains(c) { return classes.has(c); },
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter(f => f !== fn));
    },
    dispatch(type, evt = {}) {
      for (const fn of listeners.get(type) || []) fn({ preventDefault() {}, stopPropagation() {}, ...evt });
    },
    setAttribute() {},
    focus() {},
    requestPointerLock() { document.pointerLockElement = el; },
    appendChild(c) { if (typeof c === 'string') return c; c.parentNode = el; el.children.push(c); return c; },
    append(...cs) { cs.forEach(c => el.appendChild(c)); },
    prepend(c) { c.parentNode = el; el.children.unshift(c); },
    insertBefore(c) { c.parentNode = el; el.children.unshift(c); },
    removeChild(c) { el.children = el.children.filter(x => x !== c); return c; },
    insertAdjacentElement() {},
    closest() { return null; },
    querySelector(sel) {
      const m = /^\[data-role="([^"]+)"\]$/.exec(sel);
      if (m) {
        const findRole = node => {
          for (const c of node.children || []) {
            if (c.dataset?.role === m[1]) return c;
            const nested = findRole(c);
            if (nested) return nested;
          }
          return null;
        };
        const hit = findRole(el);
        if (hit) return hit;
      }
      if (!el._q) el._q = {};
      if (!el._q[sel]) el._q[sel] = mkEl('div', sel);
      return el._q[sel];
    },
  };
  return el;
};

const body = mkEl('body'), head = mkEl('head');
for (const id of ['hud', 'lvlname', 'delay', 'hint', 'overlay', 'ovText', 'ovMenu', 'ovHint', 'ovGo', 'banner', 'buffer', 'barfill', 'echoWarn', 'btnSingle', 'btnTwo', 'openP2']) {
  elems[id] = body.appendChild(mkEl('div', id));
}
elems.openP2.style.display = 'none';

const canvas = mkEl('canvas', 'c');

Object.assign(globalThis, {
  window: globalThis, innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  addEventListener(type, fn) {
    if (!winListeners.has(type)) winListeners.set(type, []);
    winListeners.get(type).push(fn);
  },
  removeEventListener(type, fn) {
    if (!winListeners.has(type)) return;
    winListeners.set(type, winListeners.get(type).filter(f => f !== fn));
  },
  document: {
    head, body, cookie: '', pointerLockElement: null, activeElement: null,
    exitPointerLock() { document.pointerLockElement = null; },
    getElementById: id => elems[id] || mkEl('div', id),
    createElement: tag => mkEl(tag),
  },
});

const emitKey = (code, key) => {
  const evt = { code, key, repeat: false, preventDefault() {}, target: body };
  for (const fn of winListeners.get('keydown') || []) fn(evt);
  for (const fn of winListeners.get('keyup') || []) fn(evt);
};

const { S } = await import('../js/state.js');
const { STEP } = await import('../js/config.js');
const { on } = await import('../js/events.js');
const { loadLevel } = await import('../js/game.js');
const { physStep } = await import('../js/physics.js');
const { setupInput } = await import('../js/input.js');
const { createBus } = await import('../js/cli/bus.js');
const { createRunner } = await import('../js/cli/runner.js');
const { createTerminal } = await import('../js/cli/terminal.js');
await import('../js/features/cli.js');
await import('../js/features/boss.js');
await import('../js/features/bossfx.js');

setupInput(canvas);

function getSigns() {
  const found = [];
  S.levelGroup?.traverse(o => { if (o.userData?.sign) found.push(o.userData.sign); });
  return found;
}

const p2Bus = createBus();
const p2Results = [];
p2Bus.onMessage(msg => { if (msg?.type === 'result') p2Results.push(msg); });

async function sendP2(line) {
  const before = p2Results.length;
  p2Bus.send({ type: 'cmd', from: 'test-p2', line });
  for (let i = 0; i < 20 && p2Results.length === before; i++) {
    await new Promise(r => setTimeout(r, 10));
  }
  assert.ok(p2Results.length > before, `expected P2 result for "${line}"`);
  return p2Results.at(-1);
}

// ---------------- 1. SINGLE PLAYER MODE ----------------
elems.btnSingle.dispatch('click');
assert.equal(S.playerMode, 'single');
assert.equal(S.state, 'play');
assert.equal(S.levelPack, 'main');
assert.equal(S.levelIdx, 0);
assert.equal(elems.openP2.style.display, 'none', 'P2 Console button hidden in single-player mode');

// Signposts in 1P mode (levels 0, 1, 2) do not defer to Player 2
for (const idx of [0, 1, 2]) {
  loadLevel(idx, 'main');
  const signs = getSigns();
  assert.equal(signs.length, 1);
  assert.equal(/Player 2/i.test(signs[0].text), false, `1P sign on level ${idx} should not mention Player 2`);
}

// P1 abilities work in 1P mode
loadLevel(0, 'main');
emitKey('Digit1', '1');
assert.equal(S.ds.temporalActive, true, '1P: [1] activates temporal anchor');
emitKey('KeyQ', 'q');
assert.equal(S.wantSnap, true, '1P: [Q] sets wantSnap');
S.wantSnap = false;
emitKey('KeyE', 'e');
assert.equal(S.wantSnap, true, '1P: [E] sets wantSnap');
S.wantSnap = false;
document.pointerLockElement = canvas;
canvas.dispatch('mousedown', { button: 0 });
assert.equal(S.wantSnap, true, '1P: locked click sets wantSnap');
S.wantSnap = false;

loadLevel(1, 'main');
emitKey('Digit2', '2');
assert.equal(S.ds.spatialStage, 1, '1P: [2] pins spatial desync');

loadLevel(2, 'main');
emitKey('Digit3', '3');
assert.equal(S.ds.underclockThinWall, true, '1P: [3] toggles framerate desync');

loadLevel(3, 'main');
emitKey('Digit4', '4');
assert.ok(S.simTime < S.ds.invincibleUntil, '1P: [4] activates i-frames');

// P2 console ability commands are blocked in 1P mode, while status works
const r1pDenied = await sendP2('temporal');
assert.equal(r1pDenied.ok, false);
assert.match(r1pDenied.error, /SINGLE_PLAYER_MODE/);
const r1pStatus = await sendP2('status');
assert.equal(r1pStatus.ok, true);

// Terminal UI puts ability slots on standby in 1P mode and enables them in 2P mode
const termRoot = mkEl('div', 'termApp');
const term = createTerminal(termRoot, { bus: createBus(), runner: createRunner() });
term.updateState({ playerMode: 'single', levelIdx: 2, delay: 3, desync: 0, mode: 'temporal', color: 0x00f0ff, pos: [0, 0, 0], echo: [0, 0, 0] });
const firstSlot = termRoot.querySelector('[data-role="deckRows"]').children[0];
assert.equal(firstSlot.disabled, true);
assert.equal(firstSlot.querySelector('[data-role="status"]').textContent, '1P MODE · STANDBY');
assert.match(termRoot.querySelector('[data-role="meta"]').textContent, /^1P · /);
term.updateState({ playerMode: 'two', levelIdx: 2, delay: 3, desync: 0, mode: 'temporal', color: 0x00f0ff, pos: [0, 0, 0], echo: [0, 0, 0] });
assert.equal(firstSlot.disabled, false);
assert.equal(firstSlot.querySelector('[data-role="status"]').textContent, 'READY');
assert.match(termRoot.querySelector('[data-role="meta"]').textContent, /^2P · /);
term.destroy();

// ---------------- 2. TWO PLAYER MODE ----------------
elems.btnTwo.dispatch('click');
assert.equal(S.playerMode, 'two');
assert.equal(S.state, 'play');
assert.equal(S.levelIdx, 0);
assert.notEqual(elems.openP2.style.display, 'none', 'P2 Console button visible in two-player mode');
assert.match(elems.delay.textContent, /TWO PLAYER/);

// P1 cannot trigger abilities or snap in 2P mode
emitKey('Digit1', '1');
assert.equal(S.ds.temporalActive, false, '2P: P1 [1] blocked');
emitKey('KeyQ', 'q');
assert.equal(S.wantSnap, false, '2P: P1 [Q] blocked');
emitKey('KeyE', 'e');
assert.equal(S.wantSnap, false, '2P: P1 [E] blocked');
document.pointerLockElement = canvas;
canvas.dispatch('mousedown', { button: 0 });
assert.equal(S.wantSnap, false, '2P: P1 locked click does not snap');

loadLevel(1, 'main');
emitKey('Digit2', '2');
assert.equal(S.ds.spatialStage, 0, '2P: P1 [2] blocked');

loadLevel(2, 'main');
emitKey('Digit3', '3');
assert.equal(S.ds.underclockThinWall, false, '2P: P1 [3] blocked');

loadLevel(3, 'main');
emitKey('Digit4', '4');
assert.equal(S.simTime < S.ds.invincibleUntil, false, '2P: P1 [4] blocked');

// P1 movement, jump, and restart still work in 2P mode
loadLevel(0, 'main');
const startZ = S.pos.z;
S.keys.add('KeyW');
physStep(STEP);
S.keys.delete('KeyW');
assert.ok(S.pos.z > startZ, '2P: P1 movement still works');
emitKey('Space', ' ');
assert.ok(S.jumpBuffer > 0, '2P: P1 jump still works');
emitKey('KeyR', 'r');
assert.equal(S.simTime, 0, '2P: P1 restart still works');

// P2 console commands work in 2P mode
let r2p = await sendP2('temporal');
assert.equal(r2p.ok, true);
assert.equal(S.ds.temporalActive, true, '2P: console temporal activates anchor');
r2p = await sendP2('snap');
assert.equal(r2p.ok, true);
assert.equal(S.ds.temporalActive, false, '2P: console snap completes snap');

loadLevel(1, 'main');
r2p = await sendP2('spatial');
assert.equal(r2p.ok, true);
assert.equal(S.ds.spatialStage, 1, '2P: console spatial pins spatial desync');

loadLevel(2, 'main');
r2p = await sendP2('framerate');
assert.equal(r2p.ok, true);
assert.equal(S.ds.underclockThinWall, true, '2P: console framerate toggles framerate desync');

loadLevel(3, 'main');
r2p = await sendP2('invincible');
assert.equal(r2p.ok, true);
assert.ok(S.simTime < S.ds.invincibleUntil, '2P: console invincible activates i-frames');

// Signposts in 2P mode (levels 0, 1, 2) reflect Player 2 controlling abilities
for (const idx of [0, 1, 2]) {
  loadLevel(idx, 'main');
  const signs = getSigns();
  assert.equal(signs.length, 1);
  assert.match(signs[0].text, /Player 2/, `2P sign on level ${idx} should mention Player 2`);
}

// Level 4 boss instructions/popups in 2P mode reference Player 2
const bossObjs = [];
const bossPopups = [];
on('bossObjective', ({ text }) => bossObjs.push(text));
on('bossPopup', p => bossPopups.push(p));

loadLevel(3, 'main');
for (let i = 0; i < Math.round(5.0 / STEP); i++) physStep(STEP); // fold_square -> fold_arena -> boss_fight
assert.ok(bossObjs.some(t => /Player 2/.test(t)), '2P: Level 4 objective mentions Player 2');
assert.ok(bossPopups.some(p => p.id === 'launch' && /Player 2/.test(p.html)), '2P: Level 4 launch popup mentions Player 2');

p2Bus.close();
console.log('mode.test.mjs: all assertions passed');
process.exit(0);
