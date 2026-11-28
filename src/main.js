import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { InputManager } from './input.js';
import { IsometricRenderer } from './renderer.js';

const canvas = document.getElementById('gameCanvas');

const ui = {
  telemetryBadge: document.getElementById('telemetryBadge'),
  telemetryPing: document.getElementById('telemetryPing'),
  telemetryLoss: document.getElementById('telemetryLoss'),
  telemetryTick: document.getElementById('telemetryTick'),
  stagePills: document.getElementById('stagePills'),
  demoTimer: document.getElementById('demoTimer'),
  btnAllModes: document.getElementById('btnAllModes'),
  btnSound: document.getElementById('btnSound'),
  btnReset: document.getElementById('btnReset'),
  stageTitle: document.getElementById('stageTitle'),
  stageHint: document.getElementById('stageHint'),
  bossHud: document.getElementById('bossHud'),
  bossPhase: document.getElementById('bossPhase'),
  bossHpFill: document.getElementById('bossHpFill'),
  bossHpText: document.getElementById('bossHpText'),
  playerIntegrity: document.getElementById('playerIntegrity'),
  glitchFill: document.getElementById('glitchFill'),
  glitchStatus: document.getElementById('glitchStatus'),
  glitchFlashOverlay: document.getElementById('glitchFlashOverlay'),
  modeCards: document.getElementById('modeCards'),
  startOverlay: document.getElementById('startOverlay'),
  btnStart: document.getElementById('btnStart'),
  victoryOverlay: document.getElementById('victoryOverlay'),
  victoryStats: document.getElementById('victoryStats'),
  victoryStageButtons: document.getElementById('victoryStageButtons'),
  btnReplay: document.getElementById('btnReplay'),
};

const audio = new AudioEngine();
const input = new InputManager(canvas);
const renderer = new IsometricRenderer(canvas);
const game = new Game({ canvas, input, renderer, audio, ui });

ui.btnStart.addEventListener('click', () => game.start());
ui.btnReplay.addEventListener('click', () => game.start());
ui.btnReset.addEventListener('click', () => {
  audio.unlock();
  game.loadStage(game.stageIndex);
});
ui.btnSound.addEventListener('click', () => {
  const muted = audio.toggleMute();
  ui.btnSound.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
});
ui.btnAllModes.addEventListener('click', () => {
  audio.unlock();
  game.desync.allModesOverride = !game.desync.allModesOverride;
  ui.btnAllModes.classList.toggle('active', game.desync.allModesOverride);
  ui.btnAllModes.textContent = game.desync.allModesOverride ? 'ALL MODES: ON' : 'ALL MODES: OFF';
});

// Expose debug & future P2 CLI hook
window.__DESYNC_GAME__ = game;

game.run();
