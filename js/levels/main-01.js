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

    // STAGE 2: Spatial Slingshot runway + raised launch lip + 10m chasm (y = 0 -> y = 2)
    [-6, 6, -1, 0, 34, 60],
    [-3.5, 3.5, 0, 0.75, 57, 60, 'grate'],

    // STAGE 3: Tick Underclock thin-wall islands (y = 2)
    [-6, 6, 1, 2, 70, 112],
    [-6, 6, 2, 6.2, 84, 84.3, 'firewall'],          // 0.3m thin wall: pass through with [3]
    [-2.0, 2.0, 2, 6.2, 91, 93.5, 'circuit'],        // 2.5m thick bunker: stays solid!
    [-6, -2.0, 2, 6.2, 92, 92.3, 'firewall'],        // 0.3m thin left wing
    [2.0, 6, 2, 6.2, 92, 92.3, 'firewall'],          // 0.3m thin right wing
    [-6, 6, 2, 6.2, 102, 102.3, 'firewall'],         // 0.3m thin wall: pass through, then [3] revert
    [-2.2, 2.2, 1.6, 2, 112, 120, 'grate'],

    // STAGE 4: Open-sky Boss Arena ("Sync Core", y = 2)
    [-14, 14, 1, 2, 120, 154],
    [-14, -12, 2, 2.3, 124, 150, 'hazard'],
    [12, 14, 2, 2.3, 124, 150, 'hazard'],
  ],
  doors: [{ box: [-1, 1, 0, 3, 16, 16.5], open: 2.2 }],
  buttons: [{ pos: [10, -2.5, 9], doors: [0] }],
  checkpoints: [
    {
      z: 34,
      pos: [0, 0, 37],
      face: [0, 1],
      banner: 'STAGE 2 // SPATIAL SLINGSHOT',
      hint: '<b>STAGE 2 — SPATIAL SLINGSHOT:</b> Stand on the front lip, press <b>2</b> to pin your ghost (4s / 6m max), pull back 4–5m, then press <b>2</b> / <b>Q</b> to rocket through it across the chasm!',
    },
    {
      z: 70,
      pos: [0, 2, 73],
      face: [0, 1],
      banner: 'STAGE 3 // UNDERCLOCK',
      hint: '<b>STAGE 3 — UNDERCLOCK:</b> Press <b>3</b> to underclock your body—follow your smooth ghost straight through thin barriers (weave around the thick block), then press <b>3</b> to resync!',
    },
    {
      z: 120,
      pos: [0, 2, 123],
      face: [0, 1],
      banner: 'STAGE 4 // SYNC CORE',
      hint: '<b>BOSS — I-FRAMES:</b> Press <b>4</b> for brief hitbox invincibility to phase through the sweep laser &amp; slam. Stand on the lit cyan <b>Uplink Pads</b> to purge the Core!',
    },
  ],
  boss: {
    arenaZ: 122,
    pos: [0, 6.5, 147],
    floorY: 2,
    pads: [[-7, 2, 136], [7, 2, 136]],
    sweepStartZ: 149,
    sweepEndZ: 121,
  },
  props: [
    // Stage 1
    { asset: 'floor_marking', pos: [0, 0, 14.8], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [4.2, 0, 9], rotY: 90, options: { kind: 'arrow', width: 1.2, depth: 2 } },
    { asset: 'neon_sign', pos: [0, 4.2, 16.2], rotY: 180, options: { text: '1: TEMPORAL', width: 3.4, height: 0.7 } },
    { asset: 'floor_marking', pos: [0, 0, 27], options: { kind: 'arrow', width: 1.4, depth: 3 } },

    // Stage 2
    { asset: 'neon_sign', pos: [0, 2.9, 59.5], rotY: 180, options: { text: '2: PIN + PULL BACK', width: 4.0, height: 0.7 } },
    { asset: 'floor_marking', pos: [0, 0.75, 58.5], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 0, 53.5], options: { kind: 'caution', width: 3.6, depth: 1.4 } },
    { asset: 'floor_marking', pos: [0, 0, 48], options: { kind: 'arrow', width: 1.4, depth: 2.5 } },
    { asset: 'floor_marking', pos: [0, 2, 71.0], options: { kind: 'caution', width: 11.6, depth: 1.4 } },

    // Stage 3
    { asset: 'neon_sign', pos: [0, 6.8, 84.15], rotY: 180, options: { text: '3: UNDERCLOCK', width: 3.8, height: 0.7, color: 'mint' } },
    { asset: 'floor_marking', pos: [0, 2, 80.5], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [-4.0, 2, 89.0], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'floor_marking', pos: [4.0, 2, 89.0], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'neon_sign', pos: [0, 3.2, 106.5], rotY: 180, options: { text: 'RESYNC [3]', width: 3.0, height: 0.65 } },
    { asset: 'floor_marking', pos: [0, 2, 116], options: { kind: 'arrow', width: 1.4, depth: 2.6 } },

    // Stage 4 Boss framing
    { asset: 'server_rack', pos: [-12.5, 2, 132], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [12.5, 2, 132], rotY: -90, solid: true },
    { asset: 'server_rack', pos: [-12.5, 2, 142], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [12.5, 2, 142], rotY: -90, solid: true },
  ],
  exit: [0, 2, 149],
};
