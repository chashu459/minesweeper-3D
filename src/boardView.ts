import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { type Cell, Minesweeper3D } from "./game";
import {
  type ClueState,
  type OrbHighlight,
  CUBE_MATERIALS,
  LINE_MATERIALS,
  createClueOrb,
  setClueOrbHighlight,
  updateClueOrb,
} from "./materials";
import { AnimationManager } from "./animationManager";

export interface ViewState {
  hoveredCell: Cell | null;
  hoveredType: "cube" | "number" | null;
  focusedCell: Cell | null;
  hintSourceCells: Cell[];
  peekSolved: boolean;
}

export class BoardView {
  public readonly group = new THREE.Group();
  public cubeMeshes: THREE.Mesh[][][] = [];
  public wireframeMeshes: THREE.LineSegments[][][] = [];
  public clueOrbs = new Map<string, THREE.Group>();
  public flagBeacons = new Map<string, THREE.Group>();

  private game: Minesweeper3D;
  private animations: AnimationManager;
  private spacing = 1.28;

  private prevRevealed = new Set<string>();
  private prevFlagged = new Set<string>();

  constructor(game: Minesweeper3D, animations: AnimationManager) {
    this.game = game;
    this.animations = animations;
  }

  public getOrbs(): Iterable<THREE.Group> {
    return this.clueOrbs.values();
  }

  public getFlags(): Iterable<THREE.Group> {
    return this.flagBeacons.values();
  }

  public getCellPosition(
    x: number,
    y: number,
    z: number,
  ): THREE.Vector3 | null {
    return this.cubeMeshes[x]?.[y]?.[z]?.position ?? null;
  }

  public getVisibleCubes(): THREE.Object3D[] {
    return this.group.children.filter(
      (obj) => obj instanceof THREE.Mesh && obj.visible,
    );
  }

  public getVisibleOrbShells(): THREE.Object3D[] {
    const shells: THREE.Object3D[] = [];
    for (const orb of this.clueOrbs.values()) {
      if (!orb.visible) continue;
      const shell = orb.getObjectByName("orb-shell");
      if (shell) shells.push(shell);
    }
    return shells;
  }

  public build(): void {
    for (const orb of this.clueOrbs.values()) {
      const shell = orb.getObjectByName("orb-shell") as THREE.Mesh | undefined;
      const coin = orb.getObjectByName("orb-label");
      (shell?.material as THREE.Material | undefined)?.dispose();
      (coin?.userData.faceMat as THREE.Material | undefined)?.dispose();
    }

    this.group.clear();
    this.cubeMeshes = [];
    this.wireframeMeshes = [];
    this.clueOrbs.clear();
    this.flagBeacons.clear();
    this.prevRevealed.clear();
    this.prevFlagged.clear();

    const geo = new RoundedBoxGeometry(0.95, 0.95, 0.95, 3, 0.08);
    const edgesGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(0.985, 0.985, 0.985),
    );
    const offset = ((this.game.size - 1) * this.spacing) / 2;

