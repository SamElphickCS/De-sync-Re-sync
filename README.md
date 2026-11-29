<div align="center">

<img src="docs/media/title-screen.jpg" alt="De-sync Re-sync title screen: the glitching DE-SYNC / RE-SYNC logo over a floating meadow island" width="860">

# De-sync Re-sync

**A third-person 3D platformer about falling out of sync with yourself, on purpose.**

*The world doesn't rewind. **You** do.*

Built in 24 hours for **CamHack 2026** (prompt: *"Out of Sync"*) · Three.js · no build step · runs in the browser

[Play it](#-play-it) · [Gameplay](#-gameplay) · [Abilities](#-desync-abilities) · [Levels](#-levels) · [The boss](#-the-boss-kernel-panic) · [Two-player](#-two-player-mode-p2-desync-console) · [How it's built](#-how-its-built)

</div>

---

## 💡 The idea

Every game that lets you "rewind" rewinds the *world*. De-sync Re-sync doesn't. Time keeps moving forward, but
**you** can fall out of sync with it: leave an **echo** of yourself a few seconds behind, pin a ghost in the air
and catapult towards it, or drop your own body's framerate to 4 Hz so you stutter clean through thin walls.

Every puzzle needs one of those desyncs. Every desync is a little glitchy, a little wrong, and the whole game
leans into that: RGB-split screen tears, a stuttering body, a corporate narrator whose subtitles slip out of sync
with its voice, and a fake crash screen you can "snap back" out of.

---

## 🎬 Gameplay

> All clips are real, unedited gameplay recorded from the game's canvas (the HUD is drawn as HTML on top, so it
> doesn't appear in the clips).

### Level 1 · Meadow Drift: the temporal echo

<img src="docs/media/level1-temporal-echo.webp" alt="Level 1 gameplay: the player waits at the edge, sprints back to the amber button, snaps back to their echo at the edge and jumps onto the lowered island" width="720">

The far island is too high to reach. Stand at the edge, start your echo with **[1]**, sprint back and hit the amber
button (which lowers the island for barely a second), then press **[1]** again: you **snap back to where your
echo is**, at the edge, three and a half seconds in the past, while the island is still lowered. Jump across.

### Level 2 · Dusk Drift: spatial desync

<img src="docs/media/level2-spatial-desync.webp" alt="Level 2 gameplay: the player jumps, pins a ghost in mid-air, pulls back and is launched across the chasm onto the far island" width="720">

The chasm is far too wide to jump. Jump at the marker and press **[2]** at the top of the jump to **pin a ghost in
mid-air**. Walk backwards to stretch the "rubber band", then press **[2]** again to be **slingshotted** through the
pin and across the gap.

### Level 3 · Frost Skew: framerate desync

<img src="docs/media/level3-framerate-desync.webp" alt="Level 3 gameplay: the player's body updates at 4 frames per second, teleporting in steps straight through the wooden walls" width="720">

Tall wooden palisades block the trail. Press **[3]** and your body's physics really drops to **4 Hz**: each tick
is one big 1.5 m step, and collision is only checked where you land, so you skip clean over a 0.3 m board,
exactly like a low-framerate game tunnelling through a wall. Thick things like pine trees still stop you. A smooth
"client-side prediction" ghost shows where you *should* be between ticks.

### Level 4 · Kernel Panic: the boss arena

<img src="docs/media/boss-arena.webp" alt="Boss arena: the cyber floor unfolds, the upper ring drops from the sky and the giant mech rises" width="720">

A cyber arena unfolds tile by tile, a segmented upper ring falls out of the sky, and the **Kernel Core**, a giant
mech, rises from the floor.

### The homing core laser

<img src="docs/media/boss-homing-laser.webp" alt="The boss charges its chest reactor and fires a homing laser that chases the player around the ring; the player snaps back to their echo and the beam loses its lock" width="720">

The boss charges its reactor core and fires a laser that **hunts you round the ring faster than you can run**.
Start your echo with **[1]**, let the beam close in, then snap back: **snapping desyncs you from its tracking**,
so it loses its lock and sweeps off the wrong way while you escape.

<table>
<tr>
<td width="50%"><img src="docs/media/boss-fight.jpg" alt="Boss fight with the full HUD: boss health bar, objective panel, the homing laser and the player's HP bar"></td>
<td width="50%"><img src="docs/media/sign-popup.jpg" alt="A wooden signpost zoomed in to fill the screen with instructions"></td>
</tr>
<tr>
<td align="center"><sub>The boss fight with the full HUD: segmented boss HP, objectives, your HP</sub></td>
<td align="center"><sub>Optional signposts: look at one and it zooms in to fill the screen</sub></td>
</tr>
</table>

---

## ▶ Play it

There's no build step, but the game uses ES modules, so it must be **served**, not opened as a `file://` page.

```bash
python3 serve.py
```

Then open **http://localhost:8765/index-3d.html** and choose **Single Player** or **Two Player**.

- Needs a browser with **WebGL** (Chrome, Edge or Firefox with hardware acceleration) and an internet connection
  for the Three.js CDN and the logo font.
- Use `serve.py` rather than `python3 -m http.server`: it tells the browser never to cache, so you don't end up
  running stale modules after a `git pull`.
- `index.html` is the original 2D canvas prototype, kept frozen for reference.

### Controls

| Key | Action |
| --- | --- |
| **WASD** | move (relative to the camera) |
| **Shift** | sprint |
| **Space** | jump |
| **Mouse** | look (click to lock the pointer, or drag) |
| **1 / 2 / 3 / 4** | desync abilities (see below); unlocked level by level |
| **Q** / **E** / click | snap to your echo |
| **R** | restart the level (from the last checkpoint; **Shift+R** from the start) |
| **M** | back to the menu |
| **[** / **]** | previous / next level |
| **B** | boss music on / off |
| **N** | narrator (SYNCY™) on / off |
| **P** | death replays on / off |
| **T** (on the title screen) | sandbox test levels |
| **L + T + 1** | developer tools (glitch tuning, level select, jump to the boss) |

---

## 🌀 Desync abilities

Each main level introduces one ability; they stay unlocked after that.

| Key | Ability | What it does | Where you learn it |
| :-: | --- | --- | --- |
| **1** | **Temporal desync** | Start an echo that replays your movement a few seconds behind you. Press again to **snap back** to it, keeping your momentum. The world does *not* rewind: doors, buttons and lifts carry on. | Level 1 |
| **2** | **Spatial desync** | Pin a ghost where you stand (it lasts 4 s), pull back, then press again to be **slingshotted** through it. The further you pull, the harder the launch. | Level 2 |
| **3** | **Framerate desync** | Your body's physics drops to **4 Hz**. You move in big discrete steps that skip through thin walls, while the camera and a prediction ghost stay smooth. Press again to resync. | Level 3 |
| **4** | **I-frames** | 2.5 s of invulnerability (hitbox desync), then a cooldown. | Level 4 |

Snapping isn't free: each snap adds to the **desync meter**, which drains over time. Push it past 100% and you
**OVERLOAD**.

---

## 🗺 Levels

### Main campaign

| # | Level | Biome | You learn |
| :-: | --- | --- | --- |
| 01 | **Meadow Drift** | bright floating meadow islands | temporal echo + snap back |
| 02 | **Dusk Drift** | desert islands under a starry dusk sky | spatial desync slingshot |
| 03 | **Frost Skew** | a long snowy winter-forest island | framerate desync through wooden walls |
| 04 | **Kernel Panic** | a cyber arena inside the machine | everything at once: the boss fight |

Each biome level has one optional **signpost** with the solution. Look straight at it and it zooms in to fill
the screen; ignore it if you'd rather figure it out yourself.

### Sandbox test levels

Press **T** on the title screen for nine smaller puzzle rooms built around the original snap-to-echo mechanic:
*Echo*, *Fall Forward*, *Upstairs*, *Leap of Faith*, *Alibi*, *Crossfire*, *Shadow Bridge*, *Spatial Desync* and
*Sync Fault*. They use **cyan echo pads** (only your echo can press them), **lasers** that kill you and
**corrupt** your echo, **spikes**, and **phase platforms** that are only solid while your echo stands in their
shadow.

---

## 👾 The boss: Kernel Panic

1. **The arena unfolds**: the floor flips out tile by tile into an octagon, and the outer ring drops from the sky
   with a laser fence around its edge.
2. **Reach the ring**: use **spatial desync [2]** to launch from the floor up onto the ring.
3. **Lock the quadrants**: each quadrant of the ring has a pair of buttons that must be pressed in quick
   succession. You can't be in two places at once, so stand on one, start your **echo [1]**, run to the other and
   snap back. Each locked quadrant deals 25% damage and heals you.
4. **Survive the attacks**, each with a tutorial pop-up the first time it appears:
   - **Homing core laser**: chases you round the ring; snap back with **[1]** to break its lock.
   - **Cyber cage**: a laser-grid cage closes round you; **framerate desync [3]** lets you step through its bars.
   - **Quadrant purge**: two quadrants flash, then detonate; get out.
   - **Drones** that hunt you, and a contact launch if you get too close to the boss.
5. **Kernel purged**: the boss goes down in a chain of explosions, and the exit opens.

No attack can kill you in one hit: you have **100 HP** with brief invulnerability after each hit, and there's a
segmented boss health bar, damage numbers, hit-stop and a screen-shaking death sequence.

---

## 🤝 Two-player mode (P2 Desync Console)

<img src="docs/media/p2-console.jpg" alt="The P2 Desync Console: a hacker-style terminal with the four desync exploits as buttons and a command line" width="860">

In **Two Player** mode, Player 1 only *moves*. Player 2 controls every desync from a separate hacker-terminal
console: hotkeys **1–4** fire the four abilities, **0** resyncs, and there's a full command line (`help`,
`status`, `temporal`, `spatial`, `framerate`, `snap`, `freeze`, `grid`, ...). Neither player can solve a level
alone, so you have to talk.

