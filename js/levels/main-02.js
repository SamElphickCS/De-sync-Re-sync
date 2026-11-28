// Level 2: Desert Dusk — bumpy sandy floating islands under a starry dusk sky.
// Pin your spatial ghost at the front lip ([2]), pull back 4-5m, and [2] / [Q] slingshot across the chasm!
export default {
  name: '02 // DUSK DRIFT', theme: 'desert', delay: 3,
  hint: '<b>SPATIAL SLINGSHOT:</b> Stand on the front lip, press <b>2</b> to pin your ghost (4s / 6m max), pull back 4–5m, then press <b>2</b> / <b>Q</b> to rocket through it across the chasm!',
  spawn: [0, 0, -5], face: [0, 1],
  boxes: [
    [-6.5, 6.5, -3.5, 0, -10, 16, 'island_desert'],
    [-3.5, 3.5, 0, 0.75, 13, 16, 'island_desert'],
    [-6.5, 6.5, -1.5, 2, 26, 46, 'island_desert'],
  ],
  props: [
    { asset: 'floor_marking', pos: [0, 0.75, 14.5], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 0, 9.5], options: { kind: 'caution', width: 3.6, depth: 1.4 } },
    { asset: 'floor_marking', pos: [0, 0, 4.0], options: { kind: 'arrow', width: 1.4, depth: 2.4 } },
    { asset: 'floor_marking', pos: [0, 2, 27.5], options: { kind: 'caution', width: 11.6, depth: 1.4 } },

    { asset: 'poly_cactus', pos: [-4.6, 0, -5.5], rotY: 20, options: { seed: 1 } },
    { asset: 'poly_cactus', pos: [4.8, 0, 2.0], rotY: -45, options: { seed: 2 } },
    { asset: 'poly_cactus', pos: [-4.8, 0, 10.5], rotY: 70, options: { seed: 3 } },
    { asset: 'poly_dead_bush', pos: [4.2, 0, -6.5], rotY: 15 },
    { asset: 'poly_dead_bush', pos: [-4.0, 0, 4.5], rotY: 110 },
    { asset: 'poly_dead_bush', pos: [4.9, 0, 12.0], rotY: -30 },

    { asset: 'poly_cactus', pos: [-4.8, 2, 33.5], rotY: 35, options: { seed: 4 } },
    { asset: 'poly_cactus', pos: [4.7, 2, 39.0], rotY: -75, options: { seed: 5 } },
    { asset: 'poly_dead_bush', pos: [4.3, 2, 31.0], rotY: 50 },
    { asset: 'poly_dead_bush', pos: [-4.4, 2, 41.5], rotY: -85 },
  ],
  exit: [0, 2, 42],
};
