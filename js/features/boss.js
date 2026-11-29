// Level 4 ("Kernel Panic") Cyber Cube-Folding Boss Encounter.
// Stages:
//   0) intro        — 3x3 cube island + glowing cyber_sword pickup
//   1) fold_5x5     — perimeter cubes fold 90 deg edge-to-edge into 5x5 -> duel red enemy_bot
//   2) fold_arena   — unfolds into 10m central octagon + elevated 15-25m upper octagon ring + jump pads + 4 button pairs
//   3) boss_fight   — cyber cage ([3] underclock), quadrant purge ([2] spatial), sweeping laser, minion summons, [1] temporal pairs
//   4) finale_lower -> finale_bridge -> boss_down — ring lowers, 16 moat cubes fold to bridge the gap, 1-hit sword finisher!
import * as THREE from 'three';
import { S } from '../state.js';
import { $ } from '../util.js';
import { on, emit } from '../events.js';
import { STEP, HALF_W } from '../config.js';
import { addArt, removeArt } from '../art.js';
import { player, camera } from '../scene.js';
import { damage } from '../health.js';
import { banner } from '../hud.js';
import { isInvincible } from '../desync.js';
import { sfxSnap, sfxButton, sfxJump, sfxCorrupt } from '../audio.js';
import { octDist } from '../physics.js';
import { createAsset as createBlock } from '../../art/assets/level_block.js';
import { createAsset as createEchoPad } from '../../art/assets/echo_pad.js';
import { createAsset as createBeacon } from '../../art/assets/beacon.js';
import { createAsset as createUplink } from '../../art/assets/uplink_beam.js';
import { createAsset as createBurst } from '../../art/assets/snap_burst.js';
import { createAsset as createBossMech } from '../../art/assets/boss_mech.js';
import { createAsset as createEnemyBot } from '../../art/assets/enemy_bot.js';
import { createAsset as createCyberSword } from '../../art/assets/cyber_sword.js';
import { createAsset as createJumpPad } from '../../art/assets/jump_pad.js';

const DT = STEP;
const OCT_RSCALE = 1 / Math.cos(Math.PI / 8);

let cfg = null;
let stage = '';
let stageTimer = 0;

// Arena containers & solids
let arenaGroup = null;
let ringGroup = null;
let lowerSolid = null;
let ringSolid = null;
let bossSolid = null;
let foldingCubes = [];
let cubeMap = new Map();

// Weapon & combat
let swordPickup = null;
let swordBeacon = null;
let swordArt = null;
let swingTimer = 0;
let swingCooldown = 0;
let swingHitApplied = false;
// sword animation state for art/requests/cyber_sword.txt (pickup/equip/idle/swing/hit/finisher)
let swordAnim = 'idle', swordAnimTime = 0, swordEquipT = 99, swordHitT = 0, swordFinT = 0;

// Enemies & boss
let bossArt = null;
let bossAnim = 'idle';
let bossAnimTime = 0;
let bossCharge = 0;
let bots = [];

// Arena interactables
let jumpPads = [];
let buttonPairs = [];
let lockedPairs = 0;
let uplinks = [];

// Attacks
let attackCooldown = 2.0;
let attackIndex = 0;
let activeAttack = null;
let cageSolids = [];

function spliceSolid(s) {
  if (!s) return;
  const idx = S.solids.indexOf(s);
  if (idx >= 0) S.solids.splice(idx, 1);
}

function clearCageSolids() {
  for (const s of cageSolids) spliceSolid(s);
  cageSolids = [];
}

function disposeGroup(g) {
  if (!g) return;
  if (g.parent) g.parent.remove(g);
  g.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) m.dispose();
  });
}

function clearActiveAttack() {
  clearCageSolids();
  if (activeAttack) {
    if (activeAttack.group) disposeGroup(activeAttack.group);
    activeAttack = null;
  }
  bossCharge = 0;
}

function cleanup() {
  clearActiveAttack();
  if (swordArt) { removeArt(swordArt); swordArt = null; }
  if (swordPickup) { removeArt(swordPickup); swordPickup = null; }
  if (swordBeacon) { removeArt(swordBeacon); swordBeacon = null; }
  if (bossArt) { removeArt(bossArt); bossArt = null; }
  for (const b of bots) { removeEgg(b); removeArt(b.art); }
  bots = [];
  for (const u of uplinks) removeArt(u.art);
  uplinks = [];
  for (const p of jumpPads) removeArt(p.art);
  jumpPads = [];
  for (const pair of buttonPairs) {
    for (const btn of pair.buttons) {
      removeArt(btn.art);
      removeArt(btn.beacon);
    }
  }
  buttonPairs = [];
  spliceSolid(lowerSolid); lowerSolid = null;
  spliceSolid(ringSolid); ringSolid = null;
  spliceSolid(bossSolid); bossSolid = null;
  if (arenaGroup) { disposeGroup(arenaGroup); arenaGroup = null; }
  ringGroup = null;
  foldingCubes = [];
  cubeMap.clear();
  cfg = null;
  stage = '';
  stageTimer = 0;
  swingTimer = 0;
  swingCooldown = 0;
  swingHitApplied = false;
  swordAnim = 'idle'; swordAnimTime = 0; swordEquipT = 99; swordHitT = 0; swordFinT = 0;
  bossAnim = 'idle';
  bossAnimTime = 0;
  bossCharge = 0;
  lockedPairs = 0;
  attackCooldown = 2.0;
  attackIndex = 0;
  S.hasSword = false;
  S.bossStatus = '';
  emit('bossHide');
}

on('levelUnload', cleanup);

