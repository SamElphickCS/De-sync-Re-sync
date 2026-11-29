// Level 4 ("Kernel Panic") Cyber Cube-Folding Boss Encounter.
// Stages:
//   0) intro        — 3x3 cube island + glowing cyber_sword pickup
//   1) fold_square  — rings of cubes fold out 90 deg edge-to-edge: 3x3 -> 9x9
//   2) duel         — 3 red enemy_bots on the N, E and W edges; destroy them to summon the boss
//   3) fold_arena   — the upper octagon ring (15 m / 25 m diameters) falls out of the sky onto its spot, boss rises
//   4) boss_fight   — reach the ring with [2] spatial slingshot; laser-grid cage ([3] to phase out), quadrant purge,
//                     sweeping laser, drone summons; lock 4 button pairs with [1] temporal
//   5) finale_lower -> boss_down — ring lowers flush onto the floor, 1-hit sword finisher!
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
import { sfxSnap, sfxButton, sfxJump, sfxCorrupt, tone } from '../audio.js';
import { octDist } from '../physics.js';
import { createAsset as createBlock } from '../../art/assets/level_block.js';
import { createAsset as createEchoPad } from '../../art/assets/echo_pad.js';
import { createAsset as createBeacon } from '../../art/assets/beacon.js';
import { createAsset as createUplink } from '../../art/assets/uplink_beam.js';
import { createAsset as createBurst } from '../../art/assets/snap_burst.js';
import { createAsset as createBossMech } from '../../art/assets/boss_mech.js';
import { createAsset as createEnemyBot } from '../../art/assets/enemy_bot.js';
import { createAsset as createCyberSword } from '../../art/assets/cyber_sword.js';

const DT = STEP;
const RING_DROP = 45, RING_DROP_TIME = 1.8;   // the upper ring falls this far from the sky over this long
const RAIL_H = 1.2, RAIL_T = 0.25;             // barrier around the ring's outer edge: catches [2] slingshot overshoots
const OCT_RSCALE = 1 / Math.cos(Math.PI / 8);

let cfg = null;
let stage = '';
let stageTimer = 0;

// Arena containers & solids
let arenaGroup = null;
let ringGroup = null;
let lowerSolid = null;
let ringSolid = null;
let railSolid = null;
let ringMats = [], ringFade = 1;   // ring goes see-through when it's between the camera and the player
let ringDropT = -1;                 // >= 0 while the ring is falling out of the sky
const ringActive = () => Boolean(ringSolid);
const squareHalf = () => cfg.cubeSize * ((cfg.squareRings ?? 4) + 0.5);
// on-screen instructions (features/bossfx.js shows them): the current objective, and short urgent alerts
const objective = text => emit('bossObjective', { text });
const alert = (text, ms = 2600) => emit('bossAlert', { text, ms });
function pairObjective() {
  const n = lockedPairs;
  if (n < 2) return `<b>Lock button pair ${n + 1}/4</b> on the floor: press <b>[1]</b> once so your echo starts following you, ` +
    'stand on one amber pad, then walk to its partner pad and <b>wait</b>. When your echo steps onto the first pad, the pair locks and hurts the core.';
  if (!ringActive()) return '<b>The ring is dropping in from the sky!</b> Get clear of its edge.';
  return `<b>Lock pair ${n + 1}/4 on the ring.</b> Get up with <b>[2]</b>: press to pin, step back, press again to slingshot. ` +
    'Then the same trick: <b>[1]</b> echo on one amber pad, you on its partner.';
}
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
  emit('bossAlertClear');          // an attack's warning lasts exactly as long as the attack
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
  for (const pair of buttonPairs) {
    for (const btn of pair.buttons) {
      removeArt(btn.art);
      removeArt(btn.beacon);
    }
  }
  buttonPairs = [];
  spliceSolid(lowerSolid); lowerSolid = null;
  spliceSolid(ringSolid); ringSolid = null;
  spliceSolid(railSolid); railSolid = null;
  ringMats = []; ringFade = 1;
  ringDropT = -1;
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
        if (stage === 'duel' && bots.length) objective(`Destroy the rogue robots: <b>${bots.length} left</b> (<b>CLICK / F</b>).`);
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
      objective('<b>Kernel purged.</b> Step into the <b>exit portal</b>.');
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

