// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_dead_bush.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [1.4, 1.1, 1.4]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8f6b47, roughness: 0.9, flatShading: true });
  const bush = new THREE.Mesh(new THREE.OctahedronGeometry(Math.min(w, d) * 0.4, 0), mat);
  bush.position.y = h * 0.45;
  bush.castShadow = bush.receiveShadow = true;
  group.add(bush);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
