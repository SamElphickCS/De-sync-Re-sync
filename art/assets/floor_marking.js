// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/floor_marking.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 0.02, 2];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const colour = { wait_here: PALETTE.safeMint, caution: PALETTE.hazardAmber }[options.kind] ?? PALETTE.clientCyan;
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: colour, emissiveIntensity: 0.8 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.receiveShadow = true;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    // no state-driven changes for this placeholder
  };
  return group;
}