function transitionTo5x5() {          // (name kept for history) unfolds the 3x3 island out to a 9x9 square
  stage = 'fold_square';
  stageTimer = 0;
  const cs = cfg.cubeSize, N = cfg.squareRings ?? 4;          // 3x3 + rings 2..4 = 9x9
  for (let n = 2; n <= N; n++) {
    const base = (n - 2) * 0.9;
    for (let g = -(n - 1); g <= n - 1; g++) {
      const edges = [[n, g, n - 1, g], [-n, g, -(n - 1), g], [g, n, g, n - 1], [g, -n, g, -(n - 1)]];
      for (const [tx, tz, px, pz] of edges) {
        spawnFoldingCube({ px: px * cs, pz: pz * cs, tx: tx * cs, tz: tz * cs, delay: base + (((g % 3) + 3) % 3) * 0.07, dur: 0.42 });
      }
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      spawnFoldingCube({ px: sx * n * cs, pz: sz * (n - 1) * cs, tx: sx * n * cs, tz: sz * n * cs, delay: base + 0.48, dur: 0.42 });
    }
  }
  sfxSnap();
  $('hint').innerHTML = 'Arena expanding... Prepare for combat! Use <b>CLICK / F</b> to swing your sword.';
  S.bossStatus = '<span class="locked">ARENA UNFOLDING</span>';
  objective('The arena is unfolding... get ready to fight.');
}

