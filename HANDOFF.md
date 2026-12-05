# 3D Volumetric Minesweeper — Developer Handoff

## Project Overview
A browser-based 3D volumetric Minesweeper built with **Vite**, **TypeScript**, and **Three.js** with zero external asset dependencies (all geometry, PBR textures, studio environment maps, and Web Audio sound effects are generated procedurally).

Players excavate a solid 3D grid (`5×5×5`, `7×7×7`, or `9×9×9`) where every cell has up to **26 neighbors** (faces, edges, and corners). Every standard board is verified upon first click by a constraint-satisfaction logical solver (`src/solver.ts`) so that every game is **100% solvable without guessing**.

---

## Architecture & Module Map

```text
3D-Minesweeper/
├── index.html              # Full-viewport canvas + top-left HUD pill, game menu, top-right ? help, bottom-left coords, hint & end banners
├── package.json            # Vite + TypeScript + Three.js
├── tsconfig.json           # Strict TS (verbatimModuleSyntax: true, erasableSyntaxOnly: true)
└── src/
    ├── main.ts             # Entry point: HUD state, timer, localStorage best times, segmented difficulty pills, hint toast, tutorial lifecycle
    ├── style.css           # Glassmorphism overlays, vertical pill dividers, segmented difficulty pills, swatches, .hidden overrides
    ├── game.ts             # Pure 3D grid state, 26-neighbor logic, no-guess safe-pocket mine placement, BFS flood-fill, chording, detonatedCell
    ├── solver.ts           # 3D constraint-satisfaction solver (isBoardLogicallySolvable) & live hint finder (findLogicalHint)
    ├── renderer.ts         # Thin WebGL scene orchestrator: RoomEnvironment PMREM studio lighting, raycasting, live hover coordinates, hooks
    ├── boardView.ts        # 3D board view: beveled cubes, wireframe cages, glass clue orbs, flag cubes, state sync & depth cueing
    ├── materials.ts        # MeshPhysicalMaterial cube & flag finishes, clear glass clue orbs, flush exterior coins, 3-ring atomic focus halo
    ├── cameraController.ts # TrackballControls wrapper, camera-attached studio lights, 3D roll, smooth pivot focus/unfocus transitions
    ├── inputController.ts  # Mouse & touch gesture handling (orbit, roll, pinch-zoom, tap/click reveal, long-press/right-click flag, chord)
    ├── tweenManager.ts     # Scale/entrance tweens, independent 3-ring atomic precession & breathing, ready shimmer, exterior coin drift
    ├── tutorialBeacon.ts   # Yellow pulsing 3D wireframe box + camera-facing ring highlighting tutorial targets & logical hints
    ├── tutorial.ts         # 16-step interactive onboarding with strict action & focus guards (interactionGuard & focusGuard)
    └── sound.ts            # Procedural Web Audio API synthesizer (board entrance chord, reveal arpeggio, flag, chord, win, explosion)
```

---

## Key Technical & Design Decisions

### 1. 100% No-Guess Board Generation & Live Logical Hints (`src/solver.ts`, `src/game.ts`)
- **No-Guess Verification (`isBoardLogicallySolvable`):** When the player clicks their first cell `(safeX, safeY, safeZ)`, `Minesweeper3D.placeMines()` shuffles candidate mines outside the `3×3×3` safe pocket and verifies solvability from `(safeX, safeY, safeZ)` using three deduction tiers:
  1. **Single-Clue Certainty:** Remaining unflagged mines equal `0` (all remaining neighbors safe) or `unknown.length` (all remaining neighbors mines).
  2. **Pairwise 3D Subset & Overlap Difference Deduction:** Compares overlapping clue frontiers $A$ and $B$ (even across diagonal 3D corners); whenever $\text{mines}(B) - \text{mines}(A) = |B \setminus A|$, all cells in $B \setminus A$ are deduced mines and all cells in $A \setminus B$ are deduced safe.
  3. **Global Remaining-Mine Count:** Resolves isolated endgame pockets once remaining unflagged mines equal `0` or total remaining unknown cells.
- **On-Demand Logical Hints (`findLogicalHint`):** Clicking `💡` in the top-left HUD pill runs the same 3-tier deduction engine against the live board (first checking for any over-flagged clues), highlights the deduced target cell with `TutorialBeacon`, and displays a top-center `#hint-banner` explaining the exact clue(s) behind the deduction.

### 2. HUD & Overlay Layout (`index.html`, `src/style.css`, `src/main.ts`)
- **Top-Left HUD Pill (`#hud-pill`):** Separated by `.pill-sep` vertical dividers into three compact zones:
  1. `•••` (`#menu-toggle-btn`) — opens `#menu-popover` containing segmented difficulty pills (`5³` / `7³` / `9³`), **New Game**, and **🎓 Interactive Tutorial**.
  2. `🚩` remaining mines & `⏱` live timer.
  3. `💡` (`#hint-btn`) & `🔊`/`🔇` (`#sound-btn`).
