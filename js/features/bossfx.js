// Boss feedback for the KERNEL PANIC fight (driven by events from features/boss.js):
//   bossShow / bossHide   — big boss HP bar at the top of the screen (5 chunks: 4 button pairs + the sword finisher)
//   bossHit {hp, pairs}   — unmistakable damage: hit-stop, flash, "-20%" popup, bar shake + white drain trail,
//                           and the boss roars (distorted growl + metal clang + crunch)
//   bossVulnerable        — bar turns to "STRIKE IT" when the core is exposed
//   bossDeath             — ~5 s death sequence: music cuts, hit-stop, the core SHRIEKS, a chain of explosions with
//                           rising shake and a pulsing red vignette (≤3 Hz), then a huge final boom + "KERNEL PURGED"
import { S } from '../state.js';
import { on, emit } from '../events.js';
import { getAudio } from '../audio.js';
import { addArt } from '../art.js';
import { createAsset as createBurst } from '../../art/assets/snap_burst.js';

// ---------------- DOM ----------------
const style = document.createElement('style');
style.textContent = `
  #bossHud { position:fixed; top:16px; left:50%; transform:translateX(-50%); width:min(640px, calc(100% - 32px));
    text-align:center; pointer-events:none; z-index:30; display:none; font-family:ui-monospace,Menlo,Consolas,monospace; }
  #bossHud .name { color:#ff0055; letter-spacing:.45em; font-size:15px; font-weight:700; text-shadow:0 0 12px #ff0055; }
  #bossHud .bar { position:relative; height:18px; border:2px solid #ff0055; background:rgba(11,14,20,.75); margin:6px 0 5px;
    box-shadow:0 0 18px rgba(255,0,85,.45); overflow:hidden; }
  #bossHud .trail { position:absolute; left:0; top:0; bottom:0; width:100%; background:#fff; transition:width .7s .35s; }
  #bossHud .fill { position:absolute; left:0; top:0; bottom:0; width:100%; background:linear-gradient(90deg,#ff0055,#ff5c8d);
    box-shadow:0 0 14px #ff0055; transition:width .12s; }
  #bossHud .tick { position:absolute; top:0; bottom:0; width:2px; background:rgba(11,14,20,.9); }
  #bossHud .sub { font-size:11px; letter-spacing:.22em; color:#00f0ff; }
  #bossHud.exposed .sub { color:#ffb800; animation:bblink .5s steps(2) infinite; }
  #bossHud.hit .bar { animation:bshake .35s steps(4) 1; }
  #bossHud.dead .bar { animation:bshake .2s steps(3) infinite; opacity:.6; }
  @keyframes bshake { 0%{transform:translate(8px,-2px)} 25%{transform:translate(-9px,2px)} 50%{transform:translate(6px,1px)} 75%{transform:translate(-4px,-1px)} 100%{transform:none} }
  @keyframes bblink { 50% { opacity:.35 } }
  #bossDmg { position:fixed; left:50%; top:24%; transform:translate(-50%,-50%); text-align:center; pointer-events:none; z-index:31;
    font-family:ui-monospace,Menlo,Consolas,monospace; opacity:0; }
  #bossDmg .big { font-size:64px; font-weight:800; color:#fff; text-shadow:0 0 18px #ff0055, 4px 0 #ff0055, -4px 0 #00f0ff; }
  #bossDmg .small { font-size:16px; letter-spacing:.35em; color:#ff0055; text-shadow:0 0 10px #ff0055; }
  #bossDmg.show { animation:dmgpop 1.3s ease-out 1 forwards; }
  @keyframes dmgpop { 0%{opacity:0; transform:translate(-50%,-50%) scale(2.2)} 12%{opacity:1; transform:translate(-50%,-50%) scale(1)}
    70%{opacity:1; transform:translate(-50%,-80%) scale(1)} 100%{opacity:0; transform:translate(-50%,-110%) scale(.9)} }
  #bossFlash { position:fixed; inset:0; pointer-events:none; z-index:29; opacity:0;
    background:radial-gradient(circle at 50% 45%, rgba(255,255,255,.85), rgba(255,0,85,.55) 45%, rgba(255,0,85,0) 75%); }
  #bossDeathFx { position:fixed; inset:0; pointer-events:none; z-index:28; opacity:0;
    box-shadow:inset 0 0 220px 90px rgba(255,0,40,.85); background:rgba(60,0,10,.25); }
  #bossDeathFx.on { animation:redpulse .34s ease-in-out infinite alternate; }
  @keyframes redpulse { from { opacity:.45 } to { opacity:1 } }
  #bossTitle { position:fixed; left:0; right:0; top:38%; text-align:center; pointer-events:none; z-index:32; opacity:0;
    font-family:ui-monospace,Menlo,Consolas,monospace; font-size:clamp(34px,7vw,84px); font-weight:800; letter-spacing:.3em;
    color:#fff; text-shadow:0 0 24px #ff0055, 6px 0 #ff0055, -6px 0 #00f0ff; transition:opacity .6s; }
  #bossTitle.on { opacity:1; animation:titleglitch .18s steps(2) 6; }
  #bossObj { position:fixed; left:50%; transform:translateX(-50%); top:16px; width:min(640px, calc(100% - 32px)); z-index:30;
    pointer-events:none; display:none; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:14px; line-height:1.5;
    color:#e8fbff; text-align:center; background:rgba(11,14,20,.8); border:1px solid rgba(0,240,255,.45);
    border-left:4px solid #00f0ff; padding:8px 14px; box-sizing:border-box; }
  #bossObj .lbl { display:block; color:#00f0ff; letter-spacing:.3em; font-size:10px; margin-bottom:2px; }
  #bossObj b { color:#00f0ff; }
  #bossObj.alert { border-color:rgba(255,0,85,.6); border-left-color:#ff0055; }
  #bossObj.alert .lbl, #bossObj.alert b { color:#ff0055; }
  #bossObj.new { animation:objin .35s ease-out 1; }
  @keyframes objin { from { opacity:0; margin-top:-8px } to { opacity:1; margin-top:0 } }
  @keyframes titleglitch { 0%{transform:translate(6px,0) skewX(8deg)} 50%{transform:translate(-8px,2px) skewX(-6deg)} 100%{transform:none} }
  #bossPopup { position:fixed; inset:0; z-index:45; display:none; align-items:center; justify-content:center;
    background:rgba(7,10,18,.58); backdrop-filter:blur(2px); padding:16px;
    font-family:ui-monospace,Menlo,Consolas,monospace; pointer-events:auto; --pop-col:#00f0ff; }
  #bossPopup.spatial { --pop-col:#d946ef; }
  #bossPopup.underclock { --pop-col:#60a5fa; }
  #bossPopup.temporal { --pop-col:#00f0ff; }
  #bossPopup .card { max-width:540px; width:100%; background:rgba(11,14,20,.94); border:2px solid var(--pop-col);
    border-left-width:6px; box-shadow:0 0 32px rgba(0,0,0,.75), 0 0 22px rgba(0,240,255,.18);
    padding:22px 26px; text-align:center; box-sizing:border-box; animation:popin .18s ease-out 1; }
  #bossPopup .tag { font-size:11px; letter-spacing:.28em; color:var(--pop-col); margin-bottom:8px; text-transform:uppercase; }
  #bossPopup .heading { font-size:22px; font-weight:800; letter-spacing:.14em; color:#fff;
    text-shadow:0 0 14px var(--pop-col); margin-bottom:12px; }
  #bossPopup .body { font-size:14px; line-height:1.65; color:#e8fbff; }
  #bossPopup .body b { color:var(--pop-col); }
  #bossPopup .key { display:inline-block; padding:1px 7px; border:1px solid var(--pop-col); border-radius:3px;
    color:var(--pop-col); font-weight:700; background:rgba(255,255,255,.04); }
  #bossPopup .cont { margin-top:18px; font-size:12px; letter-spacing:.26em; color:var(--pop-col);
    animation:bblink 1.1s steps(2) infinite; }
  @keyframes popin { from { opacity:0; transform:scale(.95) } to { opacity:1; transform:scale(1) } }`;
