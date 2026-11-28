// Central configuration, presets, persistence, and CSS sync for all glitch effects.
// Every original glitch effect is preserved and controllable via glitchConfig.

const STORAGE_KEY = 'oos_glitch_config_v1';

export const DEFAULT_GLITCH_CONFIG = {
  player: {
    enabled: true,
    intensity: 1.0,
    baseline: 0.22,
    desyncScale: 0.78,
    flashScale: 1.0,
    sliceJitter: 1.0,
    scanBars: 1.0,
    limbJitter: 0.8,
    flicker: 1.0,
  },
  screenFlash: {
    enabled: true,
    intensity: 1.0,
    decayRate: 2.2,
  },
  screenAmbient: {
    enabled: false,
    intensity: 1.0,
    baseline: 0.03,
    desyncScale: 0.12,
    corruptBoost: 0.15,
    spikesEnabled: false,
    spikeRate: 1.0,
    spikeIntensity: 1.0,
  },
  screenShader: {
    sliceTearEnabled: true,
    sliceTearIntensity: 1.0,
    sliceBands: 28,
    rgbSplitEnabled: true,
    rgbSplitIntensity: 1.0,
    rgbSplitBase: 0.0,
    noiseEnabled: true,
    noiseIntensity: 1.0,
    scanlinesEnabled: true,
    scanlinesIntensity: 1.0,
    tintEnabled: true,
    tintIntensity: 1.0,
  },
  text: {
    enabled: true,
    titleGlitchEnabled: true,
    titleGlitchIntensity: 1.0,
    hudShakeEnabled: true,
    hudShakeIntensity: 1.0,
    narratorGlitchEnabled: true,
    narratorGlitchIntensity: 1.0,
  },
  camera: {
    fovPunchEnabled: true,
    fovPunchIntensity: 1.0,
    shakeEnabled: true,
    shakeIntensity: 1.0,
  },
  worldArt: {
    enabled: true,
    intensity: 1.0,
  },
};

function cloneDefaults() {
  return structuredClone(DEFAULT_GLITCH_CONFIG);
}

function mergeInto(target, patch) {
  if (!patch || typeof patch !== 'object') return;
  for (const section of Object.keys(DEFAULT_GLITCH_CONFIG)) {
    if (!patch[section] || typeof patch[section] !== 'object') continue;
    for (const key of Object.keys(DEFAULT_GLITCH_CONFIG[section])) {
      const val = patch[section][key];
      if (typeof val === typeof DEFAULT_GLITCH_CONFIG[section][key]) {
        target[section][key] = val;
      }
    }
  }
}

export const glitchConfig = cloneDefaults();