Open the console from the in-game **P2 CONSOLE** button, or run it on a second computer.

### Two computers (authenticated relay + Cloudflare Tunnel)

> **Security note:** always use `python3 server.py` (never the unauthenticated `serve.py`) when exposing the game
> to P2 or `cloudflared`.

1. Optional, for play across networks: install `cloudflared` (macOS: `brew install cloudflared`, Windows:
   `winget install Cloudflare.cloudflared`, Linux: the `cloudflared` package or binary from Cloudflare). Without
   it (or with `--no-tunnel`), `server.py` still runs locally.
2. Start the authenticated relay server. It starts `cloudflared` automatically when it's installed:

   ```bash
   python3 server.py
   ```

   `--no-tunnel` runs local-only, and `--no-browser` skips opening the browser. It prints separate one-time
   tokens and URLs for P1 (host) and P2 (guest), and opens the P1 URL.
3. Click **COPY P2 LINK** in the game (or copy the printed P2 tunnel URL) and send it to Player 2.
4. Press `Ctrl+C` to stop both the server and `cloudflared`.

---

## ✨ Everything else

- **Sound**: about 180 CC0 sound effects. Footsteps change with the ground (grass, sand, snow, metal), landings
  scale with fall height, every ability has its own signature sound, and each biome has its own ambience. Plus
  boss music ("Apoplexy" by Bee Hunter) whose intensity follows the fight.
