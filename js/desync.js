// Adaptable desync mechanics layer for De-sync Re-sync.
// Keeps all P2 desync state in S.ds so core modules stay minimal and mechanics are easy to tweak.
import { S } from './state.js';
import { emit } from './events.js';
import { doSnap, sample } from './echo.js';

export const DESYNC_COLORS = {
  temporal: 0x00f0ff,
  spatial: 0xd946ef,
  rubberband: 0xff7a00,
  freeze: 0xffe600,
  invincible: 0x4ade80,
  overload: 0xa3e635,
  underclock: 0x60a5fa,
  grid: 0xf472b6,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = v => (typeof v !== 'boolean' && v !== '' && v != null && Number.isFinite(Number(v))) ? Number(v) : null;

export const SPATIAL_MAX_DIST = 6.0;
export const SPATIAL_DURATION = 4.0;
export const SPATIAL_COOLDOWN = 2.0;

export const getDesyncColor = () => DESYNC_COLORS[S.ds.mode] ?? DESYNC_COLORS.temporal;
export const effectiveDelay = () => Math.max(0, S.ds.delay != null ? S.ds.delay : (S.L ? S.L.delay : 0));
export const isInvincible = () => S.simTime < S.ds.invincibleUntil;
export const isSpatialActive = () => S.ds.mode === 'spatial' || S.ds.spatialStage > 0 || S.ds.spatialOffset.some(v => v !== 0);
export const hasActiveGhost = () => S.levelPack !== 'main'
  || S.ds.temporalActive
  || S.ds.frozen
  || S.ds.spatialStage > 0
  || S.ds.underclockThinWall
  || isSpatialActive();
export const snapToGrid = v => S.ds.gridSize > 0 ? Math.round(v / S.ds.gridSize) * S.ds.gridSize : v;

export function computeEcho(baseSample) {
  if (S.ds.mode === 'invincible' && !isInvincible()) {
    S.ds.mode = S.ds.frozen ? 'temporal' : (S.ds.underclockThinWall ? 'underclock' : (isSpatialActive() ? 'spatial' : 'temporal'));
    emit('desyncChange', getDesyncState());
  }
  if (S.ds.spatialStage === 1) {
    if (S.simTime >= S.ds.spatialExpiresAt) {
      S.ds.spatialStage = 0;
      S.ds.spatialExpiresAt = -1;
      if (S.ds.mode === 'spatial') S.ds.mode = 'temporal';
      emit('desyncChange', getDesyncState());
    } else {
      let [ax, ay, az] = S.ds.spatialAnchor;
      const dx = ax - S.pos.x, dy = ay - S.pos.y, dz = az - S.pos.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > SPATIAL_MAX_DIST) {
        const k = SPATIAL_MAX_DIST / dist;
        ax = S.pos.x + dx * k;
        ay = S.pos.y + dy * k;
        az = S.pos.z + dz * k;
        S.ds.spatialAnchor = [ax, ay, az];
      }
      return { t: S.simTime, x: ax, y: ay, z: az, vx: 0, vy: 0, vz: 0 };
    }
  }
  if (S.ds.underclockThinWall) {
    return { t: S.simTime, x: S.pos.x, y: S.pos.y, z: S.pos.z, vx: S.vel.x, vy: S.vel.y, vz: S.vel.z };
  }
  if (S.ds.frozen) return S.echo;
  if (S.levelPack === 'main' && !S.ds.temporalActive && !isSpatialActive()) {
    return { t: S.simTime, x: S.pos.x, y: S.pos.y, z: S.pos.z, vx: 0, vy: 0, vz: 0 };
  }
  let e;
  if (isSpatialActive()) {
    const [ox, oy, oz] = S.ds.spatialOffset;
    e = { t: S.simTime, x: S.pos.x + ox, y: S.pos.y + oy, z: S.pos.z + oz,
          vx: S.vel.x, vy: S.vel.y, vz: S.vel.z };
  } else {
    e = baseSample;
  }
  if (S.ds.gridSize > 0) {
    return { ...e, x: snapToGrid(e.x), y: snapToGrid(e.y), z: snapToGrid(e.z) };
  }
  return e;
}

