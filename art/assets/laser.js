import * as THREE from 'three';
import { PALETTE, createLaserShaderMaterial } from '../materials.js';

const BOUNDS = [12, 4, 0.2]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const postW = Math.min(0.22, w * 0.06);
  const postD = Math.min(d, 0.36);
  const beamW = Math.max(0.05, w - postW * 2);
  const sheetH = Math.max(0.1, h - 0.10);
  const beamCount = Math.max(2, Math.min(10, Math.ceil(h * 2.4)));

  const postMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x1a040e,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.8,
    flatShading: true,
  });
  const postEdgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.45,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 0.3,
    roughness: 0.15,
    metalness: 0.2,
    flatShading: true,
  });

  // Emitter posts strictly inside BOUNDS
  const postGeo = new THREE.BoxGeometry(postW, h, postD);
  const capGeo = new THREE.BoxGeometry(postW, Math.min(0.10, h * 0.14), postD);
  const lensGeo = new THREE.BoxGeometry(0.025, Math.min(0.055, sheetH / (beamCount * 2)), postD * 0.48);

  for (let side = -1; side <= 1; side += 2) {
    const px = side * (w / 2 - postW / 2);
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(px, 0, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    post.add(new THREE.LineSegments(new THREE.EdgesGeometry(postGeo, 15), postEdgeMat));
    group.add(post);

    const capTop = new THREE.Mesh(capGeo, postMat);
    capTop.position.set(px, h / 2 - capGeo.parameters.height / 2, 0);
    capTop.castShadow = true;
    group.add(capTop);

    const capBot = new THREE.Mesh(capGeo, postMat);
    capBot.position.set(px, -h / 2 + capGeo.parameters.height / 2, 0);
    capBot.castShadow = true;
    group.add(capBot);

    const innerFaceX = px - side * (postW / 2);
    for (let i = 0; i < beamCount; i++) {
      const ly = -sheetH / 2 + ((i + 0.5) / beamCount) * sheetH;
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.position.set(innerFaceX, ly, 0);
      group.add(lens);
    }
  }

  // Plasma curtain shader sheet in XY plane
  const laserShaderMat = createLaserShaderMaterial(PALETTE.serverMagenta);
  laserShaderMat.uniforms.uBeamCount.value = beamCount;
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(beamW, sheetH), laserShaderMat);
  group.add(curtain);

  // Horizontal core beams scaled with height
  const beamMat = new THREE.MeshBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.025,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreGeo = new THREE.BoxGeometry(beamW, 0.028, 0.028);
  for (let i = 0; i < beamCount; i++) {
    const by = -sheetH / 2 + ((i + 0.5) / beamCount) * sheetH;
    const beam = new THREE.Mesh(coreGeo, beamMat);
    beam.position.set(0, by, 0);
    group.add(beam);
  }

  // Moving sweep wall extras: bright leading edges + heat shimmer + floor sparks
  const sweepGroup = new THREE.Group();
  sweepGroup.visible = false;
  group.add(sweepGroup);

  const edgeBarMat = new THREE.MeshBasicMaterial({
    color: 0xffb3d1,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const edgeBarGeo = new THREE.BoxGeometry(beamW, Math.max(0.05, h - 0.06), 0.045);
  const edgeFront = new THREE.Mesh(edgeBarGeo, edgeBarMat);
  edgeFront.position.z = d * 0.45;
  sweepGroup.add(edgeFront);

  const edgeBack = new THREE.Mesh(edgeBarGeo, edgeBarMat);
  edgeBack.position.z = -d * 0.45;
  sweepGroup.add(edgeBack);

  const shimmerMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(PALETTE.serverMagenta) },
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
      uniform vec3 uColor;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        float w1 = sin(vUv.x * 38.0 + uTime * 16.0) * cos(vUv.y * 12.0 - uTime * 22.0);
        float w2 = sin(vUv.x * 72.0 - uTime * 28.0);
        float heat = smoothstep(0.15, 0.95, 0.5 + 0.5 * w1 * w2);
        float bot = 1.0 - smoothstep(0.0, 0.85, vUv.y);
        vec3 col = mix(uColor, vec3(1.0), heat * 0.45);
        float alpha = clamp((heat * 0.36 + bot * 0.22), 0.0, 0.55);
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
  const shimmerPlane = new THREE.Mesh(new THREE.PlaneGeometry(beamW, h), shimmerMat);
  sweepGroup.add(shimmerPlane);

  const sparkCount = 32;
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xff99cc,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkInst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.042, 0), sparkMat, sparkCount);
  sweepGroup.add(sparkInst);
  const dummy = new THREE.Object3D();

  group.userData.state = { active: false, warn: false, moving: false };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    laserShaderMat.uniforms.uTime.value = time;

    if (s.active) {
      const throb = 0.92 + 0.14 * Math.sin(time * 42.0);
      laserShaderMat.uniforms.uIntensity.value = 1.05 * throb;
      beamMat.opacity = 0.92 * throb;
      beamMat.color.setHex(0xff88bb);
      lensMat.emissiveIntensity = 3.2;
      postEdgeMat.opacity = 0.95;

      const isMoving = !!s.moving;
      sweepGroup.visible = isMoving;
      if (isMoving) {
        shimmerMat.uniforms.uTime.value = time;
        edgeBarMat.opacity = 0.55 + 0.3 * Math.sin(time * 36.0);
        for (let i = 0; i < sparkCount; i++) {
          const p = (time * (2.6 + (i % 5) * 0.4) + i * 0.19) % 1;
          const sx = -beamW * 0.48 + ((i + 0.5) / sparkCount) * (beamW * 0.96);
          const hop = Math.sin(p * Math.PI) * 0.24;
          const sz = ((i % 2 === 0 ? 1 : -1) * (0.04 + p * 0.16));
          const sc = 0.4 + 0.9 * (1 - p);
          dummy.position.set(sx, -h * 0.5 + 0.04 + hop, sz);
          dummy.rotation.set(time * 12 + i, time * 9, 0);
          dummy.scale.set(sc, sc * 1.4, sc);
          dummy.updateMatrix();
          sparkInst.setMatrixAt(i, dummy.matrix);
        }
        sparkInst.instanceMatrix.needsUpdate = true;
      }
    } else if (s.warn) {
      sweepGroup.visible = false;
      const flash = Math.floor(time * 24.0) % 2;
      laserShaderMat.uniforms.uIntensity.value = flash ? 0.42 : 0.06;
      beamMat.opacity = flash ? 0.65 : 0.10;
      beamMat.color.setHex(PALETTE.serverMagenta);
      lensMat.emissiveIntensity = flash ? 2.6 : 0.45;
      postEdgeMat.opacity = flash ? 0.9 : 0.35;
    } else {
      sweepGroup.visible = false;
      laserShaderMat.uniforms.uIntensity.value = 0.025;
      beamMat.opacity = 0.025;
      beamMat.color.setHex(PALETTE.serverMagenta);
      lensMat.emissiveIntensity = 0.25;
      postEdgeMat.opacity = 0.35;
    }
  };

  return group;
}
