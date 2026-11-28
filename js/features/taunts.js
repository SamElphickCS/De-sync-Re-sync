// Your echo gets bored. Stand still for a couple of seconds and it steps out of you,
// dances, and shows an emote bubble.
import * as THREE from 'three';
import { S } from '../state.js';
import { camera, ghostBody } from '../scene.js';
import { echoArt } from '../characters.js';
import { overrideEchoAnim } from '../anim.js';

const EMOTES = ['👋', 'zzz', 'lol', 'you good?', '( •_•)>⌐■-■', '*yawn*', '💅', 'any day now', '🕺', 'tick tock'];
const IDLE_BEFORE = 2.5;

const style = document.createElement('style');
style.textContent = `
  #emote { position:fixed; left:0; top:0; padding:4px 10px; border-radius:12px; background:rgba(0,240,255,.15);
    border:1px solid #00f0ff; color:#00f0ff; font-size:15px; white-space:nowrap; pointer-events:none; opacity:0; }`;
document.head.appendChild(style);
const el = document.createElement('div'); el.id = 'emote'; document.body.appendChild(el);

let idle = 0, emoteT = 0;
const v = new THREE.Vector3();

function reset() {
  idle = 0; emoteT = 0; el.style.opacity = 0;
  ghostBody.position.set(0, 0, 0); ghostBody.rotation.set(0, 0, 0); ghostBody.scale.set(1, 1, 1);
}

export function tick(dt) {
  if (S.state !== 'play') { if (idle) reset(); return; }
  const moving = Math.hypot(S.vel.x, S.vel.z) > 0.3 || !S.grounded;
  if (moving) { if (idle) reset(); return; }
  idle += dt;
  if (idle < IDLE_BEFORE) return;

  const k = idle - IDLE_BEFORE;
  const step = Math.min(1, k * 2);                       // step out of you so it's visible
  ghostBody.position.set(0.9 * step + 0.25 * Math.sin(k * 3), Math.abs(Math.sin(k * 6)) * 0.35, 0);
  ghostBody.rotation.y = k * 4;
  const sq = 0.1 * Math.sin(k * 12);
  ghostBody.scale.set(1 + sq, 1 - sq, 1 + sq);
  echoArt.userData.state.opacity = 1;       // fully visible while it shows off
  overrideEchoAnim('dance');                // art/requests/echo.txt: dance (loop)

  if ((emoteT -= dt) <= 0) { emoteT = 3; el.textContent = EMOTES[Math.floor(Math.random() * EMOTES.length)]; }
  ghostBody.updateWorldMatrix(true, false);
  ghostBody.getWorldPosition(v); v.y += 2.3; v.project(camera);
  el.style.transform = `translate(${(v.x + 1) / 2 * innerWidth}px, ${(1 - v.y) / 2 * innerHeight}px) translate(-50%, -100%)`;
  el.style.opacity = v.z < 1 ? 1 : 0;
}
