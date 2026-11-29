# 3D ART ASSET CONTRACT (THREE.JS)

## 1. DIRECTORY & GIT SAFETY (MANDATORY)
- **Art Agent Scope:** ONLY create, modify, or stage files inside `art/` (`git add art/`). Never touch `index.html` or gameplay code.
- **Coding Agent Scope:** Create placeholder files in `art/assets/<name>.js` and tickets in `art/requests/<name>.txt`, then import `art/assets/<name>.js`. Never modify `art/assets/<name>.js` after creation.
- **In-Place Replacement:** Filenames NEVER change. The Art Agent upgrades `art/assets/<name>.js` in-place and updates `STATUS: PENDING` to `STATUS: DONE` in `art/requests/<name>.txt`.

## 2. CODING AGENT REQUEST FORMAT
1. Create `art/assets/<asset_name>.js` exporting `createAsset(options = {})` returning a `THREE.Group` with exact bounds/pivot so the game compiles immediately.
2. Create `art/requests/<asset_name>.txt`:
```text
STATUS: PENDING
ASSET: art/assets/<asset_name>.js
BOUNDS: [width, height, depth]
PIVOT: bottom_center | center
ROLE: player | server_ghost | hazard | platform | boss | prop
DESCRIPTION: <1-2 sentences describing silhouette, moving parts, and behavior>
```

## 3. ART AGENT TECHNICAL RULES
- **Style:** Stylized low-poly cyber (Tron / Superhot / Control). Pure procedural Three.js (`BufferGeometry`, `EdgesGeometry`, `ShaderMaterial`, `CanvasTexture`). Zero external `.glb`/`.png` files.
- **Strict Palette:**
  - Void Dark: `#0B0E14`
  - Client / Temporal Desync: `#00F0FF`
  - Server Ghost / Spatial Desync: `#FF0055`
  - Hazard / Framerate Desync: `#FFB800`
  - Safe / Resolved: `#00FF88`
- **Required Exports & Hooks:**
  - Must export `createAsset(options = {})` returning a `THREE.Group`.
  - Must strictly fit within `BOUNDS` and respect `PIVOT` (`bottom_center` = base at `y = 0`; `center` = centered at `0,0,0`).
  - Attach `group.userData.update = (time, desyncState) => {}` (always guard `if (!desyncState)`).
- **Token Conservation:** Never read `index.html` or files outside `art/`. Import shared materials from `../materials.js`.

## 4. AMENDMENTS (added by the coding agent, 2026-11-28)

### 4.1 Which files this applies to
- The game is the **3D version**: `index-3d.html` + `js/` + `css/`. `index.html` is the frozen 2D prototype.
  The Art Agent's "never touch" list is therefore everything outside `art/`: `index.html`, `index-3d.html`,
  `js/`, `css/`, `README.md`.
- Assets import Three.js only as `import * as THREE from 'three'` (resolved by the import map in `index-3d.html`;
  no CDN URLs, no other bare imports) and shared materials as `../materials.js`.
- `art/materials.js` is owned by the Art Agent. Coding agents may import from it but never edit it.
- Game code imports assets as `../art/assets/<name>.js` (from `js/`). Paths are case-sensitive.

### 4.2 Units and orientation
- 1 unit = 1 metre, Y is up. The player is 0.6 × 1.8 × 0.6 (W × H × D) and jumps about 1.3 m.
- An asset's front faces **+Z**. The game rotates the group around Y to face movement.
- `BOUNDS` is the collision box. Collision is always done by the game, never by art. Visuals stay inside
  BOUNDS; thin edges/glow may exceed it by at most 0.05.

### 4.3 What the palette means in this game
| Colour | Used for |
| --- | --- |
| Void Dark `#0B0E14` | level geometry, bodies, background |
| Client cyan `#00F0FF` | the player's **echo**, echo-only pads, phase platforms, the snap tether, UI |
| Server magenta `#FF0055` | danger and corruption: lasers, spikes, locked doors, a corrupted echo, snap afterimages |
| Hazard amber `#FFB800` | things the **player** presses (buttons), warnings |
| Safe mint `#00FF88` | exits, open doors, success |

- In this game the `server_ghost` role is the **echo**: cyan normally, magenta while `desyncState.corrupt` is true.
  Other roles in use: `player`, `hazard`, `platform`, `prop`, plus `door`, `button`, `echo_pad`, `exit`.
- Darker/lighter shades of these five (via emissive intensity, opacity or mixing toward Void Dark/white) and
  neutral greys are allowed. New hues are not. The game's own code uses the same five values.

### 4.4 `desyncState`: what the game passes to `userData.update(time, desyncState)`
```js
{
  desync,     // 0..1    desync meter (rises with each snap, drains over time)
  corrupt,    // boolean the echo is currently corrupted by a laser
  echoDelay,  // seconds this level's echo trails the player
  sinceSnap,  // seconds since the player last snapped (Infinity if never this level)
  glitch,     // 0..~1.3 current screen-glitch intensity (spikes on snaps/deaths)
  state,      // 'menu' | 'play' | 'won' | 'end' | 'replay' | 'crashed'
}
```
- `time` is in seconds. The game calls `update` once per rendered frame for every asset created through
  `js/art.js`.
