// Fixed-step simulation: movement, collision, buttons, doors, hazards, exit.
import { S } from './state.js';
import { $, approach } from './util.js';
import { WALK, SPRINT, JUMP_V, GRAVITY, HALF_W, HEIGHT, DESYNC_DECAY, CORRUPT_LINGER } from './config.js';
import { doSnap, sample, snapshot, echoCorrupt } from './echo.js';
import { win, fail } from './game.js';
import { banner } from './hud.js';
import { sfxJump, sfxButton, sfxEchoButton, sfxCorrupt, sfxDoorOpen, sfxDoorClose } from './audio.js';
import { emit } from './events.js';
import { effectiveDelay, computeEcho, isInvincible } from './desync.js';

const STEP_UP = 0.65;
export const octDist = (x, z) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2);
function inOctXZ(px, pz, s) {
  const dx = px - s.oct.cx;
  const dz = pz - s.oct.cz;
  const d = octDist(dx, dz);
  if (!(d + HALF_W > s.oct.innerR && d - HALF_W < s.oct.outerR)) return false;
  if (s.oct.diagGap) {
    const diagDiff = Math.abs(Math.abs(dx) - Math.abs(dz)) * Math.SQRT1_2;
    if (diagDiff + HALF_W <= s.oct.diagGap) return false;
  }
  return true;
}

function terrainTopY(s, px, pz) {
  const fn = s.terrain && s.islandArt && s.islandArt.userData && s.islandArt.userData.getSurfaceY;
  if (typeof fn !== 'function') return null;
  const cx = (s.min.x + s.max.x) * 0.5;
  const cz = (s.min.z + s.max.z) * 0.5;
  const r = HALF_W * 0.7;
  let best = null;
  const pts = [[px, pz], [px - r, pz], [px + r, pz], [px, pz - r], [px, pz + r]];
  for (let i = 0; i < 5; i++) {
    const x = pts[i][0], z = pts[i][1];
    if (x < s.min.x || x > s.max.x || z < s.min.z || z > s.max.z) continue;
    const v = fn(x - cx, z - cz);
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const sy = s.min.y + v;
    if (best === null || sy > best) best = sy;
  }
  return best;
}

function rampTopY(s, px, pz) {
  const r = s.ramp;
  const dx = px - r.cx, dz = pz - r.cz;
  const u = dx * r.dirX + dz * r.dirZ;
  const v = -dx * r.dirZ + dz * r.dirX;
  if (u + HALF_W <= -r.halfLen || u - HALF_W >= r.halfLen || Math.abs(v) >= r.halfWid + HALF_W) return null;
  const t = Math.max(0, Math.min(1, (u + r.halfLen) / (2 * r.halfLen)));
  return r.y0 + t * r.h;
}

export function overlapsAt(px, py, pz, s) {
  if (s.oct) {
    return inOctXZ(px, pz, s) && py < s.max.y && py + HEIGHT > s.min.y;
  }
  if (px - HALF_W >= s.max.x || px + HALF_W <= s.min.x ||
      pz - HALF_W >= s.max.z || pz + HALF_W <= s.min.z) return false;
  if (s.ramp) {
    const topY = rampTopY(s, px, pz);
    return topY !== null && py < topY && py + HEIGHT > s.min.y;
  }
  if (s.terrain) {
    const topY = terrainTopY(s, px, pz);
    return topY !== null && py < topY && py + HEIGHT > s.min.y;
  }
  return py < s.max.y && py + HEIGHT > s.min.y;
}
const overlaps = s => overlapsAt(S.pos.x, S.pos.y, S.pos.z, s);
const isSolid = s => !(s.door && s.door.open) && !(s.phase && !s.phase.solid);
export const isThinWall = s => Boolean(
  !s.door && !s.phase && !s.oct && !s.ramp &&
  (s.max.y - s.min.y) >= 1.5 &&
  ((s.max.x - s.min.x) <= 0.55 || (s.max.z - s.min.z) <= 0.55)
);

