// Snap keeps momentum: jump + snap while the echo is mid-jump to launch from mid-air.
export default {
  name: '08 // SLINGSHOT', delay: 2,
  hint: 'Snapping keeps your <b>momentum</b>. Jump next to the ledge, and when your echo replays that jump,<br>' +
        '<b>SPACE + Q together</b> near the top of its arc to launch from mid-air.',
  spawn: [0, 0, -4], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -8, 20],
    [-6, 6, 0, 2, 6, 20],
    [-6.5, -6, -1, 5, -8.5, 20.5], [6, 6.5, -1, 5, -8.5, 20.5],
    [-6, 6, -1, 5, -8.5, -8], [-6, 6, -1, 5, 20, 20.5],
  ],
  exit: [0, 2, 15],
};