function setBossAnim(name) {
  if (bossAnim === name) return;
  bossAnim = name;
  bossAnimTime = 0;
}

function addStaticCube(gx, gz, yTop = 0, parent = arenaGroup) {
  const cs = cfg.cubeSize;
  const h = cfg.cubeHeight;
  const art = addArt(createBlock({ width: cs, height: h, depth: cs, surface: 'circuit' }), parent);
  art.position.set(gx * cs, yTop - h, gz * cs);
  cubeMap.set(`${gx},${gz}`, art);
  return art;
}

// Clones a cube in the exact parent slot and rotates 90 deg around its top edge into the target slot.
function spawnFoldingCube({
  px, pz, tx, tz, yTop = 0, width = cfg.cubeSize, height = cfg.cubeHeight, depth = cfg.cubeSize,
  stepDist = cfg.cubeSize, delay = 0, dur = 0.45, parent = arenaGroup, onDone = null,
}) {
  const dx = tx - px, dz = tz - pz;
  const dist = Math.hypot(dx, dz) || 1;
  const ex = dx / dist, ez = dz / dist;
  const hinge = new THREE.Group();
  hinge.position.set(px + ex * stepDist * 0.5, yTop, pz + ez * stepDist * 0.5);
  hinge.visible = delay <= 0;
  parent.add(hinge);

  const art = addArt(createBlock({ width, height, depth, surface: 'circuit' }), hinge);
  art.position.set(-ex * stepDist * 0.5, -height, -ez * stepDist * 0.5);

  const axis = new THREE.Vector3(-ez, 0, ex).normalize();
  const fc = { hinge, art, axis, t: -delay, dur, done: false, onDone };
  foldingCubes.push(fc);
  return fc;
}

function tickFoldingCubes(dt) {
  for (const fc of foldingCubes) {
    if (fc.done) continue;
    fc.t += dt;
    if (fc.t < 0) continue;
    fc.hinge.visible = true;
    const p = Math.min(1, fc.t / fc.dur);
    const ease = p * p * (3 - 2 * p);
    fc.hinge.quaternion.setFromAxisAngle(fc.axis, ease * Math.PI * 0.5);
    if (p >= 1) {
      fc.done = true;
      if (fc.onDone) fc.onDone();
    }
  }
}

function makeOctagonFloorMesh(innerR, outerR, height, colorHex, rimHex) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const oRad = outerR * OCT_RSCALE;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * oRad, y = Math.sin(a) * oRad;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();

  if (innerR > 0.1) {
    const hole = new THREE.Path();
    const iRad = innerR * OCT_RSCALE;
    for (let i = 7; i >= 0; i--) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * iRad, y = Math.sin(a) * iRad;
      if (i === 7) hole.moveTo(x, y); else hole.lineTo(x, y);
    }
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 });
  geo.rotateX(Math.PI * 0.5);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.42,
    metalness: 0.72,
    flatShading: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);

  const rimMat = new THREE.MeshBasicMaterial({ color: rimHex });
  const addRim = (rad, yOff) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, yOff, Math.sin(a) * rad));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), rimMat));
  };
  addRim(outerR * OCT_RSCALE, 0.03);
  if (innerR > 0.1) addRim(innerR * OCT_RSCALE, 0.03);
  return g;
}

// A rare glitch: while robots are on the field, a random one flashes a face over its head for EGG_TIME seconds,
// on average once every EGG_MEAN_INTERVAL seconds (random/Poisson, so it can't be timed). Short enough that people
// will swear they imagined it. Silently disabled if the image is missing.
// (Testing: set window.__oosEggInterval = 1 in the console to make it near-constant.)
const EGG_MEAN_INTERVAL = 100, EGG_TIME = 0.1, EGG_IMG = 'media/bot_decal_07.jpg';
let eggTex = null;
new THREE.TextureLoader().load(EGG_IMG, t => { t.colorSpace = THREE.SRGBColorSpace; eggTex = t; }, undefined, () => {});
const eggTmp = new THREE.Vector3();

function tickEgg(b, dt) {
  const e = b.egg;
  e.t += dt;
  const show = Boolean(eggTex) && e.t >= e.at && e.t < e.at + EGG_TIME;
  if (show && !e.mesh) {
    const aspect = eggTex.image ? eggTex.image.width / eggTex.image.height : 0.8;
    e.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42 * aspect, 0.42), new THREE.MeshBasicMaterial({ map: eggTex }));
    S.levelGroup.add(e.mesh);
  }
  if (e.mesh) {
    e.mesh.visible = show;
    if (show) {
      // over the head, nudged toward the camera so the robot's own head never hides it, facing the camera
      eggTmp.set(b.x, b.y + 1.52, b.z);
      e.mesh.position.copy(eggTmp).addScaledVector(eggTmp.sub(camera.position).normalize(), -0.3);
      e.mesh.quaternion.copy(camera.quaternion);
    }
  }
  if (e.t >= e.at + EGG_TIME) removeEgg(b);
}
function removeEgg(b) {
  if (b.egg && b.egg.mesh) { S.levelGroup.remove(b.egg.mesh); b.egg.mesh.geometry.dispose(); b.egg.mesh.material.dispose(); }
  b.egg = null;
}

function spawnBot(x, y, z, hp = 2, minOctR = 0, maxOctR = 4.6) {
  const art = addArt(createEnemyBot());
  art.position.set(x, y, z);
  const bot = {
    x, y, z,
    vx: 0, vz: 0,
    yaw: Math.PI,
    hp, maxHp: hp,
    minOctR, maxOctR,
    anim: 'idle', animTime: 0,
    attackTimer: 0, attackCd: 0.9,
    hitTimer: 0, deadTimer: 0, dead: false,
    art,
    egg: null,
  };
  bots.push(bot);
  return bot;
}

