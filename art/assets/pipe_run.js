import * as THREE from 'three';
import { PALETTE } from '../materials.js';

const BOUNDS = [0.6, 0.6, 6]; // PIVOT: center

export function createAsset(options = {}) {
  const w = options.width ?? BOUNDS[0];
  const h = options.height ?? BOUNDS[1];
  const d = options.depth ?? BOUNDS[2];

  const group = new THREE.Group();
  const cs = Math.min(w, h);

  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x18202c,
    emissive: PALETTE.voidDark,
    emissiveIntensity: 0.15,
    roughness: 0.42,
    metalness: 0.82,
    flatShading: true,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    emissive: 0x05141c,
    emissiveIntensity: 0.2,
    roughness: 0.35,
    metalness: 0.85,
    flatShading: true,
  });

  // 3 parallel pipes of distinct thicknesses along Z
  const rMain = cs * 0.18;
  const rSub1 = cs * 0.12;
  const rSub2 = cs * 0.085;

  const pMain = new THREE.Mesh(new THREE.CylinderGeometry(rMain, rMain, d, 8), pipeMat);
  pMain.rotation.x = Math.PI / 2;
  pMain.position.set(-cs * 0.14, -cs * 0.06, 0);
  pMain.castShadow = true;
  pMain.receiveShadow = true;
  group.add(pMain);

  const pSub1 = new THREE.Mesh(new THREE.CylinderGeometry(rSub1, rSub1, d, 8), pipeMat);
  pSub1.rotation.x = Math.PI / 2;
  pSub1.position.set(cs * 0.20, -cs * 0.12, 0);
  pSub1.castShadow = true;
  pSub1.receiveShadow = true;
  group.add(pSub1);

  const pSub2 = new THREE.Mesh(new THREE.CylinderGeometry(rSub2, rSub2, d, 6), pipeMat);
  pSub2.rotation.x = Math.PI / 2;
  pSub2.position.set(cs * 0.14, cs * 0.18, 0);
  pSub2.castShadow = true;
  pSub2.receiveShadow = true;
  group.add(pSub2);

  // Clamp brackets every ~2 m along Z
  const numBrackets = Math.max(2, Math.round(d / 2) + 1);
  const bracketGeo = new THREE.BoxGeometry(w * 0.92, h * 0.86, 0.11);
  const brackets = new THREE.InstancedMesh(bracketGeo, collarMat, numBrackets);
  const dummy = new THREE.Object3D();
  const span = Math.max(0.2, d - 0.5);
  for (let i = 0; i < numBrackets; i++) {
    const bz = numBrackets === 1 ? 0 : -span * 0.5 + (i / (numBrackets - 1)) * span;
    dummy.position.set(0, 0, bz);
    dummy.updateMatrix();
    brackets.setMatrixAt(i, dummy.matrix);
  }
  brackets.instanceMatrix.needsUpdate = true;
  brackets.castShadow = true;
  brackets.receiveShadow = true;
  group.add(brackets);

  // Valve junction collar + octagonal wheel near middle
  const valveZ = d * 0.14;
  const valveBody = new THREE.Mesh(new THREE.CylinderGeometry(rMain * 1.32, rMain * 1.32, 0.22, 8), collarMat);
  valveBody.rotation.x = Math.PI / 2;
  valveBody.position.set(-cs * 0.14, -cs * 0.06, valveZ);
  valveBody.castShadow = true;
  valveBody.receiveShadow = true;
  group.add(valveBody);

  const wheelMat = new THREE.MeshStandardMaterial({
    color: PALETTE.clientCyan,
    emissive: PALETTE.clientCyan,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.6,
    flatShading: true,
  });
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(cs * 0.16, 0.02, 5, 8), wheelMat);
  wheel.rotation.y = Math.PI / 2;
  wheel.position.set(-cs * 0.34, -cs * 0.06, valveZ);
  group.add(wheel);

  // Neon pulse strip running along +Z
  const stripMat = new THREE.ShaderMaterial({
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uLength: { value: d },
        uCyan: { value: new THREE.Color(PALETTE.clientCyan) },
        uMint: { value: new THREE.Color(PALETTE.safeMint) },
      },
    ]),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLength;
      uniform vec3 uCyan;
      uniform vec3 uMint;
      varying vec2 vUv;
      #include <fog_pars_fragment>
      void main() {
        // Box top/side UV runs along Z; pulse moves in +Z
        float pulse = pow(0.5 + 0.5 * sin(vUv.y * uLength * 2.1 - uTime * 5.0), 4.0);
        vec3 col = mix(uCyan, uMint, pulse * 0.75);
        float alpha = 0.32 + 0.65 * pulse;
        gl_FragColor = vec4(col, alpha);
        #include <fog_fragment>
      }
    `,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, d), stripMat);
  strip.position.set(-cs * 0.14, rMain + 0.02 - cs * 0.06, 0);
  group.add(strip);

  // Subtle joint spark / steam puff at valve
  const puffMat = new THREE.MeshBasicMaterial({
    color: PALETTE.safeMint,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const puff = new THREE.Mesh(new THREE.OctahedronGeometry(cs * 0.14, 0), puffMat);
  puff.position.set(-cs * 0.14, rMain + 0.04 - cs * 0.06, valveZ);
  group.add(puff);

  group.userData.state = {};
  group.userData.update = (time, desyncState) => {
    if (!desyncState) return;
    stripMat.uniforms.uTime.value = time;

    const cycle = (time * 0.45) % 1;
    if (cycle < 0.25) {
      const p = cycle / 0.25;
      const sc = 0.4 + p * 1.4;
      puff.scale.set(sc, sc, sc);
      puff.position.y = rMain + 0.04 - cs * 0.06 + p * 0.12;
      puff.rotation.set(time * 9.0, time * 7.0, 0);
      puffMat.opacity = 0.65 * (1 - p);
    } else {
      puffMat.opacity = 0;
    }
  };

  return group;
}
