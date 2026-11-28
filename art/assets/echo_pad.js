import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [1.6, 0.2, 1.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const baseMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x041822,
    emissiveIntensity: 0.3,
    roughness: 0.4,
    metalness: 0.75,
    flatShading: true,
  });
  const prongGlowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.clientCyan,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.2,
    flatShading: true,
  });
  const baseEdgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.55,
  });

  // Octagonal emitter base
  const outerBaseGeo = new THREE.CylinderGeometry(0.74, 0.79, 0.055, 8);
  const outerBase = new THREE.Mesh(outerBaseGeo, baseMat);
  outerBase.position.y = 0.0275;
  outerBase.castShadow = true;
  outerBase.receiveShadow = true;
  outerBase.add(new THREE.LineSegments(new THREE.EdgesGeometry(outerBaseGeo, 15), baseEdgeMat));
  root.add(outerBase);

  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.06, 8), baseMat);
  well.position.y = 0.03;
  well.receiveShadow = true;
  root.add(well);

  // 4 diagonal projector prongs
  const prongGeo = new THREE.BoxGeometry(0.24, 0.09, 0.11);
  const tipGeo = new THREE.BoxGeometry(0.06, 0.035, 0.07);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const prongHolder = new THREE.Group();
    prongHolder.rotation.y = angle;
    const prong = new THREE.Mesh(prongGeo, baseMat);
    prong.position.set(0.62, 0.045, 0);
    prong.castShadow = true;
    prong.receiveShadow = true;
    prongHolder.add(prong);

    const tip = new THREE.Mesh(tipGeo, prongGlowMat);
    tip.position.set(0.52, 0.092, 0);
    prongHolder.add(tip);
    root.add(prongHolder);
  }

  // Floating holographic sensor assembly
  const holoGroup = new THREE.Group();
  holoGroup.position.y = 0.135;
  root.add(holoGroup);

  const holoMat = createHoloShaderMaterial(PALETTE.clientCyan, {
    opacity: 0.45,
    scanDensity: 18.0,
    scanSpeed: 2.5,
    fresnelPower: 1.5,
    additive: true,
  });
  const holoDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.028, 6), holoMat);
  holoGroup.add(holoDisc);

  const ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.53, 0.59, 6), ringMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.018;
  holoGroup.add(outerRing);

  const innerRing = new THREE.Group();
  innerRing.position.y = 0.022;
  const innerLoop = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.33, 6), ringMat);
  innerLoop.rotation.x = -Math.PI / 2;
  innerRing.add(innerLoop);

  const tickGeo = new THREE.PlaneGeometry(0.04, 0.12);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const tick = new THREE.Mesh(tickGeo, ringMat);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = a;
    tick.position.set(Math.sin(a) * -0.39, 0, Math.cos(a) * 0.39);
    innerRing.add(tick);
  }
  holoGroup.add(innerRing);

  const centerDiamond = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.17, 4), ringMat);
  centerDiamond.rotation.x = -Math.PI / 2;
  centerDiamond.position.y = 0.024;
  holoGroup.add(centerDiamond);

  group.userData.state = { pressed: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const pressed = !!(group.userData.state && group.userData.state.pressed);
    const pulse = Math.sin(time * 3.5);

    holoGroup.position.y = pressed ? 0.072 : 0.135 + 0.025 * Math.sin(time * 2.8);
    outerRing.rotation.z = time * (pressed ? 2.4 : 0.55);
    innerRing.rotation.y = -time * (pressed ? 3.2 : 0.85);

    holoMat.uniforms.uTime.value = time;
    holoMat.uniforms.uOpacity.value = pressed ? 0.82 : 0.38 + 0.12 * pulse;
    ringMat.opacity = pressed ? 0.98 : 0.58 + 0.18 * pulse;
    prongGlowMat.emissiveIntensity = pressed ? 2.8 : 0.7 + 0.3 * pulse;
  };

  return group;
}
