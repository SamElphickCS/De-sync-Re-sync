import {
  DESYNC_BY_ID,
  DESYNC_TYPES,
  FIXED_DT,
  GLITCH_DECAY_RATE,
  GLITCH_TAP_CHARGE,
  GRAVITY,
  PLAYER_SPEED,
  computeRubberBandVel,
} from './config.js';

/**
 * Decoupled command bus so Player 1 triggers (mash F/Shift, R, T, 1-8)
 * and future Player 2 CLI commands flow through the exact same interface.
 */
export class DesyncCommandBus {
  constructor() {
    this.handlers = new Set();
    this.history = [];
  }

  subscribe(fn) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  dispatch(command) {
    const entry = { ...command, ts: performance.now() };
    this.history.push(entry);
    if (this.history.length > 64) this.history.shift();
    for (const fn of this.handlers) {
      fn(entry);
    }
  }
}

export class DesyncEngine {
  constructor(audio) {
    this.audio = audio;
    this.bus = new DesyncCommandBus();

    this.selectedMode = 'temporal';
    this.activeMode = null; // null => synced
    this.unlockedModes = new Set(['temporal']);
    this.allModesOverride = false;

    this.glitchCharge = 0;
    this.glitchDecayGrace = 0;
    this.glitchBurst = 0; // visual chromatic / screen-tear intensity [0..1]
    this.totalDesyncs = 0;

    // Server Ghost state
    this.ghost = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      facingX: 1,
      facingY: 0,
    };

    // Temporal ring buffer (120 samples = 2.0s @ 60Hz)
    this.temporalBuffer = [];
    this.temporalSize = 120;

    // Spatial locked offset
    this.spatialOffset = { x: 0, y: -4 };

    // Fixed record velocity
    this.fixedVel = { x: 0, y: 0 };

    // Overload echo trail
    this.overloadTrail = [];

    // Underclock 0.8s tick timer & grid snap
    this.underclockInterval = 0.8;
    this.underclockTimer = 0;
    this.lastSafePos = { x: 0, y: 0, z: 0 };

    // Invincibility hitbox lag
    this.invulnTimer = 0;
    this.invulnDuration = 1.8;
    this.invulnCooldown = 0;
    this.invulnLagBuffer = [];

    // Event callback for callouts/particles set by Game
    this.onEvent = null;

