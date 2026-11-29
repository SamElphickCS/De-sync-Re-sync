import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.35, 1.5, 0.35]; // PIVOT: bottom_center
const BLADE_BASE_Y = 0.34;
const TRAIL_COUNT = 6;
const SPARK_COUNT = 18;

const VALID_ANIMS = new Set(['pickup', 'equip', 'idle', 'swing', 'hit', 'finisher']);

function buildBeveledKatanaBladeGeo(yOffset = 0) {
  // Stations along +Y from habaki collar (y=0.35) to kissaki tip (y=1.44)
  // Cross-section has 5 points: spineL, spineR (-Z), shinogiL, shinogiR (mid-ridge), edge (+Z)
  const stations = [
    { y: 0.35 - yOffset, zBack: -0.028, zMid: -0.002, zEdge: 0.036, xBack: 0.011, xMid: 0.019, v: 0.0 },
    { y: 0.56 - yOffset, zBack: -0.030, zMid: -0.004, zEdge: 0.034, xBack: 0.010, xMid: 0.018, v: 0.2 },
    { y: 0.78 - yOffset, zBack: -0.034, zMid: -0.008, zEdge: 0.030, xBack: 0.009, xMid: 0.017, v: 0.4 },
    { y: 1.00 - yOffset, zBack: -0.040, zMid: -0.014, zEdge: 0.024, xBack: 0.008, xMid: 0.015, v: 0.6 },
    { y: 1.22 - yOffset, zBack: -0.048, zMid: -0.022, zEdge: 0.016, xBack: 0.006, xMid: 0.012, v: 0.8 },
    { y: 1.35 - yOffset, zBack: -0.053, zMid: -0.032, zEdge: -0.002, xBack: 0.004, xMid: 0.008, v: 0.92 },
  ];
  const tip = [0, 1.44 - yOffset, -0.056, 0.85, 1.0];

  const positions = [];
  const uvs = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, d, c);
    pushTri(a, c, b);
  };

  // u: 0 at spine (-Z), 0.55 at shinogi ridge, 1.0 at +Z cutting edge
  const ringOf = (s) => [
    [-s.xBack, s.y, s.zBack, 0.0, s.v],  // 0: spine L
    [s.xBack, s.y, s.zBack, 0.0, s.v],   // 1: spine R
    [s.xMid, s.y, s.zMid, 0.55, s.v],    // 2: shinogi R
    [0, s.y, s.zEdge, 1.0, s.v],         // 3: cutting edge
    [-s.xMid, s.y, s.zMid, 0.55, s.v],   // 4: shinogi L
  ];

  // Bottom cap (hidden inside habaki, keeps geometry watertight, normal -Y)
  const r0 = ringOf(stations[0]);
  pushTri(r0[0], r0[1], r0[2]);
  pushTri(r0[0], r0[2], r0[3]);
  pushTri(r0[0], r0[3], r0[4]);

  for (let i = 0; i < stations.length - 1; i++) {
    const a = ringOf(stations[i]);
    const b = ringOf(stations[i + 1]);
    for (let k = 0; k < 5; k++) {
      const next = (k + 1) % 5;
      pushQuad(a[k], a[next], b[next], b[k]);
    }
  }

  // Kissaki tip pyramid (outward winding)
  const rTop = ringOf(stations[stations.length - 1]);
  for (let k = 0; k < 5; k++) {
    const next = (k + 1) % 5;
    pushTri(rTop[k], tip, rTop[next]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildPlasmaCoreGeo(yOffset = 0) {
  // Inner spine-to-edge energy filament following the sori curvature
  const pts = [
    { y: 0.37 - yOffset, zBack: -0.010, zFront: 0.038, w: 0.005 },
    { y: 0.60 - yOffset, zBack: -0.012, zFront: 0.036, w: 0.005 },
    { y: 0.85 - yOffset, zBack: -0.018, zFront: 0.030, w: 0.0045 },
    { y: 1.10 - yOffset, zBack: -0.026, zFront: 0.022, w: 0.004 },
    { y: 1.32 - yOffset, zBack: -0.036, zFront: 0.005, w: 0.003 },
  ];
  const tip = [0, 1.425 - yOffset, -0.052];

  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, d, c);
    pushTri(a, c, b);
  };
  const ringOf = (p) => [
    [-p.w, p.y, p.zBack],
    [p.w, p.y, p.zBack],
    [0, p.y, p.zFront],
  ];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = ringOf(pts[i]);
    const b = ringOf(pts[i + 1]);
    for (let k = 0; k < 3; k++) {
      const next = (k + 1) % 3;
      pushQuad(a[k], a[next], b[next], b[k]);
    }
  }
  const rTop = ringOf(pts[pts.length - 1]);
  for (let k = 0; k < 3; k++) {
    pushTri(rTop[k], tip, rTop[(k + 1) % 3]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildCrescentSlashGeo(widthScale = 1, yMin = 0.36, yMax = 1.45, segs = 16) {
  // Sweeping crescent arc in the YZ plane hugging the +Z cutting edge
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const sample = (u) => {
    const y = yMin + (yMax - yMin) * u;
    const baseEdgeZ = 0.036 - 0.038 * (u * u) - (u > 0.8 ? (u - 0.8) * 0.22 : 0);
    const crescent = Math.pow(Math.sin(u * Math.PI), 1.15) * 0.135 * widthScale;
    const zInner = baseEdgeZ - 0.004;
    const zOuter = baseEdgeZ + crescent;
    return { y, zInner, zOuter };
  };

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const p0 = sample(u0);
    const p1 = sample(u1);
    const a = [0, p0.y, p0.zInner];
    const b = [0, p0.y, p0.zOuter];
    const c = [0, p1.y, p1.zOuter];
    const d = [0, p1.y, p1.zInner];
    pushTri(a, b, c);
    pushTri(a, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildTrailRibbonGeo(trailWidth = 0.085, yOffset = BLADE_BASE_Y) {
  // Thin afterimage blade ribbon trailing toward -Z in bladePivot space
  const segs = 5;
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const sample = (u) => {
    const y = (0.37 - yOffset) + (1.43 - 0.37) * u;
    const zFront = 0.034 - 0.038 * (u * u) - (u > 0.8 ? (u - 0.8) * 0.22 : 0);
    const taper = Math.sin(u * Math.PI * 0.88 + 0.15);
    const zBack = zFront - trailWidth * (0.35 + 0.65 * taper);
    return { y, zFront, zBack };
  };

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs;
    const u1 = (i + 1) / segs;
    const p0 = sample(u0);
    const p1 = sample(u1);
    const a = [0, p0.y, p0.zBack];
    const b = [0, p0.y, p0.zFront];
    const c = [0, p1.y, p1.zFront];
    const d = [0, p1.y, p1.zBack];
    pushTri(a, b, c);
    pushTri(a, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function createBladeShaderMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uColorCyan: { value: new THREE.Color(PALETTE.clientCyan) },
        uColorMint: { value: new THREE.Color(PALETTE.safeMint) },
        uColorWhite: { value: new THREE.Color(0xffffff) },
        uMintMix: { value: 0.0 },
        uIntensity: { value: 1.0 },
        uOpacity: { value: 0.78 },
        uCrawlSpeed: { value: 6.5 },
        uIgniteFront: { value: 0.0 },
        uFlicker: { value: 0.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vViewNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorCyan;
      uniform vec3 uColorMint;
      uniform vec3 uColorWhite;
      uniform float uMintMix;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform float uCrawlSpeed;
      uniform float uIgniteFront;
      uniform float uFlicker;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      #include <fog_pars_fragment>
      void main() {
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 0.0, 1.0), 1.45);
        float edgeMask = pow(clamp(vUv.x, 0.0, 1.0), 1.65);

        // Energy pulse crawling up the cutting edge from guard to tip
        float waveA = pow(0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * uCrawlSpeed), 3.0);
        float waveB = pow(0.5 + 0.5 * sin(vUv.y * 7.0 - uTime * (uCrawlSpeed * 0.55) + 1.4), 2.0);
        float crawl = (waveA * 0.65 + waveB * 0.35) * (0.3 + 0.7 * edgeMask);

        float shimmer = 0.88 + 0.12 * sin(vUv.y * 44.0 + uTime * 9.5);
        float tipHot = smoothstep(0.62, 1.0, vUv.y) * uIgniteFront;

        vec3 baseCol = mix(uColorCyan, uColorMint, clamp(uMintMix + waveB * 0.14 * (1.0 - edgeMask), 0.0, 1.0));
        float whiteAmt = clamp(edgeMask * 0.52 + fresnel * 0.32 + crawl * 0.28 + tipHot * 0.85 + max(0.0, uIntensity - 1.0) * 0.25, 0.0, 0.96);
        vec3 col = mix(baseCol, uColorWhite, whiteAmt) * (0.95 + uIntensity * 0.55 + uFlicker);

        float alpha = clamp((0.50 + fresnel * 0.42 + edgeMask * 0.24 + crawl * 0.18 + tipHot * 0.35) * shimmer * uOpacity, 0.08, 0.98);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
}

function createArcSmearMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uColor: { value: new THREE.Color(PALETTE.clientCyan) },
        uAccent: { value: new THREE.Color(PALETTE.safeMint) },
        uMintMix: { value: 0.0 },
        uOpacity: { value: 0.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uAccent;
      uniform float uMintMix;
      uniform float uOpacity;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        float trailFade = pow(clamp(vUv.x, 0.0, 1.0), 1.55);
        float bladeMask = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        vec3 baseCol = mix(uColor, uAccent, uMintMix * (1.0 - vUv.x * 0.6));
        vec3 col = mix(baseCol, vec3(1.0), pow(trailFade, 3.0) * 0.65);
        float alpha = trailFade * (0.35 + 0.65 * bladeMask) * uOpacity;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
}

function buildArcSmearFanGeo(arcSpan = 0.145, yOffset = BLADE_BASE_Y) {
  // Swept curved motion-smear sheet behind the blade in bladePivot space
  const uSegs = 4; // along arc (0 = tail, 1 = cutting edge)
  const vSegs = 6; // along blade Y
  const positions = [];
  const uvs = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
  };

  const sample = (uArc, vBlade) => {
    const yBase = (0.37 - yOffset) + (1.43 - 0.37) * vBlade;
    const zEdge = 0.034 - 0.038 * (vBlade * vBlade) - (vBlade > 0.8 ? (vBlade - 0.8) * 0.22 : 0);
    const back = (1 - uArc) * arcSpan * (0.28 + 0.72 * vBlade);
    const y = yBase * (1 - (1 - uArc) * 0.02);
    const z = zEdge - back;
    const x = -(1 - uArc) * 0.025 * Math.sin(vBlade * Math.PI);
    return [x, y, z, uArc, vBlade];
  };

  for (let i = 0; i < uSegs; i++) {
    const u0 = i / uSegs;
    const u1 = (i + 1) / uSegs;
    for (let j = 0; j < vSegs; j++) {
      const v0 = j / vSegs;
      const v1 = (j + 1) / vSegs;
      const a = sample(u0, v0);
      const b = sample(u1, v0);
      const c = sample(u1, v1);
      const d = sample(u0, v1);
      pushTri(a, b, c);
      pushTri(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function wrapAngleDiff(a) {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function shortestAngleLerp(cur, target, alpha) {
  return cur + wrapAngleDiff(target - cur) * alpha;
}

export function createAsset(options = {}) {
  const width = options.width ?? BOUNDS[0];
  const height = options.height ?? BOUNDS[1];
  const depth = options.depth ?? BOUNDS[2];
  const scale = options.scale ?? 1;

  const group = new THREE.Group();
  const fitGroup = new THREE.Group();
  fitGroup.scale.set(
    (width / BOUNDS[0]) * scale,
    (height / BOUNDS[1]) * scale,
    (depth / BOUNDS[2]) * scale
  );
  group.add(fitGroup);

  // --- Materials (fresh per instance, strictly cyan/mint/white + dark metallic hilt) ---
  const carbonMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x040910,
    emissiveIntensity: 0.2,
    roughness: 0.62,
    metalness: 0.35,
    flatShading: true,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x1c2433,
    emissive: 0x051824,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.85,
    flatShading: true,
  });

  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x8cfaff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.85,
    roughness: 0.18,
    metalness: 0.2,
    flatShading: true,
  });

  const bladeShaderMat = createBladeShaderMaterial();

  const plasmaSpineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 2.4,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    flatShading: true,
  });

  const edgeLineMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.82,
  });

  const slashOuterMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const slashCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe6ffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const finisherWaveMat = new THREE.MeshBasicMaterial({
    color: PALETTE.safeMint,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const pedestalMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const pedestalVeilMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const arcSmearMat = createArcSmearMaterial();

  const equipRingMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const equipFlareMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const tipCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const tipRingMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sparkMats = [
    new THREE.MeshBasicMaterial({
      color: PALETTE.clientCyan,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    new THREE.MeshBasicMaterial({
      color: PALETTE.safeMint,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  ];

  const trailMats = [];
  for (let i = 0; i < TRAIL_COUNT; i++) {
    trailMats.push(
      new THREE.MeshBasicMaterial({
        color: i < 2 ? 0xd8ffff : PALETTE.clientCyan,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
  }

  const addSolid = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const addEnergy = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  // --- Holographic Pedestal Ring (y = 0.02, visible in pickup mode) ---
  const pedestalGroup = new THREE.Group();
  pedestalGroup.position.set(0, 0.02, 0);
  fitGroup.add(pedestalGroup);

  const outerRing = addEnergy(
    pedestalGroup,
    new THREE.RingGeometry(0.132, 0.156, 24),
    pedestalMat,
    0, 0, 0,
    -Math.PI * 0.5, 0, 0
  );
  const innerRing = addEnergy(
    pedestalGroup,
    new THREE.RingGeometry(0.082, 0.098, 8),
    pedestalMat,
    0, 0.002, 0,
    -Math.PI * 0.5, 0, 0
  );
  const tickGeo = new THREE.PlaneGeometry(0.016, 0.036);
  for (let i = 0; i < 4; i++) {
    const ang = i * Math.PI * 0.5;
    addEnergy(
      pedestalGroup,
      tickGeo,
      pedestalMat,
      Math.sin(ang) * 0.114,
      0.003,
      Math.cos(ang) * 0.114,
      -Math.PI * 0.5, 0, ang
    );
  }
  const holoVeil = addEnergy(
    pedestalGroup,
    new THREE.CylinderGeometry(0.145, 0.105, 0.16, 12, 1, true),
    pedestalVeilMat,
    0, 0.08, 0
  );

  // --- Sword Pivot ---
  const swordPivot = new THREE.Group();
  fitGroup.add(swordPivot);

  // 1. Pommel cap (y = 0..0.045)
  const pommel = addSolid(swordPivot, new THREE.CylinderGeometry(0.026, 0.019, 0.038, 6), gunmetalMat, 0, 0.019, 0);
  pommel.scale.set(0.84, 1, 1.24);
  const pommelVent = addEnergy(swordPivot, new THREE.CylinderGeometry(0.0275, 0.0275, 0.008, 6), conduitMat, 0, 0.026, 0);
  pommelVent.scale.set(0.86, 1, 1.26);

  // 2. Faceted dark carbon grip (y = 0.038..0.28)
  const grip = addSolid(swordPivot, new THREE.CylinderGeometry(0.021, 0.023, 0.24, 6), carbonMat, 0, 0.158, 0);
  grip.scale.set(0.76, 1, 1.26);

  const ridgeGeo = new THREE.CylinderGeometry(0.0235, 0.0235, 0.013, 6);
  for (let i = 0; i < 5; i++) {
    const ry = 0.068 + i * 0.042;
    const ridge = addSolid(swordPivot, ridgeGeo, gunmetalMat, 0, ry, 0);
    ridge.scale.set(0.84, 1, 1.34);
  }
  const gripLineGeo = new THREE.BoxGeometry(0.004, 0.19, 0.007);
  addEnergy(swordPivot, gripLineGeo, conduitMat, -0.016, 0.158, 0);
  addEnergy(swordPivot, gripLineGeo, conduitMat, 0.016, 0.158, 0);

  const fuchi = addSolid(swordPivot, new THREE.CylinderGeometry(0.027, 0.024, 0.024, 6), gunmetalMat, 0, 0.276, 0);
  fuchi.scale.set(0.88, 1, 1.32);

  // 3. Angular Metallic Tsuba / Guard with cyan conduit vents (y = 0.28..0.34)
  const tsubaGroup = new THREE.Group();
  swordPivot.add(tsubaGroup);

  addSolid(tsubaGroup, new THREE.BoxGeometry(0.068, 0.032, 0.145), gunmetalMat, 0, 0.304, 0.005);
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.038, 0.042, 0.062), gunmetalMat, 0, 0.318, 0.088, -0.44, 0, 0);
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.042, 0.028, 0.052), gunmetalMat, 0, 0.302, -0.082, 0.28, 0, 0);
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.034, 0.02, 0.082), gunmetalMat, -0.044, 0.304, 0.008, 0, 0, 0.36);
  addSolid(tsubaGroup, new THREE.BoxGeometry(0.034, 0.02, 0.082), gunmetalMat, 0.044, 0.304, 0.008, 0, 0, -0.36);

  const ventGeo = new THREE.BoxGeometry(0.074, 0.01, 0.016);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, -0.032);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, 0.006);
  addEnergy(tsubaGroup, ventGeo, conduitMat, 0, 0.305, 0.044);
  addEnergy(tsubaGroup, new THREE.BoxGeometry(0.024, 0.012, 0.02), conduitMat, 0, 0.324, 0.106, -0.44, 0, 0);

  // Habaki blade-lock collar (y = 0.32..0.37)
  addSolid(swordPivot, new THREE.BoxGeometry(0.032, 0.052, 0.072), gunmetalMat, 0, 0.346, 0.004);

  // Solid metallic spine backing strip along lower -Z back edge (y = 0.35..0.91)
  addSolid(swordPivot, new THREE.BoxGeometry(0.014, 0.56, 0.014), gunmetalMat, 0, 0.63, -0.033, -0.012, 0, 0);

  // 4. Hard-light beveled blade pivot at guard (y = 0.34) for guard-to-tip ignition reveal
  const bladePivot = new THREE.Group();
  bladePivot.position.set(0, BLADE_BASE_Y, 0);
  swordPivot.add(bladePivot);

  const bladeGeo = buildBeveledKatanaBladeGeo(BLADE_BASE_Y);
  const bladeMesh = addEnergy(bladePivot, bladeGeo, bladeShaderMat);

  const bladeEdgesGeo = new THREE.EdgesGeometry(bladeGeo, 12);
  const bladeEdges = new THREE.LineSegments(bladeEdgesGeo, edgeLineMat);
  bladeEdges.castShadow = false;
  bladeEdges.receiveShadow = false;
  bladeMesh.add(bladeEdges);

  const plasmaGeo = buildPlasmaCoreGeo(BLADE_BASE_Y);
  addEnergy(bladePivot, plasmaGeo, plasmaSpineMat);

  // 5. Sweeping crescent slash arcs along +Z front edge
  const slashGroup = new THREE.Group();
  slashGroup.visible = false;
  swordPivot.add(slashGroup);

  addEnergy(slashGroup, buildCrescentSlashGeo(0.95, 0.36, 1.45, 16), slashOuterMat);
  addEnergy(slashGroup, buildCrescentSlashGeo(0.50, 0.42, 1.43, 14), slashCoreMat);
  const finisherWaveMesh = addEnergy(
    slashGroup,
    buildCrescentSlashGeo(1.25, 0.35, 1.48, 16),
    finisherWaveMat
  );

  // 6. Pre-allocated Motion-Smear & Multi-Segment Afterimage Trail
  const trailGroup = new THREE.Group();
  trailGroup.position.set(0, BLADE_BASE_Y, 0);
  trailGroup.visible = false;
  swordPivot.add(trailGroup);

  const arcSmearMesh = addEnergy(trailGroup, buildArcSmearFanGeo(0.15, BLADE_BASE_Y), arcSmearMat);
  const trailRibbonGeo = buildTrailRibbonGeo(0.078, BLADE_BASE_Y);
  const trailSegments = [];
  for (let i = 0; i < TRAIL_COUNT; i++) {
    const seg = addEnergy(trailGroup, trailRibbonGeo, trailMats[i]);
    trailSegments.push(seg);
  }

  // 7. Pre-allocated Ignition Flash Ring & Flare (equip)
  const equipFlashGroup = new THREE.Group();
  equipFlashGroup.position.set(0, 0.36, 0.005);
  equipFlashGroup.visible = false;
  swordPivot.add(equipFlashGroup);

  const equipRing = addEnergy(
    equipFlashGroup,
    new THREE.RingGeometry(0.036, 0.088, 16),
    equipRingMat,
    0, 0, 0,
    -Math.PI * 0.5, 0, 0
  );
  const equipFlareGeo = new THREE.PlaneGeometry(0.15, 0.042);
  addEnergy(equipFlashGroup, equipFlareGeo, equipFlareMat, 0, 0, 0);
  addEnergy(equipFlashGroup, equipFlareGeo, equipFlareMat, 0, 0, 0, 0, Math.PI * 0.5, 0);

  // 8. Pre-allocated Tip Impact Flash (hit)
  const tipFlashGroup = new THREE.Group();
  tipFlashGroup.position.set(0, 1.42, -0.052);
  tipFlashGroup.visible = false;
  swordPivot.add(tipFlashGroup);

  const tipCore = addEnergy(tipFlashGroup, new THREE.OctahedronGeometry(0.034, 0), tipCoreMat);
  const tipFlareGeo = new THREE.PlaneGeometry(0.16, 0.038);
  addEnergy(tipFlashGroup, tipFlareGeo, tipCoreMat, 0, 0, 0, 0, 0, 0.4);
  addEnergy(tipFlashGroup, tipFlareGeo, tipCoreMat, 0, 0, 0, 0, Math.PI * 0.5, -0.4);
  const tipShockRing = addEnergy(
    tipFlashGroup,
    new THREE.RingGeometry(0.042, 0.076, 16),
    tipRingMat,
    0, 0, 0
  );

  // 9. Pre-allocated Deterministic Spark Pool (shared octahedron geometry, zero per-frame alloc)
  const sparkGroup = new THREE.Group();
  swordPivot.add(sparkGroup);

  const sparkGeo = new THREE.OctahedronGeometry(0.011, 0);
  const sparks = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    // Deterministic pseudo-random table per spark slot
    const s1 = Math.sin((i + 1) * 12.9898) * 43758.5453;
    const s2 = Math.sin((i + 1) * 78.233) * 28461.317;
    const s3 = Math.sin((i + 1) * 45.164) * 19283.719;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);
    const ang = r1 * Math.PI * 2;
    const matIdx = i % 3 === 0 ? 2 : (i % 4 === 1 ? 1 : 0); // cyan, mint, white (never magenta)
    const mesh = addEnergy(sparkGroup, sparkGeo, sparkMats[matIdx]);
    mesh.visible = false;
    sparks.push({
      mesh,
      matIdx,
      ang,
      r1,
      r2,
      r3,
    });
  }

  // --- Reusable Color Scratch Objects (zero per-frame allocations) ---
  const cCyan = new THREE.Color(PALETTE.clientCyan);
  const cMint = new THREE.Color(PALETTE.safeMint);
  const cWhite = new THREE.Color(0xffffff);
  const cIce = new THREE.Color(0xd8ffff);
  const cWork = new THREE.Color();

  // --- Per-instance State & Zero-Allocation Update ---
  group.userData.state = { mode: 'pickup', swing: 0, anim: 'pickup', animTime: 0 };

  let lastTime = -1;
  let firstFrame = true;
  let prevAnim = '';
  let swingSmooth = 0;
  let pedestalWeight = 1;
  let pivotPosY = 0.032;
  let pivotRotX = 0;
  let pivotRotY = 0;
  let pivotRotZ = 0.085;
  let bladeReveal = 1;
  let mintMixSmooth = 0;
  let intensitySmooth = 1;
  let slashSmooth = 0;
  let trailSmooth = 0;
  let finisherWaveSmooth = 0;

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    const s = group.userData.state || {};
    const isPickupMode = s.mode !== 'held';
    const swingTarget = Math.max(0, Math.min(1, s.swing || 0));
    const animTime = Math.max(0, s.animTime || 0);

    // Resolve animation with backward-compatibility & unknown fallback
    const rawAnim = s.anim;
    let activeAnim;
    if (!VALID_ANIMS.has(rawAnim)) {
      activeAnim = isPickupMode ? 'pickup' : 'idle';
    } else if (!isPickupMode && rawAnim === 'pickup') {
      activeAnim = 'idle';
    } else {
      activeAnim = rawAnim;
    }

    const glitch = Math.max(0, desyncState.glitch || 0);
    const flicker = glitch > 0.05
      ? Math.sin(time * 47.0) * 0.25 * Math.min(1, glitch)
      : 0;
    const hum = 0.15 * Math.sin(time * 5.6) + 0.05 * Math.sin(time * 16.4);

    // Compute targets for pose & effect channels
    let tgtPedestal = 0;
    let tgtPosY = 0;
    let tgtRotX = 0;
    let tgtRotY = 0;
    let tgtRotZ = 0;
    let tgtReveal = 1;
    let tgtMintMix = 0;
    let tgtIntensity = 1.0;
    let tgtSlash = 0;
    let tgtTrail = 0;
    let tgtFinisherWave = 0;
    let igniteGlow = 0;
    let equipFlash = 0;
    let equipProgress = 1;
    let hitFlash = 0;
    let hitProgress = 1;

    if (activeAnim === 'pickup') {
      tgtPedestal = 1;
      tgtPosY = 0.032 + 0.020 * Math.sin(time * 2.8);
      tgtRotY = (time * 1.65) % (Math.PI * 2);
      tgtRotZ = 0.085;
      tgtReveal = 1;
      tgtIntensity = 0.95 + hum * 0.8;
    } else if (activeAnim === 'equip') {
      const u = Math.min(1, animTime / 0.5);
      equipProgress = u;
      // Blade ignites from guard to tip over first 0.34s, holds full at 0.5s
      const igU = Math.min(1, u / 0.68);
      tgtReveal = 0.015 + 0.985 * (1 - Math.pow(1 - igU, 3));
      igniteGlow = u < 0.72 ? Math.sin((u / 0.72) * Math.PI) : 0;
      equipFlash = u < 0.75 ? Math.pow(Math.sin((u / 0.75) * Math.PI), 0.75) : 0;
      tgtMintMix = 0.18 * igniteGlow;
      tgtIntensity = 1.0 + 1.35 * igniteGlow;
    } else if (activeAnim === 'swing') {
      const u = Math.min(1, animTime / 0.28);
      const autoSwing = u < 1 ? Math.sin(u * Math.PI) : 0;
      const peak = Math.max(swingTarget, autoSwing * 0.9);
      tgtSlash = peak;
      tgtTrail = peak;
      tgtIntensity = 1.0 + peak * 1.35;
      tgtMintMix = peak * 0.14;
    } else if (activeAnim === 'hit') {
      const u = Math.min(1, animTime / 0.2);
      hitProgress = u;
      hitFlash = u < 1 ? Math.sin(u * Math.PI) : 0;
      const snapFlash = u < 0.35 ? (1 - u / 0.35) : 0;
      tgtRotX = -0.095 * hitFlash;
      tgtIntensity = 1.0 + snapFlash * 1.9 + hitFlash * 0.55;
      tgtSlash = swingTarget * 0.5;
      tgtTrail = swingTarget * 0.4;
    } else if (activeAnim === 'finisher') {
      const u = Math.min(1, animTime / 0.6);
      let surge = 0;
      if (u < 0.18) {
        surge = 1 - Math.pow(1 - u / 0.18, 2);
      } else if (u < 0.68) {
        surge = 1.0;
      } else if (u < 1.0) {
        surge = Math.max(0, 1 - (u - 0.68) / 0.32);
      }
      const peakWave = Math.max(surge, swingTarget);
      tgtMintMix = 0.85 * peakWave;
      tgtIntensity = 1.0 + 1.75 * peakWave;
      tgtSlash = peakWave;
      tgtTrail = peakWave * 1.2;
      tgtFinisherWave = peakWave;
    } else {
      // idle (held at rest; still honors state.swing for older callers)
      tgtSlash = swingTarget;
      tgtTrail = swingTarget;
      tgtIntensity = 1.0 + swingTarget * 1.25;
      tgtMintMix = swingTarget * 0.12;
    }

    if (firstFrame) {
      swingSmooth = swingTarget;
      pedestalWeight = tgtPedestal;
      pivotPosY = tgtPosY;
      pivotRotX = tgtRotX;
      pivotRotY = tgtRotY;
      pivotRotZ = tgtRotZ;
      bladeReveal = tgtReveal;
      mintMixSmooth = tgtMintMix;
      intensitySmooth = tgtIntensity;
      slashSmooth = tgtSlash;
      trailSmooth = tgtTrail;
      finisherWaveSmooth = tgtFinisherWave;
      firstFrame = false;
    } else {
      const alphaPose = 1 - Math.exp(-dt / 0.08);
      const alphaFast = 1 - Math.exp(-dt / 0.04);
      const alphaReveal = activeAnim === 'equip'
        ? (1 - Math.exp(-dt / 0.018))
        : (1 - Math.exp(-dt / 0.07));

      swingSmooth += (swingTarget - swingSmooth) * alphaFast;
      pedestalWeight += (tgtPedestal - pedestalWeight) * alphaPose;
      pivotPosY += (tgtPosY - pivotPosY) * alphaPose;
      pivotRotX += (tgtRotX - pivotRotX) * alphaFast;
      pivotRotY = activeAnim === 'pickup'
        ? tgtRotY
        : shortestAngleLerp(pivotRotY, tgtRotY, alphaPose);
      pivotRotZ += (tgtRotZ - pivotRotZ) * alphaPose;
      if (activeAnim === 'equip' && prevAnim !== 'equip') {
        bladeReveal = tgtReveal;
      } else {
        bladeReveal += (tgtReveal - bladeReveal) * alphaReveal;
      }
      mintMixSmooth += (tgtMintMix - mintMixSmooth) * alphaFast;
      intensitySmooth += (tgtIntensity - intensitySmooth) * alphaFast;
      slashSmooth += (tgtSlash - slashSmooth) * alphaFast;
      trailSmooth += (tgtTrail - trailSmooth) * alphaFast;
      finisherWaveSmooth += (tgtFinisherWave - finisherWaveSmooth) * alphaFast;
    }

    // --- 1. Pedestal Ring (pickup) ---
    if (pedestalWeight > 0.005) {
      pedestalGroup.visible = true;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
      pedestalMat.opacity = (0.42 + 0.24 * pulse) * pedestalWeight;
      pedestalVeilMat.opacity = (0.10 + 0.08 * pulse) * pedestalWeight;
      outerRing.rotation.z = time * 0.9;
      innerRing.rotation.z = -time * 1.4;
      holoVeil.rotation.y = time * 0.6;
    } else {
      pedestalGroup.visible = false;
    }

    // --- 2. Sword Pivot & Blade Reveal ---
    swordPivot.position.set(0, pivotPosY, 0);
    swordPivot.rotation.set(pivotRotX, pivotRotY, pivotRotZ);

    const clampedReveal = Math.max(0.01, Math.min(1.0, bladeReveal));
    bladePivot.scale.set(1, clampedReveal, 1);

    // --- 3. Blade Shader, Plasma Spine & Conduit Glow ---
    const isSwingOrFinisher = activeAnim === 'swing' || activeAnim === 'finisher' || swingSmooth > 0.05;
    bladeShaderMat.uniforms.uTime.value = time;
    bladeShaderMat.uniforms.uMintMix.value = mintMixSmooth;
    bladeShaderMat.uniforms.uIntensity.value = Math.max(0.45, intensitySmooth + hum * 0.4 + flicker);
    bladeShaderMat.uniforms.uOpacity.value = Math.min(0.98, 0.72 + Math.min(1, slashSmooth) * 0.22);
    bladeShaderMat.uniforms.uCrawlSpeed.value = isSwingOrFinisher ? 15.0 : 6.8;
    bladeShaderMat.uniforms.uIgniteFront.value = igniteGlow;
    bladeShaderMat.uniforms.uFlicker.value = flicker;

    // Plasma core & conduit colors blend cleanly cyan <-> mint <-> white
    cWork.copy(cCyan).lerp(cMint, Math.min(1, mintMixSmooth * 0.85));
    plasmaSpineMat.emissive.copy(cWork);
    plasmaSpineMat.emissiveIntensity = Math.max(0.8, 2.2 + (intensitySmooth - 1.0) * 1.85 + hum * 1.2 + flicker);
    conduitMat.emissive.copy(cWork);
    conduitMat.emissiveIntensity = Math.max(0.6, 1.75 + (intensitySmooth - 1.0) * 1.1 + hum * 0.7);
    edgeLineMat.color.copy(cWork).lerp(cWhite, Math.min(0.65, finisherWaveSmooth * 0.5));
    edgeLineMat.opacity = Math.min(1.0, Math.max(0.35, 0.78 + Math.min(1, slashSmooth) * 0.22 + flicker * 0.4));

    // --- 4. Crescent Slash Arc & Finisher Overcharged Wave ---
    if (slashSmooth > 0.005 || finisherWaveSmooth > 0.005) {
      slashGroup.visible = true;
      const sVal = Math.min(1.3, slashSmooth);
      const fVal = Math.min(1, finisherWaveSmooth);
      slashGroup.scale.set(
        1 + fVal * 0.28,
        0.95 + 0.06 * sVal + 0.10 * fVal,
        0.58 + 0.62 * sVal + 0.32 * fVal
      );
      slashOuterMat.color.copy(cCyan).lerp(cMint, fVal * 0.55);
      slashOuterMat.opacity = Math.min(0.92, sVal * 0.78);
      slashCoreMat.opacity = Math.min(0.96, sVal * 0.92);

      finisherWaveMesh.visible = fVal > 0.01;
      finisherWaveMat.opacity = Math.min(0.9, fVal * 0.82);
    } else {
      slashGroup.visible = false;
      slashOuterMat.opacity = 0;
      slashCoreMat.opacity = 0;
      finisherWaveMat.opacity = 0;
    }

    // --- 5. Pre-allocated Motion-Smear & Multi-Segment Afterimage Trail ---
    if (trailSmooth > 0.008) {
      trailGroup.visible = true;
      const tVal = Math.min(1.25, trailSmooth);
      const isFin = finisherWaveSmooth > 0.05;
      const arcSpread = isFin ? 0.185 : 0.135;

      arcSmearMat.uniforms.uMintMix.value = mintMixSmooth;
      arcSmearMat.uniforms.uOpacity.value = Math.min(0.85, tVal * (isFin ? 0.72 : 0.52));
      arcSmearMesh.scale.set(1, 1, 0.75 + 0.45 * tVal);

      for (let i = 0; i < TRAIL_COUNT; i++) {
        const frac = (i + 1) / TRAIL_COUNT;
        const seg = trailSegments[i];
        seg.rotation.set(-arcSpread * frac * (0.65 + 0.35 * tVal), -0.04 * frac, 0);
        seg.scale.set(1, 0.995 - frac * 0.025, 0.85 + 0.75 * tVal);

        const segMat = trailMats[i];
        if (i < 2) {
          segMat.color.copy(cIce).lerp(cMint, finisherWaveSmooth * 0.35);
        } else {
          segMat.color.copy(cCyan).lerp(cMint, finisherWaveSmooth * 0.75);
        }
        segMat.opacity = Math.min(0.75, tVal * (1.0 - frac * 0.72) * (isFin ? 0.65 : 0.48));
      }
    } else {
      trailGroup.visible = false;
    }

    // --- 6. Ignition Flash Ring / Flare (equip) ---
    if (equipFlash > 0.005) {
      equipFlashGroup.visible = true;
      const rise = Math.min(1, equipProgress / 0.75);
      equipFlashGroup.position.set(0, 0.35 + rise * 0.24, 0.005);
      const sc = 0.6 + rise * 1.15;
      equipRing.scale.set(sc, sc, 1);
      equipFlashGroup.rotation.y = rise * 1.8;
      equipRingMat.opacity = equipFlash * 0.85;
      equipFlareMat.opacity = equipFlash * 0.92;
    } else {
      equipFlashGroup.visible = false;
    }

    // --- 7. Tip Impact Flash (hit) ---
    if (hitFlash > 0.005) {
      tipFlashGroup.visible = true;
      const scCore = 0.55 + hitFlash * 1.25;
      tipCore.scale.set(scCore, scCore, scCore);
      const scRing = 0.4 + hitProgress * 1.85;
      tipShockRing.scale.set(scRing, scRing, 1);
      tipFlashGroup.rotation.z = hitProgress * 2.1;
      tipCoreMat.opacity = hitFlash * 0.95;
      tipRingMat.opacity = (1 - hitProgress) * 0.85;
    } else {
      tipFlashGroup.visible = false;
    }

    // --- 8. Pre-allocated Deterministic Sparks (zero allocations) ---
    for (let i = 0; i < SPARK_COUNT; i++) {
      const sp = sparks[i];
      const mesh = sp.mesh;
      let active = false;
      let px = 0;
      let py = 0;
      let pz = 0;
      let sx = 0;
      let sy = 0;
      let sz = 0;

      if (activeAnim === 'equip' && equipProgress < 0.96) {
        // Guard-to-tip spark burst on equip
        const t = Math.max(0, equipProgress - sp.r1 * 0.18) / 0.78;
        if (t > 0 && t < 1) {
          active = true;
          const r = 0.025 + t * (0.09 + sp.r2 * 0.07);
          px = Math.cos(sp.ang) * r;
          pz = Math.sin(sp.ang) * r;
          py = 0.36 + t * (0.32 + sp.r3 * 0.45);
          const sc = (1 - t) * (0.85 + sp.r2 * 0.45);
          sx = sc * 0.75;
          sy = sc * 1.7;
          sz = sc * 0.75;
        }
      } else if (activeAnim === 'hit' && hitProgress < 0.98) {
        // Violent cyan/white spark shower at blade tip
        const t = hitProgress;
        if (t < 1) {
          active = true;
          const spd = 0.14 + sp.r2 * 0.14;
          const vx = Math.cos(sp.ang) * spd;
          const vz = Math.sin(sp.ang) * spd - 0.04;
          const vy = (sp.r3 - 0.35) * 0.24;
          px = vx * t;
          pz = -0.052 + vz * t;
          py = 1.42 + vy * t - 0.18 * t * t;
          const sc = (1 - t) * (1.0 + sp.r1 * 0.55);
          sx = sc * 0.8;
          sy = sc * 1.85;
          sz = sc * 0.8;
        }
      } else if (activeAnim === 'finisher' && finisherWaveSmooth > 0.05) {
        // Overcharged full-edge mint/cyan/white sparks
        const u = Math.min(1, animTime / 0.6);
        const t = ((u * 1.4 + sp.r1 * 0.6) % 1.0);
        active = true;
        const along = 0.42 + sp.r2 * 0.98;
        const spread = t * (0.11 + sp.r3 * 0.07);
        px = Math.cos(sp.ang) * spread * 0.7;
        pz = (0.036 - 0.04 * (along - 0.36)) + t * 0.09 - spread * 0.4;
        py = along + (sp.r3 - 0.5) * 0.08 * t;
        const sc = Math.sin(t * Math.PI) * (0.95 + sp.r1 * 0.5) * Math.min(1, finisherWaveSmooth);
        sx = sc * 0.85;
        sy = sc * 1.9;
        sz = sc * 0.85;
      } else if (activeAnim === 'swing' && trailSmooth > 0.12 && i < 10) {
        // Edge-shed sparks along the swing arc
        const t = (time * 3.8 + sp.r1) % 1.0;
        active = true;
        const along = 0.48 + sp.r2 * 0.88;
        px = Math.cos(sp.ang) * 0.03 * t;
        pz = (0.032 - 0.04 * (along - 0.36)) - t * 0.13;
        py = along;
        const sc = Math.sin(t * Math.PI) * 0.75 * Math.min(1, trailSmooth);
        sx = sc * 0.7;
        sy = sc * 1.5;
        sz = sc * 0.7;
      } else if (activeAnim === 'idle' && i < 6) {
        // Faint particle drip drifting off blade edge
        const t = (time * 0.75 + sp.r1) % 1.0;
        active = true;
        const along = 0.55 + sp.r2 * 0.78;
        px = (sp.r3 - 0.5) * 0.035;
        pz = 0.034 - 0.038 * (along - 0.36) + (sp.r1 - 0.5) * 0.015;
        py = along - t * 0.16;
        const sc = Math.sin(t * Math.PI) * 0.45;
        sx = sc * 0.65;
        sy = sc * 1.15;
        sz = sc * 0.65;
      } else if (activeAnim === 'pickup' && i < 5) {
        // Subtle rising motes in pickup pedestal column
        const t = (time * 0.65 + sp.r1) % 1.0;
        active = true;
        const rad = 0.065 + sp.r2 * 0.055;
        const ang = sp.ang + time * 0.8;
        px = Math.cos(ang) * rad;
        pz = Math.sin(ang) * rad;
        py = 0.04 + t * 0.32;
        const sc = Math.sin(t * Math.PI) * 0.48;
        sx = sc * 0.7;
        sy = sc * 1.25;
        sz = sc * 0.7;
      }

      if (active && sx > 0.005) {
        mesh.visible = true;
        mesh.position.set(px, py, pz);
        mesh.scale.set(sx, sy, sz);
        mesh.rotation.set(time * 3.0 + i, sp.ang, 0);
      } else {
        mesh.visible = false;
      }
    }

    prevAnim = activeAnim;
  };

  return group;
}
