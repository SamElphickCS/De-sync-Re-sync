import * as THREE from 'three';

export const PALETTE = {
  voidDark: 0x0b0e14,
  clientCyan: 0x00f0ff,
  serverMagenta: 0xff0055,
  hazardAmber: 0xffb800,
  safeMint: 0x00ff88,
};

export function createCyberBodyMaterial(colorHex = PALETTE.voidDark, emissiveHex = PALETTE.clientCyan, emissiveIntensity = 0.25) {
  return new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity,
    roughness: 0.35,
    metalness: 0.7,
    flatShading: true,
  });
}

export function createNeonEdgeMaterial(colorHex = PALETTE.clientCyan, opacity = 0.9) {
  return new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: opacity < 1,
    opacity,
  });
}

export function createGhostWireMaterial(colorHex = PALETTE.serverMagenta, opacity = 0.45) {
  return new THREE.MeshBasicMaterial({
    color: colorHex,
    wireframe: true,
    transparent: true,
    opacity,
  });
}

export function attachNeonEdges(mesh, colorHex = PALETTE.clientCyan) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, 15);
  const line = new THREE.LineSegments(edges, createNeonEdgeMaterial(colorHex));
  mesh.add(line);
  return line;
}

export function createHoloShaderMaterial(colorHex = PALETTE.clientCyan, options = {}) {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: options.side ?? THREE.DoubleSide,
    blending: options.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uColor: { value: new THREE.Color(colorHex) },
        uTime: { value: 0 },
        uOpacity: { value: options.opacity ?? 0.45 },
        uScanDensity: { value: options.scanDensity ?? 28.0 },
        uScanSpeed: { value: options.scanSpeed ?? 2.8 },
        uFresnelPower: { value: options.fresnelPower ?? 1.7 },
        uGlitch: { value: 0.0 },
      },
    ]),
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlitch;
      varying vec3 vLocalPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      #include <fog_pars_vertex>
      void main() {
        vec3 transformed = position;
        if (uGlitch > 0.001) {
          float slice = floor(position.y * 16.0 + uTime * 22.0);
          float j = fract(sin(slice * 127.1) * 43758.5453) - 0.5;
          transformed.x += j * uGlitch * 0.04;
        }
        vLocalPos = transformed;
        vViewNormal = normalize(normalMatrix * normal);
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uScanDensity;
      uniform float uScanSpeed;
      uniform float uFresnelPower;
      uniform float uGlitch;
      varying vec3 vLocalPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      #include <fog_pars_fragment>
      void main() {
        float fresnel = pow(1.0 - clamp(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 0.0, 1.0), uFresnelPower);
        float scan = 0.62 + 0.38 * sin(vLocalPos.y * uScanDensity - uTime * uScanSpeed);
        float gBar = 0.0;
        if (uGlitch > 0.001) {
          gBar = step(0.84, fract(sin(floor(vLocalPos.y * 24.0 + uTime * 31.0) * 91.7) * 43758.5453)) * uGlitch;
        }
        vec3 col = mix(uColor, vec3(1.0), clamp(fresnel * 0.45 + gBar * 0.35, 0.0, 0.7));
        float alpha = clamp((0.35 + fresnel * 0.85) * scan + gBar * 0.25, 0.0, 1.0) * uOpacity;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
}

export function createLaserShaderMaterial(colorHex = PALETTE.serverMagenta) {
  return new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uColor: { value: new THREE.Color(colorHex) },
        uTime: { value: 0 },
        uIntensity: { value: 0.04 },
        uBeamCount: { value: 8.0 },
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
      uniform float uTime;
      uniform float uIntensity;
      uniform float uBeamCount;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        float band = abs(fract(vUv.y * uBeamCount) - 0.5) * 2.0;
        float core = pow(clamp(1.0 - band, 0.0, 1.0), 6.0);
        float halo = pow(clamp(1.0 - band, 0.0, 1.0), 1.8);
        float flow = 0.82 + 0.18 * sin(vUv.x * 28.0 - uTime * 18.0 + floor(vUv.y * uBeamCount) * 1.7);
        float veil = 0.18 * flow;
        vec3 col = mix(uColor, vec3(1.0), core * 0.72 * clamp(uIntensity, 0.0, 1.0));
        float alpha = clamp((veil + halo * 0.65 + core * 0.9) * uIntensity, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
}

export function buildRunnerSilhouette(mats) {
  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const cast = !!mats.castShadow;
  const addPart = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, withEdge = false, isShadowed = true) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = cast && isShadowed;
    mesh.receiveShadow = cast && isShadowed;
    if (withEdge && mats.edgeMat) {
      const edges = new THREE.EdgesGeometry(geo, 22);
      const line = new THREE.LineSegments(edges, mats.edgeMat);
      line.castShadow = false;
      line.receiveShadow = false;
      mesh.add(line);
    }
    parent.add(mesh);
    return mesh;
  };

  // Articulated legs with knee sub-pivots (hip at y = 0.86)
  const makeLeg = (sideSign) => {
    const leg = new THREE.Group();
    leg.position.set(sideSign * 0.115, 0.86, 0);
    addPart(leg, new THREE.CylinderGeometry(0.075, 0.058, 0.42, 6), mats.suit, 0, -0.21, 0);

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    leg.add(knee);

    addPart(knee, new THREE.BoxGeometry(0.095, 0.09, 0.11), mats.armor, 0, 0, 0.025, 0, 0, 0, true);
    addPart(knee, new THREE.CylinderGeometry(0.062, 0.052, 0.36, 6), mats.armor, 0, -0.20, 0, 0, 0, 0, true);
    addPart(knee, new THREE.BoxGeometry(0.11, 0.095, 0.23), mats.suit, 0, -0.382, 0.035);
    addPart(knee, new THREE.BoxGeometry(0.08, 0.022, 0.03), mats.accent, 0, -0.38, -0.08, 0, 0, 0, false, false);

    bodyRig.add(leg);
    return { leg, knee };
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Pelvis / Waist
  const pelvisGeo = new THREE.CylinderGeometry(0.145, 0.125, 0.16, 6);
  const pelvis = addPart(bodyRig, pelvisGeo, mats.suit, 0, 0.88, 0);
  pelvis.scale.set(1.12, 1, 0.82);

  // Torso (pivot at y = 0.96)
  const torso = new THREE.Group();
  torso.position.set(0, 0.96, 0);
  bodyRig.add(torso);

  const chestGeo = new THREE.CylinderGeometry(0.20, 0.135, 0.44, 6);
  const chest = addPart(torso, chestGeo, mats.armor, 0, 0.22, 0, 0, 0, 0, true);
  chest.scale.set(1.14, 1, 0.78);

  addPart(torso, new THREE.BoxGeometry(0.20, 0.24, 0.07), mats.armor, 0, 0.25, 0.13, -0.1, 0, 0);
  addPart(torso, new THREE.CylinderGeometry(0.125, 0.145, 0.08, 6), mats.suit, 0, 0.46, -0.01);

  // Shoulder pauldrons & top trims
  addPart(torso, new THREE.BoxGeometry(0.11, 0.09, 0.17), mats.armor, -0.21, 0.40, 0, 0, 0, 0.25, true);
  addPart(torso, new THREE.BoxGeometry(0.11, 0.09, 0.17), mats.armor, 0.21, 0.40, 0, 0, 0, -0.25, true);
  addPart(torso, new THREE.BoxGeometry(0.09, 0.02, 0.14), mats.accent, -0.215, 0.448, 0, 0, 0, 0.25, false, false);
  addPart(torso, new THREE.BoxGeometry(0.09, 0.02, 0.14), mats.accent, 0.215, 0.448, 0, 0, 0, -0.25, false, false);

  // Dorsal neural spine pack (-Z back)
  const backpack = new THREE.Group();
  torso.add(backpack);
  addPart(backpack, new THREE.BoxGeometry(0.15, 0.32, 0.09), mats.suit, 0, 0.24, -0.14, 0, 0, 0, true);
  const spinePips = [
    addPart(backpack, new THREE.BoxGeometry(0.095, 0.035, 0.025), mats.accent, 0, 0.14, -0.188, 0, 0, 0, false, false),
    addPart(backpack, new THREE.BoxGeometry(0.095, 0.035, 0.025), mats.accent, 0, 0.24, -0.188, 0, 0, 0, false, false),
    addPart(backpack, new THREE.BoxGeometry(0.095, 0.035, 0.025), mats.accent, 0, 0.34, -0.188, 0, 0, 0, false, false),
  ];

  // Articulated arms with elbow sub-pivots (parented to torso at y = 0.39)
  const makeArm = (sideSign) => {
    const arm = new THREE.Group();
    arm.position.set(sideSign * 0.235, 0.39, 0);
    addPart(arm, new THREE.CylinderGeometry(0.052, 0.044, 0.26, 6), mats.suit, 0, -0.13, 0);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    arm.add(elbow);

    addPart(elbow, new THREE.CylinderGeometry(0.046, 0.038, 0.26, 6), mats.armor, 0, -0.11, 0.025, -0.22, 0, 0, true);
    addPart(elbow, new THREE.BoxGeometry(0.06, 0.025, 0.07), mats.accent, 0, -0.18, 0.042, -0.22, 0, 0, false, false);

    torso.add(arm);
    return { arm, elbow };
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Head & Visor (parented to torso at y = 0.50)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.50, 0);
  torso.add(headGroup);

  addPart(headGroup, new THREE.CylinderGeometry(0.052, 0.06, 0.08, 6), mats.suit, 0, 0.03, 0);
  const helm = addPart(headGroup, new THREE.CylinderGeometry(0.115, 0.13, 0.26, 6), mats.armor, 0, 0.18, 0, 0, 0, 0, true);
  helm.scale.set(0.96, 1, 1.08);
  addPart(headGroup, new THREE.BoxGeometry(0.055, 0.045, 0.22), mats.armor, 0, 0.31, -0.01);

  const visor = addPart(headGroup, new THREE.BoxGeometry(0.21, 0.068, 0.075), mats.accent, 0, 0.19, 0.108, 0, 0, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.04, 0.058, 0.09), mats.accent, -0.105, 0.19, 0.06, 0, -0.35, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.04, 0.058, 0.09), mats.accent, 0.105, 0.19, 0.06, 0, 0.35, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.11, 0.028, 0.022), mats.accent, 0, 0.20, -0.135, 0, 0, 0, false, false);

  return {
    root,
    bodyRig,
    headGroup,
    torso,
    visor,
    backpack,
    armL: leftArm.arm,
    armR: rightArm.arm,
    elbowL: leftArm.elbow,
    elbowR: rightArm.elbow,
    legL: leftLeg.leg,
    legR: rightLeg.leg,
    kneeL: leftLeg.knee,
    kneeR: rightLeg.knee,
    spinePips,
  };
}

