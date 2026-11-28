import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [10.5, 0.5, 10]; // PIVOT: bottom_center

function buildSpikePyramidGeometry() {
  const geo = new THREE.BufferGeometry();
  const s = 1.0;
  // 4-sided pyramid: base radius 1 at y = 0, apex at y = 1
  const p0 = [s, 0, 0];
  const p1 = [0, 0, s];
  const p2 = [-s, 0, 0];
  const p3 = [0, 0, -s];
  const top = [0, 1, 0];

  const positions = new Float32Array([
    ...p0, ...top, ...p1,
    ...p1, ...top, ...p2,
    ...p2, ...top, ...p3,
    ...p3, ...top, ...p0,
  ]);
  const uvs = new Float32Array([
    0, 0, 0.5, 1, 1, 0,
    0, 0, 0.5, 1, 1, 0,
    0, 0, 0.5, 1, 1, 0,
    0, 0, 0.5, 1, 1, 0,
  ]);
  // Dark crimson-void base -> bright magenta-white tip
  const bCol = [0.12, 0.02, 0.08];
  const tCol = [1.0, 0.72, 0.85];
  const colors = new Float32Array([
    ...bCol, ...tCol, ...bCol,
    ...bCol, ...tCol, ...bCol,
    ...bCol, ...tCol, ...bCol,
    ...bCol, ...tCol, ...bCol,
  ]);

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const baseH = Math.min(0.05, h * 0.12);

  // Dark void hazard bed
  const baseMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x220410,
    emissiveIntensity: 0.45,
    roughness: 0.5,
    metalness: 0.7,
    flatShading: true,
  });
  const baseGeo = new THREE.BoxGeometry(w, baseH, d);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = baseH / 2;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  baseMesh.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(baseGeo, 15),
      new THREE.LineBasicMaterial({
        color: PALETTE.serverMagenta,
        transparent: true,
        opacity: 0.75,
      })
    )
  );
  group.add(baseMesh);

  // Gradient emissive map (dark base -> blazing tip)
  const gradData = new Uint8Array([
    20, 20, 20, 255,
    70, 70, 70, 255,
    175, 175, 175, 255,
    255, 255, 255, 255,
  ]);
  const gradTex = new THREE.DataTexture(gradData, 1, 4, THREE.RGBAFormat);
  gradTex.flipY = false;
  gradTex.magFilter = THREE.LinearFilter;
  gradTex.minFilter = THREE.LinearFilter;
  gradTex.needsUpdate = true;

  const spikeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    emissive: PALETTE.serverMagenta,
    emissiveMap: gradTex,
    emissiveIntensity: 1.9,
    roughness: 0.28,
    metalness: 0.65,
    flatShading: true,
  });

  // Grid (~2 spikes per metre, capped at 1100 spikes => <= 4400 tris)
  let cols = Math.max(1, Math.round(w * 2));
  let rows = Math.max(1, Math.round(d * 2));
  if (cols * rows > 1100) {
    const scale = Math.sqrt(1100 / (cols * rows));
    cols = Math.max(1, Math.floor(cols * scale));
    rows = Math.max(1, Math.floor(rows * scale));
  }

  const count = cols * rows;
  const stepX = w / cols;
  const stepZ = d / rows;
  const radius = Math.min(stepX, stepZ) * 0.39;
  const maxSpikeH = Math.max(0.05, h - baseH);

  const spikeGeo = buildSpikePyramidGeometry();
  const inst = new THREE.InstancedMesh(spikeGeo, spikeMat, count);
  inst.castShadow = true;
  inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const hash = Math.abs(Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233) * 43758.5453) % 1;
      const hash2 = Math.abs(Math.sin((c + 3) * 39.346 + (r + 7) * 11.135) * 24634.6345) % 1;
      const jx = (hash - 0.5) * Math.max(0, stepX - radius * 2.1) * 0.5;
      const jz = (hash2 - 0.5) * Math.max(0, stepZ - radius * 2.1) * 0.5;
      const sh = maxSpikeH * (0.84 + 0.16 * hash);

      dummy.position.set(-w / 2 + (c + 0.5) * stepX + jx, baseH, -d / 2 + (r + 0.5) * stepZ + jz);
      dummy.rotation.set(0, hash2 * Math.PI * 0.5, 0);
      dummy.scale.set(radius, sh, radius);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  group.add(inst);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    spikeMat.emissiveIntensity = 1.65 + 0.45 * Math.sin(time * 4.0) + (desyncState.glitch || 0) * 0.7;
  };

  return group;
}
