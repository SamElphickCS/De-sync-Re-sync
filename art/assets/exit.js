import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [2.2, 2.6, 0.6]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  const sx = w / BOUNDS[0];
  const sy = h / BOUNDS[1];
  const sz = d / BOUNDS[2];
  root.scale.set(sx, sy, sz);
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

  // Twin side pylons + upper hexagonal arch frame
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

  // Hollow holographic rim halo (interior r < 0.66 is open air)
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

  // Activation burst meshes
  const actRingMat = new THREE.MeshBasicMaterial({
    color: PALETTE.safeMint,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const actRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.86, 24), actRingMat);
  actRing.visible = false;
  portalCenter.add(actRing);

  const actCoreMat = new THREE.MeshBasicMaterial({
    color: 0xccffee,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const actCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), actCoreMat);
  actCore.visible = false;
  portalCenter.add(actCore);

  let firstTime = -1;
  let actStart = -1;

  group.userData.state = { activated: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    if (firstTime < 0) firstTime = time;

    const s = group.userData.state || {};
    const matElapsed = Math.max(0, time - firstTime);

    // Materialise over first 0.6s
    let matScaleX = 1, matScaleY = 1, matSpin = 0, matFlare = 0;
    if (matElapsed < 0.6) {
      const m = matElapsed / 0.6;
      const e = 1 - Math.pow(1 - m, 3);
      matScaleX = 0.25 + 0.75 * e;
      matScaleY = 0.1 + 0.9 * e;
      matSpin = (1 - e) * 6.0;
      matFlare = (1 - m) * 1.4;
    }
    root.scale.set(sx * matScaleX, sy * matScaleY, sz);

    if (s.activated && actStart < 0) {
      actStart = time;
    } else if (!s.activated) {
      actStart = -1;
    }

    rimHoloMat.uniforms.uTime.value = time;

    if (actStart >= 0) {
      const u = Math.min(1, Math.max(0, (time - actStart) / 1.0));
      const spinBoost = u * u * 18.0;
      outerGyro.rotation.z = time * 0.65 + spinBoost;
      innerGyro.rotation.z = -time * 1.1 - spinBoost * 1.4;
      innerGyro.rotation.y = Math.sin(time * 6.0) * 0.25;
      moteGroup.rotation.z = time * 1.5 + spinBoost * 1.6;

      let portalScale = 1.0;
      if (u < 0.45) {
        const p = u / 0.45;
        portalScale = 1.0 + 0.12 * Math.sin(p * Math.PI);
        mintGlowMat.emissiveIntensity = 1.8 + p * 3.0;
        rimHoloMat.uniforms.uOpacity.value = 0.5 + p * 0.45;
        actRing.visible = true;
        actRingMat.opacity = p * 0.85;
        actRing.scale.setScalar(1.0 - p * 0.25);
        actCore.visible = false;
      } else {
        const c = (u - 0.45) / 0.55;
        const inv = 1 - c;
        portalScale = Math.max(0.02, inv * inv);
        mintGlowMat.emissiveIntensity = 4.8 * inv;
        rimHoloMat.uniforms.uOpacity.value = 0.95 * inv;
        actRing.visible = c < 0.85;
        actRingMat.opacity = 0.85 * inv;
        actRing.scale.setScalar(0.75 * inv);

        const flash = Math.exp(-Math.pow((u - 0.72) / 0.12, 2));
        actCore.visible = flash > 0.02;
        actCoreMat.opacity = flash;
        actCore.scale.setScalar(0.4 + flash * 1.8);
        actCore.rotation.set(time * 8, time * 10, 0);
      }
      outerGyro.scale.setScalar(portalScale);
      innerGyro.scale.setScalar(portalScale);
      rimHalo.scale.setScalar(portalScale);
      moteGroup.scale.setScalar(portalScale);
    } else {
      outerGyro.scale.setScalar(1);
      innerGyro.scale.setScalar(1);
      rimHalo.scale.setScalar(1);
      moteGroup.scale.setScalar(1);
      actRing.visible = false;
      actCore.visible = false;

      outerGyro.rotation.z = time * 0.65 + matSpin;
      innerGyro.rotation.z = -time * 1.1 - matSpin * 1.3;
      innerGyro.rotation.y = Math.sin(time * 1.4) * 0.14;
      moteGroup.rotation.z = time * 1.5;

      const pulse = Math.sin(time * 3.0);
      mintGlowMat.emissiveIntensity = 1.4 + 0.55 * pulse + matFlare;
      rimHoloMat.uniforms.uOpacity.value = 0.36 + 0.14 * pulse + matFlare * 0.25;
    }
  };

  return group;
}
