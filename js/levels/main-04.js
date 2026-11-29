// Level 4: Kernel Panic — cyber-themed cube-folding boss encounter.
// Starts as a 3x3 cube island, folds out into a 9x9 trimmed octagon with a partitioned 13-19 upper ring (see js/features/boss.js).
export default {
  name: '04 // KERNEL PANIC',
  theme: null,
  delay: 3.5,
  hint: 'The arena is unfolding — prepare for the boss!',
  spawn: [0, 0, -2.0],
  face: [0, 1],
  boxes: [],
  exit: [0, 0, 3.8],
  exitSign: false,
  boss: {
    kind: 'cyber_cube_arena',
    cubeSize: 2.0,
    cubeHeight: 2.0,
    squareRings: 4,       // 3x3 island unfolds by 3 rings -> 9x9 (18 m) trimmed octagon
    ringHeightBlocks: 1.5, // 1.5 blocks above the inner octagon (top at y = 3 m)
    ringInnerDiam: 13,    // inner diameter = 13 blocks (26 m, apothem 13 m)
    ringOuterDiam: 19,    // outer diameter = 19 blocks (38 m, apothem 19 m)
    ringGapWidth: 5.0,    // diagonal gap width separating the 4 upper ring sections
  },
};
