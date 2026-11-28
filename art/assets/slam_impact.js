// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/slam_impact.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [5, 6, 5];   // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.hazardAmber, transparent: true, opacity: 0.25,
    depthWrite: false, blending: THREE.AdditiveBlending });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  group.add(box);
  group.userData.state = { phase: 'warn', t: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state;
    if (s.phase === 'warn') { mat.color.setHex(PALETTE.hazardAmber); box.scale.y = 0.02; box.position.y = h * 0.01; mat.opacity = 0.2 + 0.4 * Math.min(1, s.t / 1.2); }
    else { mat.color.setHex(PALETTE.serverMagenta); box.scale.y = 1; box.position.y = h / 2; mat.opacity = s.phase === 'impact' ? 0.6 : Math.max(0, 0.6 - s.t * 2); }
  };
  return group;
}
