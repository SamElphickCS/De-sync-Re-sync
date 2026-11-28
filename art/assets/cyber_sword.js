import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.35, 1.5, 0.35]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const group = new THREE.Group();

  const hiltMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe6fcff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.25,
    flatShading: true,
  });
  const slashMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const swordPivot = new THREE.Group();
  group.add(swordPivot);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.28, 6), hiltMat);
  grip.position.y = 0.14;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.1), hiltMat);
  guard.position.y = 0.3;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.12, 0.085), bladeMat);
  blade.position.y = 0.88;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 4), bladeMat);
  tip.position.y = 1.52;
  tip.rotation.y = Math.PI * 0.25;

  const arc = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.45, 16, 1, -0.8, 1.6), slashMat);
  arc.position.set(0, 0.85, 0);
  arc.rotation.y = Math.PI * 0.5;

  swordPivot.add(grip, guard, blade, tip, arc);

  group.userData.state = { mode: 'pickup', swing: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const swing = Math.max(0, Math.min(1, s.swing || 0));
    if (s.mode === 'pickup') {
      swordPivot.position.y = 0.35 + Math.sin(time * 3.0) * 0.12;
      swordPivot.rotation.y = time * 1.8;
      swordPivot.rotation.z = 0.22;
      slashMat.opacity = 0;
    } else {
      swordPivot.position.y = 0;
      swordPivot.rotation.y = 0;
      swordPivot.rotation.z = 0;
      slashMat.opacity = swing * 0.65;
    }
    bladeMat.emissiveIntensity = 1.8 + swing * 2.4 + 0.25 * Math.sin(time * 6);
  };

  return group;
}
