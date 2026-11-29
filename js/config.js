// Tuning constants. Units: metres and seconds.
export const WALK = 6, SPRINT = 10, JUMP_V = 7.2, GRAVITY = 20;   // jump height ≈ 1.3m
export const HALF_W = 0.3, HEIGHT = 1.8;                           // player AABB
export const STEP = 1 / 120;                                       // fixed physics step
export const UNDERCLOCK_STEP = 1 / 4;                              // ability 3: your body's physics runs at 4 Hz
export const SNAP_COOLDOWN = 0.2;
export const SNAP_COST = 0.3, DESYNC_DECAY = 0.08;                 // desync meter: +30% per snap, -8%/s
export const CORRUPT_LINGER = 0.75;                                // echo stays corrupted this long after a laser

export const GAME_TITLE = 'DE-SYNC RE-SYNC';                       // shown as the animated logo on the menu
