export class LevelState {
  constructor(def) {
    this.id = def.id;
    this.title = def.title;
    this.hint = def.hint;
    this.width = def.width;
    this.height = def.height;
    this.spawn = { ...def.spawn };
    this.exit = def.exit ? { ...def.exit } : null;
    this.unlockedModes = [...def.unlockedModes];
    this.defaultMode = def.defaultMode;
    this.isBossStage = Boolean(def.isBossStage);

    // Deep clone tiles
    this.tiles = def.tiles.map((row) =>
      row.map((t) => (t ? { ...t } : null))
    );

    this.plates = (def.plates || []).map((p) => ({
      ...p,
      active: false,
      wasActive: false,
      latched: false,
    }));

    this.gates = (def.gates || []).map((g) => ({
      ...g,
      tiles: g.tiles.map((c) => ({ ...c })),
      open: false,
      wasOpen: false,
      latchedOpen: false,
    }));

    this.lasers = (def.lasers || []).map((l) => ({
      ...l,
      phase: 0,
      currentY: l.yMin,
    }));

    this.exitOpen = !this.isBossStage;
  }

  getTile(gx, gy) {
    const ix = Math.round(gx);
    const iy = Math.round(gy);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return null;
    return this.tiles[iy][ix];
  }

  getGateAtTile(ix, iy) {
    for (const gate of this.gates) {
      for (const c of gate.tiles) {
        if (c.x === ix && c.y === iy) return gate;
      }
    }
    return null;
  }

  /**
   * Returns floor height at (wx, wy) or null if void/impassable.
   * For bridges: solid only when gate.open is true.
   */
  getSurfaceHeightAt(wx, wy, ignoreFirewalls = false) {
    const ix = Math.round(wx);
    const iy = Math.round(wy);
    const tile = this.getTile(ix, iy);
    if (!tile || tile.type === 'void' || tile.type === 'wall') return null;

    if (tile.type === 'firewall' && !ignoreFirewalls) {
      // Firewall is walkable tile underneath? Wait: if firewall is a barrier on high deck,
      // allow surface height so player can stand right next to it, block horizontally in isSolidBlocked!
      return tile.h;
    }

    const gate = this.getGateAtTile(ix, iy);
    if (gate && gate.kind === 'bridge') {
      return gate.open ? tile.h : null;
    }
    return tile.h;
  }

  isSolidBlocked(wx, wy, wz, canPhase) {
    const ix = Math.round(wx);
    const iy = Math.round(wy);
    const tile = this.getTile(ix, iy);
    if (!tile || tile.type === 'wall') return true;
    if (tile.type === 'firewall' && !canPhase) return true;

    const gate = this.getGateAtTile(ix, iy);
    if (gate && gate.kind === 'barrier' && !gate.open) {
      return true;
    }
    return false;
  }

  isHazardTileAt(wx, wy) {
    const ix = Math.round(wx);
    const iy = Math.round(wy);
    const tile = this.getTile(ix, iy);
    return Boolean(tile && tile.type === 'firewall');
  }

  isLaserHitting(wx, wy) {
    for (const l of this.lasers) {
      if (Math.abs(wx - l.x) < 0.35 && wy >= l.yMin - 0.45 && wy <= l.yMax + 0.45) {
        if (l.mode === 'beam') return true;
        if (Math.abs(wy - l.currentY) < 0.48) return true;
      }
    }
    return false;
  }

  update(dt, presencePoints, audio, onCallout) {
    // Update sweeping lasers
    for (const l of this.lasers) {
      l.phase += dt * (l.speed || 2.0);
      const t = (Math.sin(l.phase) + 1) * 0.5;
      l.currentY = l.yMin + t * (l.yMax - l.yMin);
    }

    // Update plates
    for (const plate of this.plates) {
      plate.wasActive = plate.active;
      let pressed = false;
      for (const pt of presencePoints) {
        const d = Math.hypot(pt.x - plate.x, pt.y - plate.y);
        if (d < 0.58 && Math.abs((pt.z || 0) - (plate.z || 0)) < 0.75) {
          pressed = true;
          break;
        }
      }

      if (plate.kind === 'toggle') {
        if (pressed && !plate._stepping) {
          plate.active = !plate.active;
          plate._stepping = true;
          audio.switchClick(plate.active);
        } else if (!pressed) {
          plate._stepping = false;
        }
      } else {
        plate.active = pressed;
        if (plate.active && !plate.wasActive) {
          audio.switchClick(true);
        }
      }
    }

    // Update gates/bridges from wired plates
    for (const gate of this.gates) {
      gate.wasOpen = gate.open;
      if (gate.latchedOpen) {
        gate.open = true;
        continue;
      }

      const reqs = gate.requires || [];
      const satisfied =
        gate.logic === 'all'
          ? reqs.every((id) => this.plates.find((p) => p.id === id)?.active)
          : reqs.some((id) => this.plates.find((p) => p.id === id)?.active);

      if (satisfied && gate.latch) {
        gate.latchedOpen = true;
        gate.open = true;
      } else {
        gate.open = satisfied;
      }

      if (gate.open && !gate.wasOpen) {
        audio.gateUnlock();
        const mid = gate.tiles[Math.floor(gate.tiles.length / 2)];
        if (mid) {
          onCallout(
            mid.x,
            mid.y,
            1.1,
            gate.kind === 'bridge' ? 'BRIDGE ONLINE' : 'GATE UNLOCKED',
            '#4dffb8'
          );
        }
      }
    }
  }
}

