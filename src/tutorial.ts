import * as THREE from "three";
import { type Cell, Minesweeper3D } from "./game";
import { type InputAction, GameController } from "./gameController";
import { CameraController } from "./cameraController";

interface TutorialStep {
  title: string;
  body: string;
  mobileBody?: string;
  beacon?: { x: number; y: number; z: number };
  requireNext?: boolean;
  allowedAction?: (cell: Cell, action: InputAction) => boolean;
  allowedFocus?: (cell: Cell | null) => boolean;
  onEnter?: () => void;
  check: () => boolean;
}

export class TutorialController {
  public active = false;
  private stepIndex = 0;
  private stepDone = false;

  private game: Minesweeper3D;
  private controller: GameController;
  private onComplete: () => void;

  private banner = document.getElementById("tutorial-banner")!;
  private progressEl = document.getElementById("tutorial-progress")!;
  private titleEl = document.getElementById("tutorial-title")!;
  private bodyEl = document.getElementById("tutorial-body")!;
  private warningEl = document.getElementById("tutorial-warning")!;

  private nextBtn = document.getElementById(
    "tutorial-next",
  ) as HTMLButtonElement;
  private skipBtn = document.getElementById(
    "tutorial-skip",
  ) as HTMLButtonElement;
  private collapseBtn = document.getElementById(
    "tutorial-collapse",
  ) as HTMLButtonElement | null;
  private isCollapsed = false;

  private setCollapsed(collapsed: boolean): void {
    this.isCollapsed = collapsed;
    this.banner.classList.toggle("collapsed", collapsed);
    if (this.collapseBtn) {
      this.collapseBtn.textContent = collapsed ? "▾" : "▴";
    }
  }

  private latestCamPos = new THREE.Vector3();
  private startCamPos = new THREE.Vector3();
  private startCamDist = 0;
  private rollAccum = 0;
  private hoveredComparisonClue = false;
  private peeked = false;

  private steps: TutorialStep[];

