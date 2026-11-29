// Builds a level's meshes and collision data into S from a level definition (see js/levels/).
// Interactive objects use art assets from art/assets/ (see art/CONTRACT.md); collision always uses the
// level's boxes, never the art.
import * as THREE from 'three';
import { S } from './state.js';
import { scene, applyThemeLighting } from './scene.js';
import { emit } from './events.js';
import { addArt } from './art.js';
import { createAsset as createBlock } from '../art/assets/level_block.js';
import { createAsset as createBeacon } from '../art/assets/beacon.js';
import { createAsset as createDoor } from '../art/assets/door.js';
import { createAsset as createButton } from '../art/assets/button.js';
import { createAsset as createEchoPad } from '../art/assets/echo_pad.js';
import { createAsset as createLaser } from '../art/assets/laser.js';
import { createAsset as createSpikes } from '../art/assets/spike_field.js';
import { createAsset as createPhase } from '../art/assets/phase_platform.js';
import { createAsset as createExit } from '../art/assets/exit.js';
import { createAsset as createMarking } from '../art/assets/floor_marking.js';
import { createAsset as createSign } from '../art/assets/neon_sign.js';
import { createAsset as createPipes } from '../art/assets/pipe_run.js';
import { createAsset as createRack } from '../art/assets/server_rack.js';
import { createAsset as createSkyDome } from '../art/assets/sky_dome.js';
import { createAsset as createPolyIsland } from '../art/assets/poly_island.js';
import { createAsset as createPolyTree } from '../art/assets/poly_tree.js';
import { createAsset as createPolyBush } from '../art/assets/poly_bush.js';
import { createAsset as createPolyCactus } from '../art/assets/poly_cactus.js';
import { createAsset as createPolyDeadBush } from '../art/assets/poly_dead_bush.js';
import { createAsset as createPolyWinterTree } from '../art/assets/poly_winter_tree.js';
import { createAsset as createPolyWoodWall } from '../art/assets/poly_wood_wall.js';
import { createAsset as createInfoSign } from '../art/assets/info_sign.js';

// Decorative props a level can place via its `props` list (see js/levels/index.js). Visual only unless the
// prop has a `size` here and the level sets `solid: true`.
const PROPS = {
  floor_marking: { create: createMarking },
  neon_sign: { create: createSign },
  pipe_run: { create: createPipes },
  server_rack: { create: createRack, size: [1, 2.4, 0.8] },   // bottom_center pivot
  poly_tree: { create: createPolyTree },
  poly_bush: { create: createPolyBush },
  poly_cactus: { create: createPolyCactus },
  poly_dead_bush: { create: createPolyDeadBush },
  poly_winter_tree: { create: createPolyWinterTree, size: [2.2, 5.2, 2.2] },
  info_sign: { create: createInfoSign },     // optional how-to-play signpost; never solid
};

function track(...xs) { S.disposables.push(...xs); return xs[0]; }
export const aabb = ([x0, x1, y0, y1, z0, z1]) => ({ min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) });
const size = ([x0, x1, y0, y1, z0, z1]) => ({ width: x1 - x0, height: y1 - y0, depth: z1 - z0 });
const bottomCenter = ([x0, x1, y0, , z0, z1]) => new THREE.Vector3((x0 + x1) / 2, y0, (z0 + z1) / 2);
const center = ([x0, x1, y0, y1, z0, z1]) => new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

// walls/floors/islands: sized to the collision box; optional 7th element = surface / biome variant
function addBox(b, parent = undefined) {
  const surf = b[6];
  let raw;
  if (typeof surf === 'string' && surf.startsWith('island_')) {
    raw = createPolyIsland({ ...size(b), theme: surf.slice(7) });
  } else if (surf === 'wood_wall') {
    raw = createPolyWoodWall({ ...size(b), snow: true });
  } else {
    raw = createBlock({ ...size(b), surface: surf });
  }
  const art = addArt(raw, parent);
  art.position.copy(bottomCenter(b));
  return art;
}

const BIOME_VEG = new Set(['poly_tree', 'poly_bush', 'poly_cactus', 'poly_dead_bush', 'poly_winter_tree', 'info_sign']);

