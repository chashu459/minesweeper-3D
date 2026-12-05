import { type Cell } from "./game";
import { type VolumetricRenderer } from "./renderer";

export class InputController {
  private canvas: HTMLCanvasElement;
  private renderer: VolumetricRenderer;

  private downPos = { x: 0, y: 0 };
  private isRightDragging = false;
  private prevMouseX = 0;

  private longPressTimer: number | null = null;
  private didLongPress = false;
  private lastTapTime = 0;
  private lastTapCell: Cell | null = null;
  private prevTouchAngle: number | null = null;

  constructor(canvas: HTMLCanvasElement, renderer: VolumetricRenderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.bindEvents();
  }

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private bindEvents(): void {
    this.canvas.addEventListener("pointerdown", (e) => {
      this.renderer.cancelTransitions();
      this.downPos = { x: e.clientX, y: e.clientY };

      if (e.pointerType === "touch") {
        this.handleTouchPointerDown(e);
        return;
      }

      if (e.button === 2) {
        this.isRightDragging = true;
        this.prevMouseX = e.clientX;
      }
    });

    this.canvas.addEventListener(
      "wheel",
      () => {
        this.renderer.cancelTransitions();
      },
      { passive: true },
    );

    this.canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") {
        if (
          Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 8
        ) {
          this.clearLongPress();
        }
        return;
      }

      if (this.isRightDragging) {
        const deltaAngle = (e.clientX - this.prevMouseX) * 0.008;
        this.prevMouseX = e.clientX;
        this.renderer.handleRoll(deltaAngle);
        return;
      }

      const hit = this.renderer.pickCell(e);
      this.renderer.setHover(hit ? hit.cell : null, hit ? hit.type : null);
    });

    this.canvas.addEventListener("pointerup", (e) => {
      this.clearLongPress();
      if (e.button === 2) this.isRightDragging = false;
      if (!this.renderer.isPlaying()) return;

      if (e.pointerType === "touch") {
        this.handleTouchPointerUp(e);
        return;
      }

      if (
        Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 5
      )
        return;

      const hit = this.renderer.pickCell(e, e.button === 2);
      if (!hit) return;

      if (hit.type === "number") {
        if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
          this.renderer.handleChord(hit.cell);
        }
        return;
      }

      if (e.button === 2) {
        this.renderer.handleFlag(hit.cell);
      } else if (e.button === 0) {
        this.renderer.handleReveal(hit.cell);
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (e.button === 2) this.isRightDragging = false;
    });

    this.canvas.addEventListener("dblclick", (e) => {
      if (!this.renderer.isPlaying()) return;
      const hit = this.renderer.pickCell(e);
      if (hit?.type === "number") {
        this.renderer.handleChord(hit.cell);
      }
    });

    // Two-finger twist gesture to roll camera orientation on touchscreens
    this.canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length >= 2) {
          this.clearLongPress();
          const dx = e.touches[1].clientX - e.touches[0].clientX;
          const dy = e.touches[1].clientY - e.touches[0].clientY;
          this.prevTouchAngle = Math.atan2(dy, dx);
        }
      },
      { passive: true },
    );

    this.canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 2 && this.prevTouchAngle !== null) {
          const dx = e.touches[1].clientX - e.touches[0].clientX;
          const dy = e.touches[1].clientY - e.touches[0].clientY;
          const angle = Math.atan2(dy, dx);
          let delta = angle - this.prevTouchAngle;

          if (delta > Math.PI) delta -= Math.PI * 2;
          if (delta < -Math.PI) delta += Math.PI * 2;

          this.prevTouchAngle = angle;
          this.renderer.handleRoll(-delta);
        }
      },
      { passive: true },
    );

    this.canvas.addEventListener(
      "touchend",
      () => {
        if (this.prevTouchAngle !== null) {
          this.prevTouchAngle = null;
        }
      },
      { passive: true },
    );

    // Hold Alt to peek at resolved clues
    window.addEventListener("keydown", (e) => {
      if (e.key === "Alt") {
        e.preventDefault();
        this.renderer.setPeekSolved(true);
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "Alt") {
        this.renderer.setPeekSolved(false);
      }
    });

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private handleTouchPointerDown(e: PointerEvent): void {
    this.didLongPress = false;
    this.clearLongPress();

    if (!this.renderer.isPlaying() || !e.isPrimary) return;

    const hit = this.renderer.pickCell(e, true);
    if (!hit) return;

    this.renderer.setHover(hit.cell, hit.type);

    this.longPressTimer = window.setTimeout(() => {
      this.longPressTimer = null;
      if (!this.renderer.isPlaying() || hit.cell.isRevealed) return;

      if (this.renderer.handleFlag(hit.cell)) {
        this.didLongPress = true;
        navigator.vibrate?.(25);
      }
    }, 420);
  }

  private handleTouchPointerUp(e: PointerEvent): void {
    if (this.didLongPress) {
      this.didLongPress = false;
      return;
    }

    if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 8)
      return;

    const hit = this.renderer.pickCell(e);
    if (!hit) {
      this.renderer.setHover(null, null);
      return;
    }

    const now = performance.now();
    const isDoubleTap =
      this.lastTapCell === hit.cell && now - this.lastTapTime < 350;
    this.lastTapTime = now;
    this.lastTapCell = hit.cell;

    if (hit.type === "number") {
      this.renderer.setHover(hit.cell, "number");
      if (isDoubleTap) {
        this.renderer.handleChord(hit.cell);
      }
      return;
    }

    this.renderer.handleReveal(hit.cell);
  }
}