function maybeTriggerEgg(dt) {
  const alive = bots.filter(b => !b.dead);
  if (!alive.length || alive.some(b => b.egg)) return;
  if (Math.random() < dt / (window.__oosEggInterval ?? EGG_MEAN_INTERVAL)) {
    alive[Math.floor(Math.random() * alive.length)].egg = { at: 0, t: 0, mesh: null };
  }
}

function tickBots(dt) {
  maybeTriggerEgg(dt);
  const { pos } = S;
  for (let i = bots.length - 1; i >= 0; i--) {
    const b = bots[i];
    b.animTime += dt;
    if (b.egg) tickEgg(b, dt);
    if (b.dead) {
      if (b.egg) removeEgg(b);
      b.deadTimer += dt;
      b.art.userData.state.anim = 'die';
      b.art.userData.state.animTime = b.deadTimer;
      if (b.deadTimer >= 0.45) {
        removeArt(b.art);
        bots.splice(i, 1);
      }
      continue;
    }

    if (b.hitTimer > 0) {
      b.hitTimer -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.vx *= Math.exp(-8 * dt);
      b.vz *= Math.exp(-8 * dt);
      b.art.userData.state.anim = 'hit';
    } else {
      const sameDeck = Math.abs(pos.y - b.y) < 1.8;
      const dx = pos.x - b.x, dz = pos.z - b.z;
      const dist = Math.hypot(dx, dz) || 1e-4;
      b.yaw = Math.atan2(dx, dz);

      if (b.attackTimer > 0) {
        const prev = b.attackTimer;
        b.attackTimer += dt;
        b.art.userData.state.anim = 'attack';
        if (prev < 0.35 && b.attackTimer >= 0.35) {
          if (sameDeck && dist < 1.75 && damage(20, 'TERMINATED')) return;
        }
        if (b.attackTimer >= 0.65) {
          b.attackTimer = 0;
          b.attackCd = 0.85;
        }
      } else {
        b.attackCd = Math.max(0, b.attackCd - dt);
        if (sameDeck && dist < 1.55 && b.attackCd <= 0) {
          b.attackTimer = dt;
          b.animTime = 0;
          b.art.userData.state.anim = 'attack';
        } else if (sameDeck || dist > 1.2) {
          const spd = stage === 'duel' ? 4.4 : 4.1;
          const step = Math.min(spd * dt, Math.max(0, dist - 1.1));
          const nx = b.x + (dx / dist) * step;
          const nz = b.z + (dz / dist) * step;
          // Keep bots safely inside their deck (and outside the inner ring hole on upper deck)
          const od = octDist(nx, nz);
          if (od <= b.maxOctR && od >= b.minOctR) {
            b.x = nx; b.z = nz;
            b.art.userData.state.anim = 'run';
            b.art.userData.state.speed = spd;
          } else {
            // Tangential slide along octagon deck when player is on opposite side of hole
            const tLen = Math.hypot(-dz, dx) || 1;
            const sign = ((pos.x * -dz + pos.z * dx) >= 0) ? 1 : -1;
            const sx = b.x + ((-dz / tLen) * sign) * spd * dt;
            const sz = b.z + ((dx / tLen) * sign) * spd * dt;
            const sod = octDist(sx, sz);
            if (sod <= b.maxOctR && sod >= b.minOctR) { b.x = sx; b.z = sz; }
            b.art.userData.state.anim = 'run';
            b.art.userData.state.speed = spd * 0.7;
          }
        } else {
          b.art.userData.state.anim = 'idle';
          b.art.userData.state.speed = 0;
        }
      }
    }

    b.art.position.set(b.x, b.y, b.z);
    b.art.rotation.y = b.yaw;
    b.art.userData.state.animTime = b.animTime;
    b.art.userData.state.hpRatio = b.hp / b.maxHp;
  }
}

on('swordSwing', () => {
  if (!cfg || S.state !== 'play' || !S.hasSword || swingCooldown > 0) return;
  swingTimer = 0.28;
  swingCooldown = 0.36;
  swingHitApplied = false;
  sfxSnap();
});

function resolveSwordStrike() {
  const { pos } = S;
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);

  if (stage === 'boss_down') {
    const dist = Math.hypot(pos.x, pos.z);
    if (dist < 4.8 && pos.y < 1.5) {
      stage = 'victory';
      emit('bossDeath', { x: 0, y: 0, z: 0 });
      swordFinT = 0.6;
      setBossAnim('defeated');
      if (bossArt) bossArt.userData.state.hpRatio = 0;
      spliceSolid(bossSolid); bossSolid = null;
      const burst = addArt(createBurst());
      burst.position.set(0, 1.5, 0);
      S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });
      sfxSnap();
      S.glitch = 1.2;
      S.shake = 0.7;
      if (S.exitMesh) S.exitMesh.visible = true;
      if (S.exitLight) S.exitLight.visible = true;
      S.exitLocked = false;
      S.bossStatus = '<span class="open">KERNEL PURGED · ENTER PORTAL</span>';
      $('hint').innerHTML = '<b>BOSS DEFEATED!</b> Step into the exit portal ahead.';
      banner('CORE PURGED · EXIT OPEN', 1600);
    }
    return;
  }

  for (const b of bots) {
    if (b.dead) continue;
    const dx = b.x - pos.x, dz = b.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.85 || Math.abs(b.y - pos.y) > 1.8) continue;
    const dot = dist > 0.1 ? (dx * fx + dz * fz) / dist : 1;
    if (dot < -0.15) continue;
    b.hp--;
    swordHitT = 0.2;
    b.hitTimer = 0.24;
    b.attackTimer = 0;
    const kb = dist > 0.05 ? 6.5 / dist : 0;
    b.vx = dx * kb;
    b.vz = dz * kb;
    const burst = addArt(createBurst());
    burst.position.set(b.x, b.y + 0.9, b.z);
    S.afterimages.push({ art: burst, life: 0.45, max: 0.45, kind: 'burst' });
    sfxButton();
    S.shake = Math.max(S.shake, 0.25);
    if (b.hp <= 0) {
      b.dead = true;
      b.deadTimer = 0;
    }
  }
}