document.head.appendChild(style);

const hud = document.createElement('div'); hud.id = 'bossHud';
hud.innerHTML = '<div class="name">KERNEL CORE</div><div class="bar"><div class="trail"></div><div class="fill"></div>' +
  '<div class="tick" style="left:25%"></div><div class="tick" style="left:50%"></div><div class="tick" style="left:75%"></div></div><div class="sub"></div>';
const dmg = document.createElement('div'); dmg.id = 'bossDmg'; dmg.innerHTML = '<div class="big"></div><div class="small"></div>';
const flash = document.createElement('div'); flash.id = 'bossFlash';
const deathFx = document.createElement('div'); deathFx.id = 'bossDeathFx';
const title = document.createElement('div'); title.id = 'bossTitle'; title.textContent = 'KERNEL PURGED';
const obj = document.createElement('div'); obj.id = 'bossObj';
const popupEl = document.createElement('div'); popupEl.id = 'bossPopup';
popupEl.innerHTML = '<div class="card"><div class="tag"></div><div class="heading"></div><div class="body"></div><div class="cont">[ PRESS ANY KEY TO CONTINUE ]</div></div>';
document.body.append(hud, dmg, flash, deathFx, title, obj, popupEl);
const fillEl = hud.querySelector('.fill'), trailEl = hud.querySelector('.trail'), subEl = hud.querySelector('.sub');

