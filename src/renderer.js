import { DESYNC_BY_ID, ELEV_H, TILE_H, TILE_W } from './config.js';

export class IsometricRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    this.camWorldX = 5;
    this.camWorldY = 3;
    this.zoom = 1.0;
    this.shake = 0;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  updateCamera(dt, player, desync, level) {
    const viewScale = Math.max(0.72, Math.min(1.06, this.width / 1080));
    let targetX = player.x;
    let targetY = player.y;
    let targetZoom = 1.04 * viewScale;

    if (desync.activeMode) {
      targetX = (player.x * 0.65 + desync.ghost.x * 0.35);
      targetY = (player.y * 0.65 + desync.ghost.y * 0.35);
      const sep = Math.hypot(player.x - desync.ghost.x, player.y - desync.ghost.y);
      if (sep > 4.2) {
        targetZoom = Math.max(0.68, (1.04 - (sep - 4.2) * 0.045) * viewScale);
      }
    } else if (level.isBossStage) {
      targetX = player.x * 0.55 + 5.5 * 0.45;
      targetY = player.y * 0.55 + 5.5 * 0.45;
      targetZoom = 0.88 * viewScale;
    }

    const smooth = 1 - Math.exp(-dt * 6.5);
    this.camWorldX += (targetX - this.camWorldX) * smooth;
    this.camWorldY += (targetY - this.camWorldY) * smooth;
    this.zoom += (targetZoom - this.zoom) * smooth;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3.8);
    }
  }

  snapCamera(x, y) {
    this.camWorldX = x;
    this.camWorldY = y;
  }

  addShake(amount) {
    this.shake = Math.min(1.0, this.shake + amount);
  }

  worldToScreen(wx, wy, wz = 0) {
    const dx = wx - this.camWorldX;
    const dy = wy - this.camWorldY;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * 12 * this.shake : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    return {
      x: this.width * 0.5 + (dx - dy) * (TILE_W * 0.5) * this.zoom + shakeX,
      y:
        this.height * 0.5 +
        (dx + dy) * (TILE_H * 0.5) * this.zoom -
        wz * ELEV_H * this.zoom +
        shakeY,
    };
  }

  screenToWorld(sx, sy, wz = 0) {
    const cx = (sx - this.width * 0.5) / (TILE_W * 0.5 * this.zoom);
    const cy = (sy - this.height * 0.5 + wz * ELEV_H * this.zoom) / (TILE_H * 0.5 * this.zoom);
    return {
      x: this.camWorldX + (cx + cy) * 0.5,
      y: this.camWorldY + (cy - cx) * 0.5,
    };
  }

  render(state) {
    const { level, player, desync, boss, projectiles, particles, callouts, time } = state;
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Background cyber void grid
    this._drawBackground(ctx, time, desync);

    // Collect depth-sorted drawables
    const drawList = [];

    // 1. Tiles + Bridges + Gates + Firewalls
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.tiles[y][x];
        if (!tile) continue;
        const gate = level.getGateAtTile(x, y);
        drawList.push({
          depth: x + y,
          draw: () => this._drawTile(ctx, x, y, tile, gate, time, desync),
        });
      }
    }

    // 2. Conduit traces & Pressure Plates
    for (const plate of level.plates) {
      if (plate.targetGate) {
        const gate = level.gates.find((g) => g.id === plate.targetGate);
        if (gate && gate.tiles.length > 0) {
          const t = gate.tiles[Math.floor(gate.tiles.length / 2)];
          this._drawConduitLine(ctx, plate.x, plate.y, plate.z || 0, t.x, t.y, 0, plate.active, plate.color, time);
        }
      }
      drawList.push({
        depth: plate.x + plate.y + 0.05,
        draw: () => this._drawPlate(ctx, plate, boss, time),
      });
    }

    // 3. Exit Portal
    if (level.exit && level.exitOpen) {
      drawList.push({
        depth: level.exit.x + level.exit.y + 0.1,
        draw: () => this._drawExitPortal(ctx, level.exit, time),
      });
    }

    // 4. Sweeping / Beam Lasers (Stage 5)
    for (const laser of level.lasers) {
      drawList.push({
        depth: laser.x + (laser.yMin + laser.yMax) * 0.5 + 0.3,
        draw: () => this._drawStageLaser(ctx, laser, time, desync),
      });
    }

    // 5. Boss floor telegraphs (shockwaves, targeted strikes, rotating laser)
    if (boss && !boss.defeated) {
      this._drawBossTelegraphs(ctx, boss, time);
    }

    // 6. Spatial preview reticle (while synced in spatial mode)
    if (!desync.activeMode && desync.selectedMode === 'spatial') {
      const prev = desync.getSpatialPreview(player);
      drawList.push({
        depth: prev.x + prev.y + 0.15,
        draw: () => this._drawSpatialPreview(ctx, player, prev, level, time),
      });
    }

    // 7. Rubber-band trajectory arc (collected so we draw it above floor tiles)
    const rubberTraj =
      desync.activeMode === 'rubberband'
        ? desync.computeRubberBandTrajectory(player, level)
        : null;

    // 8. Overload echo trail
    if (desync.activeMode === 'overload' && desync.overloadTrail.length > 0) {
      for (let i = 0; i < desync.overloadTrail.length; i += 3) {
        const pt = desync.overloadTrail[i];
        const alpha = ((i + 1) / desync.overloadTrail.length) * 0.45;
        drawList.push({
          depth: pt.x + pt.y + 0.18,
          draw: () => this._drawEchoAvatar(ctx, pt.x, pt.y, pt.z, '#ffe600', alpha),
        });
      }
    }

    // 9. Server Ghost (when desynced)
    if (desync.activeMode) {
      const meta = DESYNC_BY_ID[desync.activeMode];
      const overlapping =
        Math.hypot(player.x - desync.ghost.x, player.y - desync.ghost.y) < 0.75;
      drawList.push({
        depth: desync.ghost.x + desync.ghost.y + 0.25,
        draw: () => this._drawGhost(ctx, desync, meta, time, overlapping),
      });
    }

    // 10. Client Player
    drawList.push({
      depth: player.x + player.y + 0.28,
      draw: () => this._drawPlayer(ctx, player, desync, time),
    });

    // 11. Boss Entity
    if (boss && !boss.defeated) {
      drawList.push({
        depth: boss.x + boss.y + 0.32,
        draw: () => this._drawBoss(ctx, boss, time),
      });
    }

    // 12. Projectiles
    for (const p of projectiles) {
      drawList.push({
        depth: p.x + p.y + 0.35,
        draw: () => this._drawProjectile(ctx, p),
      });
    }

    drawList.sort((a, b) => a.depth - b.depth);
    for (const item of drawList) {
      item.draw();
    }

    // Tether line & Rubber-Band Trajectory Arc (drawn above floor/entities for clarity)
    if (desync.activeMode && desync.activeMode !== 'overload') {
      this._drawTether(ctx, player, desync, time);
    }
    if (rubberTraj && rubberTraj.valid) {
      this._drawRubberBandArc(ctx, player, desync.ghost, rubberTraj, time);
    }

    // Particles
    this._drawParticles(ctx, particles);

    // World Callouts
    this._drawCallouts(ctx, callouts);

    // Glitch screen-tear / chromatic slices
    const glitchIntensity = Math.max(desync.glitchBurst, desync.glitchCharge * 0.55);
    if (glitchIntensity > 0.08) {
      this._drawGlitchSlices(ctx, glitchIntensity);
    }

    ctx.restore();
  }

  _drawBackground(ctx, time, desync) {
    const grad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.45,
      40,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.75
    );
    const modeColor = desync.activeMode ? DESYNC_BY_ID[desync.activeMode].color : '#00f0ff';
    grad.addColorStop(0, '#10182a');
    grad.addColorStop(1, '#06080e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle drifting horizon grid
    ctx.strokeStyle = desync.activeMode
      ? `${modeColor}14`
      : 'rgba(65, 115, 195, 0.07)';
    ctx.lineWidth = 1;
    const step = 48;
    const offset = (time * 12) % step;
    ctx.beginPath();
    for (let x = -this.height; x < this.width + this.height; x += step) {
      ctx.moveTo(x + offset, 0);
      ctx.lineTo(x + offset - this.height * 0.5, this.height);
    }
    ctx.stroke();
  }

  _tileCorners(cx, cy, cz, scale = 0.5) {
    const pN = this.worldToScreen(cx - scale, cy - scale, cz);
    const pE = this.worldToScreen(cx + scale, cy - scale, cz);
    const pS = this.worldToScreen(cx + scale, cy + scale, cz);
    const pW = this.worldToScreen(cx - scale, cy + scale, cz);
    return [pN, pE, pS, pW];
  }

  _drawIsoPrism(ctx, cx, cy, baseZ, topZ, topFill, leftFill, rightFill, stroke = null, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const top = this._tileCorners(cx, cy, topZ, 0.5);
    const bot = this._tileCorners(cx, cy, baseZ, 0.5);

    // Left visible face (W -> S)
    ctx.beginPath();
    ctx.moveTo(top[3].x, top[3].y);
    ctx.lineTo(top[2].x, top[2].y);
    ctx.lineTo(bot[2].x, bot[2].y);
    ctx.lineTo(bot[3].x, bot[3].y);
    ctx.closePath();
    ctx.fillStyle = leftFill;
    ctx.fill();

    // Right visible face (S -> E)
    ctx.beginPath();
    ctx.moveTo(top[2].x, top[2].y);
    ctx.lineTo(top[1].x, top[1].y);
    ctx.lineTo(bot[1].x, bot[1].y);
    ctx.lineTo(bot[2].x, bot[2].y);
    ctx.closePath();
    ctx.fillStyle = rightFill;
    ctx.fill();

    // Top face
    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    ctx.lineTo(top[1].x, top[1].y);
    ctx.lineTo(top[2].x, top[2].y);
    ctx.lineTo(top[3].x, top[3].y);
    ctx.closePath();
    ctx.fillStyle = topFill;
    ctx.fill();

    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTile(ctx, x, y, tile, gate, time, desync) {
    if (gate && gate.kind === 'bridge') {
      if (!gate.open) {
        // Draw holographic dashed outline over void
        const c = this._tileCorners(x, y, tile.h, 0.44);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255, 46, 151, 0.4)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(c[0].x, c[0].y);
        ctx.lineTo(c[1].x, c[1].y);
        ctx.lineTo(c[2].x, c[2].y);
        ctx.lineTo(c[3].x, c[3].y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        return;
      }
      // Active bridge tile
      this._drawIsoPrism(
        ctx,
        x,
        y,
        tile.h - 0.25,
        tile.h,
        'rgba(0, 240, 255, 0.28)',
        'rgba(0, 170, 210, 0.35)',
        'rgba(0, 120, 165, 0.35)',
        '#00f0ff'
      );
      return;
    }

    if (tile.type === 'wall') {
      this._drawIsoPrism(
        ctx,
        x,
        y,
        -0.35,
        tile.h,
        '#24314f',
        '#172038',
        '#11182b',
        'rgba(120, 165, 240, 0.35)'
      );
      return;
    }

    // Standard floor / elevated platform
    const isHigh = tile.h > 0.1;
    const baseDepth = -0.45;
    const topFill = isHigh ? '#1d2b49' : '#141e33';
    const leftFill = isHigh ? '#121c33' : '#0d1424';
    const rightFill = isHigh ? '#0d1527' : '#090e1a';
    const stroke = isHigh ? 'rgba(0, 240, 255, 0.34)' : 'rgba(95, 138, 210, 0.22)';

    this._drawIsoPrism(ctx, x, y, baseDepth, tile.h, topFill, leftFill, rightFill, stroke);

    // Subtle inner tile circuit dot on elevated tiles
    if (isHigh) {
      const center = this.worldToScreen(x, y, tile.h);
      ctx.fillStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(center.x, center.y, 2 * this.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // Firewall tile barrier
    if (tile.type === 'firewall') {
      const phaseAlpha = desync.canPhaseFirewalls() ? 0.22 : 0.72;
      const flicker = 0.85 + Math.sin(time * 14 + x * 2 + y) * 0.15;
      this._drawIsoPrism(
        ctx,
        x,
        y,
        tile.h,
        tile.h + 1.15,
        `rgba(255, 59, 107, ${phaseAlpha * flicker})`,
        `rgba(220, 30, 80, ${phaseAlpha * 0.85})`,
        `rgba(160, 20, 60, ${phaseAlpha * 0.85})`,
        desync.canPhaseFirewalls() ? '#4dffb8' : '#ff6b8b',
        1
      );
    }

    // Barrier gate
    if (gate && gate.kind === 'barrier') {
      if (!gate.open) {
        const pulse = 0.75 + Math.sin(time * 6 + y) * 0.2;
        this._drawIsoPrism(
          ctx,
          x,
          y,
          tile.h,
          tile.h + 1.2,
          `rgba(255, 70, 110, ${0.42 * pulse})`,
          `rgba(220, 40, 90, ${0.55 * pulse})`,
          `rgba(170, 25, 70, ${0.55 * pulse})`,
          '#ff4d7d'
        );
      } else {
        // Open barrier recessed pad
        const c = this._tileCorners(x, y, tile.h + 0.02, 0.35);
        ctx.strokeStyle = 'rgba(77, 255, 184, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(c[0].x, c[0].y);
        ctx.lineTo(c[1].x, c[1].y);
        ctx.lineTo(c[2].x, c[2].y);
        ctx.lineTo(c[3].x, c[3].y);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  _drawConduitLine(ctx, x1, y1, z1, x2, y2, z2, active, color, time) {
    const a = this.worldToScreen(x1, y1, z1 + 0.03);
    const b = this.worldToScreen(x2, y2, z2 + 0.03);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = active ? color : 'rgba(120, 145, 190, 0.28)';
    ctx.lineWidth = active ? 2.4 : 1.3;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = active ? -time * 36 : 0;
    ctx.stroke();
    ctx.restore();
  }

  _drawPlate(ctx, plate, boss, time) {
    const z = plate.z || 0;
    const isConduit = plate.id === 'c1' || plate.id === 'c2';
    const conduitLit = isConduit && boss && boss.shielded;
    const active = plate.active;
    const col = active ? '#4dffb8' : plate.color || '#00f0ff';

    const corners = this._tileCorners(plate.x, plate.y, z + 0.03, 0.36);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();

    ctx.fillStyle = active
      ? 'rgba(77, 255, 184, 0.45)'
      : conduitLit
        ? `rgba(0, 240, 255, ${0.22 + Math.sin(time * 8) * 0.14})`
        : 'rgba(15, 25, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = active || conduitLit ? 2.4 : 1.5;
    ctx.stroke();

    const p = this.worldToScreen(plate.x, plate.y, z + 0.06);
    ctx.fillStyle = col;
    ctx.font = `700 ${Math.round(9 * this.zoom)}px monospace`;
    ctx.textAlign = 'center';
    const label = plate.kind === 'toggle' ? 'TOGGLE' : isConduit ? 'CONDUIT' : 'HOLD';
    ctx.fillText(label, p.x, p.y - 10 * this.zoom);
    ctx.restore();
  }

  _drawExitPortal(ctx, exit, time) {
    const p = this.worldToScreen(exit.x, exit.y, exit.z);
    ctx.save();
    const r = 18 * this.zoom;
    const pulse = 1 + Math.sin(time * 5) * 0.12;

    // Ground glow
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.25 * pulse, r * 0.62 * pulse, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(77, 255, 184, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#4dffb8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Vertical portal beam
    const beamH = 44 * this.zoom;
    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y - beamH);
    grad.addColorStop(0, 'rgba(77, 255, 184, 0.6)');
    grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - r * 0.6, p.y - beamH, r * 1.2, beamH);

    ctx.fillStyle = '#eafff5';
    ctx.font = `800 ${Math.round(10 * this.zoom)}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT // UPLINK', p.x, p.y - beamH - 6);
    ctx.restore();
  }

  _drawStageLaser(ctx, laser, time, desync) {
    const phaseable = desync.canPhaseFirewalls();
    const a = this.worldToScreen(laser.x, laser.yMin - 0.4, laser.h + 0.5);
    const b = this.worldToScreen(laser.x, laser.yMax + 0.4, laser.h + 0.5);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = phaseable
      ? 'rgba(77, 255, 184, 0.35)'
      : `rgba(255, 59, 107, ${0.7 + Math.sin(time * 22) * 0.25})`;
    ctx.lineWidth = phaseable ? 3 : 6;
    if (phaseable) ctx.setLineDash([6, 6]);
    ctx.stroke();

    // Laser emitter nodes
    for (const end of [a, b]) {
      ctx.fillStyle = phaseable ? '#4dffb8' : '#ff3b6b';
      ctx.beginPath();
      ctx.arc(end.x, end.y, 5 * this.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawSpatialPreview(ctx, player, prev, level, time) {
    const from = this.worldToScreen(player.x, player.y, player.z + 0.3);
    const ground = level.getSurfaceHeightAt(prev.x, prev.y, false);
    const to = this.worldToScreen(prev.x, prev.y, ground !== null ? ground : 0);

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -time * 24;
    ctx.strokeStyle = 'rgba(255, 46, 151, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();

    // Target diamond reticle
    const valid = ground !== null;
    ctx.setLineDash([]);
    ctx.strokeStyle = valid ? '#ff2e97' : 'rgba(255, 59, 107, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(to.x, to.y, 16 * this.zoom, 8 * this.zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = valid ? 'rgba(255, 46, 151, 0.2)' : 'rgba(255, 59, 107, 0.1)';
    ctx.fill();
    ctx.restore();
  }

  _drawRubberBandArc(ctx, player, ghost, traj, time) {
    ctx.save();
    for (let i = 0; i < traj.points.length; i++) {
      const pt = traj.points[i];
      const s = this.worldToScreen(pt.x, pt.y, pt.z);
      const fade = 1 - i / traj.points.length;
      ctx.fillStyle = `rgba(255, 140, 0, ${0.45 + fade * 0.5})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (2.8 + fade * 1.6) * this.zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    if (traj.landing) {
      const l = this.worldToScreen(traj.landing.x, traj.landing.y, traj.landing.z);
      const pulse = 1 + Math.sin(time * 10) * 0.12;
      ctx.strokeStyle = traj.landing.onVoid ? '#ff3b6b' : '#ff8c00';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, 18 * this.zoom * pulse, 9 * this.zoom * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = traj.landing.onVoid ? '#ff3b6b' : '#ffb84d';
      ctx.font = `800 ${Math.round(10 * this.zoom)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(traj.landing.onVoid ? 'VOID!' : 'LAUNCH [R]', l.x, l.y - 12 * this.zoom);
    }
    ctx.restore();
  }

  _drawTether(ctx, player, desync, time) {
    const meta = DESYNC_BY_ID[desync.activeMode];
    const a = this.worldToScreen(player.x, player.y, player.z + 0.45);
    const b = this.worldToScreen(desync.ghost.x, desync.ghost.y, desync.ghost.z + 0.45);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = desync.activeMode === 'rubberband' ? 3.2 : 1.8;
    ctx.globalAlpha = 0.72;
    if (desync.activeMode !== 'rubberband') {
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -time * 42;
    }
    ctx.stroke();

    // Travelling data packet dot along tether
    const t = (time * 1.4) % 1;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3 * this.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawCharacterBody(ctx, sx, sy, shadowSy, color, isGhost, label, time, zoom, extra = {}) {
    ctx.save();

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(sx, shadowSy, 13 * zoom, 6.5 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jitter for ghost
    const jx = isGhost ? (Math.sin(time * 45) * 1.5) : 0;
    const jy = isGhost ? (Math.cos(time * 38) * 1.0) : 0;
    const bx = sx + jx;
    const by = sy + jy;

    const w = 13 * zoom;
    const h = 24 * zoom;

    if (isGhost) {
      ctx.globalAlpha = 0.78;
    }

    // Torso diamond / cyber avatar
    ctx.beginPath();
    ctx.moveTo(bx, by - h - 7 * zoom); // top head
    ctx.lineTo(bx + w, by - h * 0.55);
    ctx.lineTo(bx + w * 0.65, by);
    ctx.lineTo(bx - w * 0.65, by);
    ctx.lineTo(bx - w, by - h * 0.55);
    ctx.closePath();

    if (isGhost) {
      ctx.fillStyle = `${color}38`;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Ghost scanlines
      ctx.beginPath();
      for (let ly = by - h; ly < by; ly += 4 * zoom) {
        ctx.moveTo(bx - w * 0.7, ly);
        ctx.lineTo(bx + w * 0.7, ly);
      }
      ctx.strokeStyle = `${color}77`;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      const grad = ctx.createLinearGradient(bx, by - h - 7 * zoom, bx, by);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, color);
      grad.addColorStop(1, '#1a2b55');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Visor slit
      ctx.fillStyle = '#070b14';
      ctx.fillRect(bx - 5 * zoom, by - h * 0.85, 10 * zoom, 3 * zoom);
    }

    if (extra.invincible) {
      ctx.strokeStyle = '#fff0a6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(bx, by - h * 0.5, 19 * zoom, 22 * zoom, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (label) {
      ctx.globalAlpha = 1;
      ctx.font = `800 ${Math.round(9.5 * zoom)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.fillText(label, bx, by - h - 14 * zoom);
    }

    ctx.restore();
  }

  _drawEchoAvatar(ctx, wx, wy, wz, color, alpha) {
    const p = this.worldToScreen(wx, wy, wz);
    ctx.save();
    ctx.globalAlpha = alpha;
    const w = 11 * this.zoom;
    const h = 21 * this.zoom;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x + w, p.y - h * 0.5);
    ctx.lineTo(p.x, p.y);
    ctx.lineTo(p.x - w, p.y - h * 0.5);
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  _drawPlayer(ctx, player, desync, time) {
    const pos = this.worldToScreen(player.x, player.y, player.z);
    const groundZ = player.groundZ ?? 0;
    const sh = this.worldToScreen(player.x, player.y, groundZ);

    const activeMeta = desync.activeMode ? DESYNC_BY_ID[desync.activeMode] : null;
    const bodyColor = player.hurtFlash > 0 ? '#ff3b6b' : activeMeta ? activeMeta.color : '#38bdf8';

    // Underclock radial tick ring + grid snap crosshair
    if (desync.activeMode === 'underclock') {
      const snapX = Math.round(player.x);
      const snapY = Math.round(player.y);
      const snapP = this.worldToScreen(snapX, snapY, player.z + 0.04);
      ctx.save();
      ctx.strokeStyle = '#4dffb8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(snapP.x, snapP.y, 14 * this.zoom, 7 * this.zoom, 0, 0, Math.PI * 2);
      ctx.stroke();

      const frac = desync.underclockTimer / desync.underclockInterval;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y - 36 * this.zoom, 9 * this.zoom, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.strokeStyle = '#4dffb8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }

    this._drawCharacterBody(
      ctx,
      pos.x,
      pos.y,
      sh.y,
      bodyColor,
      false,
      'CLIENT',
      time,
      this.zoom,
      { invincible: desync.isInvincible() }
    );
  }

  _drawGhost(ctx, desync, meta, time, overlapping = false) {
    const g = desync.ghost;
    const pos = this.worldToScreen(g.x, g.y, g.z);
    const sh = this.worldToScreen(g.x, g.y, g.z);
    this._drawCharacterBody(
      ctx,
      pos.x,
      pos.y,
      sh.y,
      meta.color,
      true,
      overlapping ? '' : `GHOST [${meta.short}]`,
      time,
      this.zoom
    );
    if (overlapping) {
      ctx.save();
      ctx.font = `800 ${Math.round(9.5 * this.zoom)}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = meta.color;
      ctx.fillText(`GHOST [${meta.short}]`, pos.x, pos.y - 52 * this.zoom);
      ctx.restore();
    }
  }

  _drawBossTelegraphs(ctx, boss, time) {
    ctx.save();
    // 1. Shockwaves
    for (const sw of boss.shockwaves) {
      const c = this.worldToScreen(sw.x, sw.y, 0.05);
      ctx.beginPath();
      ctx.ellipse(
        c.x,
        c.y,
        sw.radius * (TILE_W * 0.5) * this.zoom,
        sw.radius * (TILE_H * 0.5) * this.zoom,
        0,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = '#ff3b6b';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // 2. Targeted Packet Strikes
    for (const st of boss.strikes) {
      const c = this.worldToScreen(st.x, st.y, 0.05);
      const frac = 1 - st.timer / st.maxTimer;
      const rx = st.radius * (TILE_W * 0.5) * this.zoom;
      const ry = st.radius * (TILE_H * 0.5) * this.zoom;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 59, 107, ${0.14 + frac * 0.35})`;
      ctx.fill();
      ctx.strokeStyle = '#ff3b6b';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(c.x, c.y, rx * frac, ry * frac, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 3. Rotating Laser
    if (boss.laser) {
      const origin = this.worldToScreen(boss.x, boss.y, 0.45);
      const endX = boss.x + Math.cos(boss.laser.angle) * 11;
      const endY = boss.y + Math.sin(boss.laser.angle) * 11;
      const tip = this.worldToScreen(endX, endY, 0.45);
      const active = boss.laser.timer > 0.35;
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = active
        ? `rgba(255, 46, 151, ${0.8 + Math.sin(time * 24) * 0.2})`
        : 'rgba(255, 230, 0, 0.5)';
      ctx.lineWidth = active ? 6 : 2;
      if (!active) ctx.setLineDash([6, 6]);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBoss(ctx, boss, time) {
    const hoverZ = boss.z + Math.sin(boss.hoverPhase) * 0.16;
    const pos = this.worldToScreen(boss.x, boss.y, hoverZ);
    const sh = this.worldToScreen(boss.x, boss.y, 0);

    ctx.save();
    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(sh.x, sh.y, 28 * this.zoom, 14 * this.zoom, 0, 0, Math.PI * 2);
    ctx.fill();

    const r = 28 * this.zoom;
    const cx = pos.x;
    const cy = pos.y - 26 * this.zoom;

    // Rotating core octahedron
    const col = boss.hitFlash > 0 ? '#ffffff' : boss.stunTimer > 0 ? '#ffe600' : '#ff2e63';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + time * 0.9;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r * 0.88;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = boss.hitFlash > 0 ? '#ffffff' : 'rgba(255, 46, 99, 0.28)';
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner core eye
    ctx.beginPath();
    ctx.arc(cx, cy, 10 * this.zoom, 0, Math.PI * 2);
    ctx.fillStyle = boss.stunTimer > 0 ? '#ffe600' : '#ff6b8b';
    ctx.fill();

    // Phase 2 Shield dome
    if (boss.shielded) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -time * 30;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 240, 255, 0.12)';
      ctx.fill();
    }

    ctx.fillStyle = boss.stunTimer > 0 ? '#ffe600' : '#ff8ca8';
    ctx.font = `800 ${Math.round(10 * this.zoom)}px monospace`;
    ctx.textAlign = 'center';
    const tag = boss.stunTimer > 0 ? 'STUNNED [2x DMG]' : boss.shielded ? 'SHIELDED' : 'WARDEN.EXE';
    ctx.fillText(tag, cx, cy - r - 12 * this.zoom);
    ctx.restore();
  }

  _drawProjectile(ctx, p) {
    const pos = this.worldToScreen(p.x, p.y, p.z);
    ctx.save();
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 5.5 * this.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    ctx.save();
    for (const pt of particles) {
      const s = this.worldToScreen(pt.x, pt.y, pt.z);
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(s.x - pt.size * 0.5, s.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.restore();
  }

  _drawCallouts(ctx, callouts) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const c of callouts) {
      const s = this.worldToScreen(c.x, c.y, c.z);
      ctx.globalAlpha = Math.min(1, c.life * 1.6);
      ctx.font = `800 12px monospace`;
      ctx.fillStyle = '#050810';
      ctx.fillText(c.text, s.x + 1, s.y + 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, s.x, s.y);
    }
    ctx.restore();
  }

  _drawGlitchSlices(ctx, intensity) {
    ctx.save();
    const count = Math.floor(3 + intensity * 7);
    for (let i = 0; i < count; i++) {
      const y = Math.random() * this.height;
      const h = 3 + Math.random() * 14 * intensity;
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(0, 240, 255, ${0.14 * intensity})`
          : `rgba(255, 46, 151, ${0.14 * intensity})`;
      ctx.fillRect(0, y, this.width, h);
    }
    ctx.restore();
  }
}
