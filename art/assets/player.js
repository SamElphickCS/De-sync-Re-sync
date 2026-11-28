import * as THREE from 'three';
import { PALETTE, buildRunnerSilhouette, createRunnerAnimator } from '../materials.js';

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

  const animator = createRunnerAnimator(rig, { allowDance: false, allowSmug: false });

  group.userData.state = { anim: 'idle', animTime: 0, speed: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};

    animator.update(
      time,
      s.anim || 'idle',
      s.animTime || 0,
      s.speed || 0,
      desyncState.sinceSnap ?? Infinity
    );

    const desync = desyncState.desync || 0;
    const glitch = desyncState.glitch || 0;
    const flicker = 1.0 - 0.22 * glitch * (Math.sin(time * 47.0) > 0.3 ? 1.0 : 0.0);
    accent.emissiveIntensity = (1.65 + 0.35 * Math.sin(time * 4.5) + desync * 0.9) * flicker;
  };

  return group;
}
