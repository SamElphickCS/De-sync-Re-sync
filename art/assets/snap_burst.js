// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/snap_burst.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 2.4, 2];   // PIVOT: bottom_center
const LIFETIME = 0.6;         // the game removes the burst after this many seconds

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.clientCyan, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  group.add(box);
  group.userData.state = { age: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    mat.opacity = 0.6 * Math.max(0, 1 - group.userData.state.age / LIFETIME);
  };
  return group;
}
