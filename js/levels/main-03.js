// Level 3: Winter Night — a frozen forest trail on a long floating island, cut by three wooden palisades.
// The boards are too tall to jump and the pines seal both ends, so the only way on is through them:
// press [3] to underclock your body, let your smooth ghost lead you through the thin boards, then resync.
// (The trail itself is wide and open; every pine is a solid rim of forest, never a puzzle of its own.)
const WALL_Z = [6, 22, 38];                       // z of each palisade (0.32 m thick, 5.6 m tall)
const wall = z => [-9.6, 9.6, -0.6, 5.0, z, z + 0.32, 'wood_wall'];

const pine = (x, z, rotY, scale, seed) =>
  ({ asset: 'poly_winter_tree', pos: [x, 0, z], rotY, solid: true, options: { scale, seed } });

// forest rim: solid pines along both edges of the trail (|x| >= 6.4), none on the 12 m wide trail itself
const RIM = [
  // clearing 1 (spawn)
  [-7.6, -12.0], [7.2, -11.2], [-8.4, -8.0], [8.6, -7.4], [-7.0, -3.6], [7.8, -2.6], [-8.6, 0.6], [7.0, 1.8],
  // clearing 2
  [-7.4, 9.6], [8.2, 10.6], [-8.8, 13.6], [7.0, 15.2], [-7.0, 18.0], [8.6, 19.0],
  // clearing 3
  [8.0, 25.4], [-7.8, 26.2], [7.2, 29.4], [-8.6, 30.6], [8.6, 33.2], [-7.2, 34.4],
  // clearing 4 (exit)
  [-7.6, 41.4], [8.0, 42.0], [-8.4, 45.4], [7.2, 46.6], [-7.2, 49.0], [8.4, 49.6],
];
const SCALES = [1.0, 1.06, 0.94, 1.1, 0.98, 1.04];

export default {
  name: '03 // FROST SKEW', theme: 'winter', delay: 3,
  hint: '<b>TICK UNDERCLOCK:</b> Press <b>3</b> to underclock your body—follow your smooth ghost straight through the snow-topped wooden boards, then press <b>3</b> to resync!',
  spawn: [0, 0, -8.5], face: [0, 1],
  boxes: [
    [-11, 11, -4.5, 0, -14, 52, 'island_winter'],
    ...WALL_Z.map(wall),
  ],
  props: [
    // One optional signpost (look at it to read it full-screen; ignore it if you know what you're doing)
    { asset: 'info_sign', pos: [3.7, 0, -5.6], options: { theme: 'winter', title: 'FROST SKEW',
      text: 'Wooden walls block the trail! Press 3 to UNDERCLOCK: your body slows while your smooth ghost phases through thin boards. Walk through, then press 3 again to resync.' } },

    // each palisade: an arrow and a caution strip leading to it, and a neon reminder hung above it
    ...WALL_Z.flatMap(z => [
      { asset: 'floor_marking', pos: [0, 0, z - 4.6], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
      { asset: 'floor_marking', pos: [0, 0, z - 1.6], options: { kind: 'caution', width: 7.0, depth: 1.0 } },
      { asset: 'neon_sign', pos: [0, 6.3, z - 0.3], rotY: 180, options: { text: 'PRESS 3', color: 'mint', width: 3.2, height: 0.9 } },
    ]),

    // solid pines sealing the ends of every palisade so there is no way around
    ...WALL_Z.flatMap((z, i) => [
      pine(-10.2, z + 0.16, 20 + i * 40, 1.08, 60 + i),
      pine(10.2, z + 0.16, -30 + i * 50, 1.1, 70 + i),
    ]),

    // the forest rim
    ...RIM.map(([x, z], i) => pine(x, z, (i * 47) % 360 - 180, SCALES[i % SCALES.length], 1 + i)),
  ],
  exit: [0, 0, 44.5],
};
