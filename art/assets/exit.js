// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/exit.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour,
// plus the minimum state feedback the game needs to stay playable.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2.2, 2.6, 0.6];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.safeMint, emissiveIntensity: 0.8, transparent: true, opacity: 0.6, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = false;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    mat.emissiveIntensity = 0.8 + 0.4 * Math.sin(time * 3);
  };
  return group;
}
