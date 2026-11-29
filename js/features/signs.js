// Look at a signpost (art/assets/info_sign.js) and it zooms in to fill the screen so you can read it.
// Purely a read-only overlay: it never touches gameplay state. Look away and it shrinks back to the sign.
import * as THREE from 'three';
import { S } from '../state.js';
import { on } from '../events.js';
import { camera } from '../scene.js';
import { play } from '../sfx.js';

const SHOW_ANGLE = THREE.MathUtils.degToRad(9);    // looking within this cone of the board opens it
const HIDE_ANGLE = THREE.MathUtils.degToRad(16);   // ...and it stays open until you look this far away
const MAX_DIST = 14;
const ASPECT = 640 / 368;                           // same as the board texture
const ZOOM_MS = 380;

const WOOD = { meadow: '#c8975a', desert: '#d2a56a', winter: '#a9825a' };

const style = document.createElement('style');
style.textContent = `
  #signZoom { position:fixed; inset:0; pointer-events:none; z-index:6; display:flex; align-items:center; justify-content:center; visibility:hidden; }
  #signZoom .board { container-type:size; box-sizing:border-box; width:min(94vw, calc(86vh * ${ASPECT})); aspect-ratio:${ASPECT};
    border:1.6cqmin solid #4e3320; border-radius:6px; padding:5% 6%; text-align:center; color:#2b1a0a; font-weight:700;
    display:flex; flex-direction:column; justify-content:center; box-shadow:0 20px 60px rgba(0,0,0,.55);
    background:repeating-linear-gradient(0deg, rgba(60,35,10,.14) 0 3px, transparent 3px 46px), var(--wood, #c8975a);
    transform-origin:center center; will-change:transform, opacity; }
  #signZoom .t { font-size:11cqh; color:#7a1a00; letter-spacing:.08em; padding-bottom:3cqh; margin-bottom:5cqh; border-bottom:.8cqh solid rgba(43,26,10,.45); }
  #signZoom .b { font-size:var(--bs, 7cqh); line-height:1.28; white-space:pre-line; }
  #signZoom .esc { position:absolute; bottom:2vh; left:0; right:0; text-align:center; font-size:11px; letter-spacing:.2em; color:#e8fbff; opacity:.6; text-shadow:0 0 6px #000; }`;
document.head.appendChild(style);

const root = document.createElement('div'); root.id = 'signZoom';
const board = document.createElement('div'); board.className = 'board';
const titleEl = document.createElement('div'); titleEl.className = 't';
const bodyEl = document.createElement('div'); bodyEl.className = 'b';
board.append(titleEl, bodyEl); root.append(board);
document.body.appendChild(root);

let signs = [];                 // [{ group, title, text, theme }]
let open = null;                // the sign currently zoomed
let hideTimer = 0;

const tmpPos = new THREE.Vector3(), tmpDir = new THREE.Vector3(), tmpFwd = new THREE.Vector3(), tmpN = new THREE.Vector3();
const corner = new THREE.Vector3();

function collect() {
  signs = [];
  if (!S.levelGroup) return;
  S.levelGroup.traverse(o => { if (o.userData && o.userData.sign) signs.push({ group: o, ...o.userData.sign }); });
}
on('levelStart', () => { collect(); close(true); });
on('levelUnload', () => { signs = []; close(true); });

// where the board sits on screen right now, as {cx, cy, w, h} in CSS pixels (or null if behind the camera)
function screenRect(sign) {
  const g = sign.group, sc = g.scale.x;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of [[-1.3, 0.85], [1.3, 0.85], [-1.3, 2.35], [1.3, 2.35]]) {
    corner.set(x * sc, y * sc, 0).applyMatrix4(g.matrixWorld).project(camera);
    if (corner.z > 1) return null;
    const px = (corner.x * 0.5 + 0.5) * innerWidth, py = (-corner.y * 0.5 + 0.5) * innerHeight;
    minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
  }
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: Math.max(40, maxX - minX), h: Math.max(24, maxY - minY) };
}

// transform that squeezes the full-size board onto the sign's on-screen rectangle
function squeeze(sign) {
  const r = screenRect(sign), b = board.getBoundingClientRect();
  if (!r || !b.width) return 'scale(.2)';
  const s = r.w / b.width;
  return `translate(${(r.cx - innerWidth / 2).toFixed(1)}px, ${(r.cy - innerHeight / 2).toFixed(1)}px) scale(${s.toFixed(4)})`;
}

function openSign(sign) {
  clearTimeout(hideTimer);
  open = sign;
  play('book.open', { vol: 0.16, jitter: 0.05 }); play('ui.maximize', { vol: 0.08 });
  titleEl.textContent = sign.title; bodyEl.textContent = sign.text;
  const n = sign.text.length;
  board.style.setProperty('--bs', (n < 110 ? 8 : n < 170 ? 6.8 : n < 240 ? 5.8 : 5) + 'cqh');
  board.style.setProperty('--wood', WOOD[sign.theme] || WOOD.meadow);
  root.style.visibility = 'visible';
  board.style.transition = 'none'; board.style.opacity = '0.2'; board.style.transform = squeeze(sign);
  void board.offsetWidth;
  board.style.transition = `transform ${ZOOM_MS}ms cubic-bezier(.2,.8,.2,1), opacity ${ZOOM_MS}ms ease-out`;
  board.style.opacity = '1'; board.style.transform = 'none';
}

function close(instant = false) {
  if (!open && !instant) return;
  const sign = open; open = null;
  if (sign && !instant) { play('book.close', { vol: 0.12 }); play('ui.minimize', { vol: 0.07 }); }
  if (instant || !sign) { root.style.visibility = 'hidden'; clearTimeout(hideTimer); return; }
  board.style.transform = squeeze(sign); board.style.opacity = '0';
  clearTimeout(hideTimer); hideTimer = setTimeout(() => { if (!open) root.style.visibility = 'hidden'; }, ZOOM_MS);
}

// how far the camera's view direction is from the board, and whether the printed face is toward the camera
function aim(sign) {
  const g = sign.group, sc = g.scale.x;
  tmpPos.set(0, 1.6 * sc, 0).applyMatrix4(g.matrixWorld);                 // board centre
  tmpDir.copy(tmpPos).sub(camera.position);
  const dist = tmpDir.length();
  if (dist > MAX_DIST || dist < 0.5) return null;
  tmpDir.divideScalar(dist);
  camera.getWorldDirection(tmpFwd);
  tmpN.set(0, 0, -1).transformDirection(g.matrixWorld);                    // the face with the writing
  if (tmpN.dot(tmpDir) > -0.15) return null;                               // we're behind / beside it
  return { angle: Math.acos(Math.min(1, tmpFwd.dot(tmpDir))), dist };
}

export function tick() {
  if (S.state !== 'play' || !signs.length) { if (open) close(true); return; }
  camera.updateMatrixWorld();
  for (const s of signs) s.group.updateWorldMatrix(true, false);
  if (open) {
    const a = aim(open);
    if (!a || a.angle > HIDE_ANGLE) close();
    return;
  }
  let best = null, bestAngle = SHOW_ANGLE;
  for (const s of signs) {
    const a = aim(s);
    if (a && a.angle < bestAngle) { best = s; bestAngle = a.angle; }
  }
  if (best) openSign(best);
}

// test hook
window.__oosSigns = { get count() { return signs.length; }, get open() { return open ? open.title : null; } };
