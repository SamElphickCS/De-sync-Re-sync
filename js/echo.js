// The echo: your position history, sampling it, and snapping back to it.
import { S } from './state.js';
import { lerp } from './util.js';
import { SNAP_COOLDOWN, SNAP_COST } from './config.js';
import { addArt } from './art.js';
import { createAsset as createAfterimage } from '../art/assets/afterimage.js';
import { createAsset as createBurst } from '../art/assets/snap_burst.js';
import { flashHud } from './hud.js';
import { sfxSnap } from './audio.js';
import { fail } from './game.js';
import { emit } from './events.js';

export function snapshot() {
  const { pos, vel } = S;
  return { t: S.simTime, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z };
}

export function sample(t) {
  const h = S.history;
  if (t <= h[0].t) return h[0];
  if (t >= h[h.length - 1].t) return h[h.length - 1];
  let lo = 0, hi = h.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (h[m].t <= t) lo = m; else hi = m; }
  const a = h[lo], b = h[hi], k = (t - a.t) / (b.t - a.t);
  return { t, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k),
           vx: lerp(a.vx, b.vx, k), vy: lerp(a.vy, b.vy, k), vz: lerp(a.vz, b.vz, k) };
}

export const echoCorrupt = () => S.simTime < S.corruptUntil;

export function doSnap() {
  if (S.simTime - S.lastSnap < SNAP_COOLDOWN) return;
  const target = sample(S.simTime - S.L.delay);
  const { pos } = S;
  const dist = Math.hypot(target.x - pos.x, target.y - pos.y, target.z - pos.z);
  const corrupt = echoCorrupt();

  // afterimages along the path being undone
  const n = 8;
  for (let i = 1; i <= n; i++) {
    const s = sample(lerp(target.t, S.simTime, i / (n + 1)));
    const art = addArt(createAfterimage()); art.position.set(s.x, s.y, s.z);
    const max = 0.25 + 0.5 * (i / n);
    S.afterimages.push({ art, life: max, max, kind: 'afterimage' });
  }
  // burst where you re-appear (art/assets/snap_burst.js, 0.6 s)
  const burst = addArt(createBurst()); burst.position.set(target.x, target.y, target.z);
  S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });

  S.stutterFrom.copy(pos); S.stutterUntil = performance.now() / 1000 + 0.14;
  pos.set(target.x, target.y, target.z);          // velocity is KEPT: snapping preserves momentum
  // echo re-anchors here (you can't chain snaps further back); it stands still there, so zero its velocity
  // (otherwise a mid-jump snap would leave the echo's animation stuck in 'fall')
  S.history = [{ ...target, t: S.simTime, vx: 0, vy: 0, vz: 0 }];
  S.echo = S.history[0];
  S.lastSnap = S.simTime;
  S.desync += SNAP_COST;

  S.glitch = Math.min(1.2, 0.5 + dist / 10); S.shake = 0.25 + Math.min(0.4, dist / 40);
  flashHud(); sfxSnap();
  emit('snap', { dist });

  if (corrupt) fail('CORRUPTED');
  else if (S.desync > 1.001) fail('OVERLOAD');
}
