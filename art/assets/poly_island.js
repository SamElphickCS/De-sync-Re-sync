import * as THREE from 'three';

const BOUNDS = [12, 3.5, 16]; // PIVOT: bottom_center
const MAX_BUMP = 0.135; // strictly within +/- 0.14 m around options.height

const THEMES = {
  meadow: {
    roughness: 0.84,
    metalness: 0.04,
    topPalette: [0x58b44c, 0x67bf52, 0x4ca346, 0x76c758, 0x429240, 0x82ce5e],
    topLowHex: 0x3b843b,
    topHighHex: 0x8ad05d,
    lipTopHex: 0x4b9942,
    lipBotHex: 0x6b4d36,
    rockStrata: [
      [0x715b49, 0x655244, 0x7d6552], // upper earthy brown-rock
      [0x5d5e64, 0x6b6b70, 0x56524e], // mid slate-grey
      [0x464a52, 0x3e4249, 0x4f5259], // lower dark slate
    ],
  },
  desert: {
    roughness: 0.86,
    metalness: 0.03,
    topPalette: [0xe4b86c, 0xebc67c, 0xd8a354, 0xf0d28d, 0xcd9248, 0xdfb164],
    topLowHex: 0xc58643,
    topHighHex: 0xf3d796,
    lipTopHex: 0xd39952,
    lipBotHex: 0xb9683f,
    rockStrata: [
      [0xc66f45, 0xb85e38, 0xd07d4c], // upper terracotta
      [0xa64e2f, 0xb25836, 0x994529], // mid burnt sienna
      [0x7f3823, 0x72311e, 0x8b4029], // lower canyon shadow
    ],
  },
  winter: {
    roughness: 0.72,
    metalness: 0.06,
    topPalette: [0xf1f7ff, 0xe4effc, 0xd5e7fa, 0xc4ddf6, 0xf7fbff, 0xb8d7f2],
    topLowHex: 0xa7cce9,
    topHighHex: 0xf8fbff,
    lipTopHex: 0xd9ebfc,
    lipBotHex: 0x8cb8dc,
    rockStrata: [
      [0x3a4759, 0x465569, 0x323d4d], // upper frosted slate
      [0x2d3747, 0x26303e, 0x364254], // mid dark slate
      [0x1e2632, 0x242d3b, 0x181f29], // lower deep slate
    ],
    icicleColors: [0xb9e3ff, 0xd6f0ff, 0x94cef5, 0xa8d9fa],
  },
};

