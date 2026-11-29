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
import { isSpatialActive, snapToGrid, syncEcho, getDesyncState, SPATIAL_MAX_DIST, SPATIAL_COOLDOWN } from './desync.js';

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

export function doSnap(opts = {}) {
  if (S.state !== 'play' || S.simTime - S.lastSnap < SNAP_COOLDOWN) return;
  if (S.levelPack === 'main' && !(S.ds.temporalActive || S.ds.frozen || S.ds.spatialStage > 0 || isSpatialActive())) return;
  const e = S.echo;
  const target = S.ds.gridSize > 0
    ? { ...e, x: snapToGrid(e.x), y: snapToGrid(e.y), z: snapToGrid(e.z) }
    : e;
  const { pos, vel } = S;
  const dx = target.x - pos.x, dy = target.y - pos.y, dz = target.z - pos.z;
  const dist = Math.hypot(dx, dy, dz);
  const corrupt = echoCorrupt();
  const spatialSlingshot = Boolean(opts && opts.slingshot) || S.ds.spatialStage > 0;
  const rubberband = S.ds.mode === 'rubberband' || Boolean(opts && opts.rubberband) || spatialSlingshot;
  const direct = rubberband || S.ds.frozen || isSpatialActive() || S.ds.gridSize > 0;

  // afterimages along the path being undone (or straight line for spatial/frozen/rubberband)
  const n = 8;
  for (let i = 1; i <= n; i++) {
    const f = i / (n + 1);
    const s = direct
      ? { x: lerp(pos.x, target.x, f), y: lerp(pos.y, target.y, f), z: lerp(pos.z, target.z, f) }
      : sample(lerp(target.t, S.simTime, f));
    const art = addArt(createAfterimage()); art.position.set(s.x, s.y, s.z);
    const max = 0.25 + 0.5 * (i / n);
    S.afterimages.push({ art, life: max, max, kind: 'afterimage' });
  }
  // burst where you re-appear (or launch from in rubberband mode; art/assets/snap_burst.js, 0.6 s)
  const burstPos = rubberband ? pos : target;
  const burst = addArt(createBurst()); burst.position.set(burstPos.x, burstPos.y, burstPos.z);
  S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });

  if (rubberband) {
    if (spatialSlingshot) {
      const stretch = Math.min(1, Math.max(0.25, dist / SPATIAL_MAX_DIST));
      const horiz = Math.hypot(dx, dz);
      const dirX = horiz > 0.25 ? dx / horiz : -Math.sin(S.yaw);
      const dirZ = horiz > 0.25 ? dz / horiz : -Math.cos(S.yaw);
      const vHoriz = 10 + 10 * stretch;
      let vy = 0;
      if (dy > 0.15) {
        vy = Math.min(11.1, 1.8 + (dy - 0.15) * 12.0);
      } else if (dy < -0.18) {
        vy = Math.max(-14, (dy + 0.18) * 6.0);
      }
      vel.set(dirX * vHoriz, vy, dirZ * vHoriz);
      if (vy > 0.1) {
        S.grounded = false;
        S.launchUntil = S.simTime + 0.95;
      } else {
        S.launchUntil = S.simTime + 0.45;
      }
      S.ds.spatialStage = 0;
      S.ds.spatialExpiresAt = -1;
      S.ds.spatialCooldownUntil = S.simTime + SPATIAL_COOLDOWN;
      S.ds.spatialOffset = [0, 0, 0];
      S.ds.mode = 'temporal';
      S.history = [{ ...snapshot(), vx: 0, vy: 0, vz: 0 }];
      syncEcho();
      emit('desyncChange', getDesyncState());
    } else if (dist > 0.05) {
      const p = S.ds.rubberbandPower;
      vel.set((dx / dist) * p, Math.max((dy / dist) * p, p * 0.3), (dz / dist) * p);
      S.grounded = false;
    }
  } else {
    S.stutterFrom.copy(pos); S.stutterUntil = performance.now() / 1000 + 0.14;
    pos.set(target.x, target.y, target.z);          // velocity is KEPT: snapping preserves momentum
    // echo re-anchors here (you can't chain snaps further back); it stands still there, so zero its velocity
    // (otherwise a mid-jump snap would leave the echo's animation stuck in 'fall')
    S.history = [{ ...target, t: S.simTime, vx: 0, vy: 0, vz: 0 }];
    S.ds.temporalActive = false;
    if (S.ds.frozen) {
      S.ds.frozen = false;
      if (S.ds.mode === 'freeze') S.ds.mode = 'temporal';
    }
    syncEcho();
  }
  S.lastSnap = S.simTime;
  S.desync += S.levelPack === 'main' ? 0.18 : SNAP_COST;

  S.glitch = Math.min(1.2, 0.5 + dist / 10); S.shake = 0.25 + Math.min(0.4, dist / 40);
  flashHud(); sfxSnap();
  emit('snap', { dist, rubberband });

  if (corrupt) fail('CORRUPTED');
  else if (S.desync > 1.001) fail('OVERLOAD');
}