    this._pendingWireContext = null;
    this.bus.subscribe((cmd) => this._handleBusCommand(cmd));
  }

  resetForStage(player, unlockedIds, defaultMode) {
    this.unlockedModes = new Set(unlockedIds);
    this.selectedMode = defaultMode || unlockedIds[0] || 'temporal';
    this.activeMode = null;
    this.glitchCharge = 0;
    this.glitchDecayGrace = 0;
    this.glitchBurst = 0;
    this.underclockTimer = 0;
    this.invulnTimer = 0;
    this.invulnCooldown = 0;

    this.ghost.x = player.x;
    this.ghost.y = player.y;
    this.ghost.z = player.z;
    this.ghost.vx = 0;
    this.ghost.vy = 0;
    this.ghost.facingX = player.facingX;
    this.ghost.facingY = player.facingY;

    this.lastSafePos = { x: player.x, y: player.y, z: player.z };

    this.temporalBuffer = [];
    for (let i = 0; i < this.temporalSize; i++) {
      this.temporalBuffer.push({
        x: player.x,
        y: player.y,
        z: player.z,
        fx: player.facingX,
        fy: player.facingY,
      });
    }

    this.invulnLagBuffer = [];
    this.overloadTrail = [];
  }

  isModeAvailable(modeId) {
    return this.allModesOverride || this.unlockedModes.has(modeId);
  }

  selectMode(modeId) {
    if (!DESYNC_BY_ID[modeId]) return false;
    if (!this.isModeAvailable(modeId)) return false;
    this.selectedMode = modeId;
    return true;
  }

  cycleMode() {
    const avail = DESYNC_TYPES.filter((t) => this.isModeAvailable(t.id));
    if (avail.length <= 1) return;
    const idx = avail.findIndex((t) => t.id === this.selectedMode);
    const next = avail[(idx + 1) % avail.length];
    this.selectedMode = next.id;
  }

  triggerGlitchTap(player, level) {
    this.bus.dispatch({ cmd: 'GLITCH_TAP', mode: this.selectedMode });
    this._pendingWireContext = { player, level };
    this._applyGlitchTap(player, level);
  }

  triggerResync(player, level) {
    this.bus.dispatch({ cmd: 'RESYNC' });
    return this.resync(player, level);
  }

  triggerTeleport(player, level) {
    this.bus.dispatch({ cmd: 'TELEPORT_TO_GHOST' });
    return this.teleportToGhost(player, level);
  }

  _handleBusCommand(entry) {
    // Hook for future Player 2 CLI bridge (e.g. `desync --mode spatial --offset 0,-4`)
    if (entry.cmd === 'CLI_DESYNC' && entry.mode && this._pendingWireContext) {
      if (this.selectMode(entry.mode)) {
        this.activateDesync(this._pendingWireContext.player, this._pendingWireContext.level);
      }
    }
  }

  _emit(type, payload = {}) {
    if (this.onEvent) this.onEvent(type, payload);
  }

  _applyGlitchTap(player, level) {
    if (this.activeMode === 'invincibility' && this.invulnTimer > 0) {
      this.glitchBurst = Math.max(this.glitchBurst, 0.35);
      this.audio.glitchTap(0.9);
      return;
    }

    if (this.selectedMode === 'invincibility' && this.invulnCooldown > 0) {
      this._emit('callout', {
        x: player.x,
        y: player.y,
        z: player.z + 1.1,
        text: `COOLDOWN ${this.invulnCooldown.toFixed(1)}s`,
        color: '#fff0a6',
      });
      this.audio.glitchTap(0.2);
      return;
    }

    this.glitchCharge = Math.min(1.05, this.glitchCharge + GLITCH_TAP_CHARGE);
    this.glitchDecayGrace = 0.55;
    this.glitchBurst = Math.min(1, this.glitchBurst + 0.42);
    this.audio.glitchTap(this.glitchCharge);

    if (this.glitchCharge >= 1.0) {
      this.glitchCharge = 0;
      this.glitchDecayGrace = 0;
      this.activateDesync(player, level);
    }
  }

  activateDesync(player, level) {
    const mode = this.selectedMode;
    this.activeMode = mode;
    this.glitchBurst = 1.0;
    this.totalDesyncs += 1;
    this.audio.desyncBreach();

    const meta = DESYNC_BY_ID[mode];

    if (mode === 'temporal') {
      // Ghost stays on delayed buffer (2s ago)
      const oldest = this.temporalBuffer[0] || player;
      this.ghost.x = oldest.x;
      this.ghost.y = oldest.y;
      this.ghost.z = oldest.z;
    } else if (mode === 'spatial') {
      const off = this.getSpatialOffsetVector(player);
      this.spatialOffset = off;
      this.ghost.x = player.x + off.x;
      this.ghost.y = player.y + off.y;
      this.ghost.z = player.z;
    } else if (mode === 'rubberband') {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
    } else if (mode === 'fixed') {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
      const spd = Math.hypot(player.vx, player.vy);
      if (spd > 0.35) {
        this.fixedVel = {
          x: (player.vx / spd) * PLAYER_SPEED,
          y: (player.vy / spd) * PLAYER_SPEED,
        };
      } else {
        this.fixedVel = { x: 0, y: 0 };
      }
    } else if (mode === 'duplicate') {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
    } else if (mode === 'overload') {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
      this.overloadTrail = [];
    } else if (mode === 'underclock') {
      this.underclockTimer = 0;
      this.ghost.x = Math.round(player.x);
      this.ghost.y = Math.round(player.y);
      this.ghost.z = player.z;
      this.lastSafePos = { x: player.x, y: player.y, z: player.z };
    } else if (mode === 'invincibility') {
      this.invulnTimer = this.invulnDuration;
      this.invulnLagBuffer = [];
      for (let i = 0; i < 16; i++) {
        this.invulnLagBuffer.push({ x: player.x, y: player.y, z: player.z });
      }
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
    }

    this._emit('breach', {
      mode,
      color: meta.color,
      x: player.x,
      y: player.y,
      z: player.z,
      label: `DESYNC // ${meta.short}`,
    });

    // Keep reference fresh
    this._pendingWireContext = { player, level };
  }

  getSpatialOffsetVector(player) {
    const fx = player.facingX || 0;
    const fy = player.facingY || -1;
    // Snap to 8-way direction so cardinal grid axes give exact +/-4 and diagonals give +/-2.83
    const len = Math.hypot(fx, fy) || 1;
    const nx = fx / len;
    const ny = fy / len;
    const angle = Math.atan2(ny, nx);
    const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const dist = 4.0;
    return {
      x: Math.cos(snappedAngle) * dist,
      y: Math.sin(snappedAngle) * dist,
    };
  }

  getSpatialPreview(player) {
    const off = this.getSpatialOffsetVector(player);
    return {
      x: player.x + off.x,
      y: player.y + off.y,
      z: player.z,
    };
  }

  computeRubberBandTrajectory(player, level) {
    const dx = this.ghost.x - player.x;
    const dy = this.ghost.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.8) return { valid: false, points: [], landing: null, dist };

    const nx = dx / dist;
    const ny = dy / dist;
    const { vHoriz, vz } = computeRubberBandVel(dist);

    let px = player.x;
    let py = player.y;
    let pz = player.z + 0.05;
    let curVz = vz;
    const vx = nx * vHoriz;
    const vy = ny * vHoriz;

    const points = [];
    let landing = null;

    for (let step = 0; step < 120; step++) {
      px += vx * FIXED_DT;
      py += vy * FIXED_DT;
      curVz -= GRAVITY * FIXED_DT;
      pz += curVz * FIXED_DT;

      if (step % 2 === 0) {
        points.push({ x: px, y: py, z: Math.max(0, pz) });
      }

      const ground = level.getSurfaceHeightAt(px, py, true);
      if (ground !== null && curVz < 0 && pz <= ground) {
        landing = { x: px, y: py, z: ground, onVoid: false };
        break;
      }
      if (pz < -2.2) {
        landing = { x: px, y: py, z: 0, onVoid: true };
        break;
      }
    }

    return { valid: true, points, landing, dist, vx, vy, vz };
  }

  executeRubberBandLaunch(player, level) {
    const traj = this.computeRubberBandTrajectory(player, level);
    if (!traj.valid) {
      this.activeMode = null;
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
      this.audio.resync();
      return false;
    }

    player.vx = traj.vx;
    player.vy = traj.vy;
    player.vz = traj.vz;
    player.grounded = false;
    player.rubberLaunching = true;
    player.facingX = traj.vx;
    player.facingY = traj.vy;

    this.activeMode = null;
    this.glitchBurst = 0.85;
    this.audio.rubberLaunch();

    this._emit('launch', {
      x: player.x,
      y: player.y,
      z: player.z,
      color: '#ff8c00',
      label: 'RUBBER-BAND LAUNCH!',
    });
    return true;
  }

  resync(player, level) {
    if (!this.activeMode) return false;
    if (this.activeMode === 'rubberband') {
      const dist = Math.hypot(this.ghost.x - player.x, this.ghost.y - player.y);
      if (dist >= 0.8) {
        return this.executeRubberBandLaunch(player, level);
      }
    }

    this.activeMode = null;
    this.invulnTimer = 0;
    this.ghost.x = player.x;
    this.ghost.y = player.y;
    this.ghost.z = player.z;
    this.glitchBurst = 0.4;
    this.audio.resync();

    this._emit('callout', {
      x: player.x,
      y: player.y,
      z: player.z + 1.0,
      text: 'RESYNCED',
      color: '#4dffb8',
    });
    return true;
  }

  teleportToGhost(player, level) {
    if (!this.activeMode) return false;
    const gx = this.ghost.x;
    const gy = this.ghost.y;
    const ground = level.getSurfaceHeightAt(gx, gy, false);

    if (ground === null) {
      this._emit('callout', {
        x: player.x,
        y: player.y,
        z: player.z + 1.0,
        text: 'VOID TELEPORT BLOCKED',
        color: '#ff3b6b',
      });
      return false;
    }

    this._emit('teleport', {
      fromX: player.x,
      fromY: player.y,
      fromZ: player.z,
      toX: gx,
      toY: gy,
      toZ: ground,
      color: DESYNC_BY_ID[this.activeMode]?.color || '#00f0ff',
    });

    player.x = gx;
    player.y = gy;
    player.z = ground;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.grounded = true;

    this.activeMode = null;
    this.invulnTimer = 0;
    this.glitchBurst = 0.85;
    this.audio.teleport();
    return true;
  }

  update(dt, player, level) {
    this._pendingWireContext = { player, level };

    if (this.glitchDecayGrace > 0) {
      this.glitchDecayGrace = Math.max(0, this.glitchDecayGrace - dt);
    } else if (this.glitchCharge > 0) {
      this.glitchCharge = Math.max(0, this.glitchCharge - GLITCH_DECAY_RATE * dt);
    }
    if (this.glitchBurst > 0) {
      this.glitchBurst = Math.max(0, this.glitchBurst - 2.6 * dt);
    }
    if (this.invulnCooldown > 0) {
      this.invulnCooldown = Math.max(0, this.invulnCooldown - dt);
    }

    // Record temporal history every fixed tick
    this.temporalBuffer.push({
      x: player.x,
      y: player.y,
      z: player.z,
      fx: player.facingX,
      fy: player.facingY,
    });
    if (this.temporalBuffer.length > this.temporalSize) {
      this.temporalBuffer.shift();
    }

    if (!this.activeMode) {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
      this.ghost.facingX = player.facingX;
      this.ghost.facingY = player.facingY;
      return;
    }

    if (this.activeMode === 'temporal') {
      const oldest = this.temporalBuffer[0];
      if (oldest) {
        this.ghost.x = oldest.x;
        this.ghost.y = oldest.y;
        this.ghost.z = oldest.z;
        this.ghost.facingX = oldest.fx;
        this.ghost.facingY = oldest.fy;
      }
    } else if (this.activeMode === 'spatial') {
      const targetX = player.x + this.spatialOffset.x;
      const targetY = player.y + this.spatialOffset.y;
      const ground = level.getSurfaceHeightAt(targetX, targetY, false);
      if (ground !== null && !level.isSolidBlocked(targetX, targetY, player.z, false)) {
        this.ghost.x = targetX;
        this.ghost.y = targetY;
        this.ghost.z = ground;
      }
      this.ghost.facingX = player.facingX;
      this.ghost.facingY = player.facingY;
    } else if (this.activeMode === 'rubberband') {
      // Ghost stays anchored
    } else if (this.activeMode === 'fixed') {
      if (Math.hypot(this.fixedVel.x, this.fixedVel.y) > 0.05) {
        const nx = this.ghost.x + this.fixedVel.x * dt;
        const ny = this.ghost.y + this.fixedVel.y * dt;
        const ground = level.getSurfaceHeightAt(nx, ny, false);
        if (ground !== null && !level.isSolidBlocked(nx, ny, this.ghost.z, false)) {
          this.ghost.x = nx;
          this.ghost.y = ny;
          this.ghost.z = ground;
        }
      }
    } else if (this.activeMode === 'duplicate') {
      // Duplicate remains planted at trigger point
    } else if (this.activeMode === 'overload') {
      this.ghost.x = player.x;
      this.ghost.y = player.y;
      this.ghost.z = player.z;
      this.overloadTrail.push({ x: player.x, y: player.y, z: player.z });
      if (this.overloadTrail.length > 12) this.overloadTrail.shift();
    } else if (this.activeMode === 'underclock') {
      // Track last safe non-firewall/non-laser tile for safe tick resolution
      if (!level.isHazardTileAt(player.x, player.y)) {
        this.lastSafePos = { x: player.x, y: player.y, z: player.z };
      }

      this.underclockTimer += dt;
      if (this.underclockTimer >= this.underclockInterval) {
        this.underclockTimer -= this.underclockInterval;
        const snapX = Math.round(player.x);
        const snapY = Math.round(player.y);
        this.ghost.x = snapX;
        this.ghost.y = snapY;
        this.ghost.z = player.z;
        this.glitchBurst = Math.max(this.glitchBurst, 0.35);

        // If server tick catches player directly inside a firewall or laser, nudge back safely
        if (level.isHazardTileAt(player.x, player.y) || level.isLaserHitting(player.x, player.y)) {
          player.x = this.lastSafePos.x;
          player.y = this.lastSafePos.y;
          player.z = this.lastSafePos.z;
          this.ghost.x = Math.round(player.x);
          this.ghost.y = Math.round(player.y);
          this.audio.hurt();
          this._emit('callout', {
            x: player.x,
            y: player.y,
            z: player.z + 1.1,
            text: 'TICK COLLISION!',
            color: '#ff3b6b',
          });
        }
      }
    } else if (this.activeMode === 'invincibility') {
      this.invulnTimer -= dt;
      this.invulnLagBuffer.push({ x: player.x, y: player.y, z: player.z });
      if (this.invulnLagBuffer.length > 15) this.invulnLagBuffer.shift();
      const lagged = this.invulnLagBuffer[0] || player;
      this.ghost.x = lagged.x;
      this.ghost.y = lagged.y;
      this.ghost.z = lagged.z;

      if (this.invulnTimer <= 0) {
        this.invulnTimer = 0;
        this.activeMode = null;
        this.invulnCooldown = 1.0;
        this.audio.resync();
        this._emit('callout', {
          x: player.x,
          y: player.y,
          z: player.z + 1.0,
          text: 'I-FRAMES EXPIRED',
          color: '#fff0a6',
        });
      }
    }
  }

  isInvincible() {
    return this.activeMode === 'invincibility' && this.invulnTimer > 0;
  }

  canPhaseFirewalls() {
    return this.activeMode === 'underclock';
  }

  getMaxAirJumps() {
    return this.activeMode === 'overload' ? 2 : 0;
  }

  /**
   * Returns all world positions that count for Server pressure plates.
   */
  getServerPresencePoints(player) {
    if (!this.activeMode) {
      return [{ x: player.x, y: player.y, z: player.z, source: 'client' }];
    }
    if (this.activeMode === 'duplicate') {
      return [
        { x: player.x, y: player.y, z: player.z, source: 'client' },
        { x: this.ghost.x, y: this.ghost.y, z: this.ghost.z, source: 'ghost' },
      ];
    }
    if (
      this.activeMode === 'temporal' ||
      this.activeMode === 'spatial' ||
      this.activeMode === 'fixed'
    ) {
      return [{ x: this.ghost.x, y: this.ghost.y, z: this.ghost.z, source: 'ghost' }];
    }
    return [{ x: player.x, y: player.y, z: player.z, source: 'client' }];
  }
}
