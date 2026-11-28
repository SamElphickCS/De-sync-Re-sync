// Sprint off the ledge onto a tiny island over spikes; no way back but the snap.
export default {
  name: '04 // LEAP OF FAITH', delay: 2.5,
  hint: 'The button is on an island over spikes. Walk off and you\'ll miss: <b>sprint</b> off the edge.<br>' +
        'There\'s no way back up. Except the obvious one.',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-5, 5, -5, 0, -6, 4, 'hazard'],
    [-5, 5, -1, 0, 4, 16],
    [-5, -1, 0, 4, 4, 4.5], [1, 16, -5, 4, 4, 4.5], [-1, 1, 3, 4, 4, 4.5],
    [5, 16, -5, -4, -6, 4],
    [5, 16, -5, 2, -6.5, -6], [15.5, 16, -5, 4, -6, 4],
    [9, 11.5, -5, -3, -2.5, 0.5, 'hazard'],
    [-5.5, -5, -1, 2, -6.5, 16], [-5.5, 5, -1, 2, -6.5, -6],
    [5, 5.5, -1, 2, 4.5, 16], [-5.5, 5.5, -1, 2, 16, 16.5],
  ],
  spikes: [[5, 15.5, -4, -3.5, -6, 4]],
  doors: [{ box: [-1, 1, 0, 3, 4, 4.5], open: 1.2 }],
  buttons: [{ pos: [10.25, -3, -1], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 3.2], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'floor_marking', pos: [4.4, 0, -1], options: { kind: 'caution', width: 1, depth: 4 } },
    { asset: 'pipe_run', pos: [10.5, 3, -3], rotY: 90, options: { depth: 11 } },
    { asset: 'neon_sign', pos: [10.5, -1, -5.9], options: { text: 'MIND THE GAP', width: 3.4, height: 0.8 } },
  ],
  exit: [0, 0, 13],
};