    const outerSize = this.game.size * this.spacing;
    const outerEdges = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(outerSize, outerSize, outerSize),
    );
    this.group.add(new THREE.LineSegments(outerEdges, LINE_MATERIALS.outer));

    for (let x = 0; x < this.game.size; x++) {
      this.cubeMeshes[x] = [];
      this.wireframeMeshes[x] = [];
      for (let y = 0; y < this.game.size; y++) {
        this.cubeMeshes[x][y] = [];
        this.wireframeMeshes[x][y] = [];
        for (let z = 0; z < this.game.size; z++) {
          const pos = new THREE.Vector3(
            x * this.spacing - offset,
            y * this.spacing - offset,
            z * this.spacing - offset,
          );

          const mesh = new THREE.Mesh(geo, CUBE_MATERIALS.default);
          mesh.position.copy(pos);
          mesh.userData = { x, y, z };
          this.group.add(mesh);
          this.cubeMeshes[x][y][z] = mesh;

          const frame = new THREE.LineSegments(edgesGeo, LINE_MATERIALS.faint);
          frame.position.copy(pos);
          this.group.add(frame);
          this.wireframeMeshes[x][y][z] = frame;
        }
      }
    }
  }

  public sync(state: ViewState): void {
    const isInspectingNumber =
      state.hoveredCell !== null && state.hoveredType === "number";
    const hoverKeys = new Set<string>();
    const focusKeys = new Set<string>();

    if (isInspectingNumber && state.hoveredCell) {
      for (const n of this.game.getNeighbors(
        state.hoveredCell.x,
        state.hoveredCell.y,
        state.hoveredCell.z,
      )) {
        hoverKeys.add(`${n.x},${n.y},${n.z}`);
      }
    }

    if (state.focusedCell) {
      for (const n of this.game.getNeighbors(
        state.focusedCell.x,
        state.focusedCell.y,
        state.focusedCell.z,
      )) {
        focusKeys.add(`${n.x},${n.y},${n.z}`);
      }
    }

    const hintSourceKeys = new Set<string>();
    for (const s of state.hintSourceCells) {
      hintSourceKeys.add(`${s.x},${s.y},${s.z}`);
    }

    for (let x = 0; x < this.game.size; x++) {
      for (let y = 0; y < this.game.size; y++) {
        for (let z = 0; z < this.game.size; z++) {
          const cell = this.game.grid[x][y][z];
          const key = `${x},${y},${z}`;
          const isHovered = state.hoveredCell === cell;
          const isChordNeighbor = isInspectingNumber && hoverKeys.has(key);
          const isFocusedNeighbor = focusKeys.has(key);
          const isFocusedCell = state.focusedCell === cell;
          const isHintSource = hintSourceKeys.has(key);

          if (cell.isRevealed) {
            this.syncRevealed(
              cell,
              key,
              state,
              isHovered,
              isChordNeighbor,
              isFocusedNeighbor,
              isFocusedCell,
              isHintSource,
            );
          } else {
            this.syncUnrevealed(
              cell,
              key,
              state,
              isHovered,
              isChordNeighbor,
              isFocusedNeighbor,
              isFocusedCell,
            );
          }
        }
      }
    }
  }

  public updateDepthCueing(
    cameraPos: THREE.Vector3,
    targetPos: THREE.Vector3,
  ): void {
    const targetDist = cameraPos.distanceTo(targetPos);
    const halfSpan = this.game.size * this.spacing * 0.55;
    const near = Math.max(0.8, targetDist - halfSpan * 0.4);
    const far = targetDist + halfSpan * 1.35;

    for (const orb of this.clueOrbs.values()) {
      if (!orb.visible) continue;

      const isFocused = orb.getObjectByName("orb-halo")?.visible ?? false;
      const shell = orb.getObjectByName("orb-shell") as THREE.Mesh | undefined;
      if (shell) {
        const mat = shell.material as THREE.MeshPhysicalMaterial;
        const baseOpacity =
          (shell.userData.baseOpacity as number | undefined) ?? 0.28;
        mat.opacity = isFocused ? Math.max(baseOpacity, 0.38) : baseOpacity;
      }

      const coin = orb.getObjectByName("orb-label");
      const faceMat = coin?.userData.faceMat as
        | THREE.MeshBasicMaterial
        | undefined;
      if (faceMat) {
        const d = cameraPos.distanceTo(orb.position);
        const t = THREE.MathUtils.clamp((d - near) / (far - near), 0, 1);

        // Stays crisp across front/mid layers, then fades steeply in the back
        const falloff = Math.pow(t, 2.8);
        faceMat.opacity = Math.max(0.18, 1 - falloff * 0.82);
      }
    }
  }

  private getClueState(cell: Cell): ClueState {
    if (!cell.isRevealed || cell.isMine || cell.adjacentMines === 0)
      return "active";

    const neighbors = this.game.getNeighbors(cell.x, cell.y, cell.z);
    const flagged = neighbors.filter((n) => n.isFlagged).length;
    const unrevealed = neighbors.filter(
      (n) => !n.isRevealed && !n.isFlagged,
    ).length;

    if (flagged > cell.adjacentMines) return "overflagged";
    if (flagged === cell.adjacentMines && unrevealed === 0) return "resolved";
    if (flagged === cell.adjacentMines) return "ready";
    return "active";
  }

  private getRippleDelay(cell: Cell, hovered: Cell | null): number {
    if (!hovered) return 0;
    const dist = Math.hypot(
      cell.x - hovered.x,
      cell.y - hovered.y,
      cell.z - hovered.z,
    );
    return Math.min(dist * 0.022, 0.22);
  }

  private syncRevealed(
    cell: Cell,
    key: string,
    state: ViewState,
    isHovered: boolean,
    isChordNeighbor: boolean,
    isFocusedNeighbor: boolean,
    isFocusedCell: boolean,
    isHintSource: boolean,
  ): void {
    const { x, y, z } = cell;
    const mesh = this.cubeMeshes[x][y][z];
    const frame = this.wireframeMeshes[x][y][z];
    const clueState = this.getClueState(cell);
    const delay = this.getRippleDelay(cell, state.hoveredCell);

    const isDetonated = this.game.detonatedCell === cell;
    const isCorrectlyFlaggedMine = cell.isMine && cell.isFlagged;

    if (!this.prevRevealed.has(key)) {
      this.prevRevealed.add(key);
      if (cell.isMine) {
        if (isCorrectlyFlaggedMine) {
          mesh.material = CUBE_MATERIALS.flagged;
          mesh.scale.setScalar(0.68);
        } else {
          mesh.material = isDetonated
            ? CUBE_MATERIALS.detonatedMine
            : CUBE_MATERIALS.mine;
          this.animations.queue(`cube-${key}`, mesh, 0.2, 1.0, 0.25, delay * 0.5, {
            overshoot: true,
          });
        }
      } else {
        this.animations.queue(`cube-${key}`, mesh, 1.0, 0.01, 0.16, delay, {
          hideOnComplete: true,
        });
      }
    } else if (!this.animations.has(`cube-${key}`)) {
      mesh.visible = cell.isMine;
      if (cell.isMine) {
        if (isCorrectlyFlaggedMine) {
          mesh.scale.setScalar(0.68);
          mesh.material = CUBE_MATERIALS.flagged;
        } else {
          mesh.scale.setScalar(1.0);
          mesh.material = isDetonated
            ? CUBE_MATERIALS.detonatedMine
            : CUBE_MATERIALS.mine;
        }
      }
    }

    if (cell.isMine) {
      frame.material = isDetonated
        ? LINE_MATERIALS.error
        : LINE_MATERIALS.faint;
      frame.visible = true;
      return;
    }

    const isHoveredNumber = isHovered && state.hoveredType === "number";
    const isOverlap = isChordNeighbor && isFocusedNeighbor;

    if (clueState === "overflagged") frame.material = LINE_MATERIALS.error;
    else if (isHintSource) frame.material = LINE_MATERIALS.hintSource;
    else if (isOverlap) frame.material = LINE_MATERIALS.overlapNeighbor;
    else if (isChordNeighbor || isHoveredNumber)
      frame.material = LINE_MATERIALS.chord;
    else if (isFocusedNeighbor) frame.material = LINE_MATERIALS.focusedNeighbor;
    else frame.material = LINE_MATERIALS.faint;

    frame.visible =
      !isFocusedCell &&
      (isHintSource ||
        (cell.adjacentMines > 0 &&
          (clueState !== "resolved" || state.peekSolved)) ||
        isHoveredNumber);

    if (cell.adjacentMines > 0) {
      this.syncOrb(
        cell,
        key,
        mesh.position,
        clueState,
        delay,
        state.peekSolved,
        isHoveredNumber,
        isChordNeighbor,
        isFocusedNeighbor,
        isFocusedCell,
        isHintSource,
      );
    }
  }

  private syncOrb(
    cell: Cell,
    key: string,
    pos: THREE.Vector3,
    clueState: ClueState,
    delay: number,
    peekSolved: boolean,
    isHoveredNumber: boolean,
    isChordNeighbor: boolean,
    isFocusedNeighbor: boolean,
    isFocusedCell: boolean,
    isHintSource: boolean,
  ): void {
    let orb = this.clueOrbs.get(key);
    const isNew = !orb;
    if (!orb) {
      orb = createClueOrb(cell.adjacentMines, clueState);
      orb.position.copy(pos);
      orb.userData = { x: cell.x, y: cell.y, z: cell.z, state: clueState };

      const shell = orb.getObjectByName("orb-shell");
      if (shell) shell.userData = { x: cell.x, y: cell.y, z: cell.z };

      this.group.add(orb);
      this.clueOrbs.set(key, orb);
    } else if (orb.userData.state !== clueState) {
      updateClueOrb(orb, cell.adjacentMines, clueState);
      orb.userData.state = clueState;
    }

    const highlight: OrbHighlight = isFocusedCell
      ? "focused"
      : isHoveredNumber
        ? "hoveredOrb"
        : isHintSource
          ? "hintSource"
          : isChordNeighbor && isFocusedNeighbor
            ? "overlap"
            : isChordNeighbor
              ? "hover"
              : isFocusedNeighbor
                ? "focusNeighbor"
                : "none";

    setClueOrbHighlight(orb, highlight, clueState);

    // Show cyan inspection ring even when hovering/tapping the focused orb itself
    const hoverHalo = orb.getObjectByName("orb-hover-halo");
    if (hoverHalo) {
      hoverHalo.visible = isHoveredNumber;
    }

    let targetScale = 0.62;
    if (isHoveredNumber) targetScale = 0.86;
    else if (isFocusedCell) targetScale = 0.76;
    else if (isHintSource) targetScale = 0.78;
    else if (clueState === "resolved" && !peekSolved) targetScale = 0;
    else if (clueState === "resolved") targetScale = 0.38;
    else if (clueState === "overflagged") targetScale = 0.72;
    else if (clueState === "ready") targetScale = 0.72;

    orb.userData.targetScale = targetScale;
    if (isNew && targetScale > 0) {
      orb.visible = true;
      this.animations.queue(
        `orb-${key}`,
        orb,
        0.01,
        targetScale,
        0.22,
        delay + 0.06,
        { overshoot: true },
      );
    } else if (!this.animations.has(`orb-${key}`)) {
      orb.visible = targetScale > 0;
      if (targetScale > 0) orb.scale.setScalar(targetScale);
    }
  }

  private syncUnrevealed(
    cell: Cell,
    key: string,
    state: ViewState,
    isHovered: boolean,
    isChordNeighbor: boolean,
    isFocusedNeighbor: boolean,
    isFocusedCell: boolean,
  ): void {
    const { x, y, z } = cell;
    const mesh = this.cubeMeshes[x][y][z];
    const frame = this.wireframeMeshes[x][y][z];
    const isHoverCube = isHovered && state.hoveredType === "cube";
    const isOverlap = isChordNeighbor && isFocusedNeighbor;
    const isGameOver = this.game.status !== "playing";

    mesh.visible = true;
    frame.visible =
      cell.isFlagged ||
      isChordNeighbor ||
      isFocusedNeighbor ||
      isHoverCube ||
      isFocusedCell;

    if (cell.isFlagged && isGameOver) {
      frame.material = cell.isMine
        ? LINE_MATERIALS.faint
        : LINE_MATERIALS.error;
    } else if (isFocusedCell) {
      frame.material = LINE_MATERIALS.focusedCenter;
    } else if (cell.isFlagged && isOverlap) {
      frame.material = LINE_MATERIALS.flagOverlapHighlight;
    } else if (cell.isFlagged && isChordNeighbor) {
      frame.material = LINE_MATERIALS.flagHighlight;
    } else if (cell.isFlagged && isFocusedNeighbor) {
      frame.material = LINE_MATERIALS.flagFocusHighlight;
    } else if (isOverlap) {
      frame.material = LINE_MATERIALS.overlapNeighbor;
    } else if (isChordNeighbor) {
      frame.material = LINE_MATERIALS.chord;
    } else if (isHoverCube) {
      frame.material = LINE_MATERIALS.cubeHover;
    } else if (isFocusedNeighbor) {
      frame.material = LINE_MATERIALS.focusedNeighbor;
    } else {
      frame.material = LINE_MATERIALS.faint;
    }

    const targetScale = cell.isFlagged ? 0.68 : 1.0;
    const wasFlagged = this.prevFlagged.has(key);

    if (cell.isFlagged !== wasFlagged) {
      if (cell.isFlagged) this.prevFlagged.add(key);
      else this.prevFlagged.delete(key);
      this.animations.queue(
        `cube-${key}`,
        mesh,
        cell.isFlagged ? 1.08 : 0.62,
        targetScale,
        0.18,
        0,
        { overshoot: true },
      );
    } else if (!this.animations.has(`cube-${key}`)) {
      mesh.scale.setScalar(targetScale);
    }
    if (cell.isFlagged) {
      if (isGameOver) {
        mesh.material = cell.isMine
          ? CUBE_MATERIALS.flagged
          : CUBE_MATERIALS.flaggedWrong;
      } else if (isFocusedCell) {
        mesh.material = CUBE_MATERIALS.flaggedFocused;
      } else if (isOverlap) {
        mesh.material = CUBE_MATERIALS.flaggedOverlap;
      } else if (isChordNeighbor) {
        mesh.material = CUBE_MATERIALS.flaggedNeighbor;
      } else if (isFocusedNeighbor) {
        mesh.material = CUBE_MATERIALS.flaggedFocusNeighbor;
      } else {
        mesh.material = CUBE_MATERIALS.flagged;
      }
    } else if (isHoverCube) {
      mesh.material = CUBE_MATERIALS.hover;
    } else if (isFocusedCell) {
      mesh.material = CUBE_MATERIALS.focusedCenter;
    } else if (isOverlap) {
      mesh.material = CUBE_MATERIALS.overlapNeighbor;
    } else if (isChordNeighbor) {
      mesh.material = CUBE_MATERIALS.chordCandidate;
    } else if (isFocusedNeighbor) {
      mesh.material = CUBE_MATERIALS.focusedNeighbor;
    } else {
      mesh.material = CUBE_MATERIALS.default;
    }
  }
}
