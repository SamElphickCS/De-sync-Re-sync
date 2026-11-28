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

  // 0. Sky Enclosure + Drifting Scanline Data Clouds (fog: false, BackSide, renderOrder -2)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uGlitch: { value: 0 },
      uHalfH: { value: h * 0.5 },
      uVoid: { value: new THREE.Color(0x06080e) },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMint: { value: new THREE.Color(PALETTE.safeMint) },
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
      uniform float uGlitch;
      uniform float uHalfH;
      uniform vec3 uVoid;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec3 vLocalPos;
      void main() {
        float horizon = exp(-abs(vLocalPos.y) / max(10.0, uHalfH * 0.34));
        float cloud = 0.0;
        if (vLocalPos.y > uHalfH * 0.25) {
          float w1 = sin(vLocalPos.x * 0.03 + uTime * 0.14) * cos(vLocalPos.z * 0.028 - uTime * 0.11);
          float scan = 0.55 + 0.45 * sin(vLocalPos.y * 0.9 - uTime * 1.8);
          cloud = smoothstep(0.2, 0.85, w1) * scan * 0.075;
        }
        float tear = 1.0;
        if (uGlitch > 0.1) {
          float slice = fract(sin(floor(vLocalPos.y * 0.5 + uTime * 28.0) * 91.3) * 43758.5453);
          if (slice > 0.9 - uGlitch * 0.14) tear = 0.25;
        }
        vec3 accent = mix(uCyan, uMint, 0.3 + 0.3 * sin(vLocalPos.x * 0.02 + uTime * 0.2));
        float amt = clamp((horizon * 0.09 + cloud) * tear, 0.0, 0.16);
        gl_FragColor = vec4(mix(uVoid, accent, amt), 1.0);
      }
    `,
  });
  const skyBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skyMat);
  skyBox.renderOrder = -2;
  group.add(skyBox);

  // 1. Layer 2: Vast Floor Plane (y = -30 * sy) with Abyssal Grid + Flowing Cyan/Mint Data Rivers
  const maxFloorRad = Math.min(w, d) * 0.49;
  const floorMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlitch: { value: 0 },
      uMaxRad: { value: maxFloorRad },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMint: { value: new THREE.Color(PALETTE.safeMint) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vLocal;
      void main() {
        vLocal = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlitch;
      uniform float uMaxRad;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec2 vLocal;
      float gridLine(vec2 p, float scale, float width) {
        vec2 c = p / scale;
        vec2 g = abs(fract(c - 0.5) - 0.5) / (width / scale);
        return 1.0 - clamp(min(g.x, g.y), 0.0, 1.0);
      }
      void main() {
        vec2 p = vLocal;
        float dist = length(p);
        float radialFade = smoothstep(uMaxRad, uMaxRad * 0.22, dist);
        float major = gridLine(p, 16.0, 0.24) * 0.45;
        float minor = gridLine(p, 4.0, 0.08) * 0.18;

        // 6 radial / axial data rivers flowing outward to the horizon
        float angle = atan(p.y, p.x);
        float riverBand = pow(max(0.0, cos(angle * 3.0)), 18.0) * smoothstep(24.0, 56.0, dist);
        float riverFlow = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(dist * 0.22 - uTime * 3.6 + floor(angle * 3.0) * 1.4), 3.0);
        float river = riverBand * riverFlow * 0.85;

        // Axial main channels along X and Z
        float axLine = max(exp(-abs(p.x) * 0.22), exp(-abs(p.y) * 0.22)) * smoothstep(30.0, 64.0, dist);
        float axPacket = pow(0.5 + 0.5 * sin(dist * 0.35 - uTime * 5.2), 6.0);
        river = max(river, axLine * (0.28 + 0.72 * axPacket));

        float dropout = 1.0;
        if (uGlitch > 0.15) {
          float g = fract(sin(floor(dist * 0.18 + uTime * 30.0) * 53.7) * 43758.5453);
          if (g > 0.86) dropout = 0.2;
        }
        vec3 col = mix(uCyan, uMint, clamp(river * 0.65, 0.0, 1.0));
        float alpha = clamp((major + minor + river * 0.9) * radialFade * dropout * 0.24, 0.0, 0.26);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, d * 0.98), floorMat);
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -30 * sy;
  floorPlane.renderOrder = -1;
  group.add(floorPlane);

  // 2. Layer 1: 38 Giant Server Towers (66..108m) + Window Grids + Masts + Amber Beacons + Slung Cables
  const towerCount = 38;
  const towerMat = new THREE.MeshBasicMaterial({
    color: 0x0d121d,
    fog: false,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const towerInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, towerCount);
  towerInst.renderOrder = -1;

  const winMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlitch: { value: 0 },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMint: { value: new THREE.Color(PALETTE.safeMint) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vId;
      void main() {
        vUv = uv;
        vId = float(gl_InstanceID);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlitch;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec2 vUv;
      varying float vId;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec2 cell = floor(vec2(vUv.x * 6.0, vUv.y * 28.0));
        vec2 f = fract(vec2(vUv.x * 6.0, vUv.y * 28.0));
        float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.78);
        float rnd = hash(cell + vId * 3.7);
        float wave = 0.45 + 0.55 * sin(uTime * (0.9 + rnd * 1.4) + cell.y * 0.4 + vId);
        float on = step(0.42, rnd) * wave;
        if (uGlitch > 0.15) {
          float tear = hash(vec2(cell.y, floor(uTime * 18.0)));
          if (tear > 0.85) on *= 0.15;
        }
        vec3 col = mix(uCyan, uMint, step(0.76, rnd));
        float vFade = smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float alpha = win * on * vFade * 0.28;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const winInst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), winMat, towerCount);
  winInst.renderOrder = -1;

  const mastMat = new THREE.MeshBasicMaterial({
    color: 0x162030,
    fog: false,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const mastInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 1, 0.18), mastMat, towerCount);
  mastInst.renderOrder = -1;

  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    fog: false,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beaconInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), beaconMat, towerCount);
  beaconInst.renderOrder = -1;

  const towerTopX = new Float32Array(towerCount);
  const towerTopY = new Float32Array(towerCount);
  const towerTopZ = new Float32Array(towerCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < towerCount; i++) {
    const h1 = Math.abs(Math.sin((i + 1) * 19.31) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 7) * 41.73) * 24634.6345) % 1;
    const angle = (i / towerCount) * Math.PI * 2 + (h1 - 0.5) * 0.08;
    const radius = 66 + h2 * 40;
    const tx = Math.cos(angle) * radius * sx;
    const tz = Math.sin(angle) * radius * sz;
    const tw = (4.0 + h1 * 4.5) * sx;
    const td = (4.0 + h2 * 4.5) * sz;
    const th = (34 + h1 * 34) * sy;
    const ty = -34 * sy + th * 0.5;

    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(tw, th, td);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);

    // Inward-facing window grid panel
    const inward = tw * 0.5 + 0.06;
    dummy.position.set(tx - Math.cos(angle) * inward, ty, tz - Math.sin(angle) * inward);
    dummy.rotation.set(0, -angle - Math.PI / 2, 0);
    dummy.scale.set(td * 0.86, th * 0.92, 1);
    dummy.updateMatrix();
    winInst.setMatrixAt(i, dummy.matrix);

    // Rooftop antenna mast + amber warning beacon
    const mastH = (4.5 + h2 * 5.0) * sy;
    const topY = -34 * sy + th;
    dummy.position.set(tx, topY + mastH * 0.5, tz);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(1, mastH, 1);
    dummy.updateMatrix();
    mastInst.setMatrixAt(i, dummy.matrix);

    const tipY = topY + mastH;
    dummy.position.set(tx, tipY, tz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    beaconInst.setMatrixAt(i, dummy.matrix);

    towerTopX[i] = tx;
    towerTopY[i] = topY - 2.0 * sy;
    towerTopZ[i] = tz;
  }
  towerInst.instanceMatrix.needsUpdate = true;
  winInst.instanceMatrix.needsUpdate = true;
  mastInst.instanceMatrix.needsUpdate = true;
  beaconInst.instanceMatrix.needsUpdate = true;
  group.add(towerInst);
  group.add(winInst);
  group.add(mastInst);
  group.add(beaconInst);

  // Slung Catenary Cables + Animated Traffic Packets between adjacent towers
  const cableSegsPerSpan = 8;
  const cablePositions = [];
  const pktStarts = [];
  const pktEnds = [];
  const pktSeeds = [];
  const packetsPerCable = 3;

  for (let i = 0; i < towerCount; i++) {
    const j = (i + 1) % towerCount;
    const ax = towerTopX[i], ay = towerTopY[i], az = towerTopZ[i];
    const bx = towerTopX[j], by = towerTopY[j], bz = towerTopZ[j];
    const sag = 3.2 * sy;
    for (let s = 0; s < cableSegsPerSpan; s++) {
      const t0 = s / cableSegsPerSpan;
      const t1 = (s + 1) / cableSegsPerSpan;
      const d0 = 4 * t0 * (1 - t0) * sag;
      const d1 = 4 * t1 * (1 - t1) * sag;
      cablePositions.push(
        ax + (bx - ax) * t0, ay + (by - ay) * t0 - d0, az + (bz - az) * t0,
        ax + (bx - ax) * t1, ay + (by - ay) * t1 - d1, az + (bz - az) * t1
      );
    }
    for (let p = 0; p < packetsPerCable; p++) {
      pktStarts.push(ax, ay, az);
      pktEnds.push(bx, by, bz);
      pktSeeds.push((i * 0.37 + p * 0.33) % 1);
    }
  }
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePositions, 3));
  const cableMat = new THREE.LineBasicMaterial({
    color: 0x183848,
    fog: false,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const cables = new THREE.LineSegments(cableGeo, cableMat);
  cables.renderOrder = -1;
  group.add(cables);

  const pktGeo = new THREE.BufferGeometry();
  pktGeo.setAttribute('position', new THREE.Float32BufferAttribute(pktStarts, 3));
  pktGeo.setAttribute('aEnd', new THREE.Float32BufferAttribute(pktEnds, 3));
  pktGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(pktSeeds, 1));
  const pktMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSag: { value: 3.2 * sy },
      uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
      uMint: { value: new THREE.Color(PALETTE.safeMint) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aEnd;
      attribute float aSeed;
      uniform float uTime;
      uniform float uSag;
      varying float vSeed;
      void main() {
        vSeed = aSeed;
        float t = fract(aSeed + uTime * (0.14 + 0.1 * fract(aSeed * 7.3)));
        vec3 p = mix(position, aEnd, t);
        p.y -= 4.0 * t * (1.0 - t) * uSag;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(240.0 / max(1.0, -mv.z), 2.0, 5.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        vec3 col = mix(uCyan, uMint, step(0.65, fract(vSeed * 11.0)));
        gl_FragColor = vec4(col, (1.0 - d * 2.0) * 0.55);
      }
    `,
  });
  const cablePackets = new THREE.Points(pktGeo, pktMat);
  cablePackets.renderOrder = -1;
  cablePackets.frustumCulled = false;
  group.add(cablePackets);

  // 3. Layer 3: Horizon City (140 distant skyline silhouettes + tiny lit window bands)
  const cityCount = 140;
  const cityInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, cityCount);
  cityInst.renderOrder = -1;
  const cityLitMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    fog: false,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cityLitInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.28, 1), cityLitMat, cityCount);
  cityLitInst.renderOrder = -1;

  const cCyan = new THREE.Color(PALETTE.clientCyan);
  const cMint = new THREE.Color(PALETTE.safeMint);
  for (let i = 0; i < cityCount; i++) {
    const h1 = Math.abs(Math.sin((i + 3) * 29.7) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 9) * 61.3) * 19384.2341) % 1;
    const angle = (i / cityCount) * Math.PI * 2 + (h1 - 0.5) * 0.04;
    const rad = 102 + h2 * 13;
    const cx = Math.cos(angle) * rad * sx;
    const cz = Math.sin(angle) * rad * sz;
    const cw = (2.5 + h1 * 3.5) * sx;
    const ch = (12 + h2 * 24) * sy;

    dummy.position.set(cx, -32 * sy + ch * 0.5, cz);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(cw, ch, cw);
    dummy.updateMatrix();
    cityInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, -32 * sy + ch * (0.45 + 0.42 * h1), cz);
    dummy.scale.set(cw * 1.02, 1, cw * 1.02);
    dummy.updateMatrix();
    cityLitInst.setMatrixAt(i, dummy.matrix);
    cityLitInst.setColorAt(i, h1 > 0.7 ? cMint : cCyan);
  }
  cityInst.instanceMatrix.needsUpdate = true;
  cityLitInst.instanceMatrix.needsUpdate = true;
  if (cityLitInst.instanceColor) cityLitInst.instanceColor.needsUpdate = true;
  group.add(cityInst);
  group.add(cityLitInst);

  // 4. Layer 4: Colossal Overhead Slowly Rotating Ring / Halo Structure (y = +28)
  const haloGroup = new THREE.Group();
  haloGroup.position.y = 28 * sy;
  group.add(haloGroup);

  const segCount = 24;
  const haloSegInst = new THREE.InstancedMesh(new THREE.BoxGeometry(10 * sx, 2.2 * sy, 3.2 * sz), towerMat, segCount);
  haloSegInst.renderOrder = -1;
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    const r = 70 * sx;
    dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    haloSegInst.setMatrixAt(i, dummy.matrix);
  }
  haloSegInst.instanceMatrix.needsUpdate = true;
  haloGroup.add(haloSegInst);

  const haloCyanMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    fog: false,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloRingA = new THREE.Mesh(new THREE.TorusGeometry(66 * sx, 0.22, 5, 64), haloCyanMat);
  haloRingA.rotation.x = Math.PI / 2;
  haloRingA.renderOrder = -1;
  haloGroup.add(haloRingA);

  const haloMintMat = new THREE.MeshBasicMaterial({
    color: PALETTE.safeMint,
    fog: false,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const haloRingB = new THREE.Mesh(new THREE.TorusGeometry(74 * sx, 0.18, 5, 64), haloMintMat);
  haloRingB.rotation.x = Math.PI / 2;
  haloRingB.renderOrder = -1;
  haloGroup.add(haloRingB);

  const cAmber = new THREE.Color(PALETTE.hazardAmber);
  const cDark = new THREE.Color(0x1a1204);
  const tmpCol = new THREE.Color();

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const g = Math.max(0, desyncState.glitch || 0);

    skyMat.uniforms.uTime.value = time;
    skyMat.uniforms.uGlitch.value = g;
    floorMat.uniforms.uTime.value = time;
    floorMat.uniforms.uGlitch.value = g;
    winMat.uniforms.uTime.value = time;
    winMat.uniforms.uGlitch.value = g;
    pktMat.uniforms.uTime.value = time;

    const stutter = g > 0.25 && Math.sin(time * 58.0) > 0.35 ? Math.sin(time * 90.0) * 0.012 : 0;
    haloGroup.rotation.y = time * 0.035 + stutter;
    haloCyanMat.opacity = g > 0.3 && Math.sin(time * 47.0) > 0.3 ? 0.04 : 0.16;
    haloMintMat.opacity = g > 0.3 && Math.cos(time * 53.0) > 0.3 ? 0.03 : 0.14;

    for (let i = 0; i < towerCount; i++) {
      const blink = Math.pow(0.5 + 0.5 * Math.sin(time * 1.8 + i * 0.9), 4.0);
      tmpCol.copy(cDark).lerp(cAmber, 0.15 + 0.85 * blink);
      beaconInst.setColorAt(i, tmpCol);
    }
    if (beaconInst.instanceColor) beaconInst.instanceColor.needsUpdate = true;
  };

  return group;
}
