// DOM HUD: banners, bars, door timers, overlay.
import { S } from './state.js';
import { $ } from './util.js';
import { SNAP_COST } from './config.js';
import { echoCorrupt } from './echo.js';
import { glitchConfig } from './glitchConfig.js';
import { isInvincible, SPATIAL_MAX_DIST, SPATIAL_DURATION } from './desync.js';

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
  const buf = Math.min(L.delay, S.simTime - S.history[0].t);
  const slots = ['[1] TEMPORAL', '[2] SPATIAL', '[3] UNDERCLOCK', '[4] I-FRAMES']
    .slice(0, Math.min(4, S.levelIdx + 1))
    .join(' · ');
  let barPct = S.levelPack === 'main' ? 0 : (buf / L.delay * 100);
  let statusText = S.levelPack === 'main'
    ? `NO DESYNC ACTIVE · ${slots}`
    : (buf >= L.delay - 1e-3
      ? `ECHO −${L.delay.toFixed(1)}s · READY`
      : `ECHO ANCHORED · ${buf.toFixed(1)} / ${L.delay.toFixed(1)}s`);
  if (S.ds.spatialStage === 1) {
    const left = Math.max(0, S.ds.spatialExpiresAt - S.simTime);
    const dist = Math.hypot(S.echo.x - S.pos.x, S.echo.y - S.pos.y, S.echo.z - S.pos.z);
    barPct = (left / SPATIAL_DURATION) * 100;
    statusText = `SPATIAL · ${left.toFixed(1)}s · DRAW ${dist.toFixed(1)}/${SPATIAL_MAX_DIST.toFixed(0)}m · [2] SLINGSHOT`;
  } else if (S.ds.underclockThinWall) {
    barPct = 100;
    statusText = 'UNDERCLOCK 12Hz · PHASE THIN WALLS · [3] REVERT';
  } else if (isInvincible()) {
    const left = Math.max(0, S.ds.invincibleUntil - S.simTime);
    barPct = (left / 2.5) * 100;
    statusText = `I-FRAMES ACTIVE (${left.toFixed(1)}s) · [4] REVERT`;
  } else if (S.ds.temporalActive) {
    barPct = (buf / L.delay) * 100;
    statusText = `TEMPORAL −${L.delay.toFixed(1)}s · [1]/[Q] SNAP BACK`;
  } else if (S.ds.frozen) {
    barPct = 100;
    statusText = 'TEMPORAL GHOST SET · [1]/[Q] SNAP BACK';
  }
  $('barfill').style.width = barPct + '%';
  $('bufLabel').textContent = statusText;
  $('keys').textContent = S.levelPack === 'main'
    ? `${slots} · ${S.hasSword ? '[CLICK/F] SWORD · ' : '[Q] SNAP · '}[R] RESTART · [M] MENU`
    : '[Q] / CLICK SNAP · [R] RESTART · [1-9] TEST LVL · [M] MENU';
  $('dbarfill').style.width = Math.min(100, S.desync * 100) + '%';
  $('desyncLabel').textContent = `DESYNC ${Math.round(S.desync * 100)}%` + (S.desync + SNAP_COST > 1.001 ? ' · NEXT SNAP OVERLOADS' : '');
  const doorLines = S.doors.map((d, i) => d.open
    ? `<span class="open">DOOR ${i + 1} OPEN ${Math.max(0, d.openUntil - S.simTime).toFixed(2)}s</span>`
    : `<span class="locked">DOOR ${i + 1} LOCKED</span>`);
  const liftLines = S.lifts.map((lf, i) => lf.lowered
    ? `<span class="open">ISLAND ${i + 1} LOWERED ${Math.max(0, lf.downUntil - S.simTime).toFixed(2)}s</span>`
    : `<span class="locked">ISLAND ${i + 1} RAISED</span>`);
  const extra = S.bossStatus ? [S.bossStatus] : [];
  $('doors').innerHTML = [...doorLines, ...liftLines, ...extra].join('<br>');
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
