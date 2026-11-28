import { ServerWarden } from './boss.js';
import {
  DEMO_DURATION_SEC,
  DESYNC_BY_ID,
  DESYNC_TYPES,
  FIXED_DT,
  GRAVITY,
  JUMP_VEL,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  STEP_UP_HEIGHT,
} from './config.js';
import { DesyncEngine } from './desync.js';
import { LevelState, buildStages } from './levels.js';

export class Game {
  constructor({ canvas, input, renderer, audio, ui }) {
    this.canvas = canvas;
    this.input = input;
    this.renderer = renderer;
    this.audio = audio;
    this.ui = ui;

    this.stages = buildStages();
    this.stageIndex = 0;
    this.clearedStages = new Set();

    this.desync = new DesyncEngine(audio);
    this.boss = new ServerWarden();

    this.level = null;
    this.player = null;
    this.projectiles = [];
    this.particles = [];
    this.callouts = [];

    this.started = false;
    this.victory = false;
    this.elapsed = 0;
    this.time = 0;
    this.accumulator = 0;
    this.lastFrame = 0;
    this.hitstop = 0;
    this.pulseCooldown = 0;
    this.stageClearDelay = 0;

    this.desync.onEvent = (type, payload) => this._handleDesyncEvent(type, payload);

    this._buildModeCards();
    this._buildStagePills();
    this.loadStage(0);
  }

