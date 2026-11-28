// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/phase_platform.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour,
// plus the minimum state feedback the game needs to stay playable.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [3, 0.3, 12];   // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.clientCyan, emissiveIntensity: 0.3, transparent: true, opacity: 0.15, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = 0;
  box.castShadow = box.receiveShadow = false;
  group.add(box);
  group.userData.state = { solid: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    mat.opacity = s.solid ? 0.8 : 0.15;
    mat.emissiveIntensity = s.solid ? 1.2 : 0.3;
  };
  return group;
}
