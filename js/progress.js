// Persistent progress & run stats (cleared levels, best times, best run) in localStorage.
// Safely guarded for headless Node environments where localStorage may be undefined.

const STORAGE_KEY = 'oos.progress.v1';

function getStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

function emptyProgress() {
  return { cleared: {}, bestRun: null };
}

function normalizeProgress(raw) {
  if (!raw || typeof raw !== 'object') return emptyProgress();
  const cleared = {};
  if (raw.cleared && typeof raw.cleared === 'object') {
    for (const [k, v] of Object.entries(raw.cleared)) {
      if (!v || typeof v !== 'object') continue;
      if (typeof v.bestTime !== 'number' || !Number.isFinite(v.bestTime)) continue;
      cleared[k] = {
        bestTime: v.bestTime,
        bestSnaps: typeof v.bestSnaps === 'number' && Number.isFinite(v.bestSnaps) ? v.bestSnaps : 0,
        clears: typeof v.clears === 'number' && Number.isFinite(v.clears) ? v.clears : 1,
      };
    }
  }
  let bestRun = null;
  if (raw.bestRun && typeof raw.bestRun === 'object' && typeof raw.bestRun.totalTime === 'number') {
    bestRun = {
      totalTime: raw.bestRun.totalTime,
      deaths: Number.isFinite(raw.bestRun.deaths) ? raw.bestRun.deaths : 0,
      snaps: Number.isFinite(raw.bestRun.snaps) ? raw.bestRun.snaps : 0,
      levelsCleared: Number.isFinite(raw.bestRun.levelsCleared) ? raw.bestRun.levelsCleared : 0,
    };
  }
  return { cleared, bestRun };
}

export function loadProgress(storage) {
  const s = getStorage(storage);
  if (!s) return emptyProgress();
  try {
    const raw = s.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    return normalizeProgress(JSON.parse(raw));
  } catch (e) {
    return emptyProgress();
  }
}

export function saveProgress(data, storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(normalizeProgress(data)));
    return true;
  } catch (e) {
    return false;
  }
}

export function recordLevelClear(levelIndex, time, snaps = 0, storage) {
  const progress = loadProgress(storage);
  const key = String(levelIndex);
  const prev = progress.cleared[key];
  const cleanTime = Math.max(0, Number(time) || 0);
  const cleanSnaps = Math.max(0, Math.floor(Number(snaps) || 0));

  const isNewBestTime = !prev || cleanTime < prev.bestTime;
  const entry = {
    bestTime: prev ? Math.min(prev.bestTime, cleanTime) : cleanTime,
    bestSnaps: prev ? Math.min(prev.bestSnaps, cleanSnaps) : cleanSnaps,
    clears: prev ? prev.clears + 1 : 1,
  };
  progress.cleared[key] = entry;
  saveProgress(progress, storage);
  return { isNewBestTime, entry, progress };
}

export function recordRunComplete({ totalTime, deaths = 0, snaps = 0, levelsCleared = 0 }, storage) {
  const progress = loadProgress(storage);
  const candidate = {
    totalTime: Math.max(0, Number(totalTime) || 0),
    deaths: Math.max(0, Math.floor(Number(deaths) || 0)),
    snaps: Math.max(0, Math.floor(Number(snaps) || 0)),
    levelsCleared: Math.max(0, Math.floor(Number(levelsCleared) || 0)),
  };
  const prev = progress.bestRun;
  const isNewBestRun = !prev
    || candidate.levelsCleared > prev.levelsCleared
    || (candidate.levelsCleared === prev.levelsCleared && candidate.totalTime < prev.totalTime);

  if (isNewBestRun) {
    progress.bestRun = candidate;
    saveProgress(progress, storage);
  }
  return { isNewBestRun, bestRun: progress.bestRun, progress };
}

export function getLevelProgress(levelIndex, storage) {
  const progress = loadProgress(storage);
  const entry = progress.cleared[String(levelIndex)];
  if (!entry) return { cleared: false, bestTime: null, bestSnaps: null, clears: 0 };
  return { cleared: true, ...entry };
}

export function getClearedCount(storage) {
  const progress = loadProgress(storage);
  return Object.keys(progress.cleared).length;
}

export function resetProgress(storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.removeItem(STORAGE_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

export function formatTime(seconds) {
  const t = Math.max(0, Number(seconds) || 0);
  if (t < 60) return `${t.toFixed(2)}s`;
  const mins = Math.floor(t / 60);
  const rem = (t % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${rem}`;
}