const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
function setHp(r) { fillEl.style.width = (r * 100) + '%'; trailEl.style.width = (r * 100) + '%'; }
function doFlash(peak = 1, fade = 0.35) {
  flash.style.transition = 'none'; flash.style.opacity = peak; void flash.offsetWidth;
  flash.style.transition = `opacity ${fade}s`; flash.style.opacity = 0;
}

// ---------------- hit-stop ----------------
let stopTimer = 0;
function hitStop(ms) {
  if (S.ds.tickScale === 0.02) return;              // already frozen
  const prev = S.ds.tickScale;
  S.ds.tickScale = 0.02;
  clearTimeout(stopTimer);
  stopTimer = setTimeout(() => { if (S.ds.tickScale === 0.02) S.ds.tickScale = prev; }, ms);
}

// ---------------- sound (synthesised) ----------------
function distCurve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
  return c;
}
function voice(ctx, { types = ['sawtooth'], freqs, f0Mul = 1.3, f1Mul = 0.7, dur, peak, lp0 = 1600, lp1 = 300, vib = 18, vibDepth = 6, dist = 30, delay = 0 }) {
  const t = ctx.currentTime + delay;
  const shaper = ctx.createWaveShaper(); shaper.curve = distCurve(dist);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(lp0, t); lp.frequency.exponentialRampToValueAtTime(lp1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  shaper.connect(lp).connect(g).connect(ctx.destination);
  const lfo = ctx.createOscillator(); lfo.frequency.value = vib; const lg = ctx.createGain(); lg.gain.value = vibDepth; lfo.connect(lg);
  freqs.forEach((f, i) => {
    const o = ctx.createOscillator(); o.type = types[i % types.length];
    o.frequency.setValueAtTime(f * f0Mul, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f * f1Mul), t + dur);
    lg.connect(o.frequency); o.connect(shaper); o.start(t); o.stop(t + dur + 0.05);
  });
  lfo.start(t); lfo.stop(t + dur + 0.05);
}
function noiseHit(ctx, noise, { dur, peak, type = 'bandpass', freq = 900, freq1 = freq, delay = 0 }) {
  if (!noise) return;
  const t = ctx.currentTime + delay, src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t); src.stop(t + dur + 0.05);
}
function roar(power = 1) {                     // boss hurt: growl + clang + crunch
  const { ctx, noise } = getAudio(); if (!ctx) return;
  voice(ctx, { freqs: [92, 95.5, 141], dur: 0.9 + 0.3 * power, peak: 0.45, vib: 17, vibDepth: 9, dist: 40 });
  voice(ctx, { types: ['square'], freqs: [1180, 1650], f0Mul: 1, f1Mul: 0.3, dur: 0.3, peak: 0.12, lp0: 6000, lp1: 900, vib: 40, vibDepth: 20, dist: 5 });
  noiseHit(ctx, noise, { dur: 0.45, peak: 0.5, freq: 1400, freq1: 250 });
}
function boom(power = 1, delay = 0) {
  const { ctx, noise } = getAudio(); if (!ctx) return;
  voice(ctx, { types: ['sine'], freqs: [80], f0Mul: 1.5, f1Mul: 0.35, dur: 0.6 * power, peak: 0.7 * Math.min(1, power), lp0: 400, lp1: 80, vib: 0.1, vibDepth: 0, dist: 8, delay });
  noiseHit(ctx, noise, { dur: 0.5 * power, peak: 0.45 * Math.min(1.2, power), type: 'lowpass', freq: 2200, freq1: 120, delay });
}
function shriek() {                            // the death scream: detuned saws plunging from a screech into a growl
  const { ctx, noise } = getAudio(); if (!ctx) return;
  voice(ctx, { freqs: [520, 531, 760, 389, 262], f0Mul: 1, f1Mul: 0.07, dur: 3.3, peak: 0.42, lp0: 5000, lp1: 220, vib: 11, vibDepth: 28, dist: 60 });
  noiseHit(ctx, noise, { dur: 3.3, peak: 0.25, type: 'bandpass', freq: 300, freq1: 2400 });   // rising rumble
}