function sampleIslandSurface(x, y, z, padHalf = 0, solids = S.solids) {
  for (const s of solids) {
    const fn = s.islandArt && s.islandArt.userData && s.islandArt.userData.getSurfaceY;
    if (typeof fn !== 'function') continue;
    if (x < s.min.x || x > s.max.x || z < s.min.z || z > s.max.z) continue;
    if (Math.abs(s.max.y - y) > 0.9) continue;
    const cx = (s.min.x + s.max.x) * 0.5;
    const cz = (s.min.z + s.max.z) * 0.5;
    if (padHalf <= 0) {
      const v = fn(x - cx, z - cz);
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      return s.min.y + v;
    }
    // Sample across the pad footprint so sloped island terrain never clips into the base.
    let best = null;
    for (const dx of [-padHalf, 0, padHalf]) {
      for (const dz of [-padHalf, 0, padHalf]) {
        const v = fn(x + dx - cx, z + dz - cz);
        if (typeof v === 'number' && Number.isFinite(v) && (best === null || v > best)) best = v;
      }
    }
    if (best !== null) return s.min.y + best + 0.02;
  }
  return y;
}

export function addProp(p, parent = undefined, islandBox = null, islandArt = null) {
  const def = PROPS[p.asset];
  if (!def) { console.warn(`[level] unknown prop "${p.asset}"`); return null; }
  let opts = p.options || {};
  if (p.asset === 'info_sign' && S.playerMode === 'two' && opts.text2p) {
    opts = { ...opts, text: opts.text2p };
  }
  const art = addArt(def.create(opts), parent);
  let py = p.pos[1];
  let sy = py;
  if (islandBox && islandArt?.userData?.getSurfaceY) {
    const cx = (islandBox[0] + islandBox[1]) * 0.5;
    const cz = (islandBox[4] + islandBox[5]) * 0.5;
    const v = islandArt.userData.getSurfaceY(p.pos[0] - cx, p.pos[2] - cz);
    if (typeof v === 'number' && Number.isFinite(v)) sy = islandBox[2] + v;
  } else {
    sy = sampleIslandSurface(p.pos[0], p.pos[1], p.pos[2]);
  }
  if (p.asset === 'floor_marking') {
    py = sy + 0.04;
  } else if (BIOME_VEG.has(p.asset)) {
    py = sy - 0.04;
  }
  art.position.set(p.pos[0], py, p.pos[2]);
  art.rotation.y = (p.rotY || 0) * Math.PI / 180;
  if (p.solid && def.size) {
    // collision from the prop's BOUNDS; quarter turns only
    const [w, h, d] = def.size, turned = Math.abs(Math.round((p.rotY || 0) / 90)) % 2 === 1;
    const hx = (turned ? d : w) / 2, hz = (turned ? w : d) / 2, [x, , z] = p.pos;
    S.solids.push(aabb([x - hx, x + hx, py, py + h, z - hz, z + hz]));
  }
  return art;
}

// neon EXIT sign hanging above an exit, readable from the -Z side (exits are approached moving +Z)
export function addExitSign(x, y, z) {
  const sign = addArt(createSign({ text: 'EXIT', color: 'mint', width: 1.6, height: 0.5 }));
  sign.position.set(x, y + 3.1, z); sign.rotation.y = Math.PI;
  return sign;
}

// pad art + a beacon (light column) above it so players can find it
function makePad(x, y, z, create, beaconColor) {
  const art = addArt(create()); art.position.set(x, y, z);
  const beacon = addArt(createBeacon({ color: beaconColor })); beacon.position.set(x, y, z);
  S.beams.push(beacon);
  return art;
}

