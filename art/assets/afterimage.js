import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const holoMat = createHoloShaderMaterial(PALETTE.serverMagenta, {
    opacity: 0.65,
    scanDensity: 44.0,
    scanSpeed: 12.0,
    fresnelPower: 1.3,
    additive: true,
  });

  const smearMat = new THREE.MeshBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  // Low-poly silhouette (~90 tris total)
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.27, 5), holoMat);
  head.position.set(0, 1.64, 0);
  root.add(head);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.13, 0.56, 5), holoMat);
  torso.position.set(0, 1.15, 0);
  torso.scale.set(1.1, 1, 0.78);
  root.add(torso);

  const legGeo = new THREE.CylinderGeometry(0.08, 0.055, 0.86, 5);
  const legL = new THREE.Mesh(legGeo, holoMat);
  legL.position.set(-0.115, 0.43, 0);
  root.add(legL);

  const legR = new THREE.Mesh(legGeo, holoMat);
  legR.position.set(0.115, 0.43, 0);
  root.add(legR);

  // 3 corrupted video-frame smear ribbons
  const ribbonGeo = new THREE.PlaneGeometry(0.52, 0.14);
  const ribbons = [];
  const ribbonOffsets = [
    [0.03, 0.55, -0.02],
    [-0.04, 1.15, 0.03],
    [0.02, 1.55, -0.01],
  ];
  for (let i = 0; i < ribbonOffsets.length; i++) {
    const [rx, ry, rz] = ribbonOffsets[i];
    const ribbon = new THREE.Mesh(ribbonGeo, smearMat);
    ribbon.position.set(rx, ry, rz);
    root.add(ribbon);
    ribbons.push(ribbon);
  }

  group.userData.state = { life: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const life = Math.max(0, Math.min(1, (group.userData.state && group.userData.state.life) ?? 1));
    const fade = life * life;

    holoMat.uniforms.uTime.value = time;
    holoMat.uniforms.uOpacity.value = 0.72 * fade;
    holoMat.uniforms.uGlitch.value = 0.4 + (1.0 - life) * 1.4;

    smearMat.opacity = 0.45 * fade * (0.65 + 0.35 * Math.sin(time * 55.0));
    const sx = 0.9 + (1.0 - life) * 0.25;
    const sy = 0.45 + 0.55 * life;
    for (let i = 0; i < ribbons.length; i++) {
      ribbons[i].scale.set(sx, sy, 1);
    }
  };

  return group;
}