// ---------------- events ----------------
let shown = false, deathTimers = [];
const clearDeath = () => { deathTimers.forEach(clearTimeout); deathTimers = []; deathFx.classList.remove('on'); deathFx.style.opacity = 0; title.classList.remove('on'); };
const later = (ms, fn) => deathTimers.push(setTimeout(fn, ms));

on('bossShow', ({ name, total = 4 }) => {
  clearDeath(); shown = true;
  hud.querySelector('.name').textContent = name || 'KERNEL CORE';
  hud.classList.remove('dead', 'exposed', 'hit'); hud.style.display = 'block';
  setHp(1);
  subEl.textContent = `QUADRANTS 0/${total}`;
});
on('bossHide', () => { shown = false; hud.style.display = 'none'; clearDeath(); objText = ''; alertUntil = 0; obj.style.display = 'none'; closePopup(true); });

on('bossHit', ({ hp, buttons = 1, total = 4 }) => {
  setHp(hp);
  restart(hud, 'hit');
  const pct = Math.round(100 / total);
  dmg.querySelector('.big').textContent = `-${pct}%`;
  dmg.querySelector('.small').textContent = buttons >= total ? `CORE DESTROYED · ${total}/${total} QUADRANTS` : `QUADRANT CLEARED · ${buttons}/${total}`;
  restart(dmg, 'show');
  subEl.textContent = buttons >= total ? 'CORE FAILURE' : `QUADRANTS ${buttons}/${total}`;
  doFlash(0.95, 0.45);
  hitStop(140);
  S.shake = Math.max(S.shake, 0.95); S.glitch = Math.max(S.glitch, 1.05);
  roar(1.2);
  boom(1.4);
  if (buttons < total) {
    for (let i = 0; i < 5; i++) {
      later(70 + i * 90, () => {
        if (!S.levelGroup) return;
        const a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 2.4;
        const burst = addArt(createBurst()); burst.position.set(Math.cos(a) * r, 1 + Math.random() * 5.5, Math.sin(a) * r);
        S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });
        boom(0.75);
      });
    }
  }
});

on('bossVulnerable', () => {
  hud.classList.add('exposed');
  subEl.textContent = 'CORE EXPOSED · STRIKE IT';
});

on('bossDeath', () => {
  emit('musicCut');
  hud.classList.remove('exposed'); hud.classList.add('dead');
  setHp(0); subEl.textContent = 'CORE FAILURE';
  dmg.querySelector('.big').textContent = '-25%';
  dmg.querySelector('.small').textContent = 'KERNEL CORE DESTROYED';
  restart(dmg, 'show');
  doFlash(1, 0.55);
  hitStop(220);
  roar(1.6); shriek();
  deathFx.classList.add('on');

  // chain of explosions around the core, finishing before win() triggers at ~2.0 s
  const N = 12;
  for (let i = 0; i < N; i++) {
    const k = i / N;
    later(120 + k * k * 1300 + i * 20, () => {
      if (!S.levelGroup) return;
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 3.5;
      const burst = addArt(createBurst()); burst.position.set(Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r);
      S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });
      boom(0.65 + k * 0.8);
      S.shake = Math.max(S.shake, 0.45 + k * 0.95); S.glitch = Math.max(S.glitch, 0.8 + k * 0.5);
      if (i % 4 === 3) doFlash(0.35 + k * 0.4, 0.2);
    });
  }
  // the final blast
  later(1650, () => {
    doFlash(1, 0.9);
    boom(2.4); boom(1.6, 0.12);
    S.shake = 1.4; S.glitch = 1.3;
    for (let i = 0; i < 6; i++) {
      const burst = addArt(createBurst()); const a = i / 6 * Math.PI * 2;
      burst.position.set(Math.cos(a) * 2, 2 + i, Math.sin(a) * 2);
      S.afterimages.push({ art: burst, life: 0.6, max: 0.6, kind: 'burst' });
    }
    deathFx.classList.remove('on'); deathFx.style.transition = 'opacity 0.9s'; deathFx.style.opacity = 0.85;
    title.classList.add('on');
  });
  later(2600, () => { deathFx.style.opacity = 0; hud.style.display = 'none'; });
  later(3800, () => { title.classList.remove('on'); });
});

