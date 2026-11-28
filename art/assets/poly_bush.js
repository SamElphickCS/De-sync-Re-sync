// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_bush.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [1.6, 1.0, 1.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x45a34e, roughness: 0.75, flatShading: true });
  const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.min(w, d) * 0.45, 0), mat);
  bush.scale.set(1, h / (Math.min(w, d) * 0.9), 1);
  bush.position.y = h * 0.48;
  bush.castShadow = bush.receiveShadow = true;
  group.add(bush);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
