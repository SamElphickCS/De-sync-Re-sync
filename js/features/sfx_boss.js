// Audio-only: sound effects for the KERNEL PANIC boss fight (level 4).
// Driven by events emitted from features/boss.js (bossTile, bossRing, bossBot, bossButton, bossLaunch, bossHit,
// bossDeath) plus polling of the read-only test hook window.__oosBoss (active attack kind/time, bot positions).
// bossfx.js keeps its synthesised roar/boom/shriek; the samples here are layered on top of it.
import { S } from '../state.js';
import { on } from '../events.js';
import { play, loop } from '../sfx.js';
import { bossView } from './boss.js';

const live = () => S.state === 'play' || S.state === 'replay';
const BOSS_POS = [0, 4, 0];

let ringLoop = null, fenceLoop = null, cageLoop = null;
let botLoops = [];
let lastTile = 0, tileN = 0;
let lastStage = '';
let atk = null;                        // { kind, lastT, flags, beat }
let deathTimers = [];

function stopLoops(fade = 0.25) {
  for (const h of [ringLoop, fenceLoop, cageLoop, ...botLoops]) if (h) h.stop(fade);
  ringLoop = fenceLoop = cageLoop = null; botLoops = [];
  stopLaserLoops(fade);
}
function reset() {
  stopLoops(0.15);
  deathTimers.forEach(clearTimeout); deathTimers = [];
  atk = null; lastStage = ''; tileN = 0;
}
on('levelUnload', reset);
on('levelStart', reset);
on('fail', reset);

// ---------------- arena unfolding: each floor tile landing ----------------
on('bossTile', ({ x, z }) => {
  const now = performance.now();
  if (now - lastTile < 55) return;           // rate limit the cascade
  lastTile = now; tileN++;
  const pos = [x, 0, z];
  play('metal.click', { vol: 0.35, rate: 0.9, jitter: 0.12, pos, maxDist: 45 });
  if (tileN % 3 === 0) play('impact.metal', { vol: 0.22, rate: 1.1, jitter: 0.1, pos, maxDist: 45 });
});

// ---------------- ring drop ----------------
on('bossRing', ({ kind }) => {
  if (!live()) return;
  if (kind === 'drop') {
    if (ringLoop) ringLoop.stop(0.1);
    ringLoop = loop('thruster', { vol: 0.12, rate: 0.6 });
    ringLoop.setVolume(0.5, 1.1);
    ringLoop.setRate(1.5, 1.2);
    play('engine.low', { vol: 0.3, rate: 1.2, delay: 0.1 });       // the boss powering up as the ring falls
  } else if (kind === 'land') {
    if (ringLoop) { ringLoop.stop(0.12); ringLoop = null; }
    play('explosion.low', { vol: 0.75, jitter: 0.04 });
    play('impact.heavy', { vol: 0.7 });
    play('impact.metal', { vol: 0.4, delay: 0.08 });
    play('powerup', { vol: 0.25, delay: 0.5 });
  }
});

// ---------------- robots and drones ----------------
on('bossBot', ({ kind, x, y, z, wipe }) => {
  if (!live()) return;
  const pos = [x, y + 0.8, z];
  if (kind === 'spawn') {
    play('phaser.up', { vol: 0.28, rate: 1.2, delay: Math.random() * 0.15, pos, maxDist: 40 });
  } else if (kind === 'attack') {
    play('laser.small', { vol: 0.35, pos, maxDist: 25 });
    play('zap', { vol: 0.2, delay: 0.3, pos, maxDist: 25 });
  } else if (kind === 'die') {
    // a wipe (every robot destroyed at once when the fight ends) is staggered and a bit quieter
    const d = wipe === undefined ? 0 : 0.12 + wipe * 0.09, v = wipe === undefined ? 1 : 0.7;
    play('explosion', { vol: 0.4 * v, rate: 1.2, delay: d, pos, maxDist: 30 });
    play('break.glass', { vol: 0.3 * v, delay: d + 0.05, pos, maxDist: 30 });
  }
});

// ---------------- button pairs ----------------
on('bossButton', ({ kind, x, y, z }) => {
  if (!live()) return;
  const pos = [x, y + 0.3, z];
  if (kind === 'lit') {
    play('tone.two', { vol: 0.32, pos, maxDist: 40 });
  } else if (kind === 'lock') {
    play('powerup', { vol: 0.45 });
    play('forcefield', { vol: 0.4, delay: 0.1, pos, maxDist: 40 });
  } else if (kind === 'timeout') {
    play('ui.error', { vol: 0.3 });
  }
});

