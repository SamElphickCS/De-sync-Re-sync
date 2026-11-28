// The button is in a pit you can't climb out of: snapping is the only way back up.
export default {
  name: '02 // FALL FORWARD', delay: 2.5,
  hint: 'Gravity only goes one way. <b>You</b> don\'t.<br>' +
        'Wait by the door, drop into the pit, hit the button, snap back up.',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-5, 5, -6, 0, -6, 4, 'hazard'],
    [-5, 5, -1, 0, 4, 16],
    [-5, -1, 0, 4, 4, 4.5], [1, 16, -6, 4, 4, 4.5], [-1, 1, 3, 4, 4, 4.5],
    [5, 16, -6, -5, -6, 4],
    [5, 16, -6, 2, -6.5, -6], [15.5, 16, -6, 4, -6, 4],
    [-5.5, -5, -1, 2, -6.5, 16], [-5.5, 5, -1, 2, -6.5, -6],
    [5, 5.5, -1, 2, 4.5, 16], [-5.5, 5.5, -1, 2, 16, 16.5],
  ],
  doors: [{ box: [-1, 1, 0, 3, 4, 4.5], open: 2 }],
  buttons: [{ pos: [12, -5, -1], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 3.2], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'pipe_run', pos: [10.5, 3.2, -3], rotY: 90, options: { depth: 11 } },
    { asset: 'neon_sign', pos: [10.5, -2, -5.9], options: { text: 'NO WAY UP', width: 3, height: 0.8 } },
  ],
  exit: [0, 0, 13],
};
