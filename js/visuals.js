// Per-frame visual updates: player/echo meshes, tether, doors, lasers, phase platforms, glitch, camera.
import * as THREE from 'three';
import { S } from './state.js';
import { lerp, lerpAngle } from './util.js';
import { sample, echoCorrupt } from './echo.js';
import { scene, camera, glitchPass, player, ghost, ghostRingMat,
  tether, tetherGeo, tetherMat, TETHER_N, RED } from './scene.js';
import { echoArt, particlesArt, backdropArt } from './characters.js';
import { removeArt } from './art.js';
import { getDesyncColor, effectiveDelay, isSpatialActive, hasActiveGhost } from './desync.js';
import { glitchConfig } from './glitchConfig.js';
import { isThinWall } from './physics.js';
import { UNDERCLOCK_STEP } from './config.js';

const camRay = new THREE.Ray();
const tmpV = new THREE.Vector3(), back = new THREE.Vector3(), hitV = new THREE.Vector3(), modeCol = new THREE.Color();

// Other modules can take over the camera (e.g. death replays) by setting this to a function(camera).
export const cameraOverride = { fn: null };

export function updateVisuals(dt, t) {
  const L = S.L; if (!L) return;
  const { pos, vel, echo } = S;
  const underclock = Boolean(S.ds.underclockThinWall);

  // player (during framerate desync the physics itself only ticks at 4 Hz, so the body jumps from tick to tick)
  if (underclock) {
    player.position.copy(pos);
    if (S.grounded) player.position.y += S.groundBumpY;
    player.visible = true;
  } else {
    if (t < S.stutterUntil && Math.random() < 0.5) player.position.copy(S.stutterFrom);
    else player.position.copy(pos);
    if (S.grounded) player.position.y += S.groundBumpY;
    player.visible = !(t < S.stutterUntil && Math.random() < 0.25);
  }
  if (Math.hypot(vel.x, vel.z) > 0.5) player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(vel.x, vel.z), 1 - Math.exp(-15 * dt));
  particlesArt.position.copy(pos);
  if (S.skyArt) {
    S.skyArt.position.set(pos.x, 0, pos.z);
    backdropArt.visible = false;
    particlesArt.visible = Boolean(L.theme === 'winter');
  } else {
    backdropArt.visible = true;
    backdropArt.position.set(pos.x, 0, pos.z);
    particlesArt.visible = true;
  }

  // echo (hidden in main levels until a desync ghost is set; smooth full-frame client ghost during framerate desync)
  const corrupt = echoCorrupt();
  const showGhost = hasActiveGhost();
  ghost.visible = showGhost;
  tether.visible = showGhost;
  if (underclock) {
    // client-side prediction: where your body "should" be between ticks (smooth, ignores collision)
    ghost.position.set(pos.x + vel.x * S.acc, pos.y + (S.grounded ? S.groundBumpY : vel.y * S.acc), pos.z + vel.z * S.acc);
    if (Math.hypot(vel.x, vel.z) > 0.5) ghost.rotation.y = lerpAngle(ghost.rotation.y, Math.atan2(vel.x, vel.z), 1 - Math.exp(-15 * dt));
  } else if (showGhost) {
    ghost.position.set(echo.x, echo.y + S.echoBumpY, echo.z);
    if (Math.random() < (corrupt ? 0.4 : 0.05)) ghost.position.x += (Math.random() - 0.5) * (corrupt ? 0.6 : 0.25);
    if (Math.hypot(echo.vx, echo.vz) > 0.5) ghost.rotation.y = Math.atan2(echo.vx, echo.vz);
  }
  const near = Math.hypot(echo.x - pos.x, echo.y - pos.y, echo.z - pos.z) < 0.4;
  const col = corrupt ? RED : modeCol.setHex(getDesyncColor());
  ghostRingMat.color.copy(col); tetherMat.color.copy(col);
  echoArt.userData.state.opacity = underclock ? 0.85 : (near ? 0.25 : 1);

  // tether
  if (showGhost) {
    const arr = tetherGeo.attributes.position.array;
    const directTether = underclock || S.ds.frozen || isSpatialActive() || S.ds.gridSize > 0;
    const t0 = Math.max(S.history[0].t, S.simTime - effectiveDelay());
    for (let i = 0; i < TETHER_N; i++) {
      const k = i / (TETHER_N - 1);
      if (underclock) {
        arr[i * 3] = lerp(pos.x, ghost.position.x, k);
        arr[i * 3 + 1] = lerp(pos.y, ghost.position.y, k) + 0.9;
        arr[i * 3 + 2] = lerp(pos.z, ghost.position.z, k);
      } else if (directTether) {
        arr[i * 3] = lerp(echo.x, pos.x, k); arr[i * 3 + 1] = lerp(echo.y, pos.y, k) + 0.9; arr[i * 3 + 2] = lerp(echo.z, pos.z, k);
      } else {
        const s = sample(lerp(t0, S.simTime, k));
        arr[i * 3] = s.x; arr[i * 3 + 1] = s.y + 0.9; arr[i * 3 + 2] = s.z;
      }
    }
    tetherGeo.attributes.position.needsUpdate = true;
  }

  // per-instance state for art assets (art/CONTRACT.md §6); the assets animate themselves in update()
  for (const d of S.doors) {
    d.amount += ((d.open ? 1 : 0) - d.amount) * (1 - Math.exp(-18 * dt));
    d.art.userData.state.open = d.amount;
    d.art.userData.state.closingSoon = d.open && d.openUntil - S.simTime < 0.5;
  }
  for (const lf of S.lifts) {
    lf.group.position.y = lf.curOffset;
    if (lf.carriesExit) {
      if (S.exitMesh) S.exitMesh.position.y = lf.baseExitY + lf.curOffset;
      if (S.exitLight) S.exitLight.position.y = lf.baseExitY + lf.curOffset + 1.3;
      if (lf.exitSign) lf.exitSign.position.y = lf.baseExitY + lf.curOffset + 3.1;
    }
  }
  for (const b of S.buttons) b.art.userData.state.pressed = b.down;
  for (const b of S.echoButtons) b.art.userData.state.pressed = b.down;
  for (const l of S.lasers) { l.art.userData.state.active = l.active; l.art.userData.state.warn = l.warn; }
  for (const p of S.phases) {
    p.art.userData.state.solid = p.solid;
    p.lineMat.opacity = p.solid ? 0.9 : 0.35 + 0.2 * Math.sin(t * 6);
    p.smat.opacity = p.solid ? 0.3 : 0.08;
  }

  // afterimages
  S.afterimages = S.afterimages.filter(a => {
    a.life -= dt;
    if (a.life <= 0) { removeArt(a.art); return false; }
    if (a.kind === 'burst') a.art.userData.state.age = a.max - a.life;
    else { a.art.userData.state.life = a.life / a.max; a.art.position.x += (Math.random() - 0.5) * 0.05; }
    return true;
  });

  // glitch (parameterized via glitchConfig: screen flashes, optional ambient/spikes, and shader sub-effects)
  const sf = glitchConfig.screenFlash;
  const sa = glitchConfig.screenAmbient;
  const ss = glitchConfig.screenShader;
  S.glitch = Math.max(0, S.glitch - dt * sf.decayRate);
  if (sa.enabled && sa.spikesEnabled) {
    if (Math.random() < (0.004 + S.desync * 0.03) * sa.spikeRate) {
      S.spike = (0.3 + Math.random() * (0.3 + S.desync * 0.5)) * sa.spikeIntensity;
    }
  }
  S.spike *= Math.exp(-12 * dt);
  const flashAmt = sf.enabled ? S.glitch * sf.intensity : 0;
  const ambientAmt = sa.enabled
    ? (S.spike + sa.baseline + S.desync * sa.desyncScale + (corrupt ? sa.corruptBoost : 0)) * sa.intensity
    : 0;
  const desyncActive = S.ds.temporalActive || S.ds.spatialStage > 0 || S.ds.underclockThinWall || S.ds.frozen || S.ds.mode === 'invincible' || S.ds.mode === 'spatial';
  const modeEdge = desyncActive ? 0.42 : 0;
  glitchPass.uniforms.amount.value = Math.min(1.5, Math.max(flashAmt + ambientAmt, modeEdge));
  if (glitchPass.uniforms.uDesyncColor) glitchPass.uniforms.uDesyncColor.value.copy(col);
  glitchPass.uniforms.time.value = t;
  glitchPass.uniforms.uSliceAmount.value = ss.sliceTearEnabled ? ss.sliceTearIntensity : 0;
  glitchPass.uniforms.uSliceBands.value = ss.sliceBands;
  glitchPass.uniforms.uRgbAmount.value = ss.rgbSplitEnabled ? ss.rgbSplitIntensity : 0;
  glitchPass.uniforms.uRgbBase.value = ss.rgbSplitEnabled ? ss.rgbSplitBase : 0;
  glitchPass.uniforms.uNoiseAmount.value = ss.noiseEnabled ? ss.noiseIntensity : 0;
  glitchPass.uniforms.uScanlineAmount.value = ss.scanlinesEnabled ? ss.scanlinesIntensity : 0;
  glitchPass.uniforms.uTintAmount.value = ss.tintEnabled ? ss.tintIntensity : 0;
  S.shake *= Math.exp(-8 * dt);

  updateCamera();
}

