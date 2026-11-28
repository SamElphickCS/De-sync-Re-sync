import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.35, 1.5, 0.35]; // PIVOT: bottom_center

function buildBeveledKatanaBladeGeo() {
  // Stations along +Y from habaki collar (y=0.35) to kissaki tip (y=1.44)
  // Cross-section has 5 points: spineL, spineR (-Z), shinogiL, shinogiR (mid-ridge), edge (+Z)
  const stations = [
    { y: 0.35, zBack: -0.028, zMid: -0.002, zEdge: 0.036, xBack: 0.011, xMid: 0.019 },
    { y: 0.56, zBack: -0.030, zMid: -0.004, zEdge: 0.034, xBack: 0.010, xMid: 0.018 },
    { y: 0.78, zBack: -0.034, zMid: -0.008, zEdge: 0.030, xBack: 0.009, xMid: 0.017 },
    { y: 1.00, zBack: -0.040, zMid: -0.014, zEdge: 0.024, xBack: 0.008, xMid: 0.015 },
    { y: 1.22, zBack: -0.048, zMid: -0.022, zEdge: 0.016, xBack: 0.006, xMid: 0.012 },
    { y: 1.35, zBack: -0.053, zMid: -0.032, zEdge: -0.002, xBack: 0.004, xMid: 0.008 },
  ];
  const tip = [0, 1.44, -0.056];

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, d, c);
    pushTri(a, c, b);
  };

  const ringOf = (s) => [
    [-s.xBack, s.y, s.zBack], // 0: spine L
    [s.xBack, s.y, s.zBack],  // 1: spine R
    [s.xMid, s.y, s.zMid],    // 2: shinogi R
    [0, s.y, s.zEdge],        // 3: cutting edge
    [-s.xMid, s.y, s.zMid],   // 4: shinogi L
  ];

  // Bottom cap (hidden inside habaki, keeps geometry watertight, normal -Y)
  const r0 = ringOf(stations[0]);
  pushTri(r0[0], r0[1], r0[2]);
  pushTri(r0[0], r0[2], r0[3]);
  pushTri(r0[0], r0[3], r0[4]);

  for (let i = 0; i < stations.length - 1; i++) {
    const a = ringOf(stations[i]);
    const b = ringOf(stations[i + 1]);
    for (let k = 0; k < 5; k++) {
      const next = (k + 1) % 5;
      pushQuad(a[k], a[next], b[next], b[k]);
    }
  }

  // Kissaki tip pyramid (outward winding)
  const rTop = ringOf(stations[stations.length - 1]);
  for (let k = 0; k < 5; k++) {
    const next = (k + 1) % 5;
    pushTri(rTop[k], tip, rTop[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildPlasmaCoreGeo() {
  // Inner spine-to-edge energy filament following the sori curvature
  const pts = [
    { y: 0.37, zBack: -0.010, zFront: 0.038, w: 0.005 },
    { y: 0.60, zBack: -0.012, zFront: 0.036, w: 0.005 },
    { y: 0.85, zBack: -0.018, zFront: 0.030, w: 0.0045 },
    { y: 1.10, zBack: -0.026, zFront: 0.022, w: 0.004 },
    { y: 1.32, zBack: -0.036, zFront: 0.005, w: 0.003 },
  ];
  const tip = [0, 1.425, -0.052];

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, d, c);
    pushTri(a, c, b);
  };
  const ringOf = (p) => [
    [-p.w, p.y, p.zBack],
    [p.w, p.y, p.zBack],
    [0, p.y, p.zFront],
  ];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = ringOf(pts[i]);
    const b = ringOf(pts[i + 1]);
    for (let k = 0; k < 3; k++) {
      const next = (k + 1) % 3;
      pushQuad(a[k], a[next], b[next], b[k]);
    }
  }
  const rTop = ringOf(pts[pts.length - 1]);
  for (let k = 0; k < 3; k++) {
    pushTri(rTop[k], tip, rTop[(k + 1) % 3]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildCrescentSlashGeo(widthScale = 1, yMin = 0.36, yMax = 1.45) {
  // Sweeping crescent arc in the YZ plane hugging the +Z cutting edge
  const segs = 18;
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const sample = (u) => {
    const y = yMin + (yMax - yMin) * u;
    // Match blade +Z edge curve and flare forward on swing
    const baseEdgeZ = 0.036 - 0.038 * (u * u) - (u > 0.8 ? (u - 0.8) * 0.22 : 0);
    const crescent = Math.pow(Math.sin(u * Math.PI), 1.15) * 0.145 * widthScale;
    const zInner = baseEdgeZ - 0.004;
    const zOuter = baseEdgeZ + crescent;
    return { y, zInner, zOuter };
  };

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const p0 = sample(u0);
    const p1 = sample(u1);
    const a = [0, p0.y, p0.zInner];
    const b = [0, p0.y, p0.zOuter];
    const c = [0, p1.y, p1.zOuter];
    const d = [0, p1.y, p1.zInner];
    pushTri(a, b, c);
    pushTri(a, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createAsset(options = {}) {
  const width = options.width ?? BOUNDS[0];
  const height = options.height ?? BOUNDS[1];
  const depth = options.depth ?? BOUNDS[2];
  const scale = options.scale ?? 1;

  const group = new THREE.Group();
  const fitGroup = new THREE.Group();
  fitGroup.scale.set(
    (width / BOUNDS[0]) * scale,
    (height / BOUNDS[1]) * scale,
    (depth / BOUNDS[2]) * scale
  );
  group.add(fitGroup);

  // Materials (fresh per instance so level disposal is always safe)
  const carbonMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x040910,
    emissiveIntensity: 0.2,
    roughness: 0.62,
    metalness: 0.35,
    flatShading: true,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2433,
    emissive: 0x051824,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.85,
    flatShading: true,
  });

  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x8cfaff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.85,
    roughness: 0.18,
    metalness: 0.2,
    flatShading: true,
  });

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xb8fbff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.55,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    flatShading: true,
  });

  const plasmaSpineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 2.4,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    flatShading: true,
  });

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.82,
  });

  const slashOuterMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const slashCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe6ffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const pedestalMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const pedestalVeilMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const addSolid = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addEnergy = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  // --- Holographic Pedestal Ring (y = 0.02, visible only in pickup mode) ---
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, 0.02, 0);
  fitGroup.add(pedestalGroup);

  const outerRing = addEnergy(
    pedestalGroup,
    new THREE.RingGeometry(0.132, 0.156, 24),
    pedestalMat,
    0, 0, 0,
    -Math.PI * 0.5, 0, 0
  );
  const innerRing = addEnergy(
    pedestalGroup,
    new THREE.RingGeometry(0.082, 0.098, 8),
    pedestalMat,
    0, 0.002, 0,
    -Math.PI * 0.5, 0, 0
  );
  // 4 radial tick tabs on the pedestal
  const tickGeo = new THREE.PlaneGeometry(0.016, 0.036);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) * 0.5;
    addEnergy(
      pedestalGroup,
      tickGeo,
      pedestalMat,
      Math.sin(ang) * 0.114,
      0.003,
      Math.cos(ang) * 0.114,
      -Math.PI * 0.5, 0, ang
    );
  }
  const holoVeil = addEnergy(
    pedestalGroup,
    new THREE.CylinderGeometry(0.145, 0.105, 0.16, 12, 1, true),
    pedestalVeilMat,
    0, 0.08, 0
  );

  // --- Sword Pivot ---
  const swordPivot = new THREE.Group();
  fitGroup.add(swordPivot);

  // 1. Pommel cap (y = 0..0.045)
  const pommel = addSolid(swordPivot, new THREE.CylinderGeometry(0.026, 0.019, 0.038, 6), gunmetalMat, 0, 0.019, 0);
  pommel.scale.set(0.84, 1, 1.24);
  const pommelVent = addEnergy(swordPivot, new THREE.CylinderGeometry(0.0275, 0.0275, 0.008, 6), conduitMat, 0, 0.026, 0);
  pommelVent.scale.set(0.86, 1, 1.26);

  // 2. Faceted dark carbon grip (y = 0.038..0.28)
  const grip = addSolid(swordPivot, new THREE.CylinderGeometry(0.021, 0.023, 0.24, 6), carbonMat, 0, 0.158, 0);
  grip.scale.set(0.76, 1, 1.26);

  // Grip ridges (faceted tsuka-ito collars)
  const ridgeGeo = new THREE.CylinderGeometry(0.0235, 0.0235, 0.013, 6);
  for (let i = 0; i < 5; i++) {
    const ry = 0.068 + i * 0.042;
    const ridge = addSolid(swordPivot, ridgeGeo, gunmetalMat, 0, ry, 0);
    ridge.scale.set(0.84, 1, 1.34);
  }
  // Subtle lateral cyan data lines on grip
  const gripLineGeo = new THREE.BoxGeometry(0.004, 0.19, 0.007);
  addEnergy(swordPivot, gripLineGeo, conduitMat, -0.016, 0.158, 0);
  addEnergy(swordPivot, gripLineGeo, conduitMat, 0.016, 0.158, 0);

  // Fuchi collar
  const fuchi = addSolid(swordPivot, new THREE.CylinderGeometry(0.027, 0.024, 0.024, 6), gunmetalMat, 0, 0.276, 0);
  fuchi.scale.set(0.88, 1, 1.32);

  // 3. Angular Metallic Tsuba / Guard with cyan conduit vents (y = 0.28..0.34)
  const tsubaGroup = new THREE.Group();
  swordPivot.add(tsubaGroup);

  addSolid(tsubaGroup, new THREE.BoxGeometry(0.068, 0.032, 0.145), gunmetalMat, 0, 0.304, 0.005);
  // Forward swept blade-catcher fang (+Z)
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.038, 0.042, 0.062), gunmetalMat, 0, 0.318, 0.088, -0.44, 0, 0);
  // Rear counter-prong (-Z)
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.042, 0.028, 0.052), gunmetalMat, 0, 0.302, -0.082, 0.28, 0, 0);
  // Angled side fins (+/-X)
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.034, 0.02, 0.082), gunmetalMat, -0.044, 0.304, 0.008, 0, 0, 0.36);
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.034, 0.02, 0.082), gunmetalMat, 0.044, 0.304, 0.008, 0, 0, -0.36);

  // Cyan conduit vents slotted into guard flanks & front
  const ventGeo = new THREE.BoxGeometry(0.074, 0.01, 0.016);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, -0.032);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, 0.006);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, 0.044);
  addEnergy(tsubaGroup, new THREE.BoxGeometry(0.024, 0.012, 0.02), conduitMat, 0, 0.324, 0.106, -0.44, 0, 0);

  // Habaki blade-lock collar (y = 0.32..0.37)
  addSolid(swordPivot, new THREE.BoxGeometry(0.032, 0.052, 0.072), gunmetalMat, 0, 0.346, 0.004);

  // 4. Hard-light cyan beveled blade (y = 0.35..1.44)
  const bladeGeo = buildBeveledKatanaBladeGeo();
  const bladeMesh = addEnergy(swordPivot, bladeGeo, bladeMat);

  // Crisp cyan wireframe along beveled facets
  const bladeEdgesGeo = new THREE.EdgesGeometry(bladeGeo, 12);
  const bladeEdges = new THREE.LineSegments(bladeEdgesGeo, edgeLineMat);
  bladeEdges.castShadow = false;
  bladeEdges.receiveShadow = false;
  bladeMesh.add(bladeEdges);

  // Bright plasma edge spine / core filament
  const plasmaGeo = buildPlasmaCoreGeo();
  addEnergy(swordPivot, plasmaGeo, plasmaSpineMat);

  // Solid metallic spine backing strip along lower -Z back edge (y = 0.35..0.95)
  addSolid(swordPivot, new THREE.BoxGeometry(0.014, 0.56, 0.014), gunmetalMat, 0, 0.63, -0.033, -0.012, 0, 0);

  // 5. Sweeping crescent slash arc along +Z front edge (flares with state.swing)
  const slashGroup = new THREE.Group();
  slashGroup.visible = false;
  swordPivot.add(slashGroup);

  addEnergy(slashGroup, buildCrescentSlashGeo(1.0, 0.36, 1.45), slashOuterMat);
  addEnergy(slashGroup, buildCrescentSlashGeo(0.52, 0.42, 1.43), slashCoreMat);

  // --- Per-instance State & Zero-Allocation Update ---
  group.userData.state = { mode: 'pickup', swing: 0 };

  let lastTime = -1;
  let firstFrame = true;
  let swingSmooth = 0;

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    const s = group.userData.state || {};
    const isPickup = s.mode === 'pickup';
    const swingTarget = Math.max(0, Math.min(1, s.swing || 0));

    if (firstFrame) {
      swingSmooth = swingTarget;
      firstFrame = false;
    } else {
      const alpha = 1 - Math.exp(-dt / 0.045);
      swingSmooth += (swingTarget - swingSmooth) * alpha;
    }

    const glitch = Math.max(0, desyncState.glitch || 0);
    const flicker = glitch > 0.05
      ? Math.sin(time * 47.0) * 0.25 * Math.min(1, glitch)
      : 0;

    if (isPickup) {
      pedestalGroup.visible = true;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
      pedestalMat.opacity = 0.42 + 0.24 * pulse;
      pedestalVeilMat.opacity = 0.10 + 0.08 * pulse;
      outerRing.rotation.z = time * 0.9;
      innerRing.rotation.z = -time * 1.4;
      holoVeil.rotation.y = time * 0.6;

      // Gently levitate & spin above the pedestal ring within bounds
      swordPivot.position.set(0, 0.045 + 0.025 * Math.sin(time * 2.8), 0);
      swordPivot.rotation.set(0, time * 1.65, 0.085);

      slashGroup.visible = false;
      slashOuterMat.opacity = 0;
      slashCoreMat.opacity = 0;
    } else {
      pedestalGroup.visible = false;

      // Cleanly upright along +Y from grip y = 0..0.3 (parent owns hand grip & swing)
      swordPivot.position.set(0, 0, 0);
      swordPivot.rotation.set(0, 0, 0);

      if (swingSmooth > 0.005) {
        slashGroup.visible = true;
        slashGroup.scale.set(1, 0.94 + 0.08 * swingSmooth, 0.55 + 0.65 * swingSmooth);
        slashOuterMat.opacity = Math.min(0.9, swingSmooth * 0.78);
        slashCoreMat.opacity = Math.min(0.95, swingSmooth * 0.92);
      } else {
        slashGroup.visible = false;
        slashOuterMat.opacity = 0;
        slashCoreMat.opacity = 0;
      }
    }

    const activeSwing = isPickup ? 0 : swingSmooth;
    const hum = 0.16 * Math.sin(time * 5.6);
    bladeMat.emissiveIntensity = Math.max(0.4, 1.45 + activeSwing * 2.2 + hum + flicker);
    bladeMat.opacity = Math.min(0.95, 0.68 + activeSwing * 0.22);
    plasmaSpineMat.emissiveIntensity = Math.max(0.8, 2.3 + activeSwing * 2.8 + hum * 1.4 + flicker);
    conduitMat.emissiveIntensity = Math.max(0.6, 1.75 + activeSwing * 1.4 + hum * 0.8);
    edgeLineMat.opacity = Math.min(1.0, Math.max(0.35, 0.78 + activeSwing * 0.22 + flicker * 0.4));
  };

  return group;
}
