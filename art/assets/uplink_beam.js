import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.6, 0.6, 20]; // PIVOT: center; runs along local Z
const LIFETIME = 0.6;

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const r = Math.min(w, h) * 0.5;

  // Anchor at -d/2 so scale.z punches cleanly from -Z to +Z
  const beamRoot = new THREE.Group();
  beamRoot.position.z = -d * 0.5;
  group.add(beamRoot);

  // Outer spiralling cyan/mint energy beam
  const spiralMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uOpacity: { value: 0.9 },
        uLength: { value: d },
        uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
        uMint: { value: new THREE.Color(PALETTE.safeMint) },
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
      uniform float uTime;
      uniform float uOpacity;
      uniform float uLength;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        // Double-helix spiral travelling -Z -> +Z
        float helixA = pow(0.5 + 0.5 * sin(vUv.x * 12.56637 + vUv.y * uLength * 2.2 + uTime * 20.0), 3.0);
        float helixB = pow(0.5 + 0.5 * sin(vUv.x * 12.56637 - vUv.y * uLength * 2.2 + uTime * 20.0 + 3.14159), 3.0);
        float sheath = 0.25 + max(helixA, helixB) * 0.75;
        vec3 col = mix(uCyan, uMint, helixB * 0.65);
        float alpha = clamp(sheath * uOpacity, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
  const outerGeo = new THREE.CylinderGeometry(r * 0.52, r * 0.62, d, 12, 1, true);
  const outerMesh = new THREE.Mesh(outerGeo, spiralMat);
  outerMesh.rotation.x = Math.PI / 2;
  outerMesh.position.z = d * 0.5;
  beamRoot.add(outerMesh);

  // Inner bright core filament
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xccffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.20, d, 8, 1, true), coreMat);
  coreMesh.rotation.x = Math.PI / 2;
  coreMesh.position.z = d * 0.5;
  beamRoot.add(coreMesh);

  // 6 travelling pulse rings racing from -Z to +Z
  const ringCount = 6;
  const ringGeo = new THREE.RingGeometry(r * 0.54, r * 0.94, 8);
  const rings = [];
  const ringMats = [];
  for (let i = 0; i < ringCount; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? PALETTE.clientCyan : PALETTE.safeMint,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, rm);
    group.add(ring);
    rings.push(ring);
    ringMats.push(rm);
  }

  group.userData.state = { t: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const t = Math.max(0, (group.userData.state && group.userData.state.t) || 0);
    const norm = Math.min(1, t / LIFETIME);

    // Punch out (0..0.12), flare (0.12..0.24), thin out (0.24..0.6)
    const reach = t < 0.12 ? 1 - Math.pow(1 - t / 0.12, 3) : 1.0;
    let radScale = 1.0;
    let op = 1.0;
    if (t < 0.24) {
      const f = Math.sin(Math.min(1, t / 0.24) * Math.PI * 0.5);
      radScale = 0.8 + 0.45 * f;
      op = 0.95;
    } else {
      const rem = Math.max(0, 1 - (t - 0.24) / (LIFETIME - 0.24));
      radScale = 0.06 + 1.19 * rem * rem;
      op = 0.95 * rem;
    }

    beamRoot.scale.set(radScale, radScale, Math.max(0.01, reach));
    spiralMat.uniforms.uTime.value = time;
    spiralMat.uniforms.uOpacity.value = 0.88 * op;
    coreMat.opacity = 0.95 * op;

    for (let i = 0; i < ringCount; i++) {
      const prog = (norm * 1.45 + i / ringCount) % 1;
      const zPos = -d * 0.5 + prog * (d * reach);
      rings[i].position.z = zPos;
      rings[i].rotation.z = time * 10.0 + i;
      const rs = (0.7 + 0.5 * Math.sin(prog * Math.PI)) * (0.35 + 0.65 * radScale);
      rings[i].scale.setScalar(rs);
      ringMats[i].opacity = 0.85 * Math.sin(prog * Math.PI) * op;
    }
  };

  return group;
}
