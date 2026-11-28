export const TILE_W = 68;
export const TILE_H = 34;
export const ELEV_H = 28;

export const FIXED_DT = 1 / 60;
export const GRAVITY = 32;
export const PLAYER_SPEED = 4.4;
export const JUMP_VEL = 8.8;
export const PLAYER_RADIUS = 0.26;
export const STEP_UP_HEIGHT = 0.28;

export const DEMO_DURATION_SEC = 180; // 3-minute showcase timer

export const GLITCH_TAP_CHARGE = 0.36; // 3 rapid taps >= 1.0 triggers breach
export const GLITCH_DECAY_RATE = 0.22;

export function computeRubberBandVel(dist) {
  const clamped = Math.max(0.8, Math.min(4.0, dist));
  return {
    vHoriz: 4.0 + clamped * 3.0,
    vz: 8.5 + clamped * 1.3,
    strength: clamped,
  };
}

export const DESYNC_TYPES = [
  {
    id: 'temporal',
    key: '1',
    name: 'Temporal',
    short: 'TEMPORAL',
    color: '#00f0ff',
    glow: 'rgba(0, 240, 255, 0.45)',
    desc: 'Ghost lags 2.0s behind Client',
    ping: '2040ms',
    loss: '34%',
    tick: '60Hz',
  },
  {
    id: 'spatial',
    key: '2',
    name: 'Spatial',
    short: 'SPATIAL',
    color: '#ff2e97',
    glow: 'rgba(255, 46, 151, 0.45)',
    desc: 'Ghost projects 4.0 tiles ahead',
    ping: '92ms',
    loss: '48%',
    tick: '60Hz',
  },
  {
    id: 'rubberband',
    key: '3',
    name: 'Rubber Band',
    short: 'RUBBER BAND',
    color: '#ff8c00',
    glow: 'rgba(255, 140, 0, 0.45)',
    desc: 'Anchor Ghost; press R to slingshot launch',
    ping: '410ms',
    loss: '62%',
    tick: '30Hz',
  },
  {
    id: 'fixed',
    key: '4',
    name: 'Fixed Record',
    short: 'FIXED RECORD',
    color: '#39ff14',
    glow: 'rgba(57, 255, 20, 0.45)',
    desc: 'Ghost keeps repeating last recorded motion',
    ping: '999ms',
    loss: '81%',
    tick: 'FROZEN',
  },
  {
    id: 'duplicate',
    key: '5',
    name: 'Duplicate',
    short: 'DUPLICATE',
    color: '#b44cff',
    glow: 'rgba(180, 76, 255, 0.45)',
    desc: 'Dual server presence holds 2 plates & fires 2x',
    ping: '68ms',
    loss: '50%',
    tick: '120Hz',
  },
  {
    id: 'overload',
    key: '6',
    name: 'Overload',
    short: 'OVERLOAD',
    color: '#ffe600',
    glow: 'rgba(255, 230, 0, 0.45)',
    desc: 'Buffer flood grants Triple Jump (+2 mid-air)',
    ping: '188ms',
    loss: '74%',
    tick: '240Hz',
  },
  {
    id: 'underclock',
    key: '7',
    name: 'Underclock',
    short: 'UNDERCLOCK',
    color: '#4dffb8',
    glow: 'rgba(77, 255, 184, 0.45)',
    desc: '0.8s grid-snapped ticks phase through firewalls',
    ping: '800ms',
    loss: '42%',
    tick: '1.25Hz',
  },
  {
    id: 'invincibility',
    key: '8',
    name: 'Invincibility',
    short: 'HITBOX LAG',
    color: '#fff0a6',
    glow: 'rgba(255, 240, 166, 0.55)',
    desc: 'Hitbox lags 1.8s behind for combat i-frames',
    ping: '1800ms',
    loss: '91%',
    tick: '15Hz',
  },
];

export const DESYNC_BY_ID = Object.fromEntries(DESYNC_TYPES.map((t) => [t.id, t]));
