// Stage 4 Boss Encounter ("Sync Core") for levels with a `boss` block.
import * as THREE from 'three';
import { S } from '../state.js';
import { on } from '../events.js';
import { addArt, removeArt } from '../art.js';
import { fail } from '../game.js';
import { banner } from '../hud.js';
import { isInvincible } from '../desync.js';
import { sfxSnap, sfxButton } from '../audio.js';
import { overlapsAt } from '../physics.js';
import { createAsset as createEchoPad } from '../../art/assets/echo_pad.js';
import { createAsset as createBeacon } from '../../art/assets/beacon.js';
import { createAsset as createLaser } from '../../art/assets/laser.js';
import { createAsset as createSlam } from '../../art/assets/slam_impact.js';
import { createAsset as createUplink } from '../../art/assets/uplink_beam.js';

let cfg = null;
let engaged = false;
let hp = 0;
let activePadIdx = 0;
let charge = 0;
let coreGroup = null;
let ringA = null;
let ringB = null;
let coreMat = null;
let pads = [];
let sweepArt = null;
let sweepZ = 0;
let sweepActive = false;
let sweepCooldown = 2.0;
let slam = null;
let slamCooldown = 2.6;
let beams = [];
let coreFlash = 0;

function cleanup() {
  if (sweepArt) { removeArt(sweepArt); sweepArt = null; }
  if (slam) { removeArt(slam.art); slam = null; }
  for (const b of beams) removeArt(b.art);
  beams = [];
  for (const p of pads) { removeArt(p.art); removeArt(p.beacon); }
  pads = [];
  if (coreGroup && coreGroup.parent) coreGroup.parent.remove(coreGroup);
  coreGroup = null; ringA = null; ringB = null; coreMat = null;
  cfg = null; engaged = false; hp = 0; activePadIdx = 0; charge = 0;
  sweepActive = false; coreFlash = 0;
}

on('levelUnload', cleanup);

on('levelStart', ({ level }) => {
  cleanup();
  if (!level.boss) return;
  cfg = level.boss;
  hp = cfg.pads.length;
  activePadIdx = 0;
  charge = 0;
  engaged = false;
  sweepCooldown = 1.6;
  slamCooldown = 2.4;

  if (S.exitMesh) S.exitMesh.visible = false;
  if (S.exitLight) S.exitLight.visible = false;
  S.exitLocked = true;

  // Build Sync Core boss visual inside levelGroup
  coreGroup = new THREE.Group();
  coreGroup.position.set(...cfg.pos);
  coreMat = new THREE.MeshStandardMaterial({
    color: 0x160814,
    emissive: 0xff0055,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.7,
    flatShading: true,
  });
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(1.55, 0), coreMat);
  coreGroup.add(body);

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff0055, wireframe: true, transparent: true, opacity: 0.8 });
  ringA = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.12, 6, 16), ringMat);
  ringB = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.08, 6, 16), ringMat);
  coreGroup.add(ringA, ringB);
  S.levelGroup.add(coreGroup);

  for (let i = 0; i < cfg.pads.length; i++) {
    const [x, y, z] = cfg.pads[i];
    const art = addArt(createEchoPad());
    art.position.set(x, y, z);
    const beacon = addArt(createBeacon({ color: 'cyan' }));
    beacon.position.set(x, y, z);
    beacon.visible = i === 0;
    S.beams.push(beacon);
    pads.push({ x, y, z, art, beacon });
  }

  sweepArt = addArt(createLaser({ width: 28, height: 1.1, depth: 0.4 }));
  sweepArt.visible = false;
  sweepArt.userData.state = { active: false, warn: false, moving: true };
});

function fireUplink(pad) {
  const start = new THREE.Vector3(pad.x, pad.y + 0.6, pad.z);
  const end = new THREE.Vector3(...cfg.pos);
  const dist = start.distanceTo(end);
  const mid = start.clone().lerp(end, 0.5);
  const art = addArt(createUplink({ depth: dist }));
  art.position.copy(mid);
  art.lookAt(end);
  art.userData.state.t = 0;
  beams.push({ art, t: 0 });
}

