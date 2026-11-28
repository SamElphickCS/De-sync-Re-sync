// Teaches the core loop: be at the door, run to the button, snap back.
export default {
  name: '01 // ECHO', delay: 3,
  hint: 'The door stays open for <b>1.5s</b>. The button is too far to make it back.<br>' +
        'Stand by the door → <b>SHIFT</b>-sprint to the button → <b>Q</b> to snap back to where you were.',
  spawn: [2, 0, 2], face: [0, -1],
  boxes: [
    [-6, 6, -1, 0, -16, 28],
    [-6.5, -6, -1, 4, -16.5, 28.5], [6, 6.5, -1, 4, -16.5, 28.5],
    [-6, 6, -1, 4, -16.5, -16], [-6, 6, -1, 4, 28, 28.5],
    [-6, -1, 0, 4, 10, 10.5], [1, 6, 0, 4, 10, 10.5], [-1, 1, 3, 4, 10, 10.5],
  ],
  doors: [{ box: [-1, 1, 0, 3, 10, 10.5], open: 1.5 }],
  buttons: [{ pos: [-3, 0, -9], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 8.9], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'neon_sign', pos: [0, 2.6, -15.9], options: { text: 'SECTOR 01', width: 3, height: 0.8 } },
    { asset: 'pipe_run', pos: [0, 3.6, -4], rotY: 90, options: { depth: 12 } },
    { asset: 'pipe_run', pos: [0, 3.6, 18], rotY: 90, options: { depth: 12 } },
    { asset: 'server_rack', pos: [-5.55, 0, -13], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [-5.55, 0, -12], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [5.55, 0, 2], rotY: -90, solid: true },
    { asset: 'server_rack', pos: [5.55, 0, 3], rotY: -90, solid: true },
  ],
  exit: [0, 0, 24],
};
