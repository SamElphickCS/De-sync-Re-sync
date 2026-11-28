// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/door.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour,
// plus the minimum state feedback the game needs to stay playable.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 3, 0.5];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.serverMagenta, emissiveIntensity: 1.2 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = true;
  group.add(box);
  group.userData.state = { open: 0, closingSoon: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    box.scale.y = Math.max(0.03, 1 - s.open);
    box.position.y = h - h * box.scale.y / 2;           // retract upward
    const blink = s.closingSoon && Math.floor(time * 16) % 2;
    mat.emissive.setHex(s.open > 0.5 && !blink ? PALETTE.safeMint : PALETTE.serverMagenta);
  };
  return group;
}
