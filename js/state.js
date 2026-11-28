import * as THREE from 'three';

// All mutable game state lives in this one object so every module can read and write it
// (ES module imports are read-only bindings, so plain `let` exports can't be shared this way).
export const S = {
  // player
  pos: new THREE.Vector3(), vel: new THREE.Vector3(),
  grounded: false, coyote: 0, jumpBuffer: 0,
  keys: new Set(),

  // time + echo
  simTime: 0, acc: 0,
  history: [],            // [{t, x, y, z, vx, vy, vz}] — your recent past
  echo: { t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 },   // where the echo is right now
  lastSnap: -9, wantSnap: false,
  corruptUntil: -1, desync: 0,

  // camera + effects
  yaw: 0, pitch: 0.35,
  glitch: 0, spike: 0, shake: 0,
  stutterUntil: 0, stutterFrom: new THREE.Vector3(),
  afterimages: [],

  // flow: 'menu' | 'play' | 'won' | 'end'
  state: 'menu', levelIdx: 0, L: null, winTimer: 0,
  failCount: 0, lastFail: '',

  // level contents (rebuilt by buildLevel)
  solids: [], doors: [], buttons: [], echoButtons: [], lasers: [], spikes: [], phases: [],
  staticBlockers: [], beams: [], levelGroup: null, disposables: [],
  exitMesh: null, exitPos: new THREE.Vector3(),
};