function transitionToBossArena() {
  stage = 'fold_arena';
  stageTimer = 0;
  const { ringInnerR, ringOuterR, ringY } = cfg;
  const th = cfg.ringThickness ?? 0.6;

  // Upper octagon ring: starts high in the sky and slams down onto its spot (see the 'fold_arena' step)
  ringGroup = new THREE.Group();
  ringGroup.position.y = ringY + RING_DROP;
  ringGroup.visible = false;              // stays out of the sky until the 2nd pair is locked
  arenaGroup.add(ringGroup);
  const ringMesh = makeOctagonFloorMesh(ringInnerR, ringOuterR, th, 0x101828, 0x00f0ff);
  ringMesh.position.y = -0.03;            // a hair below its collision top: no z-fighting when it lowers onto the floor
  ringGroup.add(ringMesh);
  const railMesh = makeOctagonFloorMesh(ringOuterR - RAIL_T, ringOuterR, RAIL_H, 0x1a1030, 0xff0055);
  railMesh.position.y = RAIL_H;           // extrudes downward: spans the ring top .. +RAIL_H
  ringGroup.add(railMesh);
  ringMats = []; ringFade = 1;
  for (const m of [ringMesh, railMesh]) m.traverse(o => { if (o.material) ringMats.push(o.material); });

  // 4 pairs of simultaneous temporal buttons: the first two on the floor (inside the ring's hole),
  // the last two on the ring, which only drops in once pair 2 is locked
  const midR = (ringInnerR + ringOuterR) / 2, tang = midR * 0.39;
  const pairDefs = [
    { name: 'NORTH', onRing: false, pts: [[-3, 0, -6], [3, 0, -6]] },
    { name: 'SOUTH', onRing: false, pts: [[3, 0, 6], [-3, 0, 6]] },
    { name: 'EAST', onRing: true, pts: [[midR, 0, -tang], [midR, 0, tang]] },
    { name: 'WEST', onRing: true, pts: [[-midR, 0, tang], [-midR, 0, -tang]] },
  ];
  for (const pd of pairDefs) {
    const pair = { name: pd.name, onRing: pd.onRing, locked: false, buttons: [] };
    const parent = pd.onRing ? ringGroup : arenaGroup;
    for (const [x, y, z] of pd.pts) {
      const art = addArt(createEchoPad(), parent);
      art.position.set(x, y, z);
      const beacon = addArt(createBeacon({ color: 'amber' }), parent);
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
  $('hint').innerHTML = pairObjective();
  objective(pairObjective());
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
    const floorY = ringActive() && pos.y >= cfg.ringY * 0.6 ? ringGroup.position.y : 0;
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
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const beamGeo = new THREE.BoxGeometry(1, 1, 1), BEAM = 0.045, GAP = 0.42;
    const beam = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(beamGeo, laserMat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); };
    for (const [x0, x1, y0, y1, z0, z1] of boxes) {
      // a grid of laser lines in the wall's plane (visual); the wall is still solid so you need [3] to phase out
      const cx0 = (x0 + x1) * 0.5, cz0 = (z0 + z1) * 0.5, alongX = (x1 - x0) > (z1 - z0), len = alongX ? x1 - x0 : z1 - z0;
      for (let y = y0 + 0.15; y <= y1 + 1e-3; y += GAP) beam(cx0, y, cz0, alongX ? len : BEAM, BEAM, alongX ? BEAM : len);
      for (let k = -len / 2; k <= len / 2 + 1e-3; k += GAP) beam(alongX ? cx0 + k : cx0, (y0 + y1) * 0.5, alongX ? cz0 : cz0 + k, BEAM, y1 - y0, BEAM);
      const s = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1), noCamera: true };
      S.solids.push(s);
      cageSolids.push(s);
    }
    const floorWarn = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), warnMat);
    floorWarn.rotation.x = -Math.PI * 0.5;
    floorWarn.position.set(cx, floorY + 0.06, cz);
    g.add(floorWarn);
    // kill phase: a dense grid of vertical laser beams fills the cage (killBeam.material drives their opacity)
    const killMat = new THREE.MeshBasicMaterial({ color: 0xff3d7f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const killBeam = new THREE.Group(); killBeam.material = killMat;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const m = new THREE.Mesh(beamGeo, killMat);
      m.position.set(cx - r + (i + 0.5) * (2 * r / 6), floorY + 5, cz - r + (j + 0.5) * (2 * r / 6)); m.scale.set(0.07, 10, 0.07);
      killBeam.add(m);
    }
    g.add(killBeam);
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'cage', t: 0, cx, floorY, cz, r, group: g, warnMat, killBeam };
    banner('CYBER CAGE · [3] UNDERCLOCK OUT!', 1300);
    alert('<b>CAGED!</b> Press <b>[3]</b> to phase through the laser walls before it fires!', 2600);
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
    if (ringActive()) addWarn(ringGroup.position.y + 0.06);

    const blast = new THREE.Mesh(new THREE.BoxGeometry(size, 14, size), blastMat);
    blast.position.set(sx * size * 0.5, 6.5, sz * size * 0.5);
    g.add(blast);
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'quadrant', t: 0, sx, sz, group: g, warnMat, blastMat };
    banner('QUADRANT PURGE · [2] SPATIAL SLINGSHOT!', 1300);
    alert('<b>QUADRANT PURGE!</b> Get out of the red zone: run, or <b>[2]</b> slingshot away!', 2800);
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
    g.add(mkBar(0.72));
    if (ringActive()) g.add(mkBar(ringGroup.position.y + 0.72));
    const startAngle = Math.atan2(pos.z, pos.x) - 1.2;
    g.rotation.y = -startAngle;
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'laser', t: 0, startAngle, angle: startAngle, len, group: g, beamMat };
    banner('SWEEP LASER · JUMP OR [4] I-FRAMES!', 1200);
    alert('<b>SWEEPING LASER!</b> <b>Jump</b> over it, or press <b>[4]</b> for i-frames!', 3000);
    return;
  }

  // summon evil small red bots on the upper ring
  setBossAnim('summon');
  if (bots.length < 2) {
    const baseAngle = Math.atan2(pos.z, pos.x);
    const onRing = ringActive() && pos.y >= cfg.ringY * 0.6;
    for (const off of [-0.45, 0.45]) {
      if (bots.length >= 2) break;
      const a = baseAngle + off;
      if (onRing) {
        const midR = (cfg.ringInnerR + cfg.ringOuterR) / 2;
        spawnBot(Math.cos(a) * midR, ringGroup.position.y, Math.sin(a) * midR, 1, cfg.ringInnerR + 0.4, cfg.ringOuterR - 0.5);
      } else {
        const r = Math.min(squareHalf() - 1.5, Math.max(4.5, Math.hypot(pos.x, pos.z) + 2.5));   // near you, never inside the boss
        spawnBot(Math.cos(a) * r, 0, Math.sin(a) * r, 1, 0, squareHalf() - 0.6);
      }
    }
  }
  activeAttack = { kind: 'summon', t: 0 };
  banner('SECURITY DRONES DEPLOYED!', 1100);
  alert('<b>DRONES!</b> Cut them down with your sword (<b>CLICK / F</b>).', 2200);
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
        const yUpperHit = ringActive() && Math.abs((pos.y + 0.7) - (ringGroup.position.y + 0.72)) < 0.65;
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



