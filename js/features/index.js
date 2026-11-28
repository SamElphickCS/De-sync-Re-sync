// Optional features (narrator, echo taunts, death replays, ...). Each feature is its own file that
// subscribes to gameplay events (see ../events.js) and may export tick(dt, t) for per-frame work.
// tick runs AFTER the core visuals each frame, so features may override mesh/camera state.
// To add one: create a file here, import it below, and add it to FEATURES.
import * as narrator from './narrator.js';
import * as taunts from './taunts.js';
import * as replays from './replays.js';
import * as crash from './crash.js';
import * as cli from './cli.js';
import * as portal from './portal.js';
import * as devtools from './devtools.js';
import * as pause from './pause.js';

const FEATURES = [narrator, taunts, replays, crash, cli, portal, devtools, pause];

export function tickFeatures(dt, t) {
  for (const f of FEATURES) if (f.tick) f.tick(dt, t);
}
