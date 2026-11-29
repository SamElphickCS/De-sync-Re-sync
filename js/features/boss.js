// Level 4 ("Kernel Panic") Cyber Cube-Folding Boss Encounter.
// Stages:
//   0) intro       — 3x3 cube island, auto-initializes arena
//   1) fold_square — rings of cubes fold out 90 deg edge-to-edge: 3x3 -> 9x9 trimmed octagon
//   2) fold_arena  — partitioned upper octagon drops from the sky + boss rises + initial enemies deploy
//   3) boss_fight  — evade enemies with [1] temporal snap -> phase out of laser cage with [3] -> Button 1 appears
//                    on the floor (-50% boss HP + explosion) -> climbable box + higher platform + Button 2 spawn ->
//                    slingshot up with [2] -> Button 2 (-50% boss HP + explosion) -> victory -> win()
import * as THREE from 'three';
import { S } from '../state.js';
import { $ } from '../util.js';
import { on, emit } from '../events.js';
import { STEP, HALF_W } from '../config.js';
import { addArt, removeArt } from '../art.js';
import { camera } from '../scene.js';
import { damage } from '../health.js';
import { win } from '../game.js';
import { banner } from '../hud.js';
import { sfxSnap, sfxButton, sfxCorrupt } from '../audio.js';
import { octDist } from '../physics.js';
import { createAsset as createBlock } from '../../art/assets/level_block.js';
import { createAsset as createButton } from '../../art/assets/button.js';
import { createAsset as createBeacon } from '../../art/assets/beacon.js';
import { createAsset as createUplink } from '../../art/assets/uplink_beam.js';
import { createAsset as createBurst } from '../../art/assets/snap_burst.js';
import { createAsset as createSlamImpact } from '../../art/assets/slam_impact.js';
import { createAsset as createMarking } from '../../art/assets/floor_marking.js';
import { createAsset as createBossMech } from '../../art/assets/boss_mech.js';
import { createAsset as createEnemyBot } from '../../art/assets/enemy_bot.js';

const DT = STEP;
const FLOOR_BUTTON_POS = [0, 0, -7.0];
const SLINGSHOT_BOX = [5.7, 7.3, 0, 1.15, -4.5, -3.5];
const SLINGSHOT_PLAT = [3.5, 9.5, 2.1, 2.7, 2.0, 9.0];
const SLINGSHOT_BACKSTOP = [3.5, 9.5, 2.7, 4.9, 8.65, 9.0];
const HIGH_BUTTON_POS = [6.5, 2.7, 6.0];
const VICTORY_WIN_DELAY = 2.0;
const RING_DROP_HEIGHT = 32;
const RING_DROP_DUR = 1.25;
const BOT_LIFETIME = 10.0;

let cfg = null;
let stage = '';
let stageTimer = 0;
let victoryWon = false;

// Arena containers & solids
let arenaGroup = null;
let ringGroup = null;
let ringTargetY = 0;
let ringLanded = false;
let lowerSolid = null;
let ringSolid = null;
let bossSolid = null;
let foldingCubes = [];
let cubeMap = new Map();
let slingshotGroup = null;
let slingshotSolids = [];
let rampSolids = [];

const squareHalf = () => cfg.cubeSize * ((cfg.squareRings ?? 4) + 0.5);
const objective = text => emit('bossObjective', { text });
const alert = (text, ms = 2600) => emit('bossAlert', { text, ms });

// Enemies & boss
let bossArt = null;
let bossAnim = 'idle';
let bossAnimTime = 0;
let bossCharge = 0;
let bots = [];

// Progression & interactables
let usedTemporal = false;
let escapedCage = false;
let buttonsPressed = 0;
let activeButton = null;
let spentButtons = [];
let uplinks = [];
let slams = [];

// Attacks
let attackCooldown = 1.6;
let attackIndex = 0;
let activeAttack = null;
let cageSolids = [];

function spliceSolid(s) {
  if (!s) return;
  const idx = S.solids.indexOf(s);
  if (idx >= 0) S.solids.splice(idx, 1);
}

function removeBeam(beacon) {
  if (!beacon) return;
  const idx = S.beams.indexOf(beacon);
  if (idx >= 0) S.beams.splice(idx, 1);
  removeArt(beacon);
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
  emit('bossAlertClear');
  clearCageSolids();
  if (activeAttack) {
    if (activeAttack.group) disposeGroup(activeAttack.group);
    activeAttack = null;
  }
  bossCharge = 0;
}

