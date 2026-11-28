import * as THREE from 'three';

const BOUNDS = [3.2, 5.2, 3.2]; // PIVOT: bottom_center

function hashSeed(seed) {
  if (seed === undefined || seed === null) return 133791;
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    let h = Math.imul(Math.floor(seed * 1000) ^ 0x9e3779b9, 0x85ebca6b);
    h ^= h >>> 13;
    return h >>> 0;
  }
  const str = String(seed);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds a tapered, optionally root-flared faceted limb geometry along a 3D spine.
 */
function buildLimbGeometry(points, radii, radialSegs, options = {}) {
  const {
    flareCount = 0,
    flareStrength = 0,
    flarePhase = 0,
    capStart = false,
    capEnd = true,
    jitter = 0.04,
    rng = Math.random,
  } = options;

  const ringCount = points.length;
  const ringVerts = [];

  const tangent = new THREE.Vector3();
  const prevT = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const upRef = new THREE.Vector3(0, 0, 1);
  const altRef = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < ringCount; i++) {
    const p = points[i];
    if (i === 0) {
      tangent.subVectors(points[1], p);
    } else if (i === ringCount - 1) {
      tangent.subVectors(p, points[i - 1]);
    } else {
      tangent.subVectors(points[i + 1], points[i - 1]);
    }
    if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
    tangent.normalize();

    if (i === 0) {
      const ref = Math.abs(tangent.dot(upRef)) > 0.92 ? altRef : upRef;
      normal.crossVectors(tangent, ref).normalize();
      binormal.crossVectors(tangent, normal).normalize();
    } else {
      q.setFromUnitVectors(prevT, tangent);
      normal.applyQuaternion(q).normalize();
      binormal.crossVectors(tangent, normal).normalize();
    }
    prevT.copy(tangent);

    const ring = [];
    const baseR = radii[i];
    const flareWeight = flareCount > 0 && i < 2 ? (i === 0 ? flareStrength : flareStrength * 0.42) : 0;

    for (let j = 0; j < radialSegs; j++) {
      const angle = (j / radialSegs) * Math.PI * 2;
      let r = baseR;
      if (flareWeight > 0) {
        const lobe = Math.max(0, Math.cos(angle * flareCount + flarePhase));
        r *= 1 + flareWeight * (0.25 + 0.75 * lobe * lobe);
      }
      if (jitter > 0 && i > 0 && i < ringCount - 1) {
        r *= 1 + (rng() - 0.5) * 2 * jitter;
      }

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const vx = p.x + (normal.x * cosA + binormal.x * sinA) * r;
      const vy = Math.max(0, p.y + (normal.y * cosA + binormal.y * sinA) * r);
      const vz = p.z + (normal.z * cosA + binormal.z * sinA) * r;
      ring.push(new THREE.Vector3(vx, vy, vz));
    }
    ringVerts.push(ring);
  }

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let i = 0; i < ringCount - 1; i++) {
    const r0 = ringVerts[i];
    const r1 = ringVerts[i + 1];
    for (let j = 0; j < radialSegs; j++) {
      const next = (j + 1) % radialSegs;
      const a = r0[j];
      const b = r0[next];
      const c = r1[next];
      const d = r1[j];
      pushTri(a, b, c);
      pushTri(a, c, d);
    }
  }

  if (capStart) {
    const center = points[0];
    const r0 = ringVerts[0];
    for (let j = 0; j < radialSegs; j++) {
      const next = (j + 1) % radialSegs;
      pushTri(center, r0[next], r0[j]);
    }
  }

  if (capEnd) {
    const center = points[ringCount - 1];
    const rLast = ringVerts[ringCount - 1];
    for (let j = 0; j < radialSegs; j++) {
      const next = (j + 1) % radialSegs;
      pushTri(center, rLast[j], rLast[next]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Merges multiple non-indexed BufferGeometries (position + normal only).
 */
function mergeNonIndexedGeometries(geos) {
  let totalFloats = 0;
  for (const g of geos) {
    totalFloats += g.getAttribute('position').array.length;
  }
  const positions = new Float32Array(totalFloats);
  let offset = 0;
  for (const g of geos) {
    const arr = g.getAttribute('position').array;
    positions.set(arr, offset);
    offset += arr.length;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.computeVertexNormals();
  return merged;
}

/**
 * Applies solid per-face vertex colors to a non-indexed BufferGeometry.
 */
function applyFacetColors(geo, colorFn) {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;

    const nx = (norm.getX(i) + norm.getX(i + 1) + norm.getX(i + 2)) / 3;
    const ny = (norm.getY(i) + norm.getY(i + 1) + norm.getY(i + 2)) / 3;
    const nz = (norm.getZ(i) + norm.getZ(i + 1) + norm.getZ(i + 2)) / 3;
    const len = Math.hypot(nx, ny, nz) || 1;

    colorFn(cx, cy, cz, nx / len, ny / len, nz / len, tmpColor);

    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = tmpColor.r;
      colors[idx + 1] = tmpColor.g;
      colors[idx + 2] = tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Creates a sculpted low-poly foliage puff geometry with solid per-face sunlit greens.
 */
function buildFoliageClusterGeometry(rx, ry, rz, detail, worldOffset, rotEuler, rng, palette) {
  const base = new THREE.IcosahedronGeometry(1, detail);
  const pos = base.getAttribute('position');

  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Gentle organic undulation before un-indexing so vertices stay welded
    const wave =
      1 +
      0.11 * Math.sin(x * 3.2 + p1) * Math.cos(z * 2.8 + p2) +
      0.07 * Math.cos(y * 3.6 + p3);
    x *= wave;
    y *= wave;
    z *= wave;

    // Plush low-poly canopy silhouette: gently flatten underside
    if (y < 0) y *= 0.72;

    pos.setXYZ(i, x * rx, y * ry, z * rz);
  }

  const geo = base.toNonIndexed();
  base.dispose();
  geo.computeVertexNormals();

  const rotQuat = new THREE.Quaternion().setFromEuler(rotEuler);
  const sunDir = new THREE.Vector3(0.42, 0.84, 0.34).normalize();
  const wNormal = new THREE.Vector3();
  const cDark = new THREE.Color(palette.shadow);
  const cMid = new THREE.Color(palette.mid);
  const cLight = new THREE.Color(palette.sun);
  const cTip = new THREE.Color(palette.tip);
  const cWarm = new THREE.Color();

  applyFacetColors(geo, (cx, cy, cz, nx, ny, nz, out) => {
    wNormal.set(nx, ny, nz).applyQuaternion(rotQuat).normalize();
    const wy = cy + worldOffset.y;
    const sunDot = wNormal.dot(sunDir) * 0.5 + 0.5; // 0..1
    const heightGlow = smoothstep(2.4, 4.9, wy);
    const facetJitter = (rng() - 0.5) * 0.14;
    const shade = clamp(sunDot * 0.72 + heightGlow * 0.34 + facetJitter, 0, 1);

    if (shade < 0.42) {
      out.copy(cDark).lerp(cMid, shade / 0.42);
    } else if (shade < 0.78) {
      out.copy(cMid).lerp(cLight, (shade - 0.42) / 0.36);
    } else {
      out.copy(cLight).lerp(cTip, (shade - 0.78) / 0.22);
    }

    // Subtle cool-to-warm depth tint across facets
    const warmShift = clamp((rng() - 0.5) * 0.08 + heightGlow * 0.06, -0.05, 0.08);
    if (warmShift > 0) {
      cWarm.setHex(0xb4e356);
      out.lerp(cWarm, warmShift);
    }
  });

  return geo;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const s = options.scale ?? 1;
  const rng = createRng(options.seed);

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set((w / BOUNDS[0]) * s, (h / BOUNDS[1]) * s, (d / BOUNDS[2]) * s);
  group.add(root);

  // Subtle seed-driven palette warmth variation
  const warmth = rng();
  const barkPalette = {
    deep: warmth > 0.5 ? 0x452915 : 0x4b2d18,
    mid: warmth > 0.5 ? 0x6e4625 : 0x674021,
    light: warmth > 0.5 ? 0x8f5e34 : 0x85552d,
    moss: 0x3b632d,
  };
  const leafPalette = {
    shadow: warmth > 0.5 ? 0x226633 : 0x256d38,
    mid: warmth > 0.5 ? 0x3e9b42 : 0x399445,
    sun: warmth > 0.5 ? 0x6fc241 : 0x64ba43,
    tip: warmth > 0.5 ? 0x91d84e : 0x85d14c,
  };

  const trunkMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
    flatShading: true,
  });

  // --- 1. SCULPTED TRUNK, ROOTS & FORKED BRANCHES ---
  const leanX = (rng() - 0.5) * 0.14;
  const leanZ = (rng() - 0.5) * 0.14;
  const baseYaw = rng() * Math.PI * 2;
  const rootLobes = rng() > 0.45 ? 5 : 4;

  const trunkSpine = [
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(leanX * 0.15, 0.45, leanZ * 0.15),
    new THREE.Vector3(leanX * 0.45, 1.05, leanZ * 0.45),
    new THREE.Vector3(leanX * 0.85, 1.68, leanZ * 0.85),
    new THREE.Vector3(leanX * 1.05, 2.25, leanZ * 1.05),
    new THREE.Vector3(leanX * 0.85 + (rng() - 0.5) * 0.08, 2.85, leanZ * 0.85 + (rng() - 0.5) * 0.08),
    new THREE.Vector3(leanX * 0.65, 3.45, leanZ * 0.65),
  ];
  const trunkRadii = [0.36, 0.27, 0.22, 0.19, 0.16, 0.11, 0.055];

  const woodGeos = [];
  woodGeos.push(
    buildLimbGeometry(trunkSpine, trunkRadii, 8, {
      flareCount: rootLobes,
      flareStrength: 0.48,
      flarePhase: baseYaw,
      capStart: false,
      capEnd: true,
      jitter: 0.045,
      rng,
    })
  );

  // Sculpted buttress root spurs gripping y = 0
  const spurCount = 4;
  for (let i = 0; i < spurCount; i++) {
    const angle = baseYaw + (i / spurCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const len = 0.50 + rng() * 0.14;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const spurSpine = [
      new THREE.Vector3(cosA * 0.18, 0.24 + rng() * 0.08, sinA * 0.18),
      new THREE.Vector3(cosA * (len * 0.62), 0.09, sinA * (len * 0.62)),
      new THREE.Vector3(cosA * len, 0.0, sinA * len),
    ];
    woodGeos.push(
      buildLimbGeometry(spurSpine, [0.14, 0.095, 0.035], 5, {
        capStart: false,
        capEnd: true,
        jitter: 0.03,
        rng,
      })
    );
  }

  // Primary forked branches radiating into the lower/outer foliage boughs
  const branchTips = [];
  const branchCount = 3;
  for (let i = 0; i < branchCount; i++) {
    const az = baseYaw + (i / branchCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const startY = 1.65 + (i % 2) * 0.24 + rng() * 0.22;
    const reach = 0.66 + rng() * 0.14;
    const tipY = 2.75 + rng() * 0.32;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);

    const originX = leanX * 0.85 + cosA * 0.06;
    const originZ = leanZ * 0.85 + sinA * 0.06;
    const midX = originX + cosA * (reach * 0.55);
    const midZ = originZ + sinA * (reach * 0.55);
    const tipX = originX + cosA * reach;
    const tipZ = originZ + sinA * reach;

    const branchSpine = [
      new THREE.Vector3(originX, startY, originZ),
      new THREE.Vector3(midX, startY + (tipY - startY) * 0.52, midZ),
      new THREE.Vector3(tipX, tipY, tipZ),
    ];
    woodGeos.push(
      buildLimbGeometry(branchSpine, [0.135, 0.095, 0.052], 6, {
        capStart: false,
        capEnd: true,
        jitter: 0.04,
        rng,
      })
    );
    branchTips.push({ x: tipX, y: tipY, z: tipZ, az });

    // Secondary twig fork on two of the primary branches
    if (i < 2) {
      const subAz = az + (i === 0 ? 0.62 : -0.62);
      const subReach = 0.28 + rng() * 0.08;
      const subSpine = [
        new THREE.Vector3(midX, startY + (tipY - startY) * 0.52, midZ),
        new THREE.Vector3(
          midX + Math.cos(subAz) * subReach,
          tipY + 0.14 + rng() * 0.14,
          midZ + Math.sin(subAz) * subReach
        ),
      ];
      woodGeos.push(
        buildLimbGeometry(subSpine, [0.068, 0.032], 5, {
          capStart: false,
          capEnd: true,
          jitter: 0.02,
          rng,
        })
      );
    }
  }

  // Upper crown fork branch
  const topAz = baseYaw + 0.9 + rng() * 0.6;
  const topReach = 0.42 + rng() * 0.12;
  const topTipX = leanX * 0.75 + Math.cos(topAz) * topReach;
  const topTipZ = leanZ * 0.75 + Math.sin(topAz) * topReach;
  const topTipY = 3.55 + rng() * 0.22;
  woodGeos.push(
    buildLimbGeometry(
      [
        new THREE.Vector3(leanX * 0.95, 2.55, leanZ * 0.95),
        new THREE.Vector3((leanX * 0.85 + topTipX) * 0.5, 3.1, (leanZ * 0.85 + topTipZ) * 0.5),
        new THREE.Vector3(topTipX, topTipY, topTipZ),
      ],
      [0.105, 0.072, 0.04],
      5,
      { capStart: false, capEnd: true, jitter: 0.03, rng }
    )
  );

  const trunkGeo = mergeNonIndexedGeometries(woodGeos);
  const sunDir = new THREE.Vector3(0.45, 0.82, 0.35).normalize();
  const cBarkDeep = new THREE.Color(barkPalette.deep);
  const cBarkMid = new THREE.Color(barkPalette.mid);
  const cBarkLight = new THREE.Color(barkPalette.light);
  const cMoss = new THREE.Color(barkPalette.moss);

  applyFacetColors(trunkGeo, (cx, cy, cz, nx, ny, nz, out) => {
    const sunDot = (nx * sunDir.x + ny * sunDir.y + nz * sunDir.z) * 0.5 + 0.5;
    const heightShade = smoothstep(0.0, 2.8, cy) * 0.22;
    const jitter = (rng() - 0.5) * 0.13;
    const t = clamp(sunDot * 0.78 + heightShade + jitter, 0, 1);

    if (t < 0.48) {
      out.copy(cBarkDeep).lerp(cBarkMid, t / 0.48);
    } else {
      out.copy(cBarkMid).lerp(cBarkLight, (t - 0.48) / 0.52);
    }

    // Subtle moss tint on upward-facing root crevices near the base
    if (cy < 0.32 && ny > 0.42 && rng() > 0.45) {
      out.lerp(cMoss, 0.35);
    }
  });

  const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  root.add(trunkMesh);

  // --- 2. LUSH LAYERED POLYHEDRAL FOLIAGE CLUSTERS ---
  const swayNodes = [];

  const addFoliageCluster = (parent, localPos, rx, ry, rz, detail, worldApproxPos, swayCfg) => {
    const holder = new THREE.Group();
    holder.position.copy(localPos);

    const rot = new THREE.Euler(
      (rng() - 0.5) * 0.32,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.32
    );
    holder.rotation.copy(rot);

    const geo = buildFoliageClusterGeometry(rx, ry, rz, detail, worldApproxPos, rot, rng, leafPalette);
    const mesh = new THREE.Mesh(geo, leafMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    holder.add(mesh);
    parent.add(holder);

    swayNodes.push({
      node: holder,
      baseRx: rot.x,
      baseRy: rot.y,
      baseRz: rot.z,
      phase: swayCfg.phase ?? rng() * Math.PI * 2,
      freqX: swayCfg.freqX ?? 1.25 + rng() * 0.55,
      freqZ: swayCfg.freqZ ?? 1.05 + rng() * 0.5,
      ampX: swayCfg.ampX ?? 0.032,
      ampZ: swayCfg.ampZ ?? 0.038,
    });
    return holder;
  };

  // Crown anchor (sways subtly as a whole canopy while individual clusters ripple)
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(leanX * 0.75, 2.8, leanZ * 0.75);
  root.add(canopyGroup);
  swayNodes.push({
    node: canopyGroup,
    baseRx: 0,
    baseRy: 0,
    baseRz: 0,
    phase: rng() * Math.PI * 2,
    freqX: 0.95,
    freqZ: 0.82,
    ampX: 0.016,
    ampZ: 0.02,
  });

  // Lower/outer bough clusters atop the primary forked branches
  for (let i = 0; i < branchTips.length; i++) {
    const tip = branchTips[i];
    const cosA = Math.cos(tip.az);
    const sinA = Math.sin(tip.az);

    // Main outer bough puff (kept safely inside [-1.46, 1.46] X/Z)
    const wx = clamp(tip.x + cosA * 0.08, -0.78, 0.78);
    const wz = clamp(tip.z + sinA * 0.08, -0.78, 0.78);
    const wy = tip.y + 0.16;
    const localPos = new THREE.Vector3(wx - canopyGroup.position.x, wy - canopyGroup.position.y, wz - canopyGroup.position.z);
    addFoliageCluster(
      canopyGroup,
      localPos,
      0.58 + rng() * 0.08,
      0.43 + rng() * 0.06,
      0.56 + rng() * 0.08,
      1,
      { x: wx, y: wy, z: wz },
      { ampX: 0.038, ampZ: 0.044 }
    );

    // Offset companion puff filling between branches
    const sideAz = tip.az + 0.52;
    const sx = clamp(tip.x * 0.8 + Math.cos(sideAz) * 0.34, -0.82, 0.82);
    const sz = clamp(tip.z * 0.8 + Math.sin(sideAz) * 0.34, -0.82, 0.82);
    const sy = tip.y + 0.36 + rng() * 0.14;
    addFoliageCluster(
      canopyGroup,
      new THREE.Vector3(sx - canopyGroup.position.x, sy - canopyGroup.position.y, sz - canopyGroup.position.z),
      0.46 + rng() * 0.07,
      0.36 + rng() * 0.05,
      0.46 + rng() * 0.07,
      1,
      { x: sx, y: sy, z: sz },
      { ampX: 0.035, ampZ: 0.04 }
    );
  }

  // Mid-crown lush puffs
  const midCount = 4;
  for (let i = 0; i < midCount; i++) {
    const az = baseYaw + 0.45 + (i / midCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const rDist = 0.34 + rng() * 0.22;
    const wx = leanX * 0.65 + Math.cos(az) * rDist;
    const wz = leanZ * 0.65 + Math.sin(az) * rDist;
    const wy = 3.58 + (i % 2) * 0.22 + rng() * 0.18;

    addFoliageCluster(
      canopyGroup,
      new THREE.Vector3(wx - canopyGroup.position.x, wy - canopyGroup.position.y, wz - canopyGroup.position.z),
      0.62 + rng() * 0.1,
      0.46 + rng() * 0.07,
      0.60 + rng() * 0.1,
      1,
      { x: wx, y: wy, z: wz },
      { ampX: 0.03, ampZ: 0.035 }
    );
  }

  // Upper sunlit crown core + peak dome (stays strictly <= 5.08 < 5.20)
  addFoliageCluster(
    canopyGroup,
    new THREE.Vector3(0, 4.18 - canopyGroup.position.y, 0),
    0.70 + rng() * 0.06,
    0.52 + rng() * 0.04,
    0.68 + rng() * 0.06,
    1,
    { x: canopyGroup.position.x, y: 4.18, z: canopyGroup.position.z },
    { ampX: 0.025, ampZ: 0.028 }
  );

  addFoliageCluster(
    canopyGroup,
    new THREE.Vector3((rng() - 0.5) * 0.18, 4.50 - canopyGroup.position.y, (rng() - 0.5) * 0.18),
    0.48 + rng() * 0.05,
    0.38 + rng() * 0.04,
    0.48 + rng() * 0.05,
    1,
    { x: canopyGroup.position.x, y: 4.50, z: canopyGroup.position.z },
    { ampX: 0.034, ampZ: 0.038 }
  );

  // Small crisp accent leaf tufts around mid/lower shoulders
  for (let i = 0; i < 3; i++) {
    const az = baseYaw + i * 2.1 + 0.8;
    const rDist = 0.64 + rng() * 0.16;
    const wx = Math.cos(az) * rDist;
    const wz = Math.sin(az) * rDist;
    const wy = 2.68 + rng() * 0.45;
    addFoliageCluster(
      canopyGroup,
      new THREE.Vector3(wx - canopyGroup.position.x, wy - canopyGroup.position.y, wz - canopyGroup.position.z),
      0.26 + rng() * 0.06,
      0.20 + rng() * 0.04,
      0.26 + rng() * 0.06,
      0,
      { x: wx, y: wy, z: wz },
      { freqX: 1.85 + rng() * 0.4, freqZ: 1.65 + rng() * 0.4, ampX: 0.055, ampZ: 0.06 }
    );
  }

  group.userData.state = {
    anim: 'sway',
    animTime: 0,
  };

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const gust = 0.85 + 0.15 * Math.sin(time * 0.45);
    for (let i = 0; i < swayNodes.length; i++) {
      const item = swayNodes[i];
      const tX = time * item.freqX + item.phase;
      const tZ = time * item.freqZ + item.phase * 1.17;
      item.node.rotation.x = item.baseRx + Math.sin(tX) * item.ampX * gust;
      item.node.rotation.z = item.baseRz + Math.cos(tZ) * item.ampZ * gust;
      item.node.rotation.y = item.baseRy + Math.sin(tX * 0.7) * item.ampX * 0.35;
    }
  };

  return group;
}
