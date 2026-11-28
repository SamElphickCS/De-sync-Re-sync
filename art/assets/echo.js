// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/echo.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour,
// plus the minimum state feedback the game needs to stay playable.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.voidDark, emissive: PALETTE.clientCyan, emissiveIntensity: 1.0, transparent: true, opacity: 0.35, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = false;
  group.add(box);
  group.userData.state = { opacity: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    mat.emissive.setHex(desyncState.corrupt ? PALETTE.serverMagenta : PALETTE.clientCyan);
    mat.opacity = 0.35 * s.opacity;
  };
  return group;
}
