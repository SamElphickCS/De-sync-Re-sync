// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_wood_wall.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [18, 5, 0.32]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.85, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.65, flatShading: true });

  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.14, d), woodMat);
  wall.position.y = (h - 0.14) / 2;
  wall.castShadow = wall.receiveShadow = true;
  group.add(wall);

  const snow = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), snowMat);
  snow.position.y = h - 0.07;
  snow.castShadow = snow.receiveShadow = true;
  group.add(snow);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