function cleanup() {
  clearActiveAttack();
  if (bossArt) { removeArt(bossArt); bossArt = null; }
  for (const b of bots) { removeEgg(b); removeArt(b.art); }
  bots = [];
  for (const u of uplinks) removeArt(u.art);
  uplinks = [];
  for (const sl of slams) removeArt(sl.art);
  slams = [];
  if (activeButton) {
    removeArt(activeButton.art);
    removeBeam(activeButton.beacon);
    activeButton = null;
  }
  for (const art of spentButtons) removeArt(art);
  spentButtons = [];
  for (const s of slingshotSolids) spliceSolid(s);
  slingshotSolids = [];
  for (const s of rampSolids) spliceSolid(s);
  rampSolids = [];
  if (slingshotGroup) { disposeGroup(slingshotGroup); slingshotGroup = null; }
  spliceSolid(lowerSolid); lowerSolid = null;
  spliceSolid(ringSolid); ringSolid = null;
  spliceSolid(bossSolid); bossSolid = null;
  if (arenaGroup) { disposeGroup(arenaGroup); arenaGroup = null; }
  ringGroup = null;
  ringTargetY = 0;
  ringLanded = false;
  foldingCubes = [];
  cubeMap.clear();
  cfg = null;
  stage = '';
  stageTimer = 0;
  victoryWon = false;
  bossAnim = 'idle';
  bossAnimTime = 0;
  bossCharge = 0;
  usedTemporal = false;
  escapedCage = false;
  buttonsPressed = 0;
  attackCooldown = 1.6;
  attackIndex = 0;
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

// Clones a cube in the exact parent slot and rotates 90 deg around its top edge into the target slot,
// pre-rotated -90 deg inside `cell` so it lands upright with the same top floor grid texture as the 3x3!
function spawnFoldingCube({
  px, pz, tx, tz, yTop = 0, width = cfg.cubeSize, height = cfg.cubeHeight, depth = cfg.cubeSize,
  stepDist = cfg.cubeSize, delay = 0, dur = 0.45, parent = arenaGroup, onDone = null, makeArt = null,
}) {
  const dx = tx - px, dz = tz - pz;
  const dist = Math.hypot(dx, dz) || 1;
  const ex = dx / dist, ez = dz / dist;
  const hinge = new THREE.Group();
  hinge.position.set(px + ex * stepDist * 0.5, yTop, pz + ez * stepDist * 0.5);
  hinge.visible = delay <= 0;
  parent.add(hinge);

  const axis = new THREE.Vector3(-ez, 0, ex).normalize();
  const cell = new THREE.Group();
  cell.position.set(-ex * stepDist * 0.5, -height * 0.5, -ez * stepDist * 0.5);
  cell.quaternion.setFromAxisAngle(axis, -Math.PI * 0.5);
  hinge.add(cell);

  const art = makeArt
    ? makeArt()
    : addArt(createBlock({ width, height, depth, surface: 'circuit' }), cell);
  if (makeArt) cell.add(art);
  art.position.set(0, -height * 0.5, 0);

  const fc = { hinge, art, axis, t: -delay, dur, done: false, onDone };
  foldingCubes.push(fc);
  return fc;
}

function getFloorMaterials() {
  const sample = cubeMap.get('0,0');
  let capMat = null;
  let sideMat = null;
  if (sample?.traverse) {
    sample.traverse(o => {
      if (!capMat && o.isMesh && Array.isArray(o.material) && o.material.length >= 3) {
        sideMat = o.material[0]?.clone ? o.material[0].clone() : o.material[0];
        capMat = o.material[2]?.clone ? o.material[2].clone() : o.material[2];
      }
    });
  }
  if (!capMat) {
    capMat = new THREE.MeshStandardMaterial({ color: 0x0e1420, roughness: 0.42, metalness: 0.72 });
  }
  if (!sideMat) {
    sideMat = capMat.clone ? capMat.clone() : capMat;
  }
  return [capMat, sideMat];
}

function makeExtrudedCyberMesh(shape, height, cs, capMat, sideMat) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes?.position;
  const uv = geo.attributes?.uv;
  const norm = geo.attributes?.normal;
  if (pos && uv && norm) {
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(norm.getY(i)) > 0.5) {
        uv.setXY(i, pos.getX(i) / cs + 0.5, pos.getZ(i) / cs + 0.5);
      } else {
        uv.setXY(i, uv.getX(i) / cs, (pos.getY(i) + height) / cs);
      }
    }
    uv.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(geo, [capMat, sideMat]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

function clipSquareToOctagon(gx, gz, cs, octLimit) {
  const cx = gx * cs, cz = gz * cs, h = cs * 0.5;
  if (Math.abs(cx) + h + Math.abs(cz) + h <= octLimit + 1e-4) return { kind: 'full' };
  if (Math.max(0, Math.abs(cx) - h) + Math.max(0, Math.abs(cz) - h) >= octLimit - 1e-4) return { kind: 'skip' };
  const sx = Math.sign(gx) || 1, sz = Math.sign(gz) || 1;
  const f = (x, y) => octLimit - sx * (cx + x) - sz * (cz + y);
  const poly = [[-h, -h], [h, -h], [h, h], [-h, h]];
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = f(a[0], a[1]), fb = f(b[0], b[1]);
    if (fa >= -1e-6) {
      out.push(a);
      if (fb < -1e-6) {
        const t = fa / (fa - fb);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    } else if (fb >= -1e-6) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  const clean = out.filter((p, idx) => {
    const q = out[(idx + out.length - 1) % out.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5;
  });
  return clean.length >= 3 ? { kind: 'poly', pts: clean } : { kind: 'skip' };
}

function spawnFoldingCell(gx, gz, px, pz, delay, dur = 0.42, octLimit = null) {
  const cs = cfg.cubeSize, ch = cfg.cubeHeight;
  if (octLimit == null) {
    return spawnFoldingCube({ px: px * cs, pz: pz * cs, tx: gx * cs, tz: gz * cs, delay, dur });
  }
  const res = clipSquareToOctagon(gx, gz, cs, octLimit);
  if (res.kind === 'skip') return null;
  if (res.kind === 'full') {
    return spawnFoldingCube({ px: px * cs, pz: pz * cs, tx: gx * cs, tz: gz * cs, delay, dur });
  }
  return spawnFoldingCube({
    px: px * cs, pz: pz * cs, tx: gx * cs, tz: gz * cs, delay, dur,
    makeArt: () => {
      const g = new THREE.Group();
      if (typeof THREE.ExtrudeGeometry !== 'function' || typeof THREE.Shape !== 'function') return g;
      const shape = new THREE.Shape();
      shape.moveTo(res.pts[0][0], res.pts[0][1]);
      for (let i = 1; i < res.pts.length; i++) shape.lineTo(res.pts[i][0], res.pts[i][1]);
      shape.closePath();
      const [capMat, sideMat] = getFloorMaterials();
      const mesh = makeExtrudedCyberMesh(shape, ch, cs, capMat, sideMat);
      mesh.position.y = ch;
      g.add(mesh);
      return g;
    },
  });
}

function getHazardMaterial() {
  const sample = createBlock({ width: 1, height: 1, depth: 1, surface: 'hazard' });
  let mat = null;
  if (sample?.traverse) {
    sample.traverse(o => {
      if (!mat && o.isMesh) {
        const src = Array.isArray(o.material) ? (o.material[2] || o.material[0]) : o.material;
        if (src) mat = src.clone ? src.clone() : src;
      }
      if (o.geometry?.dispose) o.geometry.dispose();
    });
  }
  return mat || new THREE.MeshStandardMaterial({ color: 0xff9800, roughness: 0.45, metalness: 0.6 });
}

function addRamp({ cx, y, cz, dirX, dirZ, width = 1.4, length = 1.6, height = 1.2, parent = arenaGroup, worldY = y }) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const dx = dirX / len, dz = dirZ / len;
  const halfLen = length * 0.5, halfWid = width * 0.5;

  if (typeof THREE.ExtrudeGeometry === 'function' && typeof THREE.Shape === 'function') {
    const shape = new THREE.Shape();
    shape.moveTo(-halfLen, 0);
    shape.lineTo(halfLen, 0);
    shape.lineTo(halfLen, height);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.translate(0, 0, -halfWid);
    const uv = geo.attributes?.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + 0.5, uv.getY(i) * 0.5);
      uv.needsUpdate = true;
    }
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(geo, getHazardMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    if (typeof THREE.EdgesGeometry === 'function' && typeof THREE.LineSegments === 'function') {
      const edgeMat = new THREE.LineBasicMaterial({ color: 0xffb800, transparent: true, opacity: 0.75 });
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat));
    }
    g.position.set(cx, y, cz);
    g.rotation.y = Math.atan2(-dz, dx);
    parent.add(g);
  }

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      const px = cx + su * halfLen * dx + sv * halfWid * (-dz);
      const pz = cz + su * halfLen * dz + sv * halfWid * dx;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
  }
  const solid = {
    min: new THREE.Vector3(minX, worldY, minZ),
    max: new THREE.Vector3(maxX, worldY + height, maxZ),
    ramp: { cx, cz, dirX: dx, dirZ: dz, halfLen, halfWid, y0: worldY, h: height },
  };
  S.solids.push(solid);
  rampSolids.push(solid);
  return solid;
}

