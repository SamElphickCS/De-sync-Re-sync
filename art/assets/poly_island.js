// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/poly_island.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [12, 3.5, 16]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const theme = options.theme || 'meadow';
  const color = theme === 'desert' ? 0xd8a862 : (theme === 'winter' ? 0xe4f0ff : 0x4ea854);

  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05, flatShading: true });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.position.y = h / 2;
  box.castShadow = box.receiveShadow = true;
  group.add(box);
  group.userData.getSurfaceY = () => h;
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
