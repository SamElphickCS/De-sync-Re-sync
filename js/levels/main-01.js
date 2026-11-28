// Level 1: Meadow Day — two grassy floating islands under a bright blue sky.
// Press the cyber amber button on Island 1 to lower Island 2, snap back to the edge, and jump across!
export default {
  name: '01 // MEADOW DRIFT', theme: 'meadow', delay: 3.5,
  hint: '<b>TEMPORAL DESYNC:</b> Stand at the front edge &amp; press <b>1</b> to anchor (or use your 3.5s echo), hit the <b>amber button</b> to lower the second island, then press <b>1</b> / <b>Q</b> to snap back and jump across!',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-7, 7, -3.5, 0, -10, 12, 'island_meadow'],
  ],
  lifts: [
    {
      box: [-6, 6, -3.5, 0, 15.5, 29.5, 'island_meadow'],
      offsetY: 4.0,
      open: 4.2,
      carriesExit: true,
      props: [
        { asset: 'poly_tree', pos: [-4.2, 0, 21.5], options: { scale: 1.05, seed: 3 } },
        { asset: 'poly_tree', pos: [4.3, 0, 25.0], options: { scale: 0.9, seed: 7 } },
        { asset: 'poly_bush', pos: [-3.6, 0, 18.2], rotY: 25 },
        { asset: 'poly_bush', pos: [3.8, 0, 20.0], rotY: -40 },
      ],
    },
  ],
  buttons: [{ pos: [-4.2, 0, -6.5], lifts: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 10.2], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 0, 5.0], options: { kind: 'arrow', width: 1.3, depth: 2.2 } },
    { asset: 'poly_tree', pos: [4.8, 0, -6.5], options: { scale: 1.15, seed: 1 } },
    { asset: 'poly_tree', pos: [-5.2, 0, 5.5], options: { scale: 0.95, seed: 2 } },
    { asset: 'poly_tree', pos: [5.0, 0, 7.5], options: { scale: 1.0, seed: 5 } },
    { asset: 'poly_bush', pos: [3.5, 0, -4.5], rotY: 15 },
    { asset: 'poly_bush', pos: [-5.2, 0, -1.5], rotY: -60 },
    { asset: 'poly_bush', pos: [4.5, 0, 2.0], rotY: 45 },
    { asset: 'poly_bush', pos: [-4.2, 0, 9.5], rotY: 80 },
  ],
  exit: [0, 0, 26.0],
};