function transitionTo5x5() {
  stage = 'fold_5x5';
  stageTimer = 0;
  const cs = cfg.cubeSize;
  // Fold 12 cardinal perimeter cubes from the 3x3 edge cubes (Wave 1)
  const cardinals = [
    [-2, -1, -1, -1], [-2, 0, -1, 0], [-2, 1, -1, 1],
    [2, -1, 1, -1], [2, 0, 1, 0], [2, 1, 1, 1],
    [-1, -2, -1, -1], [0, -2, 0, -1], [1, -2, 1, -1],
    [-1, 2, -1, 1], [0, 2, 0, 1], [1, 2, 1, 1],
  ];
  cardinals.forEach(([tx, tz, px, pz], i) => {
    spawnFoldingCube({
      px: px * cs, pz: pz * cs, tx: tx * cs, tz: tz * cs,
      delay: (i % 3) * 0.07, dur: 0.42,
    });
  });
  // Fold 4 diagonal corners from the newly unfolded cardinal edge cubes (Wave 2)
  const corners = [
    [-2, -2, -2, -1], [2, -2, 2, -1],
    [-2, 2, -2, 1], [2, 2, 2, 1],
  ];
  corners.forEach(([tx, tz, px, pz]) => {
    spawnFoldingCube({
      px: px * cs, pz: pz * cs, tx: tx * cs, tz: tz * cs,
      delay: 0.48, dur: 0.42,
    });
  });
  sfxSnap();
  $('hint').innerHTML = 'Arena expanding... Prepare for combat! Use <b>CLICK / F</b> to swing your sword.';
  S.bossStatus = '<span class="locked">ARENA UNFOLDING</span>';
}

function transitionToBossArena() {
  stage = 'fold_arena';
  stageTimer = 0;
  const { innerR, ringInnerR, ringOuterR, ringY, cubeSize } = cfg;

  // Lower central octagon plate + neon rim (extends cleanly around the 5x5 grid)
  const lowerOct = makeOctagonFloorMesh(0, innerR, cfg.cubeHeight, 0x0e1420, 0x00f0ff);
  arenaGroup.add(lowerOct);
  spliceSolid(lowerSolid);
  lowerSolid = {
    min: new THREE.Vector3(-innerR, -cfg.cubeHeight, -innerR),
    max: new THREE.Vector3(innerR, 0, innerR),
    oct: { cx: 0, cz: 0, innerR: 0, outerR: innerR },
  };
  S.solids.push(lowerSolid);

  // Upper octagon ring visual + folding reveal
  ringGroup = new THREE.Group();
  ringGroup.position.y = ringY;
  ringGroup.scale.set(0.35, 0.35, 0.35);
  arenaGroup.add(ringGroup);
  ringGroup.add(makeOctagonFloorMesh(ringInnerR, ringOuterR, 1.8, 0x101828, 0x00f0ff));

  // Unfold cardinal edge cubes along the upper ring top for extra cube-fold flair
  const foldDirs = [
    [0, -1], [1, 0], [0, 1], [-1, 0],
    [0.707, -0.707], [0.707, 0.707], [-0.707, 0.707], [-0.707, -0.707],
  ];
  foldDirs.forEach(([ex, ez], idx) => {
    spawnFoldingCube({
      px: ex * (innerR - 0.5), pz: ez * (innerR - 0.5), tx: ex * (ringInnerR + 1.1), tz: ez * (ringInnerR + 1.1),
      yTop: ringY, width: cubeSize, height: 1.8, depth: cubeSize,
      stepDist: ringInnerR + 1.6 - innerR, delay: 0.1 + idx * 0.06, dur: 0.5, parent: arenaGroup,
    });
  });

  ringSolid = {
    min: new THREE.Vector3(-ringOuterR, ringY - 1.8, -ringOuterR),
    max: new THREE.Vector3(ringOuterR, ringY, ringOuterR),
    oct: { cx: 0, cz: 0, innerR: ringInnerR, outerR: ringOuterR },
  };
  S.solids.push(ringSolid);

  // 4 jump pads on the lower central octagon
  const padR = innerR - 2.0;
  const padCoords = [[0, 0, -padR], [padR, 0, 0], [0, 0, padR], [-padR, 0, 0]];
  for (const [x, y, z] of padCoords) {
    const art = addArt(createJumpPad(), arenaGroup);
    art.position.set(x, y, z);
    jumpPads.push({ x, y, z, art, cd: 0 });
  }

  // 4 pairs of simultaneous temporal buttons on the 4 cardinal sides of the upper octagon ring
  const midR = (ringInnerR + ringOuterR) / 2, tang = midR * 0.39;
  const pairDefs = [
    { name: 'NORTH', pts: [[-tang, 0, -midR], [tang, 0, -midR]] },
    { name: 'EAST', pts: [[midR, 0, -tang], [midR, 0, tang]] },
    { name: 'SOUTH', pts: [[tang, 0, midR], [-tang, 0, midR]] },
    { name: 'WEST', pts: [[-midR, 0, tang], [-midR, 0, -tang]] },
  ];
  for (const pd of pairDefs) {
    const pair = { name: pd.name, locked: false, buttons: [] };
    for (const [x, y, z] of pd.pts) {
      const art = addArt(createEchoPad(), ringGroup);
      art.position.set(x, y, z);
      const beacon = addArt(createBeacon({ color: 'amber' }), ringGroup);
      beacon.position.set(x, y, z);
      S.beams.push(beacon);
      pair.buttons.push({ x, y, z, art, beacon, playerLitUntil: -1, echoLitUntil: -1 });
    }
    buttonPairs.push(pair);
  }

  // Giant boss mech rises in the center!
  bossArt = addArt(createBossMech());
  bossArt.position.set(0, 0, 0);
  setBossAnim('rise');
  bossSolid = {
    min: new THREE.Vector3(-2.1, 0, -2.1),
    max: new THREE.Vector3(2.1, 8.8, 2.1),
  };
  S.solids.push(bossSolid);

  sfxSnap();
  S.glitch = 0.9;
  $('hint').innerHTML = '<b>BOSS ARENA!</b> Use green jump pads to reach the upper ring. Lock all <b>4 button pairs</b> simultaneously with <b>[1] TEMPORAL</b> — survive cage (<b>[3]</b>) &amp; quadrant (<b>[2]</b>) attacks!';
  S.bossStatus = '<span class="locked">KERNEL CORE ONLINE · PAIRS 0/4</span>';
  emit('bossShow', { name: 'KERNEL CORE' });
}