export function syncEcho() {
  if (S.ds.frozen || !S.history.length) return;
  S.echo = computeEcho(sample(S.simTime - effectiveDelay()));
}

export function getDesyncState() {
  const d = S.ds;
  return {
    mode: d.mode,
    color: getDesyncColor(),
    delay: effectiveDelay(),
    spatialOffset: [d.spatialOffset[0], d.spatialOffset[1], d.spatialOffset[2]],
    rubberbandPower: d.rubberbandPower,
    frozen: d.frozen,
    invincibleLeft: Math.max(0, +(d.invincibleUntil - S.simTime).toFixed(3)),
    extraJumps: d.extraJumps,
    tickScale: d.tickScale,
    gridSize: d.gridSize,
    desync: S.desync,
    playerMode: S.playerMode,
    levelPack: S.levelPack,
    levelIdx: S.levelIdx,
    levelName: S.L ? S.L.name : '',
    temporalActive: Boolean(d.temporalActive),
    spatialStage: d.spatialStage,
    spatialLeft: d.spatialStage === 1 ? Math.max(0, +(d.spatialExpiresAt - S.simTime).toFixed(2)) : 0,
    spatialCooldownLeft: Math.max(0, +(d.spatialCooldownUntil - S.simTime).toFixed(2)),
    underclockThinWall: Boolean(d.underclockThinWall),
    pos: [S.pos.x, S.pos.y, S.pos.z],
    echo: [S.echo.x, S.echo.y, S.echo.z],
  };
}

export function setDesync(patch) {
  const p = patch || {}, d = S.ds;
  if (p.mode != null) {
    d.mode = String(p.mode);
    if (d.mode === 'temporal' && p.spatialOffset === undefined) d.spatialOffset = [0, 0, 0];
  }
  if ('delay' in p) {
    if (p.delay === null) d.delay = null;
    else { const v = num(p.delay); if (v !== null) d.delay = clamp(v, 0, 30); }
  }
  if ('spatialOffset' in p) {
    if (p.spatialOffset === null) d.spatialOffset = [0, 0, 0];
    else if (Array.isArray(p.spatialOffset)) d.spatialOffset = [0, 1, 2].map(i => num(p.spatialOffset[i]) ?? 0);
  }
  const rb = num(p.rubberbandPower);
  if (rb !== null) d.rubberbandPower = clamp(rb, 1, 60);
  if ('frozen' in p && p.frozen !== undefined) d.frozen = Boolean(p.frozen);
  const inv = num(p.invincibleSec);
  if (inv !== null) d.invincibleUntil = inv > 0 ? S.simTime + inv : -1;
  const ej = num(p.extraJumps);
  if (ej !== null) { d.extraJumps = clamp(Math.floor(ej), 0, 20); d.airJumpsLeft = d.extraJumps; }
  const ts = num(p.tickScale);
  if (ts !== null) d.tickScale = clamp(ts, 0.05, 4);
  const gs = num(p.gridSize);
  if (gs !== null) d.gridSize = Math.max(0, gs);

  syncEcho();
  const state = getDesyncState();
  emit('desyncChange', state);
  return state;
}

export function triggerSnap(opts) {
  doSnap(opts);
  return getDesyncState();
}

export function resetDesync() {
  Object.assign(S.ds, {
    mode: 'temporal', delay: null, spatialOffset: [0, 0, 0],
    temporalActive: false, spatialStage: 0, spatialAnchor: [0, 0, 0], spatialExpiresAt: -1, spatialCooldownUntil: -1, underclockThinWall: false,
    rubberbandPower: 14, frozen: false, invincibleUntil: -1, invincibleCooldownUntil: -1,
    extraJumps: 0, airJumpsLeft: 0, tickScale: 1, gridSize: 0,
  });
  S.launchUntil = -1;
  S.underclockNextTick = 0;
  syncEcho();
  const state = getDesyncState();
  emit('desyncChange', state);
  return state;
}

