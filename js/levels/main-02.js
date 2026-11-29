// Level 2: Desert Dusk — compact undulating sandy floating islands under a starry dusk sky.
// Pin your spatial ghost at the front lip ([2]), pull back 4-5m, and [2] / [Q] slingshot across the chasm!
export default {
  name: '02 // DUSK DRIFT', theme: 'desert', delay: 3,
  hint: '<b>SPATIAL SLINGSHOT:</b> Jump at the front mark &amp; press <b>2</b> mid-air to pin your ghost up high (4s / 6m max), pull back 4–5m, then press <b>2</b> / <b>Q</b> to slingshot across the chasm!',
  spawn: [0, 0, 4.5], face: [0, 1],
  boxes: [
    [-6.5, 6.5, -4.0, 0, -2, 11, 'island_desert'],
    [-6.5, 6.5, -3.0, 1.0, 21, 35, 'island_desert'],
  ],
  props: [
    // One optional signpost (look at it to read it full-screen; ignore it if you know what you're doing)
    { asset: 'info_sign', pos: [-3.9, 0, 6.0], options: { theme: 'desert', title: 'SLINGSHOT',
      text: 'Too wide to jump! Jump at the front mark and press 2 mid-air to pin your ghost up high (4s, 6m max). Pull back 4-5m, then press 2 or Q to slingshot across the chasm!',
      text2p: 'Too wide to jump! Jump at the front mark while Player 2 presses 2 on the console to pin your ghost up high (4s, 6m max). Pull back 4-5m, then have Player 2 press 2 again to slingshot you across the chasm!' } },
    { asset: 'floor_marking', pos: [0, 0, 9.0], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [0, 1.0, 22.8], options: { kind: 'caution', width: 8.0, depth: 1.2 } },

    { asset: 'poly_cactus', pos: [-4.4, 0, 2.5], rotY: 20, options: { seed: 1 } },
    { asset: 'poly_cactus', pos: [4.5, 0, 5.5], rotY: -45, options: { seed: 2 } },
    { asset: 'poly_cactus', pos: [-4.2, 0, 7.8], rotY: 70, options: { seed: 3 } },
    { asset: 'poly_dead_bush', pos: [3.8, 0, 0.5], rotY: 15 },
    { asset: 'poly_dead_bush', pos: [-3.5, 0, 0.2], rotY: 110 },
    { asset: 'poly_dead_bush', pos: [4.0, 0, 8.6], rotY: -30 },

    { asset: 'poly_cactus', pos: [-4.2, 1.0, 26.0], rotY: 35, options: { seed: 4 } },
    { asset: 'poly_cactus', pos: [4.2, 1.0, 29.8], rotY: -75, options: { seed: 5 } },
    { asset: 'poly_dead_bush', pos: [3.9, 1.0, 25.0], rotY: 50 },
    { asset: 'poly_dead_bush', pos: [-3.8, 1.0, 31.2], rotY: -85 },
  ],
  exit: [0, 1.0, 30.5],
};
