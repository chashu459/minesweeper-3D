import * as THREE from "three";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";

interface CameraTransition {
  active: boolean;
  elapsed: number;
  duration: number;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startUp: THREE.Vector3;
  endUp: THREE.Vector3;
}

export class CameraController {
  public static readonly DEFAULT_VIEW_DIR = new THREE.Vector3(
    0.75,
    0.5,
    1,
  ).normalize();

  public controls: TrackballControls;
  private camera: THREE.PerspectiveCamera;
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private boardSize = 5;
  private camAnim: CameraTransition | null = null;

  constructor(
    camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.renderer = renderer ?? null;

    this.controls = new TrackballControls(camera, canvas);
    this.controls.rotateSpeed = 3.2;
    this.controls.zoomSpeed = 1.4;
    this.controls.noPan = true;
    this.controls.noZoom = false;
    this.controls.minDistance = 2.0;
    this.controls.dynamicDampingFactor = 0.15;

    this.setupLighting(scene);

    this.handleResize();
    window.addEventListener("resize", () => this.handleResize());
    window.addEventListener("orientationchange", () => this.handleResize());
    window.visualViewport?.addEventListener("resize", () =>
      this.handleResize(),
    );
  }

  private setupLighting(scene: THREE.Scene): void {
    // Soft ambient base so interior pockets never crush to pure black
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.75));

    // Attach studio lights to the camera so shading stays consistent from any angle
    scene.add(this.camera);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(6, 10, 12);
    this.camera.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.45);
    rimLight.position.set(-8, -6, 6);
    this.camera.add(rimLight);
  }

  public setBoardSize(size: number): void {
    this.boardSize = size;
    this.controls.maxDistance = size * 5.5;
  }

  public handleResize(): void {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    if (width === 0 || height === 0) return;

    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(width, height, false);
    }

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.controls.handleResize();
  }

  public cancelTransition(): void {
    if (this.camAnim) {
      this.camAnim.active = false;
    }
  }

  public roll(deltaRad: number): void {
    const viewDir = new THREE.Vector3()
      .subVectors(this.controls.target, this.camera.position)
      .normalize();
    this.camera.up.applyAxisAngle(viewDir, deltaRad).normalize();
  }

  public reset(instant = false): void {
    this.handleResize();

    const endTarget = new THREE.Vector3(0, 0, 0);
    // Pull back slightly on tall portrait screens (e.g. iPhone 14 Pro) to eliminate wide-angle corner stretching
    const portraitScale =
      this.camera.aspect < 1
        ? 1 / Math.max(0.55, this.camera.aspect * 1.15)
        : 1;
    const dist = this.boardSize * 2.65 * portraitScale;

    const endPos =
      CameraController.DEFAULT_VIEW_DIR.clone().multiplyScalar(dist);
    const endUp = new THREE.Vector3(0, 1, 0);

    this.controls.maxDistance = this.boardSize * 5.5 * portraitScale;

    if (instant) {
      this.camAnim = null;
      this.controls.reset();
      this.camera.position.copy(endPos);
      this.camera.up.copy(endUp);
      this.controls.target.copy(endTarget);
      this.controls.update();
      return;
    }

    this.camAnim = {
      active: true,
      elapsed: 0,
      duration: 0.3,
      startTarget: this.controls.target.clone(),
      endTarget,
      startPos: this.camera.position.clone(),
      endPos,
      startUp: this.camera.up.clone(),
      endUp,
    };
  }

  public focusOrReset(targetPos: THREE.Vector3 | null): void {
    if (!targetPos) {
      this.unfocus();
      return;
    }

    const offset = new THREE.Vector3().subVectors(
      this.camera.position,
      this.controls.target,
    );
    const minFocusDist = 3.2;
    if (offset.length() < minFocusDist) {
      offset.normalize().multiplyScalar(minFocusDist);
    }

    this.camAnim = {
      active: true,
      elapsed: 0,
      duration: 0.26,
      startTarget: this.controls.target.clone(),
      endTarget: targetPos.clone(),
      startPos: this.camera.position.clone(),
      endPos: targetPos.clone().add(offset),
      startUp: this.camera.up.clone(),
      endUp: this.camera.up.clone(),
    };
  }

  public unfocus(): void {
    const endTarget = new THREE.Vector3(0, 0, 0);
    if (this.controls.target.lengthSq() < 0.0001) return;

    // Preserve current viewing angle, roll, and zoom distance while recentering pivot
    const offset = new THREE.Vector3().subVectors(
      this.camera.position,
      this.controls.target,
    );

    this.camAnim = {
      active: true,
      elapsed: 0,
      duration: 0.26,
      startTarget: this.controls.target.clone(),
      endTarget,
      startPos: this.camera.position.clone(),
      endPos: endTarget.clone().add(offset),
      startUp: this.camera.up.clone(),
      endUp: this.camera.up.clone(),
    };
  }

  public update(dt: number): void {
    if (this.camAnim?.active) {
      this.camAnim.elapsed += dt;
      const rawT = Math.min(this.camAnim.elapsed / this.camAnim.duration, 1);
      const t = 1 - Math.pow(1 - rawT, 3);

      this.controls.target.lerpVectors(
        this.camAnim.startTarget,
        this.camAnim.endTarget,
        t,
      );
      this.camera.position.lerpVectors(
        this.camAnim.startPos,
        this.camAnim.endPos,
        t,
      );
      this.camera.up
        .lerpVectors(this.camAnim.startUp, this.camAnim.endUp, t)
        .normalize();

      if (rawT >= 1) {
        this.camAnim.active = false;
      }
    }

    this.controls.update();
  }
}
