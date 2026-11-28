import * as THREE from 'three';

const BOUNDS = [1.4, 3.0, 1.4]; // PIVOT: bottom_center

function createSeededRng(seedInput) {
  let s = 1337;
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    s = (Math.floor(seedInput * 2654435761) ^ 0x9e3779b9) >>> 0;
  } else if (typeof seedInput === 'string' && seedInput.length > 0) {
    s = 2166136261;
    for (let i = 0; i < seedInput.length; i++) {
      s ^= seedInput.charCodeAt(i);
      s = Math.imul(s, 16777619) >>> 0;
    }
  }
  if (s === 0) s = 0x6d2b79f5;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Generates a faceted ribbed tube along an ordered array of spine points.
 * Each ring alternates rib ridges (even j) and valleys (odd j) for a crisp saguaro silhouette.
 */
function appendRibbedTube(builder, spine, radii, ribCount, phaseOffset, baseHue, baseSat, rng, options = {}) {
  const segCount = spine.length;
  if (segCount < 2) return;

  const radialSteps = ribCount * 2;
  const valleyRatio = options.valleyRatio ?? 0.78;
  const heightNormStart = options.heightNormStart ?? 0;
  const heightNormEnd = options.heightNormEnd ?? 1;
  const capTop = options.capTop !== false;
  const capBottom = !!options.capBottom;

  const rings = new Array(segCount);
  const tangents = new Array(segCount);

  const tmpT = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const prevN = new THREE.Vector3();

  for (let i = 0; i < segCount; i++) {
    if (i === 0) {
      tmpT.subVectors(spine[1], spine[0]);
    } else if (i === segCount - 1) {
      tmpT.subVectors(spine[i], spine[i - 1]);
    } else {
      tmpT.subVectors(spine[i + 1], spine[i - 1]);
    }
    if (tmpT.lengthSq() < 1e-10) tmpT.set(0, 1, 0);
    tmpT.normalize();
    tangents[i] = tmpT.clone();

    if (i === 0) {
      if (Math.abs(tmpT.y) < 0.9) {
        tmpN.set(0, 1, 0).cross(tmpT).normalize();
      } else {
        tmpN.set(1, 0, 0).cross(tmpT).normalize();
      }
      prevN.copy(tmpN);
    } else {
      // Parallel transport normal smoothly along the curved spine
      const dot = prevN.dot(tmpT);
      tmpN.copy(prevN).addScaledVector(tmpT, -dot);
      if (tmpN.lengthSq() < 1e-8) {
        if (Math.abs(tmpT.y) < 0.9) {
          tmpN.set(0, 1, 0).cross(tmpT);
        } else {
          tmpN.set(1, 0, 0).cross(tmpT);
        }
      }
      tmpN.normalize();
      prevN.copy(tmpN);
    }

    // Right-handed frame where (N, B, T) matches (+X, +Z, +Y) for consistent outward winding
    tmpB.crossVectors(tmpN, tmpT).normalize();

    const r = radii[i];
    const ring = new Array(radialSteps);
    for (let j = 0; j < radialSteps; j++) {
      const angle = phaseOffset + (j / radialSteps) * Math.PI * 2;
      const isRidge = (j & 1) === 0;
      const rr = r * (isRidge ? 1.0 : valleyRatio);
      const ca = Math.cos(angle) * rr;
      const sa = Math.sin(angle) * rr;
      ring[j] = new THREE.Vector3(
        spine[i].x + tmpN.x * ca + tmpB.x * sa,
        spine[i].y + tmpN.y * ca + tmpB.y * sa,
        spine[i].z + tmpN.z * ca + tmpB.z * sa
      );
    }
    rings[i] = ring;
  }

  const col = new THREE.Color();
  const pushTri = (a, b, c, shadeBias) => {
    const h = baseHue + (rng() - 0.5) * 0.016;
    const s = clamp(baseSat + (rng() - 0.5) * 0.06, 0.18, 0.55);
    const l = clamp(0.37 + shadeBias + (rng() - 0.5) * 0.045, 0.2, 0.62);
    col.setHSL(h, s, l);
    builder.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    builder.colors.push(
      col.r, col.g, col.b,
      col.r, col.g, col.b,
      col.r, col.g, col.b
    );
  };

  for (let i = 0; i < segCount - 1; i++) {
    const tNorm = (i + 0.5) / (segCount - 1);
    const hNorm = heightNormStart + (heightNormEnd - heightNormStart) * tNorm;
    const heightShade = -0.055 + hNorm * 0.085;

    const ringA = rings[i];
    const ringB = rings[i + 1];
    for (let j = 0; j < radialSteps; j++) {
      const jNext = (j + 1) % radialSteps;
      const a = ringA[j];
      const b = ringA[jNext];
      const c = ringB[jNext];
      const d = ringB[j];

      // Alternate ridge flank vs valley flank shading so vertical ribs pop under flat shading
      const isLeftSlope = (j & 1) === 0;
      const ribShade = isLeftSlope ? 0.045 : -0.04;

      pushTri(a, d, c, heightShade + ribShade);
      pushTri(a, c, b, heightShade + ribShade * 0.7);
    }
  }

  if (capTop) {
    const topIdx = segCount - 1;
    const topRing = rings[topIdx];
    const crownCenter = spine[topIdx].clone().addScaledVector(tangents[topIdx], radii[topIdx] * 0.42);
    for (let j = 0; j < radialSteps; j++) {
      const jNext = (j + 1) % radialSteps;
      const ribShade = (j & 1) === 0 ? 0.05 : -0.025;
      pushTri(topRing[j], crownCenter, topRing[jNext], 0.04 + ribShade);
    }
  }

  if (capBottom) {
    const botRing = rings[0];
    const botCenter = spine[0];
    for (let j = 0; j < radialSteps; j++) {
      const jNext = (j + 1) % radialSteps;
      pushTri(botRing[j], botRing[jNext], botCenter, -0.08);
    }
  }
}

