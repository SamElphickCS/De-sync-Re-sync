// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/backdrop.txt, rules: art/CONTRACT.md). Plain inside-out box of exactly BOUNDS in the
// role colour (effectively invisible against the background until the real art lands).
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [240, 80, 240];   // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.voidDark, side: THREE.BackSide, fog: false, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.renderOrder = -1;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    // no state-driven changes for this placeholder
  };
  return group;
}
