// Level 4: Kernel Panic — cyber-themed cube-folding boss encounter.
// Starts as a 3x3 cube island with a cyber sword, folds out to 9x9 for a fight against 3 robots,
// then the upper octagon ring falls out of the sky and the boss rises (see js/features/boss.js).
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
    squareRings: 5,       // 3x3 island unfolds by 4 rings -> 11x11 (22 m) central platform
    ringInnerR: 7.5,      // upper ring: inner diameter 15 m
    ringOuterR: 12.5,     //             outer diameter 25 m
    ringY: 2.6,           // top of the ring: reachable with the [2] spatial slingshot (peaks ~3.6-3.9 m)
    ringThickness: 0.6,   // thin, so you can still walk on the floor underneath its edge (2.0 m clearance)
  },
};
