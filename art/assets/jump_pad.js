import * as THREE from 'three';
import { PALETTE, damp } from '../materials.js';

const BOUNDS = [2.2, 0.35, 2.2]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x131824,
    roughness: 0.4,
    metalness: 0.8,
    flatShading: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: PALETTE.safeGreen,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.18, 8), frameMat);
  base.position.y = 0.09;
  base.castShadow = base.receiveShadow = true;

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 8), glowMat);
  core.position.y = 0.2;

  const rings = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.58, 8), ringMat);
    r.rotation.x = -Math.PI * 0.5;
    group.add(r);
    rings.push(r);
  }
  group.add(base, core);

  let pulse = 0;
  let prevT = -1;
  group.userData.state = { triggered: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const dt = prevT < 0 ? 0.016 : Math.max(0.001, Math.min(0.05, time - prevT));
    prevT = time;
    pulse = Math.max(pulse, s.triggered || 0);
    pulse = damp(pulse, 0, 4, dt);
    if (s.triggered) s.triggered = Math.max(0, s.triggered - dt * 3);

    glowMat.emissiveIntensity = 1.6 + pulse * 2.5 + 0.3 * Math.sin(time * 5);
    for (let i = 0; i < rings.length; i++) {
      const f = ((time * (1.2 + pulse * 2.0) + i / rings.length) % 1);
      rings[i].position.y = 0.22 + f * 1.1;
      const sc = 1.0 - f * 0.35;
      rings[i].scale.setScalar(sc);
    }
    ringMat.opacity = (0.45 + pulse * 0.45);
  };

  return group;
}
