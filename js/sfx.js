// Sample-based sound effects (CC0 packs, see media/CREDITS.md). Sounds are grouped by purpose in
// media/sfx/manifest.json, e.g. 'step.snow' -> 6 variations; play() picks a random variation (never the
// same one twice in a row) with slight pitch jitter so repeats don't sound robotic.
//
//   import { play, loop } from './sfx.js';
//   play('impact.metal', { vol: 0.6 });                       // one-shot
//   play('step.grass', { vol: 0.4, rate: 1.1, pos: [x,y,z] }); // positional: quieter + panned with distance
//   const hum = loop('engine.hum', { vol: 0 }); hum.setVolume(0.3, 0.5); hum.stop(0.4);
//
// Audio only starts after the first user gesture (js/audio.js audio()); before that play() is a no-op and
// loop() returns a handle that starts itself once audio is available. Everything here is cosmetic.
import { getAudio } from './audio.js';
import { S } from './state.js';
import { camera } from './scene.js';

const BASE = 'media/sfx/';
let manifest = null;                  // { group: [file, ...] }
const buffers = new Map();            // file -> AudioBuffer | 'loading' | 'failed'
const lastPick = new Map();           // group -> index last played
let ctxRef = null, bus = null, volume = 0.9, muted = false;
const pendingLoops = new Set();

fetch(BASE + 'manifest.json', { cache: 'no-store' }).then(r => r.json()).then(m => { manifest = m; }).catch(() => { manifest = {}; });

function ensureBus() {
  const { ctx } = getAudio();
  if (!ctx) return null;
  if (ctxRef !== ctx) {
    ctxRef = ctx; bus = ctx.createGain(); bus.gain.value = muted ? 0 : volume; bus.connect(ctx.destination);
    buffers.clear();
    preloadAll();
  }
  return ctx;
}

async function load(file) {
  const ctx = ctxRef; if (!ctx || buffers.has(file)) return;
  buffers.set(file, 'loading');
  try {
    const r = await fetch(BASE + file);
    buffers.set(file, await ctx.decodeAudioData(await r.arrayBuffer()));
  } catch (e) { buffers.set(file, 'failed'); console.warn('[sfx] could not load', file); }
}
function preloadAll() {
  if (!manifest) { setTimeout(preloadAll, 200); return; }
  for (const files of Object.values(manifest)) for (const f of files) load(f);
}

// pick a decoded variation of a group (random, avoiding an immediate repeat)
function pick(group) {
  const files = manifest && manifest[group];
  if (!files || !files.length) { if (manifest && !files) console.warn('[sfx] unknown group', group); return null; }
  let i = Math.floor(Math.random() * files.length);
  if (files.length > 1 && i === lastPick.get(group)) i = (i + 1) % files.length;
  lastPick.set(group, i);
  const b = buffers.get(files[i]);
  if (b && typeof b !== 'string') return b;
  for (const f of files) { const x = buffers.get(f); if (x && typeof x !== 'string') return x; }   // any loaded one
  return null;
}

const right = { x: 1, z: 0 };
// distance attenuation + stereo pan relative to the player / camera
function spatial(pos, maxDist) {
  const dx = pos[0] - S.pos.x, dy = pos[1] - S.pos.y, dz = pos[2] - S.pos.z;
  const d = Math.hypot(dx, dy, dz);
  if (d >= maxDist) return null;
  const e = camera.matrixWorld.elements; right.x = e[0]; right.z = e[2];
  const pan = d > 0.01 ? Math.max(-1, Math.min(1, (dx * right.x + dz * right.z) / Math.max(d, 3))) : 0;
  const g = Math.pow(1 - d / maxDist, 2);
  return { gain: g, pan };
}

/**
 * Play a one-shot from a group.
 * opts: vol (0..1, default 1), rate (playback speed, default 1), jitter (random ± on rate, default 0.06),
 *       delay (s), pan (-1..1), pos ([x,y,z] world position -> distance falloff + pan), maxDist (default 30),
 *       offset (s into the sample), duration (s, cut the sample short)
 * Returns the AudioBufferSourceNode (or null if nothing played).
 */
export function play(group, opts = {}) {
  const ctx = ensureBus(); if (!ctx || muted) return null;
  const buf = pick(group); if (!buf) return null;
  let vol = opts.vol ?? 1, pan = opts.pan ?? 0;
  if (opts.pos) { const sp = spatial(opts.pos, opts.maxDist ?? 30); if (!sp) return null; vol *= sp.gain; pan = sp.pan; }
  if (vol <= 0.001) return null;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const j = opts.jitter ?? 0.06;
  src.playbackRate.value = Math.max(0.1, (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * j));
  const g = ctx.createGain(); g.gain.value = vol;
  let node = src.connect(g);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
  node.connect(bus);
  const t = ctx.currentTime + (opts.delay || 0);
  src.start(t, opts.offset || 0, opts.duration);
  return src;
}

/**
 * Start a looping sound. Returns a handle: setVolume(v, seconds), setRate(r, seconds), stop(fadeSeconds).
 * opts: vol (default 1), rate (default 1). Safe to call before audio exists (starts once it does).
 */
export function loop(group, opts = {}) {
  const h = {
    group, vol: opts.vol ?? 1, rate: opts.rate ?? 1, src: null, gain: null, stopped: false,
    setVolume(v, secs = 0.1) { h.vol = v; if (h.gain && ctxRef) h.gain.gain.setTargetAtTime(v, ctxRef.currentTime, Math.max(0.01, secs / 3)); },
    setRate(r, secs = 0.1) { h.rate = r; if (h.src && ctxRef) h.src.playbackRate.setTargetAtTime(r, ctxRef.currentTime, Math.max(0.01, secs / 3)); },
    stop(fade = 0.2) {
      h.stopped = true; pendingLoops.delete(h);
      if (h.src && ctxRef) {
        const t = ctxRef.currentTime; h.gain.gain.setTargetAtTime(0, t, Math.max(0.01, fade / 3));
        const s = h.src; setTimeout(() => { try { s.stop(); } catch (e) {} }, fade * 1000 + 100);
        h.src = null;
      }
    },
  };
  pendingLoops.add(h);
  startLoop(h);
  return h;
}
function startLoop(h) {
  const ctx = ensureBus(); if (!ctx || h.stopped || h.src) return;
  const buf = pick(h.group); if (!buf) return;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = h.rate;
  const g = ctx.createGain(); g.gain.value = muted ? 0 : h.vol;
  src.connect(g).connect(bus); src.start();
  h.src = src; h.gain = g; pendingLoops.delete(h);
}
// loops requested before audio/buffers were ready start as soon as they can
setInterval(() => { ensureBus(); for (const h of pendingLoops) startLoop(h); }, 250);   // also starts preloading on the first gesture

export function setSfxVolume(v) { volume = v; if (bus && !muted) bus.gain.value = v; }
export function setSfxMuted(m) { muted = m; if (bus) bus.gain.value = m ? 0 : volume; }
export const sfxGroups = () => (manifest ? Object.keys(manifest) : []);

// debug hook: __oosSfx.play('impact.metal')
window.__oosSfx = { play, loop, groups: sfxGroups, get ready() { return !!(manifest && ctxRef); } };
