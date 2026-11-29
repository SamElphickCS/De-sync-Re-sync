// Console hook for scripted playtesting (works even without WebGL):
//   __oos.load(0); __oos.sim(1.5, ['KeyW','ShiftLeft'], 'N'); __oos.snap(); __oos.sim(0.02); __oos.info
//   directions: 'N' = +z, 'S' = -z, 'E' = +x, 'W' = -x, or [dx, dz]
import { S } from './state.js';
import { STEP, UNDERCLOCK_STEP } from './config.js';
import { physStep } from './physics.js';
import { loadLevel } from './game.js';
import { hideOverlay } from './hud.js';
import { echoCorrupt } from './echo.js';
import { glitchConfig, exportGlitchConfig } from './glitchConfig.js';
import { toggleDevTools } from './features/devtools.js';

const DIRS = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };

export function installDebugHook() {
  window.__oos = {
    S,
    glitch: glitchConfig,
    exportGlitch: exportGlitchConfig,
    toggleDevTools,
    get pos() { return { x: +S.pos.x.toFixed(2), y: +S.pos.y.toFixed(2), z: +S.pos.z.toFixed(2) }; },
    get state() { return S.state; },
    get doors() { return S.doors.map(d => d.open); },
    get info() {
      return { desync: +S.desync.toFixed(2), corrupt: echoCorrupt(), lastFail: S.lastFail, failCount: S.failCount,
        echo: { x: +S.echo.x.toFixed(2), y: +S.echo.y.toFixed(2), z: +S.echo.z.toFixed(2) }, phase: S.phases.map(p => p.solid) };
    },
    load(i) { hideOverlay(); loadLevel(i); },
    sim(sec, held = [], dir) {
      if (dir !== undefined) { const [dx, dz] = typeof dir === 'string' ? DIRS[dir] : dir; S.yaw = Math.atan2(-dx, -dz); }
      held.forEach(k => S.keys.add(k));
      const step = S.ds.underclockThinWall ? UNDERCLOCK_STEP : STEP;     // same tick rate as the real loop
      const n = Math.round(sec / step), fc = S.failCount;
      for (let i = 0; i < n && S.state === 'play' && S.failCount === fc; i++) physStep(step);
      held.forEach(k => S.keys.delete(k));
      return { ...this.pos, state: S.state, doors: this.doors, t: +S.simTime.toFixed(2), ...(S.failCount !== fc ? { died: S.lastFail } : {}) };
    },
    jump() { S.jumpBuffer = 0.12; },
    snap() { S.wantSnap = true; },
  };
}
