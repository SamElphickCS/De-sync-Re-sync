// Climb to the button, then skip the long way down.
export default {
  name: '03 // UPSTAIRS', delay: 4,
  hint: 'The button is at the top of the stairs. The door gives you <b>1s</b>.<br>' +
        'Skip the walk back down.',
  spawn: [-3, 0, -4], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -10, 20],
    [-6.5, -6, -1, 6, -10.5, 20.5], [6, 6.5, -1, 6, -10.5, 20.5],
    [-6, 6, -1, 6, -10.5, -10], [-6, 6, -1, 6, 20, 20.5],
    [-6, -1, 0, 6, 6, 6.5], [1, 6, 0, 6, 6, 6.5], [-1, 1, 3, 6, 6, 6.5],
    [2, 4.5, 0, 1, 2, 4, 'grate'], [2, 4.5, 0, 2, -1, 1, 'grate'], [2, 4.5, 0, 3, -4, -2, 'grate'], [2, 4.5, 0, 4, -8, -5, 'grate'],
  ],
  doors: [{ box: [-1, 1, 0, 3, 6, 6.5], open: 1 }],
  buttons: [{ pos: [3.25, 4, -6.5], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 5.1], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'neon_sign', pos: [0, 3, -9.9], options: { text: 'SECTOR 03', width: 3, height: 0.8 } },
    { asset: 'server_rack', pos: [-5.55, 0, -6], rotY: 90, solid: true },
    { asset: 'server_rack', pos: [-5.55, 0, -5], rotY: 90, solid: true },
    { asset: 'pipe_run', pos: [0, 5.4, 0], rotY: 90, options: { depth: 12 } },
  ],
  exit: [0, 0, 16],
};
