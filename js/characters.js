// Player and echo art (art/assets/player.js, art/assets/echo.js), attached under the game-owned transform
// groups from scene.js: `player` (moved/rotated by visuals.js) and `ghostBody` (animated by taunts/replays).
import { player, ghostBody } from './scene.js';
import { addArt } from './art.js';
import { createAsset as createPlayer } from '../art/assets/player.js';
import { createAsset as createEcho } from '../art/assets/echo.js';

export const playerArt = addArt(createPlayer(), player, { persistent: true });
export const echoArt = addArt(createEcho(), ghostBody, { persistent: true });
