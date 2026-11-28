// Per-frame visual updates: player/echo meshes, tether, doors, lasers, phase platforms, glitch, camera.
import * as THREE from 'three';
import { S } from './state.js';
import { lerp, lerpAngle } from './util.js';
import { sample, echoCorrupt } from './echo.js';
import { scene, camera, glitchPass, player, ghost, ghostMat, ghostWire, ghostRingMat,
  tetherGeo, tetherMat, TETHER_N, RED } from './scene.js';
import { getDesyncColor, effectiveDelay, isSpatialActive } from './desync.js';

const ray = new THREE.Raycaster();
const tmpV = new THREE.Vector3(), back = new THREE.Vector3(), modeCol = new THREE.Color();

// Other modules can take over the camera (e.g. death replays) by setting this to a function(camera).
export const cameraOverride = { fn: null };

export function updateVisuals(dt, t) {
  const L = S.L; if (!L) return;
  const { pos, vel, echo } = S;

  // player (stutters between old/new position right after a snap)
  if (t < S.stutterUntil && Math.random() < 0.5) player.position.copy(S.stutterFrom);
  else player.position.copy(pos);
  if (Math.hypot(vel.x, vel.z) > 0.5) player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(vel.x, vel.z), 1 - Math.exp(-15 * dt));
  player.visible = !(t < S.stutterUntil && Math.random() < 0.25);

  // echo (turns red and glitches harder when corrupted)
  const corrupt = echoCorrupt();
  ghost.position.set(echo.x, echo.y, echo.z);
  if (Math.random() < (corrupt ? 0.4 : 0.05)) ghost.position.x += (Math.random() - 0.5) * (corrupt ? 0.6 : 0.25);
  if (Math.hypot(echo.vx, echo.vz) > 0.5) ghost.rotation.y = Math.atan2(echo.vx, echo.vz);
  const near = Math.hypot(echo.x - pos.x, echo.y - pos.y, echo.z - pos.z) < 0.4;
  const col = corrupt ? RED : modeCol.setHex(getDesyncColor());
  ghostMat.color.copy(col); ghostWire.color.copy(col); ghostRingMat.color.copy(col); tetherMat.color.copy(col);
  ghostMat.opacity = (near ? 0.08 : 0.28) + Math.random() * 0.12;
  ghostWire.opacity = near ? 0.05 : 0.22;

  // tether
  const arr = tetherGeo.attributes.position.array;
  const directTether = S.ds.frozen || isSpatialActive() || S.ds.gridSize > 0;
  const t0 = Math.max(S.history[0].t, S.simTime - effectiveDelay());
  for (let i = 0; i < TETHER_N; i++) {
    const k = i / (TETHER_N - 1);
    if (directTether) {
      arr[i * 3] = lerp(echo.x, pos.x, k); arr[i * 3 + 1] = lerp(echo.y, pos.y, k) + 0.9; arr[i * 3 + 2] = lerp(echo.z, pos.z, k);
    } else {
      const s = sample(lerp(t0, S.simTime, k));
      arr[i * 3] = s.x; arr[i * 3 + 1] = s.y + 0.9; arr[i * 3 + 2] = s.z;
    }
  }
  tetherGeo.attributes.position.needsUpdate = true;

  // doors
  for (const d of S.doors) {
    d.amount += ((d.open ? 1 : 0) - d.amount) * (1 - Math.exp(-18 * dt));
    const s = Math.max(0.03, 1 - d.amount);
    d.mesh.scale.y = s; d.mesh.position.y = d.top - d.h * s / 2;
    const remaining = d.openUntil - S.simTime;
    if (d.open) d.mat.emissive.setHex(remaining < 0.5 && Math.floor(t * 16) % 2 ? 0xff3e6c : 0x3eff9b);
    else d.mat.emissive.setHex(0xff3e6c);
  }
  for (const b of [...S.buttons, ...S.echoButtons]) {
    b.mat.emissiveIntensity = b.down ? 2.5 : 0.6 + 0.3 * Math.sin(t * 4);
    b.mesh.position.y = b.y + (b.down ? 0.04 : 0.1);
  }
  for (const l of S.lasers) {
    const flick = l.warn ? (Math.floor(t * 20) % 2 ? 0.2 : 0.02) : 0;
    l.mat.opacity = l.active ? 0.35 + Math.random() * 0.15 : 0.02 + flick;
    l.beamMat.visible = l.active || (l.warn && Math.floor(t * 20) % 2 === 0);
  }
  for (const p of S.phases) {
    p.mat.opacity += ((p.solid ? 0.75 : 0.12) - p.mat.opacity) * (1 - Math.exp(-20 * dt));
    p.mat.emissiveIntensity = p.solid ? 1.2 : 0.3;
    p.lineMat.opacity = p.solid ? 0.9 : 0.35 + 0.2 * Math.sin(t * 6);
    p.smat.opacity = p.solid ? 0.3 : 0.08;
  }
  if (S.exitMesh) S.exitMesh.rotation.y += dt * 1.5;

  // afterimages
  S.afterimages = S.afterimages.filter(m => {
    m.userData.life -= dt; m.material.opacity = Math.max(0, m.userData.life) * 0.8;
    m.position.x += (Math.random() - 0.5) * 0.05;
    if (m.userData.life <= 0) { scene.remove(m); m.material.dispose(); return false; }
    return true;
  });

  // glitch (the more desynced you are, the glitchier everything gets)
  S.glitch = Math.max(0, S.glitch - dt * 2.2);
  if (Math.random() < 0.004 + S.desync * 0.03) S.spike = 0.3 + Math.random() * (0.3 + S.desync * 0.5);
  S.spike *= Math.exp(-12 * dt);
  glitchPass.uniforms.amount.value = Math.min(1.3, S.glitch + S.spike + 0.03 + S.desync * 0.12 + (corrupt ? 0.15 : 0));
  glitchPass.uniforms.time.value = t;
  S.shake *= Math.exp(-8 * dt);

  updateCamera();
}

function updateCamera() {
  if (cameraOverride.fn) { cameraOverride.fn(camera); return; }
  const { pos } = S;
  const target = tmpV.set(pos.x, pos.y + 1.6, pos.z);
  const cp = Math.cos(S.pitch);
  back.set(Math.sin(S.yaw) * cp, Math.sin(S.pitch), Math.cos(S.yaw) * cp);
  let dist = 6.5;
  ray.set(target, back); ray.far = dist;
  const blockers = S.staticBlockers.concat(S.doors.filter(d => !d.open).map(d => d.mesh));
  const hit = ray.intersectObjects(blockers, false)[0];
  if (hit) dist = Math.max(0.8, hit.distance - 0.3);
  camera.position.copy(target).addScaledVector(back, dist);
  if (S.shake > 0.001) camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(S.shake));
  camera.lookAt(target);
  camera.fov = 70 + S.glitch * 14; camera.updateProjectionMatrix();
  // guide beams would fill the screen if the camera sits right next to one
  for (const b of S.beams) b.visible = Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z) > 3;
}
