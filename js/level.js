// Builds a level's meshes and collision data into S from a level definition (see js/levels/).
// Interactive objects use art assets from art/assets/ (see art/CONTRACT.md); collision always uses the
// level's boxes, never the art.
import * as THREE from 'three';
import { S } from './state.js';
import { scene, gridTex, sideMat, edgeMat } from './scene.js';
import { emit } from './events.js';
import { addArt } from './art.js';
import { createAsset as createDoor } from '../art/assets/door.js';
import { createAsset as createButton } from '../art/assets/button.js';
import { createAsset as createEchoPad } from '../art/assets/echo_pad.js';
import { createAsset as createLaser } from '../art/assets/laser.js';
import { createAsset as createSpikes } from '../art/assets/spike_field.js';
import { createAsset as createPhase } from '../art/assets/phase_platform.js';
import { createAsset as createExit } from '../art/assets/exit.js';

function track(...xs) { S.disposables.push(...xs); return xs[0]; }
export const aabb = ([x0, x1, y0, y1, z0, z1]) => ({ min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) });
const size = ([x0, x1, y0, y1, z0, z1]) => ({ width: x1 - x0, height: y1 - y0, depth: z1 - z0 });
const bottomCenter = ([x0, x1, y0, , z0, z1]) => new THREE.Vector3((x0 + x1) / 2, y0, (z0 + z1) / 2);
const center = ([x0, x1, y0, y1, z0, z1]) => new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

function addBox(b) {
  const [x0, x1, y0, y1, z0, z1] = b, w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const geo = new THREE.BoxGeometry(w, h, d);
  const tex = gridTex.clone(); tex.repeat.set(w / 2, d / 2); tex.needsUpdate = true;
  const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  const mesh = new THREE.Mesh(geo, [sideMat, sideMat, top, sideMat, sideMat, sideMat]);
  mesh.position.set(x0 + w / 2, y0 + h / 2, z0 + d / 2);
  mesh.castShadow = mesh.receiveShadow = true;
  const eg = new THREE.EdgesGeometry(geo);
  mesh.add(new THREE.LineSegments(eg, edgeMat));
  track(geo, tex, top, eg);
  S.levelGroup.add(mesh);
  return mesh;
}

// pad art + the game's own tall guide beam (gameplay UI, not art)
function makePad(x, y, z, create, color, beamOpacity) {
  const art = addArt(create()); art.position.set(x, y, z);
  const bgeo = track(new THREE.CylinderGeometry(0.06, 0.06, 10, 8));
  const bmat = track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: beamOpacity,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  const beam = new THREE.Mesh(bgeo, bmat); beam.position.set(x, y + 5, z);
  S.levelGroup.add(beam); S.beams.push(beam);
  return art;
}

export function buildLevel(L) {
  if (S.levelGroup) { emit('levelUnload'); scene.remove(S.levelGroup); S.disposables.forEach(d => d.dispose()); }
  S.disposables = []; S.levelGroup = new THREE.Group(); scene.add(S.levelGroup);
  S.solids = []; S.doors = []; S.buttons = []; S.echoButtons = []; S.lasers = []; S.spikes = []; S.phases = [];
  S.staticBlockers = []; S.beams = [];

  for (const b of L.boxes) { S.staticBlockers.push(addBox(b)); S.solids.push(aabb(b)); }

  for (const d of L.doors || []) {
    const art = addArt(createDoor(size(d.box))); art.position.copy(bottomCenter(d.box));
    // invisible stand-in so the camera raycast still treats a closed door as a wall
    const { width, height, depth } = size(d.box);
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(width, height, depth)), track(new THREE.MeshBasicMaterial()));
    mesh.position.copy(center(d.box)); mesh.visible = false;
    S.levelGroup.add(mesh);
    const door = { art, mesh, openTime: d.open, openUntil: -1, open: false, amount: 0 };
    S.doors.push(door);
    const s = aabb(d.box); s.door = door; S.solids.push(s);
  }

  for (const b of L.buttons || []) {
    const [x, y, z] = b.pos;
    S.buttons.push({ x, y, z, art: makePad(x, y, z, createButton, 0xffb800, 0.35), doors: b.doors.map(k => S.doors[k]), down: false });
  }
  for (const b of L.echoButtons || []) {
    const [x, y, z] = b.pos;
    S.echoButtons.push({ x, y, z, art: makePad(x, y, z, createEchoPad, 0x00f0ff, 0.5), doors: b.doors.map(k => S.doors[k]), down: false });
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

  S.exitPos.set(...L.exit);
  S.exitMesh = addArt(createExit()); S.exitMesh.position.copy(S.exitPos);
  const light = new THREE.PointLight(0x00ff88, 12, 10); light.position.copy(S.exitPos).add(new THREE.Vector3(0, 1.3, 0));
  S.levelGroup.add(light);
}