function updateCamera() {
  if (cameraOverride.fn) { cameraOverride.fn(camera); return; }
  const { pos } = S;
  const target = tmpV.set(pos.x, pos.y + 1.6, pos.z);
  if (S.ds.underclockThinWall) {
    // the body ticks at 4 Hz; glide the camera between the last two ticks so the screen itself doesn't stutter
    const a = Math.min(1, S.acc / UNDERCLOCK_STEP), p0 = S.underclockSnapPos;
    target.set(lerp(p0.x, pos.x, a), lerp(p0.y, pos.y, a) + 1.6, lerp(p0.z, pos.z, a));
  }
  const cp = Math.cos(S.pitch);
  back.set(Math.sin(S.yaw) * cp, Math.sin(S.pitch), Math.cos(S.yaw) * cp);
  // pull the camera in front of walls: test against the collision boxes (art may be any shape)
  let dist = 6.5;
  camRay.set(target, back);
  for (const s of S.solids) {
    if (s.oct || s.noCamera || (s.door && s.door.open) || (s.phase && !s.phase.solid) || (S.ds.underclockThinWall && isThinWall(s))) continue;
    if (camRay.intersectBox(s, hitV)) dist = Math.min(dist, Math.max(0.8, hitV.distanceTo(target) - 0.3));
  }
  camera.position.copy(target).addScaledVector(back, dist);
  const shakeScale = glitchConfig.camera.shakeEnabled ? glitchConfig.camera.shakeIntensity : 0;
  if (S.shake > 0.001 && shakeScale > 0) {
    camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(S.shake * shakeScale));
  }
  camera.lookAt(target);
  const fovPunch = glitchConfig.camera.fovPunchEnabled ? S.glitch * 14 * glitchConfig.camera.fovPunchIntensity : 0;
  camera.fov = 70 + fovPunch; camera.updateProjectionMatrix();
  // guide beams would fill the screen if the camera sits right next to one
  for (const b of S.beams) b.visible = Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z) > 3;
}
