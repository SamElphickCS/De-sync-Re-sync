// Level-intro title card: when a level is freshly entered, the level name decodes out of scrambled glyphs
// in the upper-middle of the screen (number + title + per-theme sector line), with an RGB-split flicker and a
// thin cyan scanline bar, then fades out after ~2.6 s. Respawns after 'fail' (and R restarts) re-emit
// levelStart for the same level, so we only show it when the level index/pack changes, or after the menu.
// Purely cosmetic DOM: pointer-events:none, never touches gameplay state.
import { S } from '../state.js';
import { on } from '../events.js';

const HOLD_MS = 2600;      // fully readable time before fading
const FADE_MS = 600;
const STEP_MS = 42;        // how often scrambled glyphs re-roll (steppy, cheap)
const GLYPHS = '!<>-_\\/[]{}=+*^?#%&01ABCDEFKXZ';

const SECTORS = {
  meadow: 'SECTOR 01 · SKY GARDENS',
  desert: 'SECTOR 02 · DUSK EXPANSE',
  winter: 'SECTOR 03 · FROZEN CACHE',
  boss:   'SECTOR 04 · KERNEL PANIC',
};

// ---------------- DOM ----------------
const style = document.createElement('style');
style.textContent = `
  #titleCard { position:fixed; left:0; right:0; top:28%; transform:translateY(-50%); z-index:20;
    pointer-events:none; text-align:center; display:none; opacity:0; padding:0 16px; box-sizing:border-box;
    font-family:ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace; color:#e8fbff; }
  #titleCard .tc-num { display:inline-flex; align-items:center; gap:14px; font-size:13px; letter-spacing:.5em;
    color:#00f0ff; text-shadow:0 0 10px rgba(0,240,255,.55); margin-bottom:8px; padding-left:.5em; }
  #titleCard .tc-num::before, #titleCard .tc-num::after { content:''; width:38px; height:1px;
    background:linear-gradient(90deg, rgba(0,240,255,0), rgba(0,240,255,.8)); }
  #titleCard .tc-num::after { transform:scaleX(-1); }
  #titleCard .tc-num:empty { display:none; }
  #titleCard .tc-title { font-size:clamp(26px, 5.4vw, 62px); font-weight:800; letter-spacing:.24em; padding-left:.24em;
    line-height:1.1; white-space:nowrap; text-shadow:0 0 22px rgba(0,240,255,.35); }
  #titleCard .tc-bar { position:relative; height:2px; width:min(520px, 80%); margin:12px auto 10px; overflow:hidden;
    background:rgba(0,240,255,.14); transform:scaleX(0); transform-origin:50% 50%; }
  #titleCard .tc-bar::after { content:''; position:absolute; top:0; bottom:0; width:30%; left:-30%;
    background:linear-gradient(90deg, rgba(0,240,255,0), #00f0ff, rgba(0,240,255,0)); box-shadow:0 0 10px #00f0ff; }
  #titleCard .tc-sub { font-size:12px; letter-spacing:.42em; padding-left:.42em; color:rgba(232,251,255,.72);
    min-height:1em; }
  #titleCard .tc-sub:empty { display:none; }

  #titleCard.on { display:block; animation:tcIn .22s steps(3) forwards; }
  #titleCard.on .tc-title { animation:tcSplit 2.6s steps(1) 1 forwards; }
  #titleCard.on .tc-bar { animation:tcBar .55s cubic-bezier(.2,.9,.2,1) .12s forwards; }
  #titleCard.on .tc-bar::after { animation:tcSweep 1.4s linear .3s 2; }
  #titleCard.out { display:block; opacity:1; animation:tcOut ${FADE_MS}ms ease-in forwards; }
  #titleCard.out .tc-bar { transform:scaleX(1); }
  body.no-text-glitch #titleCard.on .tc-title { animation:none; }

  @keyframes tcIn { 0% { opacity:0; transform:translateY(-50%) translateX(-10px) skewX(8deg); }
    50% { opacity:.6; transform:translateY(-50%) translateX(7px) skewX(-5deg); }
    100% { opacity:1; transform:translateY(-50%); } }
  @keyframes tcOut { 0% { opacity:1; filter:none; }
    100% { opacity:0; transform:translateY(-50%) translateY(-8px); filter:blur(3px); } }
  @keyframes tcBar { to { transform:scaleX(1); } }
  @keyframes tcSweep { to { left:100%; } }
  @keyframes tcSplit {
    0%   { text-shadow:5px 0 rgba(255,0,85,.85), -5px 0 rgba(0,240,255,.85); transform:translateX(3px); }
    6%   { text-shadow:-3px 1px rgba(255,0,85,.85), 3px -1px rgba(0,240,255,.85); transform:translateX(-4px) skewX(-6deg); }
    12%  { text-shadow:2px 0 rgba(255,0,85,.7), -2px 0 rgba(0,240,255,.7); transform:none; }
    20%  { text-shadow:6px 0 rgba(255,0,85,.8), -6px 0 rgba(0,240,255,.8); transform:translateX(2px); }
    24%  { text-shadow:1px 0 rgba(255,0,85,.5), -1px 0 rgba(0,240,255,.5), 0 0 22px rgba(0,240,255,.35); transform:none; }
    52%  { text-shadow:-4px 0 rgba(255,0,85,.75), 4px 0 rgba(0,240,255,.75); transform:translateX(-2px); }
    55%  { text-shadow:1px 0 rgba(255,0,85,.4), -1px 0 rgba(0,240,255,.4), 0 0 22px rgba(0,240,255,.35); transform:none; }
    81%  { text-shadow:3px 0 rgba(255,0,85,.7), -3px 0 rgba(0,240,255,.7); transform:translateX(1px) skewX(4deg); }
    84%  { text-shadow:0 0 22px rgba(0,240,255,.35); transform:none; }
    100% { text-shadow:0 0 22px rgba(0,240,255,.35); transform:none; }
  }

  @media (prefers-reduced-motion: reduce) {
    #titleCard.on { animation:tcFade .5s ease-out forwards; }
    #titleCard.on .tc-title, #titleCard.on .tc-bar::after { animation:none; }
    #titleCard.on .tc-bar { animation:none; transform:scaleX(1); }
    #titleCard.out { animation:tcFadeOut ${FADE_MS}ms ease-in forwards; }
    @keyframes tcFade { from { opacity:0; } to { opacity:1; } }
    @keyframes tcFadeOut { from { opacity:1; } to { opacity:0; } }
  }`;