export function sampleGroundHeight(x, y, z) {
  let best = null;
  for (const s of S.solids) {
    if (!isSolid(s)) continue;
    if (s.oct) {
      if (!inOctXZ(x, z, s)) continue;
      if (s.max.y <= y + 0.75 && (best === null || s.max.y > best)) best = s.max.y;
      continue;
    }
    if (x + HALF_W <= s.min.x || x - HALF_W >= s.max.x || z + HALF_W <= s.min.z || z - HALF_W >= s.max.z) continue;
    if (s.ramp) {
      const sy = rampTopY(s, x, z);
      if (sy !== null && sy <= y + 0.75 && (best === null || sy > best)) best = sy;
      continue;
    }
    let sy = s.max.y;
    const fn = s.islandArt && s.islandArt.userData && s.islandArt.userData.getSurfaceY;
    if (typeof fn === 'function') {
      if (x < s.min.x || x > s.max.x || z < s.min.z || z > s.max.z) {
        sy = s.terrain ? terrainTopY(s, x, z) : s.max.y;
      } else {
        const cx = (s.min.x + s.max.x) * 0.5;
        const cz = (s.min.z + s.max.z) * 0.5;
        const v = fn(x - cx, z - cz);
        sy = (typeof v === 'number' && Number.isFinite(v)) ? (s.min.y + v) : (s.terrain ? terrainTopY(s, x, z) : null);
      }
      if (sy === null) continue;
    }
    if (sy > y + 0.75) continue;
    if (best === null || sy > best) best = sy;
  }
  return best;
}

function moveAxis(k, d) {
  if (d === 0) return;
  const { pos, vel } = S;
  pos[k] += d;
  for (const s of S.solids) {
    if (!isSolid(s) || (S.ds.underclockThinWall && isThinWall(s))) continue;
    if (s.oct) {
      if (!inOctXZ(pos.x, pos.z, s) || pos.y >= s.max.y || pos.y + HEIGHT <= s.min.y) continue;
      if (k === 'y') {
        if (d < 0) { pos.y = s.max.y; S.grounded = true; } else pos.y = s.min.y - HEIGHT;
        vel.y = 0;
      } else {
        pos[k] -= d;
        vel[k] = 0;
      }
      continue;
    }
    if (pos.x - HALF_W >= s.max.x || pos.x + HALF_W <= s.min.x ||
        pos.z - HALF_W >= s.max.z || pos.z + HALF_W <= s.min.z) continue;
    if (s.terrain || s.ramp) {
      const topY = s.ramp ? rampTopY(s, pos.x, pos.z) : terrainTopY(s, pos.x, pos.z);
      if (topY === null || pos.y >= topY || pos.y + HEIGHT <= s.min.y) continue;
      if (k === 'y') {
        if (d < 0) { pos.y = topY; S.grounded = true; vel.y = 0; }
        else if (pos.y + HEIGHT - d <= s.min.y + 0.35) { pos.y = s.min.y - HEIGHT; vel.y = 0; }
      } else if (topY - pos.y <= STEP_UP) {
        pos.y = topY;
      } else {
        pos[k] -= d;
        vel[k] = 0;
      }
      continue;
    }
    if (!overlaps(s)) continue;
    if (k === 'y') {
      if (d < 0) { pos.y = s.max.y; S.grounded = true; } else pos.y = s.min.y - HEIGHT;
      vel.y = 0;
    } else {
      pos[k] = d > 0 ? s.min[k] - HALF_W - 1e-4 : s.max[k] + HALF_W + 1e-4;
      vel[k] = 0;
    }
  }
}

// push out of anything we ended up inside (doors closing, phase platforms appearing)
function depenetrate() {
  const { pos } = S;
  for (const s of S.solids) {
    if (!isSolid(s) || (S.ds.underclockThinWall && isThinWall(s)) || !overlaps(s)) continue;
    if (s.oct) {
      if (s.max.y - pos.y <= STEP_UP) pos.y = s.max.y;
      else if (pos.y + HEIGHT - s.min.y <= 0.4) pos.y = s.min.y - HEIGHT;
      else {
        const dx = pos.x - s.oct.cx, dz = pos.z - s.oct.cz;
        const r = Math.hypot(dx, dz) || 1;
        const pushOut = r < (s.oct.innerR + s.oct.outerR) * 0.5 ? -1 : 1;
        pos.x += (dx / r) * pushOut * 0.08;
        pos.z += (dz / r) * pushOut * 0.08;
      }
      continue;
    }
    if (s.terrain || s.ramp) {
      const topY = s.ramp ? rampTopY(s, pos.x, pos.z) : terrainTopY(s, pos.x, pos.z);
      if (topY !== null && topY - pos.y <= STEP_UP) pos.y = topY;
      else if (s.ramp && topY !== null) {
        pos.x -= s.ramp.dirX * 0.08;
        pos.z -= s.ramp.dirZ * 0.08;
      }
      continue;
    }
    const opts = [
      [s.max.x - (pos.x - HALF_W), 'x', 1], [(pos.x + HALF_W) - s.min.x, 'x', -1],
      [s.max.y - pos.y, 'y', 1], [(pos.y + HEIGHT) - s.min.y, 'y', -1],
      [s.max.z - (pos.z - HALF_W), 'z', 1], [(pos.z + HALF_W) - s.min.z, 'z', -1],
    ].sort((a, b) => a[0] - b[0]);
    const [amt, k, sign] = opts[0];
    pos[k] += sign * (amt + 1e-3);
  }
}