// ---------------- objective panel ----------------
let objText = '', alertUntil = 0;
function chime(warn) {
  const { ctx } = getAudio(); if (!ctx) return;
  const notes = warn ? [880, 660] : [660, 990];
  notes.forEach((f, i) => {
    const t = ctx.currentTime + i * 0.09, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = warn ? 'square' : 'triangle'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(warn ? 0.06 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.16);
  });
}
function renderObj(html, isAlert) {
  if (!html) { obj.style.display = 'none'; return; }
  obj.innerHTML = `<span class="lbl">${isAlert ? '! WARNING' : '> OBJECTIVE'}</span>${html}`;
  obj.classList.toggle('alert', isAlert);
  obj.style.display = 'block';
  restart(obj, 'new');
  chime(isAlert);
}
on('bossObjective', ({ text }) => {
  if (text === objText) return;
  objText = text;
  if (performance.now() >= alertUntil) renderObj(objText, false);
});
on('bossAlertClear', () => {
  if (performance.now() < alertUntil) { alertUntil = 0; renderObj(objText, false); }
});
on('bossAlert', ({ text, ms }) => {
  alertUntil = performance.now() + ms;
  renderObj(text, true);
  setTimeout(() => { if (performance.now() >= alertUntil - 20) renderObj(objText, false); }, ms);
});

// ---------------- tutorial popup (pauses simulation until any key) ----------------
const POPUP_GRACE_MS = 220;
const popTag = popupEl.querySelector('.tag');
const popHeading = popupEl.querySelector('.heading');
const popBody = popupEl.querySelector('.body');
let popupId = '', popupOpenedAt = 0;

function openPopup({ id, tag = '', title: heading = '', html = '', theme = 'temporal', warn = false } = {}) {
  popupId = id || 'info';
  popupOpenedAt = performance.now();
  S.bossPopup = true;
  popupEl.classList.toggle('spatial', theme === 'spatial');
  popupEl.classList.toggle('underclock', theme === 'underclock');
  popupEl.classList.toggle('temporal', theme !== 'spatial' && theme !== 'underclock');
  popTag.textContent = tag;
  popHeading.textContent = heading;
  popBody.innerHTML = html;
  popupEl.style.display = 'flex';
  chime(warn);
}

function closePopup(force = false) {
  if (!S.bossPopup) return;
  if (!force && performance.now() - popupOpenedAt < POPUP_GRACE_MS) return;
  S.bossPopup = false;
  popupId = '';
  popupEl.style.display = 'none';
  S.keys.clear();
}

popupEl.addEventListener?.('click', () => closePopup(false));
on('bossPopup', openPopup);
on('bossPopupDismiss', ({ force = false } = {}) => closePopup(force));
on('levelUnload', () => closePopup(true));
on('fail', () => closePopup(true));
on('win', () => closePopup(true));

export function tick() {
  if (S.bossPopup && S.state !== 'play') closePopup(true);
  obj.style.top = shown && hud.style.display !== 'none' ? '84px' : '16px';     // sit under the boss bar once it's up
  if (S.state === 'menu' || S.state === 'end') obj.style.display = 'none';
  else if (objText && obj.style.display === 'none' && performance.now() >= alertUntil) obj.style.display = 'block';
}

// test hook
window.__oosBossFx = { get shown() { return shown; }, get hp() { return fillEl.style.width; }, get sub() { return subEl.textContent; },
  get objective() { return obj.style.display === 'none' ? '' : obj.textContent; },
  get popup() { return S.bossPopup ? popupId : ''; },
  get popupText() { return popupEl.style.display === 'none' ? '' : popupEl.textContent; },
  dismissPopup() { closePopup(true); } };