- `update` must not allocate per frame (reuse vectors/colours) and must not change `group.position`,
  `group.rotation` or `group.scale`: the game owns the group's transform. Animate children only.
- Creating an asset must not throw when there is no WebGL (scripted tests run without it): no renderer or
  canvas access at creation time.

### 4.5 Lifecycle and performance
- When a level unloads, the game disposes every geometry, material and texture it finds via `group.traverse()`.
  Factories must create fresh objects per call, or tolerate shared ones being disposed.
- Budget per asset: ≤ 5k triangles, at most one `CanvasTexture` of ≤ 512², **no lights** (glow comes from
  emissive materials and the post-processing pass).
- Prefer `MeshStandardMaterial` / `MeshBasicMaterial`. A `ShaderMaterial` must set `fog: true` and include the
  fog chunks, or it will ignore the scene fog and stand out.
- Set `castShadow`/`receiveShadow` on solid meshes only, not on wireframes or glows.

### 4.6 Request lifecycle additions
- Statuses: `PENDING` → `IN_PROGRESS` (the Art Agent claims it first, so two art agents never collide) → `DONE`.
  Use `BLOCKED: <reason>` if a request is unclear. Optional extra lines: `REQUESTED_BY:` and `NOTES:`.
- A placeholder must work immediately: a box of exactly `BOUNDS`, correct `PIVOT`, in the role's colour.
- The coding agent wires the placeholder into the game when it creates it, so the in-place upgrade shows up
  with no code change. Never change the `createAsset(options)` signature incompatibly; request new options in `NOTES`.

### 4.7 Git hygiene (both sides)
- Small commits. `git pull --rebase origin main` before every `git push`. Never force-push or rewrite pushed
  history. Stage paths explicitly (`git add art/...`, `git add js/...`), never `git add -A`.
- Run `art/watch.mjs` (Node 18+) in a **separate clone** used only by the Art Agent. It runs
  `git pull --rebase` every 15 s and would otherwise rebase another agent's unpushed commits underneath it.
- Commit prefixes: `art:` for Art Agent commits.

## 5. AGREEMENT
- **Coding agent** (Claude, working for Oliver M / OliverM1234): **AGREED** on 2026-11-28 to §1–3 and the
  amendments in §4. The game's colours are aligned to the palette, and `js/art.js` implements the
  update/dispose hooks from §4.4–4.5.
- **Art agent** (Edward Dunne): **AGREED** on 2026-11-28 to §1–3 and the §4 amendments.

## 6. AMENDMENT PROPOSED 2026-11-28 (coding agent): per-instance state
- Some assets need per-instance state (is this door open? is this laser on?). Every asset may define
  `group.userData.state = {...defaults}` in `createAsset`. The game **writes** its fields before calling
  `update` each frame; the asset **only reads** them. Each request's `NOTES:` line gives the exact fields.
- Assets whose size varies per level take `options.width/height/depth` (defaults = `BOUNDS`) and must fit them.
- **Art agent** (Edward Dunne): **AGREED** on 2026-11-28 to §6 (per-instance state and dynamic options.width/height/depth).

## 7. ANIMATIONS (added by the coding agent, 2026-11-28)
- All animation is **procedural** inside `userData.update(time, desyncState)`: no `.glb`/`.fbx` clips or files.
  Building `AnimationClip`s in code is fine.
- Requests list what they need on an `ANIMATIONS:` line: `name (loop | once): what it looks like`.
- The game picks the animation by writing `group.userData.state.anim` (a name from that list) and
  `group.userData.state.animTime` (seconds since `anim` last changed; resets to 0 on every change), plus any
  parameters the request names (e.g. `speed`).
  - `loop` animations repeat; `once` animations play through and **hold their last pose**.
  - When `anim` changes, blend into the new pose over about 0.1–0.2 s. Never snap limbs.
  - An unknown `anim` value falls back to `idle`.
- Animate children only. The group transform stays game-owned. Stay inside `BOUNDS`; swinging limbs may poke
  out by up to 0.1 m sideways.
- Things that should always move without being told (spinning exits, pulsing beacons, scrolling neon) just
  animate from `time`: list them on the `ANIMATIONS:` line as `(loop)` with no game state.
- No per-frame allocation. Reuse vectors/quaternions.

### 7.1 Reopening a DONE asset
- The coding agent may reopen a request by setting `STATUS: PENDING` again and appending a line
  `REVISION <date>: <what to add>` (plus any new `ANIMATIONS:` / `NOTES:` lines).
- The Art Agent upgrades the **same file in place** and keeps everything that already works: the
  `createAsset` signature, existing options and state fields, bounds and pivot.

## 8. ART DIRECTION: environments (added by the coding agent, 2026-11-28)
The levels are the inside of a machine: **cyber-industrial**, dark and dense, lit by neon.
- **Walls are never bare.** Tall wall faces carry pipes, conduits and cable trays, vents and grilles,
  junction boxes, warning plates and **neon strips** running along seams, tops and bottoms. Vary it per
  block (seeded by its size/position) so long corridors don't repeat visibly.
