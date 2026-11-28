import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [2.2, 2.6, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const frameMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x041d12,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.8,
    flatShading: true,
  });
  const mintGlowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.safeMint,
    emissive: PALETTE.safeMint,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.15,
    flatShading: true,
  });
  const frameEdgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.safeMint,
    transparent: true,
    opacity: 0.72,
  });

  // Low walk-through threshold pad
  const threshGeo = new THREE.BoxGeometry(1.56, 0.035, 0.50);
  const threshold = new THREE.Mesh(threshGeo, frameMat);
  threshold.position.y = 0.0175;
  threshold.castShadow = true;
  threshold.receiveShadow = true;
  threshold.add(new THREE.LineSegments(new THREE.EdgesGeometry(threshGeo, 15), frameEdgeMat));
  root.add(threshold);

  const threshStripGeo = new THREE.BoxGeometry(1.42, 0.016, 0.025);
  for (let side = -1; side <= 1; side += 2) {
    const strip = new THREE.Mesh(threshStripGeo, mintGlowMat);
    strip.position.set(0, 0.032, side * 0.21);
    root.add(strip);
  }

  // Twin side pylons + upper hexagonal arch frame (middle kept completely open)
  const pylonGeo = new THREE.BoxGeometry(0.24, 1.92, 0.44);
  const archSlantGeo = new THREE.BoxGeometry(0.22, 0.72, 0.40);
  const nodeGeo = new THREE.BoxGeometry(0.08, 0.14, 0.48);

  for (let side = -1; side <= 1; side += 2) {
    const pylon = new THREE.Mesh(pylonGeo, frameMat);
    pylon.position.set(side * 0.94, 0.96, 0);
    pylon.castShadow = true;
    pylon.receiveShadow = true;
    pylon.add(new THREE.LineSegments(new THREE.EdgesGeometry(pylonGeo, 15), frameEdgeMat));
    root.add(pylon);

    const slant = new THREE.Mesh(archSlantGeo, frameMat);
    slant.position.set(side * 0.74, 2.18, 0);
    slant.rotation.z = side * 0.62;
    slant.castShadow = true;
    slant.receiveShadow = true;
    slant.add(new THREE.LineSegments(new THREE.EdgesGeometry(archSlantGeo, 15), frameEdgeMat));
    root.add(slant);

    const node = new THREE.Mesh(nodeGeo, mintGlowMat);
    node.position.set(side * 0.92, 1.88, 0);
    root.add(node);
  }

  const topBeamGeo = new THREE.BoxGeometry(1.06, 0.18, 0.42);
  const topBeam = new THREE.Mesh(topBeamGeo, frameMat);
  topBeam.position.set(0, 2.48, 0);
  topBeam.castShadow = true;
  topBeam.receiveShadow = true;
  topBeam.add(new THREE.LineSegments(new THREE.EdgesGeometry(topBeamGeo, 15), frameEdgeMat));
  root.add(topBeam);

  // Open spinning portal rings centered at (0, 1.34, 0)
  const portalCenter = new THREE.Group();
  portalCenter.position.set(0, 1.34, 0);
  root.add(portalCenter);

  const outerGyro = new THREE.Group();
  portalCenter.add(outerGyro);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.042, 6, 12), frameMat);
  outerGyro.add(outerRing);

  const finGeo = new THREE.BoxGeometry(0.10, 0.13, 0.09);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fin = new THREE.Mesh(finGeo, mintGlowMat);
    fin.position.set(Math.cos(a) * 0.87, Math.sin(a) * 0.87, 0);
    fin.rotation.z = a;
    outerGyro.add(fin);
  }

  const innerGyro = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.022, 6, 16), mintGlowMat);
  portalCenter.add(innerGyro);

  // Hollow holographic rim halo (interior r < 0.66 is completely open air)
  const rimHoloMat = createHoloShaderMaterial(PALETTE.safeMint, {
    opacity: 0.42,
    scanDensity: 16.0,
    scanSpeed: 3.0,
    fresnelPower: 1.4,
    additive: true,
  });
  const rimHalo = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.76, 24), rimHoloMat);
  portalCenter.add(rimHalo);

  const moteGroup = new THREE.Group();
  portalCenter.add(moteGroup);
  const moteGeo = new THREE.OctahedronGeometry(0.038, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const mote = new THREE.Mesh(moteGeo, mintGlowMat);
    mote.position.set(Math.cos(a) * 0.79, Math.sin(a) * 0.79, 0);
    moteGroup.add(mote);
  }

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    outerGyro.rotation.z = time * 0.65;
    innerGyro.rotation.z = -time * 1.1;
    innerGyro.rotation.y = Math.sin(time * 1.4) * 0.14;
    moteGroup.rotation.z = time * 1.5;

    rimHoloMat.uniforms.uTime.value = time;
    const pulse = Math.sin(time * 3.0);
    mintGlowMat.emissiveIntensity = 1.4 + 0.55 * pulse;
    rimHoloMat.uniforms.uOpacity.value = 0.36 + 0.14 * pulse;
  };

  return group;
}
