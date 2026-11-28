// Builds a level's meshes and collision data into S from a level definition (see js/levels/).
import * as THREE from 'three';
import { S } from './state.js';
import { scene, gridTex, sideMat, edgeMat } from './scene.js';
import { emit } from './events.js';

function track(...xs) { S.disposables.push(...xs); return xs[0]; }
export const aabb = ([x0, x1, y0, y1, z0, z1]) => ({ min: new THREE.Vector3(x0, y0, z0), max: new THREE.Vector3(x1, y1, z1) });
const boxCenter = ([x0, x1, y0, y1, z0, z1]) => new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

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

function makePad(x, y, z, color, beamOpacity) {
  const mat = track(new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0.6 }));
  const geo = track(new THREE.CylinderGeometry(0.7, 0.8, 0.2, 24));
  const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, y + 0.1, z); mesh.receiveShadow = true;
  const bgeo = track(new THREE.CylinderGeometry(0.06, 0.06, 10, 8));
  const bmat = track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: beamOpacity,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  const beam = new THREE.Mesh(bgeo, bmat); beam.position.set(x, y + 5, z);
  S.levelGroup.add(mesh, beam); S.beams.push(beam);
  return { mesh, mat };
}

export function buildLevel(L) {
  if (S.levelGroup) { emit('levelUnload'); scene.remove(S.levelGroup); S.disposables.forEach(d => d.dispose()); }
  S.disposables = []; S.levelGroup = new THREE.Group(); scene.add(S.levelGroup);
  S.solids = []; S.doors = []; S.buttons = []; S.echoButtons = []; S.lasers = []; S.spikes = []; S.phases = [];
  S.staticBlockers = []; S.beams = [];

  for (const b of L.boxes) { S.staticBlockers.push(addBox(b)); S.solids.push(aabb(b)); }

  for (const d of L.doors || []) {
    const [x0, x1, y0, y1, z0, z1] = d.box;
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x220810, emissive: 0xff0055, emissiveIntensity: 1.4,
      transparent: true, opacity: 0.9 }));
    const geo = track(new THREE.BoxGeometry(x1 - x0 - 0.02, y1 - y0, z1 - z0 - 0.04));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(boxCenter(d.box));
    S.levelGroup.add(mesh);
    const door = { mesh, mat, top: y1, h: y1 - y0, openTime: d.open, openUntil: -1, open: false, amount: 0 };
    S.doors.push(door);
    const s = aabb(d.box); s.door = door; S.solids.push(s);
  }

  for (const b of L.buttons || []) {
    const [x, y, z] = b.pos, pad = makePad(x, y, z, 0xffb800, 0.35);
    S.buttons.push({ x, y, z, ...pad, doors: b.doors.map(k => S.doors[k]), down: false });
  }
  for (const b of L.echoButtons || []) {
    const [x, y, z] = b.pos, pad = makePad(x, y, z, 0x00f0ff, 0.5);
    S.echoButtons.push({ x, y, z, ...pad, doors: b.doors.map(k => S.doors[k]), down: false });
  }

  for (const l of L.lasers || []) {
    const [x0, x1, y0, y1, z0, z1] = l.box, w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const mat = track(new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const group = new THREE.Group(); group.position.copy(boxCenter(l.box));
    group.add(new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat));
    const beamMat = track(new THREE.MeshBasicMaterial({ color: 0xff8aa6 }));
    const alongX = w >= d;
    for (let by = 0.3; by < h; by += 0.45) {
      const beam = new THREE.Mesh(track(alongX ? new THREE.BoxGeometry(w, 0.04, 0.04) : new THREE.BoxGeometry(0.04, 0.04, d)), beamMat);
      beam.position.y = by - h / 2; group.add(beam);
    }
    S.levelGroup.add(group);
    S.lasers.push({ ...aabb(l.box), period: l.period, onTime: l.onTime, phase: l.phase || 0, active: false, warn: false,
      group, mat, beamMat });
  }

  for (const sb of L.spikes || []) {
    const [x0, x1, y0, y1, z0, z1] = sb;
    const nx = Math.max(1, Math.round((x1 - x0) / 0.5)), nz = Math.max(1, Math.round((z1 - z0) / 0.5));
    const geo = track(new THREE.ConeGeometry(0.18, y1 - y0, 6));
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x551122, emissive: 0xff0055, emissiveIntensity: 0.7 }));
    const inst = new THREE.InstancedMesh(geo, mat, nx * nz);
    const m = new THREE.Matrix4(); let k = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
      inst.setMatrixAt(k++, m.makeTranslation(x0 + (i + 0.5) * (x1 - x0) / nx, (y0 + y1) / 2, z0 + (j + 0.5) * (z1 - z0) / nz));
    S.levelGroup.add(inst);
    S.spikes.push(aabb(sb));
  }

  for (const p of L.phase || []) {
    const [x0, x1, y0, y1, z0, z1] = p.box, w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const mat = track(new THREE.MeshStandardMaterial({ color: 0x0a2a33, emissive: 0x00f0ff, emissiveIntensity: 0.3,
      transparent: true, opacity: 0.15, depthWrite: false }));
    const geo = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat); mesh.position.copy(boxCenter(p.box));
    const eg = track(new THREE.EdgesGeometry(geo));
    const lineMat = track(new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.5 }));
    mesh.add(new THREE.LineSegments(eg, lineMat));
    // the "shadow" the echo has to stand in
    const sgeo = track(new THREE.PlaneGeometry(w, d));
    const smat = track(new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.1, depthWrite: false }));
    const shadow = new THREE.Mesh(sgeo, smat); shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x0 + w / 2, (p.floorY ?? y0 - 3) + 0.02, z0 + d / 2);
    shadow.add(new THREE.LineSegments(track(new THREE.EdgesGeometry(sgeo)), lineMat));
    S.levelGroup.add(mesh, shadow);
    const phase = { x0, x1, z0, z1, solid: false, mesh, mat, smat, lineMat };
    S.phases.push(phase);
    const s = aabb(p.box); s.phase = phase; S.solids.push(s);
  }

  S.exitPos.set(...L.exit);
  {
    const geo = track(new THREE.TorusGeometry(1, 0.08, 12, 48));
    const mat = track(new THREE.MeshBasicMaterial({ color: 0x00ff88 }));
    S.exitMesh = new THREE.Mesh(geo, mat); S.exitMesh.position.copy(S.exitPos).add(new THREE.Vector3(0, 1.3, 0));
    const dgeo = track(new THREE.CircleGeometry(0.95, 32));
    const dmat = track(new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
    S.exitMesh.add(new THREE.Mesh(dgeo, dmat));
    const light = new THREE.PointLight(0x00ff88, 12, 10); light.position.copy(S.exitMesh.position);
    S.levelGroup.add(S.exitMesh, light);
  }
}