const padHit = (b, x, y, z) => Math.abs(x - b.x) < 0.95 && Math.abs(z - b.z) < 0.95 && y > b.y - 0.4 && y < b.y + 0.75;
let idleTime = 0, nextIdleEmit = 0.5;

export function physStep(dt) {
  if (S.wantSnap) { S.wantSnap = false; doSnap(); if (S.state !== 'play') return; }
  const { pos, vel, keys, L } = S;

  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), rx = Math.cos(S.yaw), rz = -Math.sin(S.yaw);
  let ix = 0, iz = 0;
  if (keys.has('KeyW')) { ix += fx; iz += fz; }
  if (keys.has('KeyS')) { ix -= fx; iz -= fz; }
  if (keys.has('KeyD')) { ix += rx; iz += rz; }
  if (keys.has('KeyA')) { ix -= rx; iz -= rz; }
  const len = Math.hypot(ix, iz); if (len > 0) { ix /= len; iz /= len; }
  const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight')) ? SPRINT : WALK;
  const launching = S.simTime < S.launchUntil;
  if (launching && !S.grounded) {
    if (len > 0) {
      vel.x += ix * 6 * dt;
      vel.z += iz * 6 * dt;
    }
  } else {
    const a = (launching ? 14 : S.grounded ? 90 : 30) * dt;
    vel.x = approach(vel.x, ix * speed, a);
    vel.z = approach(vel.z, iz * speed, a);
  }

  if (S.grounded) S.ds.airJumpsLeft = S.ds.extraJumps;
  S.coyote = S.grounded ? 0.1 : S.coyote - dt;
  S.jumpBuffer -= dt;
  if (S.jumpBuffer > 0 && S.coyote > 0) { vel.y = JUMP_V; S.jumpBuffer = 0; S.coyote = 0; sfxJump(); }
  else if (S.jumpBuffer > 0 && S.ds.airJumpsLeft > 0) { vel.y = JUMP_V; S.jumpBuffer = 0; S.ds.airJumpsLeft--; sfxJump(); }
  vel.y = Math.max(vel.y - GRAVITY * dt, -30);

  depenetrate();
  const wasGrounded = S.grounded;
  S.grounded = false;
  moveAxis('x', vel.x * dt);
  moveAxis('z', vel.z * dt);
  moveAxis('y', vel.y * dt);
  if (wasGrounded && !S.grounded && vel.y <= 0) {
    for (const s of S.solids) {
      if (!isSolid(s) || (!s.terrain && !s.ramp)) continue;
      if (pos.x - HALF_W >= s.max.x || pos.x + HALF_W <= s.min.x ||
          pos.z - HALF_W >= s.max.z || pos.z + HALF_W <= s.min.z) continue;
      const topY = s.ramp ? rampTopY(s, pos.x, pos.z) : terrainTopY(s, pos.x, pos.z);
      if (topY !== null && pos.y >= topY && pos.y - topY <= 0.45) {
        pos.y = topY; S.grounded = true; vel.y = 0; break;
      }
    }
  }
  if (!wasGrounded && S.grounded) S.launchUntil = -1;

  S.simTime += dt;
  S.history.push(snapshot());
  const delay = effectiveDelay();
  const keep = S.simTime - Math.max(delay, L.delay);
  while (S.history.length > 2 && S.history[1].t <= keep) S.history.shift();
  const echo = S.echo = computeEcho(sample(S.simTime - delay));
  S.desync = Math.max(0, S.desync - DESYNC_DECAY * dt);

  // standing still (for echo taunts etc.)
  const moving = Math.hypot(vel.x, vel.z) > 0.3 || !S.grounded;
  if (moving) { idleTime = 0; nextIdleEmit = 0.5; }
  else if ((idleTime += dt) >= nextIdleEmit) { nextIdleEmit += 0.5; emit('idle', { seconds: idleTime }); }

  // phase platforms: solid while the echo stands in their shadow
  for (const p of S.phases)
    p.solid = echo.x + HALF_W > p.x0 && echo.x - HALF_W < p.x1 && echo.z + HALF_W > p.z0 && echo.z - HALF_W < p.z1;

  for (const b of S.buttons) {
    const inside = padHit(b, pos.x, pos.y, pos.z);
    if (inside) {
      if (!b.down) { sfxButton(); emit('button', { echo: false }); }
      for (const d of b.doors) d.openUntil = S.simTime + d.openTime;
      for (const lf of b.lifts) lf.downUntil = S.simTime + lf.openTime;
    }
    b.down = inside;
  }
  for (const b of S.echoButtons) {
    const inside = padHit(b, echo.x, echo.y, echo.z);
    if (inside) {
      if (!b.down) { sfxEchoButton(); emit('button', { echo: true }); }
      for (const d of b.doors) d.openUntil = S.simTime + d.openTime;
      for (const lf of b.lifts) lf.downUntil = S.simTime + lf.openTime;
    }
    b.down = inside;
  }
  for (const d of S.doors) {
    const open = S.simTime < d.openUntil;
    if (open !== d.open) { d.open = open; if (open) { sfxDoorOpen(); emit('doorOpen'); } else { sfxDoorClose(); emit('doorClose'); } }
  }
  for (const lf of S.lifts) {
    const lowered = S.simTime < lf.downUntil;
    if (lowered !== lf.lowered) { lf.lowered = lowered; if (lowered) { sfxDoorOpen(); emit('doorOpen'); } else { sfxDoorClose(); emit('doorClose'); } }
    const prevOffset = lf.curOffset;
    const prevSurf = lf.solid.terrain ? terrainTopY(lf.solid, pos.x, pos.z) : lf.solid.max.y;
    lf.curOffset = approach(lf.curOffset, lowered ? 0 : lf.offsetY, 4.5 * dt);
    const dy = lf.curOffset - prevOffset;
    lf.solid.min.y = lf.baseMinY + lf.curOffset;
    lf.solid.max.y = lf.baseMaxY + lf.curOffset;
    if (dy !== 0 && prevSurf !== null && pos.x + HALF_W > lf.solid.min.x && pos.x - HALF_W < lf.solid.max.x &&
        pos.z + HALF_W > lf.solid.min.z && pos.z - HALF_W < lf.solid.max.z && Math.abs(pos.y - prevSurf) < 0.35) {
      pos.y += dy;
    }
    if (lf.carriesExit) S.exitPos.y = lf.baseExitY + lf.curOffset;
  }

  for (const l of S.lasers) {
    const ph = ((S.simTime + l.phase) % l.period + l.period) % l.period;
    l.active = ph < l.onTime;
    l.warn = !l.active && l.period - ph < 0.3;
    if (!l.active) continue;
    if (overlaps(l) && !isInvincible()) { fail('LASERED'); return; }
    if (overlapsAt(echo.x, echo.y, echo.z, l)) {
      if (!echoCorrupt()) { sfxCorrupt(); emit('corrupt'); }
      S.corruptUntil = S.simTime + CORRUPT_LINGER;
    }
  }
  for (const s of S.spikes) if (overlaps(s) && !isInvincible()) { fail('SPIKED'); return; }

  emit('step');                       // per-physics-step hook for features (e.g. crash triggers)
  if (S.state !== 'play') return;

  if (L.checkpoints && S.grounded) {
    const curIdx = S.checkpoint ? S.checkpoint.idx : -1;
    for (let idx = curIdx + 1; idx < L.checkpoints.length; idx++) {
      const cp = L.checkpoints[idx];
      if (pos.z >= cp.z && pos.y >= (cp.pos[1] ?? 0) - 0.5) {
        S.checkpoint = { ...cp, idx };
        if (cp.banner) banner(cp.banner, 1200);
        if (cp.hint) $('hint').innerHTML = cp.hint;
      }
    }
  }

  if (!S.exitLocked && Math.hypot(pos.x - S.exitPos.x, pos.z - S.exitPos.z) < 1.2 && Math.abs(pos.y - S.exitPos.y) < 2) win();
  else if (pos.y < -14) fail('DESYNCED');
}
