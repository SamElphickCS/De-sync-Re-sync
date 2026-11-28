// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/level_block.txt, rules: art/CONTRACT.md). Plain box of the requested size in the
// role colour, with neon edges so walls/floors stay readable.
import * as THREE from 'three';
import { PALETTE, attachNeonEdges } from '../materials.js';

const BOUNDS = [2, 2, 2];   // PIVOT: bottom_center. Real size always comes from options.width/height/depth

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.clientCyan, emissiveIntensity: 0.04 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = true;
  attachNeonEdges(box, PALETTE.clientCyan).material.opacity = 0.35;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    // no state-driven changes for this placeholder
  };
  return group;
}
