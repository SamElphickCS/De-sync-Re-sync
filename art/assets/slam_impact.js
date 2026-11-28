import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [5, 6, 5]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const r = Math.min(w, d) * 0.5;

  // --- WARN PHASE (AMBER ONLY) ---
  const warnGroup = new THREE.Group();
  group.add(warnGroup);

  const warnShaderMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(PALETTE.hazardAmber) },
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
      uniform float uProgress;
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float rad = length(p);
        if (rad > 1.0) discard;

        float outerRing = smoothstep(0.88, 0.92, rad) * smoothstep(1.0, 0.96, rad);
        float closingRad = mix(0.92, 0.06, uProgress);
        float innerRing = smoothstep(closingRad - 0.06, closingRad, rad) * smoothstep(closingRad + 0.06, closingRad, rad);
        float fillZone = step(rad, uProgress * 0.94) * 0.24;

        float angle = atan(p.y, p.x);
        float ticks = step(0.82, cos(angle * 8.0)) * smoothstep(0.76, 0.80, rad) * smoothstep(0.92, 0.88, rad);

        float urgency = 0.72 + 0.28 * sin(uTime * (6.0 + uProgress * 22.0));
        float alpha = clamp((outerRing * 0.9 + innerRing * 0.95 + fillZone + ticks * 0.65) * urgency, 0.0, 0.95);
        gl_FragColor = vec4(uColor, alpha);
        #include <fog_fragment>
      }
    `,
  });
  const warnDisc = new THREE.Mesh(new THREE.PlaneGeometry(w, d), warnShaderMat);
  warnDisc.rotation.x = -Math.PI / 2;
  warnDisc.position.y = 0.028;
  warnGroup.add(warnDisc);

  const warnPerimMat = new THREE.MeshBasicMaterial({
    color: PALETTE.hazardAmber,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const warnPerim = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r * 0.99, 24), warnPerimMat);
  warnPerim.rotation.x = -Math.PI / 2;
  warnPerim.position.y = 0.04;
  warnGroup.add(warnPerim);

  // --- IMPACT / FADE PHASE (MAGENTA) ---
  const impactGroup = new THREE.Group();
  impactGroup.visible = false;
  group.add(impactGroup);

  const colMat = createHoloShaderMaterial(PALETTE.serverMagenta, {
    opacity: 0.85,
    scanDensity: 12.0,
    scanSpeed: -24.0,
    fresnelPower: 1.35,
    additive: true,
  });
  const colOuter = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.84, h, 16, 1, true), colMat);
  colOuter.position.y = h * 0.5;
  impactGroup.add(colOuter);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffaadd,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const colCore = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.38, h, 10, 1, true), coreMat);
  colCore.position.y = h * 0.5;
  impactGroup.add(colCore);

  const shockMat = new THREE.MeshBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(r * 0.48, r * 0.98, 24), shockMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.y = 0.05;
  impactGroup.add(shockRing);

  // 18 debris shards bursting outward
  const shardCount = 18;
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xff66aa,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shardInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), shardMat, shardCount);
  impactGroup.add(shardInst);

  const dirX = new Float32Array(shardCount);
  const dirZ = new Float32Array(shardCount);
  const spdY = new Float32Array(shardCount);
  const spdR = new Float32Array(shardCount);
  for (let i = 0; i < shardCount; i++) {
    const a = (i / shardCount) * Math.PI * 2 + (i % 3) * 0.14;
    const rnd = Math.abs(Math.sin((i + 1) * 43.17) * 43758.5453) % 1;
    dirX[i] = Math.cos(a);
    dirZ[i] = Math.sin(a);
    spdR[i] = (0.45 + rnd * 0.55) * (r * 0.85);
    spdY[i] = 2.6 + rnd * 2.8;
  }
  const dummy = new THREE.Object3D();

  group.userData.state = { phase: 'warn', t: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const phase = s.phase || 'warn';
    const t = Math.max(0, s.t || 0);

    if (phase === 'warn') {
      warnGroup.visible = true;
      impactGroup.visible = false;
      const prog = Math.min(1, t / 1.2);
      warnShaderMat.uniforms.uProgress.value = prog;
      warnShaderMat.uniforms.uTime.value = time;
      warnPerimMat.opacity = 0.45 + 0.5 * prog;
    } else {
      warnGroup.visible = false;
      impactGroup.visible = true;

      const isFade = phase === 'fade';
      const fadeRem = isFade ? Math.max(0, 1 - t / 0.3) : 1.0;
      const slamU = isFade ? 1.0 : Math.min(1, t / 0.06);
      const dropY = (1 - slamU) * h * 0.7;

      const radScale = isFade ? 0.25 + 0.75 * fadeRem : 1.0;
      colOuter.position.y = h * 0.5 + dropY * 0.5;
      colOuter.scale.set(radScale, slamU, radScale);
      colCore.position.y = h * 0.5 + dropY * 0.5;
      colCore.scale.set(radScale, slamU, radScale);

      colMat.uniforms.uTime.value = time;
      colMat.uniforms.uOpacity.value = 0.88 * fadeRem;
      colMat.uniforms.uGlitch.value = isFade ? 0.4 : 0.9;
      coreMat.opacity = 0.92 * fadeRem;

      const shockU = isFade ? 1.0 : Math.min(1, t / 0.25);
      shockRing.scale.setScalar(0.2 + 0.8 * shockU);
      shockMat.opacity = 0.92 * (1 - shockU * 0.35) * fadeRem;

      const debrisT = isFade ? 0.25 + t : t;
      shardMat.opacity = 0.92 * fadeRem;
      for (let i = 0; i < shardCount; i++) {
        const px = dirX[i] * spdR[i] * Math.min(1.0, debrisT * 2.2);
        const pz = dirZ[i] * spdR[i] * Math.min(1.0, debrisT * 2.2);
        const py = Math.max(0.08, spdY[i] * debrisT - 4.8 * debrisT * debrisT);
        const sc = Math.max(0.1, fadeRem * (1.1 - debrisT * 0.8));
        dummy.position.set(px, py, pz);
        dummy.rotation.set(time * 9 + i, time * 12 + i, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        shardInst.setMatrixAt(i, dummy.matrix);
      }
      shardInst.instanceMatrix.needsUpdate = true;
    }
  };

  return group;
}
