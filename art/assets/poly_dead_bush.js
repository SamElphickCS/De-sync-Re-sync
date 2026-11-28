import * as THREE from 'three';

const BOUNDS = [1.4, 1.1, 1.4]; // PIVOT: bottom_center

// Sun-bleached tan & dark warm brown driftwood palette (Contract §9 natural desert biome)
const COL_ROOT_DARK = new THREE.Color(0x462e1e);
const COL_BARK_DARK = new THREE.Color(0x5e3f2a);
const COL_WOOD_MID = new THREE.Color(0x876240);
const COL_TAN_WARM = new THREE.Color(0xb89468);
const COL_BLEACHED = new THREE.Color(0xd6bc93);

function createRng(seed) {
  let s = (seed >>> 0) || 0x4d3a92f1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input) {
  if (typeof input === 'number' && Number.isFinite(input)) return (input * 2654435761) >>> 0;
  const str = String(input ?? 'poly_dead_bush');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Appends a gnarled low-poly tapered branch tube along a 3D spine into flat triangle lists.
 */
function appendGnarledLimb(positions, colors, spine, radii, radialSegs, rng, hRef, maxRx, maxRz, pivotOffset, isRoot = false) {
  const ringCount = spine.length;
  if (ringCount < 2) return;

  const minY = isRoot ? 0.0 : hRef * 0.025;
  const rings = [];
  const prevDir = new THREE.Vector3();
  const curDir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  for (let i = 0; i < ringCount; i++) {
    if (i === 0) {
      curDir.subVectors(spine[1], spine[0]).normalize();
    } else if (i === ringCount - 1) {
      curDir.subVectors(spine[i], spine[i - 1]).normalize();
    } else {
      prevDir.subVectors(spine[i], spine[i - 1]).normalize();
      curDir.subVectors(spine[i + 1], spine[i]).normalize();
      curDir.add(prevDir).normalize();
    }
    if (curDir.lengthSq() < 1e-6) curDir.set(0, 1, 0);
    tangent.copy(curDir);

    const refAxis = Math.abs(tangent.dot(up)) > 0.92 ? altUp : up;
    normal.crossVectors(tangent, refAxis).normalize();
    binormal.crossVectors(tangent, normal).normalize();

    const r = radii[i];
    const twist = i * 0.34 + (rng() - 0.5) * 0.25;
    const ring = [];
    for (let j = 0; j < radialSegs; j++) {
      const angle = (j / radialSegs) * Math.PI * 2 + twist;
      const gnarl = 1.0 + (rng() - 0.5) * 0.24;
      const cr = r * gnarl;
      const ca = Math.cos(angle) * cr;
      const sa = Math.sin(angle) * cr;

      let vx = spine[i].x + normal.x * ca + binormal.x * sa;
      let vy = spine[i].y + normal.y * ca + binormal.y * sa;
      let vz = spine[i].z + normal.z * ca + binormal.z * sa;

      // Clamp world-space coordinates within safe inner BOUNDS margin
      const wx = clamp(vx + pivotOffset.x, -maxRx, maxRx);
      const wy = clamp(vy + pivotOffset.y, minY, hRef);
      const wz = clamp(vz + pivotOffset.z, -maxRz, maxRz);

      ring.push([wx - pivotOffset.x, wy - pivotOffset.y, wz - pivotOffset.z]);
    }
    rings.push(ring);
  }

  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const triCol = new THREE.Color();

  const pushTri = (a, b, c, tipBoost = 0) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);

    tmpA.set(a[0], a[1], a[2]);
    tmpB.set(b[0], b[1], b[2]);
    tmpC.set(c[0], c[1], c[2]);
    e1.subVectors(tmpB, tmpA);
    e2.subVectors(tmpC, tmpA);
    faceN.crossVectors(e1, e2).normalize();

    const worldY = (a[1] + b[1] + c[1]) / 3 + pivotOffset.y;
    const worldX = (a[0] + b[0] + c[0]) / 3 + pivotOffset.x;
    const worldZ = (a[2] + b[2] + c[2]) / 3 + pivotOffset.z;
    const heightT = clamp(worldY / Math.max(0.05, hRef), 0, 1);
    const radialT = clamp(Math.hypot(worldX / Math.max(0.05, maxRx), worldZ / Math.max(0.05, maxRz)), 0, 1);
    const sunFacing = clamp(faceN.y * 0.55 + 0.45, 0, 1);

    // Blend from dark warm root brown -> mid weathered wood -> sun-bleached tan
    const bleachT = isRoot
      ? clamp(heightT * 0.4 + sunFacing * 0.28 - 0.1, 0, 0.45)
      : clamp(heightT * 0.52 + sunFacing * 0.34 + radialT * 0.18 + tipBoost * 0.22 - 0.08, 0, 1);

    if (bleachT < 0.28) {
      triCol.copy(COL_ROOT_DARK).lerp(COL_BARK_DARK, bleachT / 0.28);
    } else if (bleachT < 0.58) {
      triCol.copy(COL_BARK_DARK).lerp(COL_WOOD_MID, (bleachT - 0.28) / 0.30);
    } else if (bleachT < 0.82) {
      triCol.copy(COL_WOOD_MID).lerp(COL_TAN_WARM, (bleachT - 0.58) / 0.24);
    } else {
      triCol.copy(COL_TAN_WARM).lerp(COL_BLEACHED, (bleachT - 0.82) / 0.18);
    }

    // Natural per-facet tonal jitter
    const jitter = (rng() - 0.5) * 0.09;
    const rCol = clamp(triCol.r + jitter, 0, 1);
    const gCol = clamp(triCol.g + jitter * 0.88, 0, 1);
    const bCol = clamp(triCol.b + jitter * 0.72, 0, 1);

    for (let k = 0; k < 3; k++) {
      colors.push(rCol, gCol, bCol);
    }
  };

  for (let i = 0; i < ringCount - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const tipBoost = i === ringCount - 2 ? 0.5 : 0;
    for (let j = 0; j < radialSegs; j++) {
      const jNext = (j + 1) % radialSegs;
      pushTri(r0[j], r1[j], r1[jNext], tipBoost);
      pushTri(r0[j], r1[jNext], r0[jNext], tipBoost);
    }
  }

  // Base cap
  const baseCenter = [
    clamp(spine[0].x + pivotOffset.x, -maxRx, maxRx) - pivotOffset.x,
    clamp(spine[0].y + pivotOffset.y, minY, hRef) - pivotOffset.y,
    clamp(spine[0].z + pivotOffset.z, -maxRz, maxRz) - pivotOffset.z,
  ];
  const firstRing = rings[0];
  for (let j = 0; j < radialSegs; j++) {
    const jNext = (j + 1) % radialSegs;
    pushTri(baseCenter, firstRing[jNext], firstRing[j], 0);
  }

  // Snapped / pointed driftwood tip cap
  const lastIdx = ringCount - 1;
  const lastPoint = spine[lastIdx];
  const prevPoint = spine[lastIdx - 1];
  const tipDir = new THREE.Vector3().subVectors(lastPoint, prevPoint).normalize();
  const tipLen = radii[lastIdx] * (1.2 + rng() * 1.4);
  const tipApex = [
    clamp(lastPoint.x + tipDir.x * tipLen + pivotOffset.x, -maxRx, maxRx) - pivotOffset.x,
    clamp(lastPoint.y + tipDir.y * tipLen + pivotOffset.y, minY, hRef) - pivotOffset.y,
    clamp(lastPoint.z + tipDir.z * tipLen + pivotOffset.z, -maxRz, maxRz) - pivotOffset.z,
  ];
  const lastRing = rings[lastIdx];
  for (let j = 0; j < radialSegs; j++) {
    const jNext = (j + 1) % radialSegs;
    pushTri(lastRing[j], tipApex, lastRing[jNext], 0.85);
  }
}