function startNextAttack() {
  const order = ['cage', 'quadrant', 'laser', 'summon'];
  const kind = order[attackIndex % order.length];
  attackIndex++;
  const { pos } = S;

  if (kind === 'cage') {
    setBossAnim('cage');
    const floorY = pos.y >= 3.2 ? ringGroup.position.y : 0;
    let cx = pos.x, cz = pos.z;
    if (floorY === 0 && Math.hypot(cx, cz) < 3.4) {
      const len = Math.hypot(cx, cz) || 1;
      cx = (cx / len) * 3.6;
      cz = (cz / len) * 3.6;
    }
    const r = 1.75, th = 0.28, h = 3.6;
    const boxes = [
      [cx - r - th * 0.5, cx - r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz + r + th * 0.5],
      [cx + r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz + r + th * 0.5],
      [cx - r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz - r + th * 0.5],
      [cx - r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz + r - th * 0.5, cz + r + th * 0.5],
    ];
    const g = new THREE.Group();
    const wallMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    for (const [x0, x1, y0, y1, z0, z1] of boxes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), wallMat);
      m.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
      g.add(m);
      const s = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) };
      S.solids.push(s);
      cageSolids.push(s);
    }
    const floorWarn = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), warnMat);
    floorWarn.rotation.x = -Math.PI * 0.5;
    floorWarn.position.set(cx, floorY + 0.06, cz);
    g.add(floorWarn);
    const killBeam = new THREE.Mesh(new THREE.BoxGeometry(r * 1.9, 10, r * 1.9), new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0, depthWrite: false }));
    killBeam.position.set(cx, floorY + 5, cz);
    g.add(killBeam);
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'cage', t: 0, cx, floorY, cz, r, group: g, warnMat, killBeam };
    banner('CYBER CAGE · [3] UNDERCLOCK OUT!', 1300);
    return;
  }

  if (kind === 'quadrant') {
    setBossAnim('quadrant');
    const sx = pos.x >= 0 ? 1 : -1;
    const sz = pos.z >= 0 ? 1 : -1;
    const g = new THREE.Group();
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const blastMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });

    const size = cfg.ringOuterR + 0.5;
    const addWarn = (y) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), warnMat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(sx * size * 0.5, y, sz * size * 0.5);
      g.add(m);
    };
    addWarn(0.06);
    addWarn(ringGroup.position.y + 0.06);

    const blast = new THREE.Mesh(new THREE.BoxGeometry(size, 14, size), blastMat);
    blast.position.set(sx * size * 0.5, 6.5, sz * size * 0.5);
    g.add(blast);
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'quadrant', t: 0, sx, sz, group: g, warnMat, blastMat };
    banner('QUADRANT PURGE · [2] SPATIAL SLINGSHOT!', 1300);
    return;
  }

  if (kind === 'laser') {
    setBossAnim('laser');
    const g = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.35, depthWrite: false });
    const len = cfg.ringOuterR + 1.0;
    const mkBar = (y) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.22), beamMat);
      m.position.set(len * 0.5, y, 0);
      return m;
    };
    g.add(mkBar(0.72), mkBar(ringGroup.position.y + 0.72));
    const startAngle = Math.atan2(pos.z, pos.x) - 1.2;
    g.rotation.y = -startAngle;
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'laser', t: 0, startAngle, angle: startAngle, len, group: g, beamMat };
    banner('SWEEP LASER · JUMP OR [4] I-FRAMES!', 1200);
    return;
  }

  // summon evil small red bots on the upper ring
  setBossAnim('summon');
  if (bots.length < 2) {
    const baseAngle = Math.atan2(pos.z, pos.x);
    const ringY = ringGroup.position.y;
    for (const off of [-0.45, 0.45]) {
      if (bots.length >= 2) break;
      const a = baseAngle + off;
      const midR = (cfg.ringInnerR + cfg.ringOuterR) / 2;
      spawnBot(Math.cos(a) * midR, ringY, Math.sin(a) * midR, 1, cfg.ringInnerR + 0.4, cfg.ringOuterR - 0.5);
    }
  }
  activeAttack = { kind: 'summon', t: 0 };
  banner('SECURITY DRONES DEPLOYED!', 1100);
}

