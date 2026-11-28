// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/uplink_beam.txt, rules: art/CONTRACT.md). Plain box of exactly BOUNDS in the role colour.
import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.6, 0.6, 20];   // PIVOT: center; runs along local Z

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0], h = options.height ?? BOUNDS[1], d = options.depth ?? BOUNDS[2];
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.clientCyan, transparent: true, opacity: 0.8,
    depthWrite: false, blending: THREE.AdditiveBlending });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  group.add(box);
  group.userData.state = { t: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    mat.opacity = 0.8 * Math.max(0, 1 - group.userData.state.t / 0.6);
  };
  return group;
}
