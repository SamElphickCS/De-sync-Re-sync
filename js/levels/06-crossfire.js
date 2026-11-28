// Lasers kill you and corrupt your echo; snapping into a corrupted echo is fatal.
// Solution: time the middle beam, slip past the door beam into the ALCOVE (gap between that beam and the door),
// wait there ~2s, come back out, sprint to the button, then stand on it (that holds the door open)
// until your echo stops flashing red, and snap: you land in the alcove beside the open door.
export default {
  name: '06 // CROSSFIRE', delay: 4,
  hint: 'Lasers kill you and <b>corrupt</b> your echo (it turns red). Snapping into a red echo is fatal.<br>' +
        '1. Slip past the beam by the door into the <b>alcove</b> and wait there. 2. Run to the button.<br>' +
        '3. <b>Stay on the button</b> (it holds the door open) until your echo is clear, then snap.',
  spawn: [0, 0, -6], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -14, 24],
    [-6.5, -6, -1, 4, -14.5, 24.5], [6, 6.5, -1, 4, -14.5, 24.5],
    [-6, 6, -1, 4, -14.5, -14], [-6, 6, -1, 4, 24, 24.5],
    [-6, -1, 0, 4, 10, 10.5], [1, 6, 0, 4, 10, 10.5], [-1, 1, 3, 4, 10, 10.5],
  ],
  lasers: [
    // period must NOT divide the echo delay, or the echo always sees the same beam state you did
    { box: [-6, 6, 0, 4, 7.9, 8.1], period: 2.5, onTime: 1.0, phase: 0 },
    { box: [-6, 6, 0, 4, -0.1, 0.1], period: 1.5, onTime: 0.4, phase: 0.75 },
  ],
  doors: [{ box: [-1, 1, 0, 3, 10, 10.5], open: 1.5 }],
  buttons: [{ pos: [0, 0, -11], doors: [0] }],
  props: [
    { asset: 'floor_marking', pos: [0, 0, 9.1], options: { kind: 'wait_here', width: 1.6, depth: 1.6 } },
    { asset: 'neon_sign', pos: [0, 2.6, -13.9], options: { text: 'SECTOR 06', width: 3, height: 0.8 } },
    { asset: 'pipe_run', pos: [0, 3.6, 4], rotY: 90, options: { depth: 12 } },
    { asset: 'pipe_run', pos: [0, 3.6, -7], rotY: 90, options: { depth: 12 } },
  ],
  exit: [0, 0, 20],
};
