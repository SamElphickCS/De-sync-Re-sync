export class ServerWarden {
  constructor() {
    this.reset();
  }

  reset() {
    this.x = 5.5;
    this.y = 3.5;
    this.z = 0.25;
    this.hp = 120;
    this.maxHp = 120;
    this.phase = 1;
    this.shielded = false;
    this.shieldTriggered = false;
    this.stunTimer = 0;
    this.hitFlash = 0;
    this.defeated = false;

    this.attackIndex = 0;
    this.cycleTimer = 1.6;
    this.hoverPhase = 0;

    // Active attacks
    this.shockwaves = []; // { x, y, radius, maxRadius, speed, hitPlayer }
    this.laser = null; // { angle, angularSpeed, timer, duration, hitCooldown }
    this.strikes = []; // { x, y, timer, maxTimer, radius, detonated }

    // Conduit combo window for breaking Phase 2 shield
    this.conduitTimers = { c1: 0, c2: 0 };
  }

  update(dt, player, desync, level, onDamagePlayer, onCallout, audio) {
    if (this.defeated) return;

    this.hoverPhase += dt * 2.4;
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4);

    // Phase 2 transition at <= 60 HP
    if (!this.shieldTriggered && this.hp <= 60) {
      this.shieldTriggered = true;
      this.phase = 2;
      this.shielded = true;
      onCallout(this.x, this.y, 1.8, 'PHASE 2 // FIREWALL SHIELD!', '#00f0ff');
      audio.gateUnlock();
    }

    // Check Shield Conduit Plates in Phase 2
    if (this.shielded) {
      const p1 = level.plates.find((p) => p.id === 'c1');
      const p2 = level.plates.find((p) => p.id === 'c2');
      if (p1 && p1.active) this.conduitTimers.c1 = 3.5;
      else this.conduitTimers.c1 = Math.max(0, this.conduitTimers.c1 - dt);

      if (p2 && p2.active) this.conduitTimers.c2 = 3.5;
      else this.conduitTimers.c2 = Math.max(0, this.conduitTimers.c2 - dt);

      if (this.conduitTimers.c1 > 0 && this.conduitTimers.c2 > 0) {
        this.shielded = false;
        this.stunTimer = 4.5;
        this.laser = null;
        onCallout(this.x, this.y, 2.0, 'SHIELD SHATTERED! 2x CRIT!', '#ffe600');
        audio.bossHit(true);
      }
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this._updateHazards(dt, player, desync, onDamagePlayer, onCallout, audio);
      return;
    }

    // Smooth hovering orbit near arena center
    const targetX = 5.5 + Math.cos(this.hoverPhase * 0.45) * 1.9;
    const targetY = 4.2 + Math.sin(this.hoverPhase * 0.65) * 1.5;
    this.x += (targetX - this.x) * dt * 1.8;
    this.y += (targetY - this.y) * dt * 1.8;

    // Attack cycle
    this.cycleTimer -= dt;
    if (this.cycleTimer <= 0) {
      this._spawnNextAttack(player);
      this.cycleTimer = this.phase === 2 ? 2.8 : 3.4;
    }

    this._updateHazards(dt, player, desync, onDamagePlayer, onCallout, audio);
  }

  _spawnNextAttack(player) {
    const kind = this.attackIndex % 3;
    this.attackIndex += 1;

    if (kind === 0) {
      // 1. Firewall Shockwave Ring
      this.shockwaves.push({
        x: this.x,
        y: this.y,
        radius: 0.5,
        maxRadius: 9.0,
        speed: this.phase === 2 ? 4.3 : 3.6,
        hitPlayer: false,
      });
    } else if (kind === 1) {
      // 2. Rotating Admin Laser
      const startAngle = Math.atan2(player.y - this.y, player.x - this.x) - 0.85;
      this.laser = {
        angle: startAngle,
        angularSpeed: this.phase === 2 ? 1.45 : 1.1,
        timer: 0,
        duration: 2.3,
        hitCooldown: 0,
      };
    } else {
      // 3. Targeted Packet Strike (telegraphed)
      this.strikes.push({
        x: player.x,
        y: player.y,
        timer: 1.25,
        maxTimer: 1.25,
        radius: 1.35,
      });
    }
  }

  _updateHazards(dt, player, desync, onDamagePlayer, onCallout, audio) {
    // 1. Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += sw.speed * dt;
      const dist = Math.hypot(player.x - sw.x, player.y - sw.y);
      if (!sw.hitPlayer && Math.abs(dist - sw.radius) < 0.42 && player.z < 0.75) {
        sw.hitPlayer = true;
        this._tryHitPlayer(player, desync, onDamagePlayer, onCallout, audio);
      }
      if (sw.radius >= sw.maxRadius) {
        this.shockwaves.splice(i, 1);
      }
    }

    // 2. Rotating Laser
    if (this.laser) {
      this.laser.timer += dt;
      this.laser.angle += this.laser.angularSpeed * dt;
      if (this.laser.hitCooldown > 0) this.laser.hitCooldown -= dt;

      if (this.laser.timer > 0.35 && !desync.canPhaseFirewalls() && player.z < 1.1) {
        const lx = Math.cos(this.laser.angle);
        const ly = Math.sin(this.laser.angle);
        const px = player.x - this.x;
        const py = player.y - this.y;
        const proj = px * lx + py * ly;
        if (proj > 0.4 && proj < 11) {
          const perp = Math.abs(px * -ly + py * lx);
          if (perp < 0.38 && this.laser.hitCooldown <= 0) {
            this.laser.hitCooldown = 0.7;
            this._tryHitPlayer(player, desync, onDamagePlayer, onCallout, audio);
          }
        }
      }

      if (this.laser && this.laser.timer >= this.laser.duration) {
        this.laser = null;
      }
    }

    // 3. Packet Strikes
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const st = this.strikes[i];
      st.timer -= dt;
      if (st.timer <= 0) {
        const dist = Math.hypot(player.x - st.x, player.y - st.y);
        if (dist <= st.radius && player.z < 1.2) {
          this._tryHitPlayer(player, desync, onDamagePlayer, onCallout, audio);
        }
        onCallout(st.x, st.y, 0.7, 'PACKET IMPACT!', '#ff3b6b');
        this.strikes.splice(i, 1);
      }
    }
  }

  _tryHitPlayer(player, desync, onDamagePlayer, onCallout, audio) {
    if (desync.isInvincible()) {
      audio.dodge();
      onCallout(player.x, player.y, player.z + 1.2, 'DODGED [LAG]', '#fff0a6');
      return;
    }
    onDamagePlayer(1);
  }

  takeDamage(amount, sourceLabel, onCallout, audio) {
    if (this.defeated) return 0;

    if (this.shielded) {
      audio.switchClick(false);
      onCallout(this.x, this.y, 1.7, 'SHIELDED! STEP ON BOTH CONDUITS', '#00f0ff');
      return 0;
    }

    const mult = this.stunTimer > 0 ? 2 : 1;
    const dmg = amount * mult;
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlash = 1.0;
    audio.bossHit(mult > 1 || dmg >= 24);
    onCallout(
      this.x,
      this.y,
      1.6,
      `${sourceLabel ? sourceLabel + ' ' : ''}-${dmg}`,
      mult > 1 ? '#ffe600' : '#ff6b8b'
    );

    if (this.hp <= 0) {
      this.defeated = true;
      this.shockwaves = [];
      this.laser = null;
      this.strikes = [];
    }
    return dmg;
  }
}
