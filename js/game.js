// Game flow: loading levels, winning, dying.
import { S } from './state.js';
import { LEVELS } from './levels/index.js';
import { buildLevel } from './level.js';
import { snapshot } from './echo.js';
import { $ } from './util.js';
import { banner, flashHud, showOverlay } from './hud.js';
import { sfxWin, sfxFail } from './audio.js';
import { emit } from './events.js';
import { resetTransientDesync } from './desync.js';
import { recordLevelClear, recordRunComplete, getClearedCount, formatTime } from './progress.js';

export function resetRunStats() {
  S.failCount = 0;
  S.lastFail = '';
  S.runTime = 0;
  S.runSnaps = 0;
}

export function startNewRun() {
  resetRunStats();
  loadLevel(0);
}

export function loadLevel(i) {
  clearTimeout(S.winTimer);
  S.levelIdx = i; const L = S.L = LEVELS[i];
  buildLevel(L);

  S.afterimages = [];   // their art was level-scoped, so js/art.js already disposed it on levelUnload
  S.pos.set(...L.spawn); S.vel.set(0, 0, 0);
  S.yaw = Math.atan2(-L.face[0], -L.face[1]); S.pitch = 0.35;
  S.simTime = 0; S.acc = 0; S.snaps = 0; S.grounded = false; S.lastSnap = -9; S.wantSnap = false; S.jumpBuffer = 0; S.coyote = 0;
  S.corruptUntil = -1; S.desync = 0;
  S.history = [snapshot()]; S.echo = S.history[0];
  resetTransientDesync();

  $('lvlname').textContent = L.name; $('lvlname').dataset.text = L.name;
  $('delay').textContent = `ECHO DELAY  ${L.delay.toFixed(1)}s`;
  $('hint').innerHTML = L.hint;
  S.glitch = 0.9; flashHud();
  S.state = 'play';
  emit('levelStart', { index: i, level: L });
}

export function win() {
  S.state = 'won'; banner('SYNCED', 1300); sfxWin(); S.glitch = 0.6;
  const levelRes = recordLevelClear(S.levelIdx, S.simTime, S.snaps);
  emit('win', { index: S.levelIdx, time: S.simTime, snaps: S.snaps, levelRes });
  S.winTimer = setTimeout(() => {
    if (S.levelIdx + 1 < LEVELS.length) loadLevel(S.levelIdx + 1);
    else {
      const levelsCleared = getClearedCount();
      const { isNewBestRun, bestRun } = recordRunComplete({
        totalTime: S.runTime,
        deaths: S.failCount,
        snaps: S.runSnaps,
        levelsCleared,
      });
      const bestLine = bestRun
        ? `<div class="ov-stat"><span class="ov-k">BEST RUN</span><span class="ov-v">${formatTime(bestRun.totalTime)}${isNewBestRun ? ' · NEW!' : ''}</span></div>`
        : '';
      const statsHtml = `
        <div class="ov-stat"><span class="ov-k">TOTAL TIME</span><span class="ov-v">${formatTime(S.runTime)}</span></div>
        <div class="ov-stat"><span class="ov-k">DEATHS</span><span class="ov-v">${S.failCount}</span></div>
        <div class="ov-stat"><span class="ov-k">SNAPS</span><span class="ov-v">${S.runSnaps}</span></div>
        <div class="ov-stat"><span class="ov-k">LEVELS CLEARED</span><span class="ov-v">${levelsCleared} / ${LEVELS.length}</span></div>
        ${bestLine}`;
      showOverlay('BACK IN SYNC', 'You cleared every level.', '[ CLICK OR PRESS R TO PLAY AGAIN ]', 'end', statsHtml);
    }
  }, 1300);
}

export function fail(reason) {
  S.failCount++; S.lastFail = reason;
  emit('fail', { reason });          // listeners (e.g. death replays) run BEFORE the level resets
  banner(reason, 1000); sfxFail(); loadLevel(S.levelIdx); S.glitch = 1.2; S.shake = 0.5;
}
