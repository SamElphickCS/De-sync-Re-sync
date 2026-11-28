import * as THREE from 'three';
import { PALETTE, createCyberBodyMaterial, createNeonEdgeMaterial } from '../materials.js';

const BOUNDS = [2.2, 0.35, 2.2]; // PIVOT: bottom_center

function buildOctagonChassisGeometry() {
  // Profile (radius, y) swept across 8 segments at angles (PI/8 + k * PI/4)
  // Max radius 1.15 => max |x|,|z| = 1.15 * cos(PI/8) = 1.062 <= 1.10
  const profile = [
    [0.0, 0.0],
    [1.15, 0.0],
    [1.12, 0.11],
    [1.02, 0.25],
    [0.95, 0.305],
    [0.73, 0.305],
    [0.70, 0.205],
    [0.0, 0.205],
  ];

  const positions = [];
  const segs = 8;
  const step = (Math.PI * 2) / segs;
  const offset = Math.PI / 8;

  for (let p = 0; p < profile.length - 1; p++) {
    const [r0, y0] = profile[p];
    const [r1, y1] = profile[p + 1];
    for (let k = 0; k < segs; k++) {
      const t0 = offset + k * step;
      const t1 = offset + (k + 1) * step;
      const s0 = Math.sin(t0);
      const c0 = Math.cos(t0);
      const s1 = Math.sin(t1);
      const c1 = Math.cos(t1);

      const ax = r0 * s0, az = r0 * c0;
      const bx = r0 * s1, bz = r0 * c1;
      const cx = r1 * s1, cz = r1 * c1;
      const dx = r1 * s0, dz = r1 * c0;

      // Two triangles per quad (outward-facing CCW)
      positions.push(
        ax, y0, az, bx, y0, bz, cx, y1, cz,
        ax, y0, az, cx, y1, cz, dx, y1, dz
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildChevronGeometry() {
  // Crisp upward '^' arrow silhouette in XY plane
  const positions = [
    // Left wing
    -0.125, -0.05, 0,
    -0.085, -0.072, 0,
    0.0, 0.032, 0,

    -0.125, -0.05, 0,
    0.0, 0.032, 0,
    0.0, 0.082, 0,

    // Right wing
    0.0, 0.032, 0,
    0.085, -0.072, 0,
    0.125, -0.05, 0,

    0.0, 0.032, 0,
    0.125, -0.05, 0,
    0.0, 0.082, 0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function setShadowFlags(mesh, castAndReceive) {
  mesh.castShadow = castAndReceive;
  mesh.receiveShadow = castAndReceive;
}

export function createAsset(options = {}) {
  const scaleOpt = options.scale ?? 1;
  const width = (options.width ?? BOUNDS[0]) * scaleOpt;
  const height = (options.height ?? BOUNDS[1]) * scaleOpt;
  const depth = (options.depth ?? BOUNDS[2]) * scaleOpt;

  const group = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.set(width / BOUNDS[0], height / BOUNDS[1], depth / BOUNDS[2]);
  group.add(rig);

  // Materials (fresh per instance so level disposal is safe)
  const chassisMat = createCyberBodyMaterial(PALETTE.voidDark, PALETTE.clientCyan, 0.05);
  chassisMat.roughness = 0.42;
  chassisMat.metalness = 0.78;

  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.1,
    roughness: 0.36,
    metalness: 0.84,
    flatShading: true,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: PALETTE.safeMint,
    emissiveIntensity: 0.06,
    roughness: 0.32,
    metalness: 0.86,
    flatShading: true,
  });

  const amberMat = new THREE.MeshStandardMaterial({
    color: PALETTE.hazardAmber,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.55,
    flatShading: true,
  });

  const emitterMintMat = new THREE.MeshStandardMaterial({
    color: PALETTE.safeMint,
    emissive: PALETTE.safeMint,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.15,
    flatShading: true,
  });

  const emitterCyanMat = new THREE.MeshStandardMaterial({
    color: PALETTE.clientCyan,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.4,
    roughness: 0.16,
    metalness: 0.2,
    flatShading: true,
  });

  const edgeCyanMat = createNeonEdgeMaterial(PALETTE.clientCyan, 0.45);

  // 1. Heavy octagonal bevel-plated chassis with recessed well
  const chassisGeo = buildOctagonChassisGeometry();
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  setShadowFlags(chassis, true);
  const chassisEdges = new THREE.LineSegments(new THREE.EdgesGeometry(chassisGeo, 18), edgeCyanMat);
  setShadowFlags(chassisEdges, false);
  chassis.add(chassisEdges);
  rig.add(chassis);

  // 2. Perimeter bumper plates, amber corner brackets & hazard trim accents
  const bumperGeo = new THREE.BoxGeometry(0.66, 0.145, 0.095);
  const bumperLipGeo = new THREE.BoxGeometry(0.56, 0.028, 0.05);
  const bracketBaseGeo = new THREE.BoxGeometry(0.18, 0.14, 0.19);
  const bracketCapGeo = new THREE.BoxGeometry(0.16, 0.055, 0.22);
  const bracketBoltGeo = new THREE.BoxGeometry(0.075, 0.025, 0.075);
  const hazardBarGeo = new THREE.BoxGeometry(0.14, 0.018, 0.05);
  const trimGlowGeo = new THREE.BoxGeometry(0.22, 0.018, 0.032);

  for (let k = 0; k < 8; k++) {
    // 8 angled perimeter bumper plates on flat octagon sides
    const sideAngle = k * (Math.PI / 4);
    const sideGroup = new THREE.Group();
    sideGroup.rotation.y = sideAngle;

    const bumper = new THREE.Mesh(bumperGeo, bumperMat);
    bumper.position.set(0, 0.165, 1.01);
    bumper.rotation.x = -0.34;
    setShadowFlags(bumper, true);
    sideGroup.add(bumper);

    const bumperLip = new THREE.Mesh(bumperLipGeo, grilleMat);
    bumperLip.position.set(0, 0.242, 0.96);
    bumperLip.rotation.x = -0.22;
    setShadowFlags(bumperLip, true);
    sideGroup.add(bumperLip);

    if (k % 2 === 0) {
      // Cardinal faces: amber hazard warning accents flanking a cyan directional trim
      for (const sgn of [-1, 1]) {
        const haz = new THREE.Mesh(hazardBarGeo, amberMat);
        haz.position.set(sgn * 0.2, 0.308, 0.845);
        setShadowFlags(haz, false);
        sideGroup.add(haz);
      }
      const dirTrim = new THREE.Mesh(trimGlowGeo, emitterCyanMat);
      dirTrim.position.set(0, 0.308, 0.845);
      setShadowFlags(dirTrim, false);
      sideGroup.add(dirTrim);
    } else {
      // Diagonal faces: mint power conduit accents
      const conduit = new THREE.Mesh(trimGlowGeo, emitterMintMat);
      conduit.position.set(0, 0.308, 0.845);
      setShadowFlags(conduit, false);
      sideGroup.add(conduit);
    }

    rig.add(sideGroup);

    // 8 amber corner brackets straddling vertices
    const cornerAngle = Math.PI / 8 + k * (Math.PI / 4);
    const cornerGroup = new THREE.Group();
    cornerGroup.rotation.y = cornerAngle;

    const bracketBase = new THREE.Mesh(bracketBaseGeo, amberMat);
    bracketBase.position.set(0, 0.125, 1.02);
    bracketBase.rotation.x = -0.2;
    setShadowFlags(bracketBase, true);
    cornerGroup.add(bracketBase);

    const bracketCap = new THREE.Mesh(bracketCapGeo, amberMat);
    bracketCap.position.set(0, 0.265, 0.945);
    bracketCap.rotation.x = 0.28;
    setShadowFlags(bracketCap, true);
    cornerGroup.add(bracketCap);

    const bracketBolt = new THREE.Mesh(bracketBoltGeo, grilleMat);
    bracketBolt.position.set(0, 0.296, 0.945);
    bracketBolt.rotation.x = 0.28;
    setShadowFlags(bracketBolt, true);
    cornerGroup.add(bracketBolt);

    rig.add(cornerGroup);
  }

  // 3. Recessed pneumatic core-plate & glowing emitter grille
  const coreAssembly = new THREE.Group();
  rig.add(coreAssembly);

  const pistonSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.67, 0.68, 0.10, 8), grilleMat);
  pistonSkirt.position.y = 0.20;
  pistonSkirt.rotation.y = Math.PI / 8;
  setShadowFlags(pistonSkirt, true);
  coreAssembly.add(pistonSkirt);

  const emitterPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.036, 8), emitterMintMat);
  emitterPlate.position.y = 0.252;
  emitterPlate.rotation.y = Math.PI / 8;
  setShadowFlags(emitterPlate, false);
  coreAssembly.add(emitterPlate);

  // Inner spinning cyan focus ring
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.36, 8), emitterCyanMat);
  innerRing.position.y = 0.273;
  innerRing.rotation.set(-Math.PI / 2, 0, Math.PI / 8);
  setShadowFlags(innerRing, false);
  coreAssembly.add(innerRing);

  // Outer recessed cyan perimeter trim inside well
  const wellTrim = new THREE.Mesh(new THREE.RingGeometry(0.61, 0.655, 8), emitterCyanMat);
  wellTrim.position.y = 0.273;
  wellTrim.rotation.set(-Math.PI / 2, 0, Math.PI / 8);
  setShadowFlags(wellTrim, false);
  coreAssembly.add(wellTrim);

  // Radial dark grille vents / slats over the glowing core
  const slatGeo = new THREE.BoxGeometry(0.052, 0.024, 0.46);
  const baffleGeo = new THREE.BoxGeometry(0.36, 0.02, 0.044);
  for (let k = 0; k < 8; k++) {
    const a = k * (Math.PI / 4);
    const rib = new THREE.Mesh(slatGeo, grilleMat);
    rib.position.set(Math.sin(a) * 0.42, 0.28, Math.cos(a) * 0.42);
    rib.rotation.y = a;
    setShadowFlags(rib, true);
    coreAssembly.add(rib);

    const baffle = new THREE.Mesh(baffleGeo, grilleMat);
    baffle.position.set(Math.sin(a) * 0.44, 0.282, Math.cos(a) * 0.44);
    baffle.rotation.y = a;
    setShadowFlags(baffle, true);
    coreAssembly.add(baffle);
  }

  // Central octagonal emitter cap & cyan core lens
  const centerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 0.028, 8), grilleMat);
  centerCap.position.y = 0.284;
  centerCap.rotation.y = Math.PI / 8;
  setShadowFlags(centerCap, true);
  coreAssembly.add(centerCap);

  const centerLens = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.016, 8), emitterCyanMat);
  centerLens.position.y = 0.299;
  centerLens.rotation.y = Math.PI / 8;
  setShadowFlags(centerLens, false);
  coreAssembly.add(centerLens);

  // 4. Rising holographic octagonal pulse rings (3) & upward chevron streaks (2 tiers x 4)
  const ringFlatGeo = new THREE.RingGeometry(0.47, 0.58, 8);
  const ringBandGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.032, 8, 1, true);
  const rings = [];
  const ringMats = [];
  const ringBaseColors = [
    new THREE.Color(PALETTE.safeMint),
    new THREE.Color(PALETTE.clientCyan),
    new THREE.Color(PALETTE.safeMint),
  ];

  for (let i = 0; i < 3; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: ringBaseColors[i],
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rGroup = new THREE.Group();

    const flat = new THREE.Mesh(ringFlatGeo, rMat);
    flat.rotation.set(-Math.PI / 2, 0, Math.PI / 8);
    setShadowFlags(flat, false);
    rGroup.add(flat);

    const band = new THREE.Mesh(ringBandGeo, rMat);
    band.rotation.y = Math.PI / 8;
    setShadowFlags(band, false);
    rGroup.add(band);

    rig.add(rGroup);
    rings.push(rGroup);
    ringMats.push(rMat);
  }

  const chevronGeo = buildChevronGeometry();
  const chevronTiers = [];
  const chevronMats = [];
  for (let t = 0; t < 2; t++) {
    const cMat = new THREE.MeshBasicMaterial({
      color: t === 0 ? PALETTE.clientCyan : PALETTE.safeMint,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tierGroup = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2);
      const chev = new THREE.Mesh(chevronGeo, cMat);
      chev.position.set(Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62);
      chev.rotation.y = a;
      chev.rotation.x = -0.22;
      setShadowFlags(chev, false);
      tierGroup.add(chev);
    }
    rig.add(tierGroup);
    chevronTiers.push(tierGroup);
    chevronMats.push(cMat);
  }

  // Scratch colors & animation state (zero per-frame allocations)
  const colMint = new THREE.Color(PALETTE.safeMint);
  const colCyan = new THREE.Color(PALETTE.clientCyan);
  const colWhite = new THREE.Color(0xffffff);

  let pulse = 0;
  let prevTime = -1;
  let ringPhase = 0;
  let chevPhase = 0;

  group.userData.state = { triggered: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const s = group.userData.state || {};
    const trig = Math.max(0, Math.min(1, s.triggered || 0));

    const dt = (prevTime < 0 || time < prevTime || time - prevTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - prevTime));
    prevTime = time;

    // Smooth trigger envelope: instant peak capture, smooth decay (read-only on state)
    if (trig >= pulse) {
      pulse = trig;
    } else {
      pulse = trig + (pulse - trig) * Math.exp(-dt * 5.0);
      if (pulse < 0.001) pulse = 0;
    }

    // Smooth phase accumulators prevent time-multiplier jumps when pulse changes
    ringPhase = (ringPhase + dt * (0.72 + pulse * 2.15)) % 1000;
    chevPhase = (chevPhase + dt * (0.95 + pulse * 2.4)) % 1000;

    // Emitter grille core & inner focus ring flare
    const idleBreath = 0.5 + 0.5 * Math.sin(time * 4.2);
    emitterMintMat.emissiveIntensity = 1.45 + idleBreath * 0.35 + pulse * 3.1;
    emitterCyanMat.emissiveIntensity = 1.35 + idleBreath * 0.3 + pulse * 2.8;
    amberMat.emissiveIntensity = 0.32 + pulse * 0.65;

    emitterMintMat.emissive.copy(colMint).lerp(colCyan, 0.15 + pulse * 0.35);
    emitterCyanMat.emissive.copy(colCyan).lerp(colWhite, pulse * 0.45);

    // Pneumatic core-plate kick strictly within BOUNDS height (<= 0.35)
    coreAssembly.position.y = 0.041 * pulse;
    innerRing.rotation.z = Math.PI / 8 + time * 0.9 + pulse * 1.4;

    // 3 rising holographic octagonal pulse rings (up to ~1.22m visually)
    for (let i = 0; i < rings.length; i++) {
      const f = (ringPhase + i / rings.length) % 1;
      const env = Math.pow(Math.sin(f * Math.PI), 0.75);
      rings[i].position.y = 0.28 + f * 0.94;
      const sc = (0.96 - f * 0.24) + pulse * 0.24 * (1 - f * 0.45);
      rings[i].scale.set(sc, 1 + pulse * 0.6, sc);
      ringMats[i].opacity = env * (0.42 + pulse * 0.55);
      ringMats[i].color.copy(ringBaseColors[i]).lerp(colWhite, pulse * 0.45);
    }

    // 2 staggered tiers of upward holographic chevron streaks
    for (let t = 0; t < chevronTiers.length; t++) {
      const f = (chevPhase + t * 0.5) % 1;
      const env = Math.pow(Math.sin(f * Math.PI), 0.7);
      chevronTiers[t].position.y = 0.32 + f * 0.85;
      const sc = 1 + pulse * 0.16;
      chevronTiers[t].scale.set(sc, 1 + pulse * 0.55, sc);
      chevronMats[t].opacity = env * (0.36 + pulse * 0.58);
      chevronMats[t].color.copy(t === 0 ? colCyan : colMint).lerp(colWhite, pulse * 0.4);
    }
  };

  return group;
}
