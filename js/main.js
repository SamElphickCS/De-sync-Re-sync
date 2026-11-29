// Entry point: wires the modules together and runs the main loop.
import { S } from './state.js';
import { STEP, UNDERCLOCK_STEP } from './config.js';
import { canvas, composer } from './scene.js';
import { loadLevel } from './game.js';
import { physStep } from './physics.js';
import { updateVisuals } from './visuals.js';
import { updateHUD } from './hud.js';
import { setupInput } from './input.js';
import { installDebugHook } from './debug.js';
import { tickFeatures } from './features/index.js';
import { updateArt } from './art.js';
import { updateAnimations } from './anim.js';

setupInput(canvas);

let last = performance.now();
let artTime = last / 1000;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  const paused = Boolean(S.bossPopup);
  if (!paused) {
    // arrow-key look fallback
    if (S.keys.has('ArrowLeft')) S.yaw += 1.5 * dt;
    if (S.keys.has('ArrowRight')) S.yaw -= 1.5 * dt;
    if (S.keys.has('ArrowUp')) S.pitch = Math.min(1.2, S.pitch + 1.0 * dt);
    if (S.keys.has('ArrowDown')) S.pitch = Math.max(-0.25, S.pitch - 1.0 * dt);

    if (S.state === 'play') {
      S.acc += dt * S.ds.tickScale;
      // ability 3 (framerate desync): your body's simulation really drops to a low tick rate. Each tick is one big
      // step with collision only checked where you land, so a fast enough step skips clean over thin walls.
      const step = S.ds.underclockThinWall ? UNDERCLOCK_STEP : STEP;
      while (S.acc >= step && S.state === 'play' && !S.bossPopup) {
        if (S.ds.underclockThinWall) S.underclockSnapPos.copy(S.pos);   // last tick's position, for smoothing the camera
        physStep(step); S.acc -= step;
      }
    }
  }
  const simPaused = Boolean(S.bossPopup);
  const vdt = simPaused ? 0 : dt;
  artTime += simPaused ? dt * 0.06 : dt;
  updateVisuals(vdt, now / 1000);
  tickFeatures(vdt, now / 1000);     // after visuals, so features can override meshes/camera
  updateAnimations(vdt);             // player/echo anim state (after features: taunts can request 'dance')
  updateArt(artTime);                // art assets' userData.update(time, desyncState)
  updateHUD();
  if (composer) composer.render();
}

// show level 1 behind the title screen
loadLevel(0); S.state = 'menu';
requestAnimationFrame(frame);
installDebugHook();
