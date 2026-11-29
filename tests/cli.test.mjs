import assert from 'node:assert/strict';
import { COMMANDS, getPayloads, isAbilityUnlocked } from '../js/cli/commands.js';
import { createRunner, tokenize, createHistory } from '../js/cli/runner.js';
import { createBus } from '../js/cli/bus.js';

function makeMockApi() {
  const colors = {
    temporal: 0x00f0ff, spatial: 0xd946ef, rubberband: 0xff7a00, freeze: 0xffe600,
    invincible: 0x4ade80, overload: 0xa3e635, underclock: 0x60a5fa, grid: 0xf472b6,
  };
  let state = {
    mode: 'temporal', color: colors.temporal, delay: 2, spatialOffset: [0, 0, 0],
    rubberbandPower: 14, frozen: false, invincibleLeft: 0, extraJumps: 0,
    tickScale: 1, gridSize: 0, desync: 0.25, levelPack: 'main', levelIdx: 0, levelName: 'ECHO',
    temporalActive: false, spatialStage: 0, spatialLeft: 0, underclockThinWall: false,
    pos: [1, 0, 2], echo: [0, 0, 0],
  };
  const snaps = [];
  const calls = [];
  return {
    snaps,
    calls,
    DESYNC_COLORS: colors,
    setLevel(i) { state.levelIdx = i; },
    getDesyncState: () => ({ ...state, spatialOffset: [...state.spatialOffset] }),
    setDesync(patch) {
      if (patch.invincibleSec !== undefined) {
        state.invincibleLeft = patch.invincibleSec;
        const { invincibleSec, ...rest } = patch;
        state = { ...state, ...rest };
      } else {
        state = { ...state, ...patch };
      }
      if (patch.mode && colors[patch.mode] !== undefined) state.color = colors[patch.mode];
      return this.getDesyncState();
    },
    triggerSnap(opts) { snaps.push(opts || {}); },
    toggleTemporalAnchor() {
      calls.push('temporal');
      state.temporalActive = !state.temporalActive;
      state.mode = 'temporal';
      return state.temporalActive ? 'TEMPORAL DESYNC ACTIVE' : 'TEMPORAL SNAP';
    },
    stepSpatialDesync() {
      calls.push('spatial');
      state.spatialStage = state.spatialStage === 0 ? 1 : 0;
      state.mode = state.spatialStage ? 'spatial' : 'temporal';
      return state.spatialStage ? 'SPATIAL PINNED' : 'SPATIAL DESYNC';
    },
    toggleUnderclock() {
      calls.push('underclock');
      state.underclockThinWall = !state.underclockThinWall;
      state.mode = state.underclockThinWall ? 'underclock' : 'temporal';
      return state.underclockThinWall ? 'FRAMERATE DESYNC · 4 Hz BODY · SKIP THIN WALLS' : 'FRAMERATE RESTORED';
    },
    toggleInvincible() {
      calls.push('invincible');
      state.invincibleLeft = state.invincibleLeft > 0 ? 0 : 2.5;
      state.mode = state.invincibleLeft > 0 ? 'invincible' : 'temporal';
      return state.invincibleLeft > 0 ? 'I-FRAMES ACTIVE' : 'I-FRAMES OFF';
    },
    resetDesync() {
      state = {
        ...state, mode: 'temporal', color: colors.temporal, delay: 2,
        spatialOffset: [0, 0, 0], rubberbandPower: 14, frozen: false,
        invincibleLeft: 0, extraJumps: 0, tickScale: 1, gridSize: 0,
        temporalActive: false, spatialStage: 0, spatialLeft: 0, underclockThinWall: false,
      };
      return this.getDesyncState();
    },
  };
}

// 1. Tokenization
assert.deepEqual(tokenize('spatial 1 -2 3.5'), ['spatial', '1', '-2', '3.5']);
assert.deepEqual(tokenize('help "spatial"'), ['help', 'spatial']);

