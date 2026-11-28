// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_winter_tree.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [3.0, 5.5, 3.0]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.88, flatShading: true });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x204d3a, roughness: 0.78, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.65, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6), trunkMat);
  trunk.position.y = 0.7;
  trunk.castShadow = trunk.receiveShadow = true;
  root.add(trunk);

  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.8, 7), pineMat);
  cone.position.y = 3.1;
  cone.castShadow = cone.receiveShadow = true;
  root.add(cone);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 7), snowMat);
  cap.position.y = 4.4;
  cap.castShadow = cap.receiveShadow = true;
  root.add(cap);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
