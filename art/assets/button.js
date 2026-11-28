import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [1.6, 0.2, 1.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const housingMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x1e1406,
    emissiveIntensity: 0.25,
    roughness: 0.45,
    metalness: 0.75,
    flatShading: true,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.08,
    roughness: 0.35,
    metalness: 0.7,
    flatShading: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.hazardAmber,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.15,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: PALETTE.hazardAmber,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.2,
    flatShading: true,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.hazardAmber,
    transparent: true,
    opacity: 0.75,
  });

  // Base housing
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 1.6), housingMat);
  base.position.y = 0.03;
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  // 4 corner bumper clamps + amber status bars
  const clampGeo = new THREE.BoxGeometry(0.28, 0.11, 0.28);
  const clampStripGeo = new THREE.BoxGeometry(0.18, 0.02, 0.18);
  const corners = [
    [-0.65, -0.65],
    [0.65, -0.65],
    [-0.65, 0.65],
    [0.65, 0.65],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz] = corners[i];
    const clamp = new THREE.Mesh(clampGeo, housingMat);
    clamp.position.set(cx, 0.055, cz);
    clamp.castShadow = true;
    clamp.receiveShadow = true;
    root.add(clamp);

    const strip = new THREE.Mesh(clampStripGeo, trimMat);
    strip.position.set(cx, 0.112, cz);
    root.add(strip);
  }

  // Moving plunger assembly
  const plateGroup = new THREE.Group();
  root.add(plateGroup);

  const underPlateGeo = new THREE.BoxGeometry(1.18, 0.07, 1.18);
  const underPlate = new THREE.Mesh(underPlateGeo, glowMat);
  underPlate.position.y = 0.115;
  plateGroup.add(underPlate);

  const plateEdges = new THREE.LineSegments(new THREE.EdgesGeometry(underPlateGeo, 15), edgeMat);
  underPlate.add(plateEdges);

  const treadGeo = new THREE.BoxGeometry(0.50, 0.085, 0.50);
  const treads = [
    [-0.31, -0.31],
    [0.31, -0.31],
    [-0.31, 0.31],
    [0.31, 0.31],
  ];
  for (let i = 0; i < treads.length; i++) {
    const [tx, tz] = treads[i];
    const pad = new THREE.Mesh(treadGeo, treadMat);
    pad.position.set(tx, 0.155, tz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    plateGroup.add(pad);
  }

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.055, 4), glowMat);
  core.rotation.y = Math.PI / 4;
  core.position.y = 0.172;
  plateGroup.add(core);

  group.userData.state = { pressed: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const pressed = !!(group.userData.state && group.userData.state.pressed);
    const pulse = Math.sin(time * 3.2);

    plateGroup.position.y = pressed ? -0.095 : 0;
    glowMat.emissiveIntensity = pressed ? 2.8 : 0.75 + 0.35 * pulse;
    trimMat.emissiveIntensity = pressed ? 2.4 : 0.45 + 0.2 * pulse;
    edgeMat.opacity = pressed ? 1.0 : 0.65 + 0.2 * pulse;
  };

  return group;
}
