import * as THREE from 'three';
import { PALETTE, buildRunnerSilhouette, createRunnerAnimator } from '../materials.js';

const BOUNDS = [0.6, 1.8, 0.6]; // PIVOT: bottom_center

const DEFAULT_PLAYER_GLITCH = {
  enabled: true,
  intensity: 1.0,
  baseline: 0.22,
  desyncScale: 0.78,
  flashScale: 1.0,
  sliceJitter: 1.0,
  scanBars: 1.0,
  limbJitter: 0.8,
  flicker: 1.0,
};

function applyPlayerGlitchShader(mat, glitchUniforms, cacheKey) {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlitchTime = glitchUniforms.uTime;
    shader.uniforms.uPlayerGlitch = glitchUniforms.uPlayerGlitch;
    shader.uniforms.uSliceJitter = glitchUniforms.uSliceJitter;
    shader.uniforms.uScanBars = glitchUniforms.uScanBars;
    shader.uniforms.uGlitchColor = glitchUniforms.uGlitchColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlitchTime;
        uniform float uPlayerGlitch;
        uniform float uSliceJitter;
        varying vec3 vGlitchLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlitchLocalPos = position;
        float sj = uPlayerGlitch * uSliceJitter;
        if (sj > 0.001) {
          float burstGate = clamp(
            step(0.55, fract(sin(floor(uGlitchTime * 16.0) * 91.7) * 43758.5453)) +
            smoothstep(0.5, 1.2, uPlayerGlitch),
            0.0, 1.0
          );
          float slice = floor(position.y * 18.0 + uGlitchTime * 28.0);
          float jx = fract(sin(slice * 127.1 + floor(uGlitchTime * 24.0) * 19.3) * 43758.5453) - 0.5;
          float jz = fract(sin(slice * 269.5 + floor(uGlitchTime * 21.0) * 31.7) * 24634.6345) - 0.5;
          float sliceGate = step(0.62 - min(0.45, sj * 0.22), fract(sin(slice * 43.17) * 15731.743));
          transformed.x += jx * sj * 0.09 * burstGate * sliceGate;
          transformed.z += jz * sj * 0.05 * burstGate * sliceGate;
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlitchTime;
        uniform float uPlayerGlitch;
        uniform float uScanBars;
        uniform vec3 uGlitchColor;
        varying vec3 vGlitchLocalPos;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float sb = uPlayerGlitch * uScanBars;
        if (sb > 0.001) {
          float barIdx = floor(vGlitchLocalPos.y * 26.0 + floor(uGlitchTime * 26.0) * 3.0);
          float barNoise = fract(sin(barIdx * 91.7 + floor(uGlitchTime * 22.0) * 17.3) * 43758.5453);
          float bar = step(max(0.45, 0.88 - sb * 0.22), barNoise) * min(sb, 1.6);
          float fringe = step(0.75, fract(sin((barIdx + 5.0) * 63.1) * 19283.41)) * min(sb, 1.4);
          vec3 magenta = vec3(1.0, 0.0, 0.33);
          totalEmissiveRadiance += uGlitchColor * (bar * 0.95) + mix(uGlitchColor, magenta, 0.75) * (fringe * 0.45);
        }`
      );
  };
}

function createJaggedArcGeometry(radius, halfHeight, segments, arcSpan, phase) {
  const positions = new Float32Array(segments * 2 * 3);
  const step = arcSpan / segments;
  for (let i = 0; i < segments; i++) {
    const t0 = phase + i * step;
    const t1 = phase + (i + 1) * step;
    const jag0 = Math.sin(i * 7.3 + phase * 3.1);
    const jag1 = Math.sin((i + 1) * 7.3 + phase * 3.1);
    const r0 = radius + jag0 * 0.025;
    const r1 = radius + jag1 * 0.025;
    const y0 = Math.cos(i * 5.7 + phase * 2.3) * halfHeight;
    const y1 = Math.cos((i + 1) * 5.7 + phase * 2.3) * halfHeight;

    const idx = i * 6;
    positions[idx] = Math.cos(t0) * r0;
    positions[idx + 1] = y0;
    positions[idx + 2] = Math.sin(t0) * r0;
    positions[idx + 3] = Math.cos(t1) * r1;
    positions[idx + 4] = y1;
    positions[idx + 5] = Math.sin(t1) * r1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();

  const glitchUniforms = {
    uTime: { value: 0 },
    uPlayerGlitch: { value: 0 },
    uSliceJitter: { value: 1 },
    uScanBars: { value: 1 },
    uGlitchColor: { value: new THREE.Color(PALETTE.clientCyan) },
  };
  const glitchCol = new THREE.Color(PALETTE.clientCyan);
  const magentaCol = new THREE.Color(PALETTE.serverMagenta);
  const cyanCol = new THREE.Color(PALETTE.clientCyan);
  const amberCol = new THREE.Color(PALETTE.hazardAmber);
  const whiteCol = new THREE.Color(0xffffff);
  const stunFlashCol = new THREE.Color(PALETTE.hazardAmber);
  const stunAltCol = new THREE.Color(PALETTE.serverMagenta);

  const armor = new THREE.MeshStandardMaterial({
    color: 0xdce6f2,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.07,
    roughness: 0.32,
    metalness: 0.35,
    flatShading: true,
  });
  const suit = new THREE.MeshStandardMaterial({
    color: 0x161c28,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.1,
    roughness: 0.55,
    metalness: 0.65,
    flatShading: true,
  });
  const accent = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 1.9,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
  });
  applyPlayerGlitchShader(armor, glitchUniforms, 'player-armor-glitch-v1');
  applyPlayerGlitchShader(suit, glitchUniforms, 'player-suit-glitch-v1');
  applyPlayerGlitchShader(accent, glitchUniforms, 'player-accent-glitch-v1');

  const edgeMat = new THREE.LineBasicMaterial({
    color: PALETTE.clientCyan,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const rig = buildRunnerSilhouette({
    armor,
    suit,
    accent,
    edgeMat,
    castShadow: true,
  });
  rig.root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(rig.root);

  // Pre-allocated crackling stun shock rings & electric arcs around chest/shoulders
  const stunFxGroup = new THREE.Group();
  stunFxGroup.position.set(0, 0.28, 0);
  stunFxGroup.visible = false;
  rig.torso.add(stunFxGroup);

  const stunRingMatA = new THREE.MeshBasicMaterial({
    color: PALETTE.hazardAmber,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const stunRingMatB = new THREE.MeshBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const stunArcMatA = new THREE.LineBasicMaterial({
    color: PALETTE.hazardAmber,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const stunArcMatB = new THREE.LineBasicMaterial({
    color: PALETTE.serverMagenta,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const stunRingA = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.009, 3, 12), stunRingMatA);
  stunRingA.rotation.x = Math.PI * 0.5;
  stunRingA.castShadow = false;
  stunRingA.receiveShadow = false;
  stunFxGroup.add(stunRingA);

  const stunRingB = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.008, 3, 10), stunRingMatB);
  stunRingB.rotation.set(Math.PI * 0.38, 0.3, 0);
  stunRingB.castShadow = false;
  stunRingB.receiveShadow = false;
  stunFxGroup.add(stunRingB);

  const stunArcA = new THREE.LineSegments(
    createJaggedArcGeometry(0.29, 0.13, 12, Math.PI * 1.65, 0.2),
    stunArcMatA
  );
  stunArcA.castShadow = false;
  stunArcA.receiveShadow = false;
  stunFxGroup.add(stunArcA);

  const stunArcB = new THREE.LineSegments(
    createJaggedArcGeometry(0.275, 0.14, 10, Math.PI * 1.5, 2.3),
    stunArcMatB
  );
  stunArcB.castShadow = false;
  stunArcB.receiveShadow = false;
  stunFxGroup.add(stunArcB);

  const animator = createRunnerAnimator(rig, { allowDance: false, allowSmug: false });

  group.userData.state = {
    anim: 'idle',
    animTime: 0,
    speed: 0,
    vy: 0,
    stunned: false,
    footOffsetL: 0,
    footOffsetR: 0,
    groundSlope: 0,
  };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const isStunned = !!(s.stunned || s.anim === 'stun');

    animator.update(
      time,
      s.anim || 'idle',
      s.animTime || 0,
      s.speed || 0,
      desyncState.sinceSnap ?? Infinity,
      s.footOffsetL || 0,
      s.footOffsetR || 0,
      s.groundSlope || 0,
      s.vy || 0,
      !!s.stunned
    );

    const cfg = desyncState.playerGlitchCfg || DEFAULT_PLAYER_GLITCH;
    const desync = desyncState.desync || 0;
    const rawGlitch = desyncState.rawGlitch ?? desyncState.glitch ?? 0;
    const baseGlitch = cfg.enabled
      ? Math.min(2.0, (cfg.baseline + desync * cfg.desyncScale + rawGlitch * cfg.flashScale) * cfg.intensity)
      : 0;
    const playerGlitch = isStunned
      ? Math.min(2.0, Math.max(1.45, baseGlitch + 0.9))
      : baseGlitch;

    glitchUniforms.uTime.value = time;
    glitchUniforms.uPlayerGlitch.value = playerGlitch;
    glitchUniforms.uSliceJitter.value = isStunned ? Math.max(cfg.sliceJitter, 1.35) : cfg.sliceJitter;
    glitchUniforms.uScanBars.value = isStunned ? Math.max(cfg.scanBars, 1.45) : cfg.scanBars;

    if (isStunned) {
      const stunFlip = Math.sin(time * 46.0) >= 0;
      stunFlashCol.copy(stunFlip ? amberCol : magentaCol);
      stunAltCol.copy(stunFlip ? magentaCol : amberCol);
      glitchUniforms.uGlitchColor.value.copy(stunFlashCol);

      const jitScale = Math.max(0.8, cfg.limbJitter);
      const k = Math.min(0.055, playerGlitch * jitScale * 0.024);
      rig.headGroup.position.x += Math.sin(time * 109.0) * k;
      rig.headGroup.position.y += Math.cos(time * 89.0) * k * 0.4;
      rig.torso.position.x += Math.cos(time * 119.0) * k * 0.8;
      rig.torso.position.z += Math.sin(time * 103.0) * k * 0.5;
      rig.armL.position.z += Math.sin(time * 137.0) * k;
      rig.armR.position.z += Math.cos(time * 143.0) * k;

      const pulse = 0.55 + 0.45 * Math.abs(Math.sin(time * 58.0));
      accent.color.copy(stunFlashCol);
      accent.emissive.copy(stunFlashCol);
      accent.emissiveIntensity = 2.4 + 1.4 * pulse;
      edgeMat.color.copy(stunAltCol);
      edgeMat.opacity = 0.75 + 0.25 * Math.abs(Math.cos(time * 62.0));

      stunFxGroup.visible = true;
      const snapStep = Math.floor(time * 26.0);
      const rScaleA = 0.94 + 0.16 * Math.abs(Math.sin(time * 34.0));
      const rScaleB = 0.92 + 0.18 * Math.abs(Math.cos(time * 41.0));
      stunRingA.rotation.set(Math.PI * 0.5 + Math.sin(time * 19.0) * 0.28, Math.cos(time * 15.0) * 0.35, time * 11.0);
      stunRingA.scale.set(rScaleA, rScaleA, 1);
      stunRingB.rotation.set(Math.PI * 0.36 + Math.cos(time * 23.0) * 0.35, -time * 13.0, Math.sin(time * 17.0) * 0.3);
      stunRingB.scale.set(rScaleB, rScaleB, 1);

      stunArcA.rotation.set(Math.sin(snapStep * 3.7) * 0.42, snapStep * 1.9 + time * 9.0, Math.cos(snapStep * 2.3) * 0.35);
      stunArcA.scale.setScalar(0.95 + 0.1 * ((snapStep % 3) * 0.5));
      stunArcB.rotation.set(Math.cos(snapStep * 4.1) * 0.45, -snapStep * 2.4 - time * 11.0, Math.sin(snapStep * 2.9) * 0.38);
      stunArcB.scale.setScalar(0.94 + 0.11 * (((snapStep + 1) % 3) * 0.5));

      stunRingMatA.color.copy(stunFlashCol);
      stunRingMatB.color.copy(stunAltCol);
      stunArcMatA.color.copy(stunAltCol);
      stunArcMatB.color.copy(stunFlashCol);
      stunRingMatA.opacity = 0.45 + 0.5 * Math.abs(Math.sin(time * 52.0));
      stunRingMatB.opacity = 0.45 + 0.5 * Math.abs(Math.cos(time * 48.0));
      stunArcMatA.opacity = (snapStep % 4 === 0) ? 0.35 : 0.95;
      stunArcMatB.opacity = ((snapStep + 2) % 4 === 0) ? 0.35 : 0.95;
    } else {
      stunFxGroup.visible = false;

      const baseColorHex = desyncState.color ?? PALETTE.clientCyan;
      glitchCol.setHex(baseColorHex);
      const magentaMix = desyncState.corrupt
        ? 0.85
        : Math.min(0.65, playerGlitch * 0.3 * (Math.sin(time * 37.0) > 0.25 ? 1 : 0));
      glitchCol.lerp(magentaCol, magentaMix);
      glitchUniforms.uGlitchColor.value.copy(glitchCol);

      if (playerGlitch > 0.001 && cfg.limbJitter > 0) {
        const burst = Math.sin(time * 31.0) > 0.2 || playerGlitch > 0.65 ? 1 : 0;
        if (burst) {
          const k = Math.min(0.045, playerGlitch * cfg.limbJitter * 0.014);
          rig.headGroup.position.x += Math.sin(time * 97.0) * k;
          rig.torso.position.x += Math.cos(time * 113.0) * k * 0.7;
          rig.armL.position.z += Math.sin(time * 131.0) * k;
          rig.armR.position.z += Math.cos(time * 139.0) * k;
        }
      }

      accent.color.copy(whiteCol);
      accent.emissive.copy(cyanCol);
      const flickerAmt = playerGlitch * cfg.flicker;
      const flicker = 1.0 - Math.min(0.75, 0.22 * flickerAmt) * (Math.sin(time * 47.0) > 0.3 ? 1.0 : 0.0);
      accent.emissiveIntensity = (1.65 + 0.35 * Math.sin(time * 4.5) + desync * 0.9) * flicker;
      edgeMat.opacity = Math.min(1.0, 0.42 + flickerAmt * 0.22 * (Math.sin(time * 53.0) > 0.0 ? 1.0 : 0.2));
      edgeMat.color.copy(cyanCol).lerp(magentaCol, Math.min(0.8, flickerAmt * 0.25 * (Math.sin(time * 41.0) > 0.5 ? 1 : 0)));
    }
  };

  return group;
}
