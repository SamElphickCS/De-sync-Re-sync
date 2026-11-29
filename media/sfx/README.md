# Sound effects

All files here are **CC0 / public domain** (no attribution required; credited anyway in `../CREDITS.md`).
They're grouped by purpose in `manifest.json`; play them with `js/sfx.js`:

```js
import { play, loop } from './sfx.js';
play('step.snow', { vol: 0.4 });
```

| Group | What it sounds like | Source pack |
| --- | --- | --- |
| step.grass | soft footsteps on dirt/grass (10) | Kenney RPG Audio |
| step.sand | footsteps on sand (6) | Fantozzi footsteps |
| step.stone | footsteps on stone/hard floor (6) | Fantozzi footsteps |
| step.snow | crunchy footsteps in snow (6, FLAC) | Corsica_S snow steps |
| cloth | cloth rustle / body movement whoosh (4) | Kenney RPG Audio |
| impact.soft / impact.heavy | generic thuds, light and heavy (4 + 4) | 75 CC0 breaking/falling/hit SFX |
| impact.metal | sci-fi metal clang (5) | Kenney Sci-Fi Sounds |
| impact.metalDebris / impact.wood | metal / wood hits (4 / 3) | 75 CC0 breaking/falling/hit SFX |
| break.wood / break.glass | breaking (2 / 2) | 75 CC0 breaking/falling/hit SFX |
| explosion / explosion.low | crunchy explosions / deep booms (5 / 2) | Kenney Sci-Fi Sounds |
| forcefield | humming energy field burst (5) | Kenney Sci-Fi Sounds |
| laser.small / laser.large / laser.retro | laser shots (5 / 3 / 3) | Kenney Sci-Fi Sounds |
| door.scifiOpen / door.scifiClose | sci-fi sliding doors (3 / 3) | Kenney Sci-Fi Sounds |
| door.woodOpen / door.woodClose / creak | wooden doors and creaks (2 / 2 / 3) | Kenney RPG Audio |
| metal.click | metal click / latch (2) | Kenney RPG Audio |
| computer | 5 s computer noise bed, loopable (2) | Kenney Sci-Fi Sounds |
| engine.hum / engine.low | 5 s engine hums, loopable (1 / 1) | Kenney Sci-Fi Sounds |
| thruster / slime | thruster fire (2) / squelch (1) | Kenney Sci-Fi Sounds |
| phase.jump | sci-fi "phase" jump blips (5) | Kenney Digital Audio |
| phaser.up / phaser.down | rising / falling phaser sweeps (3 / 3) | Kenney Digital Audio |
| powerup | power-up jingles (4) | Kenney Digital Audio |
| zap / zap.up / zap.down | electric zaps (3 / 1 / 1) | Kenney Digital Audio |
| tone.up / tone.down / tone.two / tone.three | short synth tones (1 / 2 / 2 / 2) | Kenney Digital Audio |
| pep | short peppy blips (3) | Kenney Digital Audio |
| ui.* | click, select, confirm, error, glitch, open, close, maximize, minimize, switch, toggle, tick, back, drop, scratch, bong, question, pluck | Kenney Interface Sounds |
| book.open / book.close / book.flip | paper / book sounds (1 / 1 / 2) | Kenney RPG Audio |
| knife.draw / chop | blade draw (2) / chop (1) | Kenney RPG Audio |
| amb.wind | 6 s wind loop | "Wind woosh loop" (OpenGameArt, CC0) |