function buildGeometryFromArrays(positions, colors) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Recursively grows a gnarled driftwood branch cluster in cluster-local coordinates.
 */
function growBranchCluster(positions, colors, origin, dir, length, radius, depth, rng, hRef, maxRx, maxRz, pivotOffset) {
  const segCount = depth === 0 ? 4 : depth === 1 ? 3 : 2;
  const spine = [origin.clone()];
  const radii = [radius];

  const curPos = origin.clone();
  const curDir = dir.clone().normalize();
  const bendAxis = new THREE.Vector3((rng() - 0.5), (rng() - 0.5) * 0.4, (rng() - 0.5)).normalize();
  if (bendAxis.lengthSq() < 1e-4) bendAxis.set(1, 0, 0);

  for (let s = 1; s <= segCount; s++) {
    const t = s / segCount;
    const stepLen = (length / segCount) * (0.85 + rng() * 0.3);

    // Gnarled desert wood kink & upward curl near tips
    curDir.applyAxisAngle(bendAxis, (rng() - 0.42) * 0.46);
    curDir.y += 0.09 + rng() * 0.14;
    curDir.x += (rng() - 0.5) * 0.24;
    curDir.z += (rng() - 0.5) * 0.24;
    curDir.normalize();

    curPos.addScaledVector(curDir, stepLen);
    spine.push(curPos.clone());
    radii.push(radius * (1 - t * 0.68));
  }

  const radialSegs = depth === 0 ? 5 : 4;
  appendGnarledLimb(positions, colors, spine, radii, radialSegs, rng, hRef, maxRx, maxRz, pivotOffset, false);

  if (depth >= 2) return;

  // Fork 2-3 radiating dry sub-branches along upper segments
  const forkCount = depth === 0 ? 3 : 2;
  for (let f = 0; f < forkCount; f++) {
    const segIdx = Math.max(1, Math.min(segCount - 1, Math.floor(1 + (f / forkCount) * (segCount - 1))));
    const forkOrigin = spine[segIdx];
    const forkDir = curDir.clone();

    const yaw = (f % 2 === 0 ? 1 : -1) * (0.48 + rng() * 0.65) + (rng() - 0.5) * 0.35;
    forkDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    forkDir.y = clamp(forkDir.y + 0.14 + (rng() - 0.3) * 0.32, -0.08, 0.92);
    forkDir.normalize();

    const childLen = length * (0.56 + rng() * 0.22);
    const childRad = radii[segIdx] * 0.72;
    growBranchCluster(
      positions,
      colors,
      forkOrigin,
      forkDir,
      childLen,
      childRad,
      depth + 1,
      rng,
      hRef,
      maxRx,
      maxRz,
      pivotOffset
    );
  }

  // Add an extra sharp dry spur twig off primary limb
  if (depth === 0 && spine.length >= 3) {
    const spurOrigin = spine[1];
    const spurDir = curDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (rng() > 0.5 ? 1 : -1) * 1.15);
    spurDir.y = clamp(spurDir.y + 0.25, 0.1, 0.9);
    spurDir.normalize();
    growBranchCluster(
      positions,
      colors,
      spurOrigin,
      spurDir,
      length * 0.42,
      radii[1] * 0.62,
      2,
      rng,
      hRef,
      maxRx,
      maxRz,
      pivotOffset
    );
  }
}