- **Glitch rendering**: a custom post-processing shader with slice tearing, RGB split, noise and scanlines,
  tinted by whichever desync is active.
- **SYNCY™ narrator** (`N`): a relentlessly upbeat corporate narrator using browser text-to-speech, whose
  subtitles drift out of sync with its voice as your desync meter rises.
- **Echo taunts**: stand still and your echo steps out of you and starts dancing.
- **Death replays** (`P`): watch your death again from an orbiting camera.
- **Sync Fault**: a fake game-crash screen you escape by snapping back to before it happened.
- **Low-poly biomes**: hand-built faceted islands with procedural trees, cacti and snowy pines, each with its
  own sky, fog and lighting.

---

## 🛠 How it's built

- **Three.js r160** loaded from a CDN with an import map, plain **ES modules**, and **no build step or bundler**.
- **Fixed-step physics** at 120 Hz (dropping to 4 Hz for framerate desync) with AABB and octagonal-ring
  collision and terrain-following foot placement on the bumpy islands.
- **The echo** is a rolling buffer of your recent positions; `sample(t)` interpolates where you were at any past
  moment, and snapping teleports you there while keeping your velocity.
- **Everything optional is a feature file** that hooks in through a small event bus (`on('snap', ...)`), so the
  whole team (and our AI agents) could work in parallel without merge conflicts.
