// The button is in a pit you can't climb out of: snapping is the only way back up.
export default {
  name: '02 // FALL FORWARD', delay: 2.5,
  hint: 'Gravity only goes one way. <b>You</b> don\'t.<br>' +
        'Wait by the door, drop into the pit, hit the button, snap back up.',
  spawn: [0, 0, -3], face: [0, 1],
  boxes: [
    [-5, 5, -6, 0, -6, 4],
    [-5, 5, -1, 0, 4, 16],
    [-5, -1, 0, 4, 4, 4.5], [1, 16, -6, 4, 4, 4.5], [-1, 1, 3, 4, 4, 4.5],
    [5, 16, -6, -5, -6, 4],
    [5, 16, -6, 2, -6.5, -6], [15.5, 16, -6, 4, -6, 4],
    [-5.5, -5, -1, 2, -6.5, 16], [-5.5, 5, -1, 2, -6.5, -6],
    [5, 5.5, -1, 2, 4.5, 16], [-5.5, 5.5, -1, 2, 16, 16.5],
  ],
  doors: [{ box: [-1, 1, 0, 3, 4, 4.5], open: 2 }],
  buttons: [{ pos: [12, -5, -1], doors: [0] }],
  exit: [0, 0, 13],
};