- **Top-Right Help (`#help-toggle-btn` `?`):** Toggles `#help-popover` containing **3D Rules**, **Controls**, and **Visual Cues** (also bound to `?` and `Esc`).
- **Bottom-Left Coordinate Badge (`#coord-display`):** Displays the hovered cell's `(x, y, z)` coordinates live when hovering over any cube or clue orb.
- **Bottom-Center End-Game Banner (`#end-banner`):** Displays win/loss status, elapsed & best time, segmented difficulty pills (`5³` / `7³` / `9³`), and **Play Again**.

### 3. Visual Hierarchy & Studio PBR Materials (`src/materials.ts`, `src/boardView.ts`)
- **Studio Environment Lighting:** `VolumetricRenderer` generates a studio `PMREMGenerator` environment map from Three.js `RoomEnvironment` (`environmentIntensity = 0.65`) paired with camera-mounted directional key/rim lights and a hemisphere ambient light.
- **100% Opaque Multi-Finish Unrevealed Cubes (`CUBE_MATERIALS`):**
  - **Default:** Satin brushed slate (`0x64748b`).
  - **Hovered Cube:** Glossy ice-blue ceramic (`0x7dd3fc`).
  - **Hovered Clue Neighbors (`chordCandidate`):** Soft matte seafoam stone (`0x5eead4`).
  - **Focused Pivot Cube (`focusedCenter`):** Polished honey-amber crystal (`0xfcd34d`).
  - **Focused 26-Neighbor Zone (`focusedNeighbor`):** Soft matte pale yellow (`0xfef08a`).
  - **Focused + Hovered Overlap (`overlapNeighbor`):** Luminous lime-emerald crystal (`0xbef264`).
- **5-State Active Flag Cubes + End-Game States (`0.68` scale inside wireframe slot cage):**
  - **Default (`flagged`):** Glossy rose-crimson (`0xf43f5e`).
  - **Focused (`flaggedFocused`):** Bright amber-gold (`0xfbbf24`).
  - **Hovered Neighbor (`flaggedNeighbor`):** Cool cobalt-blue (`0x60a5fa`).
  - **Focused Neighbor (`flaggedFocusNeighbor`):** Warm peach-gold (`0xfb923c`).
  - **Overlap Neighbor (`flaggedOverlap`):** Teal-mint (`0x2dd4bf`).
  - **End-Game States:** Correctly flagged mines stay rose-crimson; false flags turn muted slate-ash with a red error wireframe (`flaggedWrong`); unflagged mines pop out as full-size crimson cubes (`mine`); and the specific mine that detonated (`game.detonatedCell`) turns obsidian black (`detonatedMine`) inside a crimson wireframe.
- **Clear Glass Clue Orbs & Flush Exterior Coins:**
  - Clue orbs render a translucent `MeshPhysicalMaterial` glass shell (`renderOrder = 1`, `opacity: 0.28`, `depthWrite: false`) with a flush 32-segment 3D coin badge (`radius = 0.31`, `renderOrder = 2`) floating outside the front surface (`radius = 0.54`).
  - **Ready-to-Chord State (`'ready'`):** Inverts the coin face to luminous white-ice (`#f0f9ff`) with a dark slate digit and applies a gentle breathing pulse (`±5.5%` scale + emissive shimmer).
  - **Resolved Clues (`'resolved'`):** Auto-hide (`targetScale = 0`) even when adjacent cells are hovered or focused, appearing only when explicitly peeked (`Alt` or `👁 Hold: Peek`) or directly focused.
  - **Exponential Depth Cueing (`BoardView.updateDepthCueing`):** Keeps foreground/mid-layer coin faces crisp (`Math.pow(t, 2.8)` falloff) before fading background numbers steeply to `0.18` opacity.
- **Focused Orb Atomic Halo:** Focused clue orbs hide their wireframe box and display a soft ambient aura sprite plus **3 fuzzy champagne-gold atomic rings** (`THREE.AdditiveBlending`) that precess independently in 3D and breathe out of phase.

### 4. Strict TypeScript Rules
- `tsconfig.json` enforces `verbatimModuleSyntax: true` and `erasableSyntaxOnly: true`.
- Always use `import type` for type-only imports and avoid TypeScript parameter properties (`constructor(private x: number)`).

### 5. Strictly Guarded Interactive Tutorial (`src/tutorial.ts`)
- Launches automatically on first visit (`localStorage` key `minesweeper3d_seen_tutorial`) or on demand from `•••` → **🎓 Interactive Tutorial**.
- Uses `renderer.interactionGuard` and `renderer.focusGuard` to lock the board on every step so players cannot accidentally reveal, flag, chord, or shift focus off-script until the final **"Clear the Remaining Mines"** step unlocks the board.
- `loadTutorial()` places 4 deterministic mines at `[1, 1, 2]`, `[1, 1, 1]`, `[0, 1, 1]`, and `[3, 3, 1]` on a `5×5×5` grid (using `(2, 2, 4)` for excavation, `(2, 2, 3)` for orb focus, `(2, 1, 2)` for neighbor comparison, `(1, 1, 2)` for flagging, and `(0, 0, 3)` for 3D chording).
