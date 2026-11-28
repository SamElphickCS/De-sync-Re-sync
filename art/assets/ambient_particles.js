import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [30, 12, 30]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const count = 600;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const h1 = Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 7) * 78.233) * 24634.6345) % 1;
    const h3 = Math.abs(Math.sin((i + 19) * 39.425) * 17325.1234) % 1;
    positions[i * 3] = h1 * w;
    positions[i * 3 + 1] = h2 * h;
    positions[i * 3 + 2] = h3 * d;
    seeds[i] = h1 * 6.28318 + h2 * 3.14159;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uDesync: { value: 0 },
        uGlitch: { value: 0 },
        uOrigin: { value: new THREE.Vector3() },
        uBoxSize: { value: new THREE.Vector3(w, h, d) },
        uHalfBox: { value: new THREE.Vector3(w * 0.5, h * 0.5, d * 0.5) },
        uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
        uMint: { value: new THREE.Color(PALETTE.safeMint) },
      },
    ]),
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uDesync;
      uniform float uGlitch;
      uniform vec3 uOrigin;
      uniform vec3 uBoxSize;
      uniform vec3 uHalfBox;
      varying float vAlpha;
      varying float vSeed;
      #include <fog_pars_vertex>
      void main() {
        vSeed = aSeed;
        float speed = 0.25 + fract(aSeed * 1.7) * 0.35;
        vec3 drift = vec3(
          sin(uTime * 0.35 + aSeed) * 0.9,
          uTime * speed + cos(uTime * 0.4 + aSeed * 1.3) * 0.4,
          cos(uTime * 0.3 + aSeed * 1.7) * 0.9
        );
        float jit = clamp(uDesync * 0.5 + uGlitch, 0.0, 1.5);
        if (jit > 0.05) {
          drift.x += sin(uTime * 42.0 + aSeed * 19.0) * 0.16 * jit;
          drift.z += cos(uTime * 37.0 + aSeed * 23.0) * 0.16 * jit;
        }
        vec3 rel = mod(position + drift - uOrigin + uHalfBox, uBoxSize) - uHalfBox;
        vec3 edgeDist = clamp(1.0 - abs(rel) / max(uHalfBox, vec3(0.01)), 0.0, 1.0);
        float boxFade = smoothstep(0.0, 0.22, min(edgeDist.x, min(edgeDist.y, edgeDist.z)));
        vAlpha = boxFade * (0.38 + 0.42 * fract(aSeed * 3.1));

        vec4 mvPosition = modelViewMatrix * vec4(rel, 1.0);
        float baseSize = 24.0 + 18.0 * fract(aSeed * 5.7) + jit * 14.0;
        gl_PointSize = clamp(baseSize / max(1.0, -mvPosition.z), 1.5, 6.5);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDesync;
      uniform float uGlitch;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying float vAlpha;
      varying float vSeed;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = gl_PointCoord - vec2(0.5);
        float d = abs(p.x) + abs(p.y);
        if (d > 0.5) discard;
        float glyph = smoothstep(0.5, 0.1, d);
        float mintMix = clamp((uDesync * 0.65 + uGlitch * 0.5) * step(0.45, fract(vSeed + floor(uTime * 6.0) * 0.13)), 0.0, 1.0);
        vec3 col = mix(uCyan, uMint, mintMix);
        float alpha = glyph * vAlpha * 0.34;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  const worldPos = new THREE.Vector3();

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    group.getWorldPosition(worldPos);
    mat.uniforms.uOrigin.value.copy(worldPos);
    mat.uniforms.uTime.value = time;
    mat.uniforms.uDesync.value = desyncState.desync || 0;
    mat.uniforms.uGlitch.value = desyncState.glitch || 0;
  };

  return group;
}