function tickAttacks(dt) {
  if (!activeAttack) {
    attackCooldown -= dt;
    if (attackCooldown <= 0) startNextAttack();
    return;
  }

  activeAttack.t += dt;
  const { pos } = S;

  if (activeAttack.kind === 'cage') {
    const t = activeAttack.t;
    if (t < 2.6) {
      activeAttack.warnMat.opacity = 0.22 + 0.22 * Math.sin(t * 14);
    } else if (t < 3.05) {
      activeAttack.killBeam.material.opacity = 0.72;
      const inside = Math.abs(pos.x - activeAttack.cx) < activeAttack.r - 0.15 &&
        Math.abs(pos.z - activeAttack.cz) < activeAttack.r - 0.15 &&
        pos.y >= activeAttack.floorY - 0.5 && pos.y <= activeAttack.floorY + 5.0;
      if (inside && damage(35, 'LASERED IN CAGE')) return;
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = Math.max(1.5, 2.2 - lockedPairs * 0.15);
    }
    return;
  }

  if (activeAttack.kind === 'quadrant') {
    const t = activeAttack.t;
    bossCharge = Math.min(1, t / 2.8);
    if (t < 2.8) {
      activeAttack.warnMat.opacity = 0.25 + 0.28 * Math.abs(Math.sin(t * 10));
    } else if (t < 3.25) {
      activeAttack.blastMat.opacity = 0.65;
      const inQuad = pos.x * activeAttack.sx >= -0.05 && pos.z * activeAttack.sz >= -0.05;
      if (inQuad && damage(40, 'OBLITERATED')) return;
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = Math.max(1.5, 2.2 - lockedPairs * 0.15);
    }
    return;
  }

  if (activeAttack.kind === 'laser') {
    const t = activeAttack.t;
    if (t < 1.0) {
      activeAttack.beamMat.opacity = 0.25 + 0.2 * Math.sin(t * 18);
    } else if (t < 3.2) {
      activeAttack.beamMat.opacity = 0.92;
      const sweepP = (t - 1.0) / 2.2;
      activeAttack.angle = activeAttack.startAngle + sweepP * 2.55;
      activeAttack.group.rotation.y = -activeAttack.angle;

      const bx = Math.cos(activeAttack.angle), bz = Math.sin(activeAttack.angle);
      const proj = pos.x * bx + pos.z * bz;
      if (proj > 0 && proj < activeAttack.len) {
        const perp = Math.abs(pos.x * bz - pos.z * bx);
        const yLowerHit = Math.abs((pos.y + 0.7) - 0.72) < 0.65;
        const yUpperHit = Math.abs((pos.y + 0.7) - (ringGroup.position.y + 0.72)) < 0.65;
        if (perp < 0.42 && (yLowerHit || yUpperHit) && damage(25, 'LASERED')) return;
      }
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = Math.max(1.5, 2.2 - lockedPairs * 0.15);
    }
    return;
  }

  if (activeAttack.kind === 'summon' && activeAttack.t >= 1.0) {
    clearActiveAttack();
    setBossAnim('idle');
    attackCooldown = 2.0;
  }
}

function tickJumpPads(dt) {
  const { pos, vel } = S;
  for (const jp of jumpPads) {
    jp.cd = Math.max(0, jp.cd - dt);
    if (jp.cd <= 0 && pos.y < 0.8 && Math.hypot(pos.x - jp.x, pos.z - jp.z) < 1.18) {
      jp.cd = 0.45;
      const len = Math.hypot(jp.x, jp.z) || 1;
      vel.set((jp.x / len) * 5.2, 16.5, (jp.z / len) * 5.2);
      S.grounded = false;
      S.launchUntil = S.simTime + 0.85;
      jp.art.userData.state.triggered = 1.0;
      sfxJump();
    }
  }
}

