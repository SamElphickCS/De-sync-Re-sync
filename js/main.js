// Entry point: wires the modules together and runs the main loop.
import { S } from './state.js';
import { STEP } from './config.js';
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
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  // arrow-key look fallback
  if (S.keys.has('ArrowLeft')) S.yaw += 2.2 * dt;
  if (S.keys.has('ArrowRight')) S.yaw -= 2.2 * dt;
  if (S.keys.has('ArrowUp')) S.pitch = Math.min(1.2, S.pitch + 1.5 * dt);
  if (S.keys.has('ArrowDown')) S.pitch = Math.max(-0.25, S.pitch - 1.5 * dt);

  if (S.state === 'play') {
    if (S.ds.underclockThinWall) {
      const cStep = 1 / 12;
      S.acc += dt;
      while (S.acc >= cStep && S.state === 'play') { physStep(cStep); S.acc -= cStep; }
    } else {
      S.acc += dt * S.ds.tickScale;
      while (S.acc >= STEP && S.state === 'play') { physStep(STEP); S.acc -= STEP; }
    }
  }
  updateVisuals(dt, now / 1000);
  tickFeatures(dt, now / 1000);     // after visuals, so features can override meshes/camera
  updateAnimations(dt);             // player/echo anim state (after features: taunts can request 'dance')
  updateArt(now / 1000);            // art assets' userData.update(time, desyncState)
  updateHUD();
  if (composer) composer.render();
}

// show level 1 behind the title screen
loadLevel(0); S.state = 'menu';
requestAnimationFrame(frame);
installDebugHook();
