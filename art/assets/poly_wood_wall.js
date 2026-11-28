import * as THREE from 'three';

const BOUNDS = [18, 5, 0.32]; // PIVOT: bottom_center

// Weathered winter timber & snow palette (Contract §9 biome palette)
const PLANK_COLORS = [
  0x6b472b,
  0x5e3e26,
  0x744f32,
  0x543823,
  0x65452e,
  0x4f3626,
  0x6f4b30,
];
const STRAP_PLANK_COLORS = [
  0x583b24,
  0x4c331f,
  0x614229,
];
const TIMBER_COLORS = [
  0x332216,
  0x2b1c12,
  0x3a281a,
  0x261810,
];
const BACKING_COLOR = 0x1d130d;
const PEG_COLOR = 0x201610;
const SNOW_COLORS = [
  0xf3f9ff,
  0xe7f2fc,
  0xd8e8f8,
  0xc9ddf4,
];

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function makeBuffer() {
  return { pos: [], col: [] };
}

const _c = new THREE.Color();

function pushTri(buf, ax, ay, az, bx, by, bz, cx, cy, cz, colorHex, shadeJitter = 0, normalLight = true) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const acx = cx - ax;
  const acy = cy - ay;
  const acz = cz - az;

  let nx = aby * acz - abz * acy;
  let ny = abz * acx - abx * acz;
  let nz = abx * acy - aby * acx;
  const len = Math.hypot(nx, ny, nz);
  if (len < 1e-8) return;
  nx /= len;
  ny /= len;
  nz /= len;

  _c.setHex(colorHex);
  let shade = 1.0 + shadeJitter;
  if (normalLight) {
    // Subtle directional facet differentiation baked into per-face color
    shade *= 0.90 + 0.12 * ny + 0.04 * Math.abs(nz) - 0.03 * Math.abs(nx);
  }
  shade = clamp(shade, 0.72, 1.12);
  const r = clamp(_c.r * shade, 0, 1);
  const g = clamp(_c.g * shade, 0, 1);
  const b = clamp(_c.b * shade, 0, 1);

  buf.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  buf.col.push(r, g, b, r, g, b, r, g, b);
}

function pushQuad(buf, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, colorHex, rng, jitterAmp = 0.03, flipDiag = false) {
  const j1 = (rng() - 0.5) * jitterAmp;
  const j2 = (rng() - 0.5) * jitterAmp;
  if (!flipDiag) {
    pushTri(buf, ax, ay, az, bx, by, bz, cx, cy, cz, colorHex, j1);
    pushTri(buf, ax, ay, az, cx, cy, cz, dx, dy, dz, colorHex, j2);
  } else {
    pushTri(buf, ax, ay, az, bx, by, bz, dx, dy, dz, colorHex, j1);
    pushTri(buf, bx, by, bz, cx, cy, cz, dx, dy, dz, colorHex, j2);
  }
}

/**
 * Adds a chamfered 8-sided prism beam between p0 and p1.
 * Ring traverses +u -> +v -> -u -> -v where u x v = axis, ensuring outward CCW normals.
 */
