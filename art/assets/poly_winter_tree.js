import * as THREE from 'three';

const BOUNDS = [3.0, 5.5, 3.0]; // PIVOT: bottom_center

function createSeededRng(seed) {
  let s = 0;
  if (typeof seed === 'string') {
    for (let i = 0; i < seed.length; i++) {
      s = ((s << 5) - s + seed.charCodeAt(i)) | 0;
    }
  } else if (typeof seed === 'number' && Number.isFinite(seed)) {
    s = Math.floor(seed * 9973) | 0;
  }
  s = (s ^ 0x6d2b79f5) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pushTri(positions, colors, ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b) {
  positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  colors.push(r, g, b, r, g, b, r, g, b);
}

function pushQuad(positions, colors, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, colA, colB) {
  pushTri(positions, colors, ax, ay, az, bx, by, bz, cx, cy, cz, colA.r, colA.g, colA.b);
  const c2 = colB || colA;
  pushTri(positions, colors, ax, ay, az, cx, cy, cz, dx, dy, dz, c2.r, c2.g, c2.b);
}

function buildTrunkGeometry(rng) {
  const positions = [];
  const colors = [];

  const barkDark = new THREE.Color(0x2d1e15);
  const barkMid = new THREE.Color(0x3f2a1d);
  const barkWarm = new THREE.Color(0x4d3424);
  const tmpCol = new THREE.Color();

  const sides = 7;
  const rings = [
    { y: 0.0, r: 0.31, ox: 0, oz: 0 },
    { y: 0.45, r: 0.23, ox: (rng() - 0.5) * 0.03, oz: (rng() - 0.5) * 0.03 },
    { y: 1.25, r: 0.18, ox: (rng() - 0.5) * 0.04, oz: (rng() - 0.5) * 0.04 },
    { y: 2.55, r: 0.13, ox: (rng() - 0.5) * 0.04, oz: (rng() - 0.5) * 0.04 },
    { y: 4.45, r: 0.055, ox: 0, oz: 0 },
  ];

  const ringPts = rings.map((ring, rIdx) => {
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + rIdx * 0.18;
      const radJitter = rIdx === 0 ? 0.92 + rng() * 0.24 : 0.94 + rng() * 0.12;
      const rad = ring.r * radJitter;
      pts.push([
        ring.ox + Math.cos(a) * rad,
        ring.y,
        ring.oz + Math.sin(a) * rad,
      ]);
    }
    return pts;
  });

  for (let r = 0; r < ringPts.length - 1; r++) {
    const low = ringPts[r];
    const high = ringPts[r + 1];
    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      const p0 = low[i];
      const p1 = low[ni];
      const p2 = high[ni];
      const p3 = high[i];

      const shade1 = 0.85 + rng() * 0.3;
      const baseCol1 = r === 0 ? barkDark : barkMid;
      tmpCol.copy(baseCol1).lerp(barkWarm, rng() * 0.45).multiplyScalar(shade1);
      // Note: outward winding (+X/+Z facing outside)
      pushTri(positions, colors, p0[0], p0[1], p0[2], p3[0], p3[1], p3[2], p2[0], p2[1], p2[2], tmpCol.r, tmpCol.g, tmpCol.b);

      const shade2 = 0.85 + rng() * 0.3;
      tmpCol.copy(baseCol1).lerp(barkWarm, rng() * 0.45).multiplyScalar(shade2);
      pushTri(positions, colors, p0[0], p0[1], p0[2], p2[0], p2[1], p2[2], p1[0], p1[1], p1[2], tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  // Faceted root buttresses anchored at y = 0
  const rootCount = 4;
  const rootBaseAngle = rng() * Math.PI * 2;
  for (let k = 0; k < rootCount; k++) {
    const a = rootBaseAngle + (k / rootCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const spread = 0.42 + rng() * 0.08;
    const peakY = 0.42 + rng() * 0.14;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa * 0.11;
    const pz = ca * 0.11;

    const tip = [ca * spread, 0.0, sa * spread];
    const left = [ca * 0.22 + px, 0.0, sa * 0.22 + pz];
    const right = [ca * 0.22 - px, 0.0, sa * 0.22 - pz];
    const top = [ca * 0.15, peakY, sa * 0.15];

    tmpCol.copy(barkDark).lerp(barkMid, 0.35 + rng() * 0.35);
    pushTri(positions, colors, left[0], left[1], left[2], tip[0], tip[1], tip[2], top[0], top[1], top[2], tmpCol.r, tmpCol.g, tmpCol.b);
    tmpCol.copy(barkDark).lerp(barkMid, 0.2 + rng() * 0.3);
    pushTri(positions, colors, tip[0], tip[1], tip[2], right[0], right[1], right[2], top[0], top[1], top[2], tmpCol.r, tmpCol.g, tmpCol.b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildBaseSnowMoundGeometry(rng) {
  const positions = [];
  const colors = [];

  const snowTop = new THREE.Color(0xf4f9ff);
  const snowIce = new THREE.Color(0xc2dcf5);
  const tmpCol = new THREE.Color();

  const segs = 10;
  const rot = rng() * Math.PI * 2;
  const ring = [];
  for (let i = 0; i < segs; i++) {
    const a = rot + (i / segs) * Math.PI * 2;
    const rad = 0.46 + (i % 2 === 0 ? 0.12 : 0.03) + (rng() - 0.5) * 0.06;
    ring.push([Math.cos(a) * rad, 0.0, Math.sin(a) * rad]);
  }
  const innerRing = [];
  for (let i = 0; i < segs; i++) {
    const a = rot + (i / segs) * Math.PI * 2;
    const rad = 0.25 + rng() * 0.04;
    innerRing.push([Math.cos(a) * rad, 0.21 + rng() * 0.06, Math.sin(a) * rad]);
  }

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const o0 = ring[i];
    const o1 = ring[ni];
    const in0 = innerRing[i];
    const in1 = innerRing[ni];

    tmpCol.copy(snowTop).lerp(snowIce, 0.2 + rng() * 0.35);
    pushTri(positions, colors, o0[0], o0[1], o0[2], in0[0], in0[1], in0[2], in1[0], in1[1], in1[2], tmpCol.r, tmpCol.g, tmpCol.b);

    tmpCol.copy(snowTop).lerp(snowIce, 0.3 + rng() * 0.4);
    pushTri(positions, colors, o0[0], o0[1], o0[2], in1[0], in1[1], in1[2], o1[0], o1[1], o1[2], tmpCol.r, tmpCol.g, tmpCol.b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildTierPair(cfg, rng) {
  const { lobes, radius, height, snowCover, rotOffset } = cfg;
  const segs = lobes * 2;

  const pineDeep = new THREE.Color(0x133326);
  const pineMid = new THREE.Color(0x1c4735);
  const pineLight = new THREE.Color(0x275b45);
  const pineUnder = new THREE.Color(0x0c2118);

  const snowBright = new THREE.Color(0xf7fbff);
  const snowMid = new THREE.Color(0xe1effd);
  const snowIce = new THREE.Color(0xb7d6f5);
  const snowShadow = new THREE.Color(0x98bde6);

  const colA = new THREE.Color();
  const colB = new THREE.Color();

  // Compute shared lobe profiles so the snow mantle hugs the evergreen tier naturally
  const midRing = [];
  const hemRing = [];
  const snowMidRing = [];
  const snowLipOuter = [];
  const snowLipUnder = [];
  const snowLipInner = [];

  for (let i = 0; i < segs; i++) {
    const isLobe = i % 2 === 0;
    const angle = rotOffset + (i / segs) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);

    const lobeScale = isLobe ? (0.95 + rng() * 0.1) : (0.64 + rng() * 0.07);
    const rHem = Math.min(1.38, radius * lobeScale);
    const yHem = isLobe ? (-0.065 + (rng() - 0.5) * 0.04) * height : (0.04 + (rng() - 0.5) * 0.025) * height;
    hemRing.push([ca * rHem, yHem, sa * rHem]);

    const rMid = rHem * (isLobe ? 0.56 : 0.52);
    const yMid = height * (0.48 + (isLobe ? -0.02 : 0.025) + (rng() - 0.5) * 0.02);
    midRing.push([ca * rMid, yMid, sa * rMid]);

    // Snow mid ring sits cleanly above pine mid ring
    const rSnowMid = rMid * 1.07 + 0.025;
    const ySnowMid = yMid + 0.055 + rng() * 0.02;
    snowMidRing.push([ca * rSnowMid, ySnowMid, sa * rSnowMid]);

    // Snow outer lip overhangs down to (1 - snowCover) of tier height
    const cover = snowCover + (isLobe ? 0.06 : -0.04) + (rng() - 0.5) * 0.05;
    const t = Math.max(0.32, Math.min(0.78, cover));
    const rSlopeAtLip = rHem * t * (isLobe ? 1.06 : 1.02) + 0.045;
    const ySlopeAtLip = height * (1 - t) + (isLobe ? 0.01 : 0.065);
    snowLipOuter.push([ca * rSlopeAtLip, ySlopeAtLip, sa * rSlopeAtLip]);

    // Thick vertical snow lip face
    const lipThickness = (isLobe ? 0.085 : 0.065) + rng() * 0.025;
    snowLipUnder.push([
      ca * (rSlopeAtLip * 0.96),
      ySlopeAtLip - lipThickness,
      sa * (rSlopeAtLip * 0.96),
    ]);

    // Recessed inner ring tucking cleanly inside the pine cone
    const rInner = rSlopeAtLip * 0.65;
    snowLipInner.push([ca * rInner, ySlopeAtLip - lipThickness * 0.5, sa * rInner]);
  }

  // 1. Evergreen foliage geometry
  const pinePos = [];
  const pineCol = [];
  const apexY = height;
  const bottomCenterY = height * 0.09;

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const isRidge = i % 2 === 0;
    const m0 = midRing[i];
    const m1 = midRing[ni];
    const h0 = hemRing[i];
    const h1 = hemRing[ni];

    // Upper cone faces
    colA.copy(pineMid).lerp(pineLight, (isRidge ? 0.45 : 0.15) + rng() * 0.25);
    pushTri(pinePos, pineCol, 0, apexY, 0, m1[0], m1[1], m1[2], m0[0], m0[1], m0[2], colA.r, colA.g, colA.b);

    // Lower flared bough skirt faces (peek out richly below snow)
    colA.copy(pineDeep).lerp(pineLight, (isRidge ? 0.65 : 0.25) + rng() * 0.25);
    colB.copy(pineDeep).lerp(pineMid, (isRidge ? 0.5 : 0.2) + rng() * 0.25);
    pushQuad(
      pinePos, pineCol,
      m0[0], m0[1], m0[2],
      m1[0], m1[1], m1[2],
      h1[0], h1[1], h1[2],
      h0[0], h0[1], h0[2],
      colA, colB
    );

    // Dark shaded underside cap
    colA.copy(pineUnder).lerp(pineDeep, rng() * 0.35);
    pushTri(pinePos, pineCol, 0, bottomCenterY, 0, h0[0], h0[1], h0[2], h1[0], h1[1], h1[2], colA.r, colA.g, colA.b);
  }

  const pineGeo = new THREE.BufferGeometry();
  pineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pinePos, 3));
  pineGeo.setAttribute('color', new THREE.Float32BufferAttribute(pineCol, 3));
  pineGeo.computeVertexNormals();

  // 2. Thick faceted snow layer geometry
  const snowPos = [];
  const snowCol = [];
  const snowApexY = height + 0.085;

  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const isRidge = i % 2 === 0;
    const sm0 = snowMidRing[i];
    const sm1 = snowMidRing[ni];
    const so0 = snowLipOuter[i];
    const so1 = snowLipOuter[ni];
    const su0 = snowLipUnder[i];
    const su1 = snowLipUnder[ni];
    const si0 = snowLipInner[i];
    const si1 = snowLipInner[ni];

    // Top snow cap faces
    colA.copy(snowBright).lerp(snowMid, rng() * 0.35);
    pushTri(snowPos, snowCol, 0, snowApexY, 0, sm1[0], sm1[1], sm1[2], sm0[0], sm0[1], sm0[2], colA.r, colA.g, colA.b);

    // Mid-slope snow mantle faces
    colA.copy(snowBright).lerp(snowMid, 0.25 + rng() * 0.35);
    colB.copy(snowMid).lerp(snowIce, (isRidge ? 0.15 : 0.35) + rng() * 0.2);
    pushQuad(
      snowPos, snowCol,
      sm0[0], sm0[1], sm0[2],
      sm1[0], sm1[1], sm1[2],
      so1[0], so1[1], so1[2],
      so0[0], so0[1], so0[2],
      colA, colB
    );

    // Thick chiseled overhanging snow lip (ice-blue tinted!)
    colA.copy(snowIce).lerp(snowShadow, rng() * 0.35);
    colB.copy(snowIce).lerp(snowMid, rng() * 0.3);
    pushQuad(
      snowPos, snowCol,
      so0[0], so0[1], so0[2],
      so1[0], so1[1], so1[2],
      su1[0], su1[1], su1[2],
      su0[0], su0[1], su0[2],
      colA, colB
    );

    // Underside of snow overhang tucking into foliage
    colA.copy(snowShadow).lerp(snowIce, rng() * 0.25);
    colB.copy(snowShadow);
    pushQuad(
      snowPos, snowCol,
      su0[0], su0[1], su0[2],
      su1[0], su1[1], su1[2],
      si1[0], si1[1], si1[2],
      si0[0], si0[1], si0[2],
      colA, colB
    );
  }

  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('color', new THREE.Float32BufferAttribute(snowCol, 3));
  snowGeo.computeVertexNormals();

  return { pineGeo, snowGeo };
}

export function createAsset(options = {}) {
  const s = options.scale ?? 1;
  const w = (options.width ?? BOUNDS[0]) * s;
  const h = (options.height ?? BOUNDS[1]) * s;
  const d = (options.depth ?? BOUNDS[2]) * s;
  const rng = createSeededRng(options.seed ?? 307);

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
    vertexColors: true,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.03,
    flatShading: true,
    vertexColors: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.06,
    flatShading: true,
    vertexColors: true,
  });

  // Base root & lower trunk + base snow drift stay anchored at y = 0
  const trunkMesh = new THREE.Mesh(buildTrunkGeometry(rng), trunkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  root.add(trunkMesh);

  const snowMound = new THREE.Mesh(buildBaseSnowMoundGeometry(rng), snowMat);
  snowMound.castShadow = true;
  snowMound.receiveShadow = true;
  root.add(snowMound);

  // Upper swaying tree pivot at y = 1.05 (just below lowest bough tier)
  const canopyPivot = new THREE.Group();
  canopyPivot.position.y = 1.05;
  root.add(canopyPivot);

  const tierConfigs = [
    { y: 0.0, lobes: 8, radius: 1.32, height: 1.58, snowCover: 0.58, rotOffset: rng() * Math.PI * 2 },
    { y: 0.92, lobes: 7, radius: 1.08, height: 1.46, snowCover: 0.62, rotOffset: rng() * Math.PI * 2 },
    { y: 1.82, lobes: 6, radius: 0.82, height: 1.32, snowCover: 0.65, rotOffset: rng() * Math.PI * 2 },
    { y: 2.66, lobes: 5, radius: 0.55, height: 1.54, snowCover: 0.7, rotOffset: rng() * Math.PI * 2 },
  ];

  // Nested hierarchy of tier pivots so wind gusts bend gracefully toward the crown
  const tierPivots = [];
  let parentPivot = canopyPivot;
  let prevY = 0;

  for (let i = 0; i < tierConfigs.length; i++) {
    const cfg = tierConfigs[i];
    const pivot = new THREE.Group();
    pivot.position.y = cfg.y - prevY;
    prevY = cfg.y;
    parentPivot.add(pivot);
    tierPivots.push(pivot);
    parentPivot = pivot;

    const { pineGeo, snowGeo } = buildTierPair(cfg, rng);
    const pineMesh = new THREE.Mesh(pineGeo, pineMat);
    pineMesh.castShadow = true;
    pineMesh.receiveShadow = true;
    pivot.add(pineMesh);

    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.castShadow = true;
    snowMesh.receiveShadow = true;
    pivot.add(snowMesh);
  }

  const windPhase = rng() * Math.PI * 2;
  let blendWeight = 1.0;
  let lastTime = -1;

  group.userData.state = {
    anim: 'sway',
    animTime: 0,
  };

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const st = group.userData.state;
    const anim = st ? st.anim : 'sway';
    const targetWeight = anim === 'idle' ? 0.25 : 1.0;

    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    const alpha = 1 - Math.exp(-dt / 0.16);
    blendWeight += (targetWeight - blendWeight) * alpha;

    // Subtle layered cold-wind sway
    const t = time + windPhase;
    const gust = Math.sin(t * 1.15) * 0.65 + Math.sin(t * 2.1 + 1.3) * 0.35;
    const cross = Math.cos(t * 0.85 + 0.7) * 0.55 + Math.sin(t * 1.8) * 0.25;

    for (let i = 0; i < tierPivots.length; i++) {
      const pivot = tierPivots[i];
      const lag = i * 0.32;
      const amp = (0.009 + i * 0.0045) * blendWeight;
      const g = Math.sin(t * 1.15 - lag) * 0.65 + Math.sin(t * 2.1 + 1.3 - lag * 1.4) * 0.35;
      const c = Math.cos(t * 0.85 + 0.7 - lag) * 0.55 + Math.sin(t * 1.8 - lag) * 0.25;

      pivot.rotation.z = (gust * 0.35 + g * 0.65) * amp;
      pivot.rotation.x = (cross * 0.35 + c * 0.65) * amp * 0.75;
      pivot.rotation.y = Math.sin(t * 0.95 - lag) * amp * 0.45;
    }
  };

  return group;
}