document.head.appendChild(style);

const card = document.createElement('div');
card.id = 'titleCard';
card.setAttribute('aria-hidden', 'true');
const numEl = document.createElement('div'); numEl.className = 'tc-num';
const titleEl = document.createElement('div'); titleEl.className = 'tc-title';
const barEl = document.createElement('div'); barEl.className = 'tc-bar';
const subEl = document.createElement('div'); subEl.className = 'tc-sub';
card.append(numEl, titleEl, barEl, subEl);
document.body.appendChild(card);

const reducedMotion = (() => {
  try { return window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { return null; }
})();
const prefersReduced = () => !!(reducedMotion && reducedMotion.matches);

// ---------------- state ----------------
let lastShownKey = null;   // `${pack}:${index}` of the last level whose card we showed
let pending = null;        // { key, num, title, sub } waiting for S.state === 'play'
let phase = 'idle';        // 'idle' | 'show' | 'out'
let t0 = 0;                // performance.now() when the current card started
let lastStep = 0;
// decode tracks: final text + per-character resolve times (ms after t0)
const tracks = [
  { el: numEl,   text: '', resolve: [], done: true, last: '' },
  { el: titleEl, text: '', resolve: [], done: true, last: '' },
  { el: subEl,   text: '', resolve: [], done: true, last: '' },
];

function splitName(name) {
  const m = /^\s*([^\s/]+)\s*\/\/\s*(.+?)\s*$/.exec(name || '');
  return m ? { num: m[1], title: m[2] } : { num: '', title: (name || '').trim() };
}

function subtitleFor(L) {
  if (S.levelPack !== 'main' || !L) return '';
  if (L.boss) return SECTORS.boss;
  return SECTORS[L.theme] || '';
}

function setupTrack(tr, text, startMs, perCharMs) {
  tr.text = text; tr.done = false; tr.last = ''; tr.el.textContent = '';
  tr.resolve.length = 0;
  for (let i = 0; i < text.length; i++) tr.resolve.push(startMs + i * perCharMs + Math.random() * 160);
}

function renderTrack(tr, elapsed) {
  if (tr.done) return;
  let out = '', all = true;
  for (let i = 0; i < tr.text.length; i++) {
    const c = tr.text[i];
    if (c === ' ' || elapsed >= tr.resolve[i]) out += c;
    else { all = false; out += GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
  }
  if (out !== tr.last) { tr.el.textContent = out; tr.last = out; }
  if (all) tr.done = true;
}

function show(p) {
  lastShownKey = p.key;
  phase = 'show';
  t0 = performance.now(); lastStep = 0;
  const reduced = prefersReduced();
  if (reduced) {
    for (const tr of tracks) tr.done = true;
    numEl.textContent = p.num; titleEl.textContent = p.title; subEl.textContent = p.sub;
  } else {
    setupTrack(tracks[0], p.num, 40, 60);
    setupTrack(tracks[1], p.title, 140, 48);
    setupTrack(tracks[2], p.sub, 520, 26);
    // monospace glyphs keep the final text's width, so the layout doesn't jump while decoding
    for (const tr of tracks) renderTrack(tr, 0);
  }
  card.classList.remove('on', 'out');
  void card.offsetWidth;            // restart CSS animations
  card.classList.add('on');
}

function hide() {
  phase = 'idle';
  card.classList.remove('on', 'out');
}

// ---------------- events ----------------
on('levelStart', ({ index, level }) => {
  const L = level || S.L;
  const key = `${S.levelPack}:${index}`;
  if (key === lastShownKey) { pending = null; return; }   // respawn / restart on the same level
  const { num, title } = splitName(L && L.name);
  pending = { key, num, title, sub: subtitleFor(L) };
});

// ---------------- per frame ----------------
export function tick() {
  if (S.state === 'menu' || S.state === 'end') {
    // back at the title screen: the next level picked counts as freshly entered
    lastShownKey = null; pending = null;
    if (phase !== 'idle') hide();
    return;
  }
  if (pending && S.state === 'play') {
    const ov = document.getElementById('overlay');
    if (!ov || ov.style.display === 'none') { const p = pending; pending = null; show(p); }
  }
  if (phase === 'idle') return;

  const now = performance.now();
  const elapsed = now - t0;
  if (phase === 'show') {
    if (now - lastStep >= STEP_MS) {
      lastStep = now;
      for (const tr of tracks) renderTrack(tr, elapsed);
    }
    if (elapsed >= HOLD_MS) {
      for (const tr of tracks) { if (!tr.done) { tr.el.textContent = tr.text; tr.done = true; } }
      phase = 'out';
      card.classList.remove('on');
      card.classList.add('out');
    }
  } else if (phase === 'out' && elapsed >= HOLD_MS + FADE_MS) {
    hide();
  }
}
