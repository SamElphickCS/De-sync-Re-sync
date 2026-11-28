// Bridge between the game and art/assets/* (see art/CONTRACT.md §4.4–4.5).
//
// Usage from game code:
//   import { createAsset } from '../art/assets/laser_emitter.js';
//   import { addArt } from './art.js';
//   const g = addArt(createAsset({ ... }));        // parented to the current level, disposed on unload
//   g.position.set(x, y, z);                       // the game owns the group's transform
//   addArt(createAsset(), scene, { persistent: true })   // survives level changes (e.g. the player model)
//
// Every registered asset gets userData.update(time, desyncState) once per rendered frame.
import { S } from './state.js';
import { echoCorrupt } from './echo.js';
import { on } from './events.js';
import { effectiveDelay, getDesyncColor } from './desync.js';
import { glitchConfig } from './glitchConfig.js';

const live = new Map();   // group -> { persistent }
const desyncState = {
  desync: 0, corrupt: false, echoDelay: 0, color: 0x00f0ff,
  sinceSnap: Infinity, glitch: 0, rawGlitch: 0,
  playerGlitchCfg: glitchConfig.player, state: 'menu',
};
const failedUpdates = new WeakSet();

export function addArt(group, parent = S.levelGroup, { persistent = false } = {}) {
  parent.add(group);
  live.set(group, { persistent });
  return group;
}

export function removeArt(group) {
  if (group.parent) group.parent.remove(group);
  live.delete(group);
  disposeTree(group);
}

function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose();
      m.dispose();
    }
  });
}

// level-scoped assets are disposed when their level unloads
on('levelUnload', () => {
  for (const [g, meta] of live) if (!meta.persistent) { live.delete(g); disposeTree(g); }
});

export function updateArt(time) {
  desyncState.desync = S.desync;
  desyncState.corrupt = !!(S.L && echoCorrupt());
  desyncState.echoDelay = S.L ? effectiveDelay() : 0;
  desyncState.color = getDesyncColor();
  desyncState.sinceSnap = S.lastSnap < 0 ? Infinity : S.simTime - S.lastSnap;
  desyncState.rawGlitch = S.glitch + S.spike;
  desyncState.glitch = glitchConfig.worldArt.enabled ? (S.glitch + S.spike) * glitchConfig.worldArt.intensity : 0;
  desyncState.playerGlitchCfg = glitchConfig.player;
  desyncState.state = S.state;
  for (const g of live.keys()) {
    const update = g.userData.update;
    if (!update || failedUpdates.has(g)) continue;
    try { update(time, desyncState); }
    catch (e) { failedUpdates.add(g); console.error('[art] update() threw; disabling it for this asset:', e); }
  }
}
