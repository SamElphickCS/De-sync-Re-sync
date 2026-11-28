import * as THREE from 'three';

const BOUNDS = [520, 260, 520]; // PIVOT: center

const THEME_CONFIGS = {
  meadow: {
    zenith: 0x1d75d8,
    mid: 0x54b2f6,
    horizon: 0xbdeeff,
    nadir: 0x7ac0e6,
    glowColor: 0xfff0b3,
    glowStrength: 0.36,
    glowPower: 8.0,
    celestialDir: [0.54, 0.43, -0.72],
    celestialType: 'sun',
  },
  desert: {
    zenith: 0x1c1338,
    mid: 0x73325f,
    horizon: 0xf48c42,
    nadir: 0x3b1d2e,
    glowColor: 0xffaa44,
    glowStrength: 0.62,
    glowPower: 5.5,
    celestialDir: [-0.52, 0.14, -0.84],
    celestialType: 'dusk_sun',
  },
  winter: {
    zenith: 0x050a18,
    mid: 0x0c1e40,
    horizon: 0x264b75,
    nadir: 0x071022,
    glowColor: 0x8cc8ff,
    glowStrength: 0.25,
    glowPower: 10.0,
    celestialDir: [0.48, 0.46, -0.74],
    celestialType: 'moon',
  },
};

