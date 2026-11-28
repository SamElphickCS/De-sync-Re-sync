import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [1, 2.4, 0.8]; // PIVOT: bottom_center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const root = new THREE.Group();
  root.scale.set(w / BOUNDS[0], h / BOUNDS[1], d / BOUNDS[2]);
  group.add(root);

  const chassisMat = new THREE.MeshStandardMaterial({
    color: PALETTE.voidDark,
    emissive: 0x051018,
    emissiveIntensity: 0.2,
    roughness: 0.45,
    metalness: 0.8,
    flatShading: true,
  });
  const bayMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    emissive: 0x040c14,
    emissiveIntensity: 0.15,
    roughness: 0.38,
    metalness: 0.78,
    flatShading: true,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x242e3e,
    roughness: 0.35,
    metalness: 0.85,
    flatShading: true,
  });

  // Main cabinet chassis
  const bodyGeo = new THREE.BoxGeometry(0.96, 2.26, 0.76);
  const body = new THREE.Mesh(bodyGeo, chassisMat);
  body.position.y = 1.13;
  body.castShadow = true;
  body.receiveShadow = true;
  body.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(bodyGeo, 15),
      new THREE.LineBasicMaterial({ color: PALETTE.clientCyan, transparent: true, opacity: 0.28 })
    )
  );
  root.add(body);

  // Vertical side bezel rails on +Z front
  const bezelGeo = new THREE.BoxGeometry(0.06, 2.12, 0.04);
  for (let side = -1; side <= 1; side += 2) {
    const rail = new THREE.Mesh(bezelGeo, railMat);
    rail.position.set(side * 0.44, 1.13, 0.38);
    rail.castShadow = true;
    rail.receiveShadow = true;
    root.add(rail);
  }

  // 8 stacked server drive bays on +Z
  const bayGeo = new THREE.BoxGeometry(0.76, 0.20, 0.035);
  const handleGeo = new THREE.BoxGeometry(0.56, 0.025, 0.025);
  for (let i = 0; i < 8; i++) {
    const by = 0.28 + i * 0.245;
    const bay = new THREE.Mesh(bayGeo, bayMat);
    bay.position.set(0, by, 0.375);
    bay.castShadow = true;
    bay.receiveShadow = true;
    root.add(bay);

    const handle = new THREE.Mesh(handleGeo, railMat);
    handle.position.set(-0.04, by - 0.04, 0.398);
    root.add(handle);
  }

  // 3 top cable bundles curving toward -Z (strictly inside y <= 2.4)
  const cableGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.46, 6);
  for (let i = -1; i <= 1; i++) {
    const cable = new THREE.Mesh(cableGeo, railMat);
    cable.rotation.x = Math.PI / 2 - 0.35;
    cable.position.set(i * 0.22, 2.31, -0.14);
    cable.castShadow = true;
    root.add(cable);
  }

  // Column of 14 status LEDs on +Z front (12 cyan/mint + 1 amber warning LED)
  const ledCount = 14;
  const ledGeo = new THREE.BoxGeometry(0.042, 0.036, 0.022);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, ledCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ledCount; i++) {
    dummy.position.set(0.32, 0.24 + i * 0.14, 0.398);
    dummy.updateMatrix();
    leds.setMatrixAt(i, dummy.matrix);
  }
  leds.instanceMatrix.needsUpdate = true;
  root.add(leds);

  const cCyan = new THREE.Color(PALETTE.clientCyan);
  const cMint = new THREE.Color(PALETTE.safeMint);
  const cAmber = new THREE.Color(PALETTE.hazardAmber);
  const cOff = new THREE.Color(0x0b1018);
  const tmpCol = new THREE.Color();

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    const desync = Math.max(0, Math.min(1, desyncState.desync || 0));
    const speed = 1.0 + desync * 4.5;

    for (let i = 0; i < ledCount; i++) {
      const hash = Math.abs(Math.sin((i + 1) * 17.31) * 43758.5453) % 1;
      const wave = Math.sin(time * (2.5 + hash * 5.0) * speed + i * 1.4);
      const darkDrop = desync > 0.45 && hash < desync * 0.5 && Math.sin(time * 13.0 + i) > 0.1;

      if (darkDrop) {
        tmpCol.copy(cOff);
      } else {
        const base = i === 11 ? cAmber : (i % 3 === 0 ? cMint : cCyan);
        const lit = wave > -0.15 ? 1.0 : 0.18;
        tmpCol.copy(cOff).lerp(base, lit);
      }
      leds.setColorAt(i, tmpCol);
    }
    if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
  };

  return group;
}
