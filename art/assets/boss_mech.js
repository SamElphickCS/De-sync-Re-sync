import * as THREE from 'three';
import { PALETTE, damp } from '../materials.js';

const BOUNDS = [7.0, 9.5, 7.0]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x111520,
    roughness: 0.38,
    metalness: 0.72,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x222938,
    emissive: PALETTE.hazardAmber,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: PALETTE.serverMagenta,
    emissive: PALETTE.serverMagenta,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.3,
  });

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  // 4 mechanical stabilizer legs
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const legPivot = new THREE.Group();
    legPivot.position.set(Math.cos(ang) * 1.4, 2.2, Math.sin(ang) * 1.4);
    legPivot.rotation.y = -ang;
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.3, 0.75), hullMat);
    legMesh.position.set(0.6, -1.0, 0);
    legMesh.rotation.z = -0.22;
    legMesh.castShadow = legMesh.receiveShadow = true;
    const footMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 1.1), trimMat);
    footMesh.position.set(0.9, -2.0, 0);
    footMesh.castShadow = footMesh.receiveShadow = true;
    legPivot.add(legMesh, footMesh);
    bodyRoot.add(legPivot);
    legs.push(legPivot);
  }

  // Pelvis / reactor pedestal
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 1.4, 8), hullMat);
  pelvis.position.y = 2.6;
  pelvis.castShadow = pelvis.receiveShadow = true;
  bodyRoot.add(pelvis);

  // Rotating torso
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 3.6;
  bodyRoot.add(torsoPivot);

  const chest = new THREE.Mesh(new THREE.OctahedronGeometry(1.9, 1), hullMat);
  chest.scale.set(1.15, 1.0, 0.85);
  chest.position.y = 1.4;
  chest.castShadow = chest.receiveShadow = true;
  torsoPivot.add(chest);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), coreMat);
  core.position.set(0, 1.4, 1.15);
  torsoPivot.add(core);

  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.08, 6, 16), coreMat);
  coreRing.position.set(0, 1.4, 1.1);
  torsoPivot.add(coreRing);

  const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.05, 1.3), hullMat);
  head.position.set(0, 3.2, 0.25);
  head.castShadow = head.receiveShadow = true;
  torsoPivot.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.25), coreMat);
  visor.position.set(0, 3.25, 0.82);
  torsoPivot.add(visor);

  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 2.3, 2.2, 0);
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.4), trimMat);
    pauldron.castShadow = pauldron.receiveShadow = true;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.0, 0.9), hullMat);
    forearm.position.set(0, -1.3, 0.45);
    forearm.castShadow = forearm.receiveShadow = true;
    const emitter = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.07, 6, 12), coreMat);
    emitter.position.set(0, -2.2, 0.9);
    arm.add(pauldron, forearm, emitter);
    torsoPivot.add(arm);
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  const pylons = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
    torsoPivot.add(p);
    pylons.push(p);
  }

  let prevTime = -1;
  let downBlend = 0;
  let deadBlend = 0;

  group.userData.state = { anim: 'idle', animTime: 0, hpRatio: 1, aimYaw: 0, charge: 0 };
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const s = group.userData.state || {};
    const dt = prevTime < 0 ? 0.016 : Math.max(0.001, Math.min(0.05, time - prevTime));
    prevTime = time;

    const anim = s.anim || 'idle';
    const at = s.animTime || 0;
    const hpRatio = s.hpRatio ?? 1;
    const charge = s.charge || 0;

    const isDown = anim === 'down' || anim === 'defeated';
    downBlend = damp(downBlend, isDown ? 1 : 0, 6, dt);
    deadBlend = damp(deadBlend, anim === 'defeated' ? 1 : 0, 5, dt);

    // Shield pylons count down with hpRatio
    const activePylons = Math.round(Math.max(0, Math.min(1, hpRatio)) * 4);
    for (let i = 0; i < 4; i++) {
      pylons[i].visible = !isDown && i < activePylons;
      const a = time * 1.4 + (i * Math.PI) * 0.5;
      pylons[i].position.set(Math.cos(a) * 3.0, 2.7 + Math.sin(time * 3 + i) * 0.25, Math.sin(a) * 3.0);
      pylons[i].rotation.y = -a;
    }

    if (anim === 'rise') {
      const k = Math.min(1, at / 1.5);
      bodyRoot.position.y = -6.0 * (1 - k);
    } else {
      bodyRoot.position.y = -1.9 * downBlend + (isDown ? 0 : Math.sin(time * 2.2) * 0.12);
    }

    torsoPivot.rotation.y = isDown ? 0 : damp(torsoPivot.rotation.y, s.aimYaw || 0, 8, dt);
    torsoPivot.rotation.x = 1.05 * downBlend + (anim === 'hit' ? -0.35 : 0);

    const spread = anim === 'cage' || anim === 'summon' ? 0.9 : 0.18;
    const raise = anim === 'quadrant' ? -1.1 - charge * 0.4 : (anim === 'laser' ? -1.45 : -0.2);
    armL.rotation.z = damp(armL.rotation.z, -spread - downBlend * 0.4, 8, dt);
    armR.rotation.z = damp(armR.rotation.z, spread + downBlend * 0.4, 8, dt);
    armL.rotation.x = damp(armL.rotation.x, raise + downBlend * 0.8, 8, dt);
    armR.rotation.x = damp(armR.rotation.x, raise + downBlend * 0.8, 8, dt);

    coreRing.rotation.z = time * (2.2 + charge * 5.0);
    coreMat.emissive.setHex(deadBlend > 0.5 ? PALETTE.safeGreen : PALETTE.serverMagenta);
    coreMat.emissiveIntensity = deadBlend > 0.5 ? 0.35 : (isDown ? 0.45 + 0.35 * Math.sin(time * 18) : 1.8 + charge * 2.2);
    if (deadBlend > 0.5) bodyRoot.scale.y = Math.max(0.45, 1 - deadBlend * 0.55);
    else bodyRoot.scale.y = 1;
  };

  return group;
}