export function buildLevel(L) {
  if (S.levelGroup) { emit('levelUnload'); scene.remove(S.levelGroup); S.disposables.forEach(d => d.dispose()); }
  S.disposables = []; S.levelGroup = new THREE.Group(); scene.add(S.levelGroup);
  S.solids = []; S.doors = []; S.lifts = []; S.buttons = []; S.echoButtons = []; S.lasers = []; S.spikes = []; S.phases = [];
  S.staticBlockers = []; S.beams = []; S.skyArt = null;

  applyThemeLighting(L.theme || null);
  if (L.theme) S.skyArt = addArt(createSkyDome({ theme: L.theme }));

  for (const b of L.boxes) {
    const art = addBox(b);
    S.staticBlockers.push(art);
    const s = aabb(b);
    s.islandArt = art;
    s.terrain = Boolean(typeof b[6] === 'string' && b[6].startsWith('island_') && (b[3] - b[2]) <= 4.8);
    S.solids.push(s);
  }

  for (const lf of L.lifts || []) {
    const liftGroup = new THREE.Group();
    liftGroup.position.y = lf.offsetY;
    S.levelGroup.add(liftGroup);
    const art = addBox(lf.box, liftGroup);
    for (const p of lf.props || []) addProp(p, liftGroup, lf.box, art);
    const s = aabb(lf.box);
    s.min.y += lf.offsetY;
    s.max.y += lf.offsetY;
    s.islandArt = art;
    s.terrain = Boolean(typeof lf.box[6] === 'string' && lf.box[6].startsWith('island_'));
    S.solids.push(s);
    S.lifts.push({
      group: liftGroup,
      solid: s,
      baseMinY: lf.box[2],
      baseMaxY: lf.box[3],
      offsetY: lf.offsetY,
      curOffset: lf.offsetY,
      openTime: lf.open,
      downUntil: -1,
      lowered: false,
      carriesExit: !!lf.carriesExit,
      baseExitY: L.exit[1],
      exitSign: null,
    });
  }

  for (const d of L.doors || []) {
    const art = addArt(createDoor(size(d.box))); art.position.copy(bottomCenter(d.box));
    const door = { art, openTime: d.open, openUntil: -1, open: false, amount: 0 };
    S.doors.push(door);
    const s = aabb(d.box); s.door = door; S.solids.push(s);
  }

  for (const b of L.buttons || []) {
    const [x, y, z] = b.pos;
    const sy = sampleIslandSurface(x, y, z, 0.8);
    S.buttons.push({
      x, y: sy, z,
      art: makePad(x, sy, z, createButton, 'amber'),
      doors: (b.doors || []).map(k => S.doors[k]),
      lifts: (b.lifts || []).map(k => S.lifts[k]),
      down: false,
    });
  }
  for (const b of L.echoButtons || []) {
    const [x, y, z] = b.pos;
    const sy = sampleIslandSurface(x, y, z, 0.8);
    S.echoButtons.push({
      x, y: sy, z,
      art: makePad(x, sy, z, createEchoPad, 'cyan'),
      doors: (b.doors || []).map(k => S.doors[k]),
      lifts: (b.lifts || []).map(k => S.lifts[k]),
      down: false,
    });
  }

  for (const l of L.lasers || []) {
    const art = addArt(createLaser(size(l.box))); art.position.copy(center(l.box));
    S.lasers.push({ ...aabb(l.box), period: l.period, onTime: l.onTime, phase: l.phase || 0, active: false, warn: false, art });
  }

  for (const sb of L.spikes || []) {
    const art = addArt(createSpikes(size(sb))); art.position.copy(bottomCenter(sb));
    S.spikes.push(aabb(sb));
  }

  for (const p of L.phase || []) {
    const [x0, x1, , , z0, z1] = p.box, w = x1 - x0, d = z1 - z0;
    const art = addArt(createPhase(size(p.box))); art.position.copy(center(p.box));
    // the "shadow" the echo has to stand in (gameplay UI, drawn by the game)
    const sgeo = track(new THREE.PlaneGeometry(w, d));
    const smat = track(new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.1, depthWrite: false }));
    const lineMat = track(new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.5 }));
    const shadow = new THREE.Mesh(sgeo, smat); shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x0 + w / 2, (p.floorY ?? p.box[2] - 3) + 0.02, z0 + d / 2);
    shadow.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(sgeo)), lineMat));
    S.levelGroup.add(shadow);
    const phase = { x0, x1, z0, z1, solid: false, art, smat, lineMat };
    S.phases.push(phase);
    const s = aabb(p.box); s.phase = phase; S.solids.push(s);
  }

  const exitHasLift = S.lifts.some(lf => lf.carriesExit);
  const exitY = exitHasLift ? L.exit[1] : sampleIslandSurface(L.exit[0], L.exit[1], L.exit[2]);
  S.exitPos.set(L.exit[0], exitY, L.exit[2]);
  S.exitMesh = addArt(createExit()); S.exitMesh.position.copy(S.exitPos);
  const light = new THREE.PointLight(0x00ff88, 12, 10); light.position.copy(S.exitPos).add(new THREE.Vector3(0, 1.3, 0));
  S.levelGroup.add(light);
  S.exitLight = light;
  const exitSign = L.exitSign !== false ? addExitSign(L.exit[0], exitY, L.exit[2]) : null;

  for (const lf of S.lifts) {
    if (!lf.carriesExit) continue;
    const art = lf.solid && lf.solid.islandArt;
    const fn = art && art.userData && art.userData.getSurfaceY;
    if (typeof fn === 'function') {
      const cx = (lf.solid.min.x + lf.solid.max.x) * 0.5;
      const cz = (lf.solid.min.z + lf.solid.max.z) * 0.5;
      const v = fn(L.exit[0] - cx, L.exit[2] - cz);
      if (typeof v === 'number' && Number.isFinite(v)) lf.baseExitY = lf.baseMinY + v;
    }
    lf.exitSign = exitSign;
    S.exitPos.y = lf.baseExitY + lf.curOffset;
    S.exitMesh.position.y = S.exitPos.y;
    S.exitLight.position.y = S.exitPos.y + 1.3;
    if (exitSign) exitSign.position.y = S.exitPos.y + 3.1;
  }

  for (const p of L.props || []) addProp(p);
}
