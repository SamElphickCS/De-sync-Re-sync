// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_tree.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [3.2, 5.2, 3.2]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const s = options.scale ?? 1;

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set((w / BOUNDS[0]) * s, (h / BOUNDS[1]) * s, (d / BOUNDS[2]) * s);
  group.add(root);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f9c47, roughness: 0.72, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 2.2, 6), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = trunk.receiveShadow = true;
  root.add(trunk);

  const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(1.45, 0), leafMat);
  canopy.position.y = 3.55;
  canopy.castShadow = canopy.receiveShadow = true;
  root.add(canopy);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
