import * as THREE from 'three';
import {
  PALETTE,
  buildRunnerSilhouette,
  createRunnerAnimator,
  createNeonEdgeMaterial,
  createHoloShaderMaterial,
} from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

function buildEnergyBladeGeometry() {
  // Sleek angular diamond-section energy blade pointing along -Y / +Z from forearm emitter
  const pRootTop = [0, 0.05, 0.002];
  const pRootBot = [0, -0.02, 0.002];
  const pFront = [0, -0.06, 0.046];
  const pLeft = [-0.007, -0.08, 0.018];
  const pRight = [0.007, -0.08, 0.018];
  const pTip = [0, -0.24, 0.064];

  const tris = [
    pRootTop, pLeft, pFront,
    pRootTop, pRootBot, pLeft,
    pFront, pLeft, pTip,
    pLeft, pRootBot, pTip,
    pRootTop, pFront, pRight,
    pRootTop, pRight, pRootBot,
    pFront, pTip, pRight,
    pRight, pTip, pRootBot,
  ];

  const positions = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i++) {
    positions[i * 3] = tris[i][0];
    positions[i * 3 + 1] = tris[i][1];
    positions[i * 3 + 2] = tris[i][2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function applyCrimsonGlitchShader(material, sharedUniforms) {
  material.customProgramCacheKey = () => 'enemy_bot_crimson_glitch_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEnemyTime = sharedUniforms.uEnemyTime;
    shader.uniforms.uEnemyGlitch = sharedUniforms.uEnemyGlitch;
    shader.uniforms.uEnemyPower = sharedUniforms.uEnemyPower;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uEnemyTime;
uniform float uEnemyGlitch;
varying vec3 vEnemyLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vEnemyLocalPos = transformed;
if (uEnemyGlitch > 0.001) {
  float gSlice = floor(transformed.y * 18.0 + uEnemyTime * 28.0);
  float gRand = fract(sin(gSlice * 127.1) * 43758.5453) - 0.5;
  transformed.x += gRand * uEnemyGlitch * 0.04;
  transformed.z += (fract(sin((gSlice + 7.0) * 311.7) * 43758.5453) - 0.5) * uEnemyGlitch * 0.02;
}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uEnemyTime;
uniform float uEnemyGlitch;
uniform float uEnemyPower;
varying vec3 vEnemyLocalPos;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
if (uEnemyGlitch > 0.001) {
  float gBar = step(0.75, fract(sin(floor(vEnemyLocalPos.y * 26.0 + uEnemyTime * 34.0) * 91.7) * 43758.5453));
  float gScan = 0.5 + 0.5 * sin(vEnemyLocalPos.y * 38.0 - uEnemyTime * 24.0);
  totalEmissiveRadiance += vec3(1.0, 0.0, 0.333) * uEnemyGlitch * (0.4 + 1.9 * gBar + 0.35 * gScan);
}
totalEmissiveRadiance *= uEnemyPower;`
      );
  };
}

export function createAsset(options = {}) {
  const group = new THREE.Group();

  const sharedUniforms = {
    uEnemyTime: { value: 0 },
    uEnemyGlitch: { value: 0 },
    uEnemyPower: { value: 1 },
  };

  // Dark obsidian / charcoal armor with subtle crimson emissive sheen
  const armor = new THREE.MeshStandardMaterial({
    color: 0x141923,
    emissive: 0x3b0015,
    emissiveIntensity: 0.28,
    roughness: 0.32,
    metalness: 0.78,
    flatShading: true,
  });
  applyCrimsonGlitchShader(armor, sharedUniforms);

  const suit = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x1e000b,
    emissiveIntensity: 0.16,
    roughness: 0.56,
    metalness: 0.65,
    flatShading: true,
  });
  applyCrimsonGlitchShader(suit, sharedUniforms);

  const accent = new THREE.MeshStandardMaterial({
    color: 0xffc6d9,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
  });

  const edgeMat = createNeonEdgeMaterial(PALETTE.serverMagenta, 0.85);

  const rig = buildRunnerSilhouette({
    armor,
    suit,
    accent,
    edgeMat,
    castShadow: true,
  });
  group.add(rig.root);

  // Menacing angled obsidian brow plates over the visor
  const browGeo = new THREE.BoxGeometry(0.115, 0.022, 0.084);
  const browL = new THREE.Mesh(browGeo, armor);
  browL.position.set(-0.054, 0.222, 0.108);
  browL.rotation.set(0.08, 0.08, -0.14);
  browL.castShadow = true;
  browL.receiveShadow = true;
  rig.headGroup.add(browL);

  const browR = new THREE.Mesh(browGeo, armor);
  browR.position.set(0.054, 0.222, 0.108);
  browR.rotation.set(0.08, -0.08, 0.14);
  browR.castShadow = true;
  browR.receiveShadow = true;
  rig.headGroup.add(browR);

  // Chest reactor core bezel + glowing crimson core gem
  const coreMount = new THREE.Group();
  coreMount.position.set(0, 0.255, 0.16);
  coreMount.rotation.set(-0.1, 0, 0);
  rig.torso.add(coreMount);

  const bezelGeo = new THREE.CylinderGeometry(0.06, 0.068, 0.02, 6);
  const bezelMesh = new THREE.Mesh(bezelGeo, suit);
  bezelMesh.rotation.x = Math.PI * 0.5;
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  const bezelEdge = new THREE.LineSegments(new THREE.EdgesGeometry(bezelGeo, 20), edgeMat);
  bezelEdge.castShadow = false;
  bezelEdge.receiveShadow = false;
  bezelMesh.add(bezelEdge);
  coreMount.add(bezelMesh);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xffd6e4,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.6,
    roughness: 0.12,
    metalness: 0.15,
    flatShading: true,
  });
  const coreGemGeo = new THREE.OctahedronGeometry(0.042, 0);
  const coreGem = new THREE.Mesh(coreGemGeo, coreMat);
  coreGem.position.set(0, 0, 0.01);
  coreGem.scale.set(0.95, 1.15, 0.52);
  coreGem.castShadow = false;
  coreGem.receiveShadow = false;
  coreMount.add(coreGem);

  // Sleek angular crimson forearm energy blades on rig.elbowL / rig.elbowR
  const bladeCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffdbe7,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.5,
    roughness: 0.1,
    metalness: 0.05,
    flatShading: true,
  });
  const bladeAuraMat = createHoloShaderMaterial(PALETTE.serverMagenta, {
    opacity: 0.5,
    scanDensity: 32.0,
    scanSpeed: 5.5,
    fresnelPower: 1.45,
  });

  const emitterGeo = new THREE.BoxGeometry(0.022, 0.095, 0.032);
  const bladeGeo = buildEnergyBladeGeometry();

  const makeForearmBlade = (elbow, sideSign) => {
    const mount = new THREE.Group();
    mount.position.set(sideSign * 0.025, -0.14, 0.042);
    mount.rotation.set(-0.22, 0, 0);
    elbow.add(mount);

    const emitter = new THREE.Mesh(emitterGeo, armor);
    emitter.position.set(0, 0, 0.01);
    emitter.castShadow = true;
    emitter.receiveShadow = true;
    mount.add(emitter);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, -0.015, 0.018);
    mount.add(bladePivot);

    const core = new THREE.Mesh(bladeGeo, bladeCoreMat);
    core.castShadow = false;
    core.receiveShadow = false;
    bladePivot.add(core);

    const aura = new THREE.Mesh(bladeGeo, bladeAuraMat);
    aura.scale.set(1.35, 1.06, 1.2);
    aura.castShadow = false;
    aura.receiveShadow = false;
    bladePivot.add(aura);

    return bladePivot;
  };

  const bladeL = makeForearmBlade(rig.elbowL, -1);
  const bladeR = makeForearmBlade(rig.elbowR, 1);

  const animator = createRunnerAnimator(rig, { allowCombat: true });

  let prevTime = -1;
  let curPower = 1;
  let curGlitch = 0;
  let curFlare = 1;
  let curHitFlash = 0;

  group.userData.state = { anim: 'idle', animTime: 0, speed: 0, hpRatio: 1 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;

    const s = group.userData.state || {};
    const anim = s.anim || 'idle';
    const animTime = s.animTime || 0;
    const speed = s.speed || 0;
    const hpRatio = s.hpRatio !== undefined ? Math.max(0, Math.min(1, s.hpRatio)) : 1;

    const dt = (prevTime < 0 || time < prevTime || time - prevTime > 0.5)
      ? 0.016
      : Math.max(0.001, Math.min(0.05, time - prevTime));
    prevTime = time;

    animator.update(time, anim, animTime, speed, Infinity);

    // Compute target power, glitch intensity, hit flash, and blade flare
    let tgtPower = hpRatio <= 0 ? 0.04 : 1.0;
    if (hpRatio > 0 && hpRatio < 0.35 && anim !== 'die') {
      const flicker = Math.sin(time * 37.0) * Math.sin(time * 53.0);
      if (flicker > 0.65) tgtPower = 0.55;
    }

    let tgtGlitch = (desyncState.glitch || 0) * 0.25;
    if (hpRatio > 0 && hpRatio < 0.35) {
      tgtGlitch += (0.35 - hpRatio) * 0.7;
    }

    let tgtHitFlash = 0;
    let tgtFlare = hpRatio <= 0 ? 0.0 : 1.0;

    if (anim === 'attack') {
      const u = Math.min(1, animTime / 0.45);
      if (u < 0.3) {
        tgtFlare = 1.0 + 0.35 * (u / 0.3);
      } else {
        const slash = Math.sin(Math.min(1, (u - 0.3) / 0.5) * Math.PI);
        tgtFlare = 1.0 + 0.9 * slash;
        tgtGlitch += 0.18 * slash;
      }
    } else if (anim === 'hit') {
      const u = Math.min(1, animTime / 0.28);
      const fl = Math.sin(u * Math.PI);
      tgtGlitch = Math.max(tgtGlitch, 1.2 * fl);
      tgtHitFlash = fl;
      tgtFlare = 0.85;
    } else if (anim === 'die') {
      const u = Math.min(1, animTime / 0.6);
      if (u < 0.25) {
        tgtPower = 1.0 + 0.25 * Math.sin((u / 0.25) * Math.PI);
        tgtGlitch = 1.45;
        tgtHitFlash = 0.85;
        tgtFlare = 1.15 * (1 - u / 0.25);
      } else {
        const fade = Math.min(1, (u - 0.25) / 0.4);
        tgtPower = 1.0 - fade * 0.96;
        tgtGlitch = (1 - fade) * 1.15;
        tgtHitFlash = 0;
        tgtFlare = Math.max(0, 0.4 * (1 - fade));
      }
    }

    const blend = 1 - Math.exp(-dt / 0.055);
    curPower += (tgtPower - curPower) * blend;
    curGlitch += (tgtGlitch - curGlitch) * (1 - Math.exp(-dt / 0.035));
    curFlare += (tgtFlare - curFlare) * blend;
    curHitFlash += (tgtHitFlash - curHitFlash) * (1 - Math.exp(-dt / 0.03));

    sharedUniforms.uEnemyTime.value = time;
    sharedUniforms.uEnemyGlitch.value = curGlitch;
    sharedUniforms.uEnemyPower.value = curPower;

    const pulse = Math.sin(time * (anim === 'idle' ? 4.8 : 8.5));
    armor.emissiveIntensity = (0.28 + curHitFlash * 0.95) * curPower;
    suit.emissiveIntensity = (0.16 + curHitFlash * 0.5) * curPower;
    accent.emissiveIntensity = (2.0 + 0.4 * pulse + curHitFlash * 2.4) * curPower;
    coreMat.emissiveIntensity = (2.3 + 0.65 * Math.sin(time * 5.2) + curHitFlash * 2.8) * curPower;
    coreGem.rotation.z = time * 1.6 * Math.min(1, curPower);

    edgeMat.opacity = Math.max(0.03, Math.min(1, (0.85 + curHitFlash * 0.15) * curPower));

    // Forearm energy blade flare & visibility
    const showBlades = curFlare > 0.02 && curPower > 0.06;
    bladeL.visible = showBlades;
    bladeR.visible = showBlades;
    if (showBlades) {
      const lenScale = Math.max(0.05, curFlare);
      const thickScale = 1.0 + Math.max(0, curFlare - 1.0) * 0.45;
      bladeL.scale.set(thickScale, lenScale, thickScale);
      bladeR.scale.set(thickScale, lenScale, thickScale);
      bladeCoreMat.emissiveIntensity = (2.2 + Math.max(0, curFlare - 1.0) * 2.6 + curHitFlash * 2.0) * curPower;
      bladeAuraMat.uniforms.uTime.value = time;
      bladeAuraMat.uniforms.uGlitch.value = curGlitch;
      bladeAuraMat.uniforms.uOpacity.value = Math.min(0.95, (0.45 + Math.max(0, curFlare - 1.0) * 0.42) * curPower);
    }
  };

  return group;
}
