import * as THREE from 'three';
import {
  PALETTE,
  createNeonEdgeMaterial,
  createHoloShaderMaterial,
} from '../materials.js';

const BOUNDS = [7.0, 9.5, 7.0]; // PIVOT: bottom_center

// Reusable scratch colors/numbers so update() allocates zero objects per frame
const COLOR_MAGENTA = new THREE.Color(PALETTE.serverMagenta);
const COLOR_CYAN = new THREE.Color(PALETTE.clientCyan);
const COLOR_MINT = new THREE.Color(PALETTE.safeMint);
const COLOR_AMBER = new THREE.Color(PALETTE.hazardAmber);
const COLOR_DARK = new THREE.Color(PALETTE.voidDark);

const damp = (cur, tgt, lambda, dt) => cur + (tgt - cur) * (1 - Math.exp(-lambda * dt));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

export function createAsset(options = {}) {
  const group = new THREE.Group();

  // Optional dimension / uniform scaling relative to BOUNDS (Contract §6)
  const uniformScale = options.scale ?? 1;
  const sx = ((options.width ?? BOUNDS[0]) / BOUNDS[0]) * uniformScale;
  const sy = ((options.height ?? BOUNDS[1]) / BOUNDS[1]) * uniformScale;
  const sz = ((options.depth ?? BOUNDS[2]) / BOUNDS[2]) * uniformScale;

  const scaleRoot = new THREE.Group();
  scaleRoot.scale.set(sx, sy, sz);
  group.add(scaleRoot);

  const bodyRoot = new THREE.Group();
  scaleRoot.add(bodyRoot);

  // Materials (fresh per createAsset call so level disposal never breaks shared state)
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x101520,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.15,
    roughness: 0.36,
    metalness: 0.78,
    flatShading: true,
  });

  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    roughness: 0.5,
    metalness: 0.65,
    flatShading: true,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x242c3b,
    roughness: 0.28,
    metalness: 0.88,
    flatShading: true,
  });

  const hazardMat = new THREE.MeshStandardMaterial({
    color: PALETTE.hazardAmber,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.45,
    roughness: 0.34,
    metalness: 0.6,
    flatShading: true,
  });

  const coreMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.2,
    roughness: 0.18,
    metalness: 0.25,
    flatShading: true,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.5,
    roughness: 0.15,
    metalness: 0.2,
    flatShading: true,
  });

  const ventGlowMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.3,
    flatShading: true,
  });

  const crimsonEdgeMat = createNeonEdgeMaterial(PALETTE.serverMagenta, 0.55);
  const amberEdgeMat = createNeonEdgeMaterial(PALETTE.hazardAmber, 0.5);

  const holoShieldMat = createHoloShaderMaterial(PALETTE.serverMagenta, {
    opacity: 0.48,
    scanDensity: 18.0,
    scanSpeed: 3.4,
    fresnelPower: 1.6,
  });

  const addMesh = (
    parent,
    geo,
    mat,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    solidShadow = true,
    edgeMat = null
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = solidShadow;
    mesh.receiveShadow = solidShadow;
    if (edgeMat) {
      const edges = new THREE.EdgesGeometry(geo, 24);
      const line = new THREE.LineSegments(edges, edgeMat);
      line.castShadow = false;
      line.receiveShadow = false;
      mesh.add(line);
    }
    parent.add(mesh);
    return mesh;
  };

  // Helper to build angled hazard chevron strips (#FFB800 over #0B0E14 backing)
  const addHazardChevronPanel = (parent, width, height, depth, stripes = 4, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const panel = new THREE.Group();
    panel.position.set(x, y, z);
    panel.rotation.set(rx, ry, rz);
    addMesh(panel, new THREE.BoxGeometry(width, height, depth), darkFrameMat, 0, 0, 0);
    const barGeo = new THREE.BoxGeometry(width * 0.14, height * 0.72, depth * 0.25);
    const span = width * 0.74;
    for (let i = 0; i < stripes; i++) {
      const u = stripes > 1 ? (i / (stripes - 1) - 0.5) * span : 0;
      addMesh(panel, barGeo, hazardMat, u, 0, depth * 0.45, 0, 0, 0.45, true);
    }
    parent.add(panel);
    return panel;
  };

  // =========================================================================
  // 1. PELVIS & 4 ARTICULATED SPIDER/MECH STABILIZER LEGS
  // =========================================================================
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.y = 2.35;
  bodyRoot.add(pelvisGroup);

  // Octagonal reactor pedestal & armored skirt
  addMesh(pelvisGroup, new THREE.CylinderGeometry(1.38, 1.56, 0.72, 8), armorMat, 0, 0, 0, 0, Math.PI / 8, 0, true, crimsonEdgeMat);
  addMesh(pelvisGroup, new THREE.CylinderGeometry(1.12, 1.36, 0.34, 8), darkFrameMat, 0, 0.48, 0, 0, Math.PI / 8, 0);
  addMesh(pelvisGroup, new THREE.CylinderGeometry(1.22, 0.78, 0.45, 8), darkFrameMat, 0, -0.48, 0, 0, Math.PI / 8, 0);
  addMesh(pelvisGroup, new THREE.CylinderGeometry(0.62, 0.45, 0.16, 8), ventGlowMat, 0, -0.72, 0, 0, 0, 0, false);

  // Front & back pelvic armor codpiece / stabilizer bumpers
  addMesh(pelvisGroup, new THREE.BoxGeometry(0.95, 0.65, 0.52), armorMat, 0, -0.05, 1.28, 0.22, 0, 0, true, crimsonEdgeMat);
  addMesh(pelvisGroup, new THREE.BoxGeometry(0.95, 0.58, 0.48), armorMat, 0, -0.05, -1.28, -0.2, 0, 0, true);
  addHazardChevronPanel(pelvisGroup, 0.76, 0.22, 0.08, 3, 0, 0.18, 1.53, 0.22, 0, 0);

  // 4 Stabilizer legs on diagonal corners (L1=1.32 thigh, L2=2.48 shin, hipY = pelvisY - 0.12)
  const LEG_L1 = 1.32;
  const LEG_L2 = 2.48;
  const HIP_R = 1.22;
  const HIP_OFFSET_Y = -0.12;
  const FOOT_HEIGHT = 0.22;

  const hipDrumGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.56, 8);
  const thighBeamGeo = new THREE.BoxGeometry(LEG_L1, 0.22, 0.16);
  const thighPlateGeo = new THREE.BoxGeometry(LEG_L1 * 0.88, 0.26, 0.54);
  const kneeDrumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.52, 8);
  const kneeCapGeo = new THREE.BoxGeometry(0.46, 0.56, 0.48);
  const pistonBarrelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.85, 6);
  const pistonRodGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6);
  const shinBeamGeo = new THREE.BoxGeometry(0.24, LEG_L2 * 0.96, 0.16);
  const shinGreaveGeo = new THREE.BoxGeometry(0.32, LEG_L2 * 0.72, 0.46);
  const footPadGeo = new THREE.CylinderGeometry(0.44, 0.54, FOOT_HEIGHT, 6);
  const clawGeo = new THREE.BoxGeometry(0.34, 0.14, 0.14);

  const legs = [];
  for (let i = 0; i < 4; i++) {
    const ang = i * (Math.PI * 0.5) + Math.PI * 0.25;
    const legRoot = new THREE.Group();
    legRoot.position.set(Math.cos(ang) * HIP_R, HIP_OFFSET_Y, Math.sin(ang) * HIP_R);
    legRoot.rotation.y = -ang; // +X points radially outward
    pelvisGroup.add(legRoot);

    // Armored hip drum & mount
    addMesh(legRoot, hipDrumGeo, steelMat, 0, 0, 0, Math.PI * 0.5, 0, 0, true);
    addMesh(legRoot, new THREE.BoxGeometry(0.55, 0.62, 0.62), armorMat, 0.05, 0.06, 0, 0, 0, 0, true, amberEdgeMat);

    // Thigh pivot (rotates around local Z)
    const thighPivot = new THREE.Group();
    legRoot.add(thighPivot);

    addMesh(thighPivot, thighBeamGeo, steelMat, LEG_L1 * 0.5, 0, 0.16);
    addMesh(thighPivot, thighBeamGeo, steelMat, LEG_L1 * 0.5, 0, -0.16);
    addMesh(thighPivot, thighPlateGeo, armorMat, LEG_L1 * 0.52, 0.14, 0, 0, 0, -0.06, true, crimsonEdgeMat);
    addMesh(thighPivot, pistonBarrelGeo, hazardMat, LEG_L1 * 0.45, -0.14, 0, 0, 0, Math.PI * 0.5);

    // Knee pivot at end of thigh (+X = LEG_L1)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(LEG_L1, 0, 0);
    thighPivot.add(kneePivot);

    addMesh(kneePivot, kneeDrumGeo, steelMat, 0, 0, 0, Math.PI * 0.5, 0, 0, true);
    addMesh(kneePivot, kneeCapGeo, armorMat, 0.16, 0.08, 0, 0, 0, -0.35, true, crimsonEdgeMat);
    // Knee hydraulic piston strut
    addMesh(kneePivot, pistonBarrelGeo, darkFrameMat, -0.22, -0.48, 0, 0, 0, 0.28);
    addMesh(kneePivot, pistonRodGeo, steelMat, -0.14, -0.82, 0, 0, 0, 0.18);

    // Shin extends along -Y inside kneePivot (length = LEG_L2)
    addMesh(kneePivot, shinBeamGeo, steelMat, 0, -LEG_L2 * 0.5, 0.13);
    addMesh(kneePivot, shinBeamGeo, steelMat, 0, -LEG_L2 * 0.5, -0.13);
    addMesh(kneePivot, shinGreaveGeo, armorMat, 0.14, -LEG_L2 * 0.46, 0, 0, 0, 0.04, true, crimsonEdgeMat);
    addMesh(kneePivot, new THREE.BoxGeometry(0.18, 0.35, 0.32), hazardMat, 0.24, -LEG_L2 * 0.24, 0);

    // Foot pivot at bottom of shin (-Y = -LEG_L2)
    const footPivot = new THREE.Group();
    footPivot.position.set(0, -LEG_L2, 0);
    kneePivot.add(footPivot);

    // Ankle joint & magnetic pad whose bottom sits at local y = -FOOT_HEIGHT
    addMesh(footPivot, new THREE.CylinderGeometry(0.22, 0.24, 0.22, 6), steelMat, 0, 0, 0, Math.PI * 0.5, 0, 0);
    addMesh(footPivot, footPadGeo, darkFrameMat, 0.04, -FOOT_HEIGHT * 0.5, 0, 0, 0, 0, true, amberEdgeMat);
    addMesh(footPivot, new THREE.CylinderGeometry(0.46, 0.48, 0.05, 6), ventGlowMat, 0.04, -FOOT_HEIGHT + 0.03, 0, 0, 0, 0, false);

    // 3 Heavy magnetic claws planted at ground level
    addMesh(footPivot, clawGeo, armorMat, 0.48, -FOOT_HEIGHT + 0.08, 0, 0, 0, -0.25);
    addMesh(footPivot, clawGeo, armorMat, 0.26, -FOOT_HEIGHT + 0.08, 0.36, 0, -0.65, -0.25);
    addMesh(footPivot, clawGeo, armorMat, 0.26, -FOOT_HEIGHT + 0.08, -0.36, 0, 0.65, -0.25);

    legs.push({ legRoot, thighPivot, kneePivot, footPivot });
  }

  // =========================================================================
  // 2. ROTATABLE UPPER WAR-TORSO (torsoPivot)
  // =========================================================================
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 3.15;
  bodyRoot.add(torsoPivot);

  // Geared waist turntable collar
  addMesh(torsoPivot, new THREE.CylinderGeometry(1.18, 1.05, 0.42, 8), steelMat, 0, 0.16, 0, 0, Math.PI / 8, 0);
  addMesh(torsoPivot, new THREE.CylinderGeometry(0.96, 1.12, 0.38, 8), darkFrameMat, 0, 0.52, 0, 0, Math.PI / 8, 0);

  // Main upper chest chassis core block
  addMesh(torsoPivot, new THREE.BoxGeometry(2.35, 1.85, 1.65), darkFrameMat, 0, 1.55, -0.15, 0, 0, 0, true);
  // Angled upper chest carapace & collarbone bridge
  addMesh(torsoPivot, new THREE.BoxGeometry(2.85, 0.62, 1.95), armorMat, 0, 2.38, 0.05, 0.1, 0, 0, true, crimsonEdgeMat);
  addMesh(torsoPivot, new THREE.BoxGeometry(1.65, 0.42, 0.55), armorMat, 0, 2.52, 0.85, 0.35, 0, 0, true);

  // Slatted layered chest ribcage revealing the exposed reactor core
  for (let side of [-1, 1]) {
    for (let r = 0; r < 4; r++) {
      const ry = 0.92 + r * 0.36;
      const rx = side * (0.86 + r * 0.07);
      const rz = 0.82 - r * 0.02;
      addMesh(
        torsoPivot,
        new THREE.BoxGeometry(0.76, 0.22, 0.42),
        armorMat,
        rx,
        ry,
        rz,
        0.16,
        side * -0.42,
        side * -0.12,
        true,
        crimsonEdgeMat
      );
    }
    // Side rib armor flanking plates
    addMesh(torsoPivot, new THREE.BoxGeometry(0.45, 1.65, 1.35), armorMat, side * 1.32, 1.55, -0.05, 0, 0, side * -0.1, true);
  }

  // Exposed multi-ring spinning #FF0055 reactor core
  const corePivot = new THREE.Group();
  corePivot.position.set(0, 1.55, 0.78);
  torsoPivot.add(corePivot);

  const coreCenter = addMesh(corePivot, new THREE.IcosahedronGeometry(0.48, 1), coreMat, 0, 0, 0, 0, 0, 0, false);
  const coreCageGeo = new THREE.OctahedronGeometry(0.64, 0);
  const coreCage = new THREE.LineSegments(new THREE.EdgesGeometry(coreCageGeo, 1), crimsonEdgeMat);
  coreCageGeo.dispose();
  coreCage.castShadow = false;
  coreCage.receiveShadow = false;
  corePivot.add(coreCage);

  const coreRing1 = addMesh(corePivot, new THREE.TorusGeometry(0.76, 0.055, 5, 14), coreMat, 0, 0, 0, 0, 0, 0, false);
  const coreRing2 = addMesh(corePivot, new THREE.TorusGeometry(0.92, 0.045, 5, 14), coreMat, 0, 0, 0, Math.PI * 0.25, 0.3, 0, false);
  const coreRing3 = addMesh(corePivot, new THREE.TorusGeometry(1.06, 0.04, 4, 12), visorMat, 0, 0, 0, -Math.PI * 0.25, -0.3, 0, false);

  // Glowing dorsal cooling spines (-Z)
  addMesh(torsoPivot, new THREE.BoxGeometry(0.75, 2.15, 0.45), armorMat, 0, 1.65, -1.12, -0.08, 0, 0, true);
  const dorsalSpines = [];
  for (let s = 0; s < 5; s++) {
    const syPos = 0.88 + s * 0.38;
    const fin = addMesh(
      torsoPivot,
      new THREE.BoxGeometry(0.24, 0.18, 0.65),
      armorMat,
      0,
      syPos,
      -1.42,
      -0.38,
      0,
      0,
      true
    );
    const glow = addMesh(fin, new THREE.BoxGeometry(0.14, 0.08, 0.56), ventGlowMat, 0, 0.06, -0.06, 0, 0, 0, false);
    dorsalSpines.push(glow);
  }

  // #FFB800 Hazard chevron trims on shoulders
  for (let side of [-1, 1]) {
    addMesh(torsoPivot, new THREE.BoxGeometry(0.92, 0.68, 1.52), armorMat, side * 1.68, 2.38, 0, 0, 0, side * -0.18, true, amberEdgeMat);
    addHazardChevronPanel(torsoPivot, 0.88, 0.28, 0.1, 4, side * 1.68, 2.42, 0.8, 0, side * -0.15, side * -0.18);
    addHazardChevronPanel(torsoPivot, 0.88, 0.28, 0.1, 4, side * 1.68, 2.42, -0.8, 0, Math.PI + side * 0.15, side * 0.18);
  }

  // Back thruster vents (hinged flaps that open on summon)
  const ventFlaps = [];
  for (let side of [-1, 1]) {
    // Inner glowing exhaust housing
    addMesh(torsoPivot, new THREE.BoxGeometry(0.68, 0.92, 0.32), darkFrameMat, side * 0.78, 1.85, -1.08, 0, side * 0.22, 0);
    addMesh(torsoPivot, new THREE.BoxGeometry(0.48, 0.72, 0.14), ventGlowMat, side * 0.78, 1.85, -1.24, 0, side * 0.22, 0, false);

    // Hinged armored outer vent cowl
    const ventPivot = new THREE.Group();
    ventPivot.position.set(side * 1.08, 1.85, -1.18);
    torsoPivot.add(ventPivot);
    addMesh(ventPivot, new THREE.BoxGeometry(0.72, 0.98, 0.22), armorMat, -side * 0.3, 0, -0.12, 0, side * 0.22, 0, true, crimsonEdgeMat);
    addMesh(ventPivot, new THREE.BoxGeometry(0.54, 0.12, 0.08), hazardMat, -side * 0.3, 0.3, -0.24, 0, side * 0.22, 0);
    addMesh(ventPivot, new THREE.BoxGeometry(0.54, 0.12, 0.08), hazardMat, -side * 0.3, -0.3, -0.24, 0, side * 0.22, 0);
    ventFlaps.push({ pivot: ventPivot, side });
  }

  // =========================================================================
  // 3. ANGULAR HORNED / CROWNED WAR-HEAD
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.85, 0.15);
  torsoPivot.add(headGroup);

  // Armored neck gimbal
  addMesh(headGroup, new THREE.CylinderGeometry(0.42, 0.54, 0.42, 8), steelMat, 0, 0.1, 0);
  // Angular cranium & armored brow overhang
  addMesh(headGroup, new THREE.CylinderGeometry(0.66, 0.52, 0.92, 6), armorMat, 0, 0.72, 0.04, 0, Math.PI / 6, 0, true, crimsonEdgeMat);
  addMesh(headGroup, new THREE.BoxGeometry(1.18, 0.32, 1.05), armorMat, 0, 1.04, 0.18, 0.18, 0, 0, true, crimsonEdgeMat);

  // Crowned central crest & swept-back twin war-horns (top ~ 2.05 above head -> world ~8.05 standing, well inside 9.5)
  addMesh(headGroup, new THREE.BoxGeometry(0.24, 0.78, 1.08), armorMat, 0, 1.48, -0.05, -0.28, 0, 0, true, amberEdgeMat);
  for (let side of [-1, 1]) {
    addMesh(
      headGroup,
      new THREE.ConeGeometry(0.2, 1.25, 4),
      armorMat,
      side * 0.64,
      1.56,
      -0.18,
      -0.48,
      0,
      side * -0.42,
      true,
      crimsonEdgeMat
    );
    addMesh(
      headGroup,
      new THREE.BoxGeometry(0.12, 0.52, 0.22),
      hazardMat,
      side * 0.48,
      1.26,
      0.16,
      -0.25,
      0,
      side * -0.35
    );
  }

  // Sharp menacing crimson visor slit
  const visorCenter = addMesh(headGroup, new THREE.BoxGeometry(0.92, 0.14, 0.22), visorMat, 0, 0.82, 0.56, 0, 0, 0, false);
  const visorL = addMesh(headGroup, new THREE.BoxGeometry(0.46, 0.13, 0.18), visorMat, -0.36, 0.85, 0.52, 0, -0.38, -0.14, false);
  const visorR = addMesh(headGroup, new THREE.BoxGeometry(0.46, 0.13, 0.18), visorMat, 0.36, 0.85, 0.52, 0, 0.38, 0.14, false);

  // Articulated mandible guards
  const mandibles = [];
  for (let side of [-1, 1]) {
    const mPivot = new THREE.Group();
    mPivot.position.set(side * 0.42, 0.45, 0.38);
    headGroup.add(mPivot);
    addMesh(mPivot, new THREE.BoxGeometry(0.32, 0.42, 0.58), armorMat, side * 0.08, -0.05, 0.18, 0.22, side * 0.28, 0, true, crimsonEdgeMat);
    addMesh(mPivot, new THREE.BoxGeometry(0.14, 0.22, 0.32), steelMat, side * 0.02, -0.14, 0.44, 0.35, side * 0.28, 0);
    mandibles.push({ pivot: mPivot, side });
  }

  // =========================================================================
  // 4. HUGE MULTI-JOINTED ARMS (Pauldrons, Elbow Cylinders, Dual Rails, Claws, Emitter Rings)
  // =========================================================================
  const makeArm = (side) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 2.25, 2.28, 0);
    torsoPivot.add(armPivot);

    // Shoulder joint drum
    addMesh(armPivot, new THREE.CylinderGeometry(0.45, 0.45, 0.65, 8), steelMat, 0, 0, 0, 0, 0, Math.PI * 0.5);

    // Heavy layered pauldron + hinged top flap (opens on summon)
    const pauldronBase = new THREE.Group();
    pauldronBase.position.set(side * 0.22, 0.22, 0);
    armPivot.add(pauldronBase);
    addMesh(pauldronBase, new THREE.BoxGeometry(1.18, 0.96, 1.48), armorMat, 0, 0, 0, 0, 0, side * -0.18, true, crimsonEdgeMat);
    addMesh(pauldronBase, new THREE.BoxGeometry(0.42, 0.82, 1.24), armorMat, side * 0.55, -0.22, 0, 0, 0, side * -0.35, true);
    addHazardChevronPanel(pauldronBase, 0.92, 0.24, 0.1, 3, 0, 0.12, 0.76, 0, 0, side * -0.18);

    const pauldronFlap = new THREE.Group();
    pauldronFlap.position.set(0, 0.48, 0);
    pauldronBase.add(pauldronFlap);
    addMesh(pauldronFlap, new THREE.BoxGeometry(1.12, 0.28, 1.38), armorMat, side * 0.1, 0.14, 0, 0, 0, side * -0.24, true, amberEdgeMat);
    addMesh(pauldronFlap, new THREE.BoxGeometry(0.68, 0.12, 0.95), ventGlowMat, side * 0.05, 0.02, 0, 0, 0, side * -0.24, false);

    // Upper arm bicep & piston
    addMesh(armPivot, new THREE.CylinderGeometry(0.32, 0.28, 1.18, 8), steelMat, side * 0.18, -0.68, 0);
    addMesh(armPivot, new THREE.BoxGeometry(0.56, 0.88, 0.66), armorMat, side * 0.24, -0.66, -0.06, 0, 0, 0, true);

    // Elbow cylinder & forearm pivot
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.2, -1.32, 0);
    armPivot.add(elbowPivot);

    addMesh(elbowPivot, new THREE.CylinderGeometry(0.36, 0.36, 0.72, 10), steelMat, 0, 0, 0, 0, 0, Math.PI * 0.5, true);
    addMesh(elbowPivot, new THREE.BoxGeometry(0.56, 0.44, 0.56), armorMat, 0, 0.08, -0.22, 0.2, 0, 0, true);

    // Massive forearm housing
    addMesh(elbowPivot, new THREE.BoxGeometry(0.76, 1.48, 0.88), armorMat, 0, -0.82, 0.14, -0.08, 0, 0, true, crimsonEdgeMat);
    addMesh(elbowPivot, new THREE.BoxGeometry(0.32, 1.25, 0.45), hazardMat, side * 0.32, -0.78, 0.12, -0.08, 0, 0);

    // Dual forearm plasma rail barrels along the front/bottom of forearm
    for (let bSide of [-1, 1]) {
      addMesh(elbowPivot, new THREE.BoxGeometry(0.18, 1.65, 0.22), steelMat, bSide * 0.22, -1.02, 0.62, -0.08, 0, 0, true);
      addMesh(elbowPivot, new THREE.BoxGeometry(0.12, 0.28, 0.26), darkFrameMat, bSide * 0.22, -1.78, 0.68, -0.08, 0, 0, true);
    }
    // Glowing plasma channel between twin rail barrels
    const plasmaChannel = addMesh(elbowPivot, new THREE.BoxGeometry(0.22, 1.48, 0.14), coreMat, 0, -1.0, 0.62, -0.08, 0, 0, false);

    // Orbiting crimson energy emitter rings around forearm muzzle
    const emitterGroup = new THREE.Group();
    emitterGroup.position.set(0, -1.55, 0.58);
    emitterGroup.rotation.x = Math.PI * 0.5 - 0.08;
    elbowPivot.add(emitterGroup);
    const emitterRing1 = addMesh(emitterGroup, new THREE.TorusGeometry(0.56, 0.048, 4, 12), coreMat, 0, 0, 0, 0, 0, 0, false);
    const emitterRing2 = addMesh(emitterGroup, new THREE.TorusGeometry(0.42, 0.04, 4, 10), visorMat, 0, 0, 0.22, 0, 0, 0, false);

    // Clawed gauntlet
    const gauntlet = new THREE.Group();
    gauntlet.position.set(0, -1.68, 0.18);
    elbowPivot.add(gauntlet);

    addMesh(gauntlet, new THREE.BoxGeometry(0.68, 0.42, 0.64), armorMat, 0, -0.14, 0, 0, 0, 0, true, crimsonEdgeMat);
    const claws = [];
    for (let c = -1; c <= 1; c++) {
      const cPivot = new THREE.Group();
      cPivot.position.set(c * 0.21, -0.34, 0.12);
      gauntlet.add(cPivot);
      addMesh(cPivot, new THREE.BoxGeometry(0.14, 0.42, 0.2), steelMat, 0, -0.18, 0.06, -0.25, 0, 0, true);
      claws.push(cPivot);
    }
    // Opposing thumb claw
    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(-side * 0.34, -0.24, -0.14);
    gauntlet.add(thumbPivot);
    addMesh(thumbPivot, new THREE.BoxGeometry(0.16, 0.36, 0.18), steelMat, 0, -0.14, -0.06, 0.35, 0, side * 0.25, true);

    return {
      armPivot,
      elbowPivot,
      pauldronFlap,
      emitterGroup,
      emitterRing1,
      emitterRing2,
      plasmaChannel,
      claws,
      thumbPivot,
    };
  };

  const armL = makeArm(-1);
  const armR = makeArm(1);

  // =========================================================================
  // 5. FOUR ORBITING HOLOGRAPHIC SHIELD PYLONS
  // =========================================================================
  const pylonOrbit = new THREE.Group();
  pylonOrbit.position.y = 5.15;
  bodyRoot.add(pylonOrbit);

  const pylons = [];
  for (let i = 0; i < 4; i++) {
    const pylonGroup = new THREE.Group();
    pylonOrbit.add(pylonGroup);

    // Dark obsidian core emitter + glowing trim (no shadow casting for floating holo gear)
    addMesh(pylonGroup, new THREE.OctahedronGeometry(0.28, 0), darkFrameMat, 0, 0, 0, 0, 0, 0, false, crimsonEdgeMat);
    addMesh(pylonGroup, new THREE.BoxGeometry(0.18, 0.72, 0.18), coreMat, 0, 0, 0, 0, 0, 0, false);

    // Translucent holographic hexagonal shield barrier (depthWrite: false via createHoloShaderMaterial)
    const shieldPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.04, 6), holoShieldMat);
    shieldPlate.rotation.x = Math.PI * 0.5;
    shieldPlate.position.z = 0.26;
    shieldPlate.castShadow = false;
    shieldPlate.receiveShadow = false;
    pylonGroup.add(shieldPlate);

    pylons.push({
      group: pylonGroup,
      shieldPlate,
      shatterTimer: 0,
      wasActive: true,
    });
  }

  // =========================================================================
  // PROCEDURAL ANIMATION STATE & SMOOTH POSE BLENDING (Contract §7 & §10)
  // =========================================================================
  let prevTime = -1;

  // Pose scalar channels (cur -> tgt, zero per-frame allocations)
  let curBodyY = 0;
  let curPelvisY = 2.35;
  let curFootR = 2.55;
  let curTorsoY = 3.15;
  let curTorsoYaw = 0;
  let curTorsoPitch = 0.04;
  let curTorsoRoll = 0;
  let curHeadPitch = 0;
  let curHeadYaw = 0;
  let curMandibleOpen = 0;

  let curArmLPitch = -0.18;
  let curArmLRoll = -0.2;
  let curElbowLPitch = -0.42;
  let curArmRPitch = -0.18;
  let curArmRRoll = 0.2;
  let curElbowRPitch = -0.42;

  let curClawSpread = 0.15;
  let curVentOpen = 0;
  let curPauldronFlare = 0;
  let curRingSpeed = 2.2;
  let curRingScale = 1.0;
  let curDeadBlend = 0;
  let coreSpinAngle = 0;
  let emitterSpinAngle = 0;

  // Two-bone analytic IK for the 4 stabilizer legs so magnetic feet stay planted on y = 0
  const applyLegIK = (pelvisY, footR, footLift = 0) => {
    const hipY = pelvisY + HIP_OFFSET_Y;
    const dx = footR - HIP_R;
    const dy = (FOOT_HEIGHT + footLift) - hipY;
    const maxReach = LEG_L1 + LEG_L2 - 0.03;
    const minReach = Math.abs(LEG_L2 - LEG_L1) + 0.05;
    const dist = Math.max(minReach, Math.min(maxReach, Math.hypot(dx, dy)));

    const baseAng = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (LEG_L1 * LEG_L1 + dist * dist - LEG_L2 * LEG_L2) / (2 * LEG_L1 * dist)));
    const angA = Math.acos(cosA);
    const thighWorldAng = baseAng + angA; // Knee-up spider configuration

    const cosK = Math.max(-1, Math.min(1, (LEG_L1 * LEG_L1 + LEG_L2 * LEG_L2 - dist * dist) / (2 * LEG_L1 * LEG_L2)));
    const interiorK = Math.acos(cosK);
    // Shin points along -Y when kneePivot.rotation.z == 0, so shin local angle relative to thigh (+X) is (-PI/2 + kneeRot)
    // World shin angle = thighWorldAng + (-PI + interiorK)
    const kneeLocalRot = -Math.PI * 0.5 + interiorK;
    const footLocalRot = -(thighWorldAng + kneeLocalRot);

    for (let i = 0; i < 4; i++) {
      const leg = legs[i];
      leg.thighPivot.rotation.z = thighWorldAng;
      leg.kneePivot.rotation.z = kneeLocalRot;
      leg.footPivot.rotation.z = footLocalRot;
    }
  };

  group.userData.state = { anim: 'idle', animTime: 0, hpRatio: 1, aimYaw: 0, charge: 0 };

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const s = group.userData.state || {};
    const dt =
      prevTime < 0 || time < prevTime || time - prevTime > 0.5
        ? 0.016
        : Math.max(0.001, Math.min(0.05, time - prevTime));
    prevTime = time;

    const rawAnim = s.anim || 'idle';
    const animTime = Math.max(0, s.animTime || 0);
    const hpRatio = clamp01(s.hpRatio ?? 1);
    const aimYaw = s.aimYaw || 0;
    const charge = clamp01(s.charge || 0);
    const glitch = desyncState.glitch || 0;

    // Unknown anim falls back to 'idle'
    const anim =
      rawAnim === 'rise' ||
      rawAnim === 'idle' ||
      rawAnim === 'cage' ||
      rawAnim === 'quadrant' ||
      rawAnim === 'laser' ||
      rawAnim === 'summon' ||
      rawAnim === 'hit' ||
      rawAnim === 'down' ||
      rawAnim === 'defeated'
        ? rawAnim
        : 'idle';

    const isDown = anim === 'down' || anim === 'defeated';
    const isDead = anim === 'defeated';

    // Default idle targets
    let tgtBodyY = 0;
    let tgtPelvisY = 2.35 + Math.sin(time * 2.0) * 0.05;
    let tgtFootR = 2.55;
    let tgtTorsoY = 3.15 + Math.sin(time * 2.0) * 0.06;
    let tgtTorsoYaw = aimYaw;
    let tgtTorsoPitch = 0.04 + Math.sin(time * 2.0) * 0.025;
    let tgtTorsoRoll = 0;
    let tgtHeadPitch = 0.05 + Math.sin(time * 1.4) * 0.03;
    let tgtHeadYaw = Math.sin(time * 0.8) * 0.06;
    let tgtMandibleOpen = 0.04 + 0.03 * Math.sin(time * 2.0);

    let tgtArmLPitch = -0.22 + Math.sin(time * 2.0) * 0.05;
    let tgtArmLRoll = -0.24 - Math.sin(time * 2.0) * 0.03;
    let tgtElbowLPitch = -0.48;
    let tgtArmRPitch = -0.22 - Math.sin(time * 2.0) * 0.05;
    let tgtArmRRoll = 0.24 + Math.sin(time * 2.0) * 0.03;
    let tgtElbowRPitch = -0.48;

    let tgtClawSpread = 0.16;
    let tgtVentOpen = 0;
    let tgtPauldronFlare = 0;
    let tgtRingSpeed = 2.2;
    let tgtRingScale = 1.0;
    let blendRate = 9.0;

    if (anim === 'rise') {
      const u = clamp01(animTime / 1.5);
      const emerge = smoothstep(u / 0.55);
      const stand = smoothstep((u - 0.3) / 0.7);
      const flare = Math.sin(clamp01((u - 0.55) / 0.45) * Math.PI);

      tgtBodyY = -2.2 * (1 - emerge);
      tgtPelvisY = 0.95 + 1.4 * stand;
      tgtFootR = 2.15 + 0.4 * stand;
      tgtTorsoY = 1.65 + 1.5 * stand;
      tgtTorsoYaw = aimYaw * stand;
      tgtTorsoPitch = 0.85 * (1 - stand) + 0.04 * stand;
      tgtHeadPitch = -0.45 * (1 - stand) + 0.05 * stand;
      tgtArmLPitch = 0.65 * (1 - stand) - 0.22 * stand;
      tgtArmRPitch = 0.65 * (1 - stand) - 0.22 * stand;
      tgtArmLRoll = -0.15 - 0.35 * flare - 0.09 * stand;
      tgtArmRRoll = 0.15 + 0.35 * flare + 0.09 * stand;
      tgtElbowLPitch = -1.25 * (1 - stand) - 0.48 * stand;
      tgtElbowRPitch = -1.25 * (1 - stand) - 0.48 * stand;
      tgtPauldronFlare = 0.45 * flare;
      tgtVentOpen = 0.35 * flare;
      tgtRingSpeed = 1.0 + 3.5 * stand;
      blendRate = 12.0;
    } else if (anim === 'cage') {
      const surge = 0.5 + 0.5 * Math.sin(time * 8.0);
      tgtPelvisY = 2.42;
      tgtTorsoY = 3.24;
      tgtTorsoPitch = -0.12;
      tgtHeadPitch = -0.14;
      tgtMandibleOpen = 0.26;
      tgtArmLPitch = -0.62;
      tgtArmRPitch = -0.62;
      tgtArmLRoll = -0.96 - 0.1 * surge;
      tgtArmRRoll = 0.96 + 0.1 * surge;
      tgtElbowLPitch = -0.58;
      tgtElbowRPitch = -0.58;
      tgtClawSpread = 0.45;
      tgtPauldronFlare = 0.28;
      tgtRingSpeed = 8.5 + charge * 6.0;
      tgtRingScale = 1.18 + 0.14 * surge;
      blendRate = 10.0;
    } else if (anim === 'quadrant') {
      // Wind-up rear back for charge < 0.78, then violent forward slam to 1.0
      if (charge < 0.78) {
        const w = smoothstep(charge / 0.78);
        tgtPelvisY = 2.35 + 0.18 * w;
        tgtTorsoY = 3.15 + 0.22 * w;
        tgtTorsoPitch = -0.46 * w;
        tgtHeadPitch = -0.25 * w;
        tgtMandibleOpen = 0.32 * w;
        tgtArmLPitch = -0.25 - 1.95 * w;
        tgtArmRPitch = -0.25 - 1.95 * w;
        tgtArmLRoll = -0.24 - 0.28 * w;
        tgtArmRRoll = 0.24 + 0.28 * w;
        tgtElbowLPitch = -0.48 + 0.12 * w;
        tgtElbowRPitch = -0.48 + 0.12 * w;
        tgtClawSpread = 0.38 * w;
        tgtPauldronFlare = 0.35 * w;
        tgtRingSpeed = 3.5 + 8.0 * w;
        tgtRingScale = 1.0 + 0.22 * w;
      } else {
        const slam = smoothstep((charge - 0.78) / 0.22);
        tgtPelvisY = 2.53 - 0.48 * slam;
        tgtFootR = 2.55 + 0.28 * slam;
        tgtTorsoY = 3.37 - 0.56 * slam;
        tgtTorsoPitch = -0.46 + 1.04 * slam;
        tgtHeadPitch = -0.1 * slam;
        tgtMandibleOpen = 0.35;
        tgtArmLPitch = -2.2 + 1.65 * slam;
        tgtArmRPitch = -2.2 + 1.65 * slam;
        tgtArmLRoll = -0.52 + 0.2 * slam;
        tgtArmRRoll = 0.52 - 0.2 * slam;
        tgtElbowLPitch = -0.36 + 0.18 * slam;
        tgtElbowRPitch = -0.36 + 0.18 * slam;
        tgtClawSpread = 0.45;
        tgtRingSpeed = 10.0;
        tgtRingScale = 1.25;
        blendRate = 22.0;
      }
    } else if (anim === 'laser') {
      const vib = Math.sin(time * 42.0) * 0.015;
      tgtPelvisY = 2.28;
      tgtFootR = 2.68;
      tgtTorsoY = 3.08;
      tgtTorsoPitch = 0.12 + vib;
      tgtHeadPitch = 0.06;
      tgtHeadYaw = 0;
      tgtMandibleOpen = 0.18;
      tgtArmLPitch = -1.44 + vib;
      tgtArmRPitch = -1.44 - vib;
      tgtArmLRoll = -0.14;
      tgtArmRRoll = 0.14;
      tgtElbowLPitch = -0.14;
      tgtElbowRPitch = -0.14;
      tgtClawSpread = 0.05;
      tgtRingSpeed = 12.0 + charge * 6.0;
      tgtRingScale = 1.28;
      blendRate = 12.0;
    } else if (anim === 'summon') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 6.0);
      tgtPelvisY = 2.45;
      tgtTorsoY = 3.28;
      tgtTorsoPitch = -0.18;
      tgtHeadPitch = -0.28;
      tgtMandibleOpen = 0.36 + 0.08 * pulse;
      tgtArmLPitch = 0.25;
      tgtArmRPitch = 0.25;
      tgtArmLRoll = -0.78;
      tgtArmRRoll = 0.78;
      tgtElbowLPitch = -0.92;
      tgtElbowRPitch = -0.92;
      tgtVentOpen = 0.85;
      tgtPauldronFlare = 0.62;
      tgtRingSpeed = 6.5;
      blendRate = 9.0;
    } else if (anim === 'hit') {
      const u = clamp01(animTime / 0.45);
      const recoil = Math.sin(u * Math.PI) * (1 - u * 0.35);
      const jitter = Math.sin(time * 55.0) * recoil;
      tgtPelvisY = 2.35 - 0.18 * recoil;
      tgtFootR = 2.55 + 0.2 * recoil;
      tgtTorsoY = 3.15 - 0.22 * recoil;
      tgtTorsoPitch = -0.45 * recoil;
      tgtTorsoRoll = 0.18 * recoil + jitter * 0.08;
      tgtHeadPitch = -0.35 * recoil;
      tgtMandibleOpen = 0.38 * recoil;
      tgtArmLPitch = -0.22 - 0.55 * recoil;
      tgtArmRPitch = -0.22 - 0.45 * recoil;
      tgtArmLRoll = -0.24 - 0.55 * recoil;
      tgtArmRRoll = 0.24 + 0.55 * recoil;
      tgtElbowLPitch = -0.85 * recoil - 0.2;
      tgtElbowRPitch = -0.85 * recoil - 0.2;
      tgtVentOpen = 0.3 * recoil;
      tgtPauldronFlare = 0.4 * recoil;
      blendRate = 24.0;
    } else if (anim === 'down') {
      // MUST HOLD FINAL COLLAPSED POSE: legs buckled out, head/core low (y ~ 1.8-2.5m), gauntlets pinned to floor
      tgtPelvisY = 1.05;
      tgtFootR = 3.32;
      tgtTorsoY = 1.48;
      tgtTorsoYaw = 0; // lock forward when down
      tgtTorsoPitch = 1.18;
      tgtTorsoRoll = 0.05;
      tgtHeadPitch = 0.18;
      tgtHeadYaw = 0;
      tgtMandibleOpen = 0.12;
      tgtArmLPitch = -0.42;
      tgtArmRPitch = -0.42;
      tgtArmLRoll = -0.36;
      tgtArmRRoll = 0.36;
      tgtElbowLPitch = -0.78;
      tgtElbowRPitch = -0.78;
      tgtClawSpread = 0.38;
      tgtRingSpeed = 0.4;
      tgtRingScale = 0.92;
      blendRate = 8.0;
    } else if (anim === 'defeated') {
      const spasm = animTime < 0.65 ? Math.sin(animTime * 44.0) * (1 - animTime / 0.65) : 0;
      tgtPelvisY = 0.96;
      tgtFootR = 3.38;
      tgtTorsoY = 1.38;
      tgtTorsoYaw = 0;
      tgtTorsoPitch = 1.24 + spasm * 0.12;
      tgtTorsoRoll = 0.12 + spasm * 0.08;
      tgtHeadPitch = 0.42;
      tgtHeadYaw = -0.14;
      tgtMandibleOpen = 0.24;
      tgtArmLPitch = -0.38;
      tgtArmRPitch = -0.38;
      tgtArmLRoll = -0.46;
      tgtArmRRoll = 0.46;
      tgtElbowLPitch = -0.72;
      tgtElbowRPitch = -0.72;
      tgtClawSpread = 0.42;
      tgtVentOpen = 0.25;
      tgtRingSpeed = 0;
      tgtRingScale = 0.85;
      blendRate = 7.0;
    }

    // Smooth pose blending
    curBodyY = damp(curBodyY, tgtBodyY, blendRate, dt);
    curPelvisY = damp(curPelvisY, tgtPelvisY, blendRate, dt);
    curFootR = damp(curFootR, tgtFootR, blendRate, dt);
    curTorsoY = damp(curTorsoY, tgtTorsoY, blendRate, dt);
    curTorsoYaw = damp(curTorsoYaw, tgtTorsoYaw, isDown ? 5.0 : 8.0, dt);
    curTorsoPitch = damp(curTorsoPitch, tgtTorsoPitch, blendRate, dt);
    curTorsoRoll = damp(curTorsoRoll, tgtTorsoRoll, blendRate, dt);
    curHeadPitch = damp(curHeadPitch, tgtHeadPitch, blendRate, dt);
    curHeadYaw = damp(curHeadYaw, tgtHeadYaw, blendRate, dt);
    curMandibleOpen = damp(curMandibleOpen, tgtMandibleOpen, blendRate, dt);

    curArmLPitch = damp(curArmLPitch, tgtArmLPitch, blendRate, dt);
    curArmLRoll = damp(curArmLRoll, tgtArmLRoll, blendRate, dt);
    curElbowLPitch = damp(curElbowLPitch, tgtElbowLPitch, blendRate, dt);
    curArmRPitch = damp(curArmRPitch, tgtArmRPitch, blendRate, dt);
    curArmRRoll = damp(curArmRRoll, tgtArmRRoll, blendRate, dt);
    curElbowRPitch = damp(curElbowRPitch, tgtElbowRPitch, blendRate, dt);

    curClawSpread = damp(curClawSpread, tgtClawSpread, blendRate, dt);
    curVentOpen = damp(curVentOpen, tgtVentOpen, 8.0, dt);
    curPauldronFlare = damp(curPauldronFlare, tgtPauldronFlare, 9.0, dt);
    curRingSpeed = damp(curRingSpeed, tgtRingSpeed, 6.0, dt);
    curRingScale = damp(curRingScale, tgtRingScale, 8.0, dt);
    curDeadBlend = damp(curDeadBlend, isDead ? 1 : 0, 5.0, dt);

    // Apply transforms to rig children (never mutate group.position/rotation/scale)
    const glitchJitter = glitch > 0.15 ? Math.sin(time * 73.0) * glitch * 0.04 : 0;
    bodyRoot.position.set(glitchJitter, curBodyY, 0);
    pelvisGroup.position.y = curPelvisY;
    applyLegIK(curPelvisY, curFootR, 0);

    torsoPivot.position.y = curTorsoY;
    torsoPivot.rotation.set(curTorsoPitch, curTorsoYaw, curTorsoRoll);

    headGroup.rotation.set(curHeadPitch, curHeadYaw, 0);
    for (let i = 0; i < 2; i++) {
      const m = mandibles[i];
      m.pivot.rotation.y = m.side * curMandibleOpen;
      m.pivot.rotation.x = curMandibleOpen * 0.45;
    }

    // Back thruster vents
    for (let i = 0; i < 2; i++) {
      const vf = ventFlaps[i];
      vf.pivot.rotation.y = vf.side * curVentOpen;
      vf.pivot.rotation.x = curVentOpen * 0.25;
    }

    // Arms, pauldrons, claws, and emitter rings
    armL.armPivot.rotation.set(curArmLPitch, 0, curArmLRoll);
    armL.elbowPivot.rotation.x = curElbowLPitch;
    armL.pauldronFlap.rotation.z = curPauldronFlare;

    armR.armPivot.rotation.set(curArmRPitch, 0, curArmRRoll);
    armR.elbowPivot.rotation.x = curElbowRPitch;
    armR.pauldronFlap.rotation.z = -curPauldronFlare;

    for (let c = 0; c < 3; c++) {
      armL.claws[c].rotation.x = -curClawSpread;
      armR.claws[c].rotation.x = -curClawSpread;
    }
    armL.thumbPivot.rotation.x = curClawSpread * 0.8;
    armR.thumbPivot.rotation.x = curClawSpread * 0.8;

    // Spin reactor core rings & forearm energy emitters
    coreSpinAngle = (coreSpinAngle + dt * (curRingSpeed + charge * 4.0)) % (Math.PI * 2);
    emitterSpinAngle = (emitterSpinAngle + dt * (curRingSpeed * 1.6 + charge * 6.0)) % (Math.PI * 2);

    coreCenter.rotation.y = coreSpinAngle * 0.8;
    coreCenter.rotation.x = coreSpinAngle * 0.5;
    coreCage.rotation.y = -coreSpinAngle * 0.6;
    coreRing1.rotation.z = coreSpinAngle * 1.4;
    coreRing1.rotation.x = Math.sin(coreSpinAngle) * 0.35;
    coreRing2.rotation.y = -coreSpinAngle * 1.8;
    coreRing2.rotation.z = coreSpinAngle * 0.9;
    coreRing3.rotation.x = coreSpinAngle * 1.3;
    coreRing3.rotation.y = coreSpinAngle * 1.1;

    armL.emitterGroup.scale.setScalar(curRingScale);
    armR.emitterGroup.scale.setScalar(curRingScale);
    armL.emitterRing1.rotation.z = emitterSpinAngle;
    armL.emitterRing2.rotation.z = -emitterSpinAngle * 1.4;
    armR.emitterRing1.rotation.z = -emitterSpinAngle;
    armR.emitterRing2.rotation.z = emitterSpinAngle * 1.4;

    // Emissive colors & intensities (crimson-magenta active, flickering weak when down, cyan-mint purge when defeated)
    if (isDead || curDeadBlend > 0.1) {
      if (anim === 'defeated' && animTime < 0.75) {
        // Cyan-mint purge flash
        const flashPhase = 0.5 + 0.5 * Math.sin(animTime * 28.0);
        const burst = Math.sin(clamp01(animTime / 0.75) * Math.PI);
        coreMat.color.copy(COLOR_CYAN).lerp(COLOR_MINT, flashPhase);
        coreMat.emissive.copy(coreMat.color);
        coreMat.emissiveIntensity = 1.6 + 3.4 * burst;
        visorMat.color.copy(coreMat.color);
        visorMat.emissive.copy(coreMat.color);
        visorMat.emissiveIntensity = 1.4 + 2.8 * burst;
        ventGlowMat.emissive.copy(COLOR_MINT);
        ventGlowMat.emissiveIntensity = 1.0 + 2.0 * burst;
      } else {
        // Power drained completely inert
        const drain = clamp01(1 - (animTime - 0.75) / 0.6);
        coreMat.color.copy(COLOR_MINT).lerp(COLOR_DARK, 1 - drain * 0.3);
        coreMat.emissive.copy(COLOR_MINT);
        coreMat.emissiveIntensity = 0.04 + 0.5 * drain;
        visorMat.color.copy(COLOR_DARK);
        visorMat.emissive.copy(COLOR_CYAN);
        visorMat.emissiveIntensity = 0.03 + 0.3 * drain;
        ventGlowMat.emissive.copy(COLOR_MINT);
        ventGlowMat.emissiveIntensity = 0.02;
      }
      hazardMat.emissiveIntensity = 0.06;
    } else {
      coreMat.color.copy(COLOR_MAGENTA);
      coreMat.emissive.copy(COLOR_MAGENTA);
      visorMat.color.copy(COLOR_MAGENTA);
      visorMat.emissive.copy(COLOR_MAGENTA);
      ventGlowMat.emissive.copy(COLOR_MAGENTA);

      if (anim === 'down') {
        // Weak flickering core while downed so player can sword-strike
        const flicker = 0.35 + 0.3 * Math.sin(time * 19.0) * Math.cos(time * 7.3);
        coreMat.emissiveIntensity = Math.max(0.15, flicker);
        visorMat.emissiveIntensity = Math.max(0.1, flicker * 0.8);
        ventGlowMat.emissiveIntensity = 0.2;
      } else if (anim === 'hit') {
        const spark = 0.5 + 0.5 * Math.sin(time * 62.0);
        coreMat.emissiveIntensity = 1.2 + 2.8 * spark;
        visorMat.emissiveIntensity = 1.0 + 3.0 * spark;
        ventGlowMat.emissiveIntensity = 1.2 + 1.5 * spark;
      } else if (anim === 'laser') {
        coreMat.emissiveIntensity = 2.6 + charge * 1.4;
        visorMat.emissiveIntensity = 3.8 + 0.7 * Math.sin(time * 24.0);
        ventGlowMat.emissiveIntensity = 2.0;
      } else if (anim === 'summon') {
        const ventPulse = 0.5 + 0.5 * Math.sin(time * 10.0);
        coreMat.emissiveIntensity = 2.2 + 0.8 * ventPulse;
        visorMat.emissiveIntensity = 2.6;
        ventGlowMat.emissiveIntensity = 2.8 + 1.4 * ventPulse;
      } else {
        const riseDim = anim === 'rise' ? smoothstep(animTime / 0.9) : 1.0;
        const glitchFlicker = glitch > 0.2 ? 0.3 * Math.sin(time * 48.0) : 0;
        coreMat.emissiveIntensity = (1.9 + charge * 2.0 + glitchFlicker) * riseDim;
        visorMat.emissiveIntensity = (2.3 + charge * 1.2 + glitchFlicker) * riseDim;
        ventGlowMat.emissiveIntensity = (1.3 + charge * 0.8) * riseDim;
      }
      hazardMat.emissiveIntensity = 0.45;
    }

    // 4 Orbiting holographic shield pylons stepping down with hpRatio
    // (> 0.75 = 4, > 0.5 = 3, > 0.25 = 2, > 0 = 1, <= 0 = 0)
    const activePylons =
      hpRatio > 0.75 ? 4 : hpRatio > 0.5 ? 3 : hpRatio > 0.25 ? 2 : hpRatio > 0 ? 1 : 0;

    holoShieldMat.uniforms.uTime.value = time;
    holoShieldMat.uniforms.uGlitch.value = anim === 'hit' ? 0.85 : glitch;
    holoShieldMat.uniforms.uColor.value.copy(isDead ? COLOR_CYAN : COLOR_MAGENTA);
    holoShieldMat.uniforms.uOpacity.value = isDown ? 0.0 : 0.48;

    pylonOrbit.position.y = curTorsoY + 1.85;
    for (let i = 0; i < 4; i++) {
      const p = pylons[i];
      const shouldBeActive = !isDown && i < activePylons;

      if (p.wasActive && !shouldBeActive && !isDown) {
        p.shatterTimer = 0.36;
      }
      p.wasActive = shouldBeActive;

      const orbitAng = time * 1.35 + i * (Math.PI * 0.5);
      const bob = Math.sin(time * 2.8 + i * 1.5) * 0.24;

      if (shouldBeActive) {
        p.shatterTimer = 0;
        p.group.visible = true;
        p.group.scale.setScalar(anim === 'rise' ? smoothstep((animTime - 0.5) / 0.8) : 1.0);
        p.group.position.set(Math.cos(orbitAng) * 2.85, bob, Math.sin(orbitAng) * 2.85);
        p.group.rotation.set(0, Math.atan2(Math.cos(orbitAng), Math.sin(orbitAng)), 0);
      } else if (p.shatterTimer > 0) {
        p.shatterTimer = Math.max(0, p.shatterTimer - dt);
        const k = 1 - p.shatterTimer / 0.36;
        p.group.visible = true;
        p.group.scale.setScalar(Math.max(0.01, 1 - k));
        p.group.position.set(
          Math.cos(orbitAng) * (2.85 + k * 0.85),
          bob + k * 0.6,
          Math.sin(orbitAng) * (2.85 + k * 0.85)
        );
        p.group.rotation.set(k * 3.5, orbitAng + k * 5.0, k * 2.2);
      } else {
        p.group.visible = false;
      }
    }
  };

  return group;
}