function tickButtonPairs() {
  const { pos, echo } = S;
  const ringY = ringGroup.position.y;
  const temporal = Boolean(S.ds.temporalActive || S.ds.frozen);
  let litPartnerNotice = false;

  for (const pair of buttonPairs) {
    if (pair.locked) continue;
    for (const btn of pair.buttons) {
      const pHit = Math.hypot(pos.x - btn.x, pos.z - btn.z) < 1.15 && Math.abs(pos.y - ringY) < 1.1;
      const eHit = temporal && Math.hypot(echo.x - btn.x, echo.z - btn.z) < 1.15 && Math.abs(echo.y - ringY) < 1.1;
      if (pHit) btn.playerLitUntil = S.simTime + 1.0;    // was 0.55: you + echo no longer need near-frame-perfect sync
      if (eHit) btn.echoLitUntil = S.simTime + 1.0;
      const isLit = pHit || eHit || S.simTime < btn.playerLitUntil || S.simTime < btn.echoLitUntil;
      btn.art.userData.state.pressed = isLit;
      if (pHit && S.simTime > btn.echoLitUntil) litPartnerNotice = true;
    }

    const [a, b] = pair.buttons;
    const simultaneous =
      (S.simTime < a.playerLitUntil && S.simTime < b.echoLitUntil) ||
      (S.simTime < b.playerLitUntil && S.simTime < a.echoLitUntil);

    if (simultaneous) {
      pair.locked = true;
      lockedPairs++;
      emit('bossHit', { hp: (5 - lockedPairs) / 5, pairs: lockedPairs });
      sfxSnap();
      S.glitch = 0.85;
      setBossAnim('hit');
      if (bossArt) bossArt.userData.state.hpRatio = (4 - lockedPairs) / 4;
      for (const btn of pair.buttons) {
        btn.beacon.visible = false;
        btn.art.userData.state.pressed = true;
        const start = new THREE.Vector3(btn.x, ringY + 0.5, btn.z);
        const end = new THREE.Vector3(0, 4.2, 0);
        const dist = start.distanceTo(end);
        const art = addArt(createUplink({ depth: dist }));
        art.position.copy(start.clone().lerp(end, 0.5));
        art.lookAt(end);
        art.userData.state.t = 0;
        uplinks.push({ art, t: 0 });
      }
      banner(`PAIR LOCKED (${lockedPairs}/4)`, 1100);

      if (lockedPairs >= 4) {
        // Begin finale: clear attacks & minions, boss collapses, upper octagon lowers!
        clearActiveAttack();
        for (const bot of bots) removeArt(bot.art);
        bots = [];
        setBossAnim('down');
        if (bossSolid) {
          bossSolid.min.set(-1.4, 0, -1.4);
          bossSolid.max.set(1.4, 2.2, 1.4);
        }
        stage = 'finale_lower';
        stageTimer = 0;
        S.bossStatus = '<span class="open">ALL PAIRS LOCKED · ARENA LOWERING</span>';
        $('hint').innerHTML = '<b>CORE COLLAPSING!</b> The upper ring is lowering...';
        return;
      }
    }
  }

  S.bossStatus = `<span class="${litPartnerNotice ? 'open' : 'locked'}">PAIRS ${lockedPairs}/4${litPartnerNotice ? ' · HOLD + [1] TEMPORAL' : ''}</span>`;
}

on('levelStart', ({ level }) => {
  cleanup();
  if (!level.boss || level.boss.kind !== 'cyber_cube_arena') return;
  cfg = level.boss;
  stage = 'intro';
  stageTimer = 0;

  if (S.exitMesh) S.exitMesh.visible = false;
  if (S.exitLight) S.exitLight.visible = false;
  S.exitLocked = true;

  arenaGroup = new THREE.Group();
  S.levelGroup.add(arenaGroup);

  // Initial 3x3 cyber cube island (gx, gz in -1..1, top y = 0)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gz = -1; gz <= 1; gz++) {
      addStaticCube(gx, gz, 0);
    }
  }
  const half3 = cfg.cubeSize * 1.5;
  lowerSolid = {
    min: new THREE.Vector3(-half3, -cfg.cubeHeight, -half3),
    max: new THREE.Vector3(half3, 0, half3),
  };
  S.solids.push(lowerSolid);

  // Spawn cyber sword pickup at z = +1.2
  swordPickup = addArt(createCyberSword());
  swordPickup.position.set(0, 0.1, 1.2);
  swordPickup.userData.state = { mode: 'pickup', swing: 0 };
  swordBeacon = addArt(createBeacon({ color: 'cyan' }));
  swordBeacon.position.set(0, 0, 1.2);
  S.beams.push(swordBeacon);
  S.bossStatus = '<span class="open">STAGE 1 · CLAIM SWORD</span>';
});

