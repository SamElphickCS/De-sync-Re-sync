// Portal-entry win animation: activates the exit ring, guides player + echo into the portal,
// pulls the camera through with a FOV warp, and cross-fades a mint flash into the next level.
import * as THREE from 'three';
import { S } from '../state.js';
import { on } from '../events.js';
import { lerp, lerpAngle } from '../util.js';
import { cameraOverride } from '../visuals.js';
import { camera, player, ghost, tetherGeo, TETHER_N } from '../scene.js';
import { echoArt } from '../characters.js';
import { overridePlayerAnim, overrideEchoAnim } from '../anim.js';

const FADE_DUR = 0.45;
const FLASH_GRADIENT = 'radial-gradient(circle, rgba(210,255,235,0.98) 0%, rgba(0,255,136,0.88) 45%, rgba(11,14,20,0.96) 100%)';

const smoothstep = x => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

let flash = null;
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `#portalFlash { position:fixed; inset:0; pointer-events:none; opacity:0; }`;
  document.head.appendChild(style);
  flash = document.createElement('div');
  flash.id = 'portalFlash';
  const hud = document.getElementById('hud');
  if (hud && hud.parentNode) hud.parentNode.insertBefore(flash, hud);
  else document.body.appendChild(flash);
}

let seq = null;
let fadeOut = 0;
let pendingFade = false;

const camAlignPos = new THREE.Vector3();
const camEndPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const camLookEnd = new THREE.Vector3();

function cleanup() {
  seq = null;
  cameraOverride.fn = null;
  player.scale.set(1, 1, 1);
  player.visible = true;
  ghost.scale.set(1, 1, 1);
  ghost.visible = true;
  camera.fov = 70;
  camera.updateProjectionMatrix();
}

function applyCamera(cam, s) {
  const t = s.t, ex = s.exit, dir = s.enterDir, portalY = ex.y + 1.34;
  const align = smoothstep(Math.min(1, t / 0.50));
  const dive = t > 0.50 ? Math.min(1, (t - 0.50) / 0.65) : 0;
  const diveE = dive * dive;

  camAlignPos.set(ex.x, ex.y + 1.85, ex.z - 4.2 * dir);
  camEndPos.set(ex.x, portalY, ex.z + 1.8 * dir);

  if (t <= 0.50) cam.position.lerpVectors(s.camStart, camAlignPos, align);
  else cam.position.lerpVectors(camAlignPos, camEndPos, diveE);

  if (S.shake > 0.001) {
    cam.position.x += (Math.random() - 0.5) * S.shake;
    cam.position.y += (Math.random() - 0.5) * S.shake;
    cam.position.z += (Math.random() - 0.5) * S.shake;
  }

  camLookEnd.set(ex.x, portalY, ex.z + 6.0 * dir);
  camLook.lerpVectors(s.lookStart, camLookEnd, smoothstep(Math.min(1, t / 0.55)));
  cam.lookAt(camLook);

  cam.fov = lerp(s.camStartFov, 70, align) + 38 * diveE;
  cam.updateProjectionMatrix();
}

on('win', () => {
  if (S.exitMesh?.visible === false) return;
  if (S.exitMesh?.userData?.state) S.exitMesh.userData.state.activated = true;
  fadeOut = 0;
  pendingFade = false;
  if (flash) flash.style.opacity = 0;

  const enterDir = S.pos.z <= S.exitPos.z + 0.15 ? 1 : -1;
  seq = {
    t: 0,
    dur: 1.3,
    exit: S.exitPos.clone(),
    startPos: S.pos.clone(),
    startRotY: player.rotation.y,
    echoStart: new THREE.Vector3(S.echo.x, S.echo.y, S.echo.z),
    enterDir,
    targetYaw: enterDir > 0 ? 0 : Math.PI,
    camStart: camera.position.clone(),
    camStartFov: camera.fov || 70,
    lookStart: new THREE.Vector3(S.pos.x, S.pos.y + 1.6, S.pos.z),
  };
  cameraOverride.fn = cam => applyCamera(cam, seq);
});

on('levelUnload', () => {
  if (seq) {
    pendingFade = seq.t >= 0.75;
    cleanup();
  }
});

on('levelStart', () => {
  const fromPortal = pendingFade || Boolean(seq && seq.t >= 0.75);
  pendingFade = false;
  cleanup();
  if (fromPortal) {
    fadeOut = FADE_DUR;
    if (flash) {
      flash.style.background = '#0b0e14';
      flash.style.opacity = 1;
    }
  } else {
    fadeOut = 0;
    if (flash) flash.style.opacity = 0;
  }
});

