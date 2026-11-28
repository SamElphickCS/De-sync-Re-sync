// Renderer, scene, camera, lights, post-processing, shared materials, and the player/echo meshes.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GlitchShader } from './glitchShader.js';
import { HALF_W, HEIGHT } from './config.js';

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
scene.fog = new THREE.Fog(0x0b0e14, 30, 80);

export const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 200);

scene.add(new THREE.HemisphereLight(0x9ab8ff, 0x0a0a14, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(12, 30, -4);
sun.target.position.set(0, 0, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, near: 1, far: 90 });
scene.add(sun, sun.target);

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

// ---- shared level materials ----
const gc = document.createElement('canvas'); gc.width = gc.height = 128;
{
  const g = gc.getContext('2d');
  g.fillStyle = '#161c2b'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#2a3b5c'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  g.strokeStyle = '#1e2940'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
}
export const gridTex = new THREE.CanvasTexture(gc);
gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
gridTex.colorSpace = THREE.SRGBColorSpace;
gridTex.anisotropy = 8;
export const sideMat = new THREE.MeshStandardMaterial({ color: 0x10141f, roughness: 0.95 });
export const edgeMat = new THREE.LineBasicMaterial({ color: 0x2d8fb3, transparent: true, opacity: 0.55 });

// ---- player ----
export const bodyGeo = new THREE.CapsuleGeometry(HALF_W, HEIGHT - 2 * HALF_W, 4, 14);
bodyGeo.translate(0, HEIGHT / 2, 0);
export const visorGeo = new THREE.BoxGeometry(0.42, 0.12, 0.12);

export const player = new THREE.Group();
{
  const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0xf2f5ff, emissive: 0x1a1a33, roughness: 0.4 }));
  body.castShadow = true;
  const visor = new THREE.Mesh(visorGeo, new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
  visor.position.set(0, 1.5, 0.26);
  player.add(body, visor);
}
scene.add(player);

// ---- echo (ghost) ----
export const CYAN = new THREE.Color(0x00f0ff), RED = new THREE.Color(0xff0055);
export const ghostMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.35,
  depthWrite: false, blending: THREE.AdditiveBlending });
export const ghostWire = new THREE.MeshBasicMaterial({ color: 0x00f0ff, wireframe: true, transparent: true, opacity: 0.25, depthWrite: false });
export const ghostRingMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
export const ghost = new THREE.Group();
export const ghostBody = new THREE.Group();   // body parts only (animated by taunts); the ring stays on the floor
{
  ghostBody.add(new THREE.Mesh(bodyGeo, ghostMat), new THREE.Mesh(bodyGeo, ghostWire));
  const v = new THREE.Mesh(visorGeo, ghostMat); v.position.set(0, 1.5, 0.26); ghostBody.add(v);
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
const tether = new THREE.Line(tetherGeo, tetherMat);
tether.frustumCulled = false;
scene.add(tether);

export const afterMatBase = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.5,
  depthWrite: false, blending: THREE.AdditiveBlending });
