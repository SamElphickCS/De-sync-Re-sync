// Pause / Settings menu + Level Selector.
// Triggered by Tab or Escape while playing (when DevTools is closed), or via the HUD Pause button.
import { S } from '../state.js';
import { on } from '../events.js';
import { LEVELS } from '../levels/index.js';
import { loadLevel } from '../game.js';
import { canvas } from '../scene.js';
import { isDevToolsOpen } from './devtools.js';
import { isNarratorEnabled, setNarratorEnabled } from './narrator.js';
import { getVolume, setVolume, isMuted, setMuted } from '../audio.js';
import { settings, updateSettings } from '../settings.js';
import { getLevelProgress, formatTime } from '../progress.js';

let menuEl = null;
let pauseBtn = null;
let sensInput = null;
let sensVal = null;
let volInput = null;
let volVal = null;
let muteInput = null;
let narratorInput = null;
let levelsEl = null;

function releasePointerLock() {
  try {
    if (document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  } catch (e) {}
}

function requestPointerLock() {
  try {
    const p = canvas?.requestPointerLock?.();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}

function refreshSettingsUI() {
  if (!menuEl) return;
  const sens = settings.mouseSensitivity ?? 1.0;
  sensInput.value = String(sens);
  sensVal.textContent = `${sens.toFixed(2)}x`;

  const vol = getVolume();
  volInput.value = String(vol);
  volVal.textContent = `${Math.round(vol * 100)}%`;

  muteInput.checked = isMuted();
  narratorInput.checked = isNarratorEnabled();
}

function refreshLevelsUI() {
  if (!levelsEl) return;
  levelsEl.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const prog = getLevelProgress(i);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pause-lvl' + (i === S.levelIdx ? ' active' : '') + (prog.cleared ? ' cleared' : '');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'pause-lvl-name';
    nameSpan.textContent = L.name;

    const metaSpan = document.createElement('span');
    metaSpan.className = 'pause-lvl-meta';
    if (prog.cleared) {
      const badge = document.createElement('span');
      badge.className = 'pause-badge';
      badge.textContent = 'CLEARED';
      const time = document.createElement('span');
      time.className = 'pause-time';
      time.textContent = formatTime(prog.bestTime);
      metaSpan.append(badge, time);
    } else {
      const un = document.createElement('span');
      un.className = 'pause-un';
      un.textContent = '—';
      metaSpan.append(un);
    }

    btn.append(nameSpan, metaSpan);
    btn.addEventListener('click', () => {
      hidePauseMenu();
      loadLevel(i);
      requestPointerLock();
    });
    levelsEl.appendChild(btn);
  });
}

function hidePauseMenu() {
  if (menuEl) menuEl.style.display = 'none';
}

export function isPaused() {
  return S.state === 'paused';
}

export function togglePause(force, { lockPointer = false } = {}) {
  const wantPause = typeof force === 'boolean' ? force : S.state === 'play';
  if (wantPause) {
    if (S.state !== 'play' || isDevToolsOpen()) return false;
    S.state = 'paused';
    S.keys.clear();
    releasePointerLock();
    refreshSettingsUI();
    refreshLevelsUI();
    if (menuEl) menuEl.style.display = 'flex';
    return true;
  } else {
    if (S.state !== 'paused') return false;
    S.state = 'play';
    hidePauseMenu();
    if (lockPointer) requestPointerLock();
    return false;
  }
}

