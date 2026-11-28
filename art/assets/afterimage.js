// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/afterimage.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.serverMagenta, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  group.add(box);
  group.userData.state = { life: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    mat.opacity = 0.5 * Math.max(0, group.userData.state.life);
  };
  return group;
}
