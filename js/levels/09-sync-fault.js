// Finale: the "exit" in front of the wall crashes the game. Any key "restarts" (and fails);
// Q snaps you back to before the crash, and the crash has deleted the wall. See js/features/crash.js.
export default {
  name: '09 // SYNC FAULT', delay: 3,
  hint: 'Final level! The exit is right there. Nothing can possibly go wrong. 😊',
  spawn: [0, 0, -6], face: [0, 1],
  boxes: [
    [-6, 6, -1, 0, -10, 40],
    [-6.5, -6, -1, 5, -10.5, 40.5], [6, 6.5, -1, 5, -10.5, 40.5],
    [-6, 6, -1, 5, -10.5, -10], [-6, 6, -1, 5, 40, 40.5],
    [-6, 6, 0, 5, 20, 21, 'firewall'],              // index 5: the wall the crash deletes
  ],
  crash: {
    trigger: [-1.5, 1.5, 0, 3, 15.5, 18.5],   // walking in here crashes the game
    fakeExit: [0, 0, 17],
    removes: [5],                              // box indices deleted by the crash
  },
  props: [
    { asset: 'neon_sign', pos: [0, 2.6, -9.9], options: { text: 'FINAL LEVEL', width: 3.4, height: 0.8 } },
    { asset: 'pipe_run', pos: [0, 4.2, 0], rotY: 90, options: { depth: 12 } },
    { asset: 'pipe_run', pos: [0, 4.2, 28], rotY: 90, options: { depth: 12 } },
  ],
  exit: [0, 0, 32],
};
