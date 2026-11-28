// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_cactus.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [1.4, 3.0, 1.4]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x5c8c4a, roughness: 0.78, flatShading: true });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.2, Math.min(w, d) * 0.24, h, 7), mat);
  stem.position.y = h / 2;
  stem.castShadow = stem.receiveShadow = true;
  group.add(stem);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