function makePartitionedOctagonRing(innerR, outerR, height, cs, diagGap) {
  const g = new THREE.Group();
  if (typeof THREE.ExtrudeGeometry !== 'function' || typeof THREE.Shape !== 'function') return g;
  const s = Math.SQRT1_2;
  const t = Math.tan(Math.PI / 8);
  const pts = [
    [(outerR + diagGap) * s, -(outerR - diagGap) * s],
    [outerR, -outerR * t],
    [outerR, outerR * t],
    [(outerR + diagGap) * s, (outerR - diagGap) * s],
    [(innerR + diagGap) * s, (innerR - diagGap) * s],
    [innerR, innerR * t],
    [innerR, -innerR * t],
    [(innerR + diagGap) * s, -(innerR - diagGap) * s],
  ];
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();

  const [capMat, sideMat] = getFloorMaterials();
  for (let k = 0; k < 4; k++) {
    const secGroup = new THREE.Group();
    secGroup.rotation.y = k * Math.PI * 0.5;
    const mesh = makeExtrudedCyberMesh(shape, height, cs, capMat, sideMat);
    secGroup.add(mesh);
    if (typeof THREE.EdgesGeometry === 'function' && typeof THREE.LineSegments === 'function') {
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.45 });
      secGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), edgeMat));
    }
    g.add(secGroup);
  }
  return g;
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