function makeGrid(w, h, fill = null) {
  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      row.push(fill ? { ...fill } : null);
    }
    grid.push(row);
  }
  return grid;
}

function fillRect(grid, x0, y0, x1, y1, tile) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (grid[y] && x >= 0 && x < grid[y].length) {
        grid[y][x] = { ...tile };
      }
    }
  }
}

export function buildStages() {
  // STAGE 01: TEMPORAL ECHO
  const g1 = makeGrid(11, 7, null);
  fillRect(g1, 0, 1, 10, 5, { type: 'floor', h: 0 });
  const stage1 = {
    id: 1,
    title: '01 // TEMPORAL ECHO',
    hint: 'Stand on the plate, mash F x3 to leave a 2s Cyan Ghost holding it, then sprint through the gate!',
    width: 11,
    height: 7,
    spawn: { x: 1.5, y: 3, z: 0 },
    exit: { x: 9.2, y: 3, z: 0 },
    unlockedModes: ['temporal'],
    defaultMode: 'temporal',
    plates: [{ id: 'p1', x: 3, y: 3, z: 0, kind: 'hold', color: '#00f0ff', targetGate: 'g1' }],
    gates: [
      {
        id: 'g1',
        kind: 'barrier',
        requires: ['p1'],
        logic: 'any',
        tiles: [
          { x: 7, y: 1 },
          { x: 7, y: 2 },
          { x: 7, y: 3 },
          { x: 7, y: 4 },
          { x: 7, y: 5 },
        ],
      },
    ],
    tiles: g1,
  };

  // STAGE 02: SPATIAL OFFSET
  const g2 = makeGrid(11, 9, null);
  // Main walkway
  fillRect(g2, 0, 5, 10, 7, { type: 'floor', h: 0 });
  // Void bridge gap at x=5..6
  fillRect(g2, 5, 5, 6, 7, { type: 'floor', h: 0 });
  // Unreachable far island
  fillRect(g2, 0, 0, 9, 2, { type: 'floor', h: 0 });
  const stage2 = {
    id: 2,
    title: '02 // SPATIAL OFFSET',
    hint: 'Aim the Magenta reticle onto the far island (hold W+D or W), mash F x3, then steer your Ghost across both switches!',
    width: 11,
    height: 9,
    spawn: { x: 2, y: 6, z: 0 },
    exit: { x: 9.2, y: 6, z: 0 },
    unlockedModes: ['temporal', 'spatial'],
    defaultMode: 'spatial',
    plates: [
      { id: 'p1', x: 3, y: 1, z: 0, kind: 'toggle', color: '#ff2e97', targetGate: 'g1' },
      { id: 'p2', x: 7, y: 1, z: 0, kind: 'toggle', color: '#ff2e97', targetGate: 'g2' },
    ],
    gates: [
      {
        id: 'g1',
        kind: 'bridge',
        requires: ['p1'],
        logic: 'any',
        tiles: [
          { x: 5, y: 5 },
          { x: 5, y: 6 },
          { x: 5, y: 7 },
          { x: 6, y: 5 },
          { x: 6, y: 6 },
          { x: 6, y: 7 },
        ],
      },
      {
        id: 'g2',
        kind: 'barrier',
        requires: ['p2'],
        logic: 'any',
        tiles: [
          { x: 8, y: 5 },
          { x: 8, y: 6 },
          { x: 8, y: 7 },
        ],
      },
    ],
    tiles: g2,
  };

  // STAGE 03: ELASTIC BAND
  const g3 = makeGrid(13, 12, null);
  fillRect(g3, 0, 2, 4, 4, { type: 'floor', h: 0 }); // Platform A
  fillRect(g3, 8, 2, 11, 4, { type: 'floor', h: 0 }); // Platform B
  fillRect(g3, 8, 7, 11, 10, { type: 'floor', h: 1.4 }); // Elevated Platform C
  const stage3 = {
    id: 3,
    title: '03 // ELASTIC BAND',
    hint: 'Stand near a ledge, mash F x3 to anchor your Orange Ghost, walk back to aim the arc, then press R to slingshot!',
    width: 13,
    height: 12,
    spawn: { x: 1.5, y: 3, z: 0 },
    exit: { x: 9.5, y: 9.2, z: 1.4 },
    unlockedModes: ['temporal', 'spatial', 'rubberband'],
    defaultMode: 'rubberband',
    plates: [],
    gates: [],
    tiles: g3,
  };

  // STAGE 04: FIXED RECORD & DUPLICATE
  const g4 = makeGrid(12, 9, null);
  fillRect(g4, 1, 5, 10, 7, { type: 'floor', h: 0 }); // Main lower floor
  fillRect(g4, 1, 1, 3, 4, { type: 'floor', h: 0 }); // North corridor to p1
  fillRect(g4, 6, 2, 10, 7, { type: 'floor', h: 0 }); // Chamber B
  fillRect(g4, 1, 0, 3, 0, { type: 'wall', h: 1.2 }); // North bumper wall behind p1
  const stage4 = {
    id: 4,
    title: '04 // RECORD & CLONE',
    hint: 'Part A: Run north & mash F x3 in [4] Fixed Record so Ghost holds the top plate. Part B: Press [5] Duplicate to hold BOTH plates!',
    width: 12,
    height: 9,
    spawn: { x: 2, y: 6, z: 0 },
    exit: { x: 10, y: 4.5, z: 0 },
    unlockedModes: ['temporal', 'spatial', 'rubberband', 'fixed', 'duplicate'],
    defaultMode: 'fixed',
    plates: [
      { id: 'p1', x: 2, y: 1.3, z: 0, kind: 'hold', color: '#39ff14', targetGate: 'g1' },
      { id: 'p2a', x: 7, y: 3, z: 0, kind: 'hold', color: '#b44cff', targetGate: 'g2' },
      { id: 'p2b', x: 7, y: 6, z: 0, kind: 'hold', color: '#b44cff', targetGate: 'g2' },
    ],
    gates: [
      {
        id: 'g1',
        kind: 'barrier',
        requires: ['p1'],
        logic: 'any',
        tiles: [
          { x: 5, y: 5 },
          { x: 5, y: 6 },
          { x: 5, y: 7 },
        ],
      },
      {
        id: 'g2',
        kind: 'barrier',
        requires: ['p2a', 'p2b'],
        logic: 'all',
        latch: true,
        tiles: [
          { x: 9, y: 2 },
          { x: 9, y: 3 },
          { x: 9, y: 4 },
          { x: 9, y: 5 },
          { x: 9, y: 6 },
          { x: 9, y: 7 },
        ],
      },
    ],
    tiles: g4,
  };

  // STAGE 05: OVERLOAD & UNDERCLOCK
  const g5 = makeGrid(13, 8, null);
  fillRect(g5, 0, 2, 3, 5, { type: 'floor', h: 0 });
  fillRect(g5, 4, 2, 12, 5, { type: 'floor', h: 2.2 });
  fillRect(g5, 8, 2, 8, 5, { type: 'firewall', h: 2.2 });
  const stage5 = {
    id: 5,
    title: '05 // OVERLOAD & UNDERCLOCK',
    hint: 'Use [6] Overload + SPACE x3 to climb the high deck, then switch to [7] Underclock to phase through the firewall & laser!',
    width: 13,
    height: 8,
    spawn: { x: 1.5, y: 3.5, z: 0 },
    exit: { x: 11.8, y: 3.5, z: 2.2 },
    unlockedModes: [
      'temporal',
      'spatial',
      'rubberband',
      'fixed',
      'duplicate',
      'overload',
      'underclock',
    ],
    defaultMode: 'overload',
    plates: [],
    gates: [],
    lasers: [{ x: 10, yMin: 2, yMax: 5, h: 2.2, mode: 'beam', speed: 2.2 }],
    tiles: g5,
  };

  // STAGE 06: BOSS ARENA
  const g6 = makeGrid(12, 12, null);
  fillRect(g6, 1, 1, 10, 10, { type: 'floor', h: 0 });
  g6[1][1] = { type: 'floor', h: 1.0 };
  g6[1][10] = { type: 'floor', h: 1.0 };
  g6[10][1] = { type: 'floor', h: 1.0 };
  g6[10][10] = { type: 'floor', h: 1.0 };
  const stage6 = {
    id: 6,
    title: '06 // BOSS: FIREWALL_WARDEN.EXE',
    hint: 'Fire Data Pulses [E/Click] or Rubber-Band Slam [3+R]! Dodge shockwaves with [8] Hitbox Lag; break Phase 2 shield via both side conduits!',
    width: 12,
    height: 12,
    spawn: { x: 5.5, y: 9.0, z: 0 },
    exit: null,
    isBossStage: true,
    unlockedModes: [
      'temporal',
      'spatial',
      'rubberband',
      'fixed',
      'duplicate',
      'overload',
      'underclock',
      'invincibility',
    ],
    defaultMode: 'invincibility',
    plates: [
      { id: 'c1', x: 2, y: 5.5, z: 0, kind: 'hold', color: '#00f0ff', targetGate: null },
      { id: 'c2', x: 9, y: 5.5, z: 0, kind: 'hold', color: '#00f0ff', targetGate: null },
    ],
    gates: [],
    tiles: g6,
  };

  return [stage1, stage2, stage3, stage4, stage5, stage6];
}