function createRng(seed = 1337) {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureSkyObject(obj) {
  obj.renderOrder = -2;
  obj.castShadow = false;
  obj.receiveShadow = false;
  return obj;
}

function createSkyDomeMesh(rx, ry, rz, cfg) {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const sunDir = new THREE.Vector3(...cfg.celestialDir).normalize();

  const mat = new THREE.ShaderMaterial({
    fog: false,
    depthWrite: false,
    transparent: false,
    side: THREE.BackSide,
    uniforms: {
      uZenith: { value: new THREE.Color(cfg.zenith) },
      uMid: { value: new THREE.Color(cfg.mid) },
      uHorizon: { value: new THREE.Color(cfg.horizon) },
      uNadir: { value: new THREE.Color(cfg.nadir) },
      uGlowColor: { value: new THREE.Color(cfg.glowColor) },
      uSunDir: { value: sunDir },
      uGlowStrength: { value: cfg.glowStrength },
      uGlowPower: { value: cfg.glowPower },
    },
    vertexShader: /* glsl */ `
      varying vec3 vUnitDir;
      void main() {
        vUnitDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uNadir;
      uniform vec3 uGlowColor;
      uniform vec3 uSunDir;
      uniform float uGlowStrength;
      uniform float uGlowPower;
      varying vec3 vUnitDir;

      void main() {
        vec3 dir = normalize(vUnitDir);
        float h = dir.y;

        vec3 sky;
        if (h >= 0.0) {
          float tMid = smoothstep(0.0, 0.34, h);
          float tTop = smoothstep(0.24, 0.92, h);
          sky = mix(uHorizon, uMid, tMid);
          sky = mix(sky, uZenith, tTop);
        } else {
          float tDown = smoothstep(0.0, -0.55, h);
          sky = mix(uHorizon, uNadir, tDown);
        }

        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float halo = pow(sunDot, uGlowPower) * uGlowStrength;
        float horizonBloom = pow(1.0 - min(1.0, abs(h) * 3.4), 2.0) * (0.25 + 0.75 * sunDot) * uGlowStrength * 0.45;
        sky = mix(sky, uGlowColor, clamp(halo + horizonBloom, 0.0, 0.85));

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const mesh = configureSkyObject(new THREE.Mesh(geo, mat));
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

function buildCelestialBody(rx, ry, rz, cfg) {
  const dir = new THREE.Vector3(...cfg.celestialDir).normalize();
  const distFactor = 0.82;
  const cx = dir.x * rx * distFactor;
  const cy = dir.y * ry * distFactor;
  const cz = dir.z * rz * distFactor;
  const minR = Math.min(rx, ry, rz);

  const holder = configureSkyObject(new THREE.Group());
  holder.position.set(cx, cy, cz);

  const isDusk = cfg.celestialType === 'dusk_sun';
  const isMoon = cfg.celestialType === 'moon';
  const coreRadius = minR * (isDusk ? 0.11 : (isMoon ? 0.075 : 0.085));

  const coreGeo = new THREE.IcosahedronGeometry(coreRadius, 1).toNonIndexed();
  const posAttr = coreGeo.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);

  const cTop = new THREE.Color(isDusk ? 0xffe082 : (isMoon ? 0xf4f9ff : 0xfff8d6));
  const cBot = new THREE.Color(isDusk ? 0xff5e36 : (isMoon ? 0x8bb2de : 0xffd257));
  const lightAxis = isMoon
    ? new THREE.Vector3(0.55, 0.65, 0.52).normalize()
    : new THREE.Vector3(0, 1, 0);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const faceN = new THREE.Vector3();
  const tmpCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i += 3) {
    vA.fromBufferAttribute(posAttr, i);
    vB.fromBufferAttribute(posAttr, i + 1);
    vC.fromBufferAttribute(posAttr, i + 2);
    faceN.subVectors(vB, vA).cross(vC.sub(vA)).normalize();
    const shade = THREE.MathUtils.clamp(faceN.dot(lightAxis) * 0.5 + 0.5, 0, 1);
    tmpCol.copy(cBot).lerp(cTop, shade);
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = tmpCol.r;
      colors[idx + 1] = tmpCol.g;
      colors[idx + 2] = tmpCol.b;
    }
  }
  coreGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const outerHaloGeo = new THREE.IcosahedronGeometry(coreRadius * 2.15, 1);
  const outerHaloMat = new THREE.MeshBasicMaterial({
    color: isDusk ? 0xe04538 : (isMoon ? 0x4682cc : 0xffb336),
    transparent: true,
    opacity: isDusk ? 0.15 : (isMoon ? 0.10 : 0.13),
    blending: THREE.AdditiveBlending,
    fog: false,
    depthWrite: false,
  });
  const outerHalo = configureSkyObject(new THREE.Mesh(outerHaloGeo, outerHaloMat));
  outerHalo.position.copy(dir).multiplyScalar(minR * 0.02);
  holder.add(outerHalo);

  const innerHaloGeo = new THREE.IcosahedronGeometry(coreRadius * 1.48, 1);
  const innerHaloMat = new THREE.MeshBasicMaterial({
    color: isDusk ? 0xff7b33 : (isMoon ? 0x8cc8ff : 0xffd566),
    transparent: true,
    opacity: isDusk ? 0.34 : (isMoon ? 0.24 : 0.32),
    blending: THREE.AdditiveBlending,
    fog: false,
    depthWrite: false,
  });
  const innerHalo = configureSkyObject(new THREE.Mesh(innerHaloGeo, innerHaloMat));
  innerHalo.position.copy(dir).multiplyScalar(minR * 0.01);
  holder.add(innerHalo);

  const coreMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.99,
    fog: false,
    depthWrite: false,
  });
  const coreMesh = configureSkyObject(new THREE.Mesh(coreGeo, coreMat));
  if (isDusk) {
    coreMesh.scale.set(1.06, 0.92, 1.06);
  }
  holder.add(coreMesh);

  return { holder, innerHalo, outerHalo };
}

function buildLowPolyCloudGeometry(rng, palette) {
  const puffCount = 5 + Math.floor(rng() * 2);
  const basePuff = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const basePos = basePuff.getAttribute('position');
  const vertPerPuff = basePos.count;
  const totalVerts = puffCount * vertPerPuff;

  const positions = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const cTop = new THREE.Color(palette.top);
  const cMid = new THREE.Color(palette.mid);
  const cBot = new THREE.Color(palette.bottom);
  const tmpCol = new THREE.Color();

  let cursor = 0;
  for (let p = 0; p < puffCount; p++) {
    const spread = (p - (puffCount - 1) * 0.5) * 0.95;
    const isCenter = Math.abs(spread) < 0.7;
    const rad = isCenter ? (1.15 + rng() * 0.35) : (0.72 + rng() * 0.32);

    offset.set(
      spread * 1.15 + (rng() - 0.5) * 0.35,
      (isCenter ? 0.28 : 0.0) + (rng() - 0.5) * 0.25,
      (rng() - 0.5) * 0.65
    );
    euler.set(rng() * 0.5, rng() * Math.PI, rng() * 0.4);
    quat.setFromEuler(euler);
    scale.set(rad * 1.25, rad * 0.72, rad * 0.95);
    mat4.compose(offset, quat, scale);

    for (let i = 0; i < vertPerPuff; i += 3) {
      vA.fromBufferAttribute(basePos, i).applyMatrix4(mat4);
      vB.fromBufferAttribute(basePos, i + 1).applyMatrix4(mat4);
      vC.fromBufferAttribute(basePos, i + 2).applyMatrix4(mat4);

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      normal.crossVectors(e1, e2).normalize();

      const ny = normal.y;
      const jitter = (rng() - 0.5) * 0.045;
      if (ny >= 0) {
        tmpCol.copy(cMid).lerp(cTop, Math.min(1, ny * 1.15));
      } else {
        tmpCol.copy(cMid).lerp(cBot, Math.min(1, -ny * 1.15));
      }
      tmpCol.offsetHSL(0, 0, jitter);

      const verts = [vA, vB, vC];
      for (let k = 0; k < 3; k++) {
        const dst = cursor * 3;
        positions[dst] = verts[k].x;
        positions[dst + 1] = verts[k].y;
        positions[dst + 2] = verts[k].z;
        colors[dst] = tmpCol.r;
        colors[dst + 1] = tmpCol.g;
        colors[dst + 2] = tmpCol.b;
        cursor++;
      }
    }
  }

  basePuff.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function buildDriftingClouds(rx, ry, rz, theme, rng) {
  const isWinter = theme === 'winter';
  const count = isWinter ? 8 : 14;
  const palette = isWinter
    ? { top: 0x6a8ab8, mid: 0x3b5882, bottom: 0x1d2f4d }
    : { top: 0xffffff, mid: 0xedf6ff, bottom: 0xc2dbf2 };

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: isWinter ? 0.42 : 0.95,
    fog: false,
    depthWrite: false,
  });

  const minHoriz = Math.min(rx, rz);
  const orbitR = minHoriz * 0.76;
  const cloudUnitScale = Math.min(minHoriz, ry * 2) * 0.032;

  const cloudRig = [];
  const root = configureSkyObject(new THREE.Group());

  for (let i = 0; i < count; i++) {
    const geo = buildLowPolyCloudGeometry(rng, palette);
    const mesh = configureSkyObject(new THREE.Mesh(geo, mat));

    const elev = THREE.MathUtils.lerp(0.22, 0.92, rng()); // radians above horizon
    const rFactor = 0.88 + rng() * 0.14;
    const horizDist = Math.cos(elev) * orbitR * rFactor;
    const baseY = Math.sin(elev) * ry * 0.76;
    const s = cloudUnitScale * (0.85 + rng() * 0.55);

    mesh.position.set(horizDist, baseY, 0);
    mesh.scale.set(s * 1.25, s * 0.85, s);
    mesh.rotation.y = Math.PI * 0.5;

    const pivot = configureSkyObject(new THREE.Group());
    const baseAngle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    pivot.rotation.y = baseAngle;
    pivot.add(mesh);
    root.add(pivot);

    cloudRig.push({
      pivot,
      mesh,
      baseAngle,
      baseY,
      driftSpeed: (isWinter ? 0.008 : 0.012) * (0.75 + rng() * 0.55),
      bobPhase: rng() * Math.PI * 2,
      bobAmp: ry * 0.008,
    });
  }

  return { root, cloudRig };
}

function buildTwinklingStars(rx, ry, rz, theme, cfg, rng) {
  const isDesert = theme === 'desert';
  const count = isDesert ? 26 : 90;
  const starGeoBase = new THREE.OctahedronGeometry(1, 0).toNonIndexed();
  const basePos = starGeoBase.getAttribute('position');
  const vertPerStar = basePos.count; // 24

  const positions = new Float32Array(count * vertPerStar * 3);
  const centers = new Float32Array(count * vertPerStar * 3);
  const colors = new Float32Array(count * vertPerStar * 3);
  const twinkles = new Float32Array(count * vertPerStar * 2);

  const sunDir = new THREE.Vector3(...cfg.celestialDir).normalize();
  const dir = new THREE.Vector3();
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  const tmpCol = new THREE.Color();
  const minDim = Math.min(rx, ry, rz);

  const starPalette = isDesert
    ? [0xfff2cf, 0xffd9b3, 0xe8d9ff]
    : [0xffffff, 0xc7e8ff, 0x9fd2ff, 0xffecc7];

  let cursor = 0;
  for (let i = 0; i < count; i++) {
    // Rejection sample upper sky and keep clear of sun in desert dusk
    for (let attempt = 0; attempt < 16; attempt++) {
      const theta = rng() * Math.PI * 2;
      const minSin = isDesert ? 0.44 : 0.10;
      const sinPhi = THREE.MathUtils.lerp(minSin, 0.985, Math.pow(rng(), 0.78));
      const cosPhi = Math.sqrt(Math.max(0, 1 - sinPhi * sinPhi));
      dir.set(Math.cos(theta) * cosPhi, sinPhi, Math.sin(theta) * cosPhi);
      if (!isDesert || dir.dot(sunDir) < 0.72) break;
    }

    const rScale = 0.91 + rng() * 0.03;
    center.set(dir.x * rx * rScale, dir.y * ry * rScale, dir.z * rz * rScale);
    const starSize = minDim * (0.0065 + Math.pow(rng(), 2.2) * 0.0085);
    const stretchY = 1.2 + rng() * 0.45;
    tmpCol.setHex(starPalette[Math.floor(rng() * starPalette.length)]);

    const speed = 1.4 + rng() * 2.8;
    const phase = rng() * Math.PI * 2;

    for (let k = 0; k < vertPerStar; k++) {
      v.fromBufferAttribute(basePos, k);
      const dst3 = cursor * 3;
      const dst2 = cursor * 2;
      positions[dst3] = center.x + v.x * starSize;
      positions[dst3 + 1] = center.y + v.y * starSize * stretchY;
      positions[dst3 + 2] = center.z + v.z * starSize;

      centers[dst3] = center.x;
      centers[dst3 + 1] = center.y;
      centers[dst3 + 2] = center.z;

      colors[dst3] = tmpCol.r;
      colors[dst3 + 1] = tmpCol.g;
      colors[dst3 + 2] = tmpCol.b;

      twinkles[dst2] = speed;
      twinkles[dst2 + 1] = phase;
      cursor++;
    }
  }

  starGeoBase.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(centers, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkles, 2));
  geo.computeBoundingSphere();

  const mat = new THREE.ShaderMaterial({
    fog: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBaseAlpha: { value: isDesert ? 0.78 : 0.92 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute vec3 aCenter;
      attribute vec3 aColor;
      attribute vec2 aTwinkle;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float wave = 0.5 + 0.5 * sin(uTime * aTwinkle.x + aTwinkle.y);
        float pulse = mix(0.68, 1.18, wave);
        vec3 pos = aCenter + (position - aCenter) * pulse;
        vColor = aColor;
        vTwinkle = mix(0.32, 1.0, wave * wave);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBaseAlpha;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        gl_FragColor = vec4(vColor, uBaseAlpha * vTwinkle);
      }
    `,
  });

  return configureSkyObject(new THREE.Mesh(geo, mat));
}

function buildHorizonMist(rx, ry, rz, theme) {
  const isWinter = theme === 'winter';
  const geo = new THREE.CylinderGeometry(1, 1, 1, 32, 2, true);
  const mat = new THREE.ShaderMaterial({
    fog: false,
    depthWrite: false,
    transparent: true,
    side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(isWinter ? 0x9ec9f5 : 0xff8d4d) },
      uOpacity: { value: isWinter ? 0.22 : 0.14 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vAngle;
      void main() {
        vUv = uv;
        vAngle = atan(position.z, position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vAngle;
      void main() {
        float bell = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float verticalFade = bell * bell;
        float wisp = 0.76 + 0.24 * sin(vAngle * 5.0 + uTime * 0.08) * cos(vAngle * 3.0 - uTime * 0.05);
        float alpha = verticalFade * wisp * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const mesh = configureSkyObject(new THREE.Mesh(geo, mat));
  mesh.scale.set(rx * 0.88, ry * 0.36, rz * 0.88);
  mesh.position.set(0, ry * 0.02, 0);
  return mesh;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const rx = w * 0.5;
  const ry = h * 0.5;
  const rz = d * 0.5;

  const rawTheme = options.theme || 'meadow';
  const theme = THEME_CONFIGS[rawTheme] ? rawTheme : 'meadow';
  const cfg = THEME_CONFIGS[theme];
  const rng = createRng(options.seed ?? (theme === 'desert' ? 2407 : (theme === 'winter' ? 9103 : 1337)));

  const group = configureSkyObject(new THREE.Group());

  // 1. Sky enclosure dome (opaque BackSide at renderOrder = -2 draws before transparent sky features)
  group.add(createSkyDomeMesh(rx, ry, rz, cfg));

  // 2. Celestial body (sun / low setting sun / faceted moon)
  const celestial = buildCelestialBody(rx, ry, rz, cfg);
  group.add(celestial.holder);

  // 3. Drifting faceted clouds (meadow & winter)
  let cloudRig = null;
  if (theme === 'meadow' || theme === 'winter') {
    const clouds = buildDriftingClouds(rx, ry, rz, theme, rng);
    cloudRig = clouds.cloudRig;
    group.add(clouds.root);
  }

  // 4. Twinkling low-poly stars (desert & winter)
  let starMesh = null;
  if (theme === 'desert' || theme === 'winter') {
    starMesh = buildTwinklingStars(rx, ry, rz, theme, cfg, rng);
    group.add(starMesh);
  }

  // 5. Faint frosty horizon mist (winter) / subtle dusk horizon haze (desert)
  let mistMesh = null;
  if (theme === 'winter' || theme === 'desert') {
    mistMesh = buildHorizonMist(rx, ry, rz, theme);
    group.add(mistMesh);
  }

  group.userData.state = {
    anim: 'drift',
    animTime: 0,
  };

  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const pulse = 1.0 + Math.sin(time * 0.7) * 0.03;
    celestial.innerHalo.scale.set(pulse, pulse, pulse);
    celestial.outerHalo.scale.set(1.0 + Math.cos(time * 0.45) * 0.04, 1.0 + Math.cos(time * 0.45) * 0.04, 1.0 + Math.cos(time * 0.45) * 0.04);

    if (cloudRig) {
      for (let i = 0; i < cloudRig.length; i++) {
        const c = cloudRig[i];
        c.pivot.rotation.y = c.baseAngle + time * c.driftSpeed;
        c.mesh.position.y = c.baseY + Math.sin(time * 0.35 + c.bobPhase) * c.bobAmp;
      }
    }

    if (starMesh) {
      starMesh.material.uniforms.uTime.value = time;
    }

    if (mistMesh) {
      mistMesh.material.uniforms.uTime.value = time;
    }
  };

  return group;
}