// Rare easter egg: random robot briefly flashes a decal over its head.
const EGG_MEAN_INTERVAL = 100, EGG_TIME = 0.1, EGG_IMG = 'media/bot_decal_07.jpg';
let eggTex = null;
if (typeof THREE.TextureLoader === 'function') {
  new THREE.TextureLoader().load(EGG_IMG, t => { t.colorSpace = THREE.SRGBColorSpace; eggTex = t; }, undefined, () => {});
}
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

function spawnBot(x, y, z, hp = 2) {
  const art = addArt(createEnemyBot());
  art.position.set(x, y, z);
  const bot = {
    x, y, z,
    vx: 0, vz: 0,
    yaw: Math.PI,
    hp, maxHp: hp,
    life: 0,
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

function clampBotPos(x, z, bound) {
  let bx = Math.max(-bound, Math.min(bound, x));
  let bz = Math.max(-bound, Math.min(bound, z));
  const diag = Math.abs(bx) + Math.abs(bz);
  const diagMax = bound * Math.SQRT2;
  if (diag > diagMax) {
    const excess = (diag - diagMax) * 0.5;
    bx -= Math.sign(bx) * excess;
    bz -= Math.sign(bz) * excess;
  }
  return [bx, bz];
}

function tickBots(dt) {
  maybeTriggerEgg(dt);
  const { pos } = S;
  const maxBound = squareHalf() - 0.8;
  for (let i = bots.length - 1; i >= 0; i--) {
    const b = bots[i];
    b.animTime += dt;
    if (b.egg) tickEgg(b, dt);
    if (!b.dead) {
      b.life += dt;
      if (b.life >= BOT_LIFETIME) {
        b.dead = true;
        b.deadTimer = 0;
        spawnBurst(b.x, b.y + 0.9, b.z, 0.45);
      }
    }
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
      [b.x, b.z] = clampBotPos(b.x + b.vx * dt, b.z + b.vz * dt, maxBound);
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
          const spd = 4.1;
          const step = Math.min(spd * dt, Math.max(0, dist - 1.1));
          const [nx, nz] = clampBotPos(b.x + (dx / dist) * step, b.z + (dz / dist) * step, maxBound);
          if (Math.hypot(nx, nz) >= 2.6) {
            b.x = nx; b.z = nz;
          } else {
            // Slide tangentially around the center boss core
            const tLen = Math.hypot(-dz, dx) || 1;
            const sign = ((pos.x * -dz + pos.z * dx) >= 0) ? 1 : -1;
            [b.x, b.z] = clampBotPos(b.x + ((-dz / tLen) * sign) * spd * dt, b.z + ((dx / tLen) * sign) * spd * dt, maxBound);
          }
          b.art.userData.state.anim = 'run';
          b.art.userData.state.speed = spd;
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

function addArenaBlock(box, surface, parent) {
  const [x0, x1, y0, y1, z0, z1] = box;
  const art = addArt(createBlock({ width: x1 - x0, height: y1 - y0, depth: z1 - z0, surface }), parent);
  art.position.set((x0 + x1) * 0.5, y0, (z0 + z1) * 0.5);
  const solid = { min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) };
  S.solids.push(solid);
  slingshotSolids.push(solid);
  return art;
}

function spawnBurst(x, y, z, life = 0.6) {
  const burst = addArt(createBurst());
  burst.position.set(x, y, z);
  S.afterimages.push({ art: burst, life, max: life, kind: 'burst' });
}

function spawnBossExplosion(btn) {
  const start = new THREE.Vector3(btn.x, btn.y + 0.5, btn.z);
  const end = new THREE.Vector3(0, 4.2, 0);
  const art = addArt(createUplink({ depth: start.distanceTo(end) }));
  art.position.copy(start.clone().lerp(end, 0.5));
  art.lookAt(end);
  art.userData.state.t = 0;
  uplinks.push({ art, t: 0 });

  const slam = addArt(createSlamImpact({ width: 7.5, height: 8.5, depth: 7.5 }));
  slam.position.set(0, 0.05, 0);
  slam.userData.state = { phase: 'impact', t: 0 };
  slams.push({ art: slam, t: 0 });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    spawnBurst(Math.cos(a) * 1.6, 1.5 + i * 1.1, Math.sin(a) * 1.6);
  }
}

function spawnButton(idx, [x, y, z]) {
  const art = addArt(createButton(), arenaGroup);
  art.position.set(x, y, z);
  const beacon = addArt(createBeacon({ color: 'amber' }), arenaGroup);
  beacon.position.set(x, y, z);
  S.beams.push(beacon);
  spawnBurst(x, y + 0.1, z);
  activeButton = { idx, x, y, z, art, beacon, pressed: false };
}

function spawnFloorButton() {
  if (activeButton || buttonsPressed > 0) return;
  spawnButton(1, FLOOR_BUTTON_POS);
  sfxSnap();
  const msg = '<b>Button 1 revealed!</b> Step on the amber button on the main platform to blast the boss.';
  $('hint').innerHTML = msg;
  objective(msg);
  alert('<b>BUTTON 1 ONLINE!</b> Hit the amber button on the arena floor!', 2400);
}

function spawnSlingshotStage() {
  slingshotGroup = new THREE.Group();
  arenaGroup.add(slingshotGroup);

  addArenaBlock(SLINGSHOT_BOX, 'hazard', slingshotGroup);
  const arrow = addArt(createMarking({ kind: 'arrow', width: 1.6, depth: 3.0 }), slingshotGroup);
  arrow.position.set(6.5, 0.03, -7.5);

  addArenaBlock(SLINGSHOT_PLAT, 'circuit', slingshotGroup);
  addArenaBlock(SLINGSHOT_BACKSTOP, 'firewall', slingshotGroup);

  spawnBurst((SLINGSHOT_BOX[0] + SLINGSHOT_BOX[1]) * 0.5, 0.2, (SLINGSHOT_BOX[4] + SLINGSHOT_BOX[5]) * 0.5);
  spawnBurst((SLINGSHOT_PLAT[0] + SLINGSHOT_PLAT[1]) * 0.5, SLINGSHOT_PLAT[3], (SLINGSHOT_PLAT[4] + SLINGSHOT_PLAT[5]) * 0.5);
  spawnButton(2, HIGH_BUTTON_POS);

  const msg = '<b>Higher platform spawned!</b> Jump onto the hazard box, press <b>[2]</b> to pin, drop down behind it, and press <b>[2]</b> again to slingshot up to the final button!';
  $('hint').innerHTML = msg;
  objective(msg);
  S.bossStatus = '<span class="open">BUTTONS 1/2 · SLINGSHOT TO UPPER PLATFORM</span>';
}

function spawnBossDrones(count = 2) {
  const { pos } = S;
  const baseAngle = Math.atan2(pos.z, pos.x);
  const maxR = squareHalf() - 1.5;
  for (let i = 0; i < count && bots.length < 2; i++) {
    const a = baseAngle + (i === 0 ? -0.55 : 0.55);
    const r = Math.min(maxR, Math.max(5.2, Math.hypot(pos.x, pos.z) + 2.5));
    spawnBot(Math.cos(a) * r, 0, Math.sin(a) * r, 1);
  }
}

function transitionToUnfold() {
  stage = 'fold_square';
  stageTimer = 0;
  const cs = cfg.cubeSize, N = cfg.squareRings ?? 4;
  const octLimit = squareHalf() * Math.SQRT2;
  const r2Half = cs * 2.5;
  lowerSolid.min.set(-r2Half, -cfg.cubeHeight, -r2Half);
  lowerSolid.max.set(r2Half, 0, r2Half);
  for (let n = 2; n <= N; n++) {
    const base = (n - 2) * 0.9;
    for (let g = -(n - 1); g <= n - 1; g++) {
      const edges = [[n, g, n - 1, g], [-n, g, -(n - 1), g], [g, n, g, n - 1], [g, -n, g, -(n - 1)]];
      const delay = base + (((g % 3) + 3) % 3) * 0.07;
      for (const [tx, tz, px, pz] of edges) {
        spawnFoldingCell(tx, tz, px, pz, delay, 0.42, octLimit);
      }
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      spawnFoldingCell(sx * n, sz * n, sx * n, sz * (n - 1), base + 0.48, 0.42, octLimit);
    }
  }
  sfxSnap();
  $('hint').innerHTML = 'Arena expanding... Prepare for the boss!';
  S.bossStatus = '<span class="locked">ARENA UNFOLDING</span>';
  objective('The arena is unfolding... get ready for the boss.');
}

function transitionToBossArena() {
  stage = 'fold_arena';
  stageTimer = 0;

  // Partitioned 4-section upper octagon ring: 1.5 blocks above the inner 9x9, inner diameter 13, outer diameter 19
  const cs = cfg.cubeSize;
  const ch = cfg.cubeHeight;
  const ringY = (cfg.ringHeightBlocks ?? 1.5) * ch;
  const ringInnerR = ((cfg.ringInnerDiam ?? 13) * 0.5) * cs;
  const ringOuterR = ((cfg.ringOuterDiam ?? 19) * 0.5) * cs;
  const diagGap = (cfg.ringGapWidth ?? 5.0) * 0.5;
  ringTargetY = ringY;
  ringLanded = false;
  ringGroup = makePartitionedOctagonRing(ringInnerR, ringOuterR, ch, cs, diagGap);
  ringGroup.position.y = ringY + RING_DROP_HEIGHT;
  arenaGroup.add(ringGroup);

  ringSolid = {
    min: new THREE.Vector3(-ringOuterR, ringY - ch, -ringOuterR),
    max: new THREE.Vector3(ringOuterR, ringY, ringOuterR),
    oct: { cx: 0, cz: 0, innerR: ringInnerR, outerR: ringOuterR, diagGap },
  };
  S.solids.push(ringSolid);

  // Smaller launch ramps aligned flush with all 4 lower cardinal edges & all 8 upper diagonal cut edges
  const RAMP_W = 1.4, RAMP_L = 1.6, RAMP_H = 1.2, halfLen = RAMP_L * 0.5;
  const lowerEdge = squareHalf() - halfLen;
  for (const sgn of [-1, 1]) {
    addRamp({ cx: sgn * lowerEdge, y: 0, cz: 0, dirX: sgn, dirZ: 0, width: RAMP_W, length: RAMP_L, height: RAMP_H });
    addRamp({ cx: 0, y: 0, cz: sgn * lowerEdge, dirX: 0, dirZ: sgn, width: RAMP_W, length: RAMP_L, height: RAMP_H });
  }

  const s = Math.SQRT1_2;
  const midR = (ringInnerR + ringOuterR) * 0.5;
  const off = diagGap + halfLen;
  const a = (midR + off) * s;
  const b = (midR - off) * s;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addRamp({ cx: sx * a, y: 0, cz: sz * b, dirX: -sx * s, dirZ: sz * s, width: RAMP_W, length: RAMP_L, height: RAMP_H, parent: ringGroup, worldY: ringY });
      addRamp({ cx: sx * b, y: 0, cz: sz * a, dirX: sx * s, dirZ: -sz * s, width: RAMP_W, length: RAMP_L, height: RAMP_H, parent: ringGroup, worldY: ringY });
    }
  }

  bossArt = addArt(createBossMech());
  bossArt.position.set(0, 0, 0);
  setBossAnim('rise');
  bossSolid = {
    min: new THREE.Vector3(-2.1, 0, -2.1),
    max: new THREE.Vector3(2.1, 8.8, 2.1),
  };
  S.solids.push(bossSolid);

  spawnBot(5.5, 0, 5.5, 2);
  spawnBot(-5.5, 0, 5.5, 2);

  sfxSnap();
  S.glitch = 0.9;
  const msg = '<b>Avoid the enemies with [1]:</b> press <b>[1]</b> to drop your echo, move away, then press <b>[1]</b> / <b>[Q]</b> to snap!';
  $('hint').innerHTML = msg;
  objective(msg);
  S.bossStatus = '<span class="locked">KERNEL CORE ONLINE · BUTTONS 0/2</span>';
  emit('bossShow', { name: 'KERNEL CORE' });
}

