import * as THREE from 'three';
import { PALETTE, buildRunnerSilhouette } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const armor = new THREE.MeshStandardMaterial({
    color: 0xdce6f2,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.07,
    roughness: 0.32,
    metalness: 0.35,
    flatShading: true,
  });
  const suit = new THREE.MeshStandardMaterial({
    color: 0x161c28,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.1,
    roughness: 0.55,
    metalness: 0.65,
    flatShading: true,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const rig = buildRunnerSilhouette({
    armor,
    suit,
    accent,
    edgeMat,
    castShadow: true,
  });
  rig.root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(rig.root);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const breath = Math.sin(time * 3.2);
    rig.bodyRig.position.y = 0.014 * breath;
    rig.armL.rotation.x = 0.08 * breath;
    rig.armR.rotation.x = -0.08 * breath;

    const desync = desyncState.desync || 0;
    const glitch = desyncState.glitch || 0;
    const flicker = 1.0 - 0.22 * glitch * (Math.sin(time * 47.0) > 0.3 ? 1.0 : 0.0);
    accent.emissiveIntensity = (1.65 + 0.35 * Math.sin(time * 4.5) + desync * 0.9) * flicker;

    if (desyncState.sinceSnap < 0.3) {
      const k = (1.0 - desyncState.sinceSnap / 0.3) * 0.024;
      rig.headGroup.position.x = Math.sin(time * 95.0) * k;
      rig.torso.position.x = Math.sin(time * 113.0 + 1.4) * k * 0.8;
      rig.armL.position.z = Math.sin(time * 131.0 + 2.1) * k;
      rig.armR.position.z = Math.sin(time * 139.0 + 4.0) * k;
    } else {
      rig.headGroup.position.x = 0;
      rig.torso.position.x = 0;
      rig.armL.position.z = 0;
      rig.armR.position.z = 0;
    }
  };

  return group;
}