function addChamferedBeam(buf, p0, p1, halfU, halfV, chamU, chamV, colorHex, rng, opts = {}) {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return;

  const ax = dx / len;
  const ay = dy / len;
  const az = dz / len;

  // Reference normal is +Z unless beam is parallel to Z
  let rx = 0;
  let ry = 0;
  let rz = 1;
  if (Math.abs(az) > 0.96) {
    rx = 0;
    ry = 1;
    rz = 0;
  }

  // u = normalize(ref x axis)
  let ux = ry * az - rz * ay;
  let uy = rz * ax - rx * az;
  let uz = rx * ay - ry * ax;
  const uLen = Math.hypot(ux, uy, uz);
  ux /= uLen;
  uy /= uLen;
  uz /= uLen;

  // v = axis x u (ensures u x v = axis)
  const vx = ay * uz - az * uy;
  const vy = az * ux - ax * uz;
  const vz = ax * uy - ay * ux;

  const cu = clamp(chamU, 0.001, halfU * 0.65);
  const cv = clamp(chamV, 0.001, halfV * 0.65);
  const endScaleU = opts.endScaleU ?? 1;
  const endScaleV = opts.endScaleV ?? 1;

  // 8-gon local coords (u, v) in CCW order (+u -> +v -> -u -> -v)
  const ringUV = [
    [halfU, -halfV + cv],
    [halfU, halfV - cv],
    [halfU - cu, halfV],
    [-halfU + cu, halfV],
    [-halfU, halfV - cv],
    [-halfU, -halfV + cv],
    [-halfU + cu, -halfV],
    [halfU - cu, -halfV],
  ];

  const r0 = new Float32Array(24);
  const r1 = new Float32Array(24);
  for (let i = 0; i < 8; i++) {
    const lu0 = ringUV[i][0];
    const lv0 = ringUV[i][1];
    r0[i * 3] = p0[0] + ux * lu0 + vx * lv0;
    r0[i * 3 + 1] = p0[1] + uy * lu0 + vy * lv0;
    r0[i * 3 + 2] = p0[2] + uz * lu0 + vz * lv0;

    const lu1 = lu0 * endScaleU;
    const lv1 = lv0 * endScaleV;
    r1[i * 3] = p1[0] + ux * lu1 + vx * lv1;
    r1[i * 3 + 1] = p1[1] + uy * lu1 + vy * lv1;
    r1[i * 3 + 2] = p1[2] + uz * lu1 + vz * lv1;
  }

  const jitter = opts.jitter ?? 0.035;
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const i3 = i * 3;
    const j3 = j * 3;
    pushQuad(
      buf,
      r0[i3], r0[i3 + 1], r0[i3 + 2],
      r0[j3], r0[j3 + 1], r0[j3 + 2],
      r1[j3], r1[j3 + 1], r1[j3 + 2],
      r1[i3], r1[i3 + 1], r1[i3 + 2],
      colorHex,
      rng,
      jitter,
      (i & 1) === 1
    );
  }

  if (opts.capStart !== false) {
    const c0x = p0[0];
    const c0y = p0[1];
    const c0z = p0[2];
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const i3 = i * 3;
      const j3 = j * 3;
      pushTri(
        buf,
        c0x, c0y, c0z,
        r0[j3], r0[j3 + 1], r0[j3 + 2],
        r0[i3], r0[i3 + 1], r0[i3 + 2],
        colorHex,
        (rng() - 0.5) * jitter
      );
    }
  }

  if (opts.capEnd !== false) {
    const peak = opts.endPeak ?? 0;
    const c1x = p1[0] + ax * peak;
    const c1y = p1[1] + ay * peak;
    const c1z = p1[2] + az * peak;
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const i3 = i * 3;
      const j3 = j * 3;
      pushTri(
        buf,
        c1x, c1y, c1z,
        r1[i3], r1[i3 + 1], r1[i3 + 2],
        r1[j3], r1[j3 + 1], r1[j3 + 2],
        colorHex,
        (rng() - 0.5) * jitter
      );
    }
  }
}

function addPlainBox(buf, cx, cy, cz, sx, sy, sz, colorHex, rng, jitter = 0.02) {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const x0 = cx - hx;
  const x1 = cx + hx;
  const y0 = cy - hy;
  const y1 = cy + hy;
  const z0 = cz - hz;
  const z1 = cz + hz;

  // +Z, -Z, +X, -X, +Y, -Y
  pushQuad(buf, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, colorHex, rng, jitter);
  pushQuad(buf, x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, colorHex, rng, jitter);
  pushQuad(buf, x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, colorHex, rng, jitter);
  pushQuad(buf, x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, colorHex, rng, jitter);
  pushQuad(buf, x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, colorHex, rng, jitter);
  pushQuad(buf, x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, colorHex, rng, jitter);
}

/**
 * Builds a closed faceted snow drift ribbon along X using consecutive N-point cross-section rings.
 * Rings must traverse top (+Z -> -Z) then bottom (-Z -> +Z) for outward normals.
 */