function mountPauseUI() {
  if (typeof document === 'undefined') return;

  pauseBtn = document.createElement('button');
  pauseBtn.id = 'pauseBtn';
  pauseBtn.type = 'button';
  pauseBtn.textContent = 'PAUSE [TAB]';
  pauseBtn.title = 'Pause & Settings (Tab / Esc)';
  pauseBtn.addEventListener('click', () => {
    if (S.state === 'play') togglePause(true);
    else if (S.state === 'paused') togglePause(false, { lockPointer: true });
  });
  const hud = document.getElementById('hud');
  (hud || document.body).appendChild(pauseBtn);

  menuEl = document.createElement('div');
  menuEl.id = 'pauseMenu';
  menuEl.style.display = 'none';
  menuEl.addEventListener('click', e => {
    if (e.target === menuEl) togglePause(false, { lockPointer: true });
  });

  const card = document.createElement('div');
  card.className = 'pause-card';

  const header = document.createElement('div');
  header.className = 'pause-head';
  const title = document.createElement('h2');
  title.textContent = 'PAUSED';
  const sub = document.createElement('span');
  sub.className = 'pause-sub';
  sub.textContent = 'TAB / ESC TO RESUME';
  header.append(title, sub);

  const actions = document.createElement('div');
  actions.className = 'pause-actions';
  const resumeBtn = document.createElement('button');
  resumeBtn.type = 'button';
  resumeBtn.className = 'pause-btn primary';
  resumeBtn.textContent = 'RESUME';
  resumeBtn.addEventListener('click', () => togglePause(false, { lockPointer: true }));

  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 'pause-btn';
  restartBtn.textContent = 'RESTART LEVEL';
  restartBtn.addEventListener('click', () => {
    hidePauseMenu();
    loadLevel(S.levelIdx);
    requestPointerLock();
  });
  actions.append(resumeBtn, restartBtn);

  const settingsSec = document.createElement('div');
  settingsSec.className = 'pause-sec';
  const settingsTitle = document.createElement('div');
  settingsTitle.className = 'pause-sec-title';
  settingsTitle.textContent = 'SETTINGS';
  settingsSec.appendChild(settingsTitle);

  // Mouse sensitivity
  const sensRow = document.createElement('label');
  sensRow.className = 'pause-row';
  const sensLbl = document.createElement('span');
  sensLbl.textContent = 'MOUSE SENSITIVITY';
  const sensWrap = document.createElement('div');
  sensWrap.className = 'pause-ctrl';
  sensInput = document.createElement('input');
  sensInput.type = 'range';
  sensInput.min = '0.2';
  sensInput.max = '3.0';
  sensInput.step = '0.05';
  sensVal = document.createElement('span');
  sensVal.className = 'pause-val';
  sensInput.addEventListener('input', () => {
    const v = parseFloat(sensInput.value);
    updateSettings({ mouseSensitivity: v });
    sensVal.textContent = `${v.toFixed(2)}x`;
  });
  sensWrap.append(sensInput, sensVal);
  sensRow.append(sensLbl, sensWrap);

  // Audio volume
  const volRow = document.createElement('label');
  volRow.className = 'pause-row';
  const volLbl = document.createElement('span');
  volLbl.textContent = 'AUDIO VOLUME';
  const volWrap = document.createElement('div');
  volWrap.className = 'pause-ctrl';
  volInput = document.createElement('input');
  volInput.type = 'range';
  volInput.min = '0';
  volInput.max = '1';
  volInput.step = '0.05';
  volVal = document.createElement('span');
  volVal.className = 'pause-val';
  volInput.addEventListener('input', () => {
    const v = parseFloat(volInput.value);
    setVolume(v);
    volVal.textContent = `${Math.round(v * 100)}%`;
  });
  volWrap.append(volInput, volVal);
  volRow.append(volLbl, volWrap);

  // Mute toggle
  const muteRow = document.createElement('label');
  muteRow.className = 'pause-row';
  const muteLbl = document.createElement('span');
  muteLbl.textContent = 'MUTE AUDIO';
  muteInput = document.createElement('input');
  muteInput.type = 'checkbox';
  muteInput.addEventListener('change', () => setMuted(muteInput.checked));
  muteRow.append(muteLbl, muteInput);

  // Narrator toggle
  const narRow = document.createElement('label');
  narRow.className = 'pause-row';
  const narLbl = document.createElement('span');
  narLbl.textContent = 'NARRATOR (SYNCY™) [N]';
  narratorInput = document.createElement('input');
  narratorInput.type = 'checkbox';
  narratorInput.addEventListener('change', () => setNarratorEnabled(narratorInput.checked));
  narRow.append(narLbl, narratorInput);

  settingsSec.append(sensRow, volRow, muteRow, narRow);

  // Level selector
  const lvlSec = document.createElement('div');
  lvlSec.className = 'pause-sec';
  const lvlTitle = document.createElement('div');
  lvlTitle.className = 'pause-sec-title';
  lvlTitle.textContent = 'LEVEL SELECT';
  levelsEl = document.createElement('div');
  levelsEl.className = 'pause-levels';
  lvlSec.append(lvlTitle, levelsEl);

  card.append(header, actions, settingsSec, lvlSec);
  menuEl.appendChild(card);
  document.body.appendChild(menuEl);

  refreshSettingsUI();
  refreshLevelsUI();
}

mountPauseUI();

on('key', ({ code }) => {
  if (code !== 'Tab' && code !== 'Escape') return;
  if (isDevToolsOpen()) return;
  if (S.state === 'play') togglePause(true);
  else if (S.state === 'paused') togglePause(false, { lockPointer: true });
});

on('levelStart', () => {
  hidePauseMenu();
});

on('narratorChange', ({ enabled }) => {
  if (narratorInput) narratorInput.checked = Boolean(enabled);
});

export function tick() {
  if (pauseBtn) {
    pauseBtn.style.display = S.state === 'play' ? 'block' : 'none';
  }
}
