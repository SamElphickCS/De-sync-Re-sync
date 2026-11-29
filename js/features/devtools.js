// Developer tools overlay for tuning all glitch effects in real time.
// Toggled by holding L + T + 1 simultaneously (or via window.__oos.toggleDevTools()).
import { S } from '../state.js';
import { on } from '../events.js';
import { flashHud, hideOverlay } from '../hud.js';
import { loadLevel } from '../game.js';
import { LEVEL_PACKS } from '../levels/index.js';
import {
  glitchConfig,
  GLITCH_PRESETS,
  applyGlitchPreset,
  resetGlitchConfig,
  exportGlitchConfig,
  syncTextGlitchCSS,
  saveGlitchConfig,
  loadGlitchConfig,
  onGlitchConfigChange,
} from '../glitchConfig.js';

export function createChordDetector(requiredCodes = ['KeyL', 'KeyT', 'Digit1']) {
  let latched = false;
  return {
    update(keysSet) {
      const allDown = requiredCodes.every(code => keysSet.has(code));
      if (allDown && !latched) {
        latched = true;
        return true;
      }
      if (!allDown) latched = false;
      return false;
    },
    reset() {
      latched = false;
    },
  };
}

const chordDetector = createChordDetector(['KeyL', 'KeyT', 'Digit1']);

let panel = null;
let isOpen = false;
const syncBindings = [];

export function isDevToolsOpen() {
  return isOpen;
}

export function toggleDevTools(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !isOpen;
  isOpen = next;
  if (panel) {
    panel.style.display = isOpen ? 'flex' : 'none';
    if (isOpen) {
      refreshControls();
      try { if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } catch (e) {}
    }
  }
  return isOpen;
}

function refreshControls() {
  for (const sync of syncBindings) sync();
}

