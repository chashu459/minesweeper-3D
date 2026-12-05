# 3D Volumetric Minesweeper

Minesweeper, but in 3D.

A fully rotatable, volumetric Minesweeper game built with **Three.js** and **TypeScript**. Unlike traditional 2D Minesweeper or surface-only 3D variants, every cube has up to **26 neighbors** (faces, edges, and corners), making deduction a whole new spatial challenge.

## Features

- **True 3D gameplay:** Explore fully rotatable 3D grids with 26-neighbor mine counts.
- **No-guess boards:** Boards are generated and validated to be solvable through logical deduction.
- **Logical hints:** An integrated solver provides guaranteed safe moves, mine identifications, and explanations.
- **Interactive tutorial:** A guided introduction to 3D navigation, clues, and deduction.
- **Multiple difficulties:** Beginner (5³), Intermediate (7³), and Expert (9³).
- **Desktop and mobile support:** Mouse, keyboard, and touch controls.
- **Immersive presentation:** Custom 3D visuals, animations, and procedurally generated sound effects.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Reveal cube | Left-click | Tap |
| Place/remove flag | Right-click | Long-press |
| Clear neighbors (chord) | Double-click clue | Double-tap clue |
| Rotate view | Left-drag | One-finger drag |
| Roll view | Right-drag | Two-finger twist |
| Zoom | Scroll wheel | Pinch |
| Focus/recenter camera | Space | Focus button |
| Peek at solved clues | Hold `Alt` | Hold Peek button |

Additional controls and instructions are available in-game.

## Getting Started

**Requirements:** Node.js and npm.

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

