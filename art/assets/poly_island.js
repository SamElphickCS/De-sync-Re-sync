import * as THREE from 'three';

const BOUNDS = [12, 3.5, 16]; // PIVOT: bottom_center

const THEMES = {
  meadow: {
    roughness: 0.84,
    metalness: 0.04,
    topPalette: [0x59b84c, 0x6ac353, 0x4ca346, 0x79ca59, 0x439340, 0x85d15f],
    topLowHex: 0x3a823a,
    topHighHex: 0x90d662,
    lipPalette: [0x4c9e43, 0x58ab49, 0x418d3b],
    soffitPalette: [0x4e3726, 0x423022, 0x59402c],
    bodyStrata: [
      [0x6e4a2f, 0x614028, 0x7c5437], // upper rich earthy brown dirt
      [0x5e3f29, 0x523623, 0x6a4830], // mid-upper earthy brown dirt
      [0x4f3828, 0x48382f, 0x584031], // mid subsoil transitioning toward slate
      [0x464a52, 0x3e424a, 0x50545d], // lower dark slate rock
      [0x3a3e46, 0x32363e, 0x454952], // bottom dark slate rock tips
    ],
    lipDropScale: 1.0,
    lipFlareScale: 1.0,
  },
  desert: {
    roughness: 0.86,
    metalness: 0.03,
    topPalette: [0xe5ba6e, 0xecc87e, 0xd8a354, 0xf2d48f, 0xce9449, 0xe0b265],
    topLowHex: 0xc38541,
    topHighHex: 0xf5da99,
    lipPalette: [0xd69b4f, 0xc88b43, 0xe0aa5e],
    soffitPalette: [0xb16d3c, 0x9f5d33, 0xbc7744],
    bodyStrata: [
      [0xc96b42, 0xbd5e37, 0xd4784b], // upper terracotta
      [0xb55331, 0xc25f39, 0xa8492a], // mid-upper burnt sienna
      [0xa04428, 0x923b22, 0xab4d2e], // mid layered canyon rock
      [0x863722, 0x79301d, 0x913f28], // lower deep terracotta
      [0x6d2b1b, 0x602416, 0x793220], // bottom canyon shadow rock
    ],
    lipDropScale: 0.88,
    lipFlareScale: 0.85,
  },
  winter: {
    roughness: 0.72,
    metalness: 0.06,
    topPalette: [0xf1f7ff, 0xe4effc, 0xd4e6fa, 0xc4ddf6, 0xf7fbff, 0xb8d7f2],
    topLowHex: 0xa6cbe9,
    topHighHex: 0xf9fcff,
    lipPalette: [0xe4f1fe, 0xd4e7fc, 0xf2f8ff],
    soffitPalette: [0x9bc4e6, 0x88b4da, 0xaad0ee],
    bodyStrata: [
      [0x42342c, 0x4d3d33, 0x372b25], // upper dark frozen earthy dirt
      [0x392e28, 0x312722, 0x43362e], // mid-upper dark frozen dirt
      [0x353236, 0x2e2b2f, 0x3d3b42], // mid frozen earth to slate
      [0x364456, 0x2c3747, 0x425267], // lower frosted slate rock
      [0x212a37, 0x1a212c, 0x2b3646], // bottom frosted slate point
    ],
    icicleColors: [0xb9e3ff, 0xd6f0ff, 0x94cef5, 0xa8d9fa],
    lipDropScale: 1.08,
    lipFlareScale: 1.15,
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

function pointInPoly(px, pz, polyX, polyZ) {
  let inside = false;
  const n = polyX.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polyX[i], zi = polyZ[i];
    const xj = polyX[j], zj = polyZ[j];
    const intersect = ((zi > pz) !== (zj > pz))
      && (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-15) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function distSqToSegments(px, pz, polyX, polyZ) {
  let minD2 = Infinity;
  const n = polyX.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = polyX[i], az = polyZ[i];
    const bx = polyX[j], bz = polyZ[j];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 1e-12 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = clamp(t, 0, 1);
    const ex = ax + t * dx - px;
    const ez = az + t * dz - pz;
    const d2 = ex * ex + ez * ez;
    if (d2 < minD2) minD2 = d2;
  }
  return minD2;
}

function segmentsCrossStrict(ax, az, bx, bz, cx, cz, dx, dz) {
  const ccw = (p1x, p1z, p2x, p2z, p3x, p3z) =>
    (p2x - p1x) * (p3z - p1z) - (p2z - p1z) * (p3x - p1x);
  const d1 = ccw(ax, az, bx, bz, cx, cz);
  const d2 = ccw(ax, az, bx, bz, dx, dz);
  const d3 = ccw(cx, cz, dx, dz, ax, az);
  const d4 = ccw(cx, cz, dx, dz, bx, bz);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9))
    && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

function earClipPolygon(verts, ptsX, ptsZ, outTris) {
  const list = verts.slice();
  if (list.length < 3) return;

  // Ensure CCW in (x, z) so signedArea > 0
  let area = 0;
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    const b = list[(i + 1) % list.length];
    area += ptsX[a] * ptsZ[b] - ptsX[b] * ptsZ[a];
  }
  if (area < 0) list.reverse();

  let guard = list.length * list.length + 10;
  while (list.length > 3 && guard-- > 0) {
    let clipped = false;
    const m = list.length;
    for (let i = 0; i < m; i++) {
      const iPrev = (i + m - 1) % m;
      const iNext = (i + 1) % m;
      const a = list[iPrev], b = list[i], c = list[iNext];
      const cross = (ptsX[b] - ptsX[a]) * (ptsZ[c] - ptsZ[a])
        - (ptsZ[b] - ptsZ[a]) * (ptsX[c] - ptsX[a]);
      if (cross <= 1e-10) continue;

      let contains = false;
      for (let k = 0; k < m; k++) {
        if (k === iPrev || k === i || k === iNext) continue;
        const p = list[k];
        const c1 = (ptsX[b] - ptsX[a]) * (ptsZ[p] - ptsZ[a]) - (ptsZ[b] - ptsZ[a]) * (ptsX[p] - ptsX[a]);
        const c2 = (ptsX[c] - ptsX[b]) * (ptsZ[p] - ptsZ[b]) - (ptsZ[c] - ptsZ[b]) * (ptsX[p] - ptsX[b]);
        const c3 = (ptsX[a] - ptsX[c]) * (ptsZ[p] - ptsZ[c]) - (ptsZ[a] - ptsZ[c]) * (ptsX[p] - ptsX[c]);
        if (c1 >= -1e-9 && c2 >= -1e-9 && c3 >= -1e-9) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        outTris.push(a, c, b); // cross < 0 -> +Y normal
        list.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (list.length === 3) {
    outTris.push(list[0], list[2], list[1]);
  }
}

function triangulateInteriorDelaunay(ptsX, ptsZ, ringX, ringZ) {
  const N = ptsX.length;
  const P = ringX.length;
  if (N < 3) return [];

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < N; i++) {
    if (ptsX[i] < minX) minX = ptsX[i];
    if (ptsX[i] > maxX) maxX = ptsX[i];
    if (ptsZ[i] < minZ) minZ = ptsZ[i];
    if (ptsZ[i] > maxZ) maxZ = ptsZ[i];
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const M = span * 60;

  // Extended coordinate arrays including 3 super-triangle vertices
  const allX = new Float64Array(N + 3);
  const allZ = new Float64Array(N + 3);
  allX.set(ptsX);
  allZ.set(ptsZ);
  allX[N] = midX - 2 * M; allZ[N] = midZ - M;
  allX[N + 1] = midX + 2 * M; allZ[N + 1] = midZ - M;
  allX[N + 2] = midX; allZ[N + 2] = midZ + 2 * M;

  const makeTri = (a, b, c) => {
    const ax = allX[a], az = allZ[a];
    const bx = allX[b], bz = allZ[b];
    const cx = allX[c], cz = allZ[c];
    const d = 2 * (ax * (bz - cz) + bx * (cz - az) + cx * (az - bz));
    if (Math.abs(d) < 1e-12) return null;
    const a2 = ax * ax + az * az;
    const b2 = bx * bx + bz * bz;
    const c2 = cx * cx + cz * cz;
    const ccx = (a2 * (bz - cz) + b2 * (cz - az) + c2 * (az - bz)) / d;
    const ccz = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
    const r = Math.hypot(ax - ccx, az - ccz);
    return { a, b, c, ccx, ccz, r2: r * r, maxX: ccx + r };
  };

  let active = [makeTri(N, N + 1, N + 2)];
  const done = [];

  const order = new Int32Array(N);
  for (let i = 0; i < N; i++) order[i] = i;
  order.sort((i, j) => allX[i] - allX[j]);

  const edgeU = [];
  const edgeV = [];

  for (let oi = 0; oi < N; oi++) {
    const p = order[oi];
    const px = allX[p];
    const pz = allZ[p];

    const bad = [];
    const keep = [];
    for (let ti = 0; ti < active.length; ti++) {
      const t = active[ti];
      if (t.maxX < px - 1e-6) {
        done.push(t);
        continue;
      }
      const dx = px - t.ccx;
      const dz = pz - t.ccz;
      if (dx * dx + dz * dz <= t.r2 * (1 + 1e-9)) {
        bad.push(t);
      } else {
        keep.push(t);
      }
    }

    edgeU.length = 0;
    edgeV.length = 0;
    for (let bi = 0; bi < bad.length; bi++) {
      const t = bad[bi];
      const ea = [t.a, t.b, t.c];
      const eb = [t.b, t.c, t.a];
      for (let e = 0; e < 3; e++) {
        const u = ea[e], v = eb[e];
        let shared = false;
        for (let bj = 0; bj < bad.length; bj++) {
          if (bi === bj) continue;
          const o = bad[bj];
          if ((o.a === u || o.b === u || o.c === u) && (o.a === v || o.b === v || o.c === v)) {
            shared = true;
            break;
          }
        }
        if (!shared) {
          edgeU.push(u);
          edgeV.push(v);
        }
      }
    }

    for (let ei = 0; ei < edgeU.length; ei++) {
      const nt = makeTri(edgeU[ei], edgeV[ei], p);
      if (nt) keep.push(nt);
    }
    active = keep;
  }

  for (let i = 0; i < active.length; i++) done.push(active[i]);

  // Filter out super-triangle faces
  const tris = [];
  for (let i = 0; i < done.length; i++) {
    const t = done[i];
    if (t.a < N && t.b < N && t.c < N) {
      tris.push([t.a, t.b, t.c]);
    }
  }

  // Constrained edge recovery for Ring 2 boundary edges (0..P-1)
  const hasEdge = (u, v) => {
    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      if ((t[0] === u || t[1] === u || t[2] === u) && (t[0] === v || t[1] === v || t[2] === v)) {
        return true;
      }
    }
    return false;
  };

  for (let k = 0; k < P; k++) {
    const u = k;
    const v = (k + 1) % P;
    if (hasEdge(u, v)) continue;

    const ux = allX[u], uz = allZ[u];
    const vx = allX[v], vz = allZ[v];
    const remIdx = [];
    const cavityVerts = new Set();

    for (let i = 0; i < tris.length; i++) {
      const t = tris[i];
      const edges = [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
      let hits = false;
      for (let e = 0; e < 3; e++) {
        const a = edges[e][0], b = edges[e][1];
        if (a === u || a === v || b === u || b === v) continue;
        if (segmentsCrossStrict(ux, uz, vx, vz, allX[a], allZ[a], allX[b], allZ[b])) {
          hits = true;
          break;
        }
      }
      if (hits) {
        remIdx.push(i);
        cavityVerts.add(t[0]);
        cavityVerts.add(t[1]);
        cavityVerts.add(t[2]);
      }
    }

    if (remIdx.length === 0) continue;
    for (let i = remIdx.length - 1; i >= 0; i--) {
      tris.splice(remIdx[i], 1);
    }

    const leftSide = [];
    const rightSide = [];
    const duX = vx - ux, duZ = vz - uz;
    for (const q of cavityVerts) {
      if (q === u || q === v) continue;
      const side = duX * (allZ[q] - uz) - duZ * (allX[q] - ux);
      if (side > 0) leftSide.push(q);
      else rightSide.push(q);
    }
    const proj = (q) => (allX[q] - ux) * duX + (allZ[q] - uz) * duZ;
    leftSide.sort((a, b) => proj(a) - proj(b));
    rightSide.sort((a, b) => proj(b) - proj(a));

    const newFlat = [];
    if (leftSide.length >= 1) earClipPolygon([u, ...leftSide, v], allX, allZ, newFlat);
    if (rightSide.length >= 1) earClipPolygon([v, ...rightSide, u], allX, allZ, newFlat);
    for (let i = 0; i < newFlat.length; i += 3) {
      tris.push([newFlat[i], newFlat[i + 1], newFlat[i + 2]]);
    }
  }

  // Filter triangles strictly inside Ring 2 and orient CCW for +Y normal
  const finalTris = [];
  for (let i = 0; i < tris.length; i++) {
    const a = tris[i][0], b = tris[i][1], c = tris[i][2];
    const mx = (allX[a] + allX[b] + allX[c]) / 3;
    const mz = (allZ[a] + allZ[b] + allZ[c]) / 3;
    if (!pointInPoly(mx, mz, ringX, ringZ)) continue;

    const cross = (allX[b] - allX[a]) * (allZ[c] - allZ[a])
      - (allZ[b] - allZ[a]) * (allX[c] - allX[a]);
    if (Math.abs(cross) < 1e-10) continue;
    if (cross < 0) {
      finalTris.push(a, b, c);
    } else {
      finalTris.push(a, c, b);
    }
  }

  return finalTris;
}

export function createAsset(options = {}) {
  const w = Math.max(0.5, options.width ?? BOUNDS[0]);
  const h = Math.max(0.3, options.height ?? BOUNDS[1]);
  const d = Math.max(0.5, options.depth ?? BOUNDS[2]);
  const themeKey = THEMES[options.theme] ? options.theme : 'meadow';
  const theme = THEMES[themeKey];

  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const minDim = Math.min(w, d);
  const rng = makeRng(hashSeed(w, h, d, themeKey, options.seed));

  // Random phases for organic perimeter lobes & macro terrain waves
  const lp1 = rng() * Math.PI * 2;
  const lp2 = rng() * Math.PI * 2;
  const lp3 = rng() * Math.PI * 2;
  const lp4 = rng() * Math.PI * 2;
  const tp1 = rng() * Math.PI * 2;
  const tp2 = rng() * Math.PI * 2;
  const tp3 = rng() * Math.PI * 2;
  const tp4 = rng() * Math.PI * 2;

  // 1. Organic non-square perimeter evaluator (superellipse + smooth seeded edge lobes)
  const superP = 3.1;
  const evalRimRaw = (theta) => {
    const ux = Math.cos(theta);
    const uz = -Math.sin(theta);
    const rBase = Math.pow(Math.pow(Math.abs(ux), superP) + Math.pow(Math.abs(uz), superP), -1 / superP);
    const bx = ux * rBase * halfW;
    const bz = uz * rBase * halfD;

    const lobeAng =
      0.024 * Math.sin(theta * 3 + lp1) +
      0.017 * Math.cos(theta * 5 + lp2) +
      0.011 * Math.sin(theta * 7 + lp3);
    const lobeSpatial =
      0.018 * Math.sin(bx * 0.42 + lp2) * Math.cos(bz * 0.36 + lp4) +
      0.013 * Math.cos(bz * 0.28 - bx * 0.31 + lp1);
    const scale = clamp(0.918 + lobeAng + lobeSpatial, 0.82, 0.975);
    return [bx * scale, bz * scale];
  };

  // Sample perimeter evenly by arc length
  const denseCount = 256;
  const denseX = new Float64Array(denseCount + 1);
  const denseZ = new Float64Array(denseCount + 1);
  const cumLen = new Float64Array(denseCount + 1);
  for (let i = 0; i <= denseCount; i++) {
    const t = (i / denseCount) * Math.PI * 2;
    const [px, pz] = evalRimRaw(t);
    denseX[i] = px;
    denseZ[i] = pz;
    if (i > 0) {
      cumLen[i] = cumLen[i - 1] + Math.hypot(px - denseX[i - 1], pz - denseZ[i - 1]);
    }
  }
  const perimLen = cumLen[denseCount];

  // Grid spacing scales gracefully with island area so 22x66 stays well under 5k triangles
  const area = w * d;
  const ds = clamp(Math.sqrt(area) / 22.0, 0.58, 1.72);
  const dsRim = clamp(ds * 1.05, 0.62, 1.85);
  const P = clamp(Math.round(perimLen / dsRim), 22, 108);

  const rimX = new Float64Array(P);
  const rimZ = new Float64Array(P);
  let cursor = 0;
  for (let k = 0; k < P; k++) {
    const target = (k / P) * perimLen;
    while (cursor < denseCount - 1 && cumLen[cursor + 1] < target) cursor++;
    const segLen = Math.max(1e-9, cumLen[cursor + 1] - cumLen[cursor]);
    const f = clamp((target - cumLen[cursor]) / segLen, 0, 1);
    rimX[k] = denseX[cursor] + (denseX[cursor + 1] - denseX[cursor]) * f;
    rimZ[k] = denseZ[cursor] + (denseZ[cursor + 1] - denseZ[cursor]) * f;
  }

  // Compute smooth inward unit normals along Ring 0
  const inX = new Float64Array(P);
  const inZ = new Float64Array(P);
  for (let k = 0; k < P; k++) {
    const kPrev = (k + P - 1) % P;
    const kNext = (k + 1) % P;
    const tx = rimX[kNext] - rimX[kPrev];
    const tz = rimZ[kNext] - rimZ[kPrev];
    // Perimeter goes CCW viewed from +Y -> inward normal in (x, z) is (tz, -tx)
    let nx = tz;
    let nz = -tx;
    const nLen = Math.hypot(nx, nz) || 1;
    nx /= nLen;
    nz /= nLen;
    // Ensure pointing toward origin
    if (nx * (-rimX[k]) + nz * (-rimZ[k]) < 0) {
      nx = -nx;
      nz = -nz;
    }
    inX[k] = nx;
    inZ[k] = nz;
  }

  // Build 3 concentric roll-off rings inside Ring 0 (outer ~1.2-1.8m roll-off band)
  const rollWidth = clamp(minDim * 0.145, 0.52, 1.75);
  const makeInsetRing = (distRatio, jitterScale = 0) => {
    const rx = new Float64Array(P);
    const rz = new Float64Array(P);
    const dist = rollWidth * distRatio;
    for (let k = 0; k < P; k++) {
      const j = jitterScale > 0 ? (rng() - 0.5) * jitterScale : 0;
      const dEff = Math.max(0.03, dist + j);
      rx[k] = clamp(rimX[k] + inX[k] * dEff, -halfW * 0.97, halfW * 0.97);
      rz[k] = clamp(rimZ[k] + inZ[k] * dEff, -halfD * 0.97, halfD * 0.97);
    }
    // 2 light smoothing passes so inward offsets never pinch on tight curves
    for (let pass = 0; pass < 2; pass++) {
      const sx = new Float64Array(P);
      const sz = new Float64Array(P);
      for (let k = 0; k < P; k++) {
        const kp = (k + P - 1) % P;
        const kn = (k + 1) % P;
        sx[k] = rx[k] * 0.64 + (rx[kp] + rx[kn]) * 0.18;
        sz[k] = rz[k] * 0.64 + (rz[kp] + rz[kn]) * 0.18;
      }
      rx.set(sx);
      rz.set(sz);
    }
    return { x: rx, z: rz };
  };

  const ring05 = makeInsetRing(0.16, rollWidth * 0.03);
  const ring1 = makeInsetRing(0.47, rollWidth * 0.05);
  const ring2 = makeInsetRing(1.00, rollWidth * 0.06); // roll-off shoulder (t = 0)

  // 2. Two-scale curved terrain height evaluator (macro hills + curved edge roll-off + micro jitter)
  const sizeFactor = clamp((minDim - 2.0) / 5.8, 0.28, 1.0);
  const heightFactor = clamp((h - 0.55) / 2.1, 0.28, 1.0);
  const macroAmp = clamp(0.46 * Math.min(sizeFactor, heightFactor), 0.12, 0.46);
  const rimDropMax = clamp(0.58 * clamp((h - 0.5) / 2.0, 0.32, 1.0) * clamp(minDim / 6.0, 0.45, 1.0), 0.18, 0.64);
  const microAmp = clamp(ds * 0.065, 0.025, 0.048);

  const evalMacroHeight = (x, z, rollT, jitter = 0) => {
    let wave = 0;
    if (themeKey === 'desert') {
      const ph = x * 0.40 + z * 0.54 + tp1;
      wave = macroAmp * (
        0.54 * Math.sin(ph)
        + 0.13 * Math.sin(2 * ph)
        + 0.22 * Math.cos(x * 0.68 + z * 0.82 + tp2)
        + 0.14 * Math.sin(x * 0.31 - z * 0.42 + tp3)
      );
    } else if (themeKey === 'winter') {
      wave = macroAmp * (
        0.56 * Math.sin(x * 0.40 + tp1) * Math.cos(z * 0.38 + tp2)
        + 0.28 * Math.sin(x * 0.68 + z * 0.54 + tp3)
        + 0.16 * Math.cos(x * 0.85 - z * 0.78 + tp4)
      );
    } else {
      wave = macroAmp * (
        0.58 * Math.sin(x * 0.45 + tp1) * Math.cos(z * 0.40 + tp2)
        + 0.28 * Math.sin(x * 0.72 - z * 0.58 + tp3)
        + 0.14 * Math.cos(x * 0.90 + z * 0.80 + tp4)
      );
    }

    const damp = 1 - 0.52 * rollT * rollT;
    const rollCurve = 0.55 * (1 - Math.sqrt(Math.max(0, 1 - rollT * rollT))) + 0.45 * Math.pow(rollT, 2.1);
    const rimRipple = rollT > 0 ? -0.05 * rimDropMax * rollT * Math.sin(Math.atan2(z, x) * 5 + tp3) : 0;
    const yVal = h + wave * damp - rimDropMax * rollCurve + rimRipple + jitter;
    return Math.max(h * 0.44, yVal);
  };

  // Compute Y for the 4 perimeter rings
  const rimY = new Float64Array(P);
  const ring05Y = new Float64Array(P);
  const ring1Y = new Float64Array(P);
  const ring2Y = new Float64Array(P);
  for (let k = 0; k < P; k++) {
    rimY[k] = evalMacroHeight(rimX[k], rimZ[k], 1.0, (rng() - 0.5) * microAmp * 0.55);
    ring05Y[k] = evalMacroHeight(ring05.x[k], ring05.z[k], 0.84, (rng() - 0.5) * microAmp * 0.7);
    ring1Y[k] = evalMacroHeight(ring1.x[k], ring1.z[k], 0.53, (rng() - 0.5) * microAmp * 0.85);
    ring2Y[k] = evalMacroHeight(ring2.x[k], ring2.z[k], 0.0, (rng() - 0.5) * microAmp * 1.1);
  }

  // Generate interior jittered vertices strictly inside Ring 2
  let r2MinX = Infinity, r2MaxX = -Infinity, r2MinZ = Infinity, r2MaxZ = -Infinity;
  for (let k = 0; k < P; k++) {
    if (ring2.x[k] < r2MinX) r2MinX = ring2.x[k];
    if (ring2.x[k] > r2MaxX) r2MaxX = ring2.x[k];
    if (ring2.z[k] < r2MinZ) r2MinZ = ring2.z[k];
    if (ring2.z[k] > r2MaxZ) r2MaxZ = ring2.z[k];
  }

  const intX = [];
  const intZ = [];
  const minClearSq = (ds * 0.52) * (ds * 0.52);
  const rowStep = ds * 0.88;
  let rowIdx = 0;
  for (let gz = r2MinZ + rowStep * 0.5; gz <= r2MaxZ - rowStep * 0.3; gz += rowStep) {
    const stagger = (rowIdx & 1) ? ds * 0.5 : 0;
    rowIdx++;
    for (let gx = r2MinX + ds * 0.4 + stagger; gx <= r2MaxX - ds * 0.3; gx += ds) {
      const px = gx + (rng() - 0.5) * ds * 0.68;
      const pz = gz + (rng() - 0.5) * rowStep * 0.68;
      if (!pointInPoly(px, pz, ring2.x, ring2.z)) continue;
      if (distSqToSegments(px, pz, ring2.x, ring2.z) < minClearSq) continue;
      intX.push(px);
      intZ.push(pz);
    }
  }

  // Combine Ring 2 (0..P-1) + Interior (P..N-1) and Delaunay-triangulate
  const N = P + intX.length;
  const delX = new Float64Array(N);
  const delZ = new Float64Array(N);
  const delY = new Float64Array(N);
  for (let k = 0; k < P; k++) {
    delX[k] = ring2.x[k];
    delZ[k] = ring2.z[k];
    delY[k] = ring2Y[k];
  }
  for (let i = 0; i < intX.length; i++) {
    const idx = P + i;
    delX[idx] = intX[i];
    delZ[idx] = intZ[i];
    delY[idx] = evalMacroHeight(intX[i], intZ[i], 0.0, (rng() - 0.5) * microAmp * 2.0);
  }

  const intTris = triangulateInteriorDelaunay(delX, delZ, ring2.x, ring2.z);

  // Triangle buffer helpers
  const positions = [];
  const colors = [];
  const topTriList = [];
  const tmpColor = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const tmpHsl = { h: 0, s: 0, l: 0 };

  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, baseHex, shadeJitter = 0.045, hueJitter = 0.015, customColorFn = null) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);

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
    const lShift = sunDot * 0.048 + (rng() - 0.5) * shadeJitter;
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

  const yLowRef = h - Math.max(macroAmp, rimDropMax * 0.75);
  const ySpanRef = Math.max(0.05, h + macroAmp - yLowRef);
  const topColorFn = (avgY) => (col) => {
    const t = clamp((avgY - yLowRef) / ySpanRef, 0, 1);
    tmpColorB.setHex(t > 0.5 ? theme.topHighHex : theme.topLowHex);
    col.lerp(tmpColorB, Math.abs(t - 0.5) * 0.56);
  };

  const pushTopTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const pal = theme.topPalette;
    const hex = pal[Math.floor(rng() * pal.length)];
    const avgY = (ay + by + cy) / 3;
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, hex, 0.055, 0.018, topColorFn(avgY));
    topTriList.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };

  // Emit interior Delaunay top triangles
  for (let i = 0; i < intTris.length; i += 3) {
    const a = intTris[i], b = intTris[i + 1], c = intTris[i + 2];
    pushTopTri(
      delX[a], delY[a], delZ[a],
      delX[b], delY[b], delZ[b],
      delX[c], delY[c], delZ[c]
    );
  }

  // Emit 3 curved edge roll-off bands (Ring 2 -> Ring 1 -> Ring 0.5 -> Ring 0)
  const emitTopBand = (innerX, innerY, innerZ, outerX, outerY, outerZ, bandSeed) => {
    for (let k = 0; k < P; k++) {
      const kn = (k + 1) % P;
      const ax = innerX[k], ay = innerY[k], az = innerZ[k];
      const bx = outerX[k], by = outerY[k], bz = outerZ[k];
      const cx = outerX[kn], cy = outerY[kn], cz = outerZ[kn];
      const dx = innerX[kn], dy = innerY[kn], dz = innerZ[kn];
      if ((k + bandSeed) % 2 === 0) {
        pushTopTri(ax, ay, az, bx, by, bz, cx, cy, cz);
        pushTopTri(ax, ay, az, cx, cy, cz, dx, dy, dz);
      } else {
        pushTopTri(ax, ay, az, bx, by, bz, dx, dy, dz);
        pushTopTri(dx, dy, dz, bx, by, bz, cx, cy, cz);
      }
    }
  };
  emitTopBand(ring2.x, ring2Y, ring2.z, ring1.x, ring1Y, ring1.z, 0);
  emitTopBand(ring1.x, ring1Y, ring1.z, ring05.x, ring05Y, ring05.z, 1);
  emitTopBand(ring05.x, ring05Y, ring05.z, rimX, rimY, rimZ, 0);

  // 3. Overhanging biome cap lip -> recessed soffit -> tapered dirt/rock underside
  const overhang = clamp(minDim * 0.045, 0.14, 0.30);
  const lipDropBase = clamp(h * 0.09, 0.08, 0.28) * theme.lipDropScale;
  const tipOffsetX = clamp((rng() - 0.5) * w * 0.11, -halfW * 0.45, halfW * 0.45);
  const tipOffsetZ = clamp((rng() - 0.5) * d * 0.11, -halfD * 0.45, halfD * 0.45);
  const c1 = rng() * Math.PI * 2;
  const c2 = rng() * Math.PI * 2;

  // Ring layout around P:
  // 0: CapRim (rimX, rimY, rimZ)
  // 1: LipOuter (chunky overhanging biome lip / scalloped tufts / snow eaves)
  // 2: LipInner (recessed overhang soffit tucked inward by `overhang`)
  // 3..7: 5 tapered body strata rings down to root neck
  const ringCount = 8;
  const rx = new Float64Array(ringCount * P);
  const ry = new Float64Array(ringCount * P);
  const rz = new Float64Array(ringCount * P);

  for (let k = 0; k < P; k++) {
    const x0 = rimX[k], y0 = rimY[k], z0 = rimZ[k];
    const nx = inX[k], nz = inZ[k];
    const theta = Math.atan2(z0 / halfD, x0 / halfW);
    const cragA = Math.sin(theta * 5 + c1) * 0.55 + Math.cos(theta * 9 + c2) * 0.45;
    const cragB = Math.sin(theta * 7 - c2) * 0.6 + (rng() - 0.5) * 0.55;
    const scallop = clamp(0.5 + 0.38 * Math.sin(k * 1.45 + c1) + (rng() - 0.5) * 0.48, 0, 1);

    // 0: CapRim
    rx[k] = x0;
    ry[k] = y0;
    rz[k] = z0;

    // 1: LipOuter (overhanging biome edge with scalloped low-poly tufts/eaves)
    const flare = (0.015 + 0.045 * scallop) * theme.lipFlareScale;
    const lipDrop = lipDropBase * (0.68 + 0.72 * scallop);
    const y1 = Math.max(h * 0.36, Math.min(y0 - 0.025 * h, y0 - lipDrop));
    rx[P + k] = clamp(x0 - nx * flare, -halfW * 0.992, halfW * 0.992);
    ry[P + k] = y1;
    rz[P + k] = clamp(z0 - nz * flare, -halfD * 0.992, halfD * 0.992);

    // 2: LipInner (recessed underside soffit creating genuine 0.18-0.32m overhang)
    const oh = overhang * (0.85 + 0.3 * rng());
    const y2 = Math.min(y0 - 0.015 * h, y1 + 0.025);
    rx[2 * P + k] = clamp(x0 + nx * oh, -halfW * 0.95, halfW * 0.95);
    ry[2 * P + k] = y2;
    rz[2 * P + k] = clamp(z0 + nz * oh, -halfD * 0.95, halfD * 0.95);

    // Helper to taper from LipInner toward bottom tip (tipOffsetX, 0, tipOffsetZ)
    const taperFromInner = (tFrac, crag, jit) => {
      const ix = rx[2 * P + k];
      const iz = rz[2 * P + k];
      const frac = clamp(tFrac + crag * 0.065 + jit, 0.06, 1.02);
      return [
        clamp(tipOffsetX + (ix - tipOffsetX) * frac, -halfW * 0.95, halfW * 0.95),
        clamp(tipOffsetZ + (iz - tipOffsetZ) * frac, -halfD * 0.95, halfD * 0.95),
      ];
    };

    // 3: Upper dirt / terracotta / frozen dirt
    const [x3, z3] = taperFromInner(0.91, cragA, (rng() - 0.5) * 0.035);
    const y3 = Math.max(h * 0.30, Math.min(y2 - 0.02 * h, h * (0.64 + 0.045 * cragB)));
    rx[3 * P + k] = x3; ry[3 * P + k] = y3; rz[3 * P + k] = z3;

    // 4: Mid-upper body
    const [x4, z4] = taperFromInner(0.75, cragB, (rng() - 0.5) * 0.05);
    const y4 = Math.max(h * 0.22, Math.min(y3 - 0.02 * h, h * (0.49 + 0.055 * cragA)));
    rx[4 * P + k] = x4; ry[4 * P + k] = y4; rz[4 * P + k] = z4;

    // 5: Mid body
    const [x5, z5] = taperFromInner(0.55, cragA, (rng() - 0.5) * 0.055);
    const y5 = Math.max(h * 0.14, Math.min(y4 - 0.02 * h, h * (0.33 + 0.05 * cragB)));
    rx[5 * P + k] = x5; ry[5 * P + k] = y5; rz[5 * P + k] = z5;

    // 6: Lower rock
    const [x6, z6] = taperFromInner(0.32, cragB, (rng() - 0.5) * 0.045);
    const y6 = Math.max(h * 0.07, Math.min(y5 - 0.02 * h, h * (0.17 + 0.04 * cragA)));
    rx[6 * P + k] = x6; ry[6 * P + k] = y6; rz[6 * P + k] = z6;

    // 7: Root neck just above y = 0 tip
    const [x7, z7] = taperFromInner(0.12, cragA * 0.5, (rng() - 0.5) * 0.025);
    const y7 = Math.max(h * 0.02, Math.min(y6 - 0.015 * h, h * (0.06 + 0.02 * cragB)));
    rx[7 * P + k] = x7; ry[7 * P + k] = y7; rz[7 * P + k] = z7;
  }

  // Build side bands between rings (CCW outward)
  for (let r = 0; r < ringCount - 1; r++) {
    const baseA = r * P;
    const baseB = (r + 1) * P;
    const pal = r === 0
      ? theme.lipPalette
      : r === 1
        ? theme.soffitPalette
        : theme.bodyStrata[Math.min(theme.bodyStrata.length - 1, r - 2)];

    for (let k = 0; k < P; k++) {
      const kNext = (k + 1) % P;
      const ax = rx[baseA + k], ay = ry[baseA + k], az = rz[baseA + k];
      const bx = rx[baseB + k], by = ry[baseB + k], bz = rz[baseB + k];
      const cx = rx[baseB + kNext], cy = ry[baseB + kNext], cz = rz[baseB + kNext];
      const dx = rx[baseA + kNext], dy = ry[baseA + kNext], dz = rz[baseA + kNext];

      const hex1 = pal[Math.floor(rng() * pal.length)];
      const hex2 = pal[Math.floor(rng() * pal.length)];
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
  const bottomPal = theme.bodyStrata[theme.bodyStrata.length - 1];
  const neckBase = (ringCount - 1) * P;
  for (let k = 0; k < P; k++) {
    const kNext = (k + 1) % P;
    const hex = bottomPal[Math.floor(rng() * bottomPal.length)];
    pushTri(
      rx[neckBase + k], ry[neckBase + k], rz[neckBase + k],
      tipOffsetX, 0, tipOffsetZ,
      rx[neckBase + kNext], ry[neckBase + kNext], rz[neckBase + kNext],
      hex, 0.055, 0.012
    );
  }

  // Secondary craggy rock spires on the underside
  const spireCount = clamp(Math.round((w + d) / 10), 2, 5);
  for (let s = 0; s < spireCount; s++) {
    const ang = (s / spireCount) * Math.PI * 2 + rng() * 0.9;
    const radialDist = 0.36 + rng() * 0.22;
    const sx = clamp(Math.cos(ang) * halfW * radialDist + tipOffsetX * 0.25, -halfW * 0.72, halfW * 0.72);
    const sz = clamp(Math.sin(ang) * halfD * radialDist + tipOffsetZ * 0.25, -halfD * 0.72, halfD * 0.72);
    const topY = h * (0.58 + rng() * 0.08);
    const midY = h * (0.31 + rng() * 0.09);
    const tipY = clamp(h * (0.09 + rng() * 0.14), 0.04, midY - 0.08);
    const rad = minDim * (0.058 + rng() * 0.036);
    const sides = 5;

    const ringTopX = new Float64Array(sides);
    const ringTopZ = new Float64Array(sides);
    const ringMidX = new Float64Array(sides);
    const ringMidZ = new Float64Array(sides);
    for (let v = 0; v < sides; v++) {
      const va = (v / sides) * Math.PI * 2 + rng() * 0.25;
      const rT = rad * (0.85 + rng() * 0.3);
      const rM = rad * (0.55 + rng() * 0.22);
      ringTopX[v] = clamp(sx + Math.cos(va) * rT, -halfW * 0.88, halfW * 0.88);
      ringTopZ[v] = clamp(sz + Math.sin(va) * rT, -halfD * 0.88, halfD * 0.88);
      ringMidX[v] = clamp(sx + Math.cos(va) * rM, -halfW * 0.88, halfW * 0.88);
      ringMidZ[v] = clamp(sz + Math.sin(va) * rM, -halfD * 0.88, halfD * 0.88);
    }
    const sTipX = clamp(sx + (rng() - 0.5) * rad * 0.35, -halfW * 0.86, halfW * 0.86);
    const sTipZ = clamp(sz + (rng() - 0.5) * rad * 0.35, -halfD * 0.86, halfD * 0.86);

    const palMid = theme.bodyStrata[2];
    const palLow = theme.bodyStrata[4];
    for (let v = 0; v < sides; v++) {
      const vn = (v + 1) % sides;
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

  // Winter theme: small hanging faceted icicles along the sculpted snow eaves
  if (themeKey === 'winter') {
    const iciclePos = [];
    const icicleCols = [];
    const icicleCount = clamp(Math.round(P * 0.42), 10, 36);
    const step = Math.max(1, Math.floor(P / icicleCount));

    const pushIcicleTri = (ax, ay, az, bx, by, bz, cx, cy, cz, hex) => {
      iciclePos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const fnx = aby * acz - abz * acy;
      const fny = abz * acx - abx * acz;
      const fnz = abx * acy - aby * acx;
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
      if (rng() < 0.16) continue;
      const baseX = (rx[P + k] + rx[2 * P + k]) * 0.5;
      const baseZ = (rz[P + k] + rz[2 * P + k]) * 0.5;
      const baseY = ry[P + k] + 0.04;
      const len = clamp(h * (0.10 + rng() * 0.12), 0.15, 0.56);
      const tipY = Math.max(0.05, baseY - len);
      if (baseY - tipY < 0.08) continue;

      const rad = clamp(minDim * 0.012, 0.032, 0.088) * (0.75 + rng() * 0.5);
      const sides = 4;
      const rot = rng() * Math.PI * 2;
      const ix = new Float64Array(sides);
      const iz = new Float64Array(sides);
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
        emissiveIntensity: 0.16,
        flatShading: true,
      });
      const iceMesh = new THREE.Mesh(iceGeo, iceMat);
      iceMesh.castShadow = true;
      iceMesh.receiveShadow = true;
      group.add(iceMesh);
    }
  }

  // Build spatial grid acceleration for exact O(1) getSurfaceY lookup (zero per-frame allocations)
  const topTriData = new Float32Array(topTriList);
  const numTopTris = topTriList.length / 9;

  let minTopX = Infinity, maxTopX = -Infinity, minTopZ = Infinity, maxTopZ = -Infinity;
  for (let k = 0; k < P; k++) {
    if (rimX[k] < minTopX) minTopX = rimX[k];
    if (rimX[k] > maxTopX) maxTopX = rimX[k];
    if (rimZ[k] < minTopZ) minTopZ = rimZ[k];
    if (rimZ[k] > maxTopZ) maxTopZ = rimZ[k];
  }
  minTopX -= 1e-4; maxTopX += 1e-4;
  minTopZ -= 1e-4; maxTopZ += 1e-4;

  const sgNx = clamp(Math.ceil(w / Math.max(0.75, ds)), 4, 48);
  const sgNz = clamp(Math.ceil(d / Math.max(0.75, ds)), 4, 64);
  const sgCount = sgNx * sgNz;
  const cellCounts = new Int32Array(sgCount);

  for (let t = 0; t < numTopTris; t++) {
    const b = t * 9;
    const txMin = Math.min(topTriData[b], topTriData[b + 3], topTriData[b + 6]) - 1e-4;
    const txMax = Math.max(topTriData[b], topTriData[b + 3], topTriData[b + 6]) + 1e-4;
    const tzMin = Math.min(topTriData[b + 2], topTriData[b + 5], topTriData[b + 8]) - 1e-4;
    const tzMax = Math.max(topTriData[b + 2], topTriData[b + 5], topTriData[b + 8]) + 1e-4;

    const i0 = clamp(Math.floor(((txMin + halfW) / w) * sgNx), 0, sgNx - 1);
    const i1 = clamp(Math.floor(((txMax + halfW) / w) * sgNx), 0, sgNx - 1);
    const j0 = clamp(Math.floor(((tzMin + halfD) / d) * sgNz), 0, sgNz - 1);
    const j1 = clamp(Math.floor(((tzMax + halfD) / d) * sgNz), 0, sgNz - 1);

    for (let cj = j0; cj <= j1; cj++) {
      for (let ci = i0; ci <= i1; ci++) {
        cellCounts[cj * sgNx + ci]++;
      }
    }
  }

  const cellStart = new Int32Array(sgCount + 1);
  for (let c = 0; c < sgCount; c++) {
    cellStart[c + 1] = cellStart[c] + cellCounts[c];
  }
  const cellTris = new Int32Array(cellStart[sgCount]);
  const cellWrite = new Int32Array(sgCount);

  for (let t = 0; t < numTopTris; t++) {
    const b = t * 9;
    const txMin = Math.min(topTriData[b], topTriData[b + 3], topTriData[b + 6]) - 1e-4;
    const txMax = Math.max(topTriData[b], topTriData[b + 3], topTriData[b + 6]) + 1e-4;
    const tzMin = Math.min(topTriData[b + 2], topTriData[b + 5], topTriData[b + 8]) - 1e-4;
    const tzMax = Math.max(topTriData[b + 2], topTriData[b + 5], topTriData[b + 8]) + 1e-4;

    const i0 = clamp(Math.floor(((txMin + halfW) / w) * sgNx), 0, sgNx - 1);
    const i1 = clamp(Math.floor(((txMax + halfW) / w) * sgNx), 0, sgNx - 1);
    const j0 = clamp(Math.floor(((tzMin + halfD) / d) * sgNz), 0, sgNz - 1);
    const j1 = clamp(Math.floor(((tzMax + halfD) / d) * sgNz), 0, sgNz - 1);

    for (let cj = j0; cj <= j1; cj++) {
      for (let ci = i0; ci <= i1; ci++) {
        const cell = cj * sgNx + ci;
        cellTris[cellStart[cell] + cellWrite[cell]++] = t;
      }
    }
  }

  group.userData.getSurfaceY = (localX, localZ) => {
    if (!Number.isFinite(localX) || !Number.isFinite(localZ)) return null;
    if (localX < minTopX || localX > maxTopX || localZ < minTopZ || localZ > maxTopZ) return null;

    const ci = clamp(Math.floor(((localX + halfW) / w) * sgNx), 0, sgNx - 1);
    const cj = clamp(Math.floor(((localZ + halfD) / d) * sgNz), 0, sgNz - 1);
    const cell = cj * sgNx + ci;
    const start = cellStart[cell];
    const end = cellStart[cell + 1];

    for (let k = start; k < end; k++) {
      const b = cellTris[k] * 9;
      const y = pointInTriHeight(
        localX, localZ,
        topTriData[b], topTriData[b + 1], topTriData[b + 2],
        topTriData[b + 3], topTriData[b + 4], topTriData[b + 5],
        topTriData[b + 6], topTriData[b + 7], topTriData[b + 8]
      );
      if (y !== null) return y;
    }
    return null;
  };

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };

  return group;
}