// 2. Level-by-level ability unlocking & hotkey dispatch
const runner = createRunner(COMMANDS);
const api = makeMockApi();

// Level 0: only temporal unlocked
let r = runner.execute('temporal', api);
assert.equal(r.ok, true);
assert.equal(api.calls.at(-1), 'temporal');
assert.equal(r.state.temporalActive, true);
for (const lockedCmd of ['spatial', 'framerate', 'invincible', 'rubberband']) {
  const blocked = runner.execute(lockedCmd, api);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /ACCESS_DENIED/);
}

// Level 1: temporal + spatial (+ rubberband) unlocked; framerate desync + invincible locked
api.setLevel(1);
r = runner.execute('spatial', api);
assert.equal(r.ok, true);
assert.equal(api.calls.at(-1), 'spatial');
assert.equal(r.state.spatialStage, 1);
assert.equal(runner.execute('framerate', api).ok, false);
assert.equal(runner.execute('invincible', api).ok, false);

// Level 2: temporal + spatial + framerate desync unlocked; invincible locked
api.setLevel(2);
r = runner.execute('framerate', api);
assert.equal(r.ok, true);
assert.equal(api.calls.at(-1), 'underclock');
assert.equal(r.state.underclockThinWall, true);
r = runner.execute('underclock', api);
assert.equal(r.ok, true);
assert.equal(r.state.underclockThinWall, false);
assert.equal(runner.execute('invincible', api).ok, false);

// Level 3: all 3 unlocked + non-deck invincible works; duplicate stays disabled
api.setLevel(3);
r = runner.execute('invincible', api);
assert.equal(r.ok, true);
assert.equal(api.calls.at(-1), 'invincible');
assert.equal(r.state.invincibleLeft, 2.5);
const dupBlocked = runner.execute('duplicate', api);
assert.equal(dupBlocked.ok, false);
assert.match(dupBlocked.error, /ACCESS_DENIED/);

// 3. Explicit numeric overrides, alias resolution & other commands
r = runner.execute('t 4.5', api);
assert.equal(r.ok, true);
assert.equal(r.state.mode, 'temporal');
assert.equal(r.state.delay, 4.5);

r = runner.execute('sp 3', api);
assert.equal(r.ok, true);
assert.deepEqual(r.state.spatialOffset, [3, 0, 0]);
assert.equal(r.state.mode, 'spatial');

r = runner.execute('rb', api);
assert.equal(r.ok, true);
assert.equal(r.state.mode, 'rubberband');
assert.equal(r.state.rubberbandPower, 14);

r = runner.execute('freeze', api);
assert.equal(r.ok, true);
assert.equal(r.state.frozen, true);
assert.equal(r.state.mode, 'freeze');
r = runner.execute('fr', api);
assert.equal(r.state.frozen, false);
assert.equal(r.state.mode, 'temporal');

r = runner.execute('inv 3', api);
assert.equal(r.ok, true);
assert.equal(r.state.invincibleLeft, 3);

r = runner.execute('dj 2', api);
assert.equal(r.ok, true);
assert.equal(r.state.extraJumps, 2);

r = runner.execute('slow 0.5', api);
assert.equal(r.ok, true);
assert.equal(r.state.tickScale, 0.5);

r = runner.execute('snapgrid 4', api);
assert.equal(r.ok, true);
assert.equal(r.state.gridSize, 4);
assert.equal(r.state.mode, 'grid');
r = runner.execute('grid 0', api);
assert.equal(r.state.gridSize, 0);
assert.equal(r.state.mode, 'temporal');

r = runner.execute('tp', api);
assert.equal(r.ok, true);
assert.deepEqual(api.snaps[0], {});
r = runner.execute('snap rb', api);
assert.equal(r.ok, true);
assert.deepEqual(api.snaps[1], { rubberband: true });

r = runner.execute('status', api);
assert.equal(r.ok, true);
assert.match(r.text, /MODE:/);
assert.match(r.text, /DESYNC: 25%/);
assert.match(r.text, /OFFSET\(3\.0, 0\.0, 0\.0\)/);

