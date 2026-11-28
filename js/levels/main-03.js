// Level 3: Winter Night — snowy floating island spanned by snow-topped wooden board walls.
// Press [3] to tick-underclock your body and phase your smooth ghost straight through the thin boards!
export default {
  name: '03 // FROST SKEW', theme: 'winter', delay: 3,
  hint: '<b>TICK UNDERCLOCK:</b> Press <b>3</b> to underclock your body—follow your smooth ghost straight through the snow-topped wooden boards (weave around the thick snowy block), then press <b>3</b> to resync!',
  spawn: [0, 0, -6], face: [0, 1],
  boxes: [
    [-6, 6, -3.5, 0, -10, 44, 'island_winter'],
    // Thin wooden board barriers extending 3.5m past BOTH island sides & 5m tall (cannot jump around!)
    [-9.5, 9.5, -0.2, 5.0, 6, 6.32, 'wood_wall'],
    // Thick snowy center pillar (2.5m thick: stays solid) flanked by wide thin wooden board wings
    [-2.0, 2.0, 0, 5.0, 14, 16.5, 'island_winter'],
    [-9.5, -2.0, -0.2, 5.0, 15, 15.32, 'wood_wall'],
    [2.0, 9.5, -0.2, 5.0, 15, 15.32, 'wood_wall'],
    // Final thin wooden board barrier
    [-9.5, 9.5, -0.2, 5.0, 26, 26.32, 'wood_wall'],
  ],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 1.5], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [-4.0, 0, 11.5], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'floor_marking', pos: [4.0, 0, 11.5], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'floor_marking', pos: [0, 0, 32.0], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },

    { asset: 'poly_winter_tree', pos: [-4.6, 0, -5.5], rotY: 20 },
    { asset: 'poly_winter_tree', pos: [4.7, 0, -1.0], rotY: -35 },
    { asset: 'poly_winter_tree', pos: [-4.7, 0, 21.0], rotY: 50 },
    { asset: 'poly_winter_tree', pos: [4.6, 0, 32.5], rotY: -65 },
    { asset: 'poly_winter_tree', pos: [-4.5, 0, 39.5], rotY: 15 },
    { asset: 'poly_winter_tree', pos: [4.5, 0, 40.0], rotY: -25 },
  ],
  exit: [0, 0, 39],
};
