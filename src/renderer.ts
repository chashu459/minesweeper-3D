import * as THREE from "three";
import { type Cell, Minesweeper3D } from "./game";
import { CameraController } from "./cameraController";
import { TweenManager } from "./tweenManager";
import { SoundManager } from "./sound";
import { InputController } from "./inputController";
import { BoardView, type ViewState } from "./boardView";
import { TutorialBeacon } from "./tutorialBeacon";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type InputAction = "reveal" | "flag" | "chord";

export class VolumetricRenderer {
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private camCtrl: CameraController;
  private tweens = new TweenManager();
  private board: BoardView;
  private beacon = new TutorialBeacon();
  public sound = new SoundManager();

  // Generic hooks for independent TutorialController
  public interactionGuard:
    | ((cell: Cell, action: InputAction) => boolean)
    | null = null;
  public focusGuard: ((cell: Cell | null) => boolean) | null = null;

  public onHoverChange:
    | ((cell: Cell | null, type: "cube" | "number" | null) => void)
    | null = null;
  public onCameraUpdate: ((camera: THREE.PerspectiveCamera) => void) | null =
    null;
  public onRollDelta: ((angleRad: number) => void) | null = null;
  public onPeekChange: ((peeking: boolean) => void) | null = null;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private game: Minesweeper3D;
  private onStateChange: () => void;

  private coordEl = document.getElementById("coord-display");

  private viewState: ViewState = {
    hoveredCell: null,
    hoveredType: null,
    focusedCell: null,
    hintSourceCells: [],
    peekSolved: false,
  };

  private lastFrameTime = performance.now();

