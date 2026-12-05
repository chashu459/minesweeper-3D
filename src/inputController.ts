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

  private touchFocusMode = false;
  private touchPeekMode = false;
  private focusBtn = document.getElementById(
    "touch-focus-btn",
  ) as HTMLButtonElement | null;
  private peekBtn = document.getElementById(
    "touch-peek-btn",
  ) as HTMLButtonElement | null;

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

  private setTouchFocusMode(active: boolean): void {
    this.touchFocusMode = active;
    if (this.focusBtn) {
      this.focusBtn.classList.toggle("active", active);
      this.focusBtn.textContent = active
        ? "🎯 Tap Cell (or Tap again to Clear)"
        : "🎯 Focus";
    }
  }

  private setTouchPeekMode(active: boolean): void {
    this.touchPeekMode = active;
    this.renderer.setPeekSolved(active);
    if (this.peekBtn) {
      this.peekBtn.classList.toggle("active", active);
      this.peekBtn.textContent = active ? "👁 Peeking: ON" : "👁 Peek Solved";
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
          this.renderer.setHover(null, null);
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

      if (e.pointerType === "touch") {
        this.handleTouchPointerUp(e);
        return;
      }

      if (!this.renderer.isPlaying()) return;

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
          this.renderer.setHover(null, null);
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

    // Hold Alt on desktop to peek at resolved clues
    window.addEventListener("keydown", (e) => {
      if (e.key === "Alt") {
        e.preventDefault();
        this.renderer.setPeekSolved(true);
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "Alt" && !this.touchPeekMode) {
        this.renderer.setPeekSolved(false);
      }
    });

    window.addEventListener("blur", () => {
      if (!this.touchPeekMode) {
        this.renderer.setPeekSolved(false);
      }
      this.isRightDragging = false;
    });

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    // Touch Focus Mode toggle pill
    this.focusBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (this.touchFocusMode) {
        this.renderer.focusCell(null);
        this.setTouchFocusMode(false);
      } else {
        this.setTouchFocusMode(true);
      }
    });

    // Touch Peek Solved toggle pill
    this.peekBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setTouchPeekMode(!this.touchPeekMode);
    });
  }

  private handleTouchPointerDown(e: PointerEvent): void {
    this.didLongPress = false;
    this.clearLongPress();

    if (!e.isPrimary || this.touchFocusMode || !this.renderer.isPlaying()) {
      return;
    }

    const hit = this.renderer.pickCell(e, true);
    if (!hit) return;

    this.longPressTimer = window.setTimeout(() => {
      this.longPressTimer = null;
      if (!this.renderer.isPlaying() || hit.cell.isRevealed) return;

      if (this.renderer.handleFlag(hit.cell)) {
        this.didLongPress = true;
        this.renderer.setHover(null, null);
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

    // 1. Touch Focus Mode intercepts single-tap (works even during camera-only tutorial steps)
    if (this.touchFocusMode) {
      this.renderer.focusCell(hit ? hit.cell : null);
      this.setTouchFocusMode(false);
      this.renderer.setHover(null, null);
      return;
    }

    if (!this.renderer.isPlaying()) return;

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
        this.renderer.setHover(null, null);
      }
      return;
    }

    this.renderer.setHover(null, null);
    this.renderer.handleReveal(hit.cell);
  }
}
