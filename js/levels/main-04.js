// Level 4: Kernel Panic — cyber-themed cube-folding boss encounter.
// Starts as a 3x3 cube island with a cyber sword, folds out to 7x7 with an upper octagon ring (see js/features/boss.js).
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
    squareRings: 3,       // 3x3 island unfolds by 2 rings -> 7x7 (14 m) central platform
    ringHeightBlocks: 3,  // 3 blocks above the inner 7x7 (top at y = 6 m)
    ringInnerDiam: 11,    // inner diameter = 11 blocks (22 m, apothem 11 m)
    ringOuterDiam: 15,    // outer diameter = 15 blocks (30 m, apothem 15 m)
  },
};