r = runner.execute('sync', api);
assert.equal(r.ok, true);
assert.equal(r.state.extraJumps, 0);
assert.equal(r.state.tickScale, 1);

r = runner.execute('cls', api);
assert.equal(r.ok, true);
assert.equal(r.clear, true);

// 4. Arg validation & errors
assert.equal(runner.execute('spatial', { ...api, stepSpatialDesync: undefined }).ok, false);
assert.equal(runner.execute('temporal nope', api).ok, false);
assert.equal(runner.execute('temporal 99', api).ok, false);
assert.equal(runner.execute('overload 1.5', api).ok, false);
assert.equal(runner.execute('framerate 0.01', api).ok, false);
assert.equal(runner.execute('snap bogus', api).ok, false);
assert.equal(runner.execute('reset extra', api).ok, false);
assert.equal(runner.execute('doesnotexist', api).ok, false);

// 5. Auto-generated help & custom command registration
r = runner.execute('help', api);
assert.equal(r.ok, true);
assert.match(r.text, /temporal/);
assert.match(r.text, /spatial \[x\] \[y=0\] \[z=0\]/);

r = runner.execute('help spatial', api);
assert.match(r.text, /Aliases: sp, offset/);

runner.register({
  name: 'gravity',
  aliases: ['grav'],
  desc: 'Custom test command',
  args: [{ name: 'g', type: 'number', default: 0.5 }],
  run: ([g]) => ({ text: `grav=${g}` }),
});
assert.equal(runner.execute('grav 0.2', api).text, 'grav=0.2');
assert.match(runner.execute('help', api).text, /gravity \[g=0.5\]/);

// 5. Autocomplete & history
assert.equal(runner.complete('rub').completed, 'rubberband ');
assert.equal(runner.complete('s').matches.includes('spatial'), true);
const hist = createHistory();
hist.push('temporal 2');
hist.push('freeze');
assert.equal(hist.prev('draft'), 'freeze');
assert.equal(hist.prev(), 'temporal 2');
assert.equal(hist.next(), 'freeze');
assert.equal(hist.next(), 'draft');

// 6. Local bus delivery (in-page peers, no self-echo, no BroadcastChannel duplicate)
const busA = createBus('test-cli-bus');
const busB = createBus('test-cli-bus');
const gotA = [], gotB = [];
busA.onMessage(m => gotA.push(m));
busB.onMessage(m => gotB.push(m));
busA.send({ type: 'cmd', line: 'freeze' });
await new Promise(r => setTimeout(r, 30));
assert.equal(gotA.length, 0);
assert.deepEqual(gotB, [{ type: 'cmd', line: 'freeze' }]);
busA.close();
busB.close();

// 8. Data-driven payload deck extraction & unlock helper
const payloads = getPayloads(runner.list());
const abilities = payloads.filter(p => p.group === 'ABILITIES');
assert.deepEqual(
  abilities.map(p => [p.key, p.name, p.unlockIdx, Boolean(p.disabled)]),
  [
    ['1', 'temporal', 0, false],
    ['2', 'spatial', 1, false],
    ['3', 'framerate', 2, false],
    ['4', 'duplicate', 4, true],
  ],
);
assert.equal(payloads.some(p => p.group === 'SYSTEM' && p.key === '0' && p.label === 'RESYNC' && p.fill === 'reset'), true);
assert.equal(payloads.some(p => p.fill === 'grav' || p.label === 'GRAVITY'), false); // custom cmd without fill skipped
assert.equal(isAbilityUnlocked(abilities[0], { levelIdx: 0 }), true);
assert.equal(isAbilityUnlocked(abilities[1], { levelIdx: 0 }), false);
assert.equal(isAbilityUnlocked(abilities[1], { levelIdx: 1 }), true);
assert.equal(isAbilityUnlocked(abilities[3], { levelIdx: 4 }), false);

console.log('cli.test.mjs: all assertions passed');