// ---------------- contact launch + stun ----------------
on('bossLaunch', ({ x, y, z }) => {
  if (!live()) return;
  play('impact.heavy', { vol: 0.55, pos: [x, y + 0.5, z] });
  play('thruster', { vol: 0.4, rate: 1.3, duration: 0.5 });
  play('ui.glitch', { vol: 0.3, delay: 0.05 });
});

// ---------------- damage stun (js/health.js sets S.stunUntil on every hit) ----------------
let stunned = false;
on('hurt', () => {
  if (!live() || !(S.simTime < (S.stunUntil ?? -1))) return;
  stunned = true;
  play('tone.down', { vol: 0.22, rate: 0.7, delay: 0.08 });          // dazed "wobble"
  play('engine.low', { vol: 0.12, rate: 2.4, duration: 0.35, delay: 0.05 });
});
function tickStun() {
  if (stunned && !(S.simTime < (S.stunUntil ?? -1))) { stunned = false; if (live()) play('ui.pluck', { vol: 0.18, rate: 1.2 }); }   // back in control
}
on('levelStart', () => { stunned = false; });

// ---------------- boss hurt / heal ----------------
on('bossHit', ({ buttons = 1, total = 4 }) => {
  play('impact.metal', { vol: 0.6, rate: 0.8 });
  play('explosion', { vol: 0.55, delay: 0.03 });
  play('explosion.low', { vol: 0.4, delay: 0.1 });
  play('phaser.up', { vol: 0.35, delay: 0.35 });        // you are healed
  if (buttons < total) play('break.glass', { vol: 0.2, delay: 0.2 });
});

// ---------------- death sequence (mirrors the timing in bossfx.js) ----------------
on('bossDeath', () => {
  stopLoops(0.3);
  deathTimers.forEach(clearTimeout); deathTimers = [];
  const later = (ms, fn) => deathTimers.push(setTimeout(fn, ms));
  play('explosion.low', { vol: 0.8 });
  play('impact.heavy', { vol: 0.6 });
  play('ui.glitch', { vol: 0.35, delay: 0.1 });
  const N = 12;
  for (let i = 0; i < N; i++) {
    const k = i / N;
    later(120 + k * k * 1300 + i * 20, () => {
      play(i % 3 === 2 ? 'explosion.low' : 'explosion', { vol: 0.35 + k * 0.4, jitter: 0.1 });
      if (i % 2 === 0) play('impact.metalDebris', { vol: 0.25 + k * 0.2, delay: 0.05 });
      if (i % 4 === 3) play('break.glass', { vol: 0.25 });
    });
  }
  later(1650, () => {
    play('explosion.low', { vol: 0.95, jitter: 0.02 });
    play('explosion', { vol: 0.85, delay: 0.05 });
    play('explosion.low', { vol: 0.7, delay: 0.2, rate: 0.8 });
    play('impact.heavy', { vol: 0.8, delay: 0.1 });
  });
  later(1900, () => play('powerup', { vol: 0.3 }));
});

// the homing laser lost track of you after a temporal snap
on('bossLaserLost', () => {
  if (!live()) return;
  play('ui.glitch', { vol: 0.35 });
  play('phaser.down', { vol: 0.3, rate: 1.3, delay: 0.05 });
});

