// Level 4 ("Kernel Panic") Cyber Cube-Folding Boss Encounter.
// Stages:
//   0) intro       — 3x3 cube island, auto-initializes arena
//   1) fold_square — rings of cubes fold out 90 deg edge-to-edge: 3x3 -> 9x9 trimmed octagon
//   2) fold_arena  — partitioned upper octagon + outer laser fence drop from the sky with 4 button pairs + boss rises
//   3) boss_fight  — launch up with [2], press each quadrant's button pair in quick succession via [1] temporal snap
//                    (each quadrant deals 25% boss HP once and restores full player health) while evading attacks
//                    and periodic drones (4 on lower level, 2 on your upper quadrant every 10 s, 5 s lifetime) -> win()
import * as THREE from 'three';
import { S } from '../state.js';
import { $ } from '../util.js';
import { on, emit } from '../events.js';
import { STEP, HALF_W, HEIGHT } from '../config.js';
import { addArt, removeArt } from '../art.js';
import { camera } from '../scene.js';
import { damage, heal, MAX_HP } from '../health.js';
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
import { createAsset as createBossMech } from '../../art/assets/boss_mech.js';
import { createBossLaser } from './boss_laser.js';
import { createAsset as createEnemyBot } from '../../art/assets/enemy_bot.js';

const VICTORY_WIN_DELAY = 2.0;
const RING_DROP_HEIGHT = 32;
const RING_DROP_DUR = 1.25;
const BOT_LIFETIME = 5.0;
const BOT_SPAWN_INTERVAL = 10.0;
const PAIR_PRESS_WINDOW = 0.81;
const QUAD_WARN_DUR = 4.5;
const QUAD_ROT = { E: 0, N: Math.PI * 0.5, W: Math.PI, S: -Math.PI * 0.5 };
const GAP_ROT = { SE: 0, NE: Math.PI * 0.5, NW: Math.PI, SW: -Math.PI * 0.5 };

let cfg = null;
let stage = '';
let stageTimer = 0;
let victoryWon = false;

// Arena containers & solids
let arenaGroup = null;
let ringGroup = null;
let ringTargetY = 0;
let ringLanded = false;
let ringInnerR = 13;
let ringOuterR = 20;
let ringDiagGap = 2.5;
let lowerSolid = null;
let ringSolid = null;
let fenceSolid = null;
let bossSolid = null;
let foldingCubes = [];
let cubeMap = new Map();

const squareHalf = () => cfg.cubeSize * ((cfg.squareRings ?? 4) + 0.5);
const is2P = () => S.playerMode === 'two';
const objective = text => emit('bossObjective', { text });
const alert = (text, ms = 2600) => emit('bossAlert', { text, ms });

// Enemies & boss
let bossArt = null;
let bossCore = null;          // the mech's glowing reactor core (the laser fires from it)
const LASER_CHARGE = 1.4, LASER_FIRE = 7.0, LASER_END = 0.5;   // seconds
const LASER_W_MAX = 0.85, LASER_W_ACC = 1.6;                  // homing turn rate (rad/s) and turn acceleration (rad/s²)
const LASER_HIT_R = 1.35;                                      // impact radius on the ring (m)
const LASER_GRACE = 1.6;                                       // s without homing or damage after a hit
const LASER_LOST = 1.5;                                        // s the beam loses you after a temporal snap

// Snapping back to your echo desyncs you from the laser's tracking: it loses its lock and keeps sweeping the
// wrong way at full speed for a moment. That's the intended counter to the homing laser.
on('snap', () => {
  const a = activeAttack;
  if (!a || a.kind !== 'laser' || a.t < LASER_CHARGE || a.t >= LASER_CHARGE + LASER_FIRE) return;
  const pa = Math.atan2(S.pos.z, S.pos.x);
  const away = Math.atan2(Math.sin(a.angle - pa), Math.cos(a.angle - pa)) >= 0 ? 1 : -1;
  a.omega = away * LASER_W_MAX;
  a.graceUntil = a.t + LASER_LOST;
  emit('bossLaserLost');
});
const laserFrom = new THREE.Vector3(), laserTo = new THREE.Vector3();
let bossAnim = 'idle';
let bossAnimTime = 0;
let bossCharge = 0;
let bossLaunchCd = 0;
let bots = [];
let botSpawnTimer = BOT_SPAWN_INTERVAL;
let frameDriven = false;

// Progression & interactables
let buttonPairs = [];
let pairsLocked = 0;
let uplinks = [];
let slams = [];

// Attacks
let attackCooldown = 1.6;
let attackIndex = 0;
let activeAttack = null;
let cageSolids = [];
let shownPopups = new Set();

function showPopupOnce(id, opts) {
  if (shownPopups.has(id)) return;
  shownPopups.add(id);
  emit('bossPopup', { id, ...opts });
}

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
    if (activeAttack.laser) { activeAttack.laser.dispose(); activeAttack.group = null; }
    if (activeAttack.group) disposeGroup(activeAttack.group);
    activeAttack = null;
  }
  bossCharge = 0;
}

