// Picks animation names for the player and echo art (art/CONTRACT.md §7) and writes
// state.anim / state.animTime / state.speed on their art groups every frame.
import { S } from './state.js';
import { playerArt, echoArt } from './characters.js';

// A tracker smooths out one-frame blips (e.g. the echo's vy crossing 0 at the top of a jump).
function tracker() { return { anim: 'idle', animTime: 0, candidate: 'idle', candidateTime: 0 }; }
const playerT = tracker(), echoT = tracker();
let echoOverride = null;     // e.g. 'dance' while the echo taunts (set by features/taunts.js each frame)
let playerOverride = null;   // e.g. 'victory' during portal exit (set by features/portal.js each frame)
export function overrideEchoAnim(name) { echoOverride = name; }
export function overridePlayerAnim(name) { playerOverride = name; }

function choose(t, { grounded, vy, speed, snapped }) {
  if (snapped) return 'snap';
  if (!grounded) return vy > 0.5 ? 'jump' : 'fall';
  if (t.anim === 'jump' || t.anim === 'fall') return 'land';
  if (t.anim === 'land' && t.animTime < 0.15) return 'land';
  return speed > 8 ? 'sprint' : speed > 0.5 ? 'run' : 'idle';
}

function step(t, want, dt, hold) {
  if (want === t.anim) { t.animTime += dt; t.candidate = want; t.candidateTime = 0; return; }
  if (want === t.candidate) t.candidateTime += dt; else { t.candidate = want; t.candidateTime = 0; }
  // jumps, snaps, landings and victory switch immediately; everything else must persist for `hold` seconds
  if (want === 'jump' || want === 'snap' || want === 'land' || want === 'victory' || t.candidateTime >= hold) { t.anim = want; t.animTime = 0; }
  else t.animTime += dt;
}

function write(art, t, speed) {
  const s = art.userData.state;
  s.anim = t.anim; s.animTime = t.animTime; s.speed = speed;
}

export function updateAnimations(dt) {
  if (!S.L) return;
  const playing = S.state === 'play' || S.state === 'won';

  const pSpeed = Math.hypot(S.vel.x, S.vel.z);
  const sinceSnap = S.lastSnap < 0 ? Infinity : S.simTime - S.lastSnap;
  const pWant = playerOverride || (playing ? choose(playerT, { grounded: S.grounded, vy: S.vel.y, speed: pSpeed, snapped: sinceSnap < 0.3 }) : 'idle');
  step(playerT, pWant, dt, 0.05);
  write(playerArt, playerT, playerOverride === 'run' ? 6 : pSpeed);
  playerOverride = null;

  const e = S.echo, eSpeed = Math.hypot(e.vx, e.vz);
  const want = echoOverride || (playing ? choose(echoT, { grounded: Math.abs(e.vy) < 0.05, vy: e.vy, speed: eSpeed, snapped: false }) : 'idle');
  step(echoT, want, dt, 0.08);
  write(echoArt, echoT, echoOverride === 'sprint' ? 10 : eSpeed);
  echoOverride = null;     // must be re-requested every frame
}
