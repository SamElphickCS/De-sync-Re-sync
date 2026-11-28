import * as THREE from 'three';

const BOUNDS = [1.6, 1.0, 1.6]; // PIVOT: bottom_center

function createRng(seed) {
  let s = (Math.floor(seed) || 1) >>> 0;
  if (s === 0) s = 0x6d2b79f5;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashVec3(x, y, z, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453123;
  return n - Math.floor(n);
}

const SUNLIT_TOP = new THREE.Color(0x7cd94a);
const MEADOW_MID = new THREE.Color(0x45a34e);
const SHADOW_BASE = new THREE.Color(0x215c31);
const WARM_HIGHLIGHT = new THREE.Color(0x9ce354);
const SNOW_TINT = new THREE.Color(0xeef6ff);

function buildFoliagePuffGeometry(rx, ry, rz, puffSeed, puffTintShift, snowAmount, yaw = 0) {
  // Subdivided icosahedron (80 triangles) converted to non-indexed for crisp per-face colors
  const base = new THREE.IcosahedronGeometry(1, 1);
  if (yaw !== 0) base.rotateY(yaw);
  const geo = base.toNonIndexed();
  base.dispose();

  const pos = geo.attributes.position;
  const count = pos.count;

  // Deterministic radial displacement per unique vertex coordinate (keeps shared edges watertight)
  for (let i = 0; i < count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);

    const h1 = hashVec3(
      Math.round(vx * 1000) * 0.001,
      Math.round(vy * 1000) * 0.001,
      Math.round(vz * 1000) * 0.001,
      puffSeed
    );
    const radialScale = 0.91 + h1 * 0.16; // [0.91, 1.07]
    // Slightly flatten bottom hemisphere for a grounded cushion silhouette
    const cushionY = vy < 0 ? vy * 0.86 : vy;

    pos.setXYZ(
      i,
      vx * radialScale * rx,
      cushionY * radialScale * ry,
      vz * radialScale * rz
    );
  }

  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const colors = new Float32Array(count * 3);

  const faceColor = new THREE.Color();
  const topCol = SUNLIT_TOP.clone().offsetHSL(puffTintShift, 0, puffTintShift * 0.35);
  const midCol = MEADOW_MID.clone().offsetHSL(puffTintShift * 0.7, 0, puffTintShift * 0.2);
  const darkCol = SHADOW_BASE.clone().offsetHSL(puffTintShift * 0.4, 0, 0);

  // Per-face solid shading driven by facet orientation + subtle facet variation
  for (let i = 0; i < count; i += 3) {
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    // Sun direction from upper front-right
    const sunDot = nx * 0.38 + ny * 0.84 + nz * 0.38;
    const sunFactor = THREE.MathUtils.clamp(sunDot * 0.5 + 0.5, 0, 1);

    if (sunFactor > 0.55) {
      faceColor.lerpColors(midCol, topCol, (sunFactor - 0.55) / 0.45);
    } else {
      faceColor.lerpColors(darkCol, midCol, sunFactor / 0.55);
    }

    if (ny > 0.78) {
      faceColor.lerp(WARM_HIGHLIGHT, 0.18);
    }

    const facetRand = hashVec3(i * 0.17, nx, nz, puffSeed + 7.3);
    faceColor.offsetHSL((facetRand - 0.5) * 0.025, (facetRand - 0.5) * 0.05, (facetRand - 0.5) * 0.055);

    if (snowAmount > 0 && ny > 0.32) {
      const sBlend = THREE.MathUtils.clamp(((ny - 0.32) / 0.5) * snowAmount, 0, 0.88);
      faceColor.lerp(SNOW_TINT, sBlend);
    }

    for (let v = 0; v < 3; v++) {
      const idx = (i + v) * 3;
      colors[idx] = faceColor.r;
      colors[idx + 1] = faceColor.g;
      colors[idx + 2] = faceColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const seed = options.seed ?? 42;
  const snowAmount = options.snow ? 0.9 : (options.theme === 'winter' ? 0.75 : 0);
  const rng = createRng(seed);

  const group = new THREE.Group();
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3d28,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const blossomPalette = [0xffd84d, 0xff6b8b, 0xfff0c2, 0xff5a45];
  const blossomMats = blossomPalette.map((hex) => new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.55,
    metalness: 0.05,
    flatShading: true,
  }));

  // Grounded woody stems tucked under the foliage core (bottom flush at y = 0)
  const stemRoot = new THREE.Group();
  group.add(stemRoot);
  const stemConfigs = [
    { x: 0.0, z: 0.0, topX: 0.02, topZ: -0.01, hRatio: 0.38, rBot: 0.048, rTop: 0.026 },
    { x: -0.08, z: 0.05, topX: -0.17, topZ: 0.13, hRatio: 0.30, rBot: 0.036, rTop: 0.018 },
    { x: 0.09, z: -0.03, topX: 0.19, topZ: -0.06, hRatio: 0.32, rBot: 0.038, rTop: 0.018 },
  ];
  const unitSpan = Math.min(w, d);
  for (let i = 0; i < stemConfigs.length; i++) {
    const sc = stemConfigs[i];
    const stemH = h * sc.hRatio;
    const stemGeo = new THREE.CylinderGeometry(unitSpan * sc.rTop, unitSpan * sc.rBot, stemH, 5);
    const stem = new THREE.Mesh(stemGeo, barkMat);
    stem.position.set(
      ((sc.x + sc.topX) * 0.5) * w,
      stemH * 0.5,
      ((sc.z + sc.topZ) * 0.5) * d
    );
    stem.rotation.z = -(sc.topX - sc.x) * 1.1;
    stem.rotation.x = (sc.topZ - sc.z) * 1.1;
    stem.castShadow = true;
    stem.receiveShadow = true;
    stemRoot.add(stem);
  }

  // 4 overlapping faceted polyhedra forming the bush cluster
  const puffSpecs = [
    { cx: 0.0, cy: 0.50, cz: 0.0, rx: 0.30, ry: 0.40, rz: 0.30, shift: 0.01, phase: 0.0 },
    { cx: -0.18, cy: 0.36, cz: 0.14, rx: 0.24, ry: 0.28, rz: 0.24, shift: -0.02, phase: 1.7 },
    { cx: 0.20, cy: 0.38, cz: -0.05, rx: 0.24, ry: 0.30, rz: 0.24, shift: 0.025, phase: 3.1 },
    { cx: -0.06, cy: 0.51, cz: -0.17, rx: 0.22, ry: 0.31, rz: 0.22, shift: -0.012, phase: 4.6 },
  ];

  const puffs = [];
  const flowerBaseGeo = new THREE.OctahedronGeometry(unitSpan * 0.032, 0);

  for (let i = 0; i < puffSpecs.length; i++) {
    const spec = puffSpecs[i];
    const jitterX = (rng() - 0.5) * 0.025;
    const jitterZ = (rng() - 0.5) * 0.025;

    // Pivot slightly below puff center so wind sway anchors toward the woody stems
    const pivotY = spec.cy * h - spec.ry * h * 0.35;
    const puffGroup = new THREE.Group();
    puffGroup.position.set((spec.cx + jitterX) * w, pivotY, (spec.cz + jitterZ) * d);
    group.add(puffGroup);

    const puffGeo = buildFoliagePuffGeometry(
      spec.rx * w,
      spec.ry * h,
      spec.rz * d,
      seed + i * 13.7,
      spec.shift,
      snowAmount,
      rng() * Math.PI * 2
    );
    const puffMesh = new THREE.Mesh(puffGeo, foliageMat);
    puffMesh.position.y = spec.ry * h * 0.35;
    puffMesh.castShadow = true;
    puffMesh.receiveShadow = true;
    puffGroup.add(puffMesh);

    // Scatter 1-3 tiny flower/berry facets onto upper-outer vertices of this puff
    if (snowAmount < 0.5) {
      const posAttr = puffGeo.attributes.position;
      const flowerCount = i === 0 ? 3 : 2;
      let placed = 0;
      let attempts = 0;
      while (placed < flowerCount && attempts < 36) {
        attempts++;
        const vIdx = Math.floor(rng() * posAttr.count);
        const vx = posAttr.getX(vIdx);
        const vy = posAttr.getY(vIdx);
        const vz = posAttr.getZ(vIdx);
        // Only place on upper-outer crown away from ground and interior
        if (vy > spec.ry * h * 0.2 && (vx * vx + vz * vz) > (spec.rx * w * 0.35) ** 2) {
          const matIdx = Math.floor(rng() * blossomMats.length);
          const bud = new THREE.Mesh(flowerBaseGeo, blossomMats[matIdx]);
          bud.position.set(vx * 0.96, vy * 0.96, vz * 0.96);
          bud.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
          const s = 0.78 + rng() * 0.45;
          bud.scale.set(s, s * 0.85, s);
          bud.castShadow = true;
          bud.receiveShadow = true;
          puffMesh.add(bud);
          placed++;
        }
      }
    }

    puffs.push({
      group: puffGroup,
      phase: spec.phase + rng() * 0.8,
      baseY: pivotY,
    });
  }

  group.userData.state = {
    anim: 'rustle',
    animTime: 0,
  };

  let lastTime = -1;
  let rustleWeight = 1.0;

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    const anim = group.userData.state?.anim ?? 'rustle';
    // Gentle breeze continues subtly even in 'idle', stronger in 'rustle'
    const targetWeight = anim === 'rustle' ? 1.0 : 0.45;
    const alpha = 1 - Math.exp(-dt / 0.15);
    rustleWeight += (targetWeight - rustleWeight) * alpha;

    const breezeBoost = 1.0 + Math.min(1.0, desyncState.desync || 0) * 0.45;
    const gust = 0.82 + 0.18 * Math.sin(time * 0.85);
    const amp = rustleWeight * breezeBoost * gust;

    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      const t = time * 2.3 + p.phase;
      const flutter = Math.sin(time * 5.7 + p.phase * 1.9);

      p.group.rotation.z = (Math.sin(t) * 0.032 + flutter * 0.011) * amp;
      p.group.rotation.x = (Math.cos(t * 0.87) * 0.024 + flutter * 0.008) * amp;

      const breath = 1.0 + Math.sin(t * 1.35) * 0.014 * amp;
      p.group.scale.set(breath, 1.0 - (breath - 1.0) * 0.6, breath);
    }
  };

  return group;
}