function startRingDrop() {
  ringDropT = 0;
  ringGroup.visible = true;
  tone(900, 120, 1.6, 'sawtooth', 0.07);            // falling whistle
  objective(pairObjective());
  alert('<b>THE RING IS COMING DOWN!</b>', RING_DROP_TIME * 1000);
}

function tickRingDrop() {
  if (ringDropT < 0) return;
  ringDropT += DT;
  const p = Math.min(1, ringDropT / RING_DROP_TIME);
  ringGroup.position.y = cfg.ringY + RING_DROP * Math.pow(1 - p, 3);   // fast fall, eases into its slot
  if (p < 1) return;
  ringDropT = -1;
  const { ringInnerR, ringOuterR, ringY } = cfg, th = cfg.ringThickness ?? 0.6;
  ringSolid = {
    min: new THREE.Vector3(-ringOuterR, ringY - th, -ringOuterR),
    max: new THREE.Vector3(ringOuterR, ringY, ringOuterR),
    oct: { cx: 0, cz: 0, innerR: ringInnerR, outerR: ringOuterR },
  };
  S.solids.push(ringSolid);
  railSolid = {
    min: new THREE.Vector3(-ringOuterR, ringY, -ringOuterR),
    max: new THREE.Vector3(ringOuterR, ringY + RAIL_H, ringOuterR),
    oct: { cx: 0, cz: 0, innerR: ringOuterR - RAIL_T, outerR: ringOuterR },
  };
  S.solids.push(railSolid);
  S.shake = Math.max(S.shake, 0.9); S.glitch = Math.max(S.glitch, 0.8);
  sfxCorrupt(); tone(70, 30, 0.6, 'sawtooth', 0.14);
  objective(pairObjective());
}

