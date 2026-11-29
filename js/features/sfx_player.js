// Player movement sounds (audio only): footsteps by surface, landings, take-off rustle, falling air rush.
// Driven by the per-physics-step 'step' event (so framerate desync's 4 Hz teleport ticks give one step per tick)
// plus tick() for the smooth air-rush loop.
import { S } from '../state.js';
import { on } from '../events.js';
import { play, loop } from '../sfx.js';

const MIN_AIR = 0.12;          // s airborne before a landing counts
const TELEPORT = 2.5;          // m per normal step that means respawn/teleport, not walking

let prevGrounded = true, prevX = 0, prevY = 0, prevZ = 0, havePrev = false;
let airSince = 0, airVy = 0, stepAcc = 0, stepN = 0, foot = 0;
let rush = null, rushVol = 0;

function reset() {
  havePrev = false; prevGrounded = true; airVy = 0; airSince = 0; stepAcc = 0; stepN = 0;
  if (rush) { rush.stop(0.2); rush = null; }
  rushVol = 0;
}

function surface() {
  const L = S.L;
  const t = L && !L.boss ? L.theme : null;
  if (t === 'meadow') return { g: 'step.grass', rate: 1, stone: false };
  if (t === 'desert') return { g: 'step.sand', rate: 1, stone: false };
  if (t === 'winter') return { g: 'step.snow', rate: 1, stone: false };
  return { g: 'step.stone', rate: 1.12, stone: true };
}

function footstep(sp, vol, sprint) {
  const s = surface();
  foot ^= 1;
  const rate = s.rate * (foot ? 1.04 : 0.96) * (sprint ? 1.04 : 1);
  play(s.g, { vol, rate, jitter: 0.05 });
  if (s.stone) {
    stepN++;
    if (stepN % 3 === 0) play('metal.click', { vol: vol * 0.25, rate: 1.1, jitter: 0.1 });
  }
}

function onStep() {
  if (S.state !== 'play') { havePrev = false; return; }
  const x = S.pos.x, y = S.pos.y, z = S.pos.z;
  const g = S.grounded, vy = S.vel.y;
  const now = S.simTime;
  const thin = S.ds.underclockThinWall;
  if (!havePrev) {
    havePrev = true; prevX = x; prevY = y; prevZ = z; prevGrounded = g; airVy = Math.min(0, vy); airSince = now; stepAcc = 0;
    return;
  }
  const d = Math.hypot(x - prevX, z - prevZ);
  const teleported = !thin && (d > TELEPORT || Math.abs(y - prevY) > 6);
  prevX = x; prevY = y; prevZ = z;
  if (teleported) { prevGrounded = g; airSince = now; airVy = Math.min(0, vy); stepAcc = 0; return; }

  if (prevGrounded && !g) {                         // left the ground
    airSince = now; airVy = vy; stepAcc = 0;
    if (vy > 3) play('cloth', { vol: 0.14, rate: 1.1, jitter: 0.08 });
  } else if (!g) {
    airVy = vy;                                      // last airborne vertical speed (before ground zeroes it)
  } else if (!prevGrounded) {                        // landed
    const air = now - airSince;
    if (air > MIN_AIR) landing(-airVy);
    stepAcc = 0;
  } else if (d > 0.02) {                             // walking on the ground
    const hs = thin ? d / 0.25 : Math.hypot(S.vel.x, S.vel.z);
    const sprint = hs > 8;
    if (thin) {
      footstep(null, 0.26, sprint);                  // one step per (4 Hz) physics tick
    } else {
      stepAcc += d;
      const stride = sprint ? 0.82 : 0.62;
      if (stepAcc >= stride) { stepAcc -= stride; if (stepAcc > stride) stepAcc = 0; footstep(null, sprint ? 0.27 : 0.2, sprint); }
    }
  }
  prevGrounded = g;
}

function landing(fall) {
  if (fall < 3) { footstep(null, 0.26, false); return; }
  const s = surface();
  if (fall < 9) {
    play(s.g, { vol: 0.34, rate: 0.92 * s.rate, jitter: 0.06 });
    play('cloth', { vol: 0.14, rate: 1, jitter: 0.1 });
  } else if (fall < 17) {
    play(s.g, { vol: 0.34, rate: 0.85 * s.rate, jitter: 0.06 });
    play('impact.soft', { vol: 0.3, jitter: 0.08 });
    play('cloth', { vol: 0.16, rate: 0.9, jitter: 0.1 });
  } else {
    play(s.g, { vol: 0.38, rate: 0.8 * s.rate, jitter: 0.05 });
    play('impact.heavy', { vol: 0.4, jitter: 0.06 });
  }
}

on('step', onStep);
on('levelStart', reset);
on('levelUnload', reset);
on('fail', reset);

export function tick(dt) {
  const falling = S.state === 'play' && !S.grounded ? -S.vel.y : 0;
  const target = falling > 8 ? Math.min(0.12, (falling - 8) / 24 * 0.12) : 0;
  if (target <= 0) {
    if (rush) { rush.stop(0.25); rush = null; }
    rushVol = 0;
    return;
  }
  if (!rush) rush = loop('amb.wind', { vol: 0 });
  rushVol += (target - rushVol) * Math.min(1, dt * 6);
  rush.setVolume(rushVol, 0.1);
  rush.setRate(0.9 + Math.min(0.5, (falling - 8) / 30), 0.2);
}
