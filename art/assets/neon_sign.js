// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/neon_sign.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [3, 1, 0.1];   // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const colour = options.color === 'mint' ? PALETTE.safeMint : PALETTE.clientCyan;
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: colour, emissiveIntensity: 1.2 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    // no state-driven changes for this placeholder
  };
  return group;
}
