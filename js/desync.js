// Adaptable desync mechanics layer for Out of Sync 3D.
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

export const getDesyncColor = () => DESYNC_COLORS[S.ds.mode] ?? DESYNC_COLORS.temporal;
export const effectiveDelay = () => Math.max(0, S.ds.delay != null ? S.ds.delay : (S.L ? S.L.delay : 0));
export const isInvincible = () => S.simTime < S.ds.invincibleUntil;
export const isSpatialActive = () => S.ds.mode === 'spatial' || S.ds.spatialOffset.some(v => v !== 0);
export const snapToGrid = v => S.ds.gridSize > 0 ? Math.round(v / S.ds.gridSize) * S.ds.gridSize : v;

export function computeEcho(baseSample) {
  if (S.ds.mode === 'invincible' && !isInvincible()) {
    S.ds.mode = S.ds.frozen ? 'freeze' : (S.ds.spatialOffset.some(v => v !== 0) ? 'spatial' : 'temporal');
    emit('desyncChange', getDesyncState());
  }
  if (S.ds.frozen) return S.echo;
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
    levelIdx: S.levelIdx,
    levelName: S.L ? S.L.name : '',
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
    rubberbandPower: 14, frozen: false, invincibleUntil: -1,
    extraJumps: 0, airJumpsLeft: 0, tickScale: 1, gridSize: 0,
  });
  syncEcho();
  const state = getDesyncState();
  emit('desyncChange', state);
  return state;
}

// Called by loadLevel so transient overrides never leak across deaths/level transitions.
export function resetTransientDesync() {
  S.ds.frozen = false;
  S.ds.invincibleUntil = -1;
  S.ds.airJumpsLeft = S.ds.extraJumps;
  if (S.ds.mode === 'freeze' || S.ds.mode === 'invincible') S.ds.mode = 'temporal';
  syncEcho();
  emit('desyncChange', getDesyncState());
}