export function tick(dt) {
  if (fadeOut > 0) {
    if (S.state !== 'play') {
      fadeOut = 0;
      if (flash) flash.style.opacity = 0;
    } else {
      fadeOut = Math.max(0, fadeOut - dt);
      const k = fadeOut / FADE_DUR;
      if (flash) flash.style.opacity = k * k;
    }
  }
  if (!seq) return;
  if (S.state !== 'won') {
    cleanup();
    if (flash) flash.style.opacity = 0;
    return;
  }

  seq.t = Math.min(seq.dur, seq.t + dt);
  const t = seq.t, ex = seq.exit, dir = seq.enterDir, portalY = ex.y + 1.34;

  // Player: step into ring, celebrate, then stretch & implode through center
  if (t < 0.45) {
    const p = smoothstep(t / 0.45);
    player.position.set(
      lerp(seq.startPos.x, ex.x, p),
      lerp(seq.startPos.y, ex.y + 0.44, p),
      lerp(seq.startPos.z, ex.z + 0.15 * dir, p)
    );
    player.rotation.y = lerpAngle(seq.startRotY, seq.targetYaw, p);
    player.scale.set(1, 1, 1);
    player.visible = true;
    overridePlayerAnim(t < 0.22 ? 'run' : 'victory');
  } else if (t < 0.78) {
    const w = (t - 0.45) / 0.33;
    const e = w * w;
    const rad = Math.max(0.02, 1 - e);
    const stretch = (1 + 1.6 * Math.sin(w * Math.PI)) * Math.max(0.02, 1 - e * 0.98);
    player.position.set(ex.x, portalY - 0.9 * rad, ex.z + (0.15 + 1.0 * e) * dir);
    player.rotation.y = seq.targetYaw;
    player.scale.set(rad, rad, stretch);
    player.visible = true;
    overridePlayerAnim('victory');
  } else {
    player.visible = false;
  }

  // Echo: sprint into the ring and merge before the portal collapses
  if (t < 0.70) {
    const k = smoothstep(Math.min(1, t / 0.50));
    const ew = t > 0.45 ? (t - 0.45) / 0.25 : 0;
    const ee = ew * ew;
    const eRad = Math.max(0.02, 1 - ee);
    const eStretch = (1 + 1.2 * Math.sin(ew * Math.PI)) * Math.max(0.02, 1 - ee * 0.98);
    ghost.position.set(
      lerp(seq.echoStart.x, ex.x, k),
      lerp(seq.echoStart.y, portalY - 0.9 * eRad, k),
      lerp(seq.echoStart.z, ex.z + 0.6 * dir * ee, k)
    );
    const edx = ex.x - seq.echoStart.x, edz = ex.z - seq.echoStart.z;
    ghost.rotation.y = Math.hypot(edx, edz) > 0.1 ? Math.atan2(edx, edz) : seq.targetYaw;
    ghost.scale.set(eRad, eRad, eStretch);
    ghost.visible = true;
    echoArt.userData.state.opacity = 1;
    overrideEchoAnim(t < 0.35 ? 'sprint' : 'victory');
  } else {
    ghost.visible = false;
  }

  // Tether collapses between echo and player into the portal center
  const arr = tetherGeo.attributes.position.array;
  for (let i = 0; i < TETHER_N; i++) {
    const f = i / (TETHER_N - 1);
    if (t < 0.70) {
      arr[i * 3] = lerp(ghost.position.x, player.position.x, f);
      arr[i * 3 + 1] = lerp(ghost.position.y + 0.9 * ghost.scale.y, player.position.y + 0.9 * player.scale.y, f);
      arr[i * 3 + 2] = lerp(ghost.position.z, player.position.z, f);
    } else {
      arr[i * 3] = ex.x;
      arr[i * 3 + 1] = portalY;
      arr[i * 3 + 2] = ex.z;
    }
  }
  tetherGeo.attributes.position.needsUpdate = true;

  // Exit light flare and glitch peak synced to the 0.72 s portal core flash
  if (S.exitLight) {
    if (t < 0.72) {
      const u = t / 0.72;
      S.exitLight.intensity = lerp(12, 48, u * u);
      S.exitLight.distance = lerp(10, 24, u);
    } else {
      const u = Math.min(1, (t - 0.72) / 0.33);
      S.exitLight.intensity = lerp(48, 0, u);
    }
  }
  S.glitch = Math.max(S.glitch, 0.85 * Math.exp(-Math.pow((t - 0.76) / 0.14, 2)));

  // Screen-space portal flash shifting to void dark for a seamless level cut
  if (flash) {
    if (t < 0.62) {
      flash.style.opacity = 0;
    } else if (t < 0.88) {
      const f = (t - 0.62) / 0.26;
      flash.style.background = FLASH_GRADIENT;
      flash.style.opacity = f * f;
    } else {
      const k = Math.min(1, (t - 0.88) / 0.42);
      const cr = Math.round(lerp(210, 11, k)), cg = Math.round(lerp(255, 14, k)), cb = Math.round(lerp(235, 20, k));
      const mr = Math.round(lerp(0, 11, k)), mg = Math.round(lerp(255, 14, k)), mb = Math.round(lerp(136, 20, k));
      flash.style.background = `radial-gradient(circle, rgba(${cr},${cg},${cb},${lerp(0.98, 1, k).toFixed(3)}) 0%, rgba(${mr},${mg},${mb},${lerp(0.88, 1, k).toFixed(3)}) 45%, rgba(11,14,20,${lerp(0.96, 1, k).toFixed(3)}) 100%)`;
      flash.style.opacity = 1;
    }
  }
}