  constructor(
    game: Minesweeper3D,
    controller: GameController,
    onComplete: () => void,
  ) {
    this.game = game;
    this.controller = controller;
    this.onComplete = onComplete;

    this.steps = [
      {
        title: "Welcome to 3D Minesweeper",
        body: "Mines hide inside a solid <strong>5×5×5 cube</strong>—each cell has up to <strong>26 neighbors</strong> in 3D space. Click <strong>Next</strong> to learn the controls.",
        mobileBody:
          "Mines hide inside a solid <strong>5×5×5 cube</strong>—each cell has up to <strong>26 neighbors</strong> in 3D space. Tap <strong>Next</strong> to learn the controls.",
        requireNext: true,
        check: () => true,
      },
      {
        title: "Orbit the Cube",
        body: "<strong>Left-click and drag</strong> anywhere to rotate 360° around the cube.",
        mobileBody:
          "<strong>Drag with one finger</strong> anywhere to rotate 360° around the cube.",
        onEnter: () => this.snapshotCamera(),
        check: () => this.getOrbitAngle() > 0.55,
      },
      {
        title: "Zoom In & Out",
        body: "<strong>Scroll your mouse wheel</strong> to zoom closer and farther.",
        mobileBody:
          "<strong>Pinch with two fingers</strong> to zoom closer and farther.",
        onEnter: () => this.snapshotCamera(),
        check: () => Math.abs(this.getCamDist() - this.startCamDist) > 1.8,
      },
      {
        title: "Roll the Orientation",
        body: "<strong>Right-click and drag</strong> to roll the cube’s tilt.",
        mobileBody:
          "<strong>Twist with two fingers</strong> to roll the cube’s tilt.",
        onEnter: () => {
          this.rollAccum = 0;
        },
        check: () => this.rollAccum > 0.45,
      },
      {
        title: "Focus on a Cube",
        body: "Point at the highlighted front-center block and press <strong>Space</strong> to turn it <strong>amber</strong> and lock your orbit pivot.",
        mobileBody:
          "Tap <strong>🎯 Focus</strong> below, then <strong>tap the highlighted front-center block</strong> to turn it <strong>amber</strong> and lock your orbit pivot.",
        beacon: { x: 2, y: 2, z: 4 },
        allowedFocus: (c) => c !== null && c.x === 2 && c.y === 2 && c.z === 4,
        check: () => this.isPivotAt(2, 2, 4),
      },
      {
        title: "Orbit Around Focus",
        body: "<strong>Left-drag</strong> to orbit around the <strong>amber</strong> block and see its <strong>pale-yellow</strong> 3×3×3 neighborhood, then click <strong>Next</strong>.",
        mobileBody:
          "<strong>Drag with one finger</strong> to orbit around the <strong>amber</strong> block and see its <strong>pale-yellow</strong> 3×3×3 neighborhood, then tap <strong>Next</strong>.",
        beacon: { x: 2, y: 2, z: 4 },
        requireNext: true,
        onEnter: () => this.snapshotCamera(),
        check: () => this.getOrbitAngle() > 0.5,
      },
      {
        title: "Shift Focus to a Corner",
        body: "Point at the highlighted corner block and press <strong>Space</strong> to move your pivot there.",
        mobileBody:
          "Tap <strong>🎯 Focus</strong> below, then <strong>tap the highlighted corner block</strong> to move your pivot there.",
        beacon: { x: 4, y: 4, z: 4 },
        allowedFocus: (c) => c !== null && c.x === 4 && c.y === 4 && c.z === 4,
        check: () => this.isPivotAt(4, 4, 4),
      },
      {
        title: "Orbit Around the Corner",
        body: "<strong>Left-drag</strong> to see how your camera now pivots smoothly around the corner block, then click <strong>Next</strong>.",
        mobileBody:
          "<strong>Drag with one finger</strong> to see how your camera now pivots smoothly around the corner block, then tap <strong>Next</strong>.",
        beacon: { x: 4, y: 4, z: 4 },
        requireNext: true,
        onEnter: () => this.snapshotCamera(),
        check: () => this.getOrbitAngle() > 0.5,
      },
      {
        title: "Unfocus & Recenter",
        body: "Point at <strong>empty space</strong> (or the focused corner block) and press <strong>Space</strong> to recenter your pivot.",
        mobileBody:
          "Tap <strong>🎯 Focus</strong> below, then <strong>tap empty space</strong> (or tap the button again) to recenter your pivot.",
        allowedFocus: (c) => c === null,
        check: () => this.controller.getPivotTarget().lengthSq() < 0.01,
      },
      {
        title: "Start Sweeping for Mines",
        body: "<strong>Left-click</strong> the highlighted front-center block to carve open a 3D cavern of glass clue orbs.",
        mobileBody:
          "<strong>Tap</strong> the highlighted front-center block to carve open a 3D cavern of glass clue orbs.",
        beacon: { x: 2, y: 2, z: 4 },
        allowedAction: (c, a) =>
          a === "reveal" && c.x === 2 && c.y === 2 && c.z === 4,
        check: () => this.game.grid[2][2][4].isRevealed,
      },
      {
        title: "Focus on an Orb",
        body: "Point at the <strong>“1” orb</strong> and press <strong>Space</strong> to surround it with <strong>golden atomic rings</strong> and <strong>pale-yellow</strong> neighbors.",
        mobileBody:
          "Tap <strong>🎯 Focus</strong>, then <strong>tap the “1” orb</strong> to surround it with <strong>golden atomic rings</strong> and <strong>pale-yellow</strong> neighbors.",
        beacon: { x: 2, y: 2, z: 3 },
        allowedFocus: (c) => c !== null && c.x === 2 && c.y === 2 && c.z === 3,
        check: () => this.isPivotAt(2, 2, 3),
      },
      {
        title: "Compare with a Neighbor",
        body: "Hover over the <strong>“2” orb</strong> below it—shared neighbors turn <strong>lime-green</strong> where <strong>teal</strong> hover meets <strong>yellow</strong> focus!",
        mobileBody:
          "<strong>Tap the “2” orb</strong> below it—shared neighbors turn <strong>lime-green</strong> where <strong>teal</strong> inspection meets <strong>yellow</strong> focus!",
        beacon: { x: 2, y: 1, z: 2 },
        requireNext: true,
        onEnter: () => {
          this.hoveredComparisonClue = false;
        },
        check: () => this.hoveredComparisonClue,
      },
      {
        title: "Flag a Mine",
        body: "That <strong>“1” orb</strong> touches only one unrevealed cube. <strong>Right-click</strong> it to place a flag!",
        mobileBody:
          "That <strong>“1” orb</strong> touches only one unrevealed cube. <strong>Press and hold</strong> it to place a flag!",
        beacon: { x: 1, y: 1, z: 2 },
        allowedAction: (c, a) =>
          a === "flag" && c.x === 1 && c.y === 1 && c.z === 2,
        check: () => this.game.grid[1][1][2].isFlagged,
      },
      {
        title: "3D Chording",
        body: "The <strong>“1” orb</strong> turned <strong>bright white</strong>! <strong>Double-click</strong> it to clear all remaining safe neighbors at once.",
        mobileBody:
          "The <strong>“1” orb</strong> turned <strong>bright white</strong>! <strong>Double-tap</strong> it to clear all remaining safe neighbors at once.",
        beacon: { x: 0, y: 0, z: 3 },
        allowedAction: (c, a) =>
          a === "chord" && c.x === 0 && c.y === 0 && c.z === 3,
        check: () =>
          this.game
            .getNeighbors(0, 0, 3)
            .every((n) => n.isRevealed || n.isFlagged),
      },
      {
        title: "Peek at Solved Clues",
        body: "Completed orbs hide automatically to keep tunnels clear. Hold <strong>Alt</strong> to inspect them, then click <strong>Next</strong>.",
        mobileBody:
          "Completed orbs hide automatically to keep tunnels clear. Tap <strong>👁 Peek Solved</strong> below to inspect them, then tap <strong>Next</strong>.",
        requireNext: true,
        onEnter: () => {
          this.peeked = false;
        },
        check: () => this.peeked,
      },
      {
        title: "Clear the Remaining Mines",
        body: "The board is now <strong>unlocked</strong>—<strong>3 mines</strong> remain hidden across the board. Use <strong>focus</strong>, <strong>clue comparison</strong>, and <strong>chording</strong> to win!",
        allowedAction: () => true,
        allowedFocus: () => true,
        check: () => this.game.status === "won",
      },
    ];

    this.nextBtn.addEventListener("click", () => {
      if (this.active && this.stepDone) {
        this.advance();
      }
    });

    this.collapseBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.setCollapsed(!this.isCollapsed);
    });

    this.skipBtn.addEventListener("click", () => this.stop(true));
  }

  public start(): void {
    this.active = true;
    this.stepIndex = 0;
    this.stepDone = false;

    this.game.loadTutorial();
    this.controller.buildBoard();
    this.bindHooks();

    this.banner.classList.remove("hidden");
    this.enterStep(0);
  }

  public stop(triggerComplete = false): void {
    if (!this.active) return;
    this.active = false;
    this.banner.classList.add("hidden");
    this.clearWarning();
    this.controller.setBeacon(null);
    this.unbindHooks();
    if (triggerComplete) this.onComplete();
  }

  private bindHooks(): void {
    // Strictly block any reveal/flag/chord action unless explicitly allowed by the active step
    this.controller.interactionGuard = (cell, action) => {
      const step = this.steps[this.stepIndex];
      if (!step?.allowedAction) return false;

      if (!step.allowedAction(cell, action)) {
        return false;
      }

      // Never allow losing in the tutorial: catch mine reveals and explain why it's a bomb
      if (action === "reveal" && cell.isMine) {
        this.warnMineTap(cell);
        return false;
      }

      this.clearWarning();
      return true;
    };

    // Strictly block any focus/unfocus action unless explicitly allowed by the active step
    this.controller.focusGuard = (cell) => {
      const step = this.steps[this.stepIndex];
      if (!step?.allowedFocus) return false;
      return step.allowedFocus(cell);
    };

    this.controller.onCameraUpdate = (camera) => {
      this.latestCamPos.copy(camera.position);
      this.evaluate();
    };

    this.controller.onRollDelta = (delta) => {
      this.rollAccum += Math.abs(delta);
      this.evaluate();
    };

    this.controller.onHoverChange = (cell, type) => {
      if (
        cell &&
        type === "number" &&
        cell.x === 2 &&
        cell.y === 1 &&
        cell.z === 2
      ) {
        this.hoveredComparisonClue = true;
      }
      this.evaluate();
    };

    this.controller.onPeekChange = (peeking) => {
      if (peeking) this.peeked = true;
      this.evaluate();
    };
  }

  private unbindHooks(): void {
    this.controller.interactionGuard = null;
    this.controller.focusGuard = null;
    this.controller.onCameraUpdate = null;
    this.controller.onRollDelta = null;
    this.controller.onHoverChange = null;
    this.controller.onPeekChange = null;
  }

  private enterStep(idx: number): void {
    this.stepIndex = idx;
    this.stepDone = false;

    const step = this.steps[idx];
    if (!step) {
      this.stop(true);
      return;
    }

    step.onEnter?.();
    this.controller.setBeacon(step.beacon ?? null);

    const isMobile =
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0;

    this.progressEl.textContent = `${idx + 1} / ${this.steps.length}`;
    this.titleEl.textContent = step.title;
    this.bodyEl.innerHTML =
      isMobile && step.mobileBody ? step.mobileBody : step.body;

    if (step.requireNext) {
      this.nextBtn.classList.remove("hidden");
      this.nextBtn.disabled = true;
    } else {
      this.nextBtn.classList.add("hidden");
    }

    this.clearWarning();
    this.setCollapsed(false);
    this.evaluate();
  }

  public evaluate(): void {
    if (!this.active) return;
    const step = this.steps[this.stepIndex];
    if (!step) return;

    if (!this.stepDone && step.check()) {
      this.stepDone = true;
      if (step.requireNext) {
        this.nextBtn.disabled = false;
      } else {
        setTimeout(() => {
          if (this.active && this.steps[this.stepIndex] === step) {
            this.advance();
          }
        }, 420);
      }
    }
  }

  private advance(): void {
    if (this.stepIndex + 1 >= this.steps.length) {
      this.stop(true);
    } else {
      this.enterStep(this.stepIndex + 1);
    }
  }

  private snapshotCamera(): void {
    if (this.latestCamPos.lengthSq() === 0) {
      this.latestCamPos
        .copy(CameraController.DEFAULT_VIEW_DIR)
        .multiplyScalar(this.game.size * 2.65);
    }
    const pivot = this.controller.getPivotTarget();
    this.startCamPos.copy(this.latestCamPos);
    this.startCamDist = this.latestCamPos.distanceTo(pivot);
  }

  private getOrbitAngle(): number {
    const pivot = this.controller.getPivotTarget();
    const curDir = this.latestCamPos.clone().sub(pivot).normalize();
    const startDir = this.startCamPos.clone().sub(pivot).normalize();
    return curDir.angleTo(startDir);
  }

  private getCamDist(): number {
    return this.latestCamPos.distanceTo(this.controller.getPivotTarget());
  }

  private isPivotAt(x: number, y: number, z: number): boolean {
    const offset = ((this.game.size - 1) * 1.28) / 2;
    const expected = new THREE.Vector3(
      x * 1.28 - offset,
      y * 1.28 - offset,
      z * 1.28 - offset,
    );
    return this.controller.getPivotTarget().distanceTo(expected) < 0.05;
  }

  private clearWarning(): void {
    this.warningEl.classList.add("hidden");
    this.warningEl.innerHTML = "";
  }

  private warnMineTap(mineCell: Cell): void {
    this.setCollapsed(false);

    const isMobile =
      window.matchMedia("(pointer: coarse)").matches ||
      navigator.maxTouchPoints > 0;
    const flagVerb = isMobile ? "press and hold" : "right-click";

    // Find an adjacent revealed clue orb to explain how the player can deduce this mine
    const revealedClues = this.game
      .getNeighbors(mineCell.x, mineCell.y, mineCell.z)
      .filter((n) => n.isRevealed && !n.isMine && n.adjacentMines > 0);

    let explanation = `Check the neighboring glass clue orbs—their counts show a mine is hiding at <strong>(${mineCell.x}, ${mineCell.y}, ${mineCell.z})</strong>.`;

    if (revealedClues.length > 0) {
      // Pick the clue with the fewest remaining unrevealed neighbors for the clearest explanation
      revealedClues.sort((a, b) => {
        const remA = this.game
          .getNeighbors(a.x, a.y, a.z)
          .filter((n) => !n.isRevealed).length;
        const remB = this.game
          .getNeighbors(b.x, b.y, b.z)
          .filter((n) => !n.isRevealed).length;
        return remA - remB;
      });

      const clue = revealedClues[0];
      const neighbors = this.game.getNeighbors(clue.x, clue.y, clue.z);
      const flagged = neighbors.filter((n) => n.isFlagged).length;
      const unflaggedUnknown = neighbors.filter(
        (n) => !n.isRevealed && !n.isFlagged,
      ).length;
      const minesLeft = Math.max(1, clue.adjacentMines - flagged);

      if (minesLeft === unflaggedUnknown) {
        explanation = `Look at the <strong>“${clue.adjacentMines}” orb at (${clue.x}, ${clue.y}, ${clue.z})</strong>: it still needs <strong>${minesLeft}</strong> mine(s) and only has <strong>${unflaggedUnknown}</strong> unrevealed neighbor(s) left, so <strong>(${mineCell.x}, ${mineCell.y}, ${mineCell.z})</strong> must be a bomb!`;
      } else {
        explanation = `Look at the <strong>“${clue.adjacentMines}” orb at (${clue.x}, ${clue.y}, ${clue.z})</strong>: it touches <strong>${clue.adjacentMines}</strong> mine(s) across its 26 neighbors, and <strong>(${mineCell.x}, ${mineCell.y}, ${mineCell.z})</strong> is one of them!`;
      }
    }

    this.warningEl.innerHTML = `⚠️ <strong>Careful—that’s a bomb!</strong> ${explanation} Try to <strong>${flagVerb}</strong> it instead.`;
    this.warningEl.classList.remove("hidden");
  }
}
