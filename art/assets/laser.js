import * as THREE from 'three';
import { PALETTE, createLaserShaderMaterial } from '../materials.js';

const BOUNDS = [12, 4, 0.2]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const postW = Math.min(0.18, w * 0.08);
  const postD = Math.min(d, 0.2);
  const beamW = Math.max(0.05, w - postW * 2);
  const sheetH = Math.max(0.1, h - 0.12);
  const beamCount = 8;

  const postMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x1a040e,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.8,
    flatShading: true,
  });
  const postEdgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.45,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 0.3,
    roughness: 0.15,
    metalness: 0.2,
    flatShading: true,
  });

  // Emitter posts inside BOUNDS
  const postGeo = new THREE.BoxGeometry(postW, h, postD);
  const capGeo = new THREE.BoxGeometry(postW * 1.12, 0.10, postD);
  const lensGeo = new THREE.BoxGeometry(0.025, 0.055, postD * 0.48);

  for (let side = -1; side <= 1; side += 2) {
    const px = side * (w / 2 - postW / 2);
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(px, 0, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    post.add(new THREE.LineSegments(new THREE.EdgesGeometry(postGeo, 15), postEdgeMat));
    group.add(post);

    const capTop = new THREE.Mesh(capGeo, postMat);
    capTop.position.set(side * (w / 2 - (postW * 1.12) / 2), h / 2 - 0.05, 0);
    capTop.castShadow = true;
    capTop.receiveShadow = true;
    group.add(capTop);

    const capBot = new THREE.Mesh(capGeo, postMat);
    capBot.position.set(side * (w / 2 - (postW * 1.12) / 2), -h / 2 + 0.05, 0);
    capBot.castShadow = true;
    capBot.receiveShadow = true;
    group.add(capBot);

    const innerFaceX = px - side * (postW / 2);
    for (let i = 0; i < beamCount; i++) {
      const ly = -sheetH / 2 + ((i + 0.5) / beamCount) * sheetH;
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(innerFaceX, ly, 0);
      group.add(lens);
    }
  }

  // Plasma curtain shader sheet in XY plane
  const laserShaderMat = createLaserShaderMaterial(PALETTE.serverMagenta);
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(beamW, sheetH), laserShaderMat);
  group.add(curtain);

  // 8 crisp horizontal core beams for readability at grazing angles
  const beamMat = new THREE.MeshBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.025,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreGeo = new THREE.BoxGeometry(beamW, 0.026, 0.026);
  for (let i = 0; i < beamCount; i++) {
    const by = -sheetH / 2 + ((i + 0.5) / beamCount) * sheetH;
    const beam = new THREE.Mesh(coreGeo, beamMat);
    beam.position.set(0, by, 0);
    group.add(beam);
  }

  group.userData.state = { active: false, warn: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    laserShaderMat.uniforms.uTime.value = time;

    if (s.active) {
      const throb = 0.92 + 0.14 * Math.sin(time * 42.0);
      laserShaderMat.uniforms.uIntensity.value = 1.05 * throb;
      beamMat.opacity = 0.92 * throb;
      beamMat.color.setHex(0xff88bb);
      lensMat.emissiveIntensity = 3.2;
      postEdgeMat.opacity = 0.95;
    } else if (s.warn) {
      const flash = Math.floor(time * 24.0) % 2;
      laserShaderMat.uniforms.uIntensity.value = flash ? 0.42 : 0.06;
      beamMat.opacity = flash ? 0.65 : 0.10;
      beamMat.color.setHex(PALETTE.serverMagenta);
      lensMat.emissiveIntensity = flash ? 2.6 : 0.45;
      postEdgeMat.opacity = flash ? 0.9 : 0.35;
    } else {
      laserShaderMat.uniforms.uIntensity.value = 0.025;
      beamMat.opacity = 0.025;
      beamMat.color.setHex(PALETTE.serverMagenta);
      lensMat.emissiveIntensity = 0.25;
      postEdgeMat.opacity = 0.35;
    }
  };

  return group;
}
