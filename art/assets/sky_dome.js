// PLACEHOLDER created by the coding agent. The art agent upgrades this file IN PLACE
// (request: art/requests/sky_dome.txt, rules: art/CONTRACT.md).
import * as THREE from 'three';

const BOUNDS = [520, 260, 520]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const theme = options.theme || 'meadow';
  const color = theme === 'desert' ? 0x3a2542 : (theme === 'winter' ? 0x0c172b : 0x78c8ff);

  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: false, depthWrite: false });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.renderOrder = -2;
  group.add(box);
  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