// ---------------- per-frame: attacks, loops ----------------
let laserLoop = null, laserLoop2 = null;
function stopLaserLoops(fade) {
  if (laserLoop) { laserLoop.stop(fade); laserLoop = null; }
  if (laserLoop2) { laserLoop2.stop(fade); laserLoop2 = null; }
}
function attackSounds() {
  const hook = window.__oosBoss;
  const a = hook && hook.activeAttack;
  if (!a) { atk = null; if (cageLoop) { cageLoop.stop(0.15); cageLoop = null; } stopLaserLoops(0.2); return; }
  if (!atk || atk.kind !== a.kind || a.t < atk.lastT) {
    atk = { kind: a.kind, lastT: 0, flags: {}, beat: -1 };
    if (cageLoop) { cageLoop.stop(0.1); cageLoop = null; }
    stopLaserLoops(0.15);
  }
  const t = a.t, f = atk.flags;
  atk.lastT = t;
  if (a.kind === 'cage') {
    const pos = [a.cx, 1.5, a.cz];
    if (!f.start) {
      f.start = true;
      play('laser.retro', { vol: 0.5, pos, maxDist: 60 });
      play('forcefield', { vol: 0.45, delay: 0.1, pos, maxDist: 60 });
      cageLoop = loop('forcefield', { vol: 0.0 });
      cageLoop.setVolume(0.16, 0.4);
    }
    if (!f.strike && t >= 2.6) {
      f.strike = true;
      if (cageLoop) cageLoop.setVolume(0.0, 0.2);
      play('laser.large', { vol: 0.65 });
      play('zap', { vol: 0.5, delay: 0.05 });
      play('explosion', { vol: 0.4, delay: 0.1, rate: 1.2 });
    }
    if (t >= 3.05 && cageLoop) { cageLoop.stop(0.15); cageLoop = null; }
  } else if (a.kind === 'quadrant') {
    const beat = Math.floor(t / 0.5);
    if (t < 4.5 && beat !== atk.beat) {                      // alarm, speeding up as the purge nears
      atk.beat = beat;
      play('tone.three', { vol: 0.3, rate: 0.9 + 0.5 * Math.min(1, t / 4.5), jitter: 0.01 });
    }
    if (!f.blast && t >= 4.5) {
      f.blast = true;
      play('explosion.low', { vol: 0.85 });
      play('explosion', { vol: 0.75, delay: 0.04 });
      play('impact.heavy', { vol: 0.6, delay: 0.08 });
    }
  } else if (a.kind === 'laser') {
    // homing core laser (boss.js): 1.4 s charge on the chest core, 7 s firing, 0.5 s power-down
    if (!f.warn) {
      f.warn = true;
      play('phaser.up', { vol: 0.45, rate: 0.7 });                 // charging the reactor
      play('forcefield', { vol: 0.35, rate: 0.8, delay: 0.3 });
      play('zap.up', { vol: 0.3, delay: 0.9 });
    }
    if (!f.fire && t >= 1.4) {
      f.fire = true;
      play('laser.large', { vol: 0.75, rate: 0.75 });
      play('explosion.low', { vol: 0.55, delay: 0.03 });
      laserLoop = loop('engine.hum', { vol: 0, rate: 2.6 });          // sustained beam roar
      laserLoop.setVolume(0.22, 0.2);
      laserLoop2 = loop('forcefield', { vol: 0, rate: 0.6 });
      laserLoop2.setVolume(0.14, 0.2);
    }
    if (f.fire && !f.end && t < 8.4) {                               // the roar wavers so it feels alive
      if (laserLoop) laserLoop.setRate(2.4 + 0.4 * Math.sin(t * 7), 0.05);
      const beat = Math.floor(t / 0.45);
      if (beat !== atk.beat) { atk.beat = beat; play('zap', { vol: 0.12, rate: 0.8 + Math.random() * 0.4 }); }
    }
    if (!f.end && t >= 8.4) {
      f.end = true;
      play('phaser.down', { vol: 0.4, rate: 0.8 });
      stopLaserLoops(0.4);
    }
  }
}

function botHum() {
  const hook = window.__oosBoss;
  const bots = hook ? hook.botList.filter(b => !b.dead) : [];
  const near = bots.map(b => ({ b, d: Math.hypot(b.x - S.pos.x, b.y - S.pos.y, b.z - S.pos.z) }))
    .filter(o => o.d < 16).sort((p, q) => p.d - q.d).slice(0, 3);
  while (botLoops.length < 3 && near.length > botLoops.length) botLoops.push(loop('engine.low', { vol: 0, rate: 1.7 }));
  botLoops.forEach((h, i) => {
    const o = near[i];
    h.setVolume(o ? 0.07 * Math.pow(1 - o.d / 16, 2) : 0, 0.15);
  });
}

function fenceHum() {
  const cfg = S.L && S.L.boss;
  if (!cfg) return;
  const R = (cfg.ringOuterDiam ?? 20) * 0.5 * cfg.cubeSize;
  const gap = Math.max(0, R - Math.hypot(S.pos.x, S.pos.z));
  const v = 0.11 * Math.pow(Math.max(0, 1 - gap / 14), 2) + (S.pos.y > 1 ? 0.01 : 0);
  if (!fenceLoop) fenceLoop = loop('engine.hum', { vol: 0, rate: 2.2 });
  fenceLoop.setVolume(v, 0.2);
}

export function tick() {
  tickStun();
  const v = bossView();
  if (!v.active || !live()) {
    if (ringLoop || fenceLoop || cageLoop || botLoops.length) stopLoops(0.2);
    atk = null; lastStage = v.stage;
    return;
  }
  if (v.stage !== lastStage) {
    if (v.stage === 'fold_square') {
      play('phaser.up', { vol: 0.35, rate: 0.8 });
      play('door.scifiOpen', { vol: 0.35, delay: 0.1 });
    }
    lastStage = v.stage;
  }
  if (v.stage === 'fold_arena' || v.stage === 'boss_fight') fenceHum();
  else if (fenceLoop) { fenceLoop.stop(0.3); fenceLoop = null; }
  if (v.stage === 'boss_fight') { attackSounds(); botHum(); }
  else if (botLoops.length) { botLoops.forEach(h => h.stop(0.2)); botLoops = []; }
}
