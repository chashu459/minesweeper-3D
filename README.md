# 3D Volumetric Minesweeper

A true volumetric 3D Minesweeper game built with **Three.js**, **TypeScript**, and **Vite**. Unlike surface-only 3D Minesweeper variants, every interior cell evaluates up to **26 surrounding neighbors** (sharing a face, edge, or corner) in a fully rotatable 3D lattice.

---

## Features

- **100% No-Guess Volumetric Gameplay:** Breadth-first flood-fill carves open 3D caverns from a guaranteed safe `3 × 3 × 3` starting pocket, and an integrated 3D constraint-satisfaction solver verifies every board on first click so every game can be solved purely by logic without 50/50 guessing.
- **Built-In Logical Hint Engine (`💡`):** Click `💡` in the top-left HUD pill anytime you get stuck to highlight the next guaranteed safe cube, guaranteed mine, or suspected false flag—complete with an explanation of the exact 3D clue deduction.
- **16-Step Interactive 5×5×5 Guided Tutorial:** Automatically launches on first visit (and accessible anytime via the **Interactive Tutorial** button in the `•••` menu). Teaches 3D camera orbit, zooming, rolling, pivot focusing, clue comparison, 3D deduction, chording, and `Alt`-peeking with strict step-by-step board guards and a pulsing 3D beacon.
- **Clue Comparison & Visual Overlap System:**
  - **Hovering a Clue:** Lights up all 26 surrounding blocks in **seafoam teal** and tints adjacent flags **cobalt blue**.
  - **Focusing a Cell (`Space` or `🎯 Focus`):** Turns the focused cube **honey amber** (or surrounds a focused clue orb with **3 breathing golden atomic rings**), lights up its 26 neighbors in **pale yellow**, and gives adjacent flags a warm **peach-gold** tinge.
  - **Simultaneous Overlap:** Unrevealed blocks belonging to **both** your focused zone and your hovered zone turn **lime-emerald** (and overlapping flags turn **teal-mint**), making multi-clue 3D deduction effortless.
- **Smart Clue Visual States & Glass Orbs:**
  - **Active Clue:** Translucent studio-lit glass sphere with a camera-tracking exterior number coin and exponential depth cueing so distant clues fade cleanly out of the way.
  - **Ready to Chord:** Luminous **white-ice** coin face with a gentle breathing pulse when adjacent flag count matches the clue.
  - **Over-Flagged Warning:** High-contrast crimson error badge and red cage if too many flags are placed around a clue.
  - **Auto-Resolved:** Solved clues and cages hide automatically to keep deep tunnels clear (hold `Alt` or `👁 Hold: Peek` anytime to temporarily inspect solved clues).
- **Clear End-Game Feedback:** Clicking a mine turns that specific mine **obsidian black** inside a crimson wireframe while revealing remaining unflagged mines in **crimson** and calling out any false flags in **muted slate-ash** with a red error frame.
- **Minimal Glassmorphism HUD & Touch Support:** Top-left HUD pill (`•••` menu with segmented `5³` / `7³` / `9³` difficulty pills, mine counter, live timer, `💡` logical hint, and `🔊` sound toggle), top-right `?` rules & controls popover, bottom-left `(x, y, z)` live hover coordinates, and dedicated mobile touch action pills.
- **Unrestricted 360° Camera & Pivot Focusing:** Full trackball orbit, right-drag / two-finger camera roll, smooth cubic pivot locking onto any cell (`Space`), and smooth recentering without losing your viewing angle.
- **Procedural Web Audio Sound Effects:** Synthesized audio cues for board entrance, digging (pitch-scaled by cavern size), flagging, chording, victory fanfares, and explosions—with zero external audio assets.

---

## Difficulty Modes

| Mode | Grid Size | Total Cells | Mines |
| :--- | :--- | :--- | :--- |
| **Interactive Tutorial** | 5 × 5 × 5 | 125 | 4 (scripted) |
| **Beginner** | 5 × 5 × 5 | 125 | 12 |
| **Intermediate** | 7 × 7 × 7 | 343 | 38 |
| **Expert** | 9 × 9 × 9 | 729 | 90 |

---

## Controls

| Action | Desktop (Mouse & Keyboard) | Mobile / Touch |
| :--- | :--- | :--- |
| **Reveal Cube** | `Left-Click` | `Tap` |
| **Place / Remove Flag** | `Right-Click` (passes cleanly through foreground clue orbs) | `Long-Press` |
| **3D Chord** (clear neighbors of a satisfied clue) | `Double-Click` clue orb (or `Middle-Click` / `Shift + Left-Click`) | `Double-Tap` clue orb |
| **Orbit View (360°)** | `Left-Click + Drag` | `1-Finger Drag` |
| **Roll / Twist Orientation** | `Right-Click + Drag` | `2-Finger Twist` |
| **Zoom In / Out** | `Scroll Wheel` | `2-Finger Pinch` |
| **Focus Orbit Pivot / Recenter** | Point at cell + `Space` (or `Space` on empty space to recenter) | Point at cell + `🎯 Focus / Center` |
| **Peek at Solved Clues** | Hold `Alt` | Hold `👁 Hold: Peek` |
| **Logical Hint** | Click `💡` in the top-left HUD pill | Tap `💡` |
| **Toggle Game Menu** | `Esc` or click `•••` in the top-left HUD pill | Tap `•••` |
| **Toggle Rules & Controls** | `?` or click `?` in the top-right corner | Tap `?` |

---

## Project Architecture

```text
minesweeper-3d/
├── index.html               # Top-left HUD pill, game menu, top-right ? help, bottom-left coords, hint & end banners
├── HANDOFF.md               # Technical handoff documentation for developers & AI agents
├── README.md                # User-facing documentation & controls
└── src/
    ├── style.css            # Full-screen canvas, glassmorphism UI overlays, segmented difficulty pills & swatches
    ├── main.ts              # App entry point, HUD state, timer, localStorage best times, hint toast & game lifecycle
    ├── game.ts              # Pure TypeScript 3D grid state, 26-neighbor counts, no-guess placement & BFS flood-fill
    ├── solver.ts            # 3D constraint-satisfaction solver & live logical hint engine
    ├── renderer.ts          # Thin WebGL scene orchestrator, RoomEnvironment studio lighting, raycasting & hooks
    ├── boardView.ts         # 3D board view: beveled cubes, wireframe cages, glass clue orbs, flag states & depth cueing
    ├── materials.ts         # Studio PBR materials, clear glass clue orbs, flush exterior coins & 3-ring atomic focus halo
    ├── cameraController.ts  # TrackballControls, camera-mounted lights, right-drag roll & smooth pivot glides
    ├── inputController.ts   # Mouse & multi-touch gesture handling (orbit, roll, pinch-zoom, tap/click, long-press, chord)
    ├── tweenManager.ts      # Scale/entrance tweens, atomic ring precession & breathing, ready shimmer & coin drift
    ├── sound.ts             # Procedural Web Audio API synthesizer & persistent mute toggle
    ├── tutorialBeacon.ts    # Pulsing yellow 3D wireframe box & camera-facing ring for tutorial targets & hints
    └── tutorial.ts          # Data-driven 16-step guided tutorial with strict action & focus board guards
```

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org) (v18+ recommended)

### Installation & Development
```bash
# Install dependencies
npm install

# Start local development server
npm run dev
```

### Production Build
```bash
# Type-check and build optimized static bundle into dist/
npm run build
```
