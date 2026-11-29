// Game flow: loading levels, winning, dying.
import { S } from './state.js';
import { GAME_TITLE } from './config.js';
import { LEVEL_PACKS, TEST_LEVELS } from './levels/index.js';
import { buildLevel } from './level.js';
import { sampleGroundHeight } from './physics.js';
import { snapshot } from './echo.js';
import { $ } from './util.js';
import { banner, flashHud, showOverlay } from './hud.js';
import { sfxWin, sfxFail } from './audio.js';
import { emit } from './events.js';
import { resetTransientDesync } from './desync.js';

export const getLevels = () => LEVEL_PACKS[S.levelPack] || TEST_LEVELS;
export function setLevelPack(pack) {
  S.levelPack = LEVEL_PACKS[pack] ? pack : 'test';
}
export function setPlayerMode(mode) {
  S.playerMode = mode === 'two' ? 'two' : 'single';
  emit('modeChange', { mode: S.playerMode });
}

export function openMenu() {
  clearTimeout(S.winTimer);
  showOverlay(
    GAME_TITLE,
    'The world doesn\'t rewind. <b>You</b> do.',
    '',
    'menu'
  );
}

export function loadLevel(i, pack, useCheckpoint = false) {
  clearTimeout(S.winTimer);
  if (pack) setLevelPack(pack);
  if (!useCheckpoint) S.checkpoint = null;
  S.exitLocked = false;
  S.hasSword = false;
  S.bossStatus = '';
  const levels = getLevels();
  const idx = Math.max(0, Math.min(i, levels.length - 1));
  S.levelIdx = idx; const L = S.L = levels[idx];
  buildLevel(L);

  const spawn = (useCheckpoint && S.checkpoint) ? S.checkpoint.pos : L.spawn;
  const face = (useCheckpoint && S.checkpoint) ? S.checkpoint.face : L.face;
  S.afterimages = [];   // their art was level-scoped, so js/art.js already disposed it on levelUnload
  const spawnGround = sampleGroundHeight(spawn[0], spawn[1] + 1.0, spawn[2]);
  S.pos.set(spawn[0], spawnGround !== null ? spawnGround : spawn[1], spawn[2]); S.vel.set(0, 0, 0);
  S.yaw = Math.atan2(-face[0], -face[1]); S.pitch = 0.35;
  S.simTime = 0; S.acc = 0; S.grounded = false; S.lastSnap = -9; S.wantSnap = false; S.jumpBuffer = 0; S.coyote = 0;
  S.corruptUntil = -1; S.desync = 0;
  S.history = [snapshot()]; S.echo = S.history[0];
  resetTransientDesync();

  $('lvlname').textContent = L.name; $('lvlname').dataset.text = L.name;
  $('delay').textContent = S.levelPack === 'main'
    ? (S.playerMode === 'two' ? 'TWO PLAYER · P2 CONSOLE ABILITIES' : 'DESYNC READY · [1] [2] [3]')
    : `ECHO DELAY  ${L.delay.toFixed(1)}s`;
  $('hint').innerHTML = (useCheckpoint && S.checkpoint && S.checkpoint.hint) ? S.checkpoint.hint : L.hint;
  S.glitch = 0.9; flashHud();
  S.state = 'play';
  emit('levelStart', { index: idx, level: L });
}

export function win() {
  S.state = 'won'; banner('SYNCED', 1300); sfxWin(); S.glitch = 0.6;
  emit('win', { index: S.levelIdx });
  S.winTimer = setTimeout(() => {
    if (S.levelIdx + 1 < getLevels().length) loadLevel(S.levelIdx + 1);
    else showOverlay('BACK IN SYNC', 'You cleared every level.', '[ CLICK OR PRESS R TO PLAY AGAIN ]', 'end');
  }, 1300);
}

export function fail(reason) {
  S.failCount++; S.lastFail = reason;
  emit('fail', { reason });          // listeners (e.g. death replays) run BEFORE the level resets
  banner(reason, 1000); sfxFail(reason); loadLevel(S.levelIdx, undefined, Boolean(S.checkpoint)); S.glitch = 1.2; S.shake = 0.5;
}