on('snap', ({ rubberband }) => {
  if (!cfg || rubberband || usedTemporal) return;
  if (stage !== 'fold_arena' && stage !== 'boss_fight') return;
  usedTemporal = true;
  if (!escapedCage) {
    if (!activeAttack) attackCooldown = Math.min(attackCooldown, 0.45);
    const msg = '<b>Cage incoming!</b> When boxed in, press <b>[3]</b> to phase out through the laser walls.';
    $('hint').innerHTML = msg;
    objective(msg);
  }
});

function startNextAttack() {
  let kind;
  if (!usedTemporal) {
    kind = bots.length === 0 ? 'summon' : (attackIndex++ % 2 === 0 ? 'laser' : 'quadrant');
  } else if (!escapedCage) {
    kind = 'cage';
  } else {
    const order = ['quadrant', 'laser', 'cage', 'summon'];
    kind = order[attackIndex++ % order.length];
  }
  const { pos } = S;
  const half = squareHalf();

  if (kind === 'cage') {
    setBossAnim('cage');
    const floorY = slingshotGroup && pos.y >= 2.0 ? SLINGSHOT_PLAT[3] : 0;
    const r = 1.75, th = 0.28, h = 3.6;
    let cx = Math.max(-(half - r - 0.5), Math.min(half - r - 0.5, pos.x));
    let cz = Math.max(-(half - r - 0.5), Math.min(half - r - 0.5, pos.z));
    if (floorY === 0 && Math.hypot(cx, cz) < 3.4) {
      const len = Math.hypot(cx, cz) || 1;
      cx = (cx / len) * 3.6;
      cz = (cz / len) * 3.6;
    }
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
    const killMat = new THREE.MeshBasicMaterial({ color: 0xff3d7f, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const killBeam = new THREE.Group(); killBeam.material = killMat;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const m = new THREE.Mesh(beamGeo, killMat);
      m.position.set(cx - r + (i + 0.5) * (2 * r / 6), floorY + 5, cz - r + (j + 0.5) * (2 * r / 6)); m.scale.set(0.07, 10, 0.07);
      killBeam.add(m);
    }
    g.add(killBeam);
    arenaGroup.add(g);

    const wasInside = Math.abs(pos.x - cx) < r && Math.abs(pos.z - cz) < r;
    sfxCorrupt();
    activeAttack = { kind: 'cage', t: 0, cx, floorY, cz, r, wasInside, group: g, warnMat, killBeam };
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
    const size = half + 0.5;
    const warn = new THREE.Mesh(new THREE.PlaneGeometry(size, size), warnMat);
    warn.rotation.x = -Math.PI * 0.5;
    warn.position.set(sx * size * 0.5, 0.06, sz * size * 0.5);
    g.add(warn);
    const blast = new THREE.Mesh(new THREE.BoxGeometry(size, 14, size), blastMat);
    blast.position.set(sx * size * 0.5, 6.5, sz * size * 0.5);
    g.add(blast);
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'quadrant', t: 0, sx, sz, group: g, warnMat, blastMat };
    banner('QUADRANT PURGE · MOVE OUT!', 1300);
    alert('<b>QUADRANT PURGE!</b> Get out of the red zone!', 2800);
    return;
  }

  if (kind === 'laser') {
    setBossAnim('laser');
    const g = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.35, depthWrite: false });
    const len = half + 1.0;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, 0.22), beamMat);
    bar.position.set(len * 0.5, 0.72, 0);
    g.add(bar);
    const startAngle = Math.atan2(pos.z, pos.x) - 1.2;
    g.rotation.y = -startAngle;
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'laser', t: 0, startAngle, angle: startAngle, len, group: g, beamMat };
    banner('SWEEP LASER · JUMP OVER IT!', 1200);
    alert('<b>SWEEPING LASER!</b> <b>Jump</b> over it, or press <b>[4]</b> for i-frames!', 3000);
    return;
  }

  setBossAnim('summon');
  spawnBossDrones(2);
  activeAttack = { kind: 'summon', t: 0 };
  banner('SECURITY DRONES DEPLOYED!', 1100);
  alert(usedTemporal ? '<b>DRONES!</b> Evade them until they despawn!' : '<b>DRONES!</b> Use <b>[1]</b> twice to snap away from them!', 2200);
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
    const inside = Math.abs(pos.x - activeAttack.cx) < activeAttack.r - 0.15 &&
      Math.abs(pos.z - activeAttack.cz) < activeAttack.r - 0.15 &&
      pos.y >= activeAttack.floorY - 0.5 && pos.y <= activeAttack.floorY + 5.0;
    if (t < 2.6) {
      activeAttack.warnMat.opacity = 0.22 + 0.22 * Math.sin(t * 14);
      if (inside) activeAttack.wasInside = true;
      else if (activeAttack.wasInside && usedTemporal && !escapedCage && S.ds.underclockThinWall) {
        escapedCage = true;
        spawnFloorButton();
      }
    } else if (t < 3.05) {
      activeAttack.killBeam.material.opacity = 0.72;
      if (inside && damage(35, 'LASERED IN CAGE')) return;
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = escapedCage ? 2.0 : 1.1;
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
      attackCooldown = 1.8;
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
        if (perp < 0.42 && yLowerHit && damage(25, 'LASERED')) return;
      }
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = 1.8;
    }
    return;
  }

  if (activeAttack.kind === 'summon' && activeAttack.t >= 1.0) {
    clearActiveAttack();
    setBossAnim('idle');
    attackCooldown = 1.8;
  }
}