function addFacetedSnowRibbon(buf, slices, rng) {
  if (slices.length < 2) return;

  const pickSnow = (bias = 0) => {
    const idx = clamp(Math.floor((rng() * 0.7 + bias * 0.3) * SNOW_COLORS.length), 0, SNOW_COLORS.length - 1);
    return SNOW_COLORS[idx];
  };

  const nPts = slices[0].length;
  for (let k = 0; k < slices.length - 1; k++) {
    const a = slices[k];
    const b = slices[k + 1];
    for (let i = 0; i < nPts; i++) {
      const j = (i + 1) % nPts;
      const isTop = i < nPts - 2;
      const col = isTop ? pickSnow(i === 1 ? 0.0 : 0.4) : SNOW_COLORS[3];
      pushQuad(
        buf,
        a[j][0], a[j][1], a[j][2],
        a[i][0], a[i][1], a[i][2],
        b[i][0], b[i][1], b[i][2],
        b[j][0], b[j][1], b[j][2],
        col,
        rng,
        0.025,
        ((k + i) & 1) === 1
      );
    }
  }

  // Left end cap (-X normal) at slices[0]
  const first = slices[0];
  let c0x = 0, c0y = 0, c0z = 0;
  for (let i = 0; i < nPts; i++) {
    c0x += first[i][0];
    c0y += first[i][1];
    c0z += first[i][2];
  }
  c0x /= nPts; c0y /= nPts; c0z /= nPts;
  for (let i = 0; i < nPts; i++) {
    const j = (i + 1) % nPts;
    pushTri(
      buf,
      c0x, c0y, c0z,
      first[i][0], first[i][1], first[i][2],
      first[j][0], first[j][1], first[j][2],
      SNOW_COLORS[1],
      (rng() - 0.5) * 0.02
    );
  }

  // Right end cap (+X normal) at slices[last]
  const last = slices[slices.length - 1];
  let c1x = 0, c1y = 0, c1z = 0;
  for (let i = 0; i < nPts; i++) {
    c1x += last[i][0];
    c1y += last[i][1];
    c1z += last[i][2];
  }
  c1x /= nPts; c1y /= nPts; c1z /= nPts;
  for (let i = 0; i < nPts; i++) {
    const j = (i + 1) % nPts;
    pushTri(
      buf,
      c1x, c1y, c1z,
      last[j][0], last[j][1], last[j][2],
      last[i][0], last[i][1], last[i][2],
      SNOW_COLORS[1],
      (rng() - 0.5) * 0.02
    );
  }
}

function finalizeGeometry(buf, halfW, height, halfD) {
  const posArr = new Float32Array(buf.pos.length);
  for (let i = 0; i < buf.pos.length; i += 3) {
    posArr[i] = clamp(buf.pos[i], -halfW, halfW);
    posArr[i + 1] = clamp(buf.pos[i + 1], 0, height);
    posArr[i + 2] = clamp(buf.pos[i + 2], -halfD, halfD);
  }
  const colArr = new Float32Array(buf.col);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  geo.computeVertexNormals();
  return geo;
}

