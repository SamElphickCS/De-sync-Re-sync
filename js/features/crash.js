// Fake crash for levels with a `crash` block (level 9). Touching the trigger freezes the game behind a
// SYNC FAULT screen. Any key "restarts" (and fails again); Q snaps you back to before the crash,
// and the crash turns out to have deleted the wall in your way.
import { S } from '../state.js';
import { on, emit } from '../events.js';
import { flashHud } from '../hud.js';
import { overlapsAt } from '../physics.js';
import { aabb, addExitSign } from '../level.js';
import { play } from '../sfx.js';
import { addArt, removeArt } from '../art.js';
import { createAsset as createExit } from '../../art/assets/exit.js';

const style = document.createElement('style');
style.textContent = `
  #crash { position:fixed; inset:0; z-index:50; background:#000; color:#d8e6ff; display:none;
    font-family: ui-monospace, Menlo, Consolas, monospace; font-size:15px; line-height:1.6; padding:6vh 7vw; white-space:pre-wrap; }
  #crash .red { color:#ff0055; } #crash .dim { opacity:.55; }
  #crash .hint { color:#00f0ff; opacity:0; transition:opacity 2s; }
  #crash.glitchy { animation: crashshake .18s steps(2) infinite; }
  @keyframes crashshake { 0%{transform:translate(0)} 50%{transform:translate(3px,-1px) skewX(1deg)} 100%{transform:translate(-2px,1px)} }`;
document.head.appendChild(style);
const el = document.createElement('div'); el.id = 'crash'; document.body.appendChild(el);

const hex = () => '0x' + Math.floor(Math.random() * 0xffffffff).toString(16).toUpperCase().padStart(8, '0');
function crashText(extra = '') {
  return `<span class="red">FATAL SYNC FAULT</span>

OUT_OF_SYNC has stopped syncing because reality and your echo disagree about what happened.

  error:   TIMELINE_DESYNC (${hex()})
  where:   echo.js, approximately ${S.L ? S.L.delay : 3} seconds ago
  cause:   you walked into the exit. why would you do that.

<span class="dim">  at doSnap        (echo.js:42)
  at you           (reality.js:1)
  at everything    (universe.js:∞)
  at SYNCY         (narrator.js:♥)

Dumping memories to disk... ${Math.floor(30 + Math.random() * 60)}%</span>
${extra}
Press any key to restart.

<span class="hint" id="crashHint">...or press Q to go back to before this happened.</span>`;
}

let active = false, crashed = false, trigger = null, ring = null, sign = null, hintTimer = 0, restarting = false;

on('levelStart', ({ level }) => {
  hide(); crashed = false; ring = null; sign = null;
  trigger = level.crash ? aabb(level.crash.trigger) : null;
  if (level.crash && level.crash.fakeExit) {
    ring = addArt(createExit());                     // looks exactly like the real exit
    ring.position.set(...level.crash.fakeExit);
    sign = addExitSign(...level.crash.fakeExit);     // ...with the same EXIT sign
  }
});

function show(extra) {
  el.innerHTML = crashText(extra); el.style.display = 'block'; el.classList.add('glitchy');
  setTimeout(() => el.classList.remove('glitchy'), 400);
  clearTimeout(hintTimer); hintTimer = setTimeout(() => { const h = document.getElementById('crashHint'); if (h) h.style.opacity = 1; }, 3000);
}
function hide() { active = false; restarting = false; el.style.display = 'none'; clearTimeout(hintTimer); }

function crash() {
  active = true; S.state = 'crashed';
  if (document.exitPointerLock) document.exitPointerLock();
  play('ui.glitch', { vol: 0.5 }); play('ui.error', { vol: 0.45, delay: 0.08 }); play('ui.error', { vol: 0.3, delay: 0.25, rate: 0.7 });
  show(); emit('crash');
}

function fakeRestart() {
  if (restarting) return;
  restarting = true;
  el.innerHTML = 'Restarting';
  let dots = 0;
  const iv = setInterval(() => { el.innerHTML = 'Restarting' + '.'.repeat(++dots % 4) + `\n\n[${'█'.repeat(dots)}${'░'.repeat(Math.max(0, 12 - dots))}]`; }, 150);
  setTimeout(() => {
    clearInterval(iv); restarting = false;
    if (active) show('\n<span class="red">RESTART FAILED: you are still out of sync. (Have you tried going back?)</span>\n');
  }, 2000);
}

function recover() {
  hide(); crashed = true;
  // the crash "deleted" the wall(s)
  const idx = S.L.crash.removes || [];
  const meshes = idx.map(i => S.staticBlockers[i]), solids = idx.map(i => S.solids[i]);
  meshes.forEach(m => removeArt(m));
  S.staticBlockers = S.staticBlockers.filter(m => !meshes.includes(m));
  S.solids = S.solids.filter(s => !solids.includes(s));
  if (ring) { removeArt(ring); ring = null; }
  if (sign) { removeArt(sign); sign = null; }
  S.glitch = 1.3; flashHud();
  S.state = 'play'; S.wantSnap = true;            // snap back to before the crash
  play('ui.confirm', { vol: 0.35 });
  emit('crashRecovered');
}

on('key', ({ code }) => {
  if (!active) return;
  if (code === 'KeyQ' || code === 'KeyE') recover(); else fakeRestart();
});

on('step', () => {
  if (!trigger || crashed || active || S.state !== 'play') return;
  if (overlapsAt(S.pos.x, S.pos.y, S.pos.z, trigger)) crash();
});

export function tick(dt) {
}
