// Persistent art: the player and echo (attached under the game-owned transform groups from scene.js:
// `player` is moved/rotated by visuals.js, `ghostBody` is animated by taunts/replays) and the backdrop.
import { scene, player, ghostBody } from './scene.js';
import { addArt } from './art.js';
import { createAsset as createPlayer } from '../art/assets/player.js';
import { createAsset as createEcho } from '../art/assets/echo.js';
import { createAsset as createBackdrop } from '../art/assets/backdrop.js';
import { createAsset as createParticles } from '../art/assets/ambient_particles.js';

export const playerArt = addArt(createPlayer(), player, { persistent: true });
export const echoArt = addArt(createEcho(), ghostBody, { persistent: true });
export const backdropArt = addArt(createBackdrop({ width: 520, height: 180, depth: 520 }), scene, { persistent: true });
// follows the player (visuals.js); the art keeps its particles world-anchored (art/requests/ambient_particles.txt)
export const particlesArt = addArt(createParticles(), scene, { persistent: true });
