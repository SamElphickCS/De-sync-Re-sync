// 90-second single-level floating-island showcase:
// Stage 1: Temporal Desync ([1] / [Q]) -> Stage 2: Spatial Slingshot ([2]) ->
// Stage 3: Tick Underclock thin-wall phase ([3]) -> Stage 4: Sync Core Boss + I-Frames ([4]).
export default {
  name: 'MAIN // DESYNC SHOWCASE', delay: 3,
  hint: '<b>STAGE 1 — TEMPORAL:</b> Wait by the gate (or press <b>1</b> to anchor), drop to the amber button, then press <b>1</b> / <b>Q</b> to snap back.',
  spawn: [0, 0, -5], face: [0, 1],
  boxes: [
    // STAGE 1: Open floating islands + gate arch + lower button isle (y = 0)
    [-5, 5, -1, 0, -10, 12],
    [-3.5, 3.5, -1, 0, 12, 20],
    [-3.5, -1, 0, 3.2, 16, 16.5], [1, 3.5, 0, 3.2, 16, 16.5], [-1, 1, 3, 3.4, 16, 16.5],
    [7.5, 12.5, -3.5, -2.5, 6, 12, 'hazard'],
    [-1.8, 1.8, -0.4, 0, 20, 34, 'grate'],

    // STAGE 2: Spatial Drift + Slingshot island & chasm (y = 0 -> y = 2)
    [-6, 6, -1, 0, 34, 62],
    [-2.5, 2.5, 0, 1, 44, 48, 'grate'],
    [-2.5, 2.5, 0, 2, 48, 53, 'grate'],

    // STAGE 3: Tick Underclock thin-wall islands (y = 2)
    [-6, 6, 1, 2, 69, 110],
    [-6, 6, 2, 6.2, 84, 84.3, 'firewall'],          // 0.3m thin wall: pass through with [3]
    [-1.6, 1.6, 2, 6.2, 90, 91.6, 'circuit'],        // 1.6m thick pillar: stays solid!
    [-6, 6, 2, 6.2, 98, 98.3, 'firewall'],          // 0.3m thin wall: pass through, then [3] revert
    [-2.2, 2.2, 1.6, 2, 110, 118, 'grate'],

    // STAGE 4: Open-sky Boss Arena ("Sync Core", y = 2)
    [-14, 14, 1, 2, 118, 152],
    [-14, -12, 2, 2.3, 122, 148, 'hazard'],
    [12, 14, 2, 2.3, 122, 148, 'hazard'],
  ],
  doors: [{ box: [-1, 1, 0, 3, 16, 16.5], open: 2.2 }],
  buttons: [{ pos: [10, -2.5, 9], doors: [0] }],
  checkpoints: [
    {
      z: 34,
      pos: [0, 0, 37],
      face: [0, 1],
      banner: 'STAGE 2 // SPATIAL SLINGSHOT',
      hint: '<b>STAGE 2 — SPATIAL:</b> Press <b>2</b> at the edge to pin ghost, step back &amp; press <b>2</b> to lock offset, walk to edge (ghost floats ahead), then <b>2</b> / <b>Q</b> to slingshot!',
    },
    {
      z: 69,
      pos: [0, 2, 72],
      face: [0, 1],
      banner: 'STAGE 3 // UNDERCLOCK',
      hint: '<b>STAGE 3 — UNDERCLOCK:</b> Press <b>3</b> to drop tickrate (12Hz) and walk straight through thin barriers. Press <b>3</b> again to restore normal sync.',
    },
    {
      z: 118,
      pos: [0, 2, 121],
      face: [0, 1],
      banner: 'STAGE 4 // SYNC CORE',
      hint: '<b>BOSS — I-FRAMES:</b> Press <b>4</b> for brief hitbox invincibility to phase through the sweep laser &amp; slam. Stand on the lit cyan <b>Uplink Pads</b> to purge the Core!',
    },
  ],
  boss: {
    arenaZ: 120,
    pos: [0, 6.5, 145],
    floorY: 2,
    pads: [[-7, 2, 134], [7, 2, 134]],
    sweepStartZ: 147,
    sweepEndZ: 119,
  },
  props: [
    // Stage 1
    { asset: 'floor_marking', pos: [0, 0, 14.8], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [4.2, 0, 9], rotY: 90, options: { kind: 'arrow', width: 1.2, depth: 2 } },
    { asset: 'neon_sign', pos: [0, 4.2, 16.2], rotY: 180, options: { text: '1: TEMPORAL', width: 3.4, height: 0.7 } },
    { asset: 'floor_marking', pos: [0, 0, 27], options: { kind: 'arrow', width: 1.4, depth: 3 } },

    // Stage 2
    { asset: 'neon_sign', pos: [0, 2.8, 50.5], rotY: 180, options: { text: '2: SPATIAL', width: 3.4, height: 0.7 } },
    { asset: 'floor_marking', pos: [0, 0, 58.8], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 0, 61.0], options: { kind: 'caution', width: 11.6, depth: 1.4 } },
    { asset: 'floor_marking', pos: [0, 2, 70.0], options: { kind: 'caution', width: 11.6, depth: 1.4 } },

    // Stage 3
    { asset: 'neon_sign', pos: [0, 6.8, 84.15], rotY: 180, options: { text: '3: UNDERCLOCK', width: 3.8, height: 0.7, color: 'mint' } },
    { asset: 'floor_marking', pos: [0, 2, 81], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [0, 2, 114], options: { kind: 'arrow', width: 1.4, depth: 2.6 } },

    // Stage 4 Boss framing
    { asset: 'server_rack', pos: [-12.5, 2, 130], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [12.5, 2, 130], rotY: -90, solid: true },
    { asset: 'server_rack', pos: [-12.5, 2, 140], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [12.5, 2, 140], rotY: -90, solid: true },
  ],
  exit: [0, 2, 147],
};
