import type * as THREE from "three";
import { type Cell, Minesweeper3D } from "./game";
import { VolumetricRenderer, type PickHit } from "./renderer";
import { type ViewState } from "./boardView";
import { InputController } from "./inputController";
import { SoundController } from "./sound";

export type InputAction = "reveal" | "flag" | "chord";

export class GameController {
  public readonly game: Minesweeper3D;
  public readonly view: VolumetricRenderer;
  public readonly sound = new SoundController();

  private onStateChange: () => void;
  private coordDisplay = document.getElementById("coord-display");

  private viewState: ViewState = {
    hoveredCell: null,
    hoveredType: null,
    focusedCell: null,
    hintSourceCells: [],
    peekSolved: false,
  };

  // Optional hooks consumed by TutorialController
  public interactionGuard:
    | ((cell: Cell, action: InputAction) => boolean)
    | null = null;
  public focusGuard: ((cell: Cell | null) => boolean) | null = null;
  public onCameraUpdate: ((camera: THREE.PerspectiveCamera) => void) | null =
    null;
  public onRollDelta: ((delta: number) => void) | null = null;
  public onHoverChange:
    | ((cell: Cell | null, type: "cube" | "number" | null) => void)
    | null = null;
  public onPeekChange: ((peeking: boolean) => void) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    game: Minesweeper3D,
    onStateChange: () => void,
  ) {
    this.game = game;
    this.onStateChange = onStateChange;
    this.view = new VolumetricRenderer(canvas, game);

    this.view.onFrameCamera = (camera) => {
      this.onCameraUpdate?.(camera);
    };

    new InputController(canvas, this);
    this.buildBoard();
  }

  public isPlaying(): boolean {
    return this.game.status === "playing";
  }

  public buildBoard(): void {
    this.viewState = {
      hoveredCell: null,
      hoveredType: null,
      focusedCell: null,
      hintSourceCells: [],
      peekSolved: false,
    };
    this.updateCoordBadge(null);
    this.view.buildBoard(this.viewState);
    this.sound.playBoardEntrance(this.game.size);
  }

  public setBeacon(pos: { x: number; y: number; z: number } | null): void {
    this.view.setBeacon(pos);
  }

  public setHintSources(cells: Cell[]): void {
    this.viewState.hintSourceCells = cells;
    this.view.sync(this.viewState);
  }

  public getPivotTarget(): THREE.Vector3 {
    return this.view.getPivotTarget();
  }

  public pickCell(
    e: { clientX: number; clientY: number },
    ignoreForegroundNumbers = false,
  ): PickHit | null {
    return this.view.pickCell(e, ignoreForegroundNumbers);
  }

  public cancelTransitions(): void {
    this.view.cancelTransitions();
  }

  public handleRoll(deltaAngle: number): void {
    this.view.rollCamera(deltaAngle);
    this.onRollDelta?.(deltaAngle);
  }

  public setHover(cell: Cell | null, type: "cube" | "number" | null): void {
    if (
      this.viewState.hoveredCell === cell &&
      this.viewState.hoveredType === type
    ) {
      return;
    }

    this.viewState.hoveredCell = cell;
    this.viewState.hoveredType = type;
    this.updateCoordBadge(cell);
    this.view.sync(this.viewState);
    this.onHoverChange?.(cell, type);
  }

  public setPeekSolved(peeking: boolean): void {
    if (this.viewState.peekSolved === peeking) return;
    this.viewState.peekSolved = peeking;
    this.view.sync(this.viewState);
    this.onPeekChange?.(peeking);
  }

  public focusCell(cell: Cell | null): void {
    if (this.focusGuard && !this.focusGuard(cell)) return;

    this.viewState.focusedCell = cell;
    this.view.focusCameraOnCell(cell);
    this.view.sync(this.viewState);
  }

  public focusOrResetCamera(): void {
    const hovered = this.viewState.hoveredCell;
    const focused = this.viewState.focusedCell;

    const nextFocus = hovered && hovered !== focused ? hovered : null;
    this.focusCell(nextFocus);
  }

  public handleReveal(cell: Cell): void {
    if (!this.isPlaying() || cell.isRevealed || cell.isFlagged) return;
    if (this.interactionGuard && !this.interactionGuard(cell, "reveal")) return;

    const prevRevealed = this.countRevealed();
    this.game.reveal(cell.x, cell.y, cell.z);

    this.playOutcomeSound(false, this.countRevealed() - prevRevealed);
    this.view.sync(this.viewState);
    this.onStateChange();
  }

  public handleFlag(cell: Cell): boolean {
    if (!this.isPlaying() || cell.isRevealed) return false;
    if (this.interactionGuard && !this.interactionGuard(cell, "flag"))
      return false;

    this.game.toggleFlag(cell.x, cell.y, cell.z);

    this.sound.playFlag(cell.isFlagged);
    this.view.sync(this.viewState);
    this.onStateChange();
    return true;
  }

  public handleChord(cell: Cell): void {
    if (!this.isPlaying() || !cell.isRevealed) return;
    if (this.interactionGuard && !this.interactionGuard(cell, "chord")) return;

    const prevRevealed = this.countRevealed();
    const changed = this.game.chord(cell.x, cell.y, cell.z);
    if (!changed) return;

    this.playOutcomeSound(true, this.countRevealed() - prevRevealed);
    this.view.sync(this.viewState);
    this.onStateChange();
  }

  private playOutcomeSound(wasChord: boolean, newlyRevealed: number): void {
    if (this.game.status === "lost") {
      this.sound.playExplosion();
    } else if (this.game.status === "won") {
      this.sound.playWin();
    } else if (wasChord) {
      this.sound.playChord();
    } else {
      this.sound.playReveal(Math.max(1, newlyRevealed));
    }
  }

  private countRevealed(): number {
    let count = 0;
    for (let x = 0; x < this.game.size; x++) {
      for (let y = 0; y < this.game.size; y++) {
        for (let z = 0; z < this.game.size; z++) {
          if (this.game.grid[x][y][z].isRevealed) count++;
        }
      }
    }
    return count;
  }

  private updateCoordBadge(cell: Cell | null): void {
    if (!this.coordDisplay) return;
    if (!cell) {
      this.coordDisplay.classList.add("hidden");
      return;
    }
    this.coordDisplay.textContent = `(${cell.x}, ${cell.y}, ${cell.z})`;
    this.coordDisplay.classList.remove("hidden");
  }
}
