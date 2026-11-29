// Picks animation names for the player and echo art (art/CONTRACT.md §7) and writes
// state.anim / state.animTime / state.speed on their art groups every frame.
import { S } from './state.js';
import { playerArt, echoArt } from './characters.js';
import { player, ghost } from './scene.js';
import { sampleGroundHeight } from './physics.js';

// A tracker smooths out one-frame blips (e.g. the echo's vy crossing 0 at the top of a jump).
function tracker() { return { anim: 'idle', animTime: 0, candidate: 'idle', candidateTime: 0 }; }
const playerT = tracker(), echoT = tracker();
let echoOverride = null;     // e.g. 'smug' during death replays (set by features/replays.js each frame)
let playerOverride = null;   // e.g. 'victory' during portal exit (set by features/portal.js each frame)
let playerIdleTime = 0;
export function overrideEchoAnim(name) { echoOverride = name; }
export function overridePlayerAnim(name) { playerOverride = name; }

function choose(t, { grounded, vy, speed, snapped, stunned }) {
  if (snapped) return 'snap';
  if (stunned) return 'stun';
  if (!grounded) return vy > 0.5 ? 'jump' : 'fall';
  if (t.anim === 'jump' || t.anim === 'fall') return 'land';
  if (t.anim === 'land' && t.animTime < 0.15) return 'land';
  return speed > 8 ? 'sprint' : speed > 0.5 ? 'run' : 'idle';
}

function step(t, want, dt, hold) {
  if (want === t.anim) { t.animTime += dt; t.candidate = want; t.candidateTime = 0; return; }
  if (want === t.candidate) t.candidateTime += dt; else { t.candidate = want; t.candidateTime = 0; }
  // jumps, snaps, landings, stuns and victory switch immediately; everything else must persist for `hold` seconds
  if (want === 'jump' || want === 'snap' || want === 'land' || want === 'stun' || want === 'victory' || t.candidateTime >= hold) { t.anim = want; t.animTime = 0; }
  else t.animTime += dt;
}

function write(art, t, speed, vy = 0, stunned = false) {
  const s = art.userData.state;
  s.anim = t.anim; s.animTime = t.animTime; s.speed = speed; s.vy = vy; s.stunned = Boolean(stunned);
}

const clampVal = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function updateTerrainIK(art, x, y, z, yaw, grounded) {
  const s = art.userData.state;
  if (!grounded) {
    s.footOffsetL = 0; s.footOffsetR = 0; s.groundSlope = 0;
    return 0;
  }
  const cY = sampleGroundHeight(x, y, z);
  if (cY === null) {
    s.footOffsetL = 0; s.footOffsetR = 0; s.groundSlope = 0;
    return 0;
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const lY = sampleGroundHeight(x - rx * 0.14, y, z - rz * 0.14) ?? cY;
  const rY = sampleGroundHeight(x + rx * 0.14, y, z + rz * 0.14) ?? cY;
  const fY = sampleGroundHeight(x + fx * 0.25, y, z + fz * 0.25) ?? cY;
  const bY = sampleGroundHeight(x - fx * 0.25, y, z - fz * 0.25) ?? cY;
  s.footOffsetL = clampVal(lY - cY, -0.25, 0.25);
  s.footOffsetR = clampVal(rY - cY, -0.25, 0.25);
  s.groundSlope = clampVal(Math.atan2(fY - bY, 0.5), -0.45, 0.45);
  return clampVal(cY - y, -0.10, 0.10);
}

export function updateAnimations(dt) {
  if (!S.L) return;
  const playing = S.state === 'play' || S.state === 'won';

  const pSpeed = Math.hypot(S.vel.x, S.vel.z);
  const pStunned = playing && S.simTime < (S.stunUntil ?? -1);
  const sinceSnap = S.lastSnap < 0 ? Infinity : S.simTime - S.lastSnap;
  if (playing && S.grounded && pSpeed <= 0.5 && !playerOverride && !pStunned && sinceSnap >= 0.3) {
    playerIdleTime += dt;
  } else {
    playerIdleTime = 0;
  }
  let pWant = playerOverride || (playing ? choose(playerT, { grounded: S.grounded, vy: S.vel.y, speed: pSpeed, snapped: sinceSnap < 0.3, stunned: pStunned }) : 'idle');
  if (pWant === 'idle' && playerIdleTime >= 4.0) pWant = 'bored';
  step(playerT, pWant, dt, 0.05);
  write(playerArt, playerT, playerOverride === 'run' ? 6 : pSpeed, S.vel.y, pStunned);
  S.groundBumpY = updateTerrainIK(playerArt, S.pos.x, S.pos.y, S.pos.z, player.rotation.y, S.grounded);
  playerOverride = null;

  const e = S.echo, eSpeed = Math.hypot(e.vx, e.vz);
  const eGrounded = Math.abs(e.vy) < 0.05;
  const want = echoOverride || (playing ? choose(echoT, { grounded: eGrounded, vy: e.vy, speed: eSpeed, snapped: false, stunned: false }) : 'idle');
  step(echoT, want, dt, 0.08);
  write(echoArt, echoT, echoOverride === 'sprint' ? 10 : eSpeed, e.vy, false);
  S.echoBumpY = updateTerrainIK(echoArt, e.x, e.y, e.z, ghost.rotation.y, eGrounded);
  echoOverride = null;     // must be re-requested every frame
}
