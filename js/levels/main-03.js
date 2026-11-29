// Level 3: Winter Night — wide winter forest floating island spanned by snow-topped wooden board walls.
// Press [3] to framerate desync your body and phase your smooth ghost straight through the thin boards!
export default {
  name: '03 // FROST SKEW', theme: 'winter', delay: 3,
  hint: '<b>FRAMERATE DESYNC:</b> Press <b>3</b> to framerate desync your body—follow your smooth ghost straight through the snow-topped wooden boards (weave around the dense center pines), then press <b>3</b> to resync!',
  spawn: [0, 0, -8.5], face: [0, 1],
  boxes: [
    [-11, 11, -4.5, 0, -14, 52, 'island_winter'],
    // Island-width wooden board barriers (dense solid flanking pines block jumping around!)
    [-9.6, 9.6, -0.6, 5.0, 5.0, 5.32, 'wood_wall'],
    // Split wooden board wings flanking a dense solid center pine cluster
    [-9.6, -2.5, -0.6, 5.0, 18.0, 18.32, 'wood_wall'],
    [2.5, 9.6, -0.6, 5.0, 18.0, 18.32, 'wood_wall'],
    // Final wooden board barrier
    [-9.6, 9.6, -0.6, 5.0, 31.0, 31.32, 'wood_wall'],
  ],
  props: [
    // One optional signpost (look at it to read it full-screen; ignore it if you know what you're doing)
    { asset: 'info_sign', pos: [3.7, 0, -5.6], options: { theme: 'winter', title: 'FROST SKEW',
      text: 'Wooden walls ahead! Press 3 to FRAMERATE DESYNC: your body slows while your smooth ghost phases through thin boards. Follow your ghost through, then press 3 again to resync. Weave around the pines!',
      text2p: 'Wooden walls ahead! Have Player 2 press 3 on the console to FRAMERATE DESYNC: your body slows while your smooth ghost phases through thin boards. Follow your ghost through, then have Player 2 press 3 again to resync. Weave around the pines!' } },
    { asset: 'floor_marking', pos: [0, 0, 0.5], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [-3.8, 0, 12.5], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'floor_marking', pos: [3.8, 0, 12.5], options: { kind: 'arrow', width: 1.2, depth: 2.2 } },
    { asset: 'floor_marking', pos: [0, 0, 24.5], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [0, 0, 37.5], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },

    // Wall 1 front guards (solid)
    { asset: 'poly_winter_tree', pos: [-6.4, 0, 2.3], rotY: 15, solid: true, options: { scale: 1.0, seed: 11 } },
    { asset: 'poly_winter_tree', pos: [-9.4, 0, 1.8], rotY: -45, solid: true, options: { scale: 1.06, seed: 12 } },
    { asset: 'poly_winter_tree', pos: [6.4, 0, 2.3], rotY: -20, solid: true, options: { scale: 1.02, seed: 13 } },
    { asset: 'poly_winter_tree', pos: [9.4, 0, 1.8], rotY: 55, solid: true, options: { scale: 1.04, seed: 14 } },

    // Wall 2 front guards & solid center pine cluster
    { asset: 'poly_winter_tree', pos: [-6.4, 0, 15.3], rotY: 35, solid: true, options: { scale: 1.0, seed: 15 } },
    { asset: 'poly_winter_tree', pos: [-9.4, 0, 14.8], rotY: -65, solid: true, options: { scale: 1.05, seed: 16 } },
    { asset: 'poly_winter_tree', pos: [6.4, 0, 15.3], rotY: -30, solid: true, options: { scale: 1.0, seed: 17 } },
    { asset: 'poly_winter_tree', pos: [9.4, 0, 14.8], rotY: 70, solid: true, options: { scale: 1.04, seed: 18 } },
    { asset: 'poly_winter_tree', pos: [-1.4, 0, 15.6], rotY: 25, solid: true, options: { scale: 0.96, seed: 19 } },
    { asset: 'poly_winter_tree', pos: [1.4, 0, 15.6], rotY: -40, solid: true, options: { scale: 0.98, seed: 20 } },
    { asset: 'poly_winter_tree', pos: [0.0, 0, 18.1], rotY: 10, solid: true, options: { scale: 0.92, seed: 21 } },

    // Wall 3 front guards (solid)
    { asset: 'poly_winter_tree', pos: [-6.4, 0, 28.3], rotY: -25, solid: true, options: { scale: 1.04, seed: 22 } },
    { asset: 'poly_winter_tree', pos: [-9.4, 0, 27.8], rotY: 40, solid: true, options: { scale: 1.06, seed: 23 } },
    { asset: 'poly_winter_tree', pos: [6.4, 0, 28.3], rotY: 30, solid: true, options: { scale: 1.0, seed: 24 } },
    { asset: 'poly_winter_tree', pos: [9.4, 0, 27.8], rotY: -55, solid: true, options: { scale: 1.05, seed: 25 } },

    // Dense surrounding winter forest groves
    { asset: 'poly_winter_tree', pos: [-5.4, 0, -9.5], rotY: 20, solid: true, options: { scale: 0.95, seed: 1 } },
    { asset: 'poly_winter_tree', pos: [-7.8, 0, -7.0], rotY: -35, solid: true, options: { scale: 1.08, seed: 2 } },
    { asset: 'poly_winter_tree', pos: [-6.2, 0, -3.5], rotY: 50, solid: true, options: { scale: 1.0, seed: 3 } },
    { asset: 'poly_winter_tree', pos: [-8.6, 0, -1.8], rotY: -70, solid: true, options: { scale: 0.92, seed: 4 } },
    { asset: 'poly_winter_tree', pos: [5.4, 0, -9.5], rotY: -15, solid: true, options: { scale: 1.04, seed: 5 } },
    { asset: 'poly_winter_tree', pos: [7.8, 0, -7.0], rotY: 45, solid: true, options: { scale: 0.96, seed: 6 } },
    { asset: 'poly_winter_tree', pos: [6.2, 0, -3.5], rotY: -60, solid: true, options: { scale: 1.1, seed: 7 } },
    { asset: 'poly_winter_tree', pos: [8.6, 0, -1.8], rotY: 75, solid: true, options: { scale: 0.94, seed: 8 } },

    { asset: 'poly_winter_tree', pos: [-7.4, 0, 8.0], rotY: 12, solid: true, options: { scale: 1.05, seed: 26 } },
    { asset: 'poly_winter_tree', pos: [-5.5, 0, 11.2], rotY: -42, solid: true, options: { scale: 0.92, seed: 27 } },
    { asset: 'poly_winter_tree', pos: [-8.5, 0, 10.8], rotY: 64, solid: true, options: { scale: 1.0, seed: 28 } },
    { asset: 'poly_winter_tree', pos: [7.4, 0, 8.0], rotY: -18, solid: true, options: { scale: 1.02, seed: 29 } },
    { asset: 'poly_winter_tree', pos: [5.5, 0, 11.2], rotY: 38, solid: true, options: { scale: 0.95, seed: 30 } },
    { asset: 'poly_winter_tree', pos: [8.5, 0, 10.8], rotY: -72, solid: true, options: { scale: 1.06, seed: 31 } },

    { asset: 'poly_winter_tree', pos: [-7.4, 0, 21.0], rotY: -22, solid: true, options: { scale: 1.08, seed: 32 } },
    { asset: 'poly_winter_tree', pos: [-5.4, 0, 24.2], rotY: 48, solid: true, options: { scale: 0.94, seed: 33 } },
    { asset: 'poly_winter_tree', pos: [-8.5, 0, 23.8], rotY: -50, solid: true, options: { scale: 1.0, seed: 34 } },
    { asset: 'poly_winter_tree', pos: [7.4, 0, 21.0], rotY: 28, solid: true, options: { scale: 1.02, seed: 35 } },
    { asset: 'poly_winter_tree', pos: [5.4, 0, 24.2], rotY: -36, solid: true, options: { scale: 0.96, seed: 36 } },
    { asset: 'poly_winter_tree', pos: [8.5, 0, 23.8], rotY: 62, solid: true, options: { scale: 1.04, seed: 37 } },

    { asset: 'poly_winter_tree', pos: [-7.4, 0, 34.0], rotY: 16, solid: true, options: { scale: 1.06, seed: 38 } },
    { asset: 'poly_winter_tree', pos: [-5.8, 0, 37.8], rotY: -44, solid: true, options: { scale: 0.98, seed: 39 } },
    { asset: 'poly_winter_tree', pos: [-8.3, 0, 39.2], rotY: 58, solid: true, options: { scale: 0.92, seed: 40 } },
    { asset: 'poly_winter_tree', pos: [-6.2, 0, 43.2], rotY: -28, solid: true, options: { scale: 1.04, seed: 41 } },
    { asset: 'poly_winter_tree', pos: [-4.4, 0, 47.0], rotY: 36, solid: true, options: { scale: 0.95, seed: 42 } },
    { asset: 'poly_winter_tree', pos: [7.4, 0, 34.0], rotY: -14, solid: true, options: { scale: 1.02, seed: 43 } },
    { asset: 'poly_winter_tree', pos: [5.8, 0, 37.8], rotY: 42, solid: true, options: { scale: 1.0, seed: 44 } },
    { asset: 'poly_winter_tree', pos: [8.3, 0, 39.2], rotY: -64, solid: true, options: { scale: 0.94, seed: 45 } },
    { asset: 'poly_winter_tree', pos: [6.2, 0, 43.2], rotY: 26, solid: true, options: { scale: 1.08, seed: 46 } },
    { asset: 'poly_winter_tree', pos: [4.4, 0, 47.0], rotY: -34, solid: true, options: { scale: 0.96, seed: 47 } },
  ],
  exit: [0, 0, 44.5],
};