export function createAsset(options = {}) {
  const scale = options.scale ?? 1;
  const w = (options.width ?? BOUNDS[0]) * scale;
  const h = (options.height ?? BOUNDS[1]) * scale;
  const d = (options.depth ?? BOUNDS[2]) * scale;
  const rng = createRng(hashSeed(options.seed));

  // Keep 6% inward safety margin so quiver rotation stays strictly inside BOUNDS
  const maxRx = w * 0.47;
  const maxRz = d * 0.47;
  const hRef = h * 0.96;
  const radiusAvg = Math.min(w, d) * 0.5;

  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.92,
    metalness: 0.02,
  });

  // 1. Central gnarled root crown & splayed surface roots (anchored at y = 0)
  const rootPos = [];
  const rootCol = [];
  const zeroPivot = new THREE.Vector3(0, 0, 0);

  // Twisted woody core knot
  const knotSpine = [
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3((rng() - 0.5) * 0.04 * w, 0.11 * h, (rng() - 0.5) * 0.04 * d),
    new THREE.Vector3((rng() - 0.5) * 0.05 * w, 0.21 * h, (rng() - 0.5) * 0.05 * d),
  ];
  const knotRadii = [radiusAvg * 0.22, radiusAvg * 0.17, radiusAvg * 0.11];
  appendGnarledLimb(rootPos, rootCol, knotSpine, knotRadii, 6, rng, hRef, maxRx, maxRz, zeroPivot, true);

  // 5 radiating surface roots gripping the ground
  const rootCount = 5;
  for (let i = 0; i < rootCount; i++) {
    const az = (i / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const ca = Math.cos(az);
    const sa = Math.sin(az);
    const reach = radiusAvg * (0.34 + rng() * 0.18);
    const rSpine = [
      new THREE.Vector3(ca * radiusAvg * 0.08, 0.07 * h, sa * radiusAvg * 0.08),
      new THREE.Vector3(ca * reach * 0.55, 0.04 * h, sa * reach * 0.55),
      new THREE.Vector3(ca * reach, 0.008 * h, sa * reach),
    ];
    const rRadii = [radiusAvg * 0.085, radiusAvg * 0.055, radiusAvg * 0.02];
    appendGnarledLimb(rootPos, rootCol, rSpine, rRadii, 4, rng, hRef, maxRx, maxRz, zeroPivot, true);
  }

  const rootMesh = new THREE.Mesh(buildGeometryFromArrays(rootPos, rootCol), woodMat);
  rootMesh.castShadow = true;
  rootMesh.receiveShadow = true;
  group.add(rootMesh);

  // 2. Radiating gnarled driftwood branch clusters (pivoted near root crown for wind quiver)
  const clusters = [];
  const outerCount = 5;
  const baseAzOffset = rng() * Math.PI * 2;

  for (let i = 0; i < outerCount + 1; i++) {
    const isCenter = i === outerCount;
    const az = baseAzOffset + (i / outerCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const pivotY = isCenter ? 0.15 * h : 0.08 * h + rng() * 0.06 * h;
    const pivotDist = isCenter ? 0 : radiusAvg * 0.07;
    const pivotOffset = new THREE.Vector3(
      Math.cos(az) * pivotDist,
      pivotY,
      Math.sin(az) * pivotDist
    );

    const outAngle = isCenter ? 0.12 + rng() * 0.18 : 0.58 + rng() * 0.36; // tilt from vertical
    const dir = new THREE.Vector3(
      Math.cos(az) * Math.sin(outAngle),
      Math.cos(outAngle),
      Math.sin(az) * Math.sin(outAngle)
    ).normalize();

    const limbLen = isCenter
      ? h * (0.44 + rng() * 0.10)
      : Math.min(h * 0.54, radiusAvg * (0.58 + rng() * 0.22));
    const limbRad = radiusAvg * (isCenter ? 0.072 : 0.062 + rng() * 0.015);

    const cPos = [];
    const cCol = [];
    growBranchCluster(
      cPos,
      cCol,
      new THREE.Vector3(0, 0, 0),
      dir,
      limbLen,
      limbRad,
      0,
      rng,
      hRef,
      maxRx,
      maxRz,
      pivotOffset
    );

    const mesh = new THREE.Mesh(buildGeometryFromArrays(cPos, cCol), woodMat);
    mesh.position.copy(pivotOffset);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    clusters.push({
      mesh,
      phase: rng() * Math.PI * 2,
      freq: 0.9 + rng() * 0.45,
      amp: isCenter ? 0.014 : 0.024 + rng() * 0.014,
      axX: Math.sin(az),
      axZ: -Math.cos(az),
    });
  }

  let blend = 1;
  let lastTime = -1;

  group.userData.state = {
    anim: 'quiver',
    animTime: 0,
  };

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    const animName = group.userData.state && group.userData.state.anim;
    const targetBlend = animName === 'idle' ? 0.35 : 1.0;
    blend += (targetBlend - blend) * (1 - Math.exp(-dt / 0.15));

    // Subtle dry desert wind quiver across brittle branch clusters (no per-frame allocations)
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const gustEnv = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 0.72 + c.phase * 0.5), 2);
      const sway = Math.sin(time * 1.55 * c.freq + c.phase);
      const dryTremor =
        Math.sin(time * 9.8 * c.freq + c.phase * 2.3) * 0.38 +
        Math.sin(time * 16.4 * c.freq + c.phase * 4.1) * 0.18;
      const angle = (sway * 0.55 + dryTremor * gustEnv) * c.amp * blend;
      const yawJitter = Math.cos(time * 7.6 * c.freq + c.phase) * c.amp * 0.35 * gustEnv * blend;

      c.mesh.rotation.x = c.axX * angle;
      c.mesh.rotation.y = yawJitter;
      c.mesh.rotation.z = c.axZ * angle;
    }
  };

  return group;
}