  _buildStagePills() {
    this.ui.stagePills.innerHTML = '';
    this.stages.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stage-pill';
      btn.textContent = `0${idx + 1}`;
      btn.title = st.title;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        if (!this.started) {
          this.started = true;
          this.ui.startOverlay.classList.add('hidden');
        }
        this.victory = false;
        this.ui.victoryOverlay.classList.add('hidden');
        this.loadStage(idx);
      });
      this.ui.stagePills.appendChild(btn);
    });
  }

  _buildModeCards() {
    this.ui.modeCards.innerHTML = '';
    DESYNC_TYPES.forEach((mode) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mode-card';
      card.dataset.mode = mode.id;
      card.style.setProperty('--mode-color', mode.color);
      card.title = `${mode.name}: ${mode.desc}`;
      card.innerHTML = `
        <span class="mode-key">${mode.key}</span>
        <span class="mode-dot"></span>
        <span class="mode-name">${mode.short}</span>
      `;
      card.addEventListener('click', () => {
        this.audio.unlock();
        if (this.desync.selectMode(mode.id)) {
          this.audio.switchClick(true);
        }
      });
      this.ui.modeCards.appendChild(card);
    });
  }

  start() {
    this.started = true;
    this.victory = false;
    this.elapsed = 0;
    this.desync.totalDesyncs = 0;
    this.ui.startOverlay.classList.add('hidden');
    this.ui.victoryOverlay.classList.add('hidden');
    this.audio.unlock();
    this.loadStage(0);
  }

  loadStage(index) {
    this.stageIndex = Math.max(0, Math.min(this.stages.length - 1, index));
    this.level = new LevelState(this.stages[this.stageIndex]);
    this.stageClearDelay = 0;
    this.projectiles = [];
    this.particles = [];
    this.callouts = [];
    this.pulseCooldown = 0;

    this.player = {
      x: this.level.spawn.x,
      y: this.level.spawn.y,
      z: this.level.spawn.z || 0,
      groundZ: this.level.spawn.z || 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 0,
      facingY: -1,
      grounded: true,
      airJumpsLeft: 0,
      rubberLaunching: false,
      hp: 5,
      maxHp: 5,
      hurtFlash: 0,
      hurtIframes: 0,
      lastSafeX: this.level.spawn.x,
      lastSafeY: this.level.spawn.y,
      lastSafeZ: this.level.spawn.z || 0,
    };

    if (this.level.isBossStage) {
      this.boss.reset();
    }

    this.desync.resetForStage(
      this.player,
      this.level.unlockedModes,
      this.level.defaultMode
    );
    this.renderer.snapCamera(this.player.x, this.player.y);
    this._syncHud();
  }

  _handleDesyncEvent(type, payload) {
    if (type === 'breach') {
      this.renderer.addShake(0.35);
      this._spawnBurst(payload.x, payload.y, payload.z + 0.4, payload.color, 18);
      this.addCallout(payload.x, payload.y, payload.z + 1.15, payload.label, payload.color);
    } else if (type === 'launch') {
      this.renderer.addShake(0.45);
      this._spawnBurst(payload.x, payload.y, payload.z + 0.3, '#ff8c00', 22);
      this.addCallout(payload.x, payload.y, payload.z + 1.2, payload.label, '#ff8c00');
    } else if (type === 'teleport') {
      this.renderer.addShake(0.28);
      this._spawnBurst(payload.fromX, payload.fromY, payload.fromZ + 0.4, payload.color, 14);
      this._spawnBurst(payload.toX, payload.toY, payload.toZ + 0.4, payload.color, 18);
      this.addCallout(payload.toX, payload.toY, payload.toZ + 1.1, 'TELEPORTED', payload.color);
    } else if (type === 'callout') {
      this.addCallout(payload.x, payload.y, payload.z, payload.text, payload.color);
    }
  }

  addCallout(x, y, z, text, color = '#ffffff') {
    this.callouts.push({ x, y, z, text, color, life: 1.15 });
  }

  _spawnBurst(x, y, z, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 3.0;
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 1.5 + Math.random() * 3.2,
        color,
        size: 3 + Math.random() * 4,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  }

  run() {
    this.renderer.resize();
    window.addEventListener('resize', () => this.renderer.resize());
    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.time += dt;

    if (this.input.consumeAction('toggleMute')) {
      const muted = this.audio.toggleMute();
      this.ui.btnSound.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    }

    if (!this.started) {
      if (this.input.consumeAction('startGame')) {
        this.start();
      }
      this.input.clearActions();
      this.renderer.updateCamera(dt, this.player, this.desync, this.level);
      this.renderer.render({
        level: this.level,
        player: this.player,
        desync: this.desync,
        boss: this.level.isBossStage ? this.boss : null,
        projectiles: this.projectiles,
        particles: this.particles,
        callouts: this.callouts,
        time: this.time,
      });
      requestAnimationFrame((t) => this._loop(t));
      return;
    }

    if (!this.victory) {
      this.elapsed += dt;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
    } else {
      this.accumulator += dt;
      while (this.accumulator >= FIXED_DT) {
        this._fixedUpdate(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
    }

    this.renderer.updateCamera(dt, this.player, this.desync, this.level);
    this.renderer.render({
      level: this.level,
      player: this.player,
      desync: this.desync,
      boss: this.level.isBossStage ? this.boss : null,
      projectiles: this.projectiles,
      particles: this.particles,
      callouts: this.callouts,
      time: this.time,
    });
    this._syncHud();

    requestAnimationFrame((t) => this._loop(t));
  }

  _fixedUpdate(dt) {
    // Handle edge-triggered actions
    if (this.input.consumeAction('resetStage')) {
      this.loadStage(this.stageIndex);
      return;
    }

    const digitIdx = this.input.consumeDigitMode();
    if (digitIdx >= 0 && DESYNC_TYPES[digitIdx]) {
      if (this.desync.selectMode(DESYNC_TYPES[digitIdx].id)) {
        this.audio.switchClick(true);
      }
    }

    if (this.input.consumeAction('cycleMode')) {
      this.desync.cycleMode();
      this.audio.switchClick(true);
    }

    if (this.input.consumeAction('glitchTap')) {
      this.audio.unlock();
      this.desync.triggerGlitchTap(this.player, this.level);
    }

    if (this.input.consumeAction('resync')) {
      this.desync.triggerResync(this.player, this.level);
    }

    if (this.input.consumeAction('teleport')) {
      this.desync.triggerTeleport(this.player, this.level);
    }

    if (this.pulseCooldown > 0) this.pulseCooldown -= dt;
    const click = this.input.consumeClick();
    if (this.input.consumeAction('pulse') || click) {
      this._fireDataPulse(click);
    }

    if (this.stageClearDelay > 0) {
      this.stageClearDelay -= dt;
      if (this.stageClearDelay <= 0) {
        if (this.stageIndex + 1 < this.stages.length) {
          this.loadStage(this.stageIndex + 1);
        } else {
          this._triggerVictory();
        }
      }
      this._updateParticlesAndCallouts(dt);
      return;
    }

    this._updatePlayer(dt);
    this.desync.update(dt, this.player, this.level);

    const presence = this.desync.getServerPresencePoints(this.player);
    this.level.update(dt, presence, this.audio, (x, y, z, txt, col) =>
      this.addCallout(x, y, z, txt, col)
    );

    // Stage 5 sweeping/beam laser check when not underclocked
    if (!this.level.isBossStage && this.level.lasers.length > 0) {
      if (!this.desync.canPhaseFirewalls() && this.level.isLaserHitting(this.player.x, this.player.y)) {
        this.player.x = this.player.lastSafeX;
        this.player.y = this.player.lastSafeY;
        this.player.z = this.player.lastSafeZ;
        this.player.vx = 0;
        this.player.vy = 0;
        this.audio.hurt();
        this.addCallout(
          this.player.x,
          this.player.y,
          this.player.z + 1.2,
          'LASER BLOCK! USE [7] UNDERCLOCK',
          '#ff3b6b'
        );
      }
    }

    // Projectiles
    this._updateProjectiles(dt);

    // Boss update
    if (this.level.isBossStage && !this.boss.defeated) {
      this.boss.update(
        dt,
        this.player,
        this.desync,
        this.level,
        (dmg) => this._damagePlayer(dmg),
        (x, y, z, txt, col) => this.addCallout(x, y, z, txt, col),
        this.audio
      );

      // Rubber-band slam into Boss
      if (this.player.rubberLaunching) {
        const dBoss = Math.hypot(this.player.x - this.boss.x, this.player.y - this.boss.y);
        if (dBoss < 1.15) {
          this.player.rubberLaunching = false;
          this.player.vx *= -0.25;
          this.player.vy *= -0.25;
          this.hitstop = 0.06;
          this.renderer.addShake(0.6);
          this._spawnBurst(this.boss.x, this.boss.y, 0.8, '#ff8c00', 26);
          this.boss.takeDamage(
            30,
            'SLINGSHOT SLAM!',
            (x, y, z, txt, col) => this.addCallout(x, y, z, txt, col),
            this.audio
          );
        }
      }

      if (this.boss.defeated) {
        this.clearedStages.add(this.level.id);
        this.audio.victory();
        this.renderer.addShake(0.75);
        this._spawnBurst(this.boss.x, this.boss.y, 1.0, '#ffe600', 40);
        this.stageClearDelay = 1.5;
      }
    }

    // Check Exit Portal
    if (this.level.exit && this.level.exitOpen) {
      const distExit = Math.hypot(this.player.x - this.level.exit.x, this.player.y - this.level.exit.y);
      const dz = Math.abs(this.player.z - (this.level.exit.z || 0));
      if (distExit < 0.72 && dz < 0.8) {
        this.clearedStages.add(this.level.id);
        this.audio.stageClear();
        this._spawnBurst(this.level.exit.x, this.level.exit.y, this.level.exit.z + 0.5, '#4dffb8', 28);
        this.addCallout(this.level.exit.x, this.level.exit.y, this.level.exit.z + 1.3, 'UPLINK COMPLETE', '#4dffb8');
        this.stageClearDelay = 0.7;
      }
    }

    this._updateParticlesAndCallouts(dt);
  }

  _updatePlayer(dt) {
    const p = this.player;
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
    if (p.hurtIframes > 0) p.hurtIframes = Math.max(0, p.hurtIframes - dt);

    const { dx, dy } = this.input.getMoveVector();
    if (dx !== 0 || dy !== 0) {
      p.facingX = dx;
      p.facingY = dy;
    }

    // Preserve rubber-band velocity while airborne; allow ground steering otherwise
    if (p.grounded || !p.rubberLaunching) {
      p.vx = dx * PLAYER_SPEED;
      p.vy = dy * PLAYER_SPEED;
    }

    // Jump & Overload multi-jump
    if (this.input.consumeAction('jump')) {
      const maxAir = this.desync.getMaxAirJumps();
      if (p.grounded) {
        p.vz = JUMP_VEL;
        p.grounded = false;
        p.airJumpsLeft = maxAir;
        this.audio.jump(0);
      } else if (p.airJumpsLeft > 0) {
        p.vz = JUMP_VEL * 0.96;
        p.airJumpsLeft -= 1;
        this.audio.jump(maxAir - p.airJumpsLeft);
        this._spawnBurst(p.x, p.y, p.z, '#ffe600', 10);
        this.addCallout(p.x, p.y, p.z + 1.0, 'OVERLOAD JUMP!', '#ffe600');
      }
    }

    // Horizontal move with axis-separated collision
    const canPhase = this.desync.canPhaseFirewalls();
    const nextX = p.x + p.vx * dt;
    if (this._canOccupy(nextX, p.y, p.z, canPhase)) {
      p.x = nextX;
    } else {
      p.vx = 0;
    }

    const nextY = p.y + p.vy * dt;
    if (this._canOccupy(p.x, nextY, p.z, canPhase)) {
      p.y = nextY;
    } else {
      p.vy = 0;
    }

    // Vertical physics
    const floorH = this.level.getSurfaceHeightAt(p.x, p.y, canPhase);
    p.groundZ = floorH !== null ? floorH : -2.5;

    if (!p.grounded || floorH === null || p.z > floorH + 0.01) {
      p.vz -= GRAVITY * dt;
      p.z += p.vz * dt;
      p.grounded = false;
    }

    if (floorH !== null && p.vz <= 0 && p.z <= floorH + 0.04 && p.z >= floorH - 0.55) {
      p.z = floorH;
      p.vz = 0;
      p.grounded = true;
      p.rubberLaunching = false;
      p.airJumpsLeft = this.desync.getMaxAirJumps();

      if (!this.level.isHazardTileAt(p.x, p.y) && !this.level.isLaserHitting(p.x, p.y)) {
        p.lastSafeX = p.x;
        p.lastSafeY = p.y;
        p.lastSafeZ = p.z;
      }
    }

    // Void fall respawn
    if (p.z < -2.2) {
      p.x = p.lastSafeX;
      p.y = p.lastSafeY;
      p.z = p.lastSafeZ + 0.2;
      p.vx = 0;
      p.vy = 0;
      p.vz = 0;
      p.rubberLaunching = false;
      this.audio.hurt();
      this.addCallout(p.x, p.y, p.z + 1.0, 'VOID RESPAWN', '#ff3b6b');
    }
  }

  _canOccupy(wx, wy, wz, canPhase) {
    const offsets = [
      [0, 0],
      [PLAYER_RADIUS, 0],
      [-PLAYER_RADIUS, 0],
      [0, PLAYER_RADIUS],
      [0, -PLAYER_RADIUS],
    ];
    for (const [ox, oy] of offsets) {
      const tx = wx + ox;
      const ty = wy + oy;
      if (this.level.isSolidBlocked(tx, ty, wz, canPhase)) return false;

      const h = this.level.getSurfaceHeightAt(tx, ty, canPhase);
      if (h !== null && h > wz + STEP_UP_HEIGHT) {
        return false;
      }
    }
    return true;
  }

  _fireDataPulse(click) {
    if (this.pulseCooldown > 0) return;
    this.pulseCooldown = 0.28;
    this.audio.pulse();

    let dirX = this.player.facingX || 0;
    let dirY = this.player.facingY || -1;

    if (click) {
      const w = this.renderer.screenToWorld(click.x, click.y, this.player.z);
      const dx = w.x - this.player.x;
      const dy = w.y - this.player.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.1) {
        dirX = dx / len;
        dirY = dy / len;
      }
    } else if (this.level.isBossStage && !this.boss.defeated) {
      // Auto-aim keyboard [E] pulses toward Boss
      const dx = this.boss.x - this.player.x;
      const dy = this.boss.y - this.player.y;
      const len = Math.hypot(dx, dy) || 1;
      dirX = dx / len;
      dirY = dy / len;
    }

    const col = this.desync.activeMode
      ? DESYNC_BY_ID[this.desync.activeMode].color
      : '#00f0ff';

    this.projectiles.push({
      x: this.player.x,
      y: this.player.y,
      z: this.player.z + 0.55,
      vx: dirX * 13.5,
      vy: dirY * 13.5,
      color: col,
      damage: 12,
      life: 1.2,
    });

    // Duplicate Ghost fires a synchronized twin pulse!
    if (this.desync.activeMode === 'duplicate') {
      const gx = this.desync.ghost.x;
      const gy = this.desync.ghost.y;
      let gdx = dirX;
      let gdy = dirY;
      if (this.level.isBossStage && !this.boss.defeated) {
        const dx = this.boss.x - gx;
        const dy = this.boss.y - gy;
        const len = Math.hypot(dx, dy) || 1;
        gdx = dx / len;
        gdy = dy / len;
      }
      this.projectiles.push({
        x: gx,
        y: gy,
        z: this.desync.ghost.z + 0.55,
        vx: gdx * 13.5,
        vy: gdy * 13.5,
        color: '#b44cff',
        damage: 12,
        life: 1.2,
      });
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      if (this.level.isBossStage && !this.boss.defeated) {
        const d = Math.hypot(pr.x - this.boss.x, pr.y - this.boss.y);
        if (d < 0.85) {
          this._spawnBurst(pr.x, pr.y, pr.z, pr.color, 10);
          this.boss.takeDamage(
            pr.damage,
            '',
            (x, y, z, txt, col) => this.addCallout(x, y, z, txt, col),
            this.audio
          );
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _damagePlayer(amount) {
    if (this.player.hurtIframes > 0) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.hurtFlash = 1.0;
    this.player.hurtIframes = 0.85;
    this.renderer.addShake(0.45);
    this.audio.hurt();
    this.addCallout(
      this.player.x,
      this.player.y,
      this.player.z + 1.2,
      '-1 INTEGRITY',
      '#ff3b6b'
    );

    if (this.player.hp <= 0) {
      this.addCallout(this.player.x, this.player.y, 1.5, 'CONNECTION RESET!', '#ff3b6b');
      this.loadStage(this.stageIndex);
    }
  }

  _updateParticlesAndCallouts(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vz -= 12 * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.z += 0.65 * dt;
      c.life -= dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _triggerVictory() {
    this.victory = true;
    this.ui.victoryOverlay.classList.remove('hidden');
    const mins = Math.floor(this.elapsed / 60);
    const secs = Math.floor(this.elapsed % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.ui.victoryStats.textContent = `All 6 server sectors bypassed in ${timeStr} with ${this.desync.totalDesyncs} network desync breaches.`;

    this.ui.victoryStageButtons.innerHTML = '';
    this.stages.forEach((st, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'stage-pill cleared';
      b.textContent = st.title;
      b.addEventListener('click', () => {
        this.victory = false;
        this.ui.victoryOverlay.classList.add('hidden');
        this.loadStage(idx);
      });
      this.ui.victoryStageButtons.appendChild(b);
    });
  }

  _syncHud() {
    const activeMeta = this.desync.activeMode ? DESYNC_BY_ID[this.desync.activeMode] : null;
    const selMeta = DESYNC_BY_ID[this.desync.selectedMode];

    // Telemetry badge & stats
    if (activeMeta) {
      this.ui.telemetryBadge.textContent = `DESYNCED: ${activeMeta.short}`;
      this.ui.telemetryBadge.className = 'telemetry-pill';
      this.ui.telemetryBadge.style.color = activeMeta.color;
      this.ui.telemetryBadge.style.background = `${activeMeta.color}1f`;
      this.ui.telemetryPing.textContent = activeMeta.ping;
      this.ui.telemetryLoss.textContent = activeMeta.loss;
      this.ui.telemetryTick.textContent = activeMeta.tick;
    } else {
      this.ui.telemetryBadge.textContent = 'SYNCED';
      this.ui.telemetryBadge.className = 'telemetry-pill synced';
      this.ui.telemetryBadge.style.color = '';
      this.ui.telemetryBadge.style.background = '';
      this.ui.telemetryPing.textContent = '14ms';
      this.ui.telemetryLoss.textContent = `${Math.round(this.desync.glitchCharge * 45)}%`;
      this.ui.telemetryTick.textContent = '60Hz';
    }

    // Demo 3-min countdown timer
    const remaining = Math.max(0, DEMO_DURATION_SEC - Math.floor(this.elapsed));
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    this.ui.demoTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    this.ui.demoTimer.parentElement.classList.toggle('urgent', remaining <= 30);

    // Stage pills
    const pills = this.ui.stagePills.children;
    for (let i = 0; i < pills.length; i++) {
      pills[i].classList.toggle('active', i === this.stageIndex);
      pills[i].classList.toggle('cleared', this.clearedStages.has(this.stages[i].id));
    }

    // Hint banner
    this.ui.stageTitle.textContent = this.level.title;
    this.ui.stageHint.textContent = this.level.hint;

    // Glitch meter
    const pct = activeMeta ? 100 : Math.min(100, Math.round(this.desync.glitchCharge * 100));
    const barColor = (activeMeta || selMeta).color;
    this.ui.glitchFill.style.width = `${pct}%`;
    this.ui.glitchFill.style.background = barColor;
    this.ui.glitchFill.style.boxShadow = `0 0 12px ${barColor}`;

    if (activeMeta) {
      this.ui.glitchStatus.textContent =
        activeMeta.id === 'rubberband'
          ? 'ANCHORED // WALK BACK & PRESS [R] TO LAUNCH'
          : activeMeta.id === 'invincibility'
            ? `I-FRAMES ACTIVE (${this.desync.invulnTimer.toFixed(1)}s)`
            : `${activeMeta.short} ACTIVE // [R] RESYNC · [T] TELEPORT`;
      this.ui.glitchStatus.style.color = activeMeta.color;
    } else {
      this.ui.glitchStatus.textContent = `MASH [F] OR [SHIFT] x3 -> ${selMeta.short}`;
      this.ui.glitchStatus.style.color = '#d7e5ff';
    }

    // Glitch flash overlay
    const flash = Math.max(this.desync.glitchBurst, this.desync.glitchCharge * 0.35);
    this.ui.glitchFlashOverlay.style.opacity = String((flash * 0.45).toFixed(2));
    this.ui.glitchFlashOverlay.style.background = `radial-gradient(circle, transparent 45%, ${barColor}55 100%)`;

    // Mode cards
    for (const card of this.ui.modeCards.children) {
      const id = card.dataset.mode;
      const avail = this.desync.isModeAvailable(id);
      card.classList.toggle('locked', !avail);
      card.classList.toggle('selected', id === this.desync.selectedMode);
      card.classList.toggle('active-desync', id === this.desync.activeMode);
    }

    // Boss HUD
    this.ui.bossHud.classList.toggle('hidden', !this.level.isBossStage);
    if (this.level.isBossStage) {
      const hpPct = Math.max(0, (this.boss.hp / this.boss.maxHp) * 100);
      this.ui.bossHpFill.style.width = `${hpPct}%`;
      this.ui.bossHpText.textContent = `${this.boss.hp} / ${this.boss.maxHp}`;

      this.ui.bossPhase.className = 'boss-phase';
      if (this.boss.stunTimer > 0) {
        this.ui.bossPhase.textContent = `STUNNED (${this.boss.stunTimer.toFixed(1)}s) // 2x CRIT`;
        this.ui.bossPhase.classList.add('stunned');
      } else if (this.boss.shielded) {
        this.ui.bossPhase.textContent = 'PHASE 2 // SHIELDED (STEP ON BOTH CONDUITS)';
        this.ui.bossPhase.classList.add('shielded');
      } else {
        this.ui.bossPhase.textContent = `PHASE ${this.boss.phase} // ACTIVE`;
      }

      this.ui.playerIntegrity.innerHTML = '';
      for (let i = 0; i < this.player.maxHp; i++) {
        const pip = document.createElement('span');
        pip.className = i < this.player.hp ? 'integrity-pip' : 'integrity-pip lost';
        this.ui.playerIntegrity.appendChild(pip);
      }
    }
  }
}
