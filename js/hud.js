// DOM HUD: banners, bars, door timers, overlay.
import { S } from './state.js';
import { $ } from './util.js';
import { echoCorrupt } from './echo.js';
import { glitchConfig } from './glitchConfig.js';
import { SPATIAL_DURATION } from './desync.js';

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
  const bufEl = $('buffer');
  const showSpatial = S.state === 'play' && S.ds.spatialStage === 1;
  if (bufEl) bufEl.style.display = showSpatial ? 'block' : 'none';
  if (showSpatial) {
    const left = Math.max(0, S.ds.spatialExpiresAt - S.simTime);
    const pct = Math.max(0, Math.min(100, (left / SPATIAL_DURATION) * 100));
    $('barfill').style.width = pct + '%';
    $('bufLabel').textContent = `SPATIAL · ${left.toFixed(1)}s`;
  }
  $('echoWarn').classList.toggle('on', S.state === 'play' && echoCorrupt());
}

export function showOverlay(title, text, go, st) {
  const overlay = $('overlay');
  overlay.querySelector('h1').textContent = title; overlay.querySelector('h1').dataset.text = title;
  $('ovText').innerHTML = text;
  const ovMenu = $('ovMenu');
  if (ovMenu) ovMenu.style.display = (st === 'menu' || st === 'end') ? 'flex' : 'none';
  const ovGo = $('ovGo');
  ovGo.textContent = go;
  ovGo.style.display = go ? 'block' : 'none';
  overlay.style.display = 'flex'; S.state = st;
  if (document.exitPointerLock) document.exitPointerLock();
}
export function hideOverlay() { $('overlay').style.display = 'none'; }