on('step', () => {
  if (!cfg || S.state !== 'play' || hp <= 0) return;
  const dt = S.ds.underclockThinWall ? 1 / 12 : 1 / 120;

  if (!engaged && S.pos.z >= cfg.arenaZ) {
    engaged = true;
    banner('SYNC CORE ENGAGED · [4] I-FRAMES', 1400);
  }
  if (!engaged) return;

  // 1. Sweeping laser wall
  if (!sweepActive) {
    sweepCooldown -= dt;
    if (sweepCooldown <= 0) {
      sweepActive = true;
      sweepZ = cfg.sweepStartZ;
      sweepArt.visible = true;
      sweepArt.position.set(0, cfg.floorY + 0.55, sweepZ);
      sweepArt.userData.state.active = true;
      sweepArt.userData.state.moving = true;
    }
  } else {
    sweepZ -= 10.5 * dt;
    sweepArt.position.set(0, cfg.floorY + 0.55, sweepZ);
    const box = {
      min: { x: -14, y: cfg.floorY, z: sweepZ - 0.2 },
      max: { x: 14, y: cfg.floorY + 1.1, z: sweepZ + 0.2 },
    };
    if (overlapsAt(S.pos.x, S.pos.y, S.pos.z, box) && !isInvincible()) {
      fail('LASERED');
      return;
    }
    if (sweepZ <= cfg.sweepEndZ) {
      sweepActive = false;
      sweepArt.visible = false;
      sweepArt.userData.state.active = false;
      sweepCooldown = 2.8;
    }
  }

  // 2. Telegraphed slam impact
  if (!slam) {
    slamCooldown -= dt;
    if (slamCooldown <= 0) {
      const sx = Math.max(-11, Math.min(11, S.pos.x));
      const sz = Math.max(cfg.arenaZ + 2, Math.min(cfg.sweepStartZ - 2, S.pos.z));
      const art = addArt(createSlam({ width: 4.5, height: 6, depth: 4.5 }));
      art.position.set(sx, cfg.floorY, sz);
      slam = { x: sx, y: cfg.floorY, z: sz, phase: 'warn', t: 0, art };
    }
  } else {
    slam.t += dt;
    if (slam.phase === 'warn' && slam.t >= 1.2) {
      slam.phase = 'impact';
      slam.t = 0;
    } else if (slam.phase === 'impact') {
      const dist = Math.hypot(S.pos.x - slam.x, S.pos.z - slam.z);
      if (dist < 2.15 && Math.abs(S.pos.y - slam.y) < 3.5 && !isInvincible()) {
        fail('CRUSHED');
        return;
      }
      if (slam.t >= 0.25) { slam.phase = 'fade'; slam.t = 0; }
    } else if (slam.phase === 'fade' && slam.t >= 0.3) {
      removeArt(slam.art);
      slam = null;
      slamCooldown = 2.6;
    }
    if (slam) {
      slam.art.userData.state.phase = slam.phase;
      slam.art.userData.state.t = slam.t;
    }
  }

  // 3. Active cyan Uplink Pad (player or echo charges it)
  const pad = pads[activePadIdx];
  if (pad) {
    const pHit = Math.hypot(S.pos.x - pad.x, S.pos.z - pad.z) < 1.25 && Math.abs(S.pos.y - pad.y) < 1.2;
    const eHit = Math.hypot(S.echo.x - pad.x, S.echo.z - pad.z) < 1.25 && Math.abs(S.echo.y - pad.y) < 1.2;
    const onPad = pHit || eHit;
    pad.art.userData.state.pressed = onPad;
    if (onPad) {
      if (charge === 0) sfxButton();
      charge += dt;
      if (charge >= 0.4) {
        charge = 0;
        fireUplink(pad);
        pad.beacon.visible = false;
        hp--;
        coreFlash = 0.5;
        sfxSnap();
        S.glitch = 0.85;
        if (hp > 0) {
          activePadIdx = (activePadIdx + 1) % pads.length;
          pads[activePadIdx].beacon.visible = true;
          banner(`UPLINK HIT! (${hp} LEFT)`, 1000);
        } else {
          // Defeated!
          if (sweepArt) { sweepArt.visible = false; sweepActive = false; }
          if (slam) { removeArt(slam.art); slam = null; }
          if (coreGroup && coreGroup.parent) coreGroup.parent.remove(coreGroup);
          coreGroup = null;
          if (S.exitMesh) S.exitMesh.visible = true;
          if (S.exitLight) S.exitLight.visible = true;
          S.exitLocked = false;
          banner('CORE PURGED · EXIT OPEN', 1600);
        }
      }
    } else {
      charge = Math.max(0, charge - dt * 0.5);
    }
  }
});

export function tick(dt, t) {
  if (!cfg) return;
  if (coreGroup) {
    coreGroup.position.y = cfg.pos[1] + Math.sin(t * 2.4) * 0.35;
    if (ringA) { ringA.rotation.x = t * 1.1; ringA.rotation.y = t * 0.7; }
    if (ringB) { ringB.rotation.y = -t * 1.3; ringB.rotation.z = t * 0.9; }
    if (coreFlash > 0) {
      coreFlash = Math.max(0, coreFlash - dt);
      coreMat.emissive.setHex(0x00ff88);
      coreMat.emissiveIntensity = 3.2;
    } else if (coreMat) {
      coreMat.emissive.setHex(0xff0055);
      coreMat.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 4);
    }
  }
  beams = beams.filter(b => {
    b.t += dt;
    if (b.t >= 0.6) { removeArt(b.art); return false; }
    b.art.userData.state.t = b.t;
    return true;
  });
}