export const GLITCH_PRESETS = {
  default: cloneDefaults(),
  classic: {
    player: { enabled: false },
    screenFlash: { enabled: true, intensity: 1.0, decayRate: 2.2 },
    screenAmbient: {
      enabled: true,
      intensity: 1.0,
      baseline: 0.03,
      desyncScale: 0.12,
      corruptBoost: 0.15,
      spikesEnabled: true,
      spikeRate: 1.0,
      spikeIntensity: 1.0,
    },
    screenShader: {
      sliceTearEnabled: true,
      sliceTearIntensity: 1.0,
      sliceBands: 28,
      rgbSplitEnabled: true,
      rgbSplitIntensity: 1.0,
      rgbSplitBase: 0.0012,
      noiseEnabled: true,
      noiseIntensity: 1.0,
      scanlinesEnabled: true,
      scanlinesIntensity: 1.0,
      tintEnabled: true,
      tintIntensity: 1.0,
    },
    text: { enabled: true, titleGlitchEnabled: true, titleGlitchIntensity: 1.0, hudShakeEnabled: true, hudShakeIntensity: 1.0, narratorGlitchEnabled: true, narratorGlitchIntensity: 1.0 },
    camera: { fovPunchEnabled: true, fovPunchIntensity: 1.0, shakeEnabled: true, shakeIntensity: 1.0 },
    worldArt: { enabled: true, intensity: 1.0 },
  },
  playerOnly: {
    player: { enabled: true, intensity: 1.25, baseline: 0.28, desyncScale: 0.9, flashScale: 1.2, sliceJitter: 1.15, scanBars: 1.15, limbJitter: 1.0, flicker: 1.1 },
    screenFlash: { enabled: false },
    screenAmbient: { enabled: false, spikesEnabled: false },
    screenShader: { rgbSplitBase: 0.0 },
    text: { enabled: true, titleGlitchEnabled: true, titleGlitchIntensity: 1.0, hudShakeEnabled: true, hudShakeIntensity: 1.0, narratorGlitchEnabled: true, narratorGlitchIntensity: 1.0 },
    camera: { fovPunchEnabled: false, shakeEnabled: true, shakeIntensity: 0.5 },
    worldArt: { enabled: true, intensity: 0.6 },
  },
  minimal: {
    player: { enabled: true, intensity: 0.5, baseline: 0.08, desyncScale: 0.5, flashScale: 0.6, sliceJitter: 0.6, scanBars: 0.6, limbJitter: 0.4, flicker: 0.6 },
    screenFlash: { enabled: true, intensity: 0.45, decayRate: 3.0 },
    screenAmbient: { enabled: false, spikesEnabled: false },
    screenShader: { sliceTearEnabled: true, sliceTearIntensity: 0.5, sliceBands: 28, rgbSplitEnabled: true, rgbSplitIntensity: 0.5, rgbSplitBase: 0.0, noiseEnabled: false, noiseIntensity: 0.0, scanlinesEnabled: false, scanlinesIntensity: 0.0, tintEnabled: true, tintIntensity: 0.5 },
    text: { enabled: true, titleGlitchEnabled: true, titleGlitchIntensity: 0.8, hudShakeEnabled: false, hudShakeIntensity: 0.5, narratorGlitchEnabled: true, narratorGlitchIntensity: 0.7 },
    camera: { fovPunchEnabled: true, fovPunchIntensity: 0.4, shakeEnabled: true, shakeIntensity: 0.5 },
    worldArt: { enabled: true, intensity: 0.5 },
  },
  max: {
    player: { enabled: true, intensity: 1.8, baseline: 0.4, desyncScale: 1.2, flashScale: 1.5, sliceJitter: 1.6, scanBars: 1.6, limbJitter: 1.5, flicker: 1.6 },
    screenFlash: { enabled: true, intensity: 1.6, decayRate: 1.4 },
    screenAmbient: { enabled: true, intensity: 1.5, baseline: 0.08, desyncScale: 0.3, corruptBoost: 0.3, spikesEnabled: true, spikeRate: 2.0, spikeIntensity: 1.6 },
    screenShader: { sliceTearEnabled: true, sliceTearIntensity: 1.6, sliceBands: 40, rgbSplitEnabled: true, rgbSplitIntensity: 1.6, rgbSplitBase: 0.0025, noiseEnabled: true, noiseIntensity: 1.5, scanlinesEnabled: true, scanlinesIntensity: 1.5, tintEnabled: true, tintIntensity: 1.5 },
    text: { enabled: true, titleGlitchEnabled: true, titleGlitchIntensity: 1.8, hudShakeEnabled: true, hudShakeIntensity: 1.8, narratorGlitchEnabled: true, narratorGlitchIntensity: 1.8 },
    camera: { fovPunchEnabled: true, fovPunchIntensity: 1.6, shakeEnabled: true, shakeIntensity: 1.6 },
    worldArt: { enabled: true, intensity: 1.6 },
  },
};

const listeners = new Set();

export function onGlitchConfigChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyGlitchConfigChange() {
  for (const fn of listeners) {
    try { fn(glitchConfig); } catch (e) { console.error('[glitchConfig] listener error:', e); }
  }
}

export function syncTextGlitchCSS() {
  if (typeof document === 'undefined') return;
  const titleOn = !!(glitchConfig.text.enabled && glitchConfig.text.titleGlitchEnabled);
  document.body?.classList?.toggle('no-text-glitch', !titleOn);
  const rootStyle = document.documentElement?.style;
  if (rootStyle?.setProperty) {
    const tScale = titleOn ? glitchConfig.text.titleGlitchIntensity : 0;
    const hScale = (glitchConfig.text.enabled && glitchConfig.text.hudShakeEnabled)
      ? glitchConfig.text.hudShakeIntensity : 0;
    rootStyle.setProperty('--text-glitch-scale', String(tScale));
    rootStyle.setProperty('--hud-shake-scale', String(hScale));
  }
}

export function saveGlitchConfig() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(glitchConfig));
    }
  } catch (e) {}
}

export function loadGlitchConfig() {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    mergeInto(glitchConfig, parsed);
    syncTextGlitchCSS();
    notifyGlitchConfigChange();
    return true;
  } catch (e) {
    return false;
  }
}

export function exportGlitchConfig() {
  return JSON.stringify(glitchConfig, null, 2);
}

export function resetGlitchConfig() {
  mergeInto(glitchConfig, DEFAULT_GLITCH_CONFIG);
  syncTextGlitchCSS();
  saveGlitchConfig();
  notifyGlitchConfigChange();
}

export function applyGlitchPreset(name) {
  const preset = GLITCH_PRESETS[name];
  if (!preset) return false;
  mergeInto(glitchConfig, DEFAULT_GLITCH_CONFIG);
  mergeInto(glitchConfig, preset);
  syncTextGlitchCSS();
  saveGlitchConfig();
  notifyGlitchConfigChange();
  return true;
}
