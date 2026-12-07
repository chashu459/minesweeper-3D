import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { type Cell, Minesweeper3D } from "./game";
import { CameraController } from "./cameraController";
import { BoardView, type ViewState } from "./boardView";
import { AnimationManager } from "./animationManager";
import { TutorialBeacon } from "./tutorialBeacon";

export interface PickHit {
  cell: Cell;
  type: "cube" | "number";
}

export class VolumetricRenderer {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly camCtrl: CameraController;
  public readonly board: BoardView;
  public readonly animations = new AnimationManager();
  public readonly beacon = new TutorialBeacon();

  private game: Minesweeper3D;
  private canvas: HTMLCanvasElement;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private lastTime = performance.now();

  public onFrameCamera?: (camera: THREE.PerspectiveCamera) => void;

  constructor(canvas: HTMLCanvasElement, game: Minesweeper3D) {
    this.canvas = canvas;
    this.game = game;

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
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.camCtrl = new CameraController(
      this.camera,
      canvas,
      this.scene,
      this.renderer,
    );
    this.board = new BoardView(game, this.animations);

    this.scene.add(this.board.group);
    this.scene.add(this.beacon.group);

    this.animate();
  }

  public buildBoard(viewState: ViewState): void {
    this.camCtrl.setBoardSize(this.game.size);
    this.camCtrl.reset(true);
    this.board.build();
    this.board.sync(viewState);
  }

  public sync(viewState: ViewState): void {
    this.board.sync(viewState);
  }

  public setBeacon(pos: { x: number; y: number; z: number } | null): void {
    if (!pos) {
      this.beacon.hide();
      return;
    }
    const worldPos = this.board.getCellPosition(pos.x, pos.y, pos.z);
    if (worldPos) {
      this.beacon.showAt(worldPos);
    }
  }

  public focusCameraOnCell(cell: Cell | null): void {
    if (!cell) {
      this.camCtrl.focusOrReset(null);
      return;
    }
    this.camCtrl.focusOrReset(
      this.board.getCellPosition(cell.x, cell.y, cell.z),
    );
  }

  public getPivotTarget(): THREE.Vector3 {
    return this.camCtrl.controls.target;
  }

  public rollCamera(deltaAngle: number): void {
    this.camCtrl.roll(deltaAngle);
  }

  public cancelTransitions(): void {
    this.camCtrl.cancelTransition();
  }

  public pickCell(
    e: { clientX: number; clientY: number },
    ignoreForegroundNumbers = false,
  ): PickHit | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    const targets: THREE.Object3D[] = ignoreForegroundNumbers
      ? this.board.getVisibleCubes()
      : [...this.board.getVisibleOrbShells(), ...this.board.getVisibleCubes()];

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj && obj.userData.x === undefined) {
      obj = obj.parent;
    }
    if (!obj) return null;

    const { x, y, z } = obj.userData;
    const cell = this.game.grid[x]?.[y]?.[z];
    if (!cell) return null;

    return {
      cell,
      type: cell.isRevealed ? "number" : "cube",
    };
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    this.camCtrl.update(dt);
    this.animations.update(dt, now, this.camera, {
      orbs: this.board.getOrbs(),
      flags: this.board.getFlags(),
    });

    this.beacon.update(now, this.camera);
    this.board.updateDepthCueing(
      this.camera.position,
      this.camCtrl.controls.target,
    );

    this.onFrameCamera?.(this.camera);
    this.renderer.render(this.scene, this.camera);
  };
}
