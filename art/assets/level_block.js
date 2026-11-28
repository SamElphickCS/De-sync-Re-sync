import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [2, 2, 2]; // PIVOT: bottom_center

let cachedTextures = null;
let blockSeedCounter = 0;

function makeDataTex(data, size) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function getCachedTextures() {
  if (cachedTextures) return cachedTextures;

  const size = 128;
  const topCol = new Uint8Array(size * size * 4);
  const topEm = new Uint8Array(size * size * 4);
  const wallCol = new Uint8Array(size * size * 4);
  const wallEm = new Uint8Array(size * size * 4);
  const grateCol = new Uint8Array(size * size * 4);
  const circuitCol = new Uint8Array(size * size * 4);
  const circuitEm = new Uint8Array(size * size * 4);
  const cautionCol = new Uint8Array(size * size * 4);

  const setPx = (arr, idx, r, g, b) => {
    arr[idx] = r;
    arr[idx + 1] = g;
    arr[idx + 2] = b;
    arr[idx + 3] = 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      // 1. TOP FACE (2m x 2m walkable grid)
      const qx = x < 64 ? 0 : 1;
      const qy = y < 64 ? 0 : 1;
      const checker = (qx ^ qy) === 1;
      let tr = checker ? 19 : 14;
      let tg = checker ? 26 : 20;
      let tb = checker ? 39 : 30;
      let ter = 0, teg = 0, teb = 0;

      const onMajor = x < 2 || x >= 126 || y < 2 || y >= 126;
      const onMinor = Math.abs(x - 64) <= 1 || Math.abs(y - 64) <= 1;
      const inCornerDot = (x < 6 || x >= 122) && (y < 6 || y >= 122);

      if (onMajor) {
        tr = 28; tg = 57; tb = 72;
        ter = 0; teg = 120; teb = 135;
      } else if (onMinor) {
        tr = 21; tg = 37; tb = 50;
        ter = 0; teg = 42; teb = 52;
      }
      if (inCornerDot) {
        tr = 40; tg = 88; tb = 104;
        ter = 0; teg = 190; teb = 210;
      }
      setPx(topCol, idx, tr, tg, tb);
      setPx(topEm, idx, ter, teg, teb);

      // 2. WALL FACE (dark segmented cyber-industrial slabs)
      const halfX = x < 64 ? 0 : 1;
      const bandY = y < 48 ? 0 : (y < 60 ? 1 : (y < 116 ? 2 : 3));
      let wr = 14, wg = 18, wb = 27;
      let wer = 0, weg = 0, web = 0;

      if (bandY === 1) {
        wr = 9; wg = 12; wb = 19;
        if (y >= 53 && y <= 55) {
          wr = 18; wg = 42; wb = 54;
          wer = 0; weg = 110; web = 128;
        }
      } else if (bandY === 3) {
        wr = 20; wg = 26; wb = 37;
      } else if (halfX === 1) {
        wr = 17; wg = 22; wb = 33;
      }
      if (x < 2 || x >= 126 || Math.abs(x - 64) <= 1) {
        wr = 8; wg = 11; wb = 16;
      }
      if ((y === 24 && x > 14 && x < 50) || (x === 15 && y >= 24 && y < 42)) {
        wr = 24; wg = 34; wb = 48;
      }
      if (y >= 84 && y <= 87 && ((x >= 18 && x <= 22) || (x >= 82 && x <= 86))) {
        wer = 0; weg = 140; web = 160;
      }
      setPx(wallCol, idx, wr, wg, wb);
      setPx(wallEm, idx, wer, weg, web);

      // 3. GRATE (open metal catwalk/stair grating)
      const gx = x % 16;
      const gy = y % 16;
      const isOuterFrame = x < 3 || x >= 125 || y < 3 || y >= 125;
      const isBar = gx < 3 || gy < 3;
      const isDiag = Math.abs(gx - gy) <= 1 || Math.abs(gx + gy - 15) <= 1;
      if (isOuterFrame) {
        setPx(grateCol, idx, 40, 52, 68);
      } else if (isBar || isDiag) {
        setPx(grateCol, idx, 32, 42, 54);
      } else {
        setPx(grateCol, idx, 6, 8, 13);
      }

      // 4. CIRCUIT (brighter glowing cyan/mint PCB traces on dark chassis)
      let cr = 12, cg = 16, cb = 25;
      let cer = 0, ceg = 0, ceb = 0;
      const traceA = (y === 22 && x >= 10 && x <= 88) || (x === 88 && y >= 22 && y <= 66) || (y === 66 && x >= 88 && x <= 118);
      const traceB = (x === 36 && y >= 40 && y <= 104) || (y === 104 && x >= 36 && x <= 96);
      const traceC = (y === 48 && x >= 14 && x <= 58) || (x === 58 && y >= 48 && y <= 90);
      const node = (Math.abs(x - 88) <= 3 && Math.abs(y - 66) <= 3) || (Math.abs(x - 36) <= 3 && Math.abs(y - 40) <= 3);

      if (traceA || traceB) {
        cr = 18; cg = 72; cb = 86;
        cer = 0; ceg = 215; ceb = 235;
      } else if (traceC || node) {
        cr = 16; cg = 76; cb = 54;
        cer = 0; ceg = 235; ceb = 140;
      }
      setPx(circuitCol, idx, cr, cg, cb);
      setPx(circuitEm, idx, cer, ceg, ceb);

      // 5. CAUTION STRIPES (amber / void dark 45-deg stripes)
      const stripe = ((x + y) % 32) < 16;
      if (y < 8 || y >= size - 8) {
        setPx(cautionCol, idx, 255, 184, 0);
      } else if (stripe) {
        setPx(cautionCol, idx, 255, 184, 0);
      } else {
        setPx(cautionCol, idx, 14, 16, 22);
      }
    }
  }

  cachedTextures = {
    topColor: makeDataTex(topCol, size),
    topEmissive: makeDataTex(topEm, size),
    wallColor: makeDataTex(wallCol, size),
    wallEmissive: makeDataTex(wallEm, size),
    grateColor: makeDataTex(grateCol, size),
    circuitColor: makeDataTex(circuitCol, size),
    circuitEmissive: makeDataTex(circuitEm, size),
    cautionColor: makeDataTex(cautionCol, size),
  };
  return cachedTextures;
}

function createFirewallMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uGlitch: { value: 0 },
        uVoid: { value: new THREE.Color(PALETTE.voidDark) },
        uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
        uMint: { value: new THREE.Color(PALETTE.safeMint) },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlitch;
      uniform vec3 uVoid;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      #include <fog_pars_fragment>
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        vec2 cell = floor(vec2(vUv.x * 6.0, vUv.y * 10.0 - uTime * 1.8));
        float rnd = hash(cell);
        float rowSlice = hash(vec2(floor(vUv.y * 14.0), floor(uTime * 10.0)));
        float glitchBar = step(0.84 - uGlitch * 0.15, rowSlice);
        float scan = 0.72 + 0.28 * sin(vUv.y * 42.0 - uTime * 6.0);
        vec3 accent = mix(uCyan, uMint, step(0.55, rnd));
        float active = step(0.62, rnd) * 0.55 + glitchBar * 0.45;
        vec3 col = mix(uVoid * 1.4, accent, clamp(active * scan, 0.0, 0.85));
        float alpha = 0.74 + 0.22 * active;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
}

function addWallGreebles(group, w, h, d, seedVal) {
  const faces = [
    { nx: 0, nz: 1, faceW: w, faceD: d, rotY: 0 },
    { nx: 0, nz: -1, faceW: w, faceD: d, rotY: Math.PI },
    { nx: 1, nz: 0, faceW: d, faceD: w, rotY: Math.PI / 2 },
    { nx: -1, nz: 0, faceW: d, faceD: w, rotY: -Math.PI / 2 },
  ];

  const darkTransforms = [];
  const ribTransforms = [];
  const neonTransforms = [];
  const neonColors = [];

  const dummy = new THREE.Object3D();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();

  const pushBox = (list, f, lx, ly, lz, sx, sy, sz) => {
    const rad = f.faceD * 0.5;
    e.set(0, f.rotY, 0);
    q.setFromEuler(e);
    pos.set(lx, ly, rad + lz).applyQuaternion(q);
    scl.set(sx, sy, sz);
    dummy.position.copy(pos);
    dummy.quaternion.copy(q);
    dummy.scale.copy(scl);
    dummy.updateMatrix();
    list.push(dummy.matrix.clone());
  };

  let dressedAny = false;
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi];
    if (h < 1.5 || f.faceW < 1.0) continue;
    dressedAny = true;

    const spanW = Math.max(0.4, f.faceW - 0.5);
    const numBays = Math.max(1, Math.min(8, Math.floor(spanW / 2.2)));
    const bayW = spanW / numBays;

    // Top & bottom continuous neon accent seams along tall walls
    pushBox(neonTransforms, f, 0, h - 0.08, 0.018, spanW, 0.032, 0.025);
    neonColors.push(PALETTE.clientCyan);
    if (h >= 2.2) {
      pushBox(neonTransforms, f, 0, 0.10, 0.018, spanW, 0.026, 0.024);
      neonColors.push(PALETTE.safeMint);
    }

    // Horizontal overhead conduit pipe along wall
    const pipeY = Math.min(h - 0.28, h * 0.78);
    pushBox(darkTransforms, f, 0, pipeY, 0.045, spanW, 0.085, 0.085);

    for (let b = 0; b < numBays; b++) {
      const bx = -spanW * 0.5 + (b + 0.5) * bayW;
      const rnd = Math.abs(Math.sin((seedVal + fi * 7 + b * 13) * 19.31) * 43758.5453) % 1;

      if (rnd < 0.36) {
        // Vertical conduit pair + junction box
        const jx = bx + (rnd - 0.18) * bayW * 0.4;
        pushBox(darkTransforms, f, jx - 0.11, h * 0.5, 0.04, 0.065, h - 0.36, 0.07);
        pushBox(darkTransforms, f, jx + 0.11, h * 0.5, 0.04, 0.055, h - 0.36, 0.06);
        pushBox(darkTransforms, f, jx, h * 0.46, 0.065, 0.36, 0.44, 0.11);
        pushBox(neonTransforms, f, jx, h * 0.46 + 0.14, 0.125, 0.22, 0.028, 0.016);
        neonColors.push(PALETTE.safeMint);
      } else if (rnd < 0.72) {
        // Vent grille frame + metallic louver ribs
        const vx = bx;
        const vy = Math.min(h * 0.52, h - 0.55);
        pushBox(darkTransforms, f, vx, vy, 0.032, 0.72, 0.52, 0.06);
        for (let r = -2; r <= 2; r++) {
          pushBox(ribTransforms, f, vx, vy + r * 0.08, 0.065, 0.62, 0.032, 0.035);
        }
        pushBox(neonTransforms, f, vx - 0.34, vy, 0.065, 0.022, 0.46, 0.016);
        neonColors.push(PALETTE.clientCyan);
      } else {
        // Cable tray + vertical pilaster rib
        pushBox(darkTransforms, f, bx, h * 0.5, 0.05, 0.22, h - 0.24, 0.095);
        pushBox(ribTransforms, f, bx, h * 0.32, 0.10, 0.26, 0.09, 0.04);
        pushBox(ribTransforms, f, bx, h * 0.66, 0.10, 0.26, 0.09, 0.04);
        pushBox(neonTransforms, f, bx, h * 0.5, 0.102, 0.03, h * 0.42, 0.016);
        neonColors.push(PALETTE.clientCyan);
      }
    }
  }

  if (!dressedAny) return null;

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x151b26,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.15,
    roughness: 0.48,
    metalness: 0.78,
    flatShading: true,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    emissive: 0x05141c,
    emissiveIntensity: 0.2,
    roughness: 0.38,
    metalness: 0.82,
    flatShading: true,
  });
  const neonMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
  });

  if (darkTransforms.length > 0) {
    const inst = new THREE.InstancedMesh(unitBox, darkMat, darkTransforms.length);
    for (let i = 0; i < darkTransforms.length; i++) inst.setMatrixAt(i, darkTransforms[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }
  if (ribTransforms.length > 0) {
    const inst = new THREE.InstancedMesh(unitBox, ribMat, ribTransforms.length);
    for (let i = 0; i < ribTransforms.length; i++) inst.setMatrixAt(i, ribTransforms[i]);
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    group.add(inst);
  }
  if (neonTransforms.length > 0) {
    const inst = new THREE.InstancedMesh(unitBox, neonMat, neonTransforms.length);
    const c = new THREE.Color();
    for (let i = 0; i < neonTransforms.length; i++) {
      inst.setMatrixAt(i, neonTransforms[i]);
      c.setHex(neonColors[i]);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  return neonMat;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const rawSurf = options.surface;
  const surface = (rawSurf === 'grate' || rawSurf === 'hazard' || rawSurf === 'circuit' || rawSurf === 'firewall')
    ? rawSurf
    : 'default';

  const group = new THREE.Group();
  const tex = getCachedTextures();
  const seedVal = (++blockSeedCounter) + Math.round(w * 7 + h * 13 + d * 19);

  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const faceScales = [
    [d / 2, h / 2],
    [d / 2, h / 2],
    [w / 2, d / 2],
    [w / 2, d / 2],
    [w / 2, h / 2],
    [w / 2, h / 2],
  ];
  for (let f = 0; f < 6; f++) {
    const su = faceScales[f][0];
    const sv = faceScales[f][1];
    const base = f * 4;
    for (let v = 0; v < 4; v++) {
      const i = base + v;
      uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    }
  }
  uv.needsUpdate = true;

  let firewallMat = null;
  let circuitMat = null;
  let boxMat;

  if (surface === 'firewall') {
    firewallMat = createFirewallMaterial();
    boxMat = firewallMat;
  } else if (surface === 'grate') {
    const grateMat = new THREE.MeshStandardMaterial({
      map: tex.grateColor,
      emissive: 0x061620,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.85,
      flatShading: true,
    });
    boxMat = grateMat;
  } else if (surface === 'circuit') {
    circuitMat = new THREE.MeshStandardMaterial({
      map: tex.circuitColor,
      emissive: 0xffffff,
      emissiveMap: tex.circuitEmissive,
      emissiveIntensity: 0.55,
      roughness: 0.46,
      metalness: 0.62,
      flatShading: true,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: tex.topColor,
      emissive: 0xffffff,
      emissiveMap: tex.topEmissive,
      emissiveIntensity: 0.28,
      roughness: 0.52,
      metalness: 0.55,
      flatShading: true,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: PALETTE.voidDark,
      roughness: 0.75,
      metalness: 0.4,
      flatShading: true,
    });
    boxMat = [circuitMat, circuitMat, topMat, bottomMat, circuitMat, circuitMat];
  } else {
    const wallMat = new THREE.MeshStandardMaterial({
      map: tex.wallColor,
      emissive: 0xffffff,
      emissiveMap: tex.wallEmissive,
      emissiveIntensity: 0.18,
      roughness: 0.58,
      metalness: 0.55,
      flatShading: true,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: tex.topColor,
      emissive: 0xffffff,
      emissiveMap: tex.topEmissive,
      emissiveIntensity: 0.26,
      roughness: 0.52,
      metalness: 0.55,
      flatShading: true,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      color: PALETTE.voidDark,
      roughness: 0.75,
      metalness: 0.4,
      flatShading: true,
    });
    boxMat = [wallMat, wallMat, topMat, bottomMat, wallMat, wallMat];
  }

  const box = new THREE.Mesh(geo, boxMat);
  box.position.y = h / 2;
  if (surface !== 'firewall') {
    box.castShadow = true;
    box.receiveShadow = true;
  }

  const edgeMat = new THREE.LineBasicMaterial({
    color: surface === 'hazard' ? PALETTE.hazardAmber : (surface === 'firewall' ? PALETTE.safeMint : PALETTE.clientCyan),
    transparent: true,
    opacity: surface === 'firewall' ? 0.65 : 0.28,
  });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 15), edgeMat);
  box.add(edges);
  group.add(box);

  // Hazard surface: amber/black caution edging strips around top perimeter
  if (surface === 'hazard' && w >= 0.4 && d >= 0.4) {
    const stripW = Math.min(0.24, Math.min(w, d) * 0.22);
    const makeCautionStrip = (sw, sd, px, pz) => {
      const sGeo = new THREE.PlaneGeometry(sw, sd);
      const sUv = sGeo.attributes.uv;
      for (let i = 0; i < sUv.count; i++) {
        sUv.setXY(i, sUv.getX(i) * (sw / 1.0), sUv.getY(i) * (sd / stripW));
      }
      sUv.needsUpdate = true;
      const sMat = new THREE.MeshStandardMaterial({
        map: tex.cautionColor,
        emissive: PALETTE.hazardAmber,
        emissiveIntensity: 0.22,
        roughness: 0.45,
        metalness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const strip = new THREE.Mesh(sGeo, sMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(px, h + 0.002, pz);
      strip.receiveShadow = true;
      group.add(strip);
    };
    makeCautionStrip(w, stripW, 0, d * 0.5 - stripW * 0.5);
    makeCautionStrip(w, stripW, 0, -(d * 0.5 - stripW * 0.5));
    const innerD = Math.max(0.05, d - stripW * 2);
    makeCautionStrip(stripW, innerD, w * 0.5 - stripW * 0.5, 0);
    makeCautionStrip(stripW, innerD, -(w * 0.5 - stripW * 0.5), 0);
  }

  let wallNeonMat = null;
  if (surface !== 'firewall') {
    wallNeonMat = addWallGreebles(group, w, h, d, seedVal);
  }

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const g = desyncState.glitch || 0;
    const flicker = g > 0.2 && Math.sin(time * 53.0 + seedVal) > 0.25 ? 0.35 : 1.0;

    if (wallNeonMat) {
      wallNeonMat.opacity = (0.58 + 0.14 * Math.sin(time * 2.2 + seedVal)) * flicker;
    }
    if (circuitMat) {
      circuitMat.emissiveIntensity = (0.48 + 0.22 * Math.sin(time * 2.4 + seedVal)) * flicker;
    }
    if (firewallMat) {
      firewallMat.uniforms.uTime.value = time;
      firewallMat.uniforms.uGlitch.value = Math.min(1.5, 0.35 + g);
      edgeMat.opacity = 0.55 + 0.3 * Math.sin(time * 12.0);
    } else {
      edgeMat.opacity = (0.28 + Math.min(0.22, g * 0.18)) * flicker;
    }
  };

  return group;
}