// Called by loadLevel so transient overrides never leak across deaths/level transitions.
export function resetTransientDesync() {
  S.ds.temporalActive = false;
  S.ds.frozen = false;
  S.ds.spatialStage = 0;
  S.ds.spatialAnchor = [0, 0, 0];
  S.ds.spatialExpiresAt = -1;
  S.ds.spatialCooldownUntil = -1;
  S.ds.spatialOffset = [0, 0, 0];
  S.ds.underclockThinWall = false;
  S.ds.invincibleUntil = -1;
  S.ds.invincibleCooldownUntil = -1;
  S.ds.airJumpsLeft = S.ds.extraJumps;
  S.launchUntil = -1;
  S.underclockNextTick = 0;
  if (S.ds.mode !== 'overload' && S.ds.mode !== 'grid') S.ds.mode = 'temporal';
  syncEcho();
  emit('desyncChange', getDesyncState());
}

export function toggleTemporalAnchor() {
  S.ds.spatialStage = 0;
  S.ds.spatialExpiresAt = -1;
  S.ds.spatialOffset = [0, 0, 0];
  S.ds.underclockThinWall = false;
  S.ds.frozen = false;
  if (!S.ds.temporalActive) {
    S.ds.temporalActive = true;
    S.ds.mode = 'temporal';
    syncEcho();
    emit('desyncChange', getDesyncState());
    return 'TEMPORAL DESYNC ACTIVE';
  }
  doSnap();
  return 'TEMPORAL SNAP';
}

export function stepSpatialDesync() {
  if (S.ds.spatialStage === 0 && S.simTime < S.ds.spatialCooldownUntil) {
    return `SPATIAL RECHARGING (${Math.max(0.1, S.ds.spatialCooldownUntil - S.simTime).toFixed(1)}s)`;
  }
  S.ds.temporalActive = false;
  S.ds.frozen = false;
  S.ds.underclockThinWall = false;
  if (S.ds.spatialStage === 0) {
    S.ds.spatialStage = 1;
    S.ds.spatialAnchor = [S.pos.x, S.pos.y, S.pos.z];
    S.ds.spatialExpiresAt = S.simTime + SPATIAL_DURATION;
    S.ds.spatialOffset = [0, 0, 0];
    S.ds.mode = 'spatial';
    syncEcho();
    emit('desyncChange', getDesyncState());
    return 'SPATIAL PINNED (4s) · PULL BACK · [2] LAUNCH';
  }
  doSnap({ rubberband: true, slingshot: true });
  return 'SPATIAL DESYNC';
}

export function toggleUnderclock() {
  S.ds.temporalActive = false;
  S.ds.frozen = false;
  S.ds.spatialStage = 0;
  S.ds.spatialExpiresAt = -1;
  S.ds.spatialOffset = [0, 0, 0];
  if (!S.ds.underclockThinWall) {
    S.ds.underclockThinWall = true;
    S.ds.mode = 'underclock';
    S.underclockSnapPos.copy(S.pos);
    S.underclockNextTick = 0;
    S.glitch = Math.max(S.glitch, 0.45);
    syncEcho();
    emit('desyncChange', getDesyncState());
    return 'FRAMERATE DESYNC · 4 Hz BODY · SKIP THIN WALLS';
  }
  S.ds.underclockThinWall = false;
  S.underclockNextTick = 0;
  S.ds.mode = 'temporal';
  syncEcho();
  emit('desyncChange', getDesyncState());
  return 'FRAMERATE RESTORED';
}

export function toggleInvincible() {
  S.ds.underclockThinWall = false;
  S.underclockNextTick = 0;
  if (isInvincible()) {
    S.ds.invincibleUntil = -1;
    S.ds.mode = 'temporal';
    emit('desyncChange', getDesyncState());
    return 'I-FRAMES OFF';
  }
  if (S.simTime < S.ds.invincibleCooldownUntil) {
    return 'I-FRAMES RECHARGING';
  }
  S.ds.invincibleUntil = S.simTime + 2.5;
  S.ds.invincibleCooldownUntil = S.simTime + 3.8;
  S.ds.mode = 'invincible';
  S.glitch = Math.max(S.glitch, 0.4);
  emit('desyncChange', getDesyncState());
  return 'I-FRAMES ACTIVE (2.5s)';
}
