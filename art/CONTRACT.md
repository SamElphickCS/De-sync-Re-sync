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
  - Hazard / Underclocked: `#FFB800`
  - Safe / Resolved: `#00FF88`
- **Required Exports & Hooks:**
  - Must export `createAsset(options = {})` returning a `THREE.Group`.
  - Must strictly fit within `BOUNDS` and respect `PIVOT` (`bottom_center` = base at `y = 0`; `center` = centered at `0,0,0`).
  - Attach `group.userData.update = (time, desyncState) => {}` (always guard `if (!desyncState)`).
- **Token Conservation:** Never read `index.html` or files outside `art/`. Import shared materials from `../materials.js`.
