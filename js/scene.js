// Renderer, scene, camera, lights, post-processing, and the game-owned player/echo transform groups.
// All visible objects except gameplay indicators (echo ring, tether) are art assets: see js/art.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GlitchShader } from './glitchShader.js';

// If WebGL is unavailable the game logic still runs (so __oos playtests work); only drawing is skipped.
export let renderer = null;
try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { console.warn('WebGL unavailable:', e.message); }
if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);
} else {
  document.getElementById('ovText').innerHTML = '<b style="color:#ff0055">WebGL is unavailable in this browser, so the 3D view can\'t render.</b><br>' +
    'Open this page in Chrome or Firefox with hardware acceleration turned on.';
}
export const canvas = renderer ? renderer.domElement : document.createElement('canvas');

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e14);
scene.fog = new THREE.Fog(0x0b0e14, 35, 115);

export const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 600);

export const hemiLight = new THREE.HemisphereLight(0x9ab8ff, 0x0a0a14, 1.3);
scene.add(hemiLight);
export const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(12, 30, -4);
sun.target.position.set(0, 0, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 1, far: 90 });
scene.add(sun, sun.target);

export function applyThemeLighting(theme) {
  if (theme === 'meadow') {
    scene.background.setHex(0x78c8ff);
    scene.fog.color.setHex(0x8fd6ff);
    scene.fog.near = 55; scene.fog.far = 190;
    hemiLight.color.setHex(0xb8e4ff); hemiLight.groundColor.setHex(0x4a7d43); hemiLight.intensity = 1.45;
    sun.color.setHex(0xfff6e0); sun.intensity = 2.4; sun.position.set(18, 36, -8);
  } else if (theme === 'desert') {
    scene.background.setHex(0x3a2542);
    scene.fog.color.setHex(0x7d4c55);
    scene.fog.near = 50; scene.fog.far = 180;
    hemiLight.color.setHex(0x9b6b8e); hemiLight.groundColor.setHex(0x8a5234); hemiLight.intensity = 1.25;
    sun.color.setHex(0xffa463); sun.intensity = 2.3; sun.position.set(-28, 16, 18);
  } else if (theme === 'winter') {
    scene.background.setHex(0x0c172b);
    scene.fog.color.setHex(0x132440);
    scene.fog.near = 45; scene.fog.far = 165;
    hemiLight.color.setHex(0x6e98d6); hemiLight.groundColor.setHex(0x283a54); hemiLight.intensity = 1.15;
    sun.color.setHex(0xcce2ff); sun.intensity = 1.85; sun.position.set(14, 28, -14);
  } else {
    scene.background.setHex(0x0b0e14);
    scene.fog.color.setHex(0x0b0e14);
    scene.fog.near = 35; scene.fog.far = 115;
    hemiLight.color.setHex(0x9ab8ff); hemiLight.groundColor.setHex(0x0a0a14); hemiLight.intensity = 1.3;
    sun.color.setHex(0xffffff); sun.intensity = 2.2; sun.position.set(12, 30, -4);
  }
}

export let composer = null, glitchPass = { uniforms: GlitchShader.uniforms };
if (renderer) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  glitchPass = new ShaderPass(GlitchShader);
  composer.addPass(glitchPass);
  composer.addPass(new OutputPass());
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (renderer) { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); }
});

// ---- player ----
// game-owned transform; the player art (art/assets/player.js) is attached in js/characters.js
export const player = new THREE.Group();
scene.add(player);

// ---- echo (ghost) ----
export const CYAN = new THREE.Color(0x00f0ff), RED = new THREE.Color(0xff0055);
export const ghostRingMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
export const ghost = new THREE.Group();
export const ghostBody = new THREE.Group();   // holds the echo art (js/characters.js); animated by taunts. The ring stays on the floor
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.55, 32), ghostRingMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  ghost.add(ghostBody, ring);
}
scene.add(ghost);

// ---- tether: the path a snap would undo ----
export const TETHER_N = 48;
export const tetherGeo = new THREE.BufferGeometry();
tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TETHER_N * 3), 3));
export const tetherMat = new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.55 });
export const tether = new THREE.Line(tetherGeo, tetherMat);
tether.frustumCulled = false;
scene.add(tether);
