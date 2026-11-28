import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [240, 80, 240]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const sx = w / BOUNDS[0];
  const sy = h / BOUNDS[1];
  const sz = d / BOUNDS[2];

  // 1. Sky / Horizon Enclosure (BackSide, fog: false, depthWrite: false)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uDesync: { value: 0 },
      uGlitch: { value: 0 },
      uVoid: { value: new THREE.Color(0x07090f) },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMagenta: { value: new THREE.Color(PALETTE.serverMagenta) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDesync;
      uniform float uGlitch;
      uniform vec3 uVoid;
      uniform vec3 uCyan;
      uniform vec3 uMagenta;
      varying vec3 vLocalPos;
      void main() {
        float horizon = exp(-abs(vLocalPos.y) * 0.08);
        float ribs = 0.5 + 0.5 * sin((vLocalPos.x + vLocalPos.z) * 0.22);
        ribs = pow(ribs, 6.0) * horizon;
        float flick = 1.0;
        if (uGlitch > 0.05) {
          float band = step(0.88, fract(sin(floor(vLocalPos.y * 0.6 + uTime * 24.0) * 73.1) * 43758.5453));
          flick += band * uGlitch * 0.45;
        }
        vec3 accent = mix(uCyan, uMagenta, clamp(uDesync * 0.85, 0.0, 1.0));
        float glowAmt = clamp((horizon * 0.085 + ribs * 0.06) * flick, 0.0, 0.16);
        vec3 col = mix(uVoid, accent, glowAmt);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skyMat);
  skyBox.renderOrder = -2;
  group.add(skyBox);

  // 2. Lower Abyssal Horizon Grid
  const gridMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDesync: { value: 0 },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMagenta: { value: new THREE.Color(PALETTE.serverMagenta) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDesync;
      uniform vec3 uCyan;
      uniform vec3 uMagenta;
      varying vec3 vPos;
      float gridLine(vec2 p, float scale, float width) {
        vec2 coord = p / scale;
        vec2 g = abs(fract(coord - 0.5) - 0.5) / (width / scale);
        float d = min(g.x, g.y);
        return 1.0 - clamp(d, 0.0, 1.0);
      }
      void main() {
        float major = gridLine(vPos.xz, 10.0, 0.16);
        float minor = gridLine(vPos.xz, 2.5, 0.06) * 0.35;
        float dist = length(vPos.xz);
        float radialFade = smoothstep(115.0, 28.0, dist);
        float pulse = 0.78 + 0.22 * sin(dist * 0.11 - uTime * 1.4);
        vec3 col = mix(uCyan, uMagenta, clamp(uDesync * 0.8, 0.0, 1.0));
        float alpha = clamp((major + minor) * radialFade * pulse * 0.16, 0.0, 0.18);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, d * 0.96), gridMat);
  gridPlane.rotation.x = -Math.PI / 2;
  gridPlane.position.y = -h * 0.46;
  gridPlane.renderOrder = -1;
  group.add(gridPlane);

  // 3. 28 Distant Monolith Data Towers + Facing Data Stream Strips
  const towerCount = 28;
  const towerMat = new THREE.MeshBasicMaterial({
    color: 0x0e131e,
    fog: false,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const towerInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, towerCount);
  towerInst.renderOrder = -1;

  const stripMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDesync: { value: 0 },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMagenta: { value: new THREE.Color(PALETTE.serverMagenta) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uDesync;
      uniform vec3 uCyan;
      uniform vec3 uMagenta;
      varying vec2 vUv;
      void main() {
        float colStripe = step(0.32, abs(vUv.x - 0.5) * 2.0);
        float packet = step(0.55, fract(vUv.y * 12.0 - uTime * 0.35 + vUv.x * 3.0));
        float vFade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
        vec3 col = mix(uCyan, uMagenta, clamp(uDesync * 0.85, 0.0, 1.0));
        float alpha = (1.0 - colStripe) * packet * vFade * 0.2;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const stripInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), stripMat, towerCount);
  stripInst.renderOrder = -1;

  const dummy = new THREE.Object3D();
  for (let i = 0; i < towerCount; i++) {
    const h1 = Math.abs(Math.sin((i + 1) * 19.31) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 7) * 41.73) * 24634.6345) % 1;
    const angle = (i / towerCount) * Math.PI * 2 + (h1 - 0.5) * 0.14;
    const radius = 84 + h2 * 26;
    const tx = Math.cos(angle) * radius * sx;
    const tz = Math.sin(angle) * radius * sz;
    const tw = (4.2 + h1 * 4.8) * sx;
    const td = (4.2 + h2 * 4.8) * sz;
    const th = (36 + h1 * 36) * sy;
    const ty = -h * 0.48 + th * 0.5;

    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(tw, th, td);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);

    const inwardOffset = tw * 0.5 + 0.05;
    dummy.position.set(
      tx - Math.cos(angle) * inwardOffset,
      ty,
      tz - Math.sin(angle) * inwardOffset
    );
    dummy.rotation.set(0, -angle - Math.PI / 2, 0);
    dummy.scale.set(td * 0.35, th * 0.88, 1);
    dummy.updateMatrix();
    stripInst.setMatrixAt(i, dummy.matrix);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  stripInst.instanceMatrix.needsUpdate = true;
  group.add(towerInst);
  group.add(stripInst);

  // 4. 220 Drifting Ambient Data Particles
  const pCount = 220;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const h1 = Math.abs(Math.sin((i + 11) * 13.77) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 23) * 53.19) * 17325.1234) % 1;
    const r = 62 + h1 * 48;
    pPos[i * 3] = Math.cos(a) * r * sx;
    pPos[i * 3 + 1] = (h2 - 0.5) * 64 * sy;
    pPos[i * 3 + 2] = Math.sin(a) * r * sz;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));

  const particleMat = new THREE.PointsMaterial({
    color: PALETTE.clientCyan,
    size: 0.85,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const particles = new THREE.Points(pGeo, particleMat);
  particles.renderOrder = -1;
  group.add(particles);

  const cyanCol = new THREE.Color(PALETTE.clientCyan);
  const magentaCol = new THREE.Color(PALETTE.serverMagenta);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const d = Math.max(0, Math.min(1, desyncState.desync || 0));
    const g = Math.max(0, desyncState.glitch || 0);

    skyMat.uniforms.uTime.value = time;
    skyMat.uniforms.uDesync.value = d;
    skyMat.uniforms.uGlitch.value = g;

    gridMat.uniforms.uTime.value = time;
    gridMat.uniforms.uDesync.value = d;

    stripMat.uniforms.uTime.value = time;
    stripMat.uniforms.uDesync.value = d;

    particles.rotation.y = time * 0.014;
    particles.position.y = Math.sin(time * 0.25) * 1.4;
    particleMat.color.lerpColors(cyanCol, magentaCol, d * 0.7);
  };

  return group;
}