on('step', () => {
  if (!cfg || S.state !== 'play') return;
  const { pos } = S;
  stageTimer += DT;

  tickFoldingCubes(DT);

  if (swingCooldown > 0) swingCooldown = Math.max(0, swingCooldown - DT);
  if (swingTimer > 0) {
    swingTimer = Math.max(0, swingTimer - DT);
    if (!swingHitApplied && swingTimer <= 0.18) {
      swingHitApplied = true;
      resolveSwordStrike();
    }
  }

  if (stage === 'intro') {
    if (Math.hypot(pos.x, pos.z - 1.2) < 1.35 && Math.abs(pos.y) < 1.5) {
      S.hasSword = true;
      removeArt(swordPickup); swordPickup = null;
      removeArt(swordBeacon); swordBeacon = null;
      swordArt = addArt(createCyberSword(), player);
      swordArt.position.set(0.42, 0.92, 0.25);
      swordArt.userData.state = { mode: 'held', swing: 0, anim: 'equip', animTime: 0 };
      swordEquipT = 0;
      transitionTo5x5();
    }
    return;
  }

  if (stage === 'fold_5x5') {
    if (stageTimer >= 0.95) {
      const half5 = cfg.cubeSize * 2.5;
      lowerSolid.min.set(-half5, -cfg.cubeHeight, -half5);
      lowerSolid.max.set(half5, 0, half5);
      spawnBot(0, 0, 3.4, 2, 0, half5 - 0.5);
      stage = 'duel';
      stageTimer = 0;
      $('hint').innerHTML = '<b>ROGUE UNIT DEPLOYED!</b> Defeat the red robot with your sword (<b>CLICK / F</b>).';
      S.bossStatus = '<span class="locked">STAGE 2 · DUEL 1v1</span>';
    }
    return;
  }

  if (stage === 'duel') {
    tickBots(DT);
    if (S.state !== 'play') return;
    if (bots.length === 0) {
      transitionToBossArena();
    }
    return;
  }

  if (stage === 'fold_arena') {
    const p = Math.min(1, stageTimer / 1.15);
    const ease = p * p * (3 - 2 * p);
    if (ringGroup) {
      const sc = 0.35 + 0.65 * ease;
      ringGroup.scale.set(sc, sc, sc);
    }
    bossAnimTime += DT;
    if (stageTimer >= 1.55) {
      if (ringGroup) ringGroup.scale.set(1, 1, 1);
      stage = 'boss_fight';
      stageTimer = 0;
      setBossAnim('idle');
    }
    return;
  }

  if (stage === 'boss_fight') {
    bossAnimTime += DT;
    tickJumpPads(DT);
    tickButtonPairs();
    if (stage !== 'boss_fight') return;
    tickBots(DT);
    if (S.state !== 'play') return;
    tickAttacks(DT);
    return;
  }

  if (stage === 'finale_lower') {
    bossAnimTime += DT;
    const prevY = ringGroup.position.y;
    const nextY = Math.max(0, prevY - 2.6 * DT);
    const dy = nextY - prevY;
    ringGroup.position.y = nextY;
    ringSolid.min.y = nextY - 1.8;
    ringSolid.max.y = nextY;
    const d = octDist(pos.x, pos.z);
    if (dy !== 0 && d + HALF_W > ringSolid.oct.innerR && d - HALF_W < ringSolid.oct.outerR && Math.abs(pos.y - prevY) < 0.35) {
      pos.y += dy;
    }
    if (nextY <= 0.001) {
      // Unfold 16 bridge cubes across the 2m moat (from r=5.5 out to r=7.5)
      for (let side = 0; side < 8; side++) {
        const a = (side / 8) * Math.PI * 2;
        const ex = Math.cos(a), ez = Math.sin(a);
        const tx = -ez, tz = ex;
        const sideLen = 2 * cfg.innerR * Math.tan(Math.PI / 8), n = Math.max(2, Math.floor(sideLen / 2.2));
        for (let k = 0; k < n; k++) {
          const tOff = (k - (n - 1) / 2) * 2.2;
          spawnFoldingCube({
            px: ex * (cfg.innerR - 1) + tx * tOff, pz: ez * (cfg.innerR - 1) + tz * tOff,
            tx: ex * (cfg.innerR + 1) + tx * tOff, tz: ez * (cfg.innerR + 1) + tz * tOff,
            yTop: 0, width: 2.0, height: 1.8, depth: 2.0,
            stepDist: 2.0, delay: side * 0.04, dur: 0.45,
          });
        }
      }
      ringSolid.oct.innerR = 0;
      stage = 'finale_bridge';
      stageTimer = 0;
      sfxSnap();
      $('hint').innerHTML = 'Bridge unfolding — charge the downed boss and finish it (<b>CLICK / F</b>)!';
    }
    return;
  }

  if (stage === 'finale_bridge') {
    bossAnimTime += DT;
    if (stageTimer >= 0.72) {
      stage = 'boss_down';
      emit('bossVulnerable');
      stageTimer = 0;
      S.bossStatus = '<span class="open">BOSS DOWN · STRIKE WITH SWORD!</span>';
      $('hint').innerHTML = '<b>BOSS DOWN!</b> Walk up and finish it with your cyber sword (<b>CLICK / F</b>)!';
    }
    return;
  }

  if (stage === 'boss_down' || stage === 'victory') {
    bossAnimTime += DT;
  }
});

// 0 = silent, 1 = duel, 2 = boss fight, 3 = finale / last pair (read by features/music.js)
export function musicIntensity() {
  if (!cfg) return 0;
  if (stage === 'duel') return 1;
  if (stage === 'fold_arena' || stage === 'boss_fight') return lockedPairs >= 3 ? 3 : 2;
  if (stage === 'finale_lower' || stage === 'finale_bridge' || stage === 'boss_down') return 3;
  return 0;   // intro, unfolding, victory
}

export function tick(dt, t) {
  if (!cfg) return;
  if (swordArt) {
    const sw = swingTimer > 0 ? Math.sin((1 - swingTimer / 0.28) * Math.PI) : 0;
    swordArt.rotation.x = 0.25 + sw * 1.45;
    swordArt.rotation.z = -0.15 + sw * 0.85;
    swordArt.rotation.y = sw * 0.6;
    swordArt.userData.state.mode = 'held';
    swordArt.userData.state.swing = sw;
    swordEquipT += dt; swordHitT = Math.max(0, swordHitT - dt); swordFinT = Math.max(0, swordFinT - dt);
    const want = swordFinT > 0 ? 'finisher' : swordHitT > 0 ? 'hit' : swingTimer > 0 ? 'swing' : swordEquipT < 0.5 ? 'equip' : 'idle';
    if (want !== swordAnim) { swordAnim = want; swordAnimTime = 0; } else swordAnimTime += dt;
    swordArt.userData.state.anim = swordAnim;
    swordArt.userData.state.animTime = swordAnimTime;
  }
  if (swordPickup) {
    const ps = swordPickup.userData.state;
    ps.animTime = ps.anim === 'pickup' ? (ps.animTime || 0) + dt : 0;
    ps.anim = 'pickup';
  }
  if (bossArt) {
    const aim = Math.atan2(S.pos.x, S.pos.z);
    if (bossAnim === 'hit' && bossAnimTime > 0.55 && stage === 'boss_fight') setBossAnim('idle');
    bossArt.userData.state.anim = bossAnim;
    bossArt.userData.state.animTime = bossAnimTime;
    bossArt.userData.state.aimYaw = aim;
    bossArt.userData.state.charge = bossCharge;
  }
  uplinks = uplinks.filter(u => {
    u.t += dt;
    if (u.t >= 0.65) { removeArt(u.art); return false; }
    u.art.userData.state.t = u.t;
    return true;
  });
}