function tickActiveButton() {
  if (!activeButton || activeButton.pressed) return;
  const { pos } = S;
  const btn = activeButton;
  const hit = Math.hypot(pos.x - btn.x, pos.z - btn.z) < 1.15 && Math.abs(pos.y - btn.y) < 1.1;
  if (!hit) return;

  btn.pressed = true;
  btn.art.userData.state.pressed = true;
  removeBeam(btn.beacon);
  btn.beacon = null;
  spentButtons.push(btn.art);
  activeButton = null;

  buttonsPressed++;
  const hp = Math.max(0, (2 - buttonsPressed) / 2);
  spawnBossExplosion(btn);
  sfxSnap();
  S.glitch = 0.95;
  if (bossArt) bossArt.userData.state.hpRatio = hp;
  emit('bossHit', { hp, buttons: buttonsPressed, total: 2 });

  if (buttonsPressed === 1) {
    setBossAnim('hit');
    banner('CORE BLASTED · 50% HP!', 1300);
    spawnSlingshotStage();
  } else {
    clearActiveAttack();
    for (const bot of bots) { removeEgg(bot); removeArt(bot.art); }
    bots = [];
    setBossAnim('defeated');
    spliceSolid(bossSolid); bossSolid = null;
    stage = 'victory';
    stageTimer = 0;
    victoryWon = false;
    emit('bossDeath', { x: 0, y: 0, z: 0 });
    S.bossStatus = '<span class="open">KERNEL PURGED</span>';
    $('hint').innerHTML = '<b>BOSS DESTROYED!</b>';
    objective('<b>Kernel Core destroyed!</b>');
  }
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

  S.bossStatus = '<span class="locked">ARENA INITIALIZING</span>';
  objective('Stand by — the arena is unfolding...');
});

