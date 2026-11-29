// DOM HUD: banners, bars, door timers, overlay.
import { GAME_TITLE } from './config.js';
import { S } from './state.js';
import { $ } from './util.js';
import { on } from './events.js';
import { echoCorrupt } from './echo.js';
import { glitchConfig } from './glitchConfig.js';
import { SPATIAL_DURATION } from './desync.js';

const stageEl = document.createElement('div');
stageEl.id = 'stageTag';
($('hud') || document.body).appendChild(stageEl);
let pendingStage = '';
let stageTimer = 0;

on('levelStart', ({ level }) => {
  pendingStage = level ? level.name : '';
  stageEl.classList.remove('show');
  clearTimeout(stageTimer);
});

export function banner() {
  const b = $('banner');
  if (b) b.style.opacity = 0;
}

export function flashHud() {
  if (!(glitchConfig.text.enabled && glitchConfig.text.hudShakeEnabled)) return;
  document.body.classList.remove('glitching'); void document.body.offsetWidth; document.body.classList.add('glitching');
}

export function updateHUD() {
  const L = S.L; if (!L) return;
  if (S.state === 'play' && pendingStage) {
    stageEl.textContent = pendingStage;
    pendingStage = '';
    stageEl.classList.add('show');
    clearTimeout(stageTimer);
    stageTimer = setTimeout(() => stageEl.classList.remove('show'), 2600);
  } else if (S.state === 'menu') {
    stageEl.classList.remove('show');
    clearTimeout(stageTimer);
  }
  const bufEl = $('buffer');
  const showSpatial = S.state === 'play' && S.ds.spatialStage === 1;
  if (bufEl) bufEl.style.display = showSpatial ? 'block' : 'none';
  if (showSpatial) {
    const left = Math.max(0, S.ds.spatialExpiresAt - S.simTime);
    const pct = Math.max(0, Math.min(100, (left / SPATIAL_DURATION) * 100));
    $('barfill').style.width = pct + '%';
  }
  $('echoWarn').classList.toggle('on', S.state === 'play' && echoCorrupt());
}

export function showOverlay(title, text, go, st) {
  const overlay = $('overlay');
  overlay.querySelector('h1').textContent = title; overlay.querySelector('h1').dataset.text = title;
  const logo = $('logo'), isLogo = title === GAME_TITLE;           // the game's name gets the animated logo
  if (logo) logo.style.display = isLogo ? '' : 'none';
  overlay.querySelector('h1').style.display = isLogo && logo ? 'none' : '';
  $('ovText').innerHTML = text;
  const ovMenu = $('ovMenu');
  if (ovMenu) ovMenu.style.display = st === 'menu' ? 'flex' : 'none';
  const ovHint = $('ovHint');
  if (ovHint) ovHint.style.display = st === 'menu' ? 'block' : 'none';
  const ovGo = $('ovGo');
  ovGo.textContent = go;
  ovGo.style.display = go ? 'block' : 'none';
  overlay.style.display = 'flex'; S.state = st;
  if (document.exitPointerLock) document.exitPointerLock();
}
export function hideOverlay() { $('overlay').style.display = 'none'; }
