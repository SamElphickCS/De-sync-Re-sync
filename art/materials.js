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

  // Legs (hip pivot at y = 0.86)
  const makeLeg = (sideSign) => {
    const leg = new THREE.Group();
    leg.position.set(sideSign * 0.115, 0.86, 0);
    addPart(leg, new THREE.CylinderGeometry(0.075, 0.058, 0.42, 6), mats.suit, 0, -0.21, 0);
    addPart(leg, new THREE.BoxGeometry(0.095, 0.09, 0.11), mats.armor, 0, -0.43, 0.025, 0, 0, 0, true);
    addPart(leg, new THREE.CylinderGeometry(0.062, 0.052, 0.36, 6), mats.armor, 0, -0.63, 0, 0, 0, 0, true);
    addPart(leg, new THREE.BoxGeometry(0.11, 0.095, 0.23), mats.suit, 0, -0.812, 0.035);
    addPart(leg, new THREE.BoxGeometry(0.08, 0.022, 0.03), mats.accent, 0, -0.81, -0.08, 0, 0, 0, false, false);
    bodyRig.add(leg);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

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

  // Shoulder pauldrons & top trims (readable from 3rd-person camera)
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

  // Arms (shoulder pivot at y = 1.35)
  const makeArm = (sideSign) => {
    const arm = new THREE.Group();
    arm.position.set(sideSign * 0.235, 1.35, 0);
    addPart(arm, new THREE.CylinderGeometry(0.052, 0.044, 0.26, 6), mats.suit, 0, -0.13, 0);
    addPart(arm, new THREE.CylinderGeometry(0.046, 0.038, 0.26, 6), mats.armor, 0, -0.35, 0.04, -0.3, 0, 0, true);
    addPart(arm, new THREE.BoxGeometry(0.06, 0.025, 0.07), mats.accent, 0, -0.42, 0.065, -0.3, 0, 0, false, false);
    bodyRig.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // Head & Visor (pivot at y = 1.46)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.46, 0);
  bodyRig.add(headGroup);

  addPart(headGroup, new THREE.CylinderGeometry(0.052, 0.06, 0.08, 6), mats.suit, 0, 0.03, 0);
  const helm = addPart(headGroup, new THREE.CylinderGeometry(0.115, 0.13, 0.26, 6), mats.armor, 0, 0.18, 0, 0, 0, 0, true);
  helm.scale.set(0.96, 1, 1.08);
  addPart(headGroup, new THREE.BoxGeometry(0.055, 0.045, 0.22), mats.armor, 0, 0.31, -0.01);

  const visor = addPart(headGroup, new THREE.BoxGeometry(0.21, 0.068, 0.075), mats.accent, 0, 0.19, 0.108, 0, 0, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.04, 0.058, 0.09), mats.accent, -0.105, 0.19, 0.06, 0, -0.35, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.04, 0.058, 0.09), mats.accent, 0.105, 0.19, 0.06, 0, 0.35, 0, false, false);
  addPart(headGroup, new THREE.BoxGeometry(0.11, 0.028, 0.022), mats.accent, 0, 0.20, -0.135, 0, 0, 0, false, false);

  return { root, bodyRig, headGroup, torso, visor, backpack, armL, armR, legL, legR, spinePips };
}
