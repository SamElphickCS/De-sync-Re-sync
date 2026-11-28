// Sprint off the ledge onto a tiny island over spikes; no way back but the snap.
export default {
  name: '04 // LEAP OF FAITH', delay: 2.5,
  hint: 'The button is on an island over spikes. Walk off and you\'ll miss: <b>sprint</b> off the edge.<br>' +
        'There\'s no way back up. Except the obvious one.',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-5, 5, -5, 0, -6, 4],
    [-5, 5, -1, 0, 4, 16],
    [-5, -1, 0, 4, 4, 4.5], [1, 16, -5, 4, 4, 4.5], [-1, 1, 3, 4, 4, 4.5],
    [5, 16, -5, -4, -6, 4],
    [5, 16, -5, 2, -6.5, -6], [15.5, 16, -5, 4, -6, 4],
    [9, 11.5, -5, -3, -2.5, 0.5],
    [-5.5, -5, -1, 2, -6.5, 16], [-5.5, 5, -1, 2, -6.5, -6],
    [5, 5.5, -1, 2, 4.5, 16], [-5.5, 5.5, -1, 2, 16, 16.5],
  ],
  spikes: [[5, 15.5, -4, -3.5, -6, 4]],
  doors: [{ box: [-1, 1, 0, 3, 4, 4.5], open: 1.2 }],
  buttons: [{ pos: [10.25, -3, -1], doors: [0] }],
  exit: [0, 0, 13],
};
