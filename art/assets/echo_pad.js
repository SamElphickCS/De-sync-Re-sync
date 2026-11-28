// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/echo_pad.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour,
// plus the minimum state feedback the game needs to stay playable.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [1.6, 0.2, 1.6];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.clientCyan, emissiveIntensity: 0.6 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = true;
  group.add(box);
  group.userData.state = { pressed: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    box.scale.y = s.pressed ? 0.3 : 1;
    box.position.y = h * box.scale.y / 2;
    mat.emissiveIntensity = s.pressed ? 2.5 : 0.6 + 0.3 * Math.sin(time * 4);
  };
  return group;
}
