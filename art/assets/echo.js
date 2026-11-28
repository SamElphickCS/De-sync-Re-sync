import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial, buildRunnerSilhouette, createRunnerAnimator } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const holoMat = createHoloShaderMaterial(PALETTE.clientCyan, {
    opacity: 0.42,
    scanDensity: 34.0,
    scanSpeed: 3.4,
    fresnelPower: 1.55,
    additive: true,
  });
  const suitHoloMat = createHoloShaderMaterial(PALETTE.clientCyan, {
    opacity: 0.28,
    scanDensity: 40.0,
    scanSpeed: -2.6,
    fresnelPower: 2.0,
    additive: true,
  });
  const accentMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const rig = buildRunnerSilhouette({
    armor: holoMat,
    suit: suitHoloMat,
    accent: accentMat,
    edgeMat,
    castShadow: false,
  });
  rig.root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(rig.root);

  const ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.27, 16), ringMat);
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.015;
  baseRing.castShadow = false;
  baseRing.receiveShadow = false;
  rig.root.add(baseRing);

  const animator = createRunnerAnimator(rig, { allowDance: true, allowSmug: true });

  group.userData.state = { anim: 'idle', animTime: 0, speed: 0, opacity: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const op = Math.max(0, Math.min(1, s.opacity ?? 1));
    const corrupt = !!desyncState.corrupt;
    const colHex = corrupt ? PALETTE.serverMagenta : (desyncState.color ?? PALETTE.clientCyan);

    animator.update(time, s.anim || 'idle', s.animTime || 0, s.speed || 0, Infinity);

    holoMat.uniforms.uColor.value.setHex(colHex);
    suitHoloMat.uniforms.uColor.value.setHex(colHex);
    accentMat.color.setHex(colHex);
    edgeMat.color.setHex(colHex);
    ringMat.color.setHex(colHex);

    const shimmer = 0.9 + 0.1 * Math.sin(time * 6.0);
    holoMat.uniforms.uTime.value = time;
    suitHoloMat.uniforms.uTime.value = time;
    holoMat.uniforms.uOpacity.value = 0.44 * shimmer * op;
    suitHoloMat.uniforms.uOpacity.value = 0.30 * shimmer * op;
    accentMat.opacity = 0.88 * op;
    edgeMat.opacity = 0.72 * op;
    ringMat.opacity = 0.52 * op;

    const glitchVal = corrupt
      ? 0.85 + 0.15 * Math.sin(time * 43.0)
      : Math.min(0.6, (desyncState.glitch || 0) * 0.4);
    holoMat.uniforms.uGlitch.value = glitchVal;
    suitHoloMat.uniforms.uGlitch.value = glitchVal;

    if (corrupt) {
      rig.bodyRig.position.x += Math.sin(time * 83.0) * 0.022;
      rig.bodyRig.position.z += Math.cos(time * 97.0) * 0.018;
      rig.headGroup.position.x += Math.sin(time * 121.0) * 0.025;
    }
  };

  return group;
}