function tickButtonPairs() {
  const { pos, echo } = S;
  const temporal = Boolean(S.ds.temporalActive || S.ds.frozen);
  let litPartnerNotice = false;

  for (const pair of buttonPairs) {
    if (pair.locked || (pair.onRing && !ringActive())) continue;
    const ringY = pair.onRing ? ringGroup.position.y : 0;     // the pads' floor height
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
      if (lockedPairs === 2) startRingDrop();
      else if (lockedPairs < 4) objective(pairObjective());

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
        objective('<b>All 4 pairs locked!</b> The core is collapsing and the ring is lowering...');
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
  objective('Walk forward and grab the <b>cyber sword</b>.');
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

  if (stage === 'fold_square') {
    if (stageTimer >= 0.9 * ((cfg.squareRings ?? 4) - 2) + 0.95) {
      const half = cfg.cubeSize * ((cfg.squareRings ?? 4) + 0.5);       // 9x9 of 2 m cubes -> +-9 m
      lowerSolid.min.set(-half, -cfg.cubeHeight, -half);
      lowerSolid.max.set(half, 0, half);
      const e = half - 1.2;
      for (const [x, z] of [[0, e], [e, 0], [-e, 0]]) spawnBot(x, 0, z, 2, 0, half - 0.6);
      stage = 'duel';
      stageTimer = 0;
      $('hint').innerHTML = '<b>3 ROGUE UNITS DEPLOYED!</b> Destroy them all with your sword (<b>CLICK / F</b>) to summon the boss.';
      S.bossStatus = '<span class="locked">STAGE 2 · 3 ROGUE UNITS</span>';
      objective('Destroy the <b>3 rogue robots</b>: <b>CLICK / F</b> to swing your sword.');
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
    bossAnimTime += DT;
    if (stageTimer >= 1.5) {
      stage = 'boss_fight';
      stageTimer = 0;
      setBossAnim('idle');
    }
    return;
  }


  if (stage === 'boss_fight') {
    bossAnimTime += DT;
    tickRingDrop();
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
    ringSolid.min.y = nextY - (cfg.ringThickness ?? 0.6);
    if (railSolid) { railSolid.min.y = nextY; railSolid.max.y = nextY + RAIL_H; }
    ringSolid.max.y = nextY;
    const d = octDist(pos.x, pos.z);
    if (dy !== 0 && d + HALF_W > ringSolid.oct.innerR && d - HALF_W < ringSolid.oct.outerR && Math.abs(pos.y - prevY) < 0.35) {
      pos.y += dy;
    }
    if (nextY <= 0.001) {
      stage = 'boss_down';
      stageTimer = 0;
      emit('bossVulnerable');
      sfxSnap(); S.shake = Math.max(S.shake, 0.6);
      S.bossStatus = '<span class="open">BOSS DOWN · STRIKE WITH SWORD!</span>';
      $('hint').innerHTML = '<b>BOSS DOWN!</b> Run to the core and finish it with your cyber sword (<b>CLICK / F</b>)!';
      objective('<b>The core is exposed!</b> Run in and <b>strike it</b> with your sword (<b>CLICK / F</b>).');
    }
    return;
  }

  if (stage === 'boss_down' || stage === 'victory') {
    bossAnimTime += DT;
  }
});

// Read-only view of the fight for cosmetic features (arena decor / mood / vfx). Never mutate through this.
// stage: '' | 'intro' | 'fold_square' | 'duel' | 'fold_arena' | 'boss_fight' | 'finale_lower' | 'boss_down' | 'victory'
export function bossView() {
  return { active: !!cfg, stage, lockedPairs, ringActive: !!cfg && ringActive(), bossPos: bossArt ? bossArt.position : null };
}

// 0 = silent, 1 = duel, 2 = boss fight, 3 = finale / last pair (read by features/music.js)
export function musicIntensity() {
  if (!cfg) return 0;
  if (stage === 'duel') return 1;
  if (stage === 'fold_arena' || stage === 'boss_fight') return lockedPairs >= 3 ? 3 : 2;
  if (stage === 'finale_lower' || stage === 'boss_down') return 3;
  return 0;   // intro, unfolding, victory
}

// When you're on the floor under the ring and the camera has risen above it, fade the ring so it doesn't hide you.
function updateRingFade(dt) {
  if (!ringGroup || !ringMats.length) return;
  const bottom = ringGroup.position.y - (cfg.ringThickness ?? 0.6);
  const target = S.pos.y + 1.6 < bottom && camera.position.y > bottom - 0.05 ? 0.2 : 1;
  ringFade += (target - ringFade) * (1 - Math.exp(-10 * dt));
  for (const m of ringMats) { m.transparent = true; m.opacity = ringFade; m.depthWrite = ringFade > 0.95; }
}

export function tick(dt, t) {
  if (!cfg) return;
  updateRingFade(dt);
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
