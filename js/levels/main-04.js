// Level 4: Kernel Panic — cyber-themed cube-folding boss encounter.
// Starts as a 3x3 cube island with a cyber sword, folds out to 5x5 for a 1v1 duel,
// then unfolds into a two-tier octagonal boss arena!
export default {
  name: '04 // KERNEL PANIC',
  theme: null,
  delay: 3.5,
  hint: 'Step forward to claim the <b>cyber sword</b> and initialize the arena.',
  spawn: [0, 0, -2.0],
  face: [0, 1],
  boxes: [],
  exit: [0, 0, 3.8],
  exitSign: false,
  boss: {
    kind: 'cyber_cube_arena',
    cubeSize: 2.0,
    cubeHeight: 2.0,
    innerR: 8.5,          // lower deck (was 5.5)
    ringInnerR: 10.5,     // keep the moat 2 m wide so the finale bridge spans it
    ringOuterR: 18,       // upper ring (was 12.5)
    ringY: 5.5,
  },
};
