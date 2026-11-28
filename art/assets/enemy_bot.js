import * as THREE from 'three';
import { PALETTE, buildRunnerSilhouette, createRunnerAnimator } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const group = new THREE.Group();

  const armor = new THREE.MeshStandardMaterial({
    color: 0x1a141c,
    emissive: 0x330014,
    emissiveIntensity: 0.2,
    roughness: 0.34,
    metalness: 0.55,
    flatShading: true,
  });
  const suit = new THREE.MeshStandardMaterial({
    color: 0x0b0c12,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.1,
    roughness: 0.6,
    metalness: 0.65,
    flatShading: true,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xffd0dc,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
  });

  const rig = buildRunnerSilhouette(
    { armor, suit, accent },
    { castShadow: true, receiveShadow: true, padScale: 1.0 }
  );
  group.add(rig.root);

  const animator = createRunnerAnimator(rig, { allowDance: false, allowSmug: false });
  let prevTime = -1;

  group.userData.state = { anim: 'idle', animTime: 0, speed: 0, hpRatio: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const anim = s.anim || 'idle';
    const mapped = anim === 'attack' ? 'snap' : anim === 'hit' ? 'hurt' : anim === 'die' ? 'hurt' : anim;
    animator.update(time, mapped, s.animTime || 0, s.speed || 0, Infinity, 0, 0, 0);

    const dt = prevTime < 0 ? 0.016 : Math.max(0.001, Math.min(0.05, time - prevTime));
    prevTime = time;
    if (anim === 'attack') {
      rig.torso.rotation.x += 0.25;
      rig.armL.rotation.x -= 0.7;
      rig.armR.rotation.x -= 0.7;
    } else if (anim === 'die') {
      rig.root.scale.y = Math.max(0.05, rig.root.scale.y - dt * 2.5);
    } else {
      rig.root.scale.y = 1;
    }
    accent.emissiveIntensity = 1.9 + 0.5 * Math.sin(time * 8);
  };

  return group;
}
