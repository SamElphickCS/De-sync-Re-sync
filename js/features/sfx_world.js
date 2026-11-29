// World + ambience sounds (audio only): biome ambience beds, laser hum/warn/fire, lift rumble + clunk,
// door closing ticks, exit portal shimmer, phase platform blips, checkpoint + level-arrival cues.
import { S } from '../state.js';
import { on } from '../events.js';
import { play, loop } from '../sfx.js';

const AMB_MAX = 0.12;
let amb = [];            // [{ h, vol }] current ambience loops
let ambKey = null;
let hum = null, rumble = null, exitLoop = null;
let laserPrev = new Map(), phasePrev = new Map(), doorTick = new Map();
let liftPrev = new Map(), liftLastMove = new Map();
let liftWasMoving = false, liftMovingPos = null;
let pendingArrival = false, syncCp = true, prevCp = -1, clock = 0;

function stopAmb(fade = 1.2) { for (const a of amb) a.h.stop(fade); amb = []; ambKey = null; }
function stopLoops(fade = 0.3) {
  for (const h of [hum, rumble, exitLoop]) if (h) h.stop(fade);
  hum = rumble = exitLoop = null;
}
function reset() {
  stopLoops(0.2); stopAmb(0.6);
  laserPrev = new Map(); phasePrev = new Map(); doorTick = new Map();
  liftPrev = new Map(); liftLastMove = new Map(); liftWasMoving = false; liftMovingPos = null;
}
function add(group, vol, rate) { amb.push({ h: loop(group, { vol: 0, rate }), vol }); }

function startAmb(key) {
  stopAmb(1.5); ambKey = key;
  if (key === 'meadow') { add('amb.wind', 0.05, 1.0); }
  else if (key === 'desert') { add('amb.wind', 0.1, 0.7); }
  else if (key === 'winter') { add('amb.wind', 0.09, 1.25); add('amb.wind', 0.03, 1.9); }
  else { add('computer', 0.04, 1.0); add('engine.low', 0.05, 0.8); }
  for (const a of amb) a.h.setVolume(Math.min(a.vol, AMB_MAX), 1.5);
}

// closest approach gain to an AABB-like {min,max}
function dist(box) {
  const p = S.pos;
  const dx = Math.max(box.min.x - p.x, 0, p.x - box.max.x);
  const dy = Math.max(box.min.y - p.y, 0, p.y - box.max.y);
  const dz = Math.max(box.min.z - p.z, 0, p.z - box.max.z);
  return Math.hypot(dx, dy, dz);
}
const centre = b => [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2];
const falloff = (d, max) => (d >= max ? 0 : Math.pow(1 - d / max, 2));

on('levelStart', () => { reset(); pendingArrival = true; syncCp = true; });
on('levelUnload', reset);
on('fail', reset);
on('win', () => { stopLoops(0.4); });

export function tick(dt) {
  clock += dt;
  const live = (S.state === 'play' || S.state === 'replay') && S.L;
  if (!live) {
    if (amb.length || hum || rumble || exitLoop) { stopLoops(0.4); stopAmb(0.8); }
    if (S.state !== 'menu') pendingArrival = false;
    return;
  }
  if (pendingArrival && S.state === 'play') { pendingArrival = false; play('phaser.up', { vol: 0.2 }); }

  // ambience bed (boss level and untheme'd test levels share the machine room)
  const key = S.L.boss ? 'machine' : (S.L.theme || 'machine');
  if (key !== ambKey) startAmb(key);

  // lasers
  let humGain = 0;
  for (const l of S.lasers || []) {
    const prev = laserPrev.get(l) || { active: false, warn: false };
    const c = centre(l);
    if (l.warn && !prev.warn) play('ui.tick', { vol: 0.2, rate: 1.6, pos: c, maxDist: 14 });
    if (l.active && !prev.active) play('laser.small', { vol: 0.22, pos: c, maxDist: 16 });
    laserPrev.set(l, { active: l.active, warn: l.warn });
    if (l.active) humGain = Math.max(humGain, falloff(dist(l), 14));
  }
  if (humGain > 0.01) {
    if (!hum) hum = loop('engine.hum', { vol: 0, rate: 2.2 });
    hum.setVolume(humGain * 0.1, 0.1);
  } else if (hum) { hum.stop(0.3); hum = null; }

  // lifts
  let liftGain = 0, moving = false, mpos = null;
  for (const lf of S.lifts || []) {
    const was = liftPrev.get(lf);
    liftPrev.set(lf, lf.curOffset);
    if (was !== undefined && Math.abs(lf.curOffset - was) > 1e-5) liftLastMove.set(lf, clock);
    if (clock - (liftLastMove.get(lf) ?? -9) < 0.35) {
      moving = true; mpos = centre(lf.solid);
      liftGain = Math.max(liftGain, falloff(dist(lf.solid), 18));
    }
  }
  if (moving && liftGain > 0.01) {
    if (!rumble) rumble = loop('engine.low', { vol: 0, rate: 1.4 });
    rumble.setVolume(liftGain * 0.14, 0.1);
  } else if (rumble) { rumble.stop(0.2); rumble = null; }
  if (liftWasMoving && !moving && liftMovingPos) play('impact.metal', { vol: 0.2, pos: liftMovingPos, maxDist: 18, rate: 0.8 });
  liftWasMoving = moving; if (mpos) liftMovingPos = mpos;

  // door closing warning ticks
  for (const d of S.doors || []) {
    if (!d.open) continue;
    const left = d.openUntil - S.simTime;
    if (left > 0 && left < 0.5 && clock - (doorTick.get(d) ?? -9) > 0.15) {
      doorTick.set(d, clock);
      const p = d.art.position;
      play('ui.tick', { vol: 0.2, rate: 1.3, pos: [p.x, p.y + 1, p.z], maxDist: 14 });
    }
  }

  // exit portal shimmer
  const e = S.exitPos;
  const eg = e && S.state === 'play' ? falloff(Math.hypot(e.x - S.pos.x, e.y - S.pos.y, e.z - S.pos.z), 12) : 0;
  if (eg > 0.01) {
    if (!exitLoop) exitLoop = loop('computer', { vol: 0, rate: 2.2 });
    exitLoop.setVolume(eg * 0.1, 0.15);
  } else if (exitLoop) { exitLoop.stop(0.3); exitLoop = null; }

  // phase platforms
  for (const p of S.phases || []) {
    const was = phasePrev.get(p);
    phasePrev.set(p, p.solid);
    if (was !== undefined && was !== p.solid) {
      const q = p.art.position;
      play('forcefield', { vol: 0.2, rate: p.solid ? 1.3 : 0.9, pos: [q.x, q.y, q.z], maxDist: 18 });
    }
  }

  // checkpoints
  const cp = S.checkpoint ? S.checkpoint.idx : -1;
  if (syncCp) { syncCp = false; prevCp = cp; }
  else if (cp !== prevCp) { if (cp > prevCp) play('ui.confirm', { vol: 0.3 }); prevCp = cp; }
}