export function createRunnerAnimator(rig, options = {}) {
  const allowDance = !!options.allowDance;
  const allowSmug = !!options.allowSmug;
  const allowCombat = !!options.allowCombat;
  const cur = new Float32Array(27);
  const tgt = new Float32Array(27);
  cur[1] = 1;
  cur[2] = 1;
  let lastTime = -1;
  let spinY = 0;

  const update = (
    time,
    anim = 'idle',
    animTime = 0,
    speed = 0,
    sinceSnap = Infinity,
    footOffsetL = 0,
    footOffsetR = 0,
    groundSlope = 0,
    vy = 0,
    stunned = false
  ) => {
    const dt = (lastTime < 0 || time < lastTime || time - lastTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - lastTime));
    lastTime = time;

    // Reset target pose defaults
    tgt.fill(0);
    tgt[1] = 1;
    tgt[2] = 1;

    let mode = stunned && anim !== 'die' ? 'stun' : anim;
    if (mode === 'dance' && !allowDance) mode = 'idle';
    if (mode === 'smug' && !allowSmug) mode = 'idle';
    if ((mode === 'attack' || mode === 'hit' || mode === 'die') && !allowCombat) {
      mode = mode === 'hit' ? 'hurt' : 'idle';
    }

    if (mode === 'victory') {
      spinY = (spinY + 5.0 * dt) % (Math.PI * 2);
    } else if (spinY !== 0) {
      if (spinY > Math.PI) spinY -= Math.PI * 2;
      spinY *= Math.exp(-dt / 0.08);
      if (Math.abs(spinY) < 0.002) spinY = 0;
    }

    if (mode === 'run' || mode === 'sprint') {
      const isSprint = mode === 'sprint' || speed >= 8;
      const spd = Math.max(2.5, speed || (isSprint ? 9.0 : 6.0));
      const freq = isSprint ? spd * 1.38 : spd * 1.45;
      const ph = animTime * freq;
      const stride = Math.sin(ph);
      const liftL = Math.max(0, Math.cos(ph));
      const liftR = Math.max(0, -Math.cos(ph));
      const amp = isSprint ? 0.92 : 0.64;

      tgt[0] = (isSprint ? 0.042 : 0.032) * Math.abs(Math.sin(ph)) - (isSprint ? 0.025 : 0.01);
      tgt[3] = isSprint ? 0.34 : 0.14;
      tgt[4] = -stride * (isSprint ? 0.22 : 0.13);
      tgt[5] = stride * 0.04;
      tgt[6] = isSprint ? -0.26 : -0.09;

      tgt[9] = stride * amp * 0.85;
      tgt[10] = -0.08;
      tgt[11] = (isSprint ? -0.95 : -0.65) - Math.max(0, -stride) * 0.35;

      tgt[12] = -stride * amp * 0.85;
      tgt[13] = 0.08;
      tgt[14] = (isSprint ? -0.95 : -0.65) - Math.max(0, stride) * 0.35;

      tgt[15] = -stride * amp;
      tgt[16] = 0.18 + liftL * (isSprint ? 1.15 : 0.82);

      tgt[17] = stride * amp;
      tgt[18] = 0.18 + liftR * (isSprint ? 1.15 : 0.82);
    } else if (mode === 'jump') {
      if (animTime < 0.07) {
        const u = animTime / 0.07;
        tgt[0] = -0.14 * u;
        tgt[1] = 1 - 0.1 * u;
        tgt[2] = 1 + 0.06 * u;
        tgt[3] = 0.24 * u;
        tgt[9] = 0.55 * u;
        tgt[12] = 0.55 * u;
        tgt[11] = -0.7 * u;
        tgt[14] = -0.7 * u;
        tgt[15] = -0.55 * u;
        tgt[16] = 1.05 * u;
        tgt[17] = -0.55 * u;
        tgt[18] = 1.05 * u;
      } else {
        const u = Math.min(1, (animTime - 0.07) / 0.14);
        const velY = Number.isFinite(vy) ? vy : 0;
        const upRatio = Math.max(0, Math.min(1, velY / 8.5));
        const apexRatio = 1 - upRatio;
        const sway = Math.sin(animTime * (9.5 + upRatio * 3.0));
        const wristWave = Math.cos(animTime * 14.0);

        tgt[0] = (0.08 * upRatio + 0.02 * apexRatio) * u;
        tgt[3] = (0.22 * upRatio - 0.08 * apexRatio) * u;
        tgt[4] = 0.14 * sway * u;
        tgt[6] = (-0.14 * upRatio + 0.16 * apexRatio) * u;

        // Vigorously swing arms up/forward at launch, then open & counter-balance through apex
        tgt[9] = (-2.05 * upRatio - 1.05 * apexRatio + 0.28 * sway) * u;
        tgt[10] = (-0.28 - 0.58 * apexRatio - 0.18 * wristWave) * u;
        tgt[11] = (-0.82 * upRatio - 0.45 * apexRatio + 0.24 * sway) * u;
        tgt[25] = (0.22 * wristWave) * u;

        tgt[12] = (-1.75 * upRatio - 1.05 * apexRatio - 0.28 * sway) * u;
        tgt[13] = (0.28 + 0.58 * apexRatio + 0.18 * wristWave) * u;
        tgt[14] = (-0.95 * upRatio - 0.45 * apexRatio - 0.24 * sway) * u;
        tgt[26] = (-0.22 * wristWave) * u;

        // Dynamic tuck transitioning to bicycle counter-balance near apex
        tgt[15] = (-0.92 * upRatio - 0.28 * apexRatio + 0.25 * apexRatio * sway) * u;
        tgt[16] = (1.48 * upRatio + 0.58 * apexRatio + 0.2 * Math.max(0, sway)) * u;
        tgt[17] = (-0.42 * upRatio - 0.28 * apexRatio - 0.25 * apexRatio * sway) * u;
        tgt[18] = (0.98 * upRatio + 0.58 * apexRatio + 0.2 * Math.max(0, -sway)) * u;
      }
    } else if (mode === 'fall') {
      const fallSpeed = Math.max(0, Number.isFinite(vy) ? -vy : 0);
      const fallRatio = Math.min(1, fallSpeed / 18.0);
      const overhead = Math.pow(fallRatio, 0.85);
      const flailFreq = 11.0 + fallRatio * 8.5;
      const flail = Math.sin(time * flailFreq);
      const buffet = Math.cos(time * (flailFreq * 1.35));
      const kick = Math.sin(time * (8.5 + fallRatio * 6.0));

      tgt[0] = 0.02 * Math.sin(time * 5.0);
      tgt[3] = -0.10 - 0.16 * overhead;
      tgt[4] = 0.10 * flail;
      tgt[5] = 0.06 * buffet;
      tgt[6] = 0.20 + 0.16 * overhead;

      // Arms smoothly sweep from apex (-1.05) overhead toward (-2.5..-2.9) splayed outward
      const armBaseX = -1.05 - 1.72 * overhead;
      const armAmp = 0.26 + 0.24 * overhead;
      tgt[9] = armBaseX + armAmp * flail;
      tgt[10] = -0.86 - 0.28 * overhead - 0.18 * buffet;
      tgt[11] = -0.45 - 0.32 * overhead + 0.28 * buffet;
      tgt[25] = 0.26 * Math.sin(time * 19.0);

      tgt[12] = armBaseX - armAmp * flail;
      tgt[13] = 0.86 + 0.28 * overhead + 0.18 * buffet;
      tgt[14] = -0.45 - 0.32 * overhead - 0.28 * buffet;
      tgt[26] = -0.26 * Math.sin(time * 19.0);

      // Reactive leg trail & bicycle kick
      const legTrail = 0.18 * overhead;
      tgt[15] = -0.25 + legTrail + (0.28 + 0.12 * overhead) * kick;
      tgt[16] = 0.54 + 0.28 * Math.max(0, kick) + 0.16 * overhead;
      tgt[17] = -0.25 + legTrail - (0.28 + 0.12 * overhead) * kick;
      tgt[18] = 0.54 + 0.28 * Math.max(0, -kick) + 0.16 * overhead;
    } else if (mode === 'stun') {
      const sh1 = Math.sin(time * 51.0);
      const sh2 = Math.cos(time * 63.0);
      const sh3 = Math.sin(time * 43.0);
      tgt[0] = -0.14;
      tgt[1] = 0.94;
      tgt[2] = 1.04;
      tgt[20] = -0.09 + 0.02 * sh3;
      tgt[3] = -0.42 + 0.09 * sh3;
      tgt[4] = 0.14 * sh1;
      tgt[5] = 0.09 * sh2;
      tgt[6] = -0.34 + 0.12 * sh2;
      tgt[7] = 0.24 * sh1;
      tgt[8] = 0.18 * sh3;
      tgt[9] = -1.38 + 0.24 * sh1;
      tgt[10] = -0.78 + 0.18 * sh2;
      tgt[11] = -1.05 + 0.28 * sh2;
      tgt[25] = 0.28 * sh1;
      tgt[12] = -1.38 - 0.24 * sh1;
      tgt[13] = 0.78 - 0.18 * sh2;
      tgt[14] = -1.05 - 0.28 * sh2;
      tgt[26] = -0.28 * sh1;
      tgt[15] = -0.46 + 0.06 * sh3;
      tgt[16] = 0.88;
      tgt[17] = -0.28 - 0.06 * sh3;
      tgt[18] = 0.68;
      tgt[19] = 0.95;
    } else if (mode === 'land') {
      const u = Math.min(1, animTime / 0.15);
      const sq = Math.sin(u * Math.PI);
      tgt[0] = -0.19 * sq;
      tgt[1] = 1 - 0.16 * sq;
      tgt[2] = 1 + 0.12 * sq;
      tgt[3] = 0.28 * sq;
      tgt[6] = -0.16 * sq;
      tgt[9] = 0.32 * sq;
      tgt[10] = -0.42 * sq;
      tgt[11] = -0.65 * sq - 0.22 * (1 - sq);
      tgt[12] = 0.32 * sq;
      tgt[13] = 0.42 * sq;
      tgt[14] = -0.65 * sq - 0.22 * (1 - sq);
      tgt[15] = -0.58 * sq;
      tgt[16] = 1.15 * sq;
      tgt[17] = -0.58 * sq;
      tgt[18] = 1.15 * sq;
    } else if (mode === 'snap') {
      const u = Math.min(1, animTime / 0.3);
      const inv = 1 - u;
      tgt[19] = inv * inv;
      tgt[0] = 0.06 * inv;
      tgt[4] = Math.sin(animTime * 35.0) * 0.28 * inv;
      tgt[9] = -0.35 * inv;
      tgt[10] = -0.35 * inv;
      tgt[12] = -0.35 * inv;
      tgt[13] = 0.35 * inv;
    } else if (mode === 'victory') {
      const hop = Math.abs(Math.sin(animTime * 5.2));
      tgt[0] = 0.14 * hop;
      tgt[3] = -0.08;
      tgt[6] = -0.20;
      tgt[9] = -0.45;
      tgt[10] = -0.35;
      tgt[11] = -1.2;
      tgt[12] = -2.45 + 0.35 * Math.sin(animTime * 10.4);
      tgt[13] = 0.25;
      tgt[14] = -0.35;
      tgt[15] = -0.18 * hop;
      tgt[16] = 0.38 * hop;
      tgt[17] = -0.18 * hop;
      tgt[18] = 0.38 * hop;
    } else if (mode === 'bored') {
      const c = animTime % 6.0;
      const tap = Math.max(0, Math.sin(animTime * 7.5));
      tgt[5] = 0.08;
      if (c < 3.2) {
        tgt[6] = 0.32;
        tgt[7] = -0.35;
        tgt[9] = -1.15;
        tgt[10] = 0.25;
        tgt[11] = -1.25;
      } else {
        tgt[6] = 0.06;
        tgt[7] = 0.45 * Math.sin((c - 3.2) * 2.2);
        tgt[9] = 0.05;
        tgt[10] = -0.08;
        tgt[11] = -0.3;
      }
      tgt[12] = 0.12;
      tgt[13] = 0.14;
      tgt[14] = -0.55;
      tgt[17] = -0.14 * tap;
      tgt[18] = 0.22 * tap;
    } else if (mode === 'hurt') {
      const u = Math.min(1, animTime / 0.3);
      const fl = Math.sin(u * Math.PI);
      tgt[0] = -0.10 * fl;
      tgt[20] = -0.08 * fl;
      tgt[3] = -0.45 * fl;
      tgt[6] = -0.35 * fl;
      tgt[8] = 0.22 * fl;
      tgt[9] = -0.55 * fl;
      tgt[10] = -0.65 * fl;
      tgt[11] = -0.5 * fl;
      tgt[12] = -0.55 * fl;
      tgt[13] = 0.65 * fl;
      tgt[14] = -0.5 * fl;
      tgt[15] = -0.25 * fl;
      tgt[16] = 0.48 * fl;
      tgt[17] = 0.15 * fl;
      tgt[18] = 0.25 * fl;
    } else if (mode === 'smug') {
      const sh = Math.pow(Math.max(0, Math.sin(animTime * 2.8)), 4);
      tgt[0] = -0.02 + 0.015 * Math.sin(animTime * 2.4);
      tgt[3] = -0.08;
      tgt[5] = -0.11 + 0.04 * Math.sin(animTime * 2.4);
      tgt[7] = 0.22 * Math.sin(animTime * 1.9);
      tgt[8] = 0.24;
      tgt[9] = -0.85 + 0.45 * sh;
      tgt[10] = 0.38 - 0.72 * sh;
      tgt[11] = -1.35 + 0.45 * sh;
      tgt[12] = -0.85 + 0.45 * sh;
      tgt[13] = -0.38 + 0.72 * sh;
      tgt[14] = -1.35 + 0.45 * sh;
      tgt[15] = -0.06;
      tgt[16] = 0.12;
    } else if (mode === 'dance') {
      const beat = animTime * 6.2;
      const b1 = Math.sin(beat);
      const b2 = Math.abs(Math.sin(beat));
      const pump = Math.sin(beat * 0.5);
      tgt[0] = -0.055 * b2;
      tgt[3] = 0.08 * Math.sin(beat * 2.0);
      tgt[4] = 0.28 * Math.sin(beat * 0.5);
      tgt[5] = 0.16 * b1;
      tgt[7] = -0.22 * Math.sin(beat * 0.5);
      tgt[8] = -0.18 * b1;
      tgt[9] = -0.95 - 0.75 * pump;
      tgt[10] = -0.48 - 0.28 * b1;
      tgt[11] = -0.85 - 0.35 * Math.max(0, pump);
      tgt[12] = -0.95 + 0.75 * pump;
      tgt[13] = 0.48 - 0.28 * b1;
      tgt[14] = -0.85 - 0.35 * Math.max(0, -pump);
      tgt[15] = -0.25 * Math.max(0, b1);
      tgt[16] = 0.45 * Math.max(0, b1);
      tgt[17] = -0.25 * Math.max(0, -b1);
      tgt[18] = 0.45 * Math.max(0, -b1);
    } else if (mode === 'attack') {
      const u = Math.min(1, animTime / 0.45);
      if (u < 0.3) {
        const w = u / 0.3;
        tgt[0] = -0.06 * w;
        tgt[20] = -0.06 * w;
        tgt[3] = -0.14 * w;
        tgt[4] = -0.55 * w;
        tgt[7] = 0.3 * w;
        tgt[9] = -0.65 * w;
        tgt[10] = -0.25 * w;
        tgt[11] = -0.85 * w;
        tgt[12] = 0.85 * w;
        tgt[13] = 0.55 * w;
        tgt[14] = -0.45 * w;
        tgt[15] = -0.35 * w;
        tgt[16] = 0.55 * w;
        tgt[17] = 0.25 * w;
        tgt[18] = 0.35 * w;
      } else {
        const s = Math.min(1, (u - 0.3) / 0.35);
        const rec = u > 0.65 ? (u - 0.65) / 0.35 : 0;
        const k = s * (1 - rec * 0.45);
        tgt[0] = -0.05 * k;
        tgt[20] = 0.16 * k;
        tgt[3] = 0.38 * k;
        tgt[4] = 0.65 * k;
        tgt[5] = -0.12 * k;
        tgt[6] = -0.15 * k;
        tgt[7] = -0.35 * k;
        tgt[9] = 0.65 * k;
        tgt[10] = -0.35 * k;
        tgt[11] = -0.75 * k;
        tgt[12] = -1.75 * k;
        tgt[13] = -0.25 * k;
        tgt[14] = -0.25 * k;
        tgt[15] = -0.55 * k;
        tgt[16] = 0.85 * k;
        tgt[17] = 0.42 * k;
        tgt[18] = 0.25 * k;
      }
    } else if (mode === 'hit') {
      const u = Math.min(1, animTime / 0.28);
      const fl = Math.sin(u * Math.PI);
      tgt[0] = -0.09 * fl;
      tgt[20] = -0.11 * fl;
      tgt[3] = -0.5 * fl;
      tgt[4] = -0.28 * fl;
      tgt[6] = -0.42 * fl;
      tgt[8] = 0.25 * fl;
      tgt[9] = -0.7 * fl;
      tgt[10] = -0.75 * fl;
      tgt[11] = -0.55 * fl;
      tgt[12] = -0.7 * fl;
      tgt[13] = 0.75 * fl;
      tgt[14] = -0.55 * fl;
      tgt[15] = -0.28 * fl;
      tgt[16] = 0.55 * fl;
      tgt[17] = 0.18 * fl;
      tgt[18] = 0.28 * fl;
      tgt[19] = 0.6 * fl;
    } else if (mode === 'die') {
      const u = Math.min(1, animTime / 0.6);
      const ease = 1 - (1 - u) * (1 - u);
      const spasm = u < 0.35 ? Math.sin(animTime * 48.0) * (1 - u / 0.35) : 0;
      tgt[0] = -0.36 * ease;
      tgt[1] = 1 - 0.12 * ease;
      tgt[2] = 1 + 0.08 * ease;
      tgt[20] = -0.08 * ease;
      tgt[3] = 1.12 * ease + spasm * 0.18;
      tgt[4] = 0.22 * ease + spasm * 0.25;
      tgt[5] = 0.18 * ease;
      tgt[6] = 0.42 * ease + spasm * 0.2;
      tgt[7] = -0.25 * ease;
      tgt[8] = 0.28 * ease;
      tgt[9] = -0.45 * ease;
      tgt[10] = -0.35 * ease;
      tgt[11] = -0.55 * ease;
      tgt[12] = -0.38 * ease;
      tgt[13] = 0.42 * ease;
      tgt[14] = -0.45 * ease;
      tgt[15] = -1.18 * ease;
      tgt[16] = 1.88 * ease;
      tgt[17] = -1.08 * ease;
      tgt[18] = 1.78 * ease;
      tgt[19] = u < 0.4 ? (1 - u / 0.4) * 0.85 : 0;
    } else {
      // idle (default & fallback)
      const br = Math.sin(time * 2.8);
      tgt[0] = 0.014 * br;
      tgt[3] = 0.02 + 0.015 * br;
      tgt[7] = 0.08 * Math.sin(time * 0.9);
      tgt[9] = 0.07 * br;
      tgt[10] = -0.06;
      tgt[11] = -0.25;
      tgt[12] = -0.07 * br;
      tgt[13] = 0.06;
      tgt[14] = -0.25;
    }

    // Terrain foot-stepping IK targets (contract §9) for grounded poses
    const groundedIkWeight =
      (mode === 'idle' || mode === 'bored') ? 1.0
        : mode === 'run' ? 0.55
          : mode === 'sprint' ? 0.35
            : 0.0;
    tgt[21] = Math.max(-0.25, Math.min(0.25, footOffsetL || 0));
    tgt[22] = Math.max(-0.25, Math.min(0.25, footOffsetR || 0));
    tgt[23] = Math.max(-0.6, Math.min(0.6, groundSlope || 0));
    tgt[24] = groundedIkWeight;

    const alpha = 1 - Math.exp(-dt / 0.055);
    for (let i = 0; i < 27; i++) {
      cur[i] += (tgt[i] - cur[i]) * alpha;
    }

    const ikW = cur[24];
    let pelvisShift = 0;
    let thetaL = 0;
    let thetaR = 0;
    let slopeBias = 0;
    if (ikW > 0.001) {
      const offL = cur[21];
      const offR = cur[22];
      const minOff = Math.min(offL, offR);
      pelvisShift = Math.min(0, minOff) * ikW;
      const compL = Math.max(0, Math.min(0.45, offL * ikW - pelvisShift));
      const compR = Math.max(0, Math.min(0.45, offR * ikW - pelvisShift));
      thetaL = Math.acos(Math.max(0.35, 1 - compL / 0.86));
      thetaR = Math.acos(Math.max(0.35, 1 - compR / 0.86));
      slopeBias = cur[23] * ikW;
    }

    rig.bodyRig.position.set(0, cur[0] + pelvisShift, cur[20]);
    rig.bodyRig.rotation.y = spinY;
    rig.bodyRig.scale.set(cur[2], cur[1], cur[2]);

    rig.torso.rotation.set(cur[3] + slopeBias * 0.22, cur[4], cur[5]);
    rig.headGroup.rotation.set(cur[6] - slopeBias * 0.1, cur[7], cur[8]);

    rig.armL.rotation.set(cur[9], 0, cur[10]);
    rig.elbowL.rotation.set(cur[11], 0, cur[25]);

    rig.armR.rotation.set(cur[12], 0, cur[13]);
    rig.elbowR.rotation.set(cur[14], 0, cur[26]);

    rig.legL.rotation.set(cur[15] - thetaL - slopeBias * 0.12, 0, 0);
    rig.kneeL.rotation.set(Math.max(0, cur[16] + thetaL * 2.0), 0, 0);

    rig.legR.rotation.set(cur[17] - thetaR - slopeBias * 0.12, 0, 0);
    rig.kneeR.rotation.set(Math.max(0, cur[18] + thetaR * 2.0), 0, 0);

    const jitEnv = Math.max(
      cur[19],
      sinceSnap < 0.3 ? (1 - sinceSnap / 0.3) * 0.35 : 0
    );
    if (jitEnv > 0.002) {
      const k = jitEnv * 0.075;
      rig.headGroup.position.set(Math.sin(time * 95.0) * k, 0.50 + Math.cos(time * 83.0) * k * 0.5, 0);
      rig.torso.position.set(Math.sin(time * 113.0 + 1.4) * k * 0.7, 0.96, Math.cos(time * 107.0) * k * 0.5);
      rig.armL.position.set(-0.235 - k * 0.6, 0.39, Math.sin(time * 131.0 + 2.1) * k);
      rig.armR.position.set(0.235 + k * 0.6, 0.39, Math.sin(time * 139.0 + 4.0) * k);
      rig.legL.position.set(-0.115 - k * 0.3, 0.86, Math.cos(time * 127.0) * k * 0.5);
      rig.legR.position.set(0.115 + k * 0.3, 0.86, Math.sin(time * 123.0) * k * 0.5);
    } else {
      rig.headGroup.position.set(0, 0.50, 0);
      rig.torso.position.set(0, 0.96, 0);
      rig.armL.position.set(-0.235, 0.39, 0);
      rig.armR.position.set(0.235, 0.39, 0);
      rig.legL.position.set(-0.115, 0.86, 0);
      rig.legR.position.set(0.115, 0.86, 0);
    }
  };

  return { update };
}
