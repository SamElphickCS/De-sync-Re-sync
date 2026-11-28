import assert from 'node:assert/strict';
import {
  loadProgress,
  recordLevelClear,
  recordRunComplete,
  getLevelProgress,
  getClearedCount,
  resetProgress,
  formatTime,
} from '../js/progress.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

// 1. Headless safety when localStorage is undefined (passing null/undefined storage)
assert.deepEqual(loadProgress(null), { cleared: {}, bestRun: null });
assert.deepEqual(getLevelProgress(0, null), { cleared: false, bestTime: null, bestSnaps: null, clears: 0 });
assert.equal(getClearedCount(null), 0);

// 2. Recording level clears and best times
const storage = createMemoryStorage();
let res = recordLevelClear(0, 14.5, 3, storage);
assert.equal(res.isNewBestTime, true);
assert.equal(res.entry.bestTime, 14.5);
assert.equal(res.entry.bestSnaps, 3);
assert.equal(res.entry.clears, 1);

// Slower second clear should NOT overwrite bestTime or bestSnaps
res = recordLevelClear(0, 18.2, 5, storage);
assert.equal(res.isNewBestTime, false);
assert.equal(res.entry.bestTime, 14.5);
assert.equal(res.entry.bestSnaps, 3);
assert.equal(res.entry.clears, 2);

// Faster third clear SHOULD update bestTime and bestSnaps
res = recordLevelClear(0, 11.25, 2, storage);
assert.equal(res.isNewBestTime, true);
assert.equal(res.entry.bestTime, 11.25);
assert.equal(res.entry.bestSnaps, 2);
assert.equal(res.entry.clears, 3);

recordLevelClear(2, 9.8, 1, storage);
assert.equal(getClearedCount(storage), 2);
assert.equal(getLevelProgress(2, storage).cleared, true);
assert.equal(getLevelProgress(1, storage).cleared, false);

// 3. Recording run completion stats
let run = recordRunComplete({ totalTime: 120.5, deaths: 4, snaps: 19, levelsCleared: 9 }, storage);
assert.equal(run.isNewBestRun, true);
assert.deepEqual(run.bestRun, { totalTime: 120.5, deaths: 4, snaps: 19, levelsCleared: 9 });

// Slower run with same levelsCleared should NOT overwrite bestRun
run = recordRunComplete({ totalTime: 145.0, deaths: 2, snaps: 15, levelsCleared: 9 }, storage);
assert.equal(run.isNewBestRun, false);
assert.equal(run.bestRun.totalTime, 120.5);

// Faster run with same levelsCleared SHOULD overwrite bestRun
run = recordRunComplete({ totalTime: 98.4, deaths: 1, snaps: 14, levelsCleared: 9 }, storage);
assert.equal(run.isNewBestRun, true);
assert.equal(run.bestRun.totalTime, 98.4);
assert.equal(run.bestRun.deaths, 1);

// 4. Time formatting & reset
assert.equal(formatTime(12.345), '12.35s');
assert.equal(formatTime(65.2), '1:05.20');
assert.equal(resetProgress(storage), true);
assert.deepEqual(loadProgress(storage), { cleared: {}, bestRun: null });

console.log('progress.test.mjs: all assertions passed');