export function createAsset(options = {}) {
  const w = Math.max(0.6, options.width ?? BOUNDS[0]);
  const h = Math.max(0.8, options.height ?? BOUNDS[1]);
  const d = Math.max(0.08, options.depth ?? BOUNDS[2]);
  const snow = options.snow !== undefined ? Boolean(options.snow) : true;
  const seed = (options.seed ?? 2026) ^ Math.round(w * 37) ^ Math.round(h * 101);
  const rng = createRng(seed);

  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const snowAllowance = snow ? Math.min(0.24, h * 0.14) : 0;
  const topWoodY = h - snowAllowance;

  const woodBuf = makeBuffer();
  const snowBuf = makeBuffer();

  // 1. Dark recessed backing strip inside plank seams (prevents pinhole gaps)
  const backW = Math.max(0.2, w - 0.08);
  const backH = Math.max(0.2, topWoodY - 0.12);
  addPlainBox(woodBuf, 0, 0.04 + backH * 0.5, 0, backW, backH, d * 0.14, BACKING_COLOR, rng, 0.015);

  // 2. Vertical weathered wooden planks with beveled edges & chiseled tops
  const plankCount = clamp(Math.round(w / 0.45), 2, 56);
  const slotW = w / plankCount;
  const seamGap = Math.min(0.024, slotW * 0.08);
  const plankHalfU = (slotW - seamGap) * 0.5;
  const plankChamU = Math.min(0.024, plankHalfU * 0.18);
  const plankChamV = d * 0.075;

  for (let i = 0; i < plankCount; i++) {
    const px = -halfW + (i + 0.5) * slotW + (rng() - 0.5) * seamGap * 0.25;
    const pz = (rng() - 0.5) * d * 0.045;
    const plankHalfV = d * (0.20 + rng() * 0.032);
    const botY = 0.02 + rng() * 0.03;
    const peakTop = topWoodY - 0.05 - rng() * Math.min(0.09, h * 0.04);
    const color = PLANK_COLORS[Math.floor(rng() * PLANK_COLORS.length)];
    const chiselPeak = 0.018 + rng() * 0.025;

    addChamferedBeam(
      woodBuf,
      [px, botY, pz],
      [px, Math.max(botY + 0.2, peakTop - chiselPeak), pz],
      plankHalfU,
      plankHalfV,
      plankChamU,
      plankChamV,
      color,
      rng,
      {
        capStart: false,
        capEnd: true,
        endPeak: chiselPeak,
        endScaleU: 0.94,
        endScaleV: 0.84,
        jitter: 0.045,
      }
    );
  }

  // 3. Support posts & bay layout
  const bayCount = Math.max(1, Math.round(w / 3.2));
  const postW = Math.min(0.24, w / (bayCount * 4.5));
  const postHalfU = postW * 0.5;
  const postXList = [];
  for (let b = 0; b <= bayCount; b++) {
    const t = b / bayCount;
    postXList.push(-halfW + postHalfU + t * (w - postW));
  }

  const postHalfV = d * 0.465;
  const postChamU = Math.min(0.025, postHalfU * 0.22);
  const postChamV = d * 0.08;
  const plinthH = Math.min(0.26, h * 0.10);
  const postTopBase = topWoodY - (snow ? 0.03 : 0.05);

  for (let b = 0; b <= bayCount; b++) {
    const px = postXList[b];
    const postCol = TIMBER_COLORS[b % TIMBER_COLORS.length];

    // Base plinth foot
    addChamferedBeam(
      woodBuf,
      [px, 0, 0],
      [px, plinthH, 0],
      Math.min(postHalfU * 1.18, halfW - Math.abs(px) || postHalfU),
      d * 0.485,
      postChamU,
      postChamV,
      postCol,
      rng,
      { capStart: false, capEnd: true, endScaleU: 0.92, endScaleV: 0.94, jitter: 0.03 }
    );

    // Main post shaft with faceted pyramid cap
    addChamferedBeam(
      woodBuf,
      [px, plinthH - 0.02, 0],
      [px, postTopBase, 0],
      postHalfU,
      postHalfV,
      postChamU,
      postChamV,
      postCol,
      rng,
      { capStart: false, capEnd: true, endPeak: snow ? 0.03 : 0.048, endScaleU: 0.88, endScaleV: 0.88, jitter: 0.035 }
    );
  }

  // 4. Horizontal crossbeams (bottom sill, middle rail, top header) + horizontal weathered plank strakes
  const sillY = Math.min(0.14, h * 0.06);
  const midRailY = h * 0.50;
  const headerY = topWoodY - Math.min(0.17, h * 0.08);
  const railHalfV = d * 0.425;
  const railHalfU = Math.min(0.095, h * 0.045);

  // Horizontal strake planks flanking vertical boards on front (+Z) & back (-Z)
  const strakeY1 = h * 0.27;
  const strakeY2 = h * 0.72;
  const strakeHalfU = Math.min(0.11, h * 0.042);
  const strakeHalfV = d * 0.055;
  const strakeZ = d * 0.28; // spans [0.225d, 0.335d], strictly outside vertical planks & inside crossbeams

  const midLedges = [];
  const sillLedges = [];

  for (let b = 0; b < bayCount; b++) {
    const xL = postXList[b] + postHalfU * 0.72;
    const xR = postXList[b + 1] - postHalfU * 0.72;
    if (xR - xL < 0.12) continue;

    // Horizontal weathered plank strakes (front + back)
    const strakeColA = STRAP_PLANK_COLORS[Math.floor(rng() * STRAP_PLANK_COLORS.length)];
    const strakeColB = STRAP_PLANK_COLORS[Math.floor(rng() * STRAP_PLANK_COLORS.length)];
    for (const side of [-1, 1]) {
      addChamferedBeam(
        woodBuf,
        [xL, strakeY1, side * strakeZ],
        [xR, strakeY1, side * strakeZ],
        strakeHalfU,
        strakeHalfV,
        strakeHalfU * 0.22,
        strakeHalfV * 0.3,
        strakeColA,
        rng,
        { capStart: false, capEnd: false, jitter: 0.04 }
      );
      if (h >= 2.6) {
        addChamferedBeam(
          woodBuf,
          [xL, strakeY2, side * strakeZ],
          [xR, strakeY2, side * strakeZ],
          strakeHalfU,
          strakeHalfV,
          strakeHalfU * 0.22,
          strakeHalfV * 0.3,
          strakeColB,
          rng,
          { capStart: false, capEnd: false, jitter: 0.04 }
        );
      }
    }

    // Bottom dark timber sill beam
    const sillCol = TIMBER_COLORS[Math.floor(rng() * TIMBER_COLORS.length)];
    addChamferedBeam(
      woodBuf,
      [xL, sillY, 0],
      [xR, sillY, 0],
      railHalfU * 0.9,
      railHalfV,
      0.018,
      d * 0.06,
      sillCol,
      rng,
      { capStart: false, capEnd: false, jitter: 0.03 }
    );
    sillLedges.push({ xL: postXList[b] + postHalfU * 0.95, xR: postXList[b + 1] - postHalfU * 0.95, topY: sillY + railHalfU * 0.85 });

    // Middle dark timber crossbeam (if wall tall enough)
    if (h >= 2.0) {
      const midCol = TIMBER_COLORS[Math.floor(rng() * TIMBER_COLORS.length)];
      addChamferedBeam(
        woodBuf,
        [xL, midRailY, 0],
        [xR, midRailY, 0],
        railHalfU,
        railHalfV,
        0.02,
        d * 0.065,
        midCol,
        rng,
        { capStart: false, capEnd: false, jitter: 0.03 }
      );
      midLedges.push({ xL: postXList[b] + postHalfU * 0.95, xR: postXList[b + 1] - postHalfU * 0.95, topY: midRailY + railHalfU * 0.92 });
    }

    // Top dark timber header beam
    const headCol = TIMBER_COLORS[Math.floor(rng() * TIMBER_COLORS.length)];
    addChamferedBeam(
      woodBuf,
      [xL, headerY, 0],
      [xR, headerY, 0],
      railHalfU * 0.88,
      railHalfV,
      0.018,
      d * 0.06,
      headCol,
      rng,
      { capStart: false, capEnd: false, jitter: 0.03 }
    );

    // Diagonal timber brace in bay
    const diagCol = TIMBER_COLORS[(b + 1) % TIMBER_COLORS.length];
    const dir = (b & 1) === 0;
    const bx0 = dir ? xL + 0.06 : xR - 0.06;
    const bx1 = dir ? xR - 0.06 : xL + 0.06;
    const by0 = sillY + railHalfU * 0.5;
    const by1 = (h >= 2.0 ? midRailY : headerY) - railHalfU * 0.5;
    if (by1 - by0 > 0.35 && Math.abs(bx1 - bx0) > 0.35) {
      addChamferedBeam(
        woodBuf,
        [bx0, by0, 0],
        [bx1, by1, 0],
        Math.min(0.065, railHalfU * 0.72),
        d * 0.355,
        0.014,
        d * 0.05,
        diagCol,
        rng,
        { capStart: true, capEnd: true, jitter: 0.03 }
      );
    }
  }

  // 5. Timber joinery pegs / bracket blocks at post-rail junctions
  const pegSize = Math.min(0.06, postW * 0.28);
  for (let b = 0; b <= bayCount; b++) {
    const px = postXList[b];
    addPlainBox(woodBuf, px, headerY, 0, pegSize, pegSize, d * 0.98, PEG_COLOR, rng, 0.02);
    if (h >= 2.0) {
      addPlainBox(woodBuf, px, midRailY, 0, pegSize, pegSize, d * 0.98, PEG_COLOR, rng, 0.02);
    }
  }

  // 6. Faceted snow drifts piled along the top edge, crossbeam ledges, and post caps
  if (snow) {
    // Top continuous sculpted low-poly snow drift ribbon
    const segs = clamp(Math.round(w * 2.0), 12, 48);
    const topSlices = [];
    const lipHalfZ = halfD * 0.97;
    const shoulderZ = halfD * 0.54;
    const baseSnowY = topWoodY - 0.045;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const sx = -halfW + t * w;
      const edgeFade = Math.sin(Math.min(1, Math.min(t, 1 - t) * 14) * Math.PI * 0.5);

      const wave1 = Math.sin(t * Math.PI * (3.5 + (seed % 3)) + 0.7);
      const wave2 = Math.cos(t * Math.PI * 9.0 + 1.9);
      const crestH = snowAllowance * (0.62 + 0.24 * wave1 + 0.14 * wave2) * (0.65 + 0.35 * edgeFade);
      const crestY = Math.min(h, topWoodY + crestH);
      const crestZ = (Math.sin(t * Math.PI * 6.0 + 0.4) * 0.16 + (rng() - 0.5) * 0.10) * halfD;

      const lipYFront = topWoodY - 0.025 - rng() * 0.045;
      const lipYBack = topWoodY - 0.025 - rng() * 0.045;
      const shoulderYFront = baseSnowY + (crestY - baseSnowY) * (0.62 + rng() * 0.16);
      const shoulderYBack = baseSnowY + (crestY - baseSnowY) * (0.62 + rng() * 0.16);

      const zFront = (s === 0 || s === segs) ? lipHalfZ * 0.75 : lipHalfZ * (0.90 + rng() * 0.09);
      const zBack = (s === 0 || s === segs) ? -lipHalfZ * 0.75 : -lipHalfZ * (0.90 + rng() * 0.09);

      topSlices.push([
        [sx, lipYFront, zFront],
        [sx, shoulderYFront, shoulderZ],
        [sx, crestY, crestZ],
        [sx, shoulderYBack, -shoulderZ],
        [sx, lipYBack, zBack],
        [sx, baseSnowY - 0.02, 0],
      ]);
    }
    addFacetedSnowRibbon(snowBuf, topSlices, rng);

    // Snow drifts piled along exposed front & back ledges of middle rail and bottom sill
    const addLedgeDrifts = (ledges, maxDriftH) => {
      for (let idx = 0; idx < ledges.length; idx++) {
        const ledge = ledges[idx];
        const span = ledge.xR - ledge.xL;
        if (span < 0.35) continue;

        for (const side of [-1, 1]) {
          const pad = 0.08 + rng() * 0.14;
          const startX = ledge.xL + pad;
          const endX = ledge.xR - (0.08 + rng() * 0.14);
          if (endX - startX < 0.24) continue;

          const nSlices = 3;
          const slices = [];
          const innerZ = side * d * 0.21;
          const outerZ = side * d * 0.465;
          const midZ = side * d * 0.34;
          const peakH = maxDriftH * (0.68 + rng() * 0.32);

          for (let k = 0; k <= nSlices; k++) {
            const u = k / nSlices;
            const x = startX + u * (endX - startX);
            const env = Math.sin(u * Math.PI);
            const dome = env * peakH * (0.85 + rng() * 0.25);
            const yBase = ledge.topY - 0.012;
            const yLip = ledge.topY - 0.014 * env;
            const yCrest = yBase + 0.012 + dome;
            const yInner = yBase + dome * 0.45;

            // Traverse top (+Z -> -Z) then bottom (-Z -> +Z)
            if (side > 0) {
              slices.push([
                [x, yLip, outerZ],
                [x, yCrest, midZ],
                [x, yInner, innerZ],
                [x, yBase, midZ],
              ]);
            } else {
              slices.push([
                [x, yInner, innerZ],
                [x, yCrest, midZ],
                [x, yLip, outerZ],
                [x, yBase, midZ],
              ]);
            }
          }
          addFacetedSnowRibbon(snowBuf, slices, rng);
        }
      }
    };

    if (midLedges.length > 0) {
      addLedgeDrifts(midLedges, Math.min(0.11, h * 0.04));
    }
    if (sillLedges.length > 0) {
      addLedgeDrifts(sillLedges, Math.min(0.13, h * 0.045));
    }

    // Small faceted snow caps on top of each timber post (blended cleanly into top ribbon)
    for (let b = 0; b <= bayCount; b++) {
      const px = postXList[b];
      const capY0 = postTopBase - 0.02;
      const capY1 = Math.min(h, postTopBase + snowAllowance * 0.72);
      if (capY1 > capY0 + 0.02) {
        addChamferedBeam(
          snowBuf,
          [px, capY0, 0],
          [px, capY1, 0],
          postHalfU * 1.06,
          d * 0.48,
          postChamU * 1.2,
          d * 0.09,
          SNOW_COLORS[0],
          rng,
          { capStart: true, capEnd: true, endPeak: 0.02, endScaleU: 0.65, endScaleV: 0.65, jitter: 0.025 }
        );
      }
    }
  }

  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });
  const woodGeo = finalizeGeometry(woodBuf, halfW, h, halfD);
  const woodMesh = new THREE.Mesh(woodGeo, woodMat);
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;
  group.add(woodMesh);

  if (snow && snowBuf.pos.length > 0) {
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.02,
      flatShading: true,
    });
    const snowGeo = finalizeGeometry(snowBuf, halfW, h, halfD);
    const snowMesh = new THREE.Mesh(snowGeo, snowMat);
    snowMesh.castShadow = true;
    snowMesh.receiveShadow = true;
    group.add(snowMesh);
  }

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
  };
  return group;
}
