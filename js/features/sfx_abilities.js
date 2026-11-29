// Audio-only: distinctive sounds for the four main-level desync abilities. Diffs S.ds every frame.
import { S } from '../state.js';
import { on } from '../events.js';
import { play, loop } from '../sfx.js';
import { isThinWall } from '../physics.js';

let prev = null;                 // previous ability snapshot
let snapFlag = false;            // a 'snap' event happened since the last tick
let snapCount = 0;
let loops = { echo: null, pull: null, clock: null };
let cdWait = false;              // waiting for i-frame cooldown to finish
let lastTick = -1, lastWall = -1;
let pp = null;                   // previous S.pos for thin-wall crossing detection

const snapshot = () => ({
  temporal: Boolean(S.ds.temporalActive),
  stage: S.ds.spatialStage | 0,
  under: Boolean(S.ds.underclockThinWall),
  inv: S.simTime < S.ds.invincibleUntil,
});
const sig = () => `${S.ds.temporalActive}|${S.ds.spatialStage}|${S.ds.underclockThinWall}|${S.ds.invincibleUntil}|${snapCount}`;
const live = () => S.state === 'play' || S.state === 'replay';

function stopLoop(k, fade = 0.25) { if (loops[k]) { loops[k].stop(fade); loops[k] = null; } }
function stopAll() { for (const k of Object.keys(loops)) stopLoop(k, 0.15); }
function reset() { stopAll(); prev = null; cdWait = false; pp = null; }

on('levelUnload', reset);
on('levelStart', reset);
on('fail', reset);
on('snap', () => { snapFlag = true; snapCount++; });

// Digit1-4 that changed nothing (locked / cooldown) -> quiet error
on('key', ({ code }) => {
  if (!/^Digit[1-4]$/.test(code) || S.state !== 'play' || S.levelPack !== 'main') return;
  if (S.keys.has('KeyL') || S.keys.has('KeyT')) return;
  const before = sig();
  queueMicrotask(() => { if (sig() === before && S.state === 'play') play('ui.error', { vol: 0.2 }); });
});

// framerate desync: frame tick + thin wall pass-through
on('step', () => {
  if (!live() || !S.ds.underclockThinWall) { pp = null; return; }
  const now = performance.now();
  if (now - lastTick > 80) { lastTick = now; play('ui.tick', { vol: 0.12, rate: 0.7, jitter: 0.03 }); }
  const p = S.pos;
  if (pp && S.solids && now - lastWall > 300) {
    for (const s of S.solids) {
      if (!isThinWall(s)) continue;
      const xThin = (s.max.x - s.min.x) <= (s.max.z - s.min.z);
      const mid = xThin ? (s.min.x + s.max.x) / 2 : (s.min.z + s.max.z) / 2;
      const a = xThin ? pp.x : pp.z, b = xThin ? p.x : p.z, o = xThin ? p.z : p.x;
      const lo = xThin ? s.min.z : s.min.x, hi = xThin ? s.max.z : s.max.x;
      if ((a < mid) !== (b < mid) && o > lo - 0.4 && o < hi + 0.4 && p.y < s.max.y && p.y + 1.5 > s.min.y) {
        lastWall = now;
        play('break.wood', { vol: 0.15, rate: 1.4 });
        play('zap', { vol: 0.2, rate: 1.3 });
        break;
      }
    }
  }
  pp = pp || { x: 0, y: 0, z: 0 };
  pp.x = p.x; pp.y = p.y; pp.z = p.z;
});

export function tick() {
  if (!live() || S.levelPack !== 'main') { if (prev) reset(); snapFlag = false; return; }
  const cur = snapshot();
  const p = prev || cur;

  // [1] temporal echo
  if (cur.temporal && !p.temporal) {
    play('phaser.up', { vol: 0.32 });
    play('forcefield', { vol: 0.12, rate: 1.3 });
    if (!loops.echo) loops.echo = loop('engine.low', { vol: 0.05, rate: 1.7 });
  } else if (!cur.temporal && p.temporal) {
    if (snapFlag) play('phaser.down', { vol: 0.3 });
  }
  if (!cur.temporal) stopLoop('echo');

  // [2] spatial desync
  if (cur.stage > 0 && p.stage === 0) {
    play('zap.up', { vol: 0.3 });
    play('laser.retro', { vol: 0.18, rate: 1.2 });
    if (!loops.pull) loops.pull = loop('engine.hum', { vol: 0, rate: 0.8 });
  } else if (cur.stage === 0 && p.stage > 0) {
    if (snapFlag) {
      play('thruster', { vol: 0.35 });
      play('zap', { vol: 0.25, rate: 1.1, delay: 0.03 });
    } else play('tone.down', { vol: 0.25 });
  }
  if (cur.stage > 0 && loops.pull) {
    const a = S.ds.spatialAnchor, d = Math.hypot(a[0] - S.pos.x, a[1] - S.pos.y, a[2] - S.pos.z);
    const k = Math.min(1, d / 6);
    loops.pull.setVolume(0.02 + k * 0.1, 0.1);
    loops.pull.setRate(0.8 + k * 1.2, 0.1);
  } else stopLoop('pull');

  // [3] framerate desync
  if (cur.under && !p.under) {
    play('ui.glitch', { vol: 0.3 });
    play('tone.down', { vol: 0.3, delay: 0.05 });
    if (!loops.clock) loops.clock = loop('computer', { vol: 0.06, rate: 0.6 });
  } else if (!cur.under && p.under) {
    play('tone.up', { vol: 0.3 });
  }
  if (!cur.under) stopLoop('clock');

  // [4] i-frames
  if (cur.inv && !p.inv) {
    play('forcefield', { vol: 0.35 });
    play('powerup', { vol: 0.3, delay: 0.05 });
    cdWait = true;
  } else if (!cur.inv && p.inv) {
    play('phaser.down', { vol: 0.3 });
  }
  if (cdWait && S.simTime >= S.ds.invincibleCooldownUntil && !cur.inv) {
    cdWait = false;
    play('ui.pluck', { vol: 0.25 });
  }

  prev = cur;
  snapFlag = false;
}
