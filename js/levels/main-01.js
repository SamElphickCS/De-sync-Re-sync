// Level 1: Meadow Day — two grassy floating islands under a bright blue sky.
// Press the cyber amber button on Island 1 to lower Island 2, snap back to the edge, and jump across!
export default {
  name: '01 // MEADOW DRIFT', theme: 'meadow', delay: 3.5,
  hint: '<b>TEMPORAL DESYNC:</b> Stand at the front edge for ~3.5s, sprint to hit the <b>amber button</b>, then press <b>1</b> to reveal your moving ghost (3.5s behind) and <b>1</b> / <b>Q</b> to snap back and jump across!',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-7, 7, -4.0, 0, -10, 12, 'island_meadow'],
  ],
  lifts: [
    {
      box: [-6, 6, -4.0, 0, 13.2, 27.2, 'island_meadow'],
      offsetY: 3.6,
      open: 1.2,
      carriesExit: true,
      props: [
        { asset: 'poly_tree', pos: [-3.8, 0, 19.2], options: { scale: 1.0, seed: 3 } },
        { asset: 'poly_tree', pos: [3.8, 0, 22.2], options: { scale: 0.9, seed: 7 } },
        { asset: 'poly_bush', pos: [-3.2, 0, 15.9], rotY: 25 },
        { asset: 'poly_bush', pos: [3.4, 0, 17.5], rotY: -40 },
      ],
    },
  ],
  buttons: [{ pos: [-2.0, 0, -6.5], lifts: [0] }],
  props: [
    // One optional signpost (look at it to read it full-screen; ignore it if you know what you're doing)
    { asset: 'info_sign', pos: [4.0, 0, -0.6], options: { theme: 'meadow', title: 'WELCOME',
      text: 'WASD move · SHIFT sprint · SPACE jump · MOUSE look · R restart.\nYour ECHO trails you 3.5s behind. Wait at the far edge ~3.5s, sprint back and hit the amber button, press 1 to show your echo, then 1 or Q to snap back and jump across!',
      text2p: 'WASD move · SHIFT sprint · SPACE jump · MOUSE look · R restart.\nYour ECHO trails you 3.5s behind. Wait at the far edge ~3.5s, sprint back and hit the amber button, then have Player 2 press 1 on the console to show your echo and 1 again to snap you back!' } },
    { asset: 'floor_marking', pos: [0, 0, 10.0], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 0, 4.5], options: { kind: 'arrow', width: 1.3, depth: 2.2 } },
    { asset: 'poly_tree', pos: [4.2, 0, -5.8], options: { scale: 1.1, seed: 1 } },
    { asset: 'poly_tree', pos: [-4.8, 0, 4.8], options: { scale: 0.95, seed: 2 } },
    { asset: 'poly_tree', pos: [4.6, 0, 6.8], options: { scale: 1.0, seed: 5 } },
    { asset: 'poly_bush', pos: [2.8, 0, -3.2], rotY: 15 },
    { asset: 'poly_bush', pos: [-4.8, 0, -1.2], rotY: -60 },
    { asset: 'poly_bush', pos: [4.2, 0, 1.5], rotY: 45 },
    { asset: 'poly_bush', pos: [-3.8, 0, 8.6], rotY: 80 },
  ],
  exit: [0, 0, 23.5],
};