  constructor(
    canvas: HTMLCanvasElement,
    game: Minesweeper3D,
    onStateChange: () => void,
  ) {
    this.game = game;
    this.onStateChange = onStateChange;

    this.scene.background = new THREE.Color(0x1e293b);
    this.scene.fog = new THREE.FogExp2(0x1e293b, 0.022);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.scene.environmentIntensity = 0.65; // Soft, balanced studio reflections without blowing out colors
    pmrem.dispose();

    this.camCtrl = new CameraController(this.camera, canvas, this.scene);
    this.board = new BoardView(game, this.tweens);

    this.scene.add(this.board.group);
    this.scene.add(this.beacon.group);

    new InputController(canvas, this);

    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.camCtrl.handleResize();
    });

    this.buildBoard();
    this.animate();
  }

  public isPlaying(): boolean {
    return this.game.status === "playing";
  }

  public cancelTransitions(): void {
    this.camCtrl.cancelTransition();
    this.tweens.finishEntrance();
  }

  public resetCamera(): void {
    this.viewState.focusedCell = null;
    this.camCtrl.reset(false);
    this.board.sync(this.viewState);
  }
  public focusOrResetCamera(): void {
    const hovered = this.viewState.hoveredCell;
    const nextFocus =
      !hovered || this.viewState.focusedCell === hovered ? null : hovered;

    if (this.focusGuard && !this.focusGuard(nextFocus)) return;

    if (!nextFocus) {
      this.viewState.focusedCell = null;
      this.camCtrl.focusOrReset(null);
      this.board.sync(this.viewState);
      return;
    }

    this.viewState.focusedCell = nextFocus;
    this.camCtrl.focusOrReset(
      this.board.getCellPosition(nextFocus.x, nextFocus.y, nextFocus.z),
    );
    this.board.sync(this.viewState);
  }

  public getPivotTarget(): THREE.Vector3 {
    return this.camCtrl.controls.target;
  }

  public setBeacon(coords: { x: number; y: number; z: number } | null): void {
    this.beacon.setPosition(
      coords ? this.board.getCellPosition(coords.x, coords.y, coords.z) : null,
    );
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

    if (this.coordEl) {
      if (cell) {
        this.coordEl.textContent = `(${cell.x}, ${cell.y}, ${cell.z})`;
        this.coordEl.classList.remove("hidden");
      } else {
        this.coordEl.classList.add("hidden");
      }
    }

    this.board.sync(this.viewState);
    this.onHoverChange?.(cell, type);
  }

  public setPeekSolved(peeking: boolean): void {
    if (this.viewState.peekSolved === peeking) return;
    this.viewState.peekSolved = peeking;
    this.board.sync(this.viewState);
    this.onPeekChange?.(peeking);
  }

  public handleRoll(deltaRad: number): void {
    this.camCtrl.roll(deltaRad);
    this.onRollDelta?.(deltaRad);
  }

  public handleReveal(cell: Cell): boolean {
    if (this.interactionGuard && !this.interactionGuard(cell, "reveal"))
      return false;
    const prevRevealed = this.countRevealed();
    this.game.reveal(cell.x, cell.y, cell.z);
    this.playOutcomeSound(false, prevRevealed);
    this.board.sync(this.viewState);
    this.onStateChange();
    return true;
  }

  public handleFlag(cell: Cell): boolean {
    if (this.interactionGuard && !this.interactionGuard(cell, "flag"))
      return false;
    const before = cell.isFlagged;
    this.game.toggleFlag(cell.x, cell.y, cell.z);
    if (cell.isFlagged !== before) {
      this.sound.playFlag(cell.isFlagged);
      this.board.sync(this.viewState);
      this.onStateChange();
      return true;
    }
    return false;
  }

  public handleChord(cell: Cell): boolean {
    if (this.interactionGuard && !this.interactionGuard(cell, "chord"))
      return false;
    if (this.game.chord(cell.x, cell.y, cell.z)) {
      this.playOutcomeSound(true);
      this.board.sync(this.viewState);
      this.onStateChange();
      return true;
    }
    return false;
  }

  public pickCell(
    e: MouseEvent,
    cubesOnly = false,
  ): { cell: Cell; type: "cube" | "number" } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const nearestCube = this.raycaster.intersectObjects(
      this.board.getVisibleCubes(),
      false,
    )[0];
    if (cubesOnly) {
      if (!nearestCube) return null;
      const { x, y, z } = nearestCube.object.userData;
      return { cell: this.game.grid[x][y][z], type: "cube" };
    }

    const nearestOrb = this.raycaster.intersectObjects(
      this.board.getVisibleOrbShells(),
      false,
    )[0];
    if (!nearestCube && !nearestOrb) return null;

    if (
      nearestOrb &&
      (!nearestCube || nearestOrb.distance < nearestCube.distance)
    ) {
      const { x, y, z } = nearestOrb.object.userData;
      return { cell: this.game.grid[x][y][z], type: "number" };
    }

    const { x, y, z } = nearestCube.object.userData;
    return { cell: this.game.grid[x][y][z], type: "cube" };
  }

  public focusCell(cell: Cell | null): void {
    if (this.focusGuard && !this.focusGuard(cell)) return;

    if (!cell) {
      this.viewState.focusedCell = null;
      this.camCtrl.focusOrReset(null);
      this.board.sync(this.viewState);
      return;
    }

    this.viewState.focusedCell = cell;
    this.camCtrl.focusOrReset(
      this.board.getCellPosition(cell.x, cell.y, cell.z),
    );
    this.board.sync(this.viewState);
  }

  public setHintSources(cells: Cell[]): void {
    this.viewState.hintSourceCells = cells;
    this.board.sync(this.viewState);
  }

  public buildBoard(): void {
    this.tweens.clear();
    this.viewState = {
      hoveredCell: null,
      hoveredType: null,
      focusedCell: null,
      hintSourceCells: [],
      peekSolved: false,
    };
    this.beacon.setPosition(null);

    this.board.build();
    this.camCtrl.setBoardSize(this.game.size);
    this.camCtrl.reset(true);
    this.board.sync(this.viewState);

    this.tweens.startEntrance(
      this.board.group,
      this.board.cubeMeshes,
      this.board.wireframeMeshes,
    );
    this.sound.playBoardEntrance(this.game.size);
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

  private playOutcomeSound(wasChord: boolean, prevRevealedCount = 0): void {
    if (this.game.status === "lost") this.sound.playExplosion();
    else if (this.game.status === "won") this.sound.playWin();
    else if (wasChord) this.sound.playChord();
    else
      this.sound.playReveal(
        Math.max(1, this.countRevealed() - prevRevealedCount),
      );
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastFrameTime) / 1000, 0.1);
    this.lastFrameTime = now;

    this.camCtrl.update(dt);
    this.onCameraUpdate?.(this.camera);

    this.tweens.update(dt);
    this.tweens.updateOrbs(this.board.clueOrbs.values(), this.camera, dt, now);
    this.tweens.updateFlags(this.board.flagBeacons.values(), now);

    this.board.updateDepthCueing(
      this.camera.position,
      this.camCtrl.controls.target,
    );
    this.beacon.update(now, this.camera.quaternion);

    this.renderer.render(this.scene, this.camera);
  };
}