function buildGeometryFromArrays(positions, colors) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createDuskBlossom(radius, height, rng) {
  const positions = [];
  const colors = [];
  const col = new THREE.Color();

  const pushTri = (a, b, c, h, s, l) => {
    col.setHSL(h, s, clamp(l + (rng() - 0.5) * 0.04, 0.2, 0.88));
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  };

  // Small green sepal cup at base of flower
  const sepalCount = 6;
  const cupBaseR = radius * 0.34;
  const cupTopR = radius * 0.52;
  const cupH = height * 0.32;
  const cupBot = new THREE.Vector3(0, 0, 0);
  const cupRim = [];
  for (let i = 0; i < sepalCount; i++) {
    const ang = (i / sepalCount) * Math.PI * 2;
    cupRim.push(new THREE.Vector3(Math.cos(ang) * cupTopR, cupH, Math.sin(ang) * cupTopR));
  }
  for (let i = 0; i < sepalCount; i++) {
    const next = (i + 1) % sepalCount;
    const p0 = new THREE.Vector3(
      Math.cos((i / sepalCount) * Math.PI * 2) * cupBaseR,
      0,
      Math.sin((i / sepalCount) * Math.PI * 2) * cupBaseR
    );
    const p1 = new THREE.Vector3(
      Math.cos((next / sepalCount) * Math.PI * 2) * cupBaseR,
      0,
      Math.sin((next / sepalCount) * Math.PI * 2) * cupBaseR
    );
    pushTri(p0, cupRim[i], cupRim[next], 0.25, 0.35, 0.36);
    pushTri(p0, cupRim[next], p1, 0.25, 0.35, 0.32);
    pushTri(p0, p1, cupBot, 0.25, 0.35, 0.28);
  }

  // Faceted dusk petals (warm desert sunset coral-apricot outer ring + cream-gold inner ring)
  const addPetalRing = (count, angleOffset, innerR, outerR, baseY, tipY, hueBase, sat, light) => {
    for (let i = 0; i < count; i++) {
      const ang = angleOffset + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const halfWidth = (Math.PI / count) * 0.85;
      const leftA = ang - halfWidth;
      const rightA = ang + halfWidth;

      const baseC = new THREE.Vector3(Math.cos(ang) * innerR, baseY, Math.sin(ang) * innerR);
      const leftMid = new THREE.Vector3(
        Math.cos(leftA) * (innerR + outerR) * 0.55,
        baseY + (tipY - baseY) * 0.55,
        Math.sin(leftA) * (innerR + outerR) * 0.55
      );
      const rightMid = new THREE.Vector3(
        Math.cos(rightA) * (innerR + outerR) * 0.55,
        baseY + (tipY - baseY) * 0.55,
        Math.sin(rightA) * (innerR + outerR) * 0.55
      );
      const tip = new THREE.Vector3(
        Math.cos(ang) * outerR,
        tipY * (0.94 + rng() * 0.1),
        Math.sin(ang) * outerR
      );
      const ridge = new THREE.Vector3(
        Math.cos(ang) * (innerR + outerR) * 0.52,
        baseY + (tipY - baseY) * 0.45,
        Math.sin(ang) * (innerR + outerR) * 0.52
      );

      // Front/inner faces + back/outer faces so double-sided look works cleanly with single-sided culling
      pushTri(baseC, leftMid, ridge, hueBase, sat, light + 0.04);
      pushTri(baseC, ridge, rightMid, hueBase, sat, light + 0.02);
      pushTri(leftMid, tip, ridge, hueBase + 0.015, sat, light + 0.08);
      pushTri(ridge, tip, rightMid, hueBase + 0.015, sat, light + 0.06);

      pushTri(baseC, ridge, leftMid, hueBase - 0.01, sat, light - 0.04);
      pushTri(baseC, rightMid, ridge, hueBase - 0.01, sat, light - 0.05);
      pushTri(leftMid, ridge, tip, hueBase, sat, light);
      pushTri(ridge, rightMid, tip, hueBase, sat, light - 0.02);
    }
  };

  addPetalRing(6, 0, radius * 0.25, radius * 1.0, cupH * 0.85, height * 0.88, 0.045, 0.72, 0.63);
  addPetalRing(5, Math.PI / 5, radius * 0.15, radius * 0.68, cupH * 0.95, height * 0.96, 0.09, 0.78, 0.72);

  // Golden pollen dome in center
  const coreR = radius * 0.26;
  const coreBaseY = cupH * 0.92;
  const coreTopY = height * 0.78;
  const corePeak = new THREE.Vector3(0, coreTopY, 0);
  const coreSides = 5;
  for (let i = 0; i < coreSides; i++) {
    const a0 = (i / coreSides) * Math.PI * 2;
    const a1 = ((i + 1) / coreSides) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a0) * coreR, coreBaseY, Math.sin(a0) * coreR);
    const p1 = new THREE.Vector3(Math.cos(a1) * coreR, coreBaseY, Math.sin(a1) * coreR);
    pushTri(p0, corePeak, p1, 0.125, 0.88, 0.62);
  }

  const geo = buildGeometryFromArrays(positions, colors);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createBasePebbles(rBase, maxRadiusXZ, rng) {
  const positions = [];
  const colors = [];
  const col = new THREE.Color();

  const pebbleCount = 3 + Math.floor(rng() * 3);
  const baseGeo = new THREE.DodecahedronGeometry(1, 0);
  const nonIndexed = baseGeo.toNonIndexed();
  const posAttr = nonIndexed.getAttribute('position');
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();

  for (let p = 0; p < pebbleCount; p++) {
    const angle = (p / pebbleCount) * Math.PI * 2 + (rng() - 0.5) * 0.65;
    const dist = rBase * (0.95 + rng() * 0.4);
    const sx = rBase * (0.26 + rng() * 0.18);
    const sy = rBase * (0.14 + rng() * 0.11);
    const sz = rBase * (0.22 + rng() * 0.18);

    const cx = clamp(Math.cos(angle) * dist, -maxRadiusXZ + sx, maxRadiusXZ - sx);
    const cz = clamp(Math.sin(angle) * dist, -maxRadiusXZ + sz, maxRadiusXZ - sz);
    const rotY = rng() * Math.PI * 2;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);

    const hue = 0.08 + (rng() - 0.5) * 0.025;
    const sat = 0.25 + rng() * 0.12;
    const baseL = 0.42 + (rng() - 0.5) * 0.1;

    const transformVertex = (idx, out) => {
      const lx = posAttr.getX(idx) * sx;
      // Flatten underside and anchor at y = 0
      const rawY = posAttr.getY(idx);
      const ly = Math.max(0, (rawY + 0.55) * sy * 0.65);
      const lz = posAttr.getZ(idx) * sz;
      out.set(
        cx + lx * cosY - lz * sinY,
        ly,
        cz + lx * sinY + lz * cosY
      );
    };

    for (let i = 0; i < posAttr.count; i += 3) {
      transformVertex(i, vA);
      transformVertex(i + 1, vB);
      transformVertex(i + 2, vC);
      col.setHSL(hue, sat, clamp(baseL + (rng() - 0.5) * 0.06, 0.25, 0.65));
      positions.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
    }
  }

  baseGeo.dispose();
  nonIndexed.dispose();

  const geo = buildGeometryFromArrays(positions, colors);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createAsset(options = {}) {
  const rawScale = options.scale ?? 1;
  const scale = Number.isFinite(rawScale) ? Math.max(0.1, rawScale) : 1;
  const w = (options.width ?? BOUNDS[0]) * scale;
  const h = (options.height ?? BOUNDS[1]) * scale;
  const d = (options.depth ?? BOUNDS[2]) * scale;

  const rng = createSeededRng(options.seed ?? 42);
  const group = new THREE.Group();

  const minPlan = Math.min(w, d);
  const rBase = minPlan * 0.165;
  const hasBlossom = options.blossom !== undefined ? Boolean(options.blossom) : rng() < 0.72;
  const blossomH = hasBlossom ? clamp(h * 0.045, 0.06 * scale, 0.16 * scale) : 0;
  const blossomR = clamp(rBase * 0.52, 0.06 * scale, minPlan * 0.12);

  // Leave headroom for dome cap + optional blossom so total height fits inside h
  const capMargin = rBase * 0.42;
  const trunkTopY = Math.max(h * 0.55, h - blossomH - capMargin);

  // Sage / olive-green base palette for desert dusk
  const baseHue = 0.245 + rng() * 0.04;
  const baseSat = 0.28 + rng() * 0.10;
  const ribCount = 8;
  const yaw = rng() * Math.PI * 2;

  const builder = { positions: [], colors: [] };

  // 1. Main ribbed faceted vertical column with slight organic lean & waist swell
  const leanX = (rng() - 0.5) * minPlan * 0.05;
  const leanZ = (rng() - 0.5) * minPlan * 0.05;
  const trunkSegs = 9;
  const trunkSpine = [];
  const trunkRadii = [];
  const profileFactors = [1.06, 0.96, 1.0, 1.05, 1.04, 1.0, 0.94, 0.85, 0.68];

  for (let i = 0; i < trunkSegs; i++) {
    const t = i / (trunkSegs - 1);
    const sway = Math.sin(t * Math.PI * 0.85);
    trunkSpine.push(new THREE.Vector3(
      leanX * sway,
      t * trunkTopY,
      leanZ * sway
    ));
    trunkRadii.push(rBase * profileFactors[i]);
  }

  appendRibbedTube(builder, trunkSpine, trunkRadii, ribCount, yaw, baseHue, baseSat, rng, {
    valleyRatio: 0.77,
    heightNormStart: 0,
    heightNormEnd: 1,
    capTop: true,
    capBottom: true,
  });

  // 2. One or two asymmetrical bent arms
  const armCount = rng() < 0.74 ? 2 : 1;
  const baseArmAzimuth = yaw + (rng() - 0.5) * 0.6;
  const armRibs = 7;

  const armConfigs = [
    {
      azimuth: baseArmAzimuth,
      attachFrac: 0.34 + rng() * 0.11,
      tipFrac: 0.68 + rng() * 0.14,
      reachFrac: 0.66 + rng() * 0.22,
      armRadiusScale: 0.70 + rng() * 0.08,
    },
    {
      azimuth: baseArmAzimuth + Math.PI + (rng() - 0.5) * 0.7,
      attachFrac: 0.48 + rng() * 0.11,
      tipFrac: 0.77 + rng() * 0.13,
      reachFrac: 0.58 + rng() * 0.24,
      armRadiusScale: 0.64 + rng() * 0.08,
    },
  ];

  // Ensure asymmetrical heights when 2 arms are generated
  if (armCount === 2 && Math.abs(armConfigs[0].tipFrac - armConfigs[1].tipFrac) < 0.08) {
    armConfigs[1].tipFrac = clamp(armConfigs[0].tipFrac + 0.11, 0.72, 0.90);
  }

  for (let a = 0; a < armCount; a++) {
    const cfg = armConfigs[a];
    const armR = rBase * cfg.armRadiusScale;
    const armCapMargin = armR * 0.45;

    const dirX = Math.cos(cfg.azimuth);
    const dirZ = Math.sin(cfg.azimuth);

    // Clamp radial reach along (dirX, dirZ) so arm + outer radius stays strictly inside [w, d]
    const maxEllipseReach = 1 / Math.hypot(
      dirX / Math.max(0.05, w * 0.48 - armR),
      dirZ / Math.max(0.05, d * 0.48 - armR)
    );
    const trunkCenterAtAttach = new THREE.Vector3(
      leanX * Math.sin(cfg.attachFrac * Math.PI * 0.85),
      cfg.attachFrac * trunkTopY,
      leanZ * Math.sin(cfg.attachFrac * Math.PI * 0.85)
    );
    const centerShiftAlongDir = trunkCenterAtAttach.x * dirX + trunkCenterAtAttach.z * dirZ;
    const desiredReach = minPlan * 0.32 * cfg.reachFrac + rBase * 0.75;
    const reach = clamp(desiredReach, rBase * 1.15, Math.max(rBase * 1.15, maxEllipseReach - Math.max(0, centerShiftAlongDir)));

    const attachY = trunkCenterAtAttach.y;
    const tipY = clamp(cfg.tipFrac * h, attachY + armR * 2.4, h - armCapMargin - 0.02 * scale);
    const elbowDrop = armR * 0.25;
    const elbowY = attachY - elbowDrop * 0.3;

    // Smooth 8-point arm spine: tucked inside trunk -> horizontal exit -> curved elbow -> vertical rise
    const p0 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (rBase * 0.35),
      attachY,
      trunkCenterAtAttach.z + dirZ * (rBase * 0.35)
    );
    const p1 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (rBase * 0.9 + (reach - rBase * 0.9) * 0.35),
      attachY - elbowDrop * 0.5,
      trunkCenterAtAttach.z + dirZ * (rBase * 0.9 + (reach - rBase * 0.9) * 0.35)
    );
    const p2 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (rBase * 0.9 + (reach - rBase * 0.9) * 0.72),
      elbowY,
      trunkCenterAtAttach.z + dirZ * (rBase * 0.9 + (reach - rBase * 0.9) * 0.72)
    );
    const p3 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (reach * 0.96),
      attachY + (tipY - attachY) * 0.16,
      trunkCenterAtAttach.z + dirZ * (reach * 0.96)
    );
    const p4 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * reach,
      attachY + (tipY - attachY) * 0.38,
      trunkCenterAtAttach.z + dirZ * reach
    );
    const p5 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * reach,
      attachY + (tipY - attachY) * 0.65,
      trunkCenterAtAttach.z + dirZ * reach
    );
    const p6 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (reach * 0.99),
      attachY + (tipY - attachY) * 0.88,
      trunkCenterAtAttach.z + dirZ * (reach * 0.99)
    );
    const p7 = new THREE.Vector3(
      trunkCenterAtAttach.x + dirX * (reach * 0.98),
      tipY,
      trunkCenterAtAttach.z + dirZ * (reach * 0.98)
    );

    const armSpine = [p0, p1, p2, p3, p4, p5, p6, p7];
    const armRadii = [
      armR * 0.82,
      armR * 0.92,
      armR * 0.98,
      armR * 1.0,
      armR * 0.98,
      armR * 0.95,
      armR * 0.86,
      armR * 0.68,
    ];

    appendRibbedTube(builder, armSpine, armRadii, armRibs, cfg.azimuth, baseHue + 0.005, baseSat, rng, {
      valleyRatio: 0.79,
      heightNormStart: cfg.attachFrac,
      heightNormEnd: cfg.tipFrac,
      capTop: true,
      capBottom: false,
    });
  }

  // Final safety bounds clamp on cactus vertices so extreme options never exceed [w, h, d]
  const halfW = w * 0.495;
  const halfD = d * 0.495;
  for (let i = 0; i < builder.positions.length; i += 3) {
    builder.positions[i] = clamp(builder.positions[i], -halfW, halfW);
    builder.positions[i + 1] = clamp(builder.positions[i + 1], 0, h - blossomH);
    builder.positions[i + 2] = clamp(builder.positions[i + 2], -halfD, halfD);
  }

  const cactusGeo = buildGeometryFromArrays(builder.positions, builder.colors);
  const cactusMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.03,
    flatShading: true,
  });
  const cactusMesh = new THREE.Mesh(cactusGeo, cactusMat);
  cactusMesh.castShadow = true;
  cactusMesh.receiveShadow = true;
  group.add(cactusMesh);

  // 3. Subtle low-poly desert pebbles anchored around y = 0
  const pebbles = createBasePebbles(rBase, Math.min(halfW, halfD), rng);
  group.add(pebbles);

  // 4. Optional tiny dusk blossom on crown
  if (hasBlossom) {
    const crownTop = trunkSpine[trunkSpine.length - 1];
    const blossom = createDuskBlossom(blossomR, blossomH, rng);
    blossom.position.set(
      crownTop.x + (rng() - 0.5) * rBase * 0.16,
      Math.min(h - blossomH, crownTop.y + trunkRadii[trunkRadii.length - 1] * 0.36),
      crownTop.z + (rng() - 0.5) * rBase * 0.16
    );
    blossom.rotation.y = rng() * Math.PI * 2;
    group.add(blossom);
  }

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };

  return group;
}
