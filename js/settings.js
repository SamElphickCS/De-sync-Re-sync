// Persistent user settings (mouse sensitivity, audio volume/mute, narrator toggle).
// Safely guarded for headless Node environments where localStorage may be undefined.

const STORAGE_KEY = 'oos.settings.v1';

export const DEFAULT_SETTINGS = {
  mouseSensitivity: 1.0,
  volume: 1.0,
  muted: false,
  narratorEnabled: true,
};

export const settings = { ...DEFAULT_SETTINGS };

function getStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

export function loadSettings(storage) {
  const s = getStorage(storage);
  if (!s) return settings;
  try {
    const raw = s.getItem(STORAGE_KEY);
    if (!raw) return settings;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.mouseSensitivity === 'number' && Number.isFinite(parsed.mouseSensitivity)) {
        settings.mouseSensitivity = Math.max(0.1, Math.min(5, parsed.mouseSensitivity));
      }
      if (typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)) {
        settings.volume = Math.max(0, Math.min(1, parsed.volume));
      }
      if (typeof parsed.muted === 'boolean') {
        settings.muted = parsed.muted;
      }
      if (typeof parsed.narratorEnabled === 'boolean') {
        settings.narratorEnabled = parsed.narratorEnabled;
      }
    }
  } catch (e) {}
  return settings;
}

export function saveSettings(storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch (e) {
    return false;
  }
}

export function updateSettings(patch, storage) {
  Object.assign(settings, patch);
  saveSettings(storage);
  return settings;
}

loadSettings();