function cleanup() {
  clearActiveAttack();
  if (bossArt) { removeArt(bossArt); bossArt = null; bossCore = null; }
  for (const b of bots) { removeEgg(b); removeArt(b.art); }
  bots = [];
  for (const u of uplinks) removeArt(u.art);
  uplinks = [];
  for (const sl of slams) removeArt(sl.art);
  slams = [];
  for (const p of buttonPairs) {
    removeArt(p.a.art); removeBeam(p.a.beacon);
    removeArt(p.b.art); removeBeam(p.b.beacon);
  }
  buttonPairs = [];
  pairsLocked = 0;
  spliceSolid(lowerSolid); lowerSolid = null;
  spliceSolid(ringSolid); ringSolid = null;
  spliceSolid(fenceSolid); fenceSolid = null;
  spliceSolid(bossSolid); bossSolid = null;
  if (arenaGroup) { disposeGroup(arenaGroup); arenaGroup = null; }
  ringGroup = null;
  ringTargetY = 0;
  ringLanded = false;
  ringInnerR = 13;
  ringOuterR = 20;
  ringDiagGap = 2.5;
  foldingCubes = [];
  cubeMap.clear();
  cfg = null;
  stage = '';
  stageTimer = 0;
  victoryWon = false;
  bossAnim = 'idle';
  bossAnimTime = 0;
  bossCharge = 0;
  bossLaunchCd = 0;
  botSpawnTimer = BOT_SPAWN_INTERVAL;
  attackCooldown = 1.6;
  attackIndex = 0;
  shownPopups.clear();
  S.bossPopup = false;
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

function makeRingSectionShape(innerR, outerR, diagGap) {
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
  return shape;
}

function makeLowerWedgeShape(half) {
  const s = Math.SQRT1_2;
  const t = Math.tan(Math.PI / 8);
  const pts = [
    [0, 0],
    [half * s, -half * s],
    [half, -half * t],
    [half, half * t],
    [half * s, half * s],
  ];
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  return shape;
}

function makeRingGapShape(innerR, outerR, diagGap) {
  const s = Math.SQRT1_2;
  const pts = [
    [(innerR + diagGap) * s, (innerR - diagGap) * s],
    [(outerR + diagGap) * s, (outerR - diagGap) * s],
    [(outerR - diagGap) * s, (outerR + diagGap) * s],
    [(innerR - diagGap) * s, (innerR + diagGap) * s],
  ];
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  return shape;
}

function makeOuterLaserFence(outerR, height, diagGap) {
  const g = new THREE.Group();
  const s = Math.SQRT1_2;
  const t = Math.tan(Math.PI / 8);
  const rimPts = [
    [(outerR + diagGap) * s, -(outerR - diagGap) * s],
    [outerR, -outerR * t],
    [outerR, outerR * t],
    [(outerR + diagGap) * s, (outerR - diagGap) * s],
  ];
  const laserMat = new THREE.MeshBasicMaterial({ color: 0x00b4ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const paneMat = new THREE.MeshBasicMaterial({ color: 0x00b4ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
  const postMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const postGeo = new THREE.BoxGeometry(0.08, height, 0.08);
  for (let k = 0; k < 4; k++) {
    const secFence = new THREE.Group();
    secFence.rotation.y = k * Math.PI * 0.5;
    for (let i = 0; i < rimPts.length - 1; i++) {
      const [ax, az] = rimPts[i], [bx, bz] = rimPts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const seg = new THREE.Group();
      seg.position.set((ax + bx) * 0.5, 0, (az + bz) * 0.5);
      seg.rotation.y = Math.atan2(-(bz - az), bx - ax);
      const barGeo = new THREE.BoxGeometry(len, 0.055, 0.055);
      for (const yBar of [0.35, 0.85, 1.35, 1.85]) {
        const bar = new THREE.Mesh(barGeo, laserMat);
        bar.position.y = yBar;
        seg.add(bar);
      }
      const pane = new THREE.Mesh(new THREE.BoxGeometry(len, height - 0.1, 0.03), paneMat);
      pane.position.y = height * 0.5;
      seg.add(pane);
      secFence.add(seg);
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(ax, height * 0.5, az);
      secFence.add(post);
    }
    const lastPt = rimPts[rimPts.length - 1];
    const endPost = new THREE.Mesh(postGeo, postMat);
    endPost.position.set(lastPt[0], height * 0.5, lastPt[1]);
    secFence.add(endPost);
    g.add(secFence);
  }
  return g;
}

function makePartitionedOctagonRing(innerR, outerR, height, cs, diagGap) {
  const g = new THREE.Group();
  if (typeof THREE.ExtrudeGeometry !== 'function' || typeof THREE.Shape !== 'function') return g;
  const shape = makeRingSectionShape(innerR, outerR, diagGap);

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
      emit('bossTile', { x: fc.hinge.position.x, z: fc.hinge.position.z });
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

function spawnBot(x, y, z, hp = 2, zone = 'lower') {
  const art = addArt(createEnemyBot());
  art.position.set(x, y, z);
  const bot = {
    x, y, z,
    vx: 0, vz: 0,
    yaw: Math.PI,
    hp, maxHp: hp,
    life: 0,
    zone,
    anim: 'idle', animTime: 0,
    attackTimer: 0, attackCd: 0.9,
    hitTimer: 0, deadTimer: 0, dead: false,
    art,
    egg: null,
  };
  bots.push(bot);
  emit('bossBot', { kind: 'spawn', x, y, z });
  return bot;
}

function maybeTriggerEgg(dt) {
  const alive = bots.filter(b => !b.dead);
  if (!alive.length || alive.some(b => b.egg)) return;
  if (Math.random() < dt / (window.__oosEggInterval ?? EGG_MEAN_INTERVAL)) {
    alive[Math.floor(Math.random() * alive.length)].egg = { at: 0, t: 0, mesh: null };
  }
}

function getRingSection(x, z) {
  return Math.abs(x) >= Math.abs(z) ? (x >= 0 ? 'E' : 'W') : (z >= 0 ? 'S' : 'N');
}

function clampBotToZone(x, z, zone) {
  if (zone === 'lower') {
    const bound = squareHalf() - 0.8;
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
  const inner = ringInnerR + 0.8;
  const outer = ringOuterR - 0.8;
  const gap = ringDiagGap + 0.8;
  const rawRad = zone === 'E' ? x : zone === 'W' ? -x : zone === 'S' ? z : -z;
  const rawPerp = (zone === 'E' || zone === 'W') ? z : x;
  const rad = Math.max(inner, Math.min(outer, rawRad));
  const maxPerp = Math.max(0, Math.min(outer * Math.SQRT2 - rad, rad - gap * Math.SQRT2));
  const perp = Math.max(-maxPerp, Math.min(maxPerp, rawPerp));
  if (zone === 'E') return [rad, perp];
  if (zone === 'W') return [-rad, perp];
  if (zone === 'S') return [perp, rad];
  return [perp, -rad];
}

function tickBots(dt) {
  maybeTriggerEgg(dt);
  const { pos } = S;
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
        emit('bossBot', { kind: 'die', x: b.x, y: b.y, z: b.z });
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
      [b.x, b.z] = clampBotToZone(b.x + b.vx * dt, b.z + b.vz * dt, b.zone);
      b.vx *= Math.exp(-8 * dt);
      b.vz *= Math.exp(-8 * dt);
      b.art.userData.state.anim = 'hit';
    } else {
      const sameDeck = Math.abs(pos.y - b.y) < 1.1;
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
          emit('bossBot', { kind: 'attack', x: b.x, y: b.y, z: b.z });
          b.animTime = 0;
          b.art.userData.state.anim = 'attack';
        } else if (sameDeck || dist > 1.2) {
          const spd = 2.6;
          const step = Math.min(spd * dt, Math.max(0, dist - 1.1));
          const [nx, nz] = clampBotToZone(b.x + (dx / dist) * step, b.z + (dz / dist) * step, b.zone);
          if (b.zone !== 'lower' || Math.hypot(nx, nz) >= 2.6) {
            b.x = nx; b.z = nz;
          } else {
            // Slide tangentially around the center boss core
            const tLen = Math.hypot(-dz, dx) || 1;
            const sign = ((pos.x * -dz + pos.z * dx) >= 0) ? 1 : -1;
            [b.x, b.z] = clampBotToZone(b.x + ((-dz / tLen) * sign) * spd * dt, b.z + ((dx / tLen) * sign) * spd * dt, b.zone);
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

function spawnBurst(x, y, z, life = 0.6) {
  const burst = addArt(createBurst());
  burst.position.set(x, y, z);
  S.afterimages.push({ art: burst, life, max: life, kind: 'burst' });
}

function spawnBossExplosion(btn, withSlam = true) {
  const start = new THREE.Vector3(btn.x, (btn.y ?? 0) + 0.5, btn.z);
  const end = new THREE.Vector3(0, 4.2, 0);
  const art = addArt(createUplink({ depth: start.distanceTo(end) }));
  art.position.copy(start.clone().lerp(end, 0.5));
  art.lookAt(end);
  art.userData.state.t = 0;
  uplinks.push({ art, t: 0 });

  if (!withSlam) return;
  const slam = addArt(createSlamImpact({ width: 7.5, height: 8.5, depth: 7.5 }));
  slam.position.set(0, 0.05, 0);
  slam.userData.state = { phase: 'impact', t: 0 };
  slams.push({ art: slam, t: 0 });

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    spawnBurst(Math.cos(a) * 1.6, 1.5 + i * 1.1, Math.sin(a) * 1.6);
  }
}

function makePairButton(x, z, worldY) {
  const art = addArt(createButton(), ringGroup);
  art.position.set(x, 0, z);
  const beacon = addArt(createBeacon({ color: 'amber' }), ringGroup);
  beacon.position.set(x, 0, z);
  S.beams.push(beacon);
  return { x, y: worldY, z, art, beacon, pressTimer: 0 };
}

function spawnQuadrantButtonPairs() {
  const midR = (ringInnerR + ringOuterR) * 0.5;
  const sep = 5.5;
  const defs = [
    { id: 'E', coords: [[midR, -sep], [midR, sep]] },
    { id: 'W', coords: [[-midR, -sep], [-midR, sep]] },
    { id: 'S', coords: [[-sep, midR], [sep, midR]] },
    { id: 'N', coords: [[-sep, -midR], [sep, -midR]] },
  ];
  for (const d of defs) {
    buttonPairs.push({
      id: d.id,
      locked: false,
      a: makePairButton(d.coords[0][0], d.coords[0][1], ringTargetY),
      b: makePairButton(d.coords[1][0], d.coords[1][1], ringTargetY),
    });
  }
}

function spawnPeriodicBots() {
  const { pos } = S;
  const onUpper = pos.y >= ringTargetY - 0.8 && octDist(pos.x, pos.z) >= ringInnerR - 1.5;
  if (onUpper) {
    const sec = getRingSection(pos.x, pos.z);
    const mid = (ringInnerR + ringOuterR) * 0.5;
    const pPerp = (sec === 'E' || sec === 'W') ? pos.z : pos.x;
    for (const baseOff of [-4.8, 4.8]) {
      const off = Math.abs(baseOff - pPerp) < 2.2 ? (baseOff + (baseOff >= 0 ? -1.8 : 1.8)) : baseOff;
      const rawX = sec === 'E' ? mid : sec === 'W' ? -mid : off;
      const rawZ = sec === 'S' ? mid : sec === 'N' ? -mid : off;
      const [bx, bz] = clampBotToZone(rawX, rawZ, sec);
      spawnBot(bx, ringTargetY, bz, 2, sec);
      spawnBurst(bx, ringTargetY + 0.8, bz, 0.5);
    }
  } else {
    const baseAngle = Math.atan2(pos.z, pos.x);
    const r = Math.min(squareHalf() - 1.5, 5.8);
    for (let i = 0; i < 4; i++) {
      const a = baseAngle + Math.PI * 0.25 + i * (Math.PI * 0.5);
      const [bx, bz] = clampBotToZone(Math.cos(a) * r, Math.sin(a) * r, 'lower');
      spawnBot(bx, 0, bz, 2, 'lower');
      spawnBurst(bx, 0.8, bz, 0.5);
    }
  }
  sfxSnap();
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

  // Partitioned 4-section upper octagon ring: 1 block above the inner 9x9, inner diameter 13, outer diameter 20
  const cs = cfg.cubeSize;
  const ch = cfg.cubeHeight;
  const ringY = (cfg.ringHeightBlocks ?? 1) * ch;
  ringInnerR = ((cfg.ringInnerDiam ?? 13) * 0.5) * cs;
  ringOuterR = ((cfg.ringOuterDiam ?? 20) * 0.5) * cs;
  ringDiagGap = (cfg.ringGapWidth ?? 5.0) * 0.5;
  ringTargetY = ringY;
  ringLanded = false;
  ringGroup = makePartitionedOctagonRing(ringInnerR, ringOuterR, ch, cs, ringDiagGap);
  emit('bossRing', { kind: 'drop' });
  ringGroup.add(makeOuterLaserFence(ringOuterR, ch, ringDiagGap));
  ringGroup.position.y = ringY + RING_DROP_HEIGHT;
  arenaGroup.add(ringGroup);

  ringSolid = {
    min: new THREE.Vector3(-ringOuterR, ringY - ch, -ringOuterR),
    max: new THREE.Vector3(ringOuterR, ringY, ringOuterR),
    oct: { cx: 0, cz: 0, innerR: ringInnerR, outerR: ringOuterR, diagGap: ringDiagGap },
  };
  S.solids.push(ringSolid);

  fenceSolid = {
    min: new THREE.Vector3(-(ringOuterR + 0.5), ringY, -(ringOuterR + 0.5)),
    max: new THREE.Vector3(ringOuterR + 0.5, ringY + ch, ringOuterR + 0.5),
    oct: { cx: 0, cz: 0, innerR: ringOuterR - 0.15, outerR: ringOuterR + 0.45, diagGap: ringDiagGap },
    noCamera: true,
  };
  S.solids.push(fenceSolid);

  spawnQuadrantButtonPairs();
  botSpawnTimer = BOT_SPAWN_INTERVAL;

  bossArt = addArt(createBossMech());
  bossArt.position.set(0, 0, 0);
  bossCore = null;
  bossArt.traverse(o => { if (!bossCore && o.geometry && o.geometry.type === 'IcosahedronGeometry' && Math.abs((o.geometry.parameters.radius ?? 0) - 0.48) < 1e-3) bossCore = o; });
  setBossAnim('rise');
  bossSolid = {
    min: new THREE.Vector3(-2.1, 0, -2.1),
    max: new THREE.Vector3(2.1, 8.8, 2.1),
  };
  S.solids.push(bossSolid);

  sfxSnap();
  S.glitch = 0.9;
  const msg = is2P()
    ? '<b>Have Player 2 launch you with [2]</b> onto the upper rings and press both buttons of each quadrant in quick succession using <b>Player 2\'s [1]</b> temporal snap! Each quadrant deals 25% damage and heals you.'
    : '<b>Launch with [2]</b> onto the upper rings and press both buttons of each quadrant in quick succession using <b>[1]</b> temporal snap! Each quadrant deals 25% damage and heals you.';
  $('hint').innerHTML = msg;
  objective(msg);
  S.bossStatus = '<span class="open">KERNEL CORE ONLINE · QUADRANTS 0/4</span>';
  emit('bossShow', { name: 'KERNEL CORE', total: 4 });
}

function startNextAttack() {
  const order = ['laser', 'cage', 'laser', 'cage', 'laser', 'quadrant'];
  const kind = order[attackIndex++ % order.length];
  const { pos } = S;
  const half = squareHalf();

  if (kind === 'cage') {
    setBossAnim('cage');
    const floorY = pos.y >= ringTargetY - 0.5 ? ringTargetY : 0;
    const r = 1.75, th = 0.28, h = 3.6;
    let cx = pos.x;
    let cz = pos.z;
    if (floorY === 0) {
      cx = Math.max(-(half - r - 0.5), Math.min(half - r - 0.5, cx));
      cz = Math.max(-(half - r - 0.5), Math.min(half - r - 0.5, cz));
      if (Math.hypot(cx, cz) < 3.4) {
        const len = Math.hypot(cx, cz) || 1;
        cx = (cx / len) * 3.6;
        cz = (cz / len) * 3.6;
      }
    }
    const boxes = [
      [cx - r - th * 0.5, cx - r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz + r + th * 0.5],
      [cx + r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz + r + th * 0.5],
      [cx - r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz - r - th * 0.5, cz - r + th * 0.5],
      [cx - r - th * 0.5, cx + r + th * 0.5, floorY, floorY + h, cz + r - th * 0.5, cz + r + th * 0.5],
    ];
    const g = new THREE.Group();
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x2299ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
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

    sfxCorrupt();
    activeAttack = { kind: 'cage', t: 0, cx, floorY, cz, r, group: g, warnMat, killBeam };
    banner(is2P() ? 'CYBER CAGE · P2 [3] FRAMERATE DESYNC OUT!' : 'CYBER CAGE · [3] FRAMERATE DESYNC OUT!', 1300);
    alert(is2P()
      ? '<b>CAGED!</b> Tell <b>Player 2</b> to trigger <b>[3]</b> on the console so you can phase through the blue barrier!'
      : '<b>CAGED!</b> Press <b>[3]</b> to phase through the blue barrier before the floor fires!', 2600);
    showPopupOnce('cage', {
      tag: '! WARNING // CYBER CAGE',
      title: 'ESCAPE THE CAGE',
      theme: 'underclock',
      warn: true,
      html: is2P()
        ? 'You are trapped inside a <b>Cyber Cage</b>!<br>Tell <b>Player 2</b> to trigger <span class="key">[3]</span> <b>Framerate Desync</b> on the console so you can phase straight through the blue barrier before the floor fires, then press <span class="key">[3]</span> again to resync.'
        : 'You are trapped inside a <b>Cyber Cage</b>!<br>Press <span class="key">[3]</span> <b>Framerate Desync</b> to phase straight through the blue barrier before the floor fires, then press <span class="key">[3]</span> again to resync.',
    });
    return;
  }

  if (kind === 'quadrant') {
    setBossAnim('quadrant');
    const sx = pos.x >= 0 ? 1 : -1;
    const sz = pos.z >= 0 ? 1 : -1;
    const secs = [sx > 0 ? 'E' : 'W', sz > 0 ? 'S' : 'N'];
    const gapKey = (sz > 0 ? 'S' : 'N') + (sx > 0 ? 'E' : 'W');
    const ch = cfg.cubeHeight;
    const g = new THREE.Group();
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xff0055, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });
    const blastMat = new THREE.MeshBasicMaterial({
      color: 0xff0055, transparent: true, opacity: 0, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    if (typeof THREE.ExtrudeGeometry === 'function' && typeof THREE.Shape === 'function') {
      const addIslandFx = (shape, baseY, rotY) => {
        const grp = new THREE.Group();
        grp.rotation.y = rotY;
        const wGeo = new THREE.ExtrudeGeometry(shape, { depth: ch + 0.08, bevelEnabled: false });
        wGeo.rotateX(Math.PI * 0.5);
        const wMesh = new THREE.Mesh(wGeo, warnMat);
        wMesh.position.y = baseY + 0.04;
        grp.add(wMesh);

        const bGeo = new THREE.ExtrudeGeometry(shape, { depth: 3.2, bevelEnabled: false });
        bGeo.rotateX(Math.PI * 0.5);
        const bMesh = new THREE.Mesh(bGeo, blastMat);
        bMesh.position.y = baseY + 3.2;
        grp.add(bMesh);
        g.add(grp);
      };
      const lowerShape = makeLowerWedgeShape(half);
      const ringShape = makeRingSectionShape(ringInnerR, ringOuterR, ringDiagGap);
      for (const sec of secs) {
        addIslandFx(lowerShape, 0, QUAD_ROT[sec]);
        addIslandFx(ringShape, ringTargetY, QUAD_ROT[sec]);
      }
      addIslandFx(makeRingGapShape(ringInnerR, ringOuterR, ringDiagGap), ringTargetY, GAP_ROT[gapKey]);
    }
    arenaGroup.add(g);

    sfxCorrupt();
    activeAttack = { kind: 'quadrant', t: 0, secs, sx, sz, group: g, warnMat, blastMat };
    banner('DUAL QUADRANT PURGE · MOVE OUT!', 1500);
    alert('<b>QUADRANT PURGE!</b> Escape the two flashing red quadrants!', 3200);
    return;
  }

  // HOMING CORE LASER: fires from the reactor core in the mech's chest down onto the upper ring and hunts you
  // around it. It is faster than you can run, so the way out is [1]: start your echo, let the beam close in,
  // then snap back to your echo (which the beam has already swept past) while it brakes and turns around.
  setBossAnim('laser');
  const laser = createBossLaser();
  arenaGroup.add(laser.group);
  const startAngle = Math.atan2(pos.z, pos.x) + (Math.random() < 0.5 ? -1 : 1) * 1.7;   // lands well to one side of you
  sfxCorrupt();
  activeAttack = { kind: 'laser', t: 0, angle: startAngle, omega: 0, r: (ringInnerR + ringOuterR) * 0.5, laser, group: laser.group,
    hx: 0, hz: 0, aimYaw: null };
  showPopupOnce('laser', {
    tag: '! WARNING // HOMING CORE LASER',
    title: 'OUTSMART THE LASER',
    theme: 'temporal',
    warn: true,
    html: 'The core fires a <b>homing laser</b> that hunts you round the ring faster than you can run.<br>Press <span class="key">[1]</span> to start your echo, and when the beam is on your heels press <span class="key">[1]</span> again: snapping back <b>breaks its lock</b> and it sweeps the wrong way.',
  });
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
    } else if (t < 3.05) {
      activeAttack.killBeam.material.opacity = 0.72;
      if (inside && damage(35, 'LASERED IN CAGE')) return;
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = 1.8;
    }
    return;
  }

  if (activeAttack.kind === 'quadrant') {
    const t = activeAttack.t;
    bossCharge = Math.min(1, t / QUAD_WARN_DUR);
    if (t < QUAD_WARN_DUR) {
      activeAttack.warnMat.opacity = 0.22 + 0.48 * Math.abs(Math.sin(t * 10));
    } else if (t < QUAD_WARN_DUR + 0.5) {
      activeAttack.warnMat.opacity = 0.85;
      activeAttack.blastMat.opacity = 0.65;
      const inSec = activeAttack.secs.includes(getRingSection(pos.x, pos.z));
      const d = octDist(pos.x, pos.z);
      const diagDiff = Math.abs(Math.abs(pos.x) - Math.abs(pos.z)) * Math.SQRT1_2;
      const onLower = inSec && d <= squareHalf() + HALF_W && pos.y >= -0.5 && pos.y < ringTargetY - 0.1;
      const onUpper = inSec && d + HALF_W > ringInnerR && d - HALF_W < ringOuterR &&
        diagDiff + HALF_W > ringDiagGap && pos.y >= ringTargetY - 0.5 && pos.y <= ringTargetY + 3.5;
      const inGap = pos.x * activeAttack.sx > 0 && pos.z * activeAttack.sz > 0 &&
        d + HALF_W > ringInnerR && d - HALF_W < ringOuterR &&
        diagDiff <= ringDiagGap + HALF_W && pos.y >= ringTargetY - 0.5 && pos.y <= ringTargetY + 3.5;
      if ((onLower || onUpper || inGap) && damage(40, 'OBLITERATED')) return;
    } else {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = 1.8;
    }
    return;
  }

  if (activeAttack.kind === 'laser') {
    const a = activeAttack, t = a.t;
    // homing: the impact point chases your angle round the ring with a capped turn rate and turn acceleration,
    // so it's faster than a sprint (≈14 m/s on the ring) but overshoots and needs ~1 s to turn round after a snap
    // after it hits you it loses its lock for a moment and carries on past (one hit per pass, never a stun-lock)
    if (t >= LASER_CHARGE && t < LASER_CHARGE + LASER_FIRE && !(t < (a.graceUntil ?? -1))) {
      let diff = Math.atan2(pos.z, pos.x) - a.angle; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const want = Math.max(-LASER_W_MAX, Math.min(LASER_W_MAX, diff * 2.4));
      a.omega += Math.max(-LASER_W_ACC * dt, Math.min(LASER_W_ACC * dt, want - a.omega));
      a.angle += a.omega * dt;
    }
    // it stays on the ring (octagonal annulus) and drifts across its width toward you
    const c = Math.cos(a.angle), sn = Math.sin(a.angle), od = octDist(c, sn) || 1;
    const rMin = (ringInnerR + 0.7) / od, rMax = (ringOuterR - 0.7) / od;
    const rWant = Math.max(rMin, Math.min(rMax, Math.hypot(pos.x, pos.z)));
    if (t >= LASER_CHARGE) a.r += Math.max(-6 * dt, Math.min(6 * dt, rWant - a.r));
    a.r = Math.max(rMin, Math.min(rMax, a.r));
    a.hx = c * a.r; a.hz = sn * a.r;
    a.aimYaw = Math.atan2(a.hx, a.hz);

    const phase = t < LASER_CHARGE ? 'charge' : t < LASER_CHARGE + LASER_FIRE ? 'fire' : 'end';
    const k = phase === 'end' ? Math.max(0, 1 - (t - LASER_CHARGE - LASER_FIRE) / LASER_END) : 1;
    bossCharge = phase === 'charge' ? t / LASER_CHARGE : k;
    if (bossCore) bossCore.getWorldPosition(laserFrom); else laserFrom.set(0, 4.7, 0);
    laserTo.set(a.hx, ringTargetY, a.hz);
    a.laser.update(dt, t, phase, laserFrom, laserTo, k, Math.min(1, t / LASER_CHARGE));

    if (t < (a.graceUntil ?? -1)) a.angle += a.omega * dt;          // coasting past you while unlocked
    if (phase === 'fire' && !(t < (a.graceUntil ?? -1))) {
      const onRing = pos.y >= ringTargetY - 0.5 && pos.y <= ringTargetY + 2.6;
      if (onRing && Math.hypot(pos.x - a.hx, pos.z - a.hz) < LASER_HIT_R + HALF_W) {
        a.graceUntil = t + LASER_GRACE;
        if (Math.abs(a.omega) < 0.5) a.omega = (a.omega < 0 ? -1 : 1) * 0.6;   // make sure it actually sweeps past
        if (damage(25, 'LASERED')) return;
      }
    }
    if (t >= LASER_CHARGE + LASER_FIRE + LASER_END) {
      clearActiveAttack();
      setBossAnim('idle');
      attackCooldown = 1.8;
    }
  }
}

const onBtn = (px, py, pz, b) => Math.hypot(px - b.x, pz - b.z) < 1.15 && Math.abs(py - ringTargetY) < 1.15;

function tickButtonPairs(dt) {
  const { pos } = S;
  for (const pair of buttonPairs) {
    if (pair.locked) continue;
    for (const btn of [pair.a, pair.b]) {
      const wasDown = btn.pressTimer > 0;
      btn.pressTimer = Math.max(0, btn.pressTimer - dt);
      if (onBtn(pos.x, pos.y, pos.z, btn)) {
        btn.pressTimer = PAIR_PRESS_WINDOW;
        if (!wasDown) { sfxButton(); emit('bossButton', { kind: 'lit', x: btn.x, y: btn.y, z: btn.z }); }
      }
      if (wasDown && btn.pressTimer <= 0) emit('bossButton', { kind: 'timeout', x: btn.x, y: btn.y, z: btn.z });
      btn.art.userData.state.pressed = btn.pressTimer > 0;
    }
    if (pair.a.pressTimer <= 0 || pair.b.pressTimer <= 0) continue;

    pair.locked = true;
    pair.a.art.userData.state.pressed = true;
    pair.b.art.userData.state.pressed = true;
    removeBeam(pair.a.beacon); pair.a.beacon = null;
    removeBeam(pair.b.beacon); pair.b.beacon = null;

    pairsLocked++;
    const hp = Math.max(0, (4 - pairsLocked) / 4);
    heal(MAX_HP);
    emit('bossButton', { kind: 'lock', x: (pair.a.x + pair.b.x) / 2, y: pair.a.y, z: (pair.a.z + pair.b.z) / 2 });
    spawnBossExplosion(pair.a, true);
    spawnBossExplosion(pair.b, false);
    sfxSnap();
    S.glitch = 0.95;
    if (bossArt) bossArt.userData.state.hpRatio = hp;
    emit('bossHit', { hp, buttons: pairsLocked, total: 4 });

    if (pairsLocked < 4) {
      setBossAnim('hit');
      banner('QUADRANT CLEARED · -25% HP · FULL HEALTH!', 1700);
      const msg = is2P()
        ? `<b>Quadrant ${pairsLocked}/4 cleared!</b> Press both buttons of the remaining quadrants in quick succession with <b>Player 2 ([1])</b>!`
        : `<b>Quadrant ${pairsLocked}/4 cleared!</b> Press both buttons of the remaining quadrants in quick succession using <b>[1]</b>!`;
      $('hint').innerHTML = msg;
      objective(msg);
      S.bossStatus = `<span class="open">QUADRANTS ${pairsLocked}/4 CLEARED</span>`;
    } else {
      clearActiveAttack();
      bots.forEach((bot, i) => { if (!bot.dead) emit('bossBot', { kind: 'die', x: bot.x, y: bot.y, z: bot.z, wipe: i }); });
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
      break;
    }
  }
}

function tickBossContact(dt) {
  bossLaunchCd = Math.max(0, bossLaunchCd - dt);
  if (!bossSolid || bossLaunchCd > 0) return;
  const { pos } = S;
  const pad = HALF_W + 0.16;
  if (pos.x < bossSolid.min.x - pad || pos.x > bossSolid.max.x + pad ||
      pos.z < bossSolid.min.z - pad || pos.z > bossSolid.max.z + pad ||
      pos.y >= bossSolid.max.y || pos.y + HEIGHT <= bossSolid.min.y) return;

  const r = Math.hypot(pos.x, pos.z);
  const rx = r > 0.05 ? pos.x / r : 0;
  const rz = r > 0.05 ? pos.z / r : 1;
  S.vel.set(rx * 9.2, 9.2, rz * 9.2);
  S.grounded = false;
  S.launchUntil = S.simTime + 0.50;
  bossLaunchCd = 0.55;
  S.shake = Math.max(S.shake, 0.35);
  emit('bossLaunch', { x: pos.x, y: pos.y, z: pos.z });
  spawnBurst(pos.x, pos.y + 0.9, pos.z, 0.45);
  sfxSnap();
}

function tickBossWorld(dt) {
  if (stage === 'fold_arena' || stage === 'victory') {
    bossAnimTime += dt;
    return;
  }
  if (stage !== 'boss_fight') return;
  bossAnimTime += dt;
  botSpawnTimer -= dt;
  if (botSpawnTimer <= 0) {
    botSpawnTimer = BOT_SPAWN_INTERVAL;
    spawnPeriodicBots();
  }
  tickBots(dt);
  if (S.state !== 'play') return;
  tickAttacks(dt);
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

on('step', ({ dt = STEP } = {}) => {
  if (!cfg || S.state !== 'play') return;
  const { pos } = S;
  stageTimer += dt;

  tickFoldingCubes(dt);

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
    if (!frameDriven) tickBossWorld(dt);
    tickBossContact(dt);
    const p = Math.min(1, stageTimer / RING_DROP_DUR);
    const ease = 1 - Math.pow(1 - p, 3);
    if (ringGroup) {
      ringGroup.position.y = ringTargetY + RING_DROP_HEIGHT * (1 - ease);
      if (p >= 1 && !ringLanded) {
        ringLanded = true;
        emit('bossRing', { kind: 'land' });
        S.shake = Math.max(S.shake, 0.3);
        sfxSnap();
      }
    }
    if (stageTimer >= 1.5) {
      if (ringGroup) ringGroup.position.y = ringTargetY;
      stage = 'boss_fight';
      stageTimer = 0;
      setBossAnim('idle');
      showPopupOnce('launch', {
        tag: '> OBJECTIVE // SECOND LEVEL',
        title: 'LAUNCH TO THE SECOND LEVEL',
        theme: 'spatial',
        html: is2P()
          ? 'Have <b>Player 2</b> use <span class="key">[2]</span> <b>Spatial Desync</b> on the console to launch you up to the second level!<br>Jump while Player 2 presses <span class="key">[2]</span> to pin your ghost, pull back, then have Player 2 press <span class="key">[2]</span> again to launch onto the upper ring.'
          : 'Use <span class="key">[2]</span> <b>Spatial Desync</b> to jump up to the second level!<br>Jump and press <span class="key">[2]</span> to pin your ghost, pull back, then press <span class="key">[2]</span> again to launch onto the upper ring.',
      });
    }
    return;
  }

  if (stage === 'boss_fight') {
    tickBossContact(dt);
    if (!S.bossPopup && !shownPopups.has('buttons') &&
        pos.y >= ringTargetY - 0.35 && octDist(pos.x, pos.z) >= ringInnerR - 0.8 &&
        (S.grounded || buttonPairs.some(p => onBtn(pos.x, pos.y, pos.z, p.a) || onBtn(pos.x, pos.y, pos.z, p.b)))) {
      showPopupOnce('buttons', {
        tag: '> OBJECTIVE // BUTTON PAIRS',
        title: 'HIT BOTH BUTTONS',
        theme: 'temporal',
        html: is2P()
          ? 'Hit both buttons on a quadrant in quick succession to damage the boss!<br>Have <b>Player 2</b> trigger <span class="key">[1]</span> <b>Temporal Desync</b> on the console near one button, run to the other, then have Player 2 press <span class="key">[1]</span> again to teleport you back.<br>Each quadrant deals <b>25% damage</b> and restores <b>full health</b>.'
          : 'Hit both buttons on a quadrant in quick succession to damage the boss!<br>Press <span class="key">[1]</span> <b>Temporal Desync</b> near one button, run to the other, then press <span class="key">[1]</span> (or <span class="key">[Q]</span>) to teleport back.<br>Each quadrant deals <b>25% damage</b> and restores <b>full health</b>.',
      });
    }
    tickButtonPairs(dt);
    if (stage !== 'boss_fight') return;
    if (!frameDriven) tickBossWorld(dt);
    return;
  }

  if (stage === 'victory') {
    if (!frameDriven) tickBossWorld(dt);
    if (!victoryWon && stageTimer >= VICTORY_WIN_DELAY) {
      victoryWon = true;
      win();
    }
  }
});

// Read-only view of the fight for cosmetic features (arena decor / mood / vfx). Never mutate through this.
// stage: '' | 'intro' | 'fold_square' | 'fold_arena' | 'boss_fight' | 'victory'
export function bossView() {
  return { active: !!cfg, stage, lockedPairs: pairsLocked, ringActive: Boolean(ringGroup), bossPos: bossArt ? bossArt.position : null };
}

// 0 = silent, 2 = boss fight, 3 = final button phase (read by features/music.js)
export function musicIntensity() {
  if (!cfg) return 0;
  if (stage === 'fold_arena' || stage === 'boss_fight') return pairsLocked >= 2 ? 3 : 2;
  return 0;
}

export function tick(dt) {
  frameDriven = true;
  if (!cfg) return;
  if (S.state === 'play') tickBossWorld(dt * S.ds.tickScale);
  if (bossArt) {
    const aim = activeAttack && activeAttack.kind === 'laser' && activeAttack.aimYaw !== null ? activeAttack.aimYaw : Math.atan2(S.pos.x, S.pos.z);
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
  get pairsLocked() { return pairsLocked; },
  get buttonPairs() { return buttonPairs.map(p => ({ id: p.id, locked: p.locked, a: { x: p.a.x, y: p.a.y, z: p.a.z }, b: { x: p.b.x, y: p.b.y, z: p.b.z } })); },
  get lowerSolid() { return lowerSolid; },
  get ringSolid() { return ringSolid; },
  get fenceSolid() { return fenceSolid; },
  get activeAttack() { return activeAttack ? { kind: activeAttack.kind, cx: activeAttack.cx, cz: activeAttack.cz, r: activeAttack.r, t: activeAttack.t, sec: activeAttack.sec, secs: activeAttack.secs, hx: activeAttack.hx, hz: activeAttack.hz, omega: activeAttack.omega } : null; },
  get botCount() { return bots.length; },
  get botList() { return bots.map(b => ({ x: b.x, y: b.y, z: b.z, dead: b.dead })); },
  get botZones() { return bots.map(b => b.zone); },
};
