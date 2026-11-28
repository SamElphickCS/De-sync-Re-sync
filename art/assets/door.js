import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 3, 0.5]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const jambW = Math.min(0.14, w * 0.12);
  const lintelH = Math.min(0.22, h * 0.12);
  const openH = Math.max(0.2, h - lintelH);
  const leafW = Math.max(0.2, w - jambW * 2);

  const frameMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x120a14,
    emissiveIntensity: 0.2,
    roughness: 0.45,
    metalness: 0.8,
    flatShading: true,
  });
  const slatMat = new THREE.MeshStandardMaterial({
    color: 0x131720,
    emissive: 0x180814,
    emissiveIntensity: 0.25,
    roughness: 0.38,
    metalness: 0.75,
    flatShading: true,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: true,
  });
  const shutterGlowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.1,
    flatShading: true,
  });

  // Jamb columns
  const jambGeo = new THREE.BoxGeometry(jambW, h, d);
  const jambL = new THREE.Mesh(jambGeo, frameMat);
  jambL.position.set(-(w / 2 - jambW / 2), h / 2, 0);
  jambL.castShadow = true;
  jambL.receiveShadow = true;
  group.add(jambL);

  const jambR = new THREE.Mesh(jambGeo, frameMat);
  jambR.position.set(w / 2 - jambW / 2, h / 2, 0);
  jambR.castShadow = true;
  jambR.receiveShadow = true;
  group.add(jambR);

  // Top lintel housing
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(w, lintelH, d), frameMat);
  lintel.position.set(0, h - lintelH / 2, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  group.add(lintel);

  // Frame status strips (+Z and -Z faces)
  const lintelStripGeo = new THREE.BoxGeometry(Math.max(0.1, w - 0.16), Math.min(0.045, lintelH * 0.35), 0.02);
  const jambStripGeo = new THREE.BoxGeometry(0.028, Math.max(0.1, openH - 0.1), 0.02);
  for (let side = -1; side <= 1; side += 2) {
    const zFace = side * (d / 2 - 0.008);
    const lStrip = new THREE.Mesh(lintelStripGeo, statusMat);
    lStrip.position.set(0, h - lintelH / 2, zFace);
    group.add(lStrip);

    const jStripL = new THREE.Mesh(jambStripGeo, statusMat);
    jStripL.position.set(-(w / 2 - jambW * 0.45), openH / 2, zFace);
    group.add(jStripL);

    const jStripR = new THREE.Mesh(jambStripGeo, statusMat);
    jStripR.position.set(w / 2 - jambW * 0.45, openH / 2, zFace);
    group.add(jStripR);
  }

  // Retractable shutter anchored at top of doorway opening (y = openH)
  const shutterGroup = new THREE.Group();
  shutterGroup.position.set(0, openH, 0);
  group.add(shutterGroup);

  const numSlats = 4;
  const slatH = openH / numSlats;
  const slatGeo = new THREE.BoxGeometry(leafW, Math.max(0.02, slatH - 0.025), d * 0.56);
  const seamGeo = new THREE.BoxGeometry(Math.max(0.08, leafW - 0.04), 0.024, d * 0.44);

  for (let i = 0; i < numSlats; i++) {
    const slat = new THREE.Mesh(slatGeo, slatMat);
    slat.position.y = -(i + 0.5) * slatH;
    slat.castShadow = true;
    slat.receiveShadow = true;
    shutterGroup.add(slat);

    if (i > 0) {
      const seam = new THREE.Mesh(seamGeo, shutterGlowMat);
      seam.position.y = -i * slatH;
      shutterGroup.add(seam);
    }
  }

  // Central lock spine & diamond core
  const lockBar = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.18, leafW * 0.2), openH * 0.42, d * 0.62), frameMat);
  lockBar.position.y = -openH * 0.5;
  lockBar.castShadow = true;
  lockBar.receiveShadow = true;
  shutterGroup.add(lockBar);

  const lockCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, d * 0.68, 4), shutterGlowMat);
  lockCore.rotation.x = Math.PI / 2;
  lockCore.position.y = -openH * 0.5;
  shutterGroup.add(lockCore);

  const bottomLip = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.035, d * 0.6), shutterGlowMat);
  bottomLip.position.y = -openH + 0.018;
  shutterGroup.add(bottomLip);

  group.userData.state = { open: 0, closingSoon: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const open = Math.max(0, Math.min(1, s.open || 0));

    shutterGroup.visible = open < 0.98;
    shutterGroup.scale.y = Math.max(0.01, 1 - open);

    const blink = !!(s.closingSoon && Math.floor(time * 16) % 2);
    const isMint = open > 0.5 && !blink;
    const colHex = isMint ? PALETTE.safeMint : PALETTE.serverMagenta;

    statusMat.emissive.setHex(colHex);
    statusMat.color.setHex(colHex);
    statusMat.emissiveIntensity = blink ? 3.0 : (isMint ? 1.8 : 1.3 + 0.3 * Math.sin(time * 3.5));

    shutterGlowMat.emissive.setHex(colHex);
    shutterGlowMat.color.setHex(colHex);
    shutterGlowMat.emissiveIntensity = blink ? 2.8 : 1.4;
  };

  return group;
}