on('step', () => {
  if (!cfg || S.state !== 'play') return;
  const { pos } = S;
  stageTimer += DT;

  tickFoldingCubes(DT);

  if (stage === 'intro') {
    if (stageTimer >= 0.35) transitionToUnfold();
    return;
  }

  if (stage === 'fold_square') {
    // Expand floor collision ring-by-ring as cubes unfold and clamp player inside solid tiles
    const cs = cfg.cubeSize, N = cfg.squareRings ?? 4;
    const activeRing = Math.min(N, 2 + Math.floor(stageTimer / 0.9));
    const curHalf = cs * (activeRing + 0.5);
    lowerSolid.min.set(-curHalf, -cfg.cubeHeight, -curHalf);
    lowerSolid.max.set(curHalf, 0, curHalf);
    const limit = curHalf - HALF_W - 0.1;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));
    if (activeRing === N) {
      const diag = Math.abs(pos.x) + Math.abs(pos.z);
      const diagMax = limit * Math.SQRT2;
      if (diag > diagMax) {
        const excess = (diag - diagMax) * 0.5;
        pos.x -= Math.sign(pos.x) * excess;
        pos.z -= Math.sign(pos.z) * excess;
      }
    }
    if (pos.y < 0) { pos.y = 0; S.vel.y = 0; S.grounded = true; }

    if (stageTimer >= 0.9 * (N - 2) + 0.95) {
      const half = squareHalf();
      lowerSolid.min.set(-half, -cfg.cubeHeight, -half);
      lowerSolid.max.set(half, 0, half);
      lowerSolid.oct = { cx: 0, cz: 0, innerR: 0, outerR: half };
      transitionToBossArena();
    }
    return;
  }

  if (stage === 'fold_arena') {
    bossAnimTime += DT;
    const p = Math.min(1, stageTimer / RING_DROP_DUR);
    const ease = 1 - Math.pow(1 - p, 3);
    if (ringGroup) {
      ringGroup.position.y = ringTargetY + RING_DROP_HEIGHT * (1 - ease);
      if (p >= 1 && !ringLanded) {
        ringLanded = true;
        S.shake = Math.max(S.shake, 0.3);
        sfxSnap();
      }
    }
    if (stageTimer >= 1.5) {
      if (ringGroup) ringGroup.position.y = ringTargetY;
      stage = 'boss_fight';
      stageTimer = 0;
      setBossAnim('idle');
    }
    return;
  }

  if (stage === 'boss_fight') {
    bossAnimTime += DT;
    tickActiveButton();
    if (stage !== 'boss_fight') return;
    tickBots(DT);
    if (S.state !== 'play') return;
    tickAttacks(DT);
    return;
  }

  if (stage === 'victory') {
    bossAnimTime += DT;
    if (!victoryWon && stageTimer >= VICTORY_WIN_DELAY) {
      victoryWon = true;
      win();
    }
  }
});

