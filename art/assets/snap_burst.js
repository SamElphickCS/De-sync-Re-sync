import * as THREE from 'three';
import { PALETTE, createHoloShaderMaterial } from '../materials.js';

const BOUNDS = [2, 2.4, 2]; // PIVOT: bottom_center
const LIFETIME = 0.6;

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const ringGeo = new THREE.RingGeometry(0.72, 0.90, 8);

  const ringTop = new THREE.Mesh(ringGeo, ringMat);
  ringTop.rotation.x = -Math.PI / 2;
  ringTop.position.y = 2.05;
  root.add(ringTop);

  const ringBot = new THREE.Mesh(ringGeo, ringMat);
  ringBot.rotation.x = -Math.PI / 2;
  ringBot.position.y = 0.2;
  root.add(ringBot);

  const coreMat = createHoloShaderMaterial(PALETTE.clientCyan, {
    opacity: 0.75,
    scanDensity: 24.0,
    scanSpeed: 14.0,
    fresnelPower: 1.4,
    additive: true,
  });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.0, 6, 1, true), coreMat);
  core.position.y = 1.05;
  root.add(core);

  // 16 imploding cyber shards
  const shardCount = 16;
  const shardMat = new THREE.MeshBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shardGeo = new THREE.OctahedronGeometry(0.085, 0);
  const shards = [];
  const startX = new Float32Array(shardCount);
  const startY = new Float32Array(shardCount);
  const startZ = new Float32Array(shardCount);

  for (let i = 0; i < shardCount; i++) {
    const a = (i / shardCount) * Math.PI * 2 + (i % 2) * 0.25;
    const h1 = Math.abs(Math.sin((i + 1) * 31.7) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin((i + 5) * 67.3) * 19384.2341) % 1;
    const rad = 0.45 + h1 * 0.43;

    startX[i] = Math.cos(a) * rad;
    startY[i] = 0.18 + h2 * 2.04;
    startZ[i] = Math.sin(a) * rad;

    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.scale.set(0.65, 1.5, 0.65);
    shard.position.set(startX[i], startY[i], startZ[i]);
    root.add(shard);
    shards.push(shard);
  }

  group.userData.state = { age: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const age = Math.max(0, (group.userData.state && group.userData.state.age) || 0);
    const t = Math.min(1, age / LIFETIME);
    const inv = 1.0 - t;
    const implode = 1.0 - t * t;
    const desync = Math.max(0, Math.min(1, desyncState.desync || 0));

    const ringScale = 0.08 + 0.97 * inv;
    ringTop.scale.set(ringScale, ringScale, 1);
    ringBot.scale.set(ringScale, ringScale, 1);
    ringTop.position.y = 1.05 + 1.0 * inv;
    ringBot.position.y = 1.05 - 0.85 * inv;
    ringTop.rotation.z = time * (5.0 + desync * 6.0);
    ringBot.rotation.z = -time * (5.0 + desync * 6.0);
    ringMat.opacity = 0.88 * inv;

    coreMat.uniforms.uTime.value = time;
    coreMat.uniforms.uOpacity.value = 0.8 * inv;
    coreMat.uniforms.uGlitch.value = 0.35 + desync * 0.95;
    const coreRad = 0.12 + 1.35 * inv;
    core.scale.set(coreRad, 0.6 + 0.4 * inv, coreRad);

    const isMagSpark = desync > 0.55 && Math.floor(time * 36.0) % 3 === 0;
    shardMat.color.setHex(isMagSpark ? PALETTE.serverMagenta : PALETTE.clientCyan);
    shardMat.opacity = 0.95 * inv;

    const jitAmt = desync * 0.09 * inv;
    for (let i = 0; i < shardCount; i++) {
      const sh = shards[i];
      const jx = jitAmt * Math.sin(time * 80.0 + i * 2.1);
      const jz = jitAmt * Math.cos(time * 87.0 + i * 3.4);
      sh.position.set(
        startX[i] * implode + jx,
        1.05 + (startY[i] - 1.05) * implode,
        startZ[i] * implode + jz
      );
      sh.rotation.set(time * 8.0 + i, time * 11.0 + i * 0.7, 0);
    }
  };

  return group;
}
