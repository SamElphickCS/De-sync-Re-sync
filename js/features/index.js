// Optional features (echo taunts, death replays, ...). Each feature is its own file that
// subscribes to gameplay events (see ../events.js) and may export tick(dt, t) for per-frame work.
// tick runs AFTER the core visuals each frame, so features may override mesh/camera state.
// To add one: create a file here, import it below, and add it to FEATURES.
import * as replays from './replays.js';
import * as crash from './crash.js';
import * as cli from './cli.js';
import * as portal from './portal.js';
import * as devtools from './devtools.js';
import * as boss from './boss.js';
import * as health from './health.js';
import * as music from './music.js';
import * as bossfx from './bossfx.js';
import * as signs from './signs.js';
import * as sfxPlayer from './sfx_player.js';
import * as sfxAbilities from './sfx_abilities.js';
import * as sfxWorld from './sfx_world.js';
import * as sfxUi from './sfx_ui.js';
import * as sfxBoss from './sfx_boss.js';

const FEATURES = [replays, crash, cli, portal, devtools, boss, health, music, bossfx, signs, sfxPlayer, sfxAbilities, sfxWorld, sfxUi, sfxBoss];

export function tickFeatures(dt, t) {
  for (const f of FEATURES) if (f.tick) f.tick(dt, t);
}
