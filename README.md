# De-sync Re-sync — CamHack 2026

(Formerly "Out of Sync", the CamHack 2026 prompt.)

Your **echo** follows a few seconds behind you. Press **Q** to snap back to it.
The world doesn't rewind. **You** do.

## Play

No build step. The game uses ES modules, so it must be **served** (not opened as `file://`).
Use the included no-cache server: plain `python3 -m http.server` lets the browser keep running **stale
modules** after a `git pull`.

```bash
python3 serve.py
```

- http://localhost:8765/index-3d.html: **main version** (Three.js, third person). Needs WebGL and internet
  for the Three.js CDN.
- http://localhost:8765/index.html: 2D canvas prototype (frozen).

### Two-computer P1 + P2 co-op (built-in authenticated relay + Cloudflare Tunnel)

> **Security note:** Always use `python3 server.py` (never unauthenticated `serve.py`) whenever exposing the game to P2 or `cloudflared`.

To play P1 in your browser and let P2 control the Desync CLI from a second computer:

1. Optional (for two-computer play across networks): install `cloudflared` (macOS: `brew install cloudflared`, Windows: `winget install Cloudflare.cloudflared`, Linux: install the `cloudflared` package/binary from Cloudflare). Without `cloudflared` (or with `--no-tunnel`), `server.py` still runs locally.
2. Start the authenticated relay server (it auto-starts `cloudflared` when installed):

   ```bash
   python3 server.py
   ```

   (`python3 server.py --no-tunnel` runs local-only without spawning `cloudflared`; `--no-browser` skips auto-opening the browser.)
   It prints independent one-time tokens/URLs for P1 (host) and P2 (guest) and opens the P1 URL in your default browser.
3. Click **COPY P2 LINK** in-game (or copy the printed P2 Tunnel URL) and send it to P2.
4. Press `Ctrl+C` in the terminal to stop both the server and `cloudflared`.

### 3D controls

| Key | Action |
| --- | --- |
| WASD | move (relative to camera) |
| Shift | sprint |
| Space | jump |
| Mouse | look (click to lock the pointer, or drag) |
| Q / click | snap to your echo (keeps your momentum) |
| R | restart level |
| 1-9 | jump to level |
| N | narrator (SYNCY™) on/off |
| P | death replays on/off (off by default) |

### Features (`js/features/`)

- `narrator.js`: SYNCY™, a cheerful corporate narrator using browser text-to-speech. Its subtitles drift
  out of sync with the voice as your desync rises.
- `taunts.js`: stand still and your echo steps out of you, dances, and shows emotes.
- `replays.js`: death replays from an orbiting camera (P toggles, any key skips).
- `crash.js`: level 9's fake SYNC FAULT crash. Press Q to snap back to before it happened.

## Code layout (3D): where to work

Each area is its own file so several people/agents can work in parallel without conflicts.

| Path | What's in it |
| --- | --- |
| `index-3d.html` | HTML shell: HUD + overlay markup, import map |
| `css/style3d.css` | all styling |
| `js/main.js` | entry point + main loop |
| `js/config.js` | tuning constants (speeds, jump, snap cost, ...) |
| `js/state.js` | the single shared mutable state object `S` |
| `js/events.js` | event bus: `on('fail', fn)`, `emit(...)`; the list of events is in the file |
| `js/levels/NN-name.js` | **one file per level**; `js/levels/index.js` lists them + documents the format |
| `js/level.js` | builds meshes/colliders from a level definition |
| `js/physics.js` | fixed-step movement, collision, buttons, doors, lasers, spikes, exit |
| `js/echo.js` | position history, `sample()`, `doSnap()` |
| `js/game.js` | `loadLevel`, `win`, `fail` |
| `js/visuals.js` | per-frame mesh/camera updates (`cameraOverride` lets features take the camera) |
| `js/scene.js` | renderer, scene, lights, post-processing, player/echo meshes |
| `js/glitchShader.js` | the screen glitch shader |
| `js/hud.js` | DOM HUD, banners, overlay |
| `js/audio.js` | synthesised sound effects |
| `js/input.js` | keyboard/mouse |
| `js/debug.js` | `__oos` console hook for scripted playtests |
| `js/features/` | optional features (narrator, taunts, replays, ...), one file each; they hook in via events |
| `js/art.js` | `addArt(group)`: registers art assets for `update(time, desyncState)` + disposal on level unload |
| `art/` | art assets; **read `art/CONTRACT.md` before adding or requesting art** |

## Mechanics

- **Echo / snap**: the echo replays your position `delay` seconds ago. Snapping teleports you there and keeps
  your current velocity. After a snap, the echo re-anchors, so you can't chain snaps further back.
- **Desync meter**: each snap adds 30%, and it drains 8%/s. Going over 100% = OVERLOAD (restart).
- **Yellow buttons**: pressed by you. **Cyan pads**: pressed only by your echo.
- **Lasers**: cycle on/off. They kill you and *corrupt* your echo (it turns red); snapping into a corrupted
  echo is fatal.
- **Spikes**: kill you.
- **Phase platforms**: only solid while your echo is in their shadow (directly above/below them).

## Adding a level

Copy a file in `js/levels/`, edit it, and add it to `js/levels/index.js` (the format is documented there).
Test it from the browser console without playing it:

```js
__oos.load(0);                                   // level index
__oos.sim(1.5, ['KeyW', 'ShiftLeft'], 'N');      // run for 1.5s; dir 'N'=+z 'S'=-z 'E'=+x 'W'=-x or [dx,dz]
__oos.jump(); __oos.snap(); __oos.sim(0.02);
__oos.info;                                      // echo pos, desync, corruption, last death
```