function hashSeed(w, h, d, theme, seedOpt) {
  if (typeof seedOpt === 'number' && Number.isFinite(seedOpt)) {
    return (seedOpt * 2654435761) >>> 0 || 1;
  }
  const str = `${w.toFixed(2)}:${h.toFixed(2)}:${d.toFixed(2)}:${theme}:${seedOpt ?? ''}`;
  let s = 2166136261;
  for (let i = 0; i < str.length; i++) {
    s ^= str.charCodeAt(i);
    s = Math.imul(s, 16777619);
  }
  return s >>> 0 || 1;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function pointInTriHeight(px, pz, ax, ay, az, bx, by, bz, cx, cy, cz) {
  const denom = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
  if (Math.abs(denom) < 1e-10) return null;
  const w1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / denom;
  const w2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / denom;
  const w3 = 1 - w1 - w2;
  if (w1 >= -1e-5 && w2 >= -1e-5 && w3 >= -1e-5) {
    return w1 * ay + w2 * by + w3 * cy;
  }
  return null;
}

export function createAsset(options = {}) {
  const w = Math.max(0.5, options.width ?? BOUNDS[0]);
  const h = Math.max(0.3, options.height ?? BOUNDS[1]);
  const d = Math.max(0.5, options.depth ?? BOUNDS[2]);
  const themeKey = THEMES[options.theme] ? options.theme : 'meadow';
  const theme = THEMES[themeKey];

  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const rng = makeRng(hashSeed(w, h, d, themeKey, options.seed));

  const nx = clamp(Math.round(w / 1.25), 5, 18);
  const nz = clamp(Math.round(d / 1.25), 5, 22);
  const cellW = w / nx;
  const cellD = d / nz;

  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  const p4 = rng() * Math.PI * 2;

  const maxBump = Math.min(MAX_BUMP, h * 0.25);

  const evalTerrainHeight = (x, z, jitter = 0) => {
    const nxNorm = x / halfW;
    const nzNorm = z / halfD;
    const edge = Math.max(Math.abs(nxNorm), Math.abs(nzNorm));
    const rimT = clamp((edge - 0.72) / 0.28, 0, 1);
    const rimDrop = -Math.pow(rimT, 1.55) * 0.085;

    let wave = 0;
    if (themeKey === 'desert') {
      const dunePhase = x * 0.48 + z * 0.68 + p1;
      wave = 0.068 * Math.sin(dunePhase)
        + 0.032 * Math.abs(Math.sin(x * 0.72 + z * 1.05 + p2)) - 0.016
        + 0.018 * Math.cos(x * 0.35 - z * 0.42 + p3);
    } else if (themeKey === 'winter') {
      wave = 0.062 * Math.sin(x * 0.46 + p1) * Math.cos(z * 0.44 + p2)
        + 0.038 * Math.sin(x * 0.82 + z * 0.64 + p3)
        + 0.022 * Math.cos(x * 1.15 - z * 0.95 + p4);
    } else {
      wave = 0.064 * Math.sin(x * 0.52 + p1) * Math.cos(z * 0.46 + p2)
        + 0.036 * Math.sin(x * 0.92 - z * 0.74 + p3)
        + 0.022 * Math.cos(x * 1.35 + z * 1.12 + p4);
    }

    const offset = clamp(wave + rimDrop + jitter, -maxBump, maxBump);
    return h + offset;
  };

  // Build top grid vertices (nx + 1) x (nz + 1)
  const stride = nx + 1;
  const gridX = new Float32Array((nx + 1) * (nz + 1));
  const gridY = new Float32Array((nx + 1) * (nz + 1));
  const gridZ = new Float32Array((nx + 1) * (nz + 1));

  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const idx = j * stride + i;
      let vx = -halfW + i * cellW;
      let vz = -halfD + j * cellD;

      const onLeft = i === 0;
      const onRight = i === nx;
      const onBack = j === 0;
      const onFront = j === nz;

      if (!onLeft && !onRight) {
        vx += (rng() - 0.5) * cellW * (onBack || onFront ? 0.42 : 0.52);
        vx = clamp(vx, -halfW + 0.02, halfW - 0.02);
      }
      if (!onBack && !onFront) {
        vz += (rng() - 0.5) * cellD * (onLeft || onRight ? 0.42 : 0.52);
        vz = clamp(vz, -halfD + 0.02, halfD - 0.02);
      }

      const vJitter = (rng() - 0.5) * 0.045;
      gridX[idx] = vx;
      gridZ[idx] = vz;
      gridY[idx] = evalTerrainHeight(vx, vz, vJitter);
    }
  }

  // Dynamic non-indexed triangle buffers
  const positions = [];
  const colors = [];
  const tmpColor = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const tmpHsl = { h: 0, s: 0, l: 0 };

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, baseHex, shadeJitter = 0.045, hueJitter = 0.015, customColorFn = null) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);

    // Compute flat face normal for subtle sunlit facet shading
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let fnx = aby * acz - abz * acy;
    let fny = abz * acx - abx * acz;
    let fnz = abx * acy - aby * acx;
    const len = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= len;
    fny /= len;
    fnz /= len;

    const sunDot = fnx * 0.52 + fny * 0.78 + fnz * 0.34;
    tmpColor.setHex(baseHex);
    if (customColorFn) {
      customColorFn(tmpColor, fny, sunDot);
    }
    tmpColor.getHSL(tmpHsl);
    const lShift = sunDot * 0.045 + (rng() - 0.5) * shadeJitter;
    const hShift = (rng() - 0.5) * hueJitter + (sunDot > 0 ? -0.004 : 0.005);
    tmpColor.setHSL(
      (tmpHsl.h + hShift + 1) % 1,
      clamp(tmpHsl.s + (sunDot > 0 ? 0.03 : -0.02), 0, 1),
      clamp(tmpHsl.l + lShift, 0.05, 0.96)
    );

    colors.push(
      tmpColor.r, tmpColor.g, tmpColor.b,
      tmpColor.r, tmpColor.g, tmpColor.b,
      tmpColor.r, tmpColor.g, tmpColor.b
    );
  };

  // Store exact top triangles for O(1) barycentric getSurfaceY lookup
  const topTriData = new Float32Array(nx * nz * 2 * 9);
  let topCursor = 0;

  const topColorFn = (avgY) => (col) => {
    const t = clamp((avgY - (h - maxBump)) / Math.max(0.01, maxBump * 2), 0, 1);
    tmpColorB.setHex(t > 0.5 ? theme.topHighHex : theme.topLowHex);
    col.lerp(tmpColorB, Math.abs(t - 0.5) * 0.55);
  };

  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const i00 = j * stride + i;
      const i10 = j * stride + (i + 1);
      const i01 = (j + 1) * stride + i;
      const i11 = (j + 1) * stride + (i + 1);

      const x00 = gridX[i00], y00 = gridY[i00], z00 = gridZ[i00];
      const x10 = gridX[i10], y10 = gridY[i10], z10 = gridZ[i10];
      const x01 = gridX[i01], y01 = gridY[i01], z01 = gridZ[i01];
      const x11 = gridX[i11], y11 = gridY[i11], z11 = gridZ[i11];

      // Alternate diagonal split organically using seeded noise + checkerboard
      const flip = ((i + j) & 1) === 0 ? rng() > 0.25 : rng() > 0.75;

      let ta, tb;
      if (!flip) {
        ta = [x00, y00, z00, x01, y01, z01, x11, y11, z11];
        tb = [x00, y00, z00, x11, y11, z11, x10, y10, z10];
      } else {
        ta = [x00, y00, z00, x01, y01, z01, x10, y10, z10];
        tb = [x10, y10, z10, x01, y01, z01, x11, y11, z11];
      }

      const pal = theme.topPalette;
      const hexA = pal[Math.floor(rng() * pal.length)];
      const hexB = pal[Math.floor(rng() * pal.length)];
      const avgYA = (ta[1] + ta[4] + ta[7]) / 3;
      const avgYB = (tb[1] + tb[4] + tb[7]) / 3;

      pushTri(ta[0], ta[1], ta[2], ta[3], ta[4], ta[5], ta[6], ta[7], ta[8], hexA, 0.055, 0.018, topColorFn(avgYA));
      pushTri(tb[0], tb[1], tb[2], tb[3], tb[4], tb[5], tb[6], tb[7], tb[8], hexB, 0.055, 0.018, topColorFn(avgYB));

      for (let k = 0; k < 9; k++) topTriData[topCursor + k] = ta[k];
      topCursor += 9;
      for (let k = 0; k < 9; k++) topTriData[topCursor + k] = tb[k];
      topCursor += 9;
    }
  }

  // Collect perimeter loop CCW viewed from +Y:
  // bottom (+X at j=nz) -> right (-Z at i=nx) -> top (-X at j=0) -> left (+Z at i=0)
  const perimIdx = [];
  for (let i = 0; i < nx; i++) perimIdx.push(nz * stride + i);
  for (let j = nz; j > 0; j--) perimIdx.push(j * stride + nx);
  for (let i = nx; i > 0; i--) perimIdx.push(i);
  for (let j = 0; j < nz; j++) perimIdx.push(j * stride);

  const P = perimIdx.length;
  const ringCount = 6; // 0: top rim, 1: turf/snow lip, 2: undercut, 3: mid rock, 4: lower rock, 5: root neck
  const rx = new Float32Array(ringCount * P);
  const ry = new Float32Array(ringCount * P);
  const rz = new Float32Array(ringCount * P);

  const tipOffsetX = (rng() - 0.5) * w * 0.12;
  const tipOffsetZ = (rng() - 0.5) * d * 0.12;
  const c1 = rng() * Math.PI * 2;
  const c2 = rng() * Math.PI * 2;

  for (let k = 0; k < P; k++) {
    const idx = perimIdx[k];
    const x0 = gridX[idx];
    const y0 = gridY[idx];
    const z0 = gridZ[idx];
    const theta = Math.atan2(z0 / halfD, x0 / halfW);
    const cornerness = Math.pow(Math.abs(Math.sin(2 * theta)), 1.5); // 1 near corners, 0 on flat sides
    const cragA = Math.sin(theta * 5 + c1) * 0.5 + Math.cos(theta * 9 + c2) * 0.5;
    const cragB = Math.sin(theta * 7 - c2) * 0.6 + (rng() - 0.5) * 0.6;

    // Ring 0: top perimeter
    rx[k] = x0;
    ry[k] = y0;
    rz[k] = z0;

    // Ring 1: thick faceted lip
    const lipScale = 0.985 - cornerness * 0.045 + (rng() - 0.5) * 0.02;
    const capDrop = clamp(h * 0.115, 0.05, 0.36) * (0.78 + 0.42 * rng() + 0.15 * cragA);
    const y1 = Math.max(h * 0.52, Math.min(y0 - 0.03 * h, y0 - capDrop));
    rx[P + k] = clamp(x0 * lipScale, -halfW, halfW);
    ry[P + k] = y1;
    rz[P + k] = clamp(z0 * lipScale, -halfD, halfD);

    // Ring 2: undercut cliff ledge
    const underScale = (0.87 - cornerness * 0.11) + cragA * 0.045 + (rng() - 0.5) * 0.04;
    const y2 = Math.max(h * 0.38, Math.min(y1 - 0.03 * h, h * (0.71 + 0.06 * cragB)));
    rx[2 * P + k] = clamp(x0 * underScale + tipOffsetX * 0.15, -halfW, halfW);
    ry[2 * P + k] = y2;
    rz[2 * P + k] = clamp(z0 * underScale + tipOffsetZ * 0.15, -halfD, halfD);

    // Ring 3: mid craggy rock strata
    const midScale = (0.66 - cornerness * 0.10) + cragB * 0.065 + (rng() - 0.5) * 0.06;
    const y3 = Math.max(h * 0.24, Math.min(y2 - 0.03 * h, h * (0.46 + 0.07 * cragA)));
    rx[3 * P + k] = clamp(x0 * midScale + tipOffsetX * 0.45, -halfW, halfW);
    ry[3 * P + k] = y3;
    rz[3 * P + k] = clamp(z0 * midScale + tipOffsetZ * 0.45, -halfD, halfD);

    // Ring 4: lower tapered rock
    const lowScale = (0.35 - cornerness * 0.05) + cragA * 0.055 + (rng() - 0.5) * 0.05;
    const y4 = Math.max(h * 0.11, Math.min(y3 - 0.03 * h, h * (0.21 + 0.05 * cragB)));
    rx[4 * P + k] = clamp(x0 * lowScale + tipOffsetX * 0.78, -halfW, halfW);
    ry[4 * P + k] = y4;
    rz[4 * P + k] = clamp(z0 * lowScale + tipOffsetZ * 0.78, -halfD, halfD);

    // Ring 5: root neck just above y = 0 tip
    const neckScale = 0.12 + 0.03 * cragB + (rng() - 0.5) * 0.025;
    const y5 = Math.max(h * 0.02, Math.min(y4 - 0.02 * h, h * (0.065 + 0.02 * cragA)));
    rx[5 * P + k] = clamp(x0 * neckScale + tipOffsetX * 0.94, -halfW, halfW);
    ry[5 * P + k] = y5;
    rz[5 * P + k] = clamp(z0 * neckScale + tipOffsetZ * 0.94, -halfD, halfD);
  }

  // Build side bands between rings
  for (let r = 0; r < ringCount - 1; r++) {
    const baseA = r * P;
    const baseB = (r + 1) * P;
    for (let k = 0; k < P; k++) {
      const kNext = (k + 1) % P;
      const ax = rx[baseA + k], ay = ry[baseA + k], az = rz[baseA + k];
      const bx = rx[baseB + k], by = ry[baseB + k], bz = rz[baseB + k];
      const cx = rx[baseB + kNext], cy = ry[baseB + kNext], cz = rz[baseB + kNext];
      const dx = rx[baseA + kNext], dy = ry[baseA + kNext], dz = rz[baseA + kNext];

      let hex1, hex2;
      if (r === 0) {
        hex1 = theme.lipTopHex;
        hex2 = theme.lipBotHex;
      } else {
        const strataIdx = Math.min(theme.rockStrata.length - 1, r - 1);
        const pal = theme.rockStrata[strataIdx];
        hex1 = pal[Math.floor(rng() * pal.length)];
        hex2 = pal[Math.floor(rng() * pal.length)];
      }

      if ((k + r) % 2 === 0) {
        pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, hex1, 0.06, 0.014);
        pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, hex2, 0.06, 0.014);
      } else {
        pushTri(ax, ay, az, bx, by, bz, dx, dy, dz, hex2, 0.06, 0.014);
        pushTri(dx, dy, dz, bx, by, bz, cx, cy, cz, hex1, 0.06, 0.014);
      }
    }
  }

  // Close bottom tip at y = 0
  const tipX = clamp(tipOffsetX, -halfW * 0.5, halfW * 0.5);
  const tipZ = clamp(tipOffsetZ, -halfD * 0.5, halfD * 0.5);
  const bottomPal = theme.rockStrata[theme.rockStrata.length - 1];
  for (let k = 0; k < P; k++) {
    const kNext = (k + 1) % P;
    const base = 5 * P;
    const hex = bottomPal[Math.floor(rng() * bottomPal.length)];
    pushTri(
      rx[base + k], ry[base + k], rz[base + k],
      tipX, 0, tipZ,
      rx[base + kNext], ry[base + kNext], rz[base + kNext],
      hex, 0.055, 0.012
    );
  }

  // Secondary craggy rock spires on the underside for authentic sky-island silhouette
  const spireCount = Math.min(4, Math.max(2, Math.round((w + d) / 9)));
  for (let s = 0; s < spireCount; s++) {
    const ang = (s / spireCount) * Math.PI * 2 + rng() * 0.9;
    const radialDist = 0.42 + rng() * 0.22;
    const sx = clamp(Math.cos(ang) * halfW * radialDist + tipOffsetX * 0.25, -halfW * 0.78, halfW * 0.78);
    const sz = clamp(Math.sin(ang) * halfD * radialDist + tipOffsetZ * 0.25, -halfD * 0.78, halfD * 0.78);
    const topY = h * (0.64 + rng() * 0.08);
    const midY = h * (0.34 + rng() * 0.1);
    const tipY = clamp(h * (0.1 + rng() * 0.16), 0.05, midY - 0.1);
    const rad = Math.min(w, d) * (0.065 + rng() * 0.04);
    const sides = 5;

    const ringTopX = new Float32Array(sides);
    const ringTopZ = new Float32Array(sides);
    const ringMidX = new Float32Array(sides);
    const ringMidZ = new Float32Array(sides);
    for (let v = 0; v < sides; v++) {
      const va = (v / sides) * Math.PI * 2 + rng() * 0.25;
      const rT = rad * (0.85 + rng() * 0.3);
      const rM = rad * (0.55 + rng() * 0.22);
      ringTopX[v] = clamp(sx + Math.cos(va) * rT, -halfW * 0.92, halfW * 0.92);
      ringTopZ[v] = clamp(sz + Math.sin(va) * rT, -halfD * 0.92, halfD * 0.92);
      ringMidX[v] = clamp(sx + Math.cos(va) * rM, -halfW * 0.92, halfW * 0.92);
      ringMidZ[v] = clamp(sz + Math.sin(va) * rM, -halfD * 0.92, halfD * 0.92);
    }
    const sTipX = clamp(sx + (rng() - 0.5) * rad * 0.4, -halfW * 0.9, halfW * 0.9);
    const sTipZ = clamp(sz + (rng() - 0.5) * rad * 0.4, -halfD * 0.9, halfD * 0.9);

    for (let v = 0; v < sides; v++) {
      const vn = (v + 1) % sides;
      const palMid = theme.rockStrata[1];
      const palLow = theme.rockStrata[2];
      // Winding CCW from outside (v -> vn goes +angle around +Y; outward is +radial)
      // For top->mid quad: (top[vn], mid[vn], mid[v], top[v])
      pushTri(
        ringTopX[vn], topY, ringTopZ[vn],
        ringMidX[vn], midY, ringMidZ[vn],
        ringMidX[v], midY, ringMidZ[v],
        palMid[Math.floor(rng() * palMid.length)], 0.06, 0.012
      );
      pushTri(
        ringTopX[vn], topY, ringTopZ[vn],
        ringMidX[v], midY, ringMidZ[v],
        ringTopX[v], topY, ringTopZ[v],
        palMid[Math.floor(rng() * palMid.length)], 0.06, 0.012
      );
      pushTri(
        ringMidX[vn], midY, ringMidZ[vn],
        sTipX, tipY, sTipZ,
        ringMidX[v], midY, ringMidZ[v],
        palLow[Math.floor(rng() * palLow.length)], 0.06, 0.012
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: theme.roughness,
    metalness: theme.metalness,
    flatShading: true,
  });

  const group = new THREE.Group();
  const islandMesh = new THREE.Mesh(geo, mat);
  islandMesh.castShadow = true;
  islandMesh.receiveShadow = true;
  group.add(islandMesh);

  // Winter theme: small faceted icicles along the overhanging rim & upper ledges
  if (themeKey === 'winter') {
    const iciclePos = [];
    const icicleCols = [];
    const icicleCount = clamp(Math.round(P * 0.44), 10, 26);
    const step = Math.max(1, Math.floor(P / icicleCount));

    const pushIcicleTri = (ax, ay, az, bx, by, bz, cx, cy, cz, hex) => {
      iciclePos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      let fnx = aby * acz - abz * acy;
      let fny = abz * acx - abx * acz;
      let fnz = abx * acy - aby * acx;
      const len = Math.hypot(fnx, fny, fnz) || 1;
      const sunDot = (fnx * 0.52 + fny * 0.78 + fnz * 0.34) / len;
      tmpColor.setHex(hex);
      tmpColor.getHSL(tmpHsl);
      tmpColor.setHSL(
        tmpHsl.h,
        clamp(tmpHsl.s - sunDot * 0.08, 0.1, 1),
        clamp(tmpHsl.l + sunDot * 0.08 + (rng() - 0.5) * 0.04, 0.45, 0.98)
      );
      icicleCols.push(
        tmpColor.r, tmpColor.g, tmpColor.b,
        tmpColor.r, tmpColor.g, tmpColor.b,
        tmpColor.r, tmpColor.g, tmpColor.b
      );
    };

    for (let k = 0; k < P; k += step) {
      if (rng() < 0.18) continue;
      const baseX = rx[P + k] * 0.94;
      const baseZ = rz[P + k] * 0.94;
      const baseY = ry[P + k] + 0.04;
      const len = clamp(h * (0.11 + rng() * 0.13), 0.16, 0.62);
      const tipY = Math.max(0.05, baseY - len);
      if (baseY - tipY < 0.08) continue;

      const rad = clamp(Math.min(w, d) * 0.012, 0.035, 0.095) * (0.75 + rng() * 0.55);
      const sides = 4;
      const rot = rng() * Math.PI * 2;
      const ix = new Float32Array(sides);
      const iz = new Float32Array(sides);
      for (let v = 0; v < sides; v++) {
        const a = rot + (v / sides) * Math.PI * 2;
        ix[v] = clamp(baseX + Math.cos(a) * rad, -halfW * 0.98, halfW * 0.98);
        iz[v] = clamp(baseZ + Math.sin(a) * rad, -halfD * 0.98, halfD * 0.98);
      }
      const pal = theme.icicleColors;
      for (let v = 0; v < sides; v++) {
        const vn = (v + 1) % sides;
        pushIcicleTri(
          ix[vn], baseY, iz[vn],
          baseX, tipY, baseZ,
          ix[v], baseY, iz[v],
          pal[Math.floor(rng() * pal.length)]
        );
      }
    }

    if (iciclePos.length > 0) {
      const iceGeo = new THREE.BufferGeometry();
      iceGeo.setAttribute('position', new THREE.Float32BufferAttribute(iciclePos, 3));
      iceGeo.setAttribute('color', new THREE.Float32BufferAttribute(icicleCols, 3));
      iceGeo.computeVertexNormals();

      const iceMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.24,
        metalness: 0.12,
        emissive: 0x0e2438,
        emissiveIntensity: 0.18,
        flatShading: true,
      });
      const iceMesh = new THREE.Mesh(iceGeo, iceMat);
      iceMesh.castShadow = true;
      iceMesh.receiveShadow = true;
      group.add(iceMesh);
    }
  }

  // Exact triangle-accurate surface height query matching the top mesh triangles
  group.userData.getSurfaceY = (localX, localZ) => {
    if (!Number.isFinite(localX) || !Number.isFinite(localZ)) return h;
    const px = clamp(localX, -halfW, halfW);
    const pz = clamp(localZ, -halfD, halfD);

    const i0 = clamp(Math.floor(((px + halfW) / w) * nx), 0, nx - 1);
    const j0 = clamp(Math.floor(((pz + halfD) / d) * nz), 0, nz - 1);

    // Check containing cell first, then 1-cell neighborhood to handle jittered interior vertices
    for (let pass = 0; pass < 9; pass++) {
      const di = pass === 0 ? 0 : ((pass - 1) % 3) - 1;
      const dj = pass === 0 ? 0 : Math.floor((pass - 1) / 3) - 1;
      if (pass > 0 && di === 0 && dj === 0) continue;

      const ci = i0 + di;
      const cj = j0 + dj;
      if (ci < 0 || ci >= nx || cj < 0 || cj >= nz) continue;

      const cellBase = (cj * nx + ci) * 18;
      for (let t = 0; t < 2; t++) {
        const b = cellBase + t * 9;
        const y = pointInTriHeight(
          px, pz,
          topTriData[b], topTriData[b + 1], topTriData[b + 2],
          topTriData[b + 3], topTriData[b + 4], topTriData[b + 5],
          topTriData[b + 6], topTriData[b + 7], topTriData[b + 8]
        );
        if (y !== null) return y;
      }
    }

    return evalTerrainHeight(px, pz, 0);
  };

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };

  return group;
}
