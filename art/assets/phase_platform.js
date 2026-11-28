import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [3, 0.3, 12]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const bracketMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.8,
    flatShading: true,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x0b2533,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.4,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    flatShading: true,
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x0b2533,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.25,
    roughness: 0.18,
    metalness: 0.3,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    flatShading: true,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: PALETTE.clientCyan,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    flatShading: true,
  });

  // Outer ghosted cyan wireframe box matching exact BOUNDS
  const outerBoxGeo = new THREE.BoxGeometry(w, h, d);
  const outerWire = new THREE.LineSegments(new THREE.EdgesGeometry(outerBoxGeo, 15), edgeMat);
  outerBoxGeo.dispose();
  group.add(outerWire);

  // 4 corner emitter brackets
  const bw = Math.min(0.18, w * 0.2);
  const bd = Math.min(0.18, d * 0.2);
  const bracketGeo = new THREE.BoxGeometry(bw, h, bd);
  const corners = [
    [-(w / 2 - bw / 2), -(d / 2 - bd / 2)],
    [w / 2 - bw / 2, -(d / 2 - bd / 2)],
    [-(w / 2 - bw / 2), d / 2 - bd / 2],
    [w / 2 - bw / 2, d / 2 - bd / 2],
  ];
  for (let i = 0; i < corners.length; i++) {
    const [cx, cz] = corners[i];
    const bracket = new THREE.Mesh(bracketGeo, bracketMat);
    bracket.position.set(cx, 0, cz);
    group.add(bracket);
  }

  // Twin side rails
  const railW = Math.min(0.11, w * 0.08);
  const railGeo = new THREE.BoxGeometry(railW, h * 0.72, Math.max(0.1, d - bd * 2));
  for (let side = -1; side <= 1; side += 2) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(side * (w / 2 - railW * 0.6), 0, 0);
    group.add(rail);
  }

  // Segmented glass deck via InstancedMesh
  const numSegs = Math.max(1, Math.min(20, Math.round(d / 1.5)));
  const spanD = Math.max(0.1, d - 0.16);
  const segD = spanD / numSegs;
  const tileGeo = new THREE.BoxGeometry(Math.max(0.1, w - railW * 2.4), h * 0.62, Math.max(0.08, segD - 0.08));
  const panels = new THREE.InstancedMesh(tileGeo, panelMat, numSegs);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < numSegs; i++) {
    dummy.position.set(0, 0, -spanD / 2 + (i + 0.5) * segD);
    dummy.updateMatrix();
    panels.setMatrixAt(i, dummy.matrix);
  }
  panels.instanceMatrix.needsUpdate = true;
  group.add(panels);

  // Transverse glowing energy cross-ribs
  const ribGeo = new THREE.BoxGeometry(Math.max(0.1, w - railW * 2), h * 0.42, 0.045);
  const ribs = new THREE.InstancedMesh(ribGeo, ribMat, numSegs + 1);
  for (let i = 0; i <= numSegs; i++) {
    dummy.position.set(0, 0, -spanD / 2 + i * segD);
    dummy.updateMatrix();
    ribs.setMatrixAt(i, dummy.matrix);
  }
  ribs.instanceMatrix.needsUpdate = true;
  group.add(ribs);

  // Top hard-light holo sheen
  const holoMat = createHoloShaderMaterial(PALETTE.clientCyan, {
    opacity: 0.06,
    scanDensity: 12.0,
    scanSpeed: 1.8,
    fresnelPower: 1.2,
    additive: true,
  });
  const topSheen = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(0.1, w - 0.2), Math.max(0.1, d - 0.2)),
    holoMat
  );
  topSheen.rotation.x = -Math.PI / 2;
  topSheen.position.y = h / 2 - 0.005;
  group.add(topSheen);

  group.userData.state = { solid: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const solid = !!(group.userData.state && group.userData.state.solid);
    holoMat.uniforms.uTime.value = time;

    if (solid) {
      panelMat.opacity = 0.86;
      panelMat.depthWrite = true;
      panelMat.emissiveIntensity = 1.15 + 0.12 * Math.sin(time * 3.0);
      railMat.opacity = 0.95;
      railMat.emissiveIntensity = 2.0;
      ribMat.opacity = 0.92;
      ribMat.emissiveIntensity = 2.2;
      edgeMat.opacity = 1.0;
      holoMat.uniforms.uOpacity.value = 0.28 + 0.06 * Math.sin(time * 3.5);
    } else {
      panelMat.opacity = 0.07;
      panelMat.depthWrite = false;
      panelMat.emissiveIntensity = 0.2;
      railMat.opacity = 0.18;
      railMat.emissiveIntensity = 0.45;
      ribMat.opacity = 0.14;
      ribMat.emissiveIntensity = 0.35;
      edgeMat.opacity = 0.35 + 0.08 * Math.sin(time * 2.5);
      holoMat.uniforms.uOpacity.value = 0.06;
    }
  };

  return group;
}
