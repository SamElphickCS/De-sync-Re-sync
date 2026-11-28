// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/beacon.txt, rules: art/CONTRACT.md). Plain thin box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.3, 10, 0.3];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const colour = options.color === 'cyan' ? PALETTE.clientCyan : PALETTE.hazardAmber;
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    mat.opacity = 0.25 + 0.08 * Math.sin(time * 3);
  };
  return group;
}
