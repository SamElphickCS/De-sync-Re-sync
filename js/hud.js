// DOM HUD: banners, bars, door timers, overlay.
import { S } from './state.js';
import { $ } from './util.js';
import { SNAP_COST } from './config.js';
import { echoCorrupt } from './echo.js';
import { glitchConfig } from './glitchConfig.js';

let bannerTimer = 0;
export function banner(text, ms) {
  const b = $('banner'); b.textContent = text; b.style.opacity = 1;
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.style.opacity = 0, ms);
}

export function flashHud() {
  if (!(glitchConfig.text.enabled && glitchConfig.text.hudShakeEnabled)) return;
  document.body.classList.remove('glitching'); void document.body.offsetWidth; document.body.classList.add('glitching');
}

export function updateHUD() {
  const L = S.L; if (!L) return;
  const buf = Math.min(L.delay, S.simTime - S.history[0].t);
  $('barfill').style.width = (buf / L.delay * 100) + '%';
  $('bufLabel').textContent = buf >= L.delay - 1e-3
    ? `ECHO −${L.delay.toFixed(1)}s · READY`
    : `ECHO ANCHORED · ${buf.toFixed(1)} / ${L.delay.toFixed(1)}s`;
  $('dbarfill').style.width = Math.min(100, S.desync * 100) + '%';
  $('desyncLabel').textContent = `DESYNC ${Math.round(S.desync * 100)}%` + (S.desync + SNAP_COST > 1.001 ? ' · NEXT SNAP OVERLOADS' : '');
  $('doors').innerHTML = S.doors.map((d, i) => d.open
    ? `<span class="open">DOOR ${i + 1} OPEN ${Math.max(0, d.openUntil - S.simTime).toFixed(2)}s</span>`
    : `<span class="locked">DOOR ${i + 1} LOCKED</span>`).join('<br>');
  $('echoWarn').classList.toggle('on', S.state === 'play' && echoCorrupt());
}

export function showOverlay(title, text, go, st, statsHtml = '') {
  const overlay = $('overlay');
  overlay.querySelector('h1').textContent = title; overlay.querySelector('h1').dataset.text = title;
  $('ovText').textContent = text; $('ovGo').textContent = go;
  let statsEl = $('ovStats');
  if (!statsEl) {
    statsEl = document.createElement('div');
    statsEl.id = 'ovStats';
    const card = overlay.querySelector('.card');
    if (card) card.insertBefore(statsEl, $('ovGo'));
  }
  if (statsHtml) {
    statsEl.innerHTML = statsHtml;
    statsEl.style.display = 'grid';
  } else {
    statsEl.innerHTML = '';
    statsEl.style.display = 'none';
  }
  overlay.style.display = 'flex'; S.state = st;
  if (document.exitPointerLock) document.exitPointerLock();
}
export function hideOverlay() { $('overlay').style.display = 'none'; }