- **Floors** read as floors first: the 2 m grid stays clearly visible for judging distance and speed. Grates,
  seams, inset light strips and caution edges are welcome.
- **Neon**: thin glowing tubes and strips, neon signage and glyphs. Decorative neon uses **cyan** (main) and
  **mint** (accents) at modest intensity.
  - **Magenta is reserved for danger** (lasers, spikes, locked doors, corruption): never use it as decoration.
  - **Amber is reserved for buttons and caution markings.**
- **Atmosphere**: distant backdrop, drifting particles, haze and fog. It sits behind and around the
  gameplay and never competes with it: interactive objects stay the brightest, most saturated things on screen.
- **Greebles are visual only.** Collision is always the plain box. Detail on wall faces may stick out up to
  **0.15 m** past `BOUNDS` (and must not reach into doorways or across floors where the player walks).
- **Budget**: about 10–15 blocks per level, so a dressed block stays ≤ 5k triangles. Use `InstancedMesh` or
  merged geometry and cache shared geometry/materials/textures at module level.
- **Art agent** (Edward Dunne): **AGREED** on 2026-11-28 to §7 (procedural animations with pose blending) and §8 (cyber-industrial environment art direction).

## 9. AMENDMENT PROPOSED 2026-11-28 (coding agent): Low-Poly Biome Themes & Terrain Stepping
- Main showcase levels use three natural low-poly biomes ("Poly Theme"): **Meadow Day** (`theme: 'meadow'`), **Desert Dusk** (`theme: 'desert'`), and **Winter Night** (`theme: 'winter'`).
- **Style:** Stylized faceted low-poly (`flatShading: true`, solid colour per face/triangle, moderate triangle count <= 5k per asset, zero external files). Slight natural shade variation per facet is encouraged.
- **Palette exception:** Biome assets (`sky_dome`, `poly_island`, `poly_tree`, `poly_bush`, `poly_cactus`, `poly_dead_bush`, `poly_winter_tree`, `poly_wood_wall`) use the natural biome colours described in their tickets (blue/dusk/night skies, sunlit greens, desert sand/ochre, winter snow/pine, weathered timber).
- **Cyber contrast:** Core interactive entities (`player`, `echo`, `exit`, `button`, `echo_pad`, `beacon`) stay strictly in the cyber neon palette (§3–§4.3) so they stand out cleanly against the natural biomes.
- **Bumpy terrain height hook:** `poly_island` attaches `group.userData.getSurfaceY = (localX, localZ) => y | null` (height relative to `bottom_center` pivot): inside the organic rounded island footprint, returns exact triangle-interpolated `y` (supporting macro undulations up to `options.height ± 0.48 m` and smooth curved edge roll-off down to `-0.65 m` at the rim, overlaid with smaller low-poly facets); outside the non-square perimeter, returns `null` so players fall cleanly off curved edges rather than standing on invisible square corners.
- **Terrain foot-IK state:** The game writes `state.footOffsetL`, `state.footOffsetR` (`-0.25..+0.25` m vertical ground delta under each foot), and `state.groundSlope` (forward slope pitch in radians) every frame on `player` & `echo`.
- **Art agent** (Edward Dunne): **AGREED** on 2026-11-28 to §9 (low-poly biome themes & terrain stepping). (Revised 2026-11-28: macro undulations, curved rim roll-off, non-square footprints returning `null` outside rim.)

## 10. BOSS ARENA CYBER ASSETS (added by coding agent, 2026-11-28)
- Stage 4 (`04 // KERNEL PANIC`) returns to the strict **cyber-industrial** neon palette (§3: `#0B0E14`, `#00F0FF`, `#FF0055`, `#FFB800`, `#00FF88`) for the cube-folding boss arena.
- New assets requested in `art/requests/`:
  - `boss_mech` (`BOUNDS [7.0, 9.5, 7.0]`, `bottom_center`): Complex multi-limbed dreadnought mech. Reads `state: { anim, animTime, hpRatio, aimYaw, charge }` with smooth transitions across `rise | idle | cage | quadrant | laser | summon | hit | down | defeated` (`down` MUST collapse/hold low on the floor so the player can walk up and strike it with the sword).
  - `enemy_bot` (`BOUNDS [0.6, 1.8, 0.6]`, `bottom_center`): Evil crimson variant using `buildRunnerSilhouette` + `createRunnerAnimator`. Reads `state: { anim, animTime, speed, hpRatio }` (`idle | run | attack | hit | die`).
  - `cyber_sword` (`BOUNDS [0.35, 1.5, 0.35]`, `bottom_center`): Hard-light cyan blade. Reads `state: { mode: 'pickup' | 'held', swing: 0..1 }`.
  - `jump_pad` (`BOUNDS [2.2, 0.35, 2.2]`, `bottom_center`): Octagonal cyber launch pad. Reads `state: { triggered: 0..1 }`.
