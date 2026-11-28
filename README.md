# Out of Sync — CamHack 2026

Your **echo** follows a few seconds behind you. Press **Q** to snap back to it.
The world doesn't rewind. **You** do.

## Play

No build step. Open a file in a browser:

- `index-3d.html`: **main version** (Three.js, third person, 8 levels). Needs WebGL and an internet
  connection for the Three.js CDN.
- `index.html`: 2D canvas prototype (4 levels, ASCII-map levels, no dependencies).

Or serve the folder: `python3 -m http.server 8765` → http://localhost:8765/index-3d.html

### 3D controls

| Key | Action |
| --- | --- |
| WASD | move (relative to camera) |
| Shift | sprint |
| Space | jump |
| Mouse | look (click to lock the pointer, or drag) |
| Q / click | snap to your echo (keeps your momentum) |
| R | restart level |
| 1-8 | jump to level |

## Mechanics (3D)

- **Echo / snap**: the echo replays your position `delay` seconds ago. Snapping teleports you there and keeps
  your current velocity. After a snap, the echo re-anchors, so you can't chain snaps further back.
- **Desync meter**: each snap adds 30%, and it drains 8%/s. Going over 100% = OVERLOAD (restart).
- **Yellow buttons**: pressed by you. **Cyan pads**: pressed only by your echo.
- **Lasers**: cycle on/off. They kill you and *corrupt* your echo; snapping into a corrupted echo is fatal.
- **Spikes**: kill you.
- **Phase platforms**: only solid while your echo is in their shadow (directly above/below them).

## Adding a 3D level

Levels live in the `LEVELS` array near the top of `index-3d.html`. Boxes are
`[x0, x1, y0, y1, z0, z1]` with y up. Floors have their top at `y1`.

```js
{
  name: '09 // MY LEVEL', delay: 3, hint: 'shown top-left',
  spawn: [x, y, z], face: [dx, dz],
  boxes:   [[...], ...],                                   // static geometry
  doors:   [{ box, open: 1.5 }],                           // open = seconds after release
  buttons: [{ pos: [x, floorY, z], doors: [0] }],          // you
  echoButtons: [{ pos, doors: [0] }],                      // your echo
  lasers:  [{ box, period: 2.5, onTime: 1.2, phase: 0 }],  // period must NOT divide delay
  spikes:  [box],
  phase:   [{ box, floorY }],
  exit: [x, y, z],
}
```

Test a level from the browser console without playing it:

```js
__oos.load(0);                                   // level index
__oos.sim(1.5, ['KeyW', 'ShiftLeft'], 'N');      // run for 1.5s; dir 'N'=+z 'S'=-z 'E'=+x 'W'=-x or [dx,dz]
__oos.jump(); __oos.snap(); __oos.sim(0.02);
__oos.info;                                      // echo pos, desync, corruption, last death
```
