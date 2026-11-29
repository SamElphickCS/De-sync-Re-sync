// Player health. Boss attacks call damage() instead of killing outright; environmental hazards (spikes,
// level lasers, falling off) are still instant deaths via fail().
import { S } from './state.js';
import { on, emit } from './events.js';
import { fail } from './game.js';
import { isInvincible } from './desync.js';
import { tone } from './audio.js';

export const MAX_HP = 100;
const IFRAMES = 0.8;           // seconds of invulnerability after a hit, so one attack can't drain you in one pass
const STUN_DUR = 0.28;         // brief hit-stun on taking damage

S.hp = MAX_HP;
S.hurtUntil = -1;
S.stunUntil = -1;

on('levelStart', () => { S.hp = MAX_HP; S.hurtUntil = -1; S.stunUntil = -1; });

// Returns true if this hit killed the player (fail() was called and the level is restarting).
export function damage(amount, reason = 'HIT') {
  if (S.state !== 'play' || isInvincible() || S.simTime < S.hurtUntil) return false;
  S.hp = Math.max(0, S.hp - amount);
  S.hurtUntil = S.simTime + IFRAMES;
  S.stunUntil = S.simTime + STUN_DUR;
  S.vel.x *= 0.25;
  S.vel.z *= 0.25;
  S.glitch = Math.max(S.glitch, 0.6);
  S.shake = Math.max(S.shake, 0.35);
  tone(220, 70, 0.25, 'square', 0.09);
  emit('hurt', { amount, reason, hp: S.hp });
  if (S.hp <= 0) { fail(reason); return true; }
  return false;
}

export function heal(amount = MAX_HP) {
  if (S.state !== 'play') return;
  S.hp = Math.min(MAX_HP, S.hp + amount);
  tone(440, 880, 0.2, 'triangle', 0.08);
  emit('heal', { amount, hp: S.hp });
}