- **An art contract** (`art/CONTRACT.md`) split the work between code and art: gameplay code requests an asset
  with a ticket in `art/requests/` and a placeholder, and the art agent upgrades it in place to the agreed bounds,
  pivot, palette and animation states.

### Code layout

| Path | What's in it |
| --- | --- |
| `index-3d.html`, `css/style3d.css` | page shell, HUD and overlay markup, import map, all styling |
| `js/main.js` | entry point and main loop |
| `js/config.js` | tuning constants (speeds, jump, gravity, tick rates, snap cost) |
| `js/state.js` | the single shared mutable state object `S` |
| `js/events.js` | event bus: `on(name, fn)` / `emit(name, data)`; the events are listed in the file |
| `js/physics.js` | fixed-step movement, collision, buttons, doors, lifts, lasers, spikes, exit |
| `js/echo.js` | position history, `sample()`, `doSnap()` |
| `js/desync.js` | the four desync abilities and their state |
| `js/game.js` | `loadLevel`, `win`, `fail`, menu |
| `js/level.js` | builds meshes and colliders from a level definition |
| `js/levels/` | **one file per level**; `index.js` lists them and documents the format |
| `js/visuals.js`, `js/scene.js` | per-frame mesh and camera updates; renderer, lights, post-processing |
| `js/glitchShader.js` | the screen glitch shader |
| `js/hud.js`, `js/input.js` | DOM HUD and overlay; keyboard and mouse |
| `js/audio.js`, `js/sfx.js` | synth sounds; the sample player for the CC0 sound library |
| `js/features/` | optional features, one file each: boss fight (`boss.js`, `bossfx.js`, `boss_laser.js`), sound (`sfx_*.js`), music, signs, narrator, taunts, replays, crash, P2 console bridge, dev tools |
| `js/cli/`, `cli.html` | the P2 Desync Console |
| `art/` | art assets and the art contract; **read `art/CONTRACT.md` before adding or requesting art** |
| `media/` | music and sound effects (see `media/CREDITS.md`) |
| `server.py`, `serve.py` | authenticated P1/P2 relay with Cloudflare Tunnel; no-cache dev server |
| `tests/` | server tests (`python3 -m unittest tests.server_test`) and boss tests |

### Adding a level

Copy a file in `js/levels/`, edit it, and add it to `js/levels/index.js` (the format is documented at the top of
that file). You can play-test it from the browser console without touching the keyboard:

```js
__oos.load(0);                                   // level index
__oos.sim(1.5, ['KeyW', 'ShiftLeft'], 'N');      // run for 1.5 s; dir 'N'=+z 'S'=-z 'E'=+x 'W'=-x or [dx, dz]
__oos.jump(); __oos.snap(); __oos.sim(0.02);
__oos.info;                                      // echo position, desync, corruption, last death
```

---

## 👥 Team & credits

Made at CamHack 2026 by:

- **Oliver Mariyanayagam** ([@OliverM1234](https://github.com/OliverM1234)): game code, boss fight, sound, levels
- **Sam Elphick** ([@SamElphickCS](https://github.com/SamElphickCS)): game code, boss fight, two-player relay and
  P2 console
- **Edward Dunne** ([@e-407](https://github.com/e-407)): 3D art, characters, animation and environments

With a lot of help from Claude (Anthropic) agents for code, art and sound.

**Music**: "Apoplexy" by Bee Hunter, used with permission. **Sound effects**: CC0 packs by Kenney, Fantozzi,
Corsica_S and others from OpenGameArt. Full details are in [`media/CREDITS.md`](media/CREDITS.md).
