import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.3, 10, 0.3]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];
  const colour = options.color === 'cyan' ? PALETTE.clientCyan : PALETTE.hazardAmber;

  const group = new THREE.Group();
  const r = Math.min(w, d) * 0.5;

  // 1. Soft Volumetric Outer Column (fog-aware ShaderMaterial)
  const colMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uColor: { value: new THREE.Color(colour) },
        uTime: { value: 0 },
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
      uniform vec3 uColor;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      #include <fog_pars_fragment>
      void main() {
        float vFade = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float scan = 0.7 + 0.3 * sin(vUv.y * 22.0 - uTime * 4.2);
        float edge = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 0.85);
        float alpha = clamp(vFade * scan * edge * 0.34, 0.0, 0.45);
        gl_FragColor = vec4(uColor, alpha);
        #include <fog_fragment>
      }
    `,
  });
  const outerCol = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.88, h, 8, 1, true), colMat);
  outerCol.position.y = h / 2;
  group.add(outerCol);

  // 2. Inner Core Filament
  const coreMat = new THREE.MeshBasicMaterial({
    color: colour,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.14, r * 0.24, h * 0.9, 6, 1, true), coreMat);
  core.position.y = h * 0.45;
  group.add(core);

  // 3. 3 Rising Scan Rings
  const ringGeo = new THREE.RingGeometry(r * 0.55, r * 0.92, 6);
  const rings = [];
  const ringMats = [];
  for (let i = 0; i < 3; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: colour,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, rMat);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);
    rings.push(ring);
    ringMats.push(rMat);
  }

  // 4. 8 Drifting Upward Motes
  const moteMat = new THREE.MeshBasicMaterial({
    color: colour,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const moteGeo = new THREE.OctahedronGeometry(Math.min(0.032, r * 0.22), 0);
  const motes = [];
  for (let i = 0; i < 8; i++) {
    const mote = new THREE.Mesh(moteGeo, moteMat);
    group.add(mote);
    motes.push(mote);
  }

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    colMat.uniforms.uTime.value = time;
    coreMat.opacity = 0.24 + 0.08 * Math.sin(time * 3.0);

    for (let i = 0; i < 3; i++) {
      const phase = (time * 0.32 + i / 3) % 1;
      rings[i].position.y = 0.2 + phase * (h * 0.9 - 0.2);
      rings[i].rotation.z = time * 0.8 + i * 1.1;
      const s = 1.0 - phase * 0.25;
      rings[i].scale.set(s, s, 1);
      ringMats[i].opacity = 0.55 * Math.sin(phase * Math.PI);
    }

    const orbitR = r * 0.65;
    for (let i = 0; i < 8; i++) {
      const phase = (time * 0.22 + i * 0.125) % 1;
      const angle = time * 1.8 + i * 0.7854;
      const ms = Math.sin(phase * Math.PI);
      motes[i].position.set(
        Math.cos(angle) * orbitR * (1.0 - phase * 0.3),
        0.15 + phase * (h * 0.88 - 0.15),
        Math.sin(angle) * orbitR * (1.0 - phase * 0.3)
      );
      motes[i].scale.setScalar(0.4 + 0.8 * ms);
    }
  };

  return group;
}