const SECTIONS = [
  {
    title: 'PLAYER GLITCH',
    items: [
      { type: 'bool', path: ['player', 'enabled'], label: 'Enabled' },
      { type: 'range', path: ['player', 'intensity'], label: 'Master Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['player', 'baseline'], label: 'Constant Baseline', min: 0, max: 1.0, step: 0.02 },
      { type: 'range', path: ['player', 'desyncScale'], label: 'Desync Scaling', min: 0, max: 2.0, step: 0.05 },
      { type: 'range', path: ['player', 'flashScale'], label: 'Snap/Flash Boost', min: 0, max: 2.0, step: 0.05 },
      { type: 'range', path: ['player', 'sliceJitter'], label: 'Slice Vertex Jitter', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['player', 'scanBars'], label: 'Holo Scan Bars', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['player', 'limbJitter'], label: 'Limb Micro-Jitter', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['player', 'flicker'], label: 'Visor & Edge Flicker', min: 0, max: 2.5, step: 0.05 },
    ],
  },
  {
    title: 'SCREEN FLASHES (SNAPS / EVENTS)',
    items: [
      { type: 'bool', path: ['screenFlash', 'enabled'], label: 'Enabled' },
      { type: 'range', path: ['screenFlash', 'intensity'], label: 'Flash Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['screenFlash', 'decayRate'], label: 'Decay Speed', min: 0.4, max: 6.0, step: 0.1 },
    ],
  },
  {
    title: 'SCREEN AMBIENT (CONSTANT & SPIKES)',
    items: [
      { type: 'bool', path: ['screenAmbient', 'enabled'], label: 'Enabled' },
      { type: 'range', path: ['screenAmbient', 'intensity'], label: 'Ambient Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['screenAmbient', 'baseline'], label: 'Base Noise Floor', min: 0, max: 0.5, step: 0.01 },
      { type: 'range', path: ['screenAmbient', 'desyncScale'], label: 'Desync Scaling', min: 0, max: 1.0, step: 0.02 },
      { type: 'range', path: ['screenAmbient', 'corruptBoost'], label: 'Corrupt Echo Boost', min: 0, max: 1.0, step: 0.02 },
      { type: 'bool', path: ['screenAmbient', 'spikesEnabled'], label: 'Random Spikes' },
      { type: 'range', path: ['screenAmbient', 'spikeRate'], label: 'Spike Frequency', min: 0, max: 3.0, step: 0.1 },
      { type: 'range', path: ['screenAmbient', 'spikeIntensity'], label: 'Spike Intensity', min: 0, max: 2.5, step: 0.05 },
    ],
  },
  {
    title: 'SCREEN SHADER SUB-EFFECTS',
    items: [
      { type: 'bool', path: ['screenShader', 'sliceTearEnabled'], label: 'Slice Tearing' },
      { type: 'range', path: ['screenShader', 'sliceTearIntensity'], label: 'Slice Tear Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['screenShader', 'sliceBands'], label: 'Slice Band Count', min: 4, max: 80, step: 1 },
      { type: 'bool', path: ['screenShader', 'rgbSplitEnabled'], label: 'RGB Split' },
      { type: 'range', path: ['screenShader', 'rgbSplitIntensity'], label: 'RGB Split Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'range', path: ['screenShader', 'rgbSplitBase'], label: 'RGB Constant Floor', min: 0, max: 0.01, step: 0.0002, decimals: 4 },
      { type: 'bool', path: ['screenShader', 'noiseEnabled'], label: 'Static Noise' },
      { type: 'range', path: ['screenShader', 'noiseIntensity'], label: 'Noise Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['screenShader', 'scanlinesEnabled'], label: 'Scanlines' },
      { type: 'range', path: ['screenShader', 'scanlinesIntensity'], label: 'Scanline Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['screenShader', 'tintEnabled'], label: 'Cyan Tint' },
      { type: 'range', path: ['screenShader', 'tintIntensity'], label: 'Cyan Tint Intensity', min: 0, max: 2.5, step: 0.05 },
    ],
  },
  {
    title: 'TEXT & HUD GLITCH',
    items: [
      { type: 'bool', path: ['text', 'enabled'], label: 'Enabled' },
      { type: 'bool', path: ['text', 'titleGlitchEnabled'], label: 'Title Chromatic Split' },
      { type: 'range', path: ['text', 'titleGlitchIntensity'], label: 'Title Glitch Scale', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['text', 'hudShakeEnabled'], label: 'HUD Snap Shake' },
      { type: 'range', path: ['text', 'hudShakeIntensity'], label: 'HUD Shake Scale', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['text', 'narratorGlitchEnabled'], label: 'Narrator Text Corrupt' },
      { type: 'range', path: ['text', 'narratorGlitchIntensity'], label: 'Narrator Corrupt Scale', min: 0, max: 2.5, step: 0.05 },
    ],
  },
  {
    title: 'CAMERA & WORLD ART',
    items: [
      { type: 'bool', path: ['camera', 'fovPunchEnabled'], label: 'Snap FOV Punch' },
      { type: 'range', path: ['camera', 'fovPunchIntensity'], label: 'FOV Punch Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['camera', 'shakeEnabled'], label: 'Camera Shake' },
      { type: 'range', path: ['camera', 'shakeIntensity'], label: 'Camera Shake Intensity', min: 0, max: 2.5, step: 0.05 },
      { type: 'bool', path: ['worldArt', 'enabled'], label: 'World Art Reaction' },
      { type: 'range', path: ['worldArt', 'intensity'], label: 'World Art Intensity', min: 0, max: 2.5, step: 0.05 },
    ],
  },
];

function mountDevTools() {
  if (typeof window === 'undefined' || typeof window.HTMLElement === 'undefined') return;
  if (panel) return;

  const style = document.createElement('style');
  style.textContent = `
    #devtools {
      position: fixed; top: 16px; right: 16px; width: 390px; max-width: calc(100vw - 32px);
      max-height: calc(100vh - 32px); z-index: 90; display: none; flex-direction: column;
      background: rgba(8, 12, 20, 0.94); border: 1px solid rgba(0, 240, 255, 0.45);
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.7), 0 0 24px rgba(0, 240, 255, 0.14);
      color: #e8fbff; font: 12px/1.4 ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace;
      pointer-events: auto; backdrop-filter: blur(8px);
    }
    #devtools * { box-sizing: border-box; }
    #devtools-head {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 10px 12px; border-bottom: 1px solid rgba(0, 240, 255, 0.25);
      background: rgba(0, 240, 255, 0.06);
    }
    #devtools-title { font-weight: 700; letter-spacing: .14em; color: #00f0ff; font-size: 12px; }
    #devtools-actions { display: flex; gap: 6px; align-items: center; }
    .dt-btn {
      background: rgba(0, 240, 255, 0.1); color: #e8fbff; border: 1px solid rgba(0, 240, 255, 0.35);
      font: 10px/1 inherit; letter-spacing: .1em; padding: 5px 8px; cursor: pointer;
    }
    .dt-btn:hover { background: rgba(0, 240, 255, 0.22); border-color: #00f0ff; }
    .dt-btn.pink { border-color: rgba(255, 0, 85, 0.5); color: #ff8ab0; background: rgba(255, 0, 85, 0.12); }
    .dt-btn.pink:hover { background: rgba(255, 0, 85, 0.25); }
    #devtools-presets {
      display: flex; flex-wrap: wrap; gap: 5px; padding: 8px 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    #devtools-export {
      display: none; flex-direction: column; gap: 6px; padding: 8px 12px;
      border-bottom: 1px solid rgba(0, 240, 255, 0.25); background: rgba(0, 240, 255, 0.04);
    }
    #devtools-export textarea {
      width: 100%; height: 130px; resize: vertical; background: rgba(4, 7, 12, 0.9);
      color: #bfefff; border: 1px solid rgba(0, 240, 255, 0.3); padding: 6px;
      font: 11px/1.35 inherit; outline: none;
    }
    #devtools-export-actions { display: flex; gap: 6px; align-items: center; }
    #devtools-body { overflow-y: auto; padding: 10px 12px 14px; display: flex; flex-direction: column; gap: 12px; }
    .dt-sec { border: 1px solid rgba(255, 255, 255, 0.08); padding: 8px 10px; background: rgba(255, 255, 255, 0.02); }
    .dt-sec-title { font-size: 10px; letter-spacing: .16em; color: #00f0ff; margin-bottom: 7px; font-weight: 700; }
    .dt-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 4px 0; }
    .dt-row label { flex: 1 1 auto; opacity: 0.9; font-size: 11px; }
    .dt-row input[type="checkbox"] { accent-color: #00f0ff; cursor: pointer; width: 14px; height: 14px; }
    .dt-range-wrap { display: flex; align-items: center; gap: 6px; width: 170px; flex-shrink: 0; }
    .dt-range-wrap input[type="range"] { flex: 1; accent-color: #00f0ff; cursor: pointer; margin: 0; }
    .dt-val { width: 44px; text-align: right; color: #9adfe8; font-size: 11px; }
    .dt-select {
      flex: 1 1 auto; min-width: 0;
      background: rgba(4, 7, 12, 0.9); color: #e8fbff;
      border: 1px solid rgba(0, 240, 255, 0.35);
      font: 11px/1.2 inherit; padding: 5px 6px; outline: none; cursor: pointer;
    }
    .dt-select:focus { border-color: #00f0ff; }
    #devtools-foot {
      padding: 6px 12px; border-top: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 10px; opacity: 0.65; letter-spacing: .08em;
    }
  `;
  document.head.appendChild(style);

  panel = document.createElement('div');
  panel.id = 'devtools';

  const head = document.createElement('div');
  head.id = 'devtools-head';
  const title = document.createElement('div');
  title.id = 'devtools-title';
  title.textContent = 'DEV TOOLS · GLITCH';

  const actions = document.createElement('div');
  actions.id = 'devtools-actions';

  const testBtn = document.createElement('button');
  testBtn.type = 'button';
  testBtn.className = 'dt-btn pink';
  testBtn.textContent = 'TEST FLASH';
  testBtn.onclick = () => {
    S.glitch = 1.0;
    S.shake = 0.25;
    flashHud();
  };

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'dt-btn';
  resetBtn.textContent = 'RESET';
  resetBtn.onclick = () => resetGlitchConfig();

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'dt-btn';
  exportBtn.textContent = 'EXPORT';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dt-btn';
  closeBtn.textContent = '×';
  closeBtn.onclick = () => toggleDevTools(false);

  actions.append(testBtn, exportBtn, resetBtn, closeBtn);
  head.append(title, actions);
  panel.appendChild(head);

  const presetsBar = document.createElement('div');
  presetsBar.id = 'devtools-presets';
  const presetLabels = {
    default: 'Default',
    classic: 'Classic',
    playerOnly: 'Player Only',
    minimal: 'Minimal',
    max: 'Max',
  };
  for (const key of Object.keys(GLITCH_PRESETS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dt-btn';
    b.textContent = presetLabels[key] || key;
    b.onclick = () => applyGlitchPreset(key);
    presetsBar.appendChild(b);
  }
  panel.appendChild(presetsBar);

  const exportBox = document.createElement('div');
  exportBox.id = 'devtools-export';
  const exportArea = document.createElement('textarea');
  exportArea.readOnly = true;
  const exportActions = document.createElement('div');
  exportActions.id = 'devtools-export-actions';

  const copyExportBtn = document.createElement('button');
  copyExportBtn.type = 'button';
  copyExportBtn.className = 'dt-btn';
  copyExportBtn.textContent = 'COPY JSON';
  const copyText = async () => {
    const txt = exportGlitchConfig();
    exportArea.value = txt;
    exportArea.select();
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt);
      copyExportBtn.textContent = 'COPIED!';
      setTimeout(() => { copyExportBtn.textContent = 'COPY JSON'; }, 1200);
    } catch (e) {
      copyExportBtn.textContent = 'SELECTED';
      setTimeout(() => { copyExportBtn.textContent = 'COPY JSON'; }, 1200);
    }
  };
  copyExportBtn.onclick = copyText;

  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.className = 'dt-btn';
  dlBtn.textContent = 'DOWNLOAD .JSON';
  dlBtn.onclick = () => {
    const blob = new Blob([exportGlitchConfig()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'glitch-config.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const hideExportBtn = document.createElement('button');
  hideExportBtn.type = 'button';
  hideExportBtn.className = 'dt-btn';
  hideExportBtn.textContent = 'HIDE';
  hideExportBtn.onclick = () => { exportBox.style.display = 'none'; };

  exportActions.append(copyExportBtn, dlBtn, hideExportBtn);
  exportBox.append(exportArea, exportActions);
  panel.appendChild(exportBox);

  exportBtn.onclick = () => {
    const show = exportBox.style.display !== 'flex';
    exportBox.style.display = show ? 'flex' : 'none';
    if (show) copyText();
  };
  syncBindings.push(() => {
    if (exportBox.style.display === 'flex') exportArea.value = exportGlitchConfig();
  });

  const body = document.createElement('div');
  body.id = 'devtools-body';

  // Level selector section (top of body for quick access)
  const levelSec = document.createElement('div');
  levelSec.className = 'dt-sec';
  const levelTitle = document.createElement('div');
  levelTitle.className = 'dt-sec-title';
  levelTitle.textContent = 'LEVEL SELECT';
  levelSec.appendChild(levelTitle);

  const jumpToLevel = (pack, idx) => {
    hideOverlay();
    loadLevel(idx, pack);
  };

  const levelRow = document.createElement('div');
  levelRow.className = 'dt-row';
  const levelSelect = document.createElement('select');
  levelSelect.className = 'dt-select';

  const packLabels = { main: 'MAIN LEVELS', test: 'TEST LEVELS' };
  let bossTarget = null;
  for (const [pack, levels] of Object.entries(LEVEL_PACKS)) {
    const group = document.createElement('optgroup');
    group.label = packLabels[pack] || pack.toUpperCase();
    levels.forEach((lvl, idx) => {
      const opt = document.createElement('option');
      opt.value = `${pack}:${idx}`;
      opt.textContent = lvl.name || `${pack} ${idx + 1}`;
      group.appendChild(opt);
      if (lvl.boss && !bossTarget) bossTarget = { pack, idx, name: lvl.name };
    });
    levelSelect.appendChild(group);
  }

  const syncLevelSelect = () => {
    const val = `${S.levelPack || 'main'}:${S.levelIdx ?? 0}`;
    if (levelSelect.value !== val) levelSelect.value = val;
  };
  syncLevelSelect();
  syncBindings.push(syncLevelSelect);
  on('levelStart', syncLevelSelect);

  const loadSelected = () => {
    const [pack, idxStr] = levelSelect.value.split(':');
    const idx = parseInt(idxStr, 10);
    if (Number.isFinite(idx)) jumpToLevel(pack, idx);
  };
  levelSelect.onchange = loadSelected;

  const loadBtn = document.createElement('button');
  loadBtn.type = 'button';
  loadBtn.className = 'dt-btn';
  loadBtn.textContent = 'LOAD';
  loadBtn.onclick = loadSelected;

  levelRow.append(levelSelect, loadBtn);
  levelSec.appendChild(levelRow);

  if (bossTarget) {
    const bossRow = document.createElement('div');
    bossRow.className = 'dt-row';
    const bossBtn = document.createElement('button');
    bossBtn.type = 'button';
    bossBtn.className = 'dt-btn pink';
    bossBtn.style.width = '100%';
    bossBtn.textContent = `JUMP TO BOSS (${bossTarget.name})`;
    bossBtn.onclick = () => jumpToLevel(bossTarget.pack, bossTarget.idx);
    bossRow.appendChild(bossBtn);
    levelSec.appendChild(bossRow);
  }

  body.appendChild(levelSec);

  for (const sec of SECTIONS) {
    const secEl = document.createElement('div');
    secEl.className = 'dt-sec';
    const secTitle = document.createElement('div');
    secTitle.className = 'dt-sec-title';
    secTitle.textContent = sec.title;
    secEl.appendChild(secTitle);

    for (const item of sec.items) {
      const [groupKey, propKey] = item.path;
      const row = document.createElement('div');
      row.className = 'dt-row';
      const lbl = document.createElement('label');
      lbl.textContent = item.label;
      row.appendChild(lbl);

      if (item.type === 'bool') {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!glitchConfig[groupKey][propKey];
        cb.onchange = () => {
          glitchConfig[groupKey][propKey] = cb.checked;
          syncTextGlitchCSS();
          saveGlitchConfig();
        };
        syncBindings.push(() => { cb.checked = !!glitchConfig[groupKey][propKey]; });
        row.appendChild(cb);
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'dt-range-wrap';
        const range = document.createElement('input');
        range.type = 'range';
        range.min = String(item.min);
        range.max = String(item.max);
        range.step = String(item.step);
        const valEl = document.createElement('span');
        valEl.className = 'dt-val';
        const decimals = item.decimals ?? (item.step >= 1 ? 0 : 2);
        const setDisplay = (v) => { valEl.textContent = Number(v).toFixed(decimals); };

        range.value = String(glitchConfig[groupKey][propKey]);
        setDisplay(range.value);
        range.oninput = () => {
          const num = parseFloat(range.value);
          glitchConfig[groupKey][propKey] = num;
          setDisplay(num);
          syncTextGlitchCSS();
          saveGlitchConfig();
        };
        syncBindings.push(() => {
          range.value = String(glitchConfig[groupKey][propKey]);
          setDisplay(range.value);
        });
        wrap.append(range, valEl);
        row.appendChild(wrap);
      }
      secEl.appendChild(row);
    }
    body.appendChild(secEl);
  }
  panel.appendChild(body);

  const foot = document.createElement('div');
  foot.id = 'devtools-foot';
  foot.textContent = 'HOLD [L + T + 1] TO TOGGLE · [ESC] TO CLOSE';
  panel.appendChild(foot);

  document.body.appendChild(panel);
  onGlitchConfigChange(() => refreshControls());
}

loadGlitchConfig();
syncTextGlitchCSS();
mountDevTools();

on('key', () => {
  if (chordDetector.update(S.keys)) toggleDevTools();
});

export function tick() {
  if (chordDetector.update(S.keys)) toggleDevTools();
}