// Read-only view of the fight for cosmetic features (arena decor / mood / vfx). Never mutate through this.
// stage: '' | 'intro' | 'fold_square' | 'fold_arena' | 'boss_fight' | 'victory'
export function bossView() {
  return { active: !!cfg, stage, lockedPairs: buttonsPressed, ringActive: Boolean(ringGroup), bossPos: bossArt ? bossArt.position : null };
}

// 0 = silent, 2 = boss fight, 3 = final button phase (read by features/music.js)
export function musicIntensity() {
  if (!cfg) return 0;
  if (stage === 'fold_arena' || stage === 'boss_fight') return buttonsPressed >= 1 ? 3 : 2;
  return 0;
}

export function tick(dt) {
  if (!cfg) return;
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
  slams = slams.filter(sl => {
    sl.t += dt;
    if (sl.t >= 0.65) { removeArt(sl.art); return false; }
    sl.art.userData.state.phase = sl.t < 0.35 ? 'impact' : 'fade';
    sl.art.userData.state.t = sl.t < 0.35 ? sl.t : sl.t - 0.35;
    return true;
  });
}

// test hook
window.__oosBoss = {
  get stage() { return stage; },
  get usedTemporal() { return usedTemporal; },
  get escapedCage() { return escapedCage; },
  get buttonsPressed() { return buttonsPressed; },
  get activeButton() { return activeButton ? { idx: activeButton.idx, x: activeButton.x, y: activeButton.y, z: activeButton.z } : null; },
  get slingshotActive() { return Boolean(slingshotGroup); },
  get lowerSolid() { return lowerSolid; },
  get activeAttack() { return activeAttack ? { kind: activeAttack.kind, cx: activeAttack.cx, cz: activeAttack.cz, r: activeAttack.r, t: activeAttack.t } : null; },
  get botCount() { return bots.length; },
};
