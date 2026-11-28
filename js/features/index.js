// Optional features (narrator, echo taunts, death replays, ...). Each feature is its own file that
// subscribes to gameplay events (see ../events.js) and may export tick(dt, t) for per-frame work.
// To add one: create a file here, import it below, and add it to FEATURES.
const FEATURES = [];

export function tickFeatures(dt, t) {
  for (const f of FEATURES) if (f.tick) f.tick(dt, t);
}
