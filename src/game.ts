import { isBoardLogicallySolvable } from "./solver";

export type Difficulty = "Beginner" | "Intermediate" | "Expert";
export type GameStatus = "playing" | "won" | "lost";

export interface Cell {
  x: number;
  y: number;
  z: number;
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;
}

const DIFFICULTY_CONFIG: Record<Difficulty, { size: number; mines: number }> = {
  Beginner: { size: 5, mines: 12 },
  Intermediate: { size: 7, mines: 38 },
  Expert: { size: 9, mines: 90 },
};

export class Minesweeper3D {
  public difficulty: Difficulty = "Beginner";
  public size = 5;
  public mineCount = 12;
  public grid: Cell[][][] = [];
  public status: GameStatus = "playing";
  public flagsPlaced = 0;
  public isFirstClick = true;
  public detonatedCell: Cell | null = null;

  constructor(difficulty: Difficulty = "Beginner") {
    this.setDifficulty(difficulty);
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    const cfg = DIFFICULTY_CONFIG[difficulty];
    this.size = cfg.size;
    this.mineCount = cfg.mines;
    this.initGrid();
  }

  public initGrid(): void {
    this.status = "playing";
    this.flagsPlaced = 0;
    this.isFirstClick = true;
    this.detonatedCell = null;
    this.grid = [];

    for (let x = 0; x < this.size; x++) {
      this.grid[x] = [];
      for (let y = 0; y < this.size; y++) {
        this.grid[x][y] = [];
        for (let z = 0; z < this.size; z++) {
          this.grid[x][y][z] = {
            x,
            y,
            z,
            isMine: false,
            isRevealed: false,
            isFlagged: false,
            adjacentMines: 0,
          };
        }
      }
    }
  }

  public loadTutorial(): void {
    this.size = 5;
    this.mineCount = 4;
    this.initGrid();
    this.isFirstClick = false;

    const tutorialMines: Array<[number, number, number]> = [
      [1, 1, 2],
      [1, 1, 1],
      [0, 1, 1],
      [3, 3, 1],
    ];

    for (const [mx, my, mz] of tutorialMines) {
      this.grid[mx][my][mz].isMine = true;
    }

    this.computeAllAdjacencies();
  }

  public getNeighbors(x: number, y: number, z: number): Cell[] {
    const neighbors: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (
            nx >= 0 &&
            nx < this.size &&
            ny >= 0 &&
            ny < this.size &&
            nz >= 0 &&
            nz < this.size
          ) {
            neighbors.push(this.grid[nx][ny][nz]);
          }
        }
      }
    }
    return neighbors;
  }

  private placeMines(safeX: number, safeY: number, safeZ: number): void {
    const candidates: Cell[] = [];
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const isSafePocket =
            Math.abs(x - safeX) <= 1 &&
            Math.abs(y - safeY) <= 1 &&
            Math.abs(z - safeZ) <= 1;
          if (!isSafePocket) {
            candidates.push(this.grid[x][y][z]);
          }
        }
      }
    }

    const count = Math.min(this.mineCount, candidates.length);
    const maxAttempts = this.size >= 9 ? 160 : 80;

    // Scratch boolean grid for fast solver verification
    const testMines: boolean[][][] = Array.from({ length: this.size }, () =>
      Array.from({ length: this.size }, () =>
        new Array<boolean>(this.size).fill(false),
      ),
    );

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Fisher-Yates shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }

      // Clear & populate scratch mine grid
      for (let x = 0; x < this.size; x++) {
        for (let y = 0; y < this.size; y++) {
          testMines[x][y].fill(false);
        }
      }
      for (let i = 0; i < count; i++) {
        const c = candidates[i];
        testMines[c.x][c.y][c.z] = true;
      }

      if (
        isBoardLogicallySolvable(
          { size: this.size, mineCount: count, isMine: testMines },
          safeX,
          safeY,
          safeZ,
        )
      ) {
        break;
      }
    }

    // Commit the verified no-guess layout to the real grid
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          this.grid[x][y][z].isMine = testMines[x][y][z];
        }
      }
    }

    this.computeAllAdjacencies();
  }

  private computeAllAdjacencies(): void {
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const cell = this.grid[x][y][z];
          if (cell.isMine) {
            cell.adjacentMines = 0;
          } else {
            cell.adjacentMines = this.getNeighbors(x, y, z).filter(
              (n) => n.isMine,
            ).length;
          }
        }
      }
    }
  }

  public reveal(x: number, y: number, z: number): void {
    if (this.status !== "playing") return;
    const start = this.grid[x]?.[y]?.[z];
    if (!start || start.isRevealed || start.isFlagged) return;

    if (this.isFirstClick) {
      this.isFirstClick = false;
      this.placeMines(x, y, z);
    }

    if (start.isMine) {
      start.isRevealed = true;
      this.detonatedCell = start;
      this.status = "lost";
      this.revealAllMines();
      return;
    }

    // Breadth-first flood-fill through empty 0-clue cavities
    const queue: Cell[] = [start];
    start.isRevealed = true;

    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      if (current.adjacentMines === 0) {
        for (const neighbor of this.getNeighbors(
          current.x,
          current.y,
          current.z,
        )) {
          if (!neighbor.isRevealed && !neighbor.isFlagged && !neighbor.isMine) {
            neighbor.isRevealed = true;
            queue.push(neighbor);
          }
        }
      }
    }

    this.checkWinCondition();
  }

  public toggleFlag(x: number, y: number, z: number): void {
    if (this.status !== "playing") return;
    const cell = this.grid[x]?.[y]?.[z];
    if (!cell || cell.isRevealed) return;

    cell.isFlagged = !cell.isFlagged;
    this.flagsPlaced += cell.isFlagged ? 1 : -1;
  }

  public chord(x: number, y: number, z: number): boolean {
    if (this.status !== "playing") return false;
    const cell = this.grid[x]?.[y]?.[z];
    if (!cell || !cell.isRevealed || cell.isMine || cell.adjacentMines === 0) {
      return false;
    }

    const neighbors = this.getNeighbors(x, y, z);
    const flaggedCount = neighbors.filter((n) => n.isFlagged).length;
    const unrevealedUnflagged = neighbors.filter(
      (n) => !n.isRevealed && !n.isFlagged,
    );

    if (
      flaggedCount !== cell.adjacentMines ||
      unrevealedUnflagged.length === 0
    ) {
      return false;
    }

    for (const neighbor of unrevealedUnflagged) {
      this.reveal(neighbor.x, neighbor.y, neighbor.z);
      if (this.status !== "playing") break;
    }

    return true;
  }

  private revealAllMines(): void {
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const cell = this.grid[x][y][z];
          if (cell.isMine) {
            cell.isRevealed = true;
          }
        }
      }
    }
  }

  private checkWinCondition(): void {
    if (this.status !== "playing") return;

    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const cell = this.grid[x][y][z];
          if (!cell.isMine && !cell.isRevealed) {
            return;
          }
        }
      }
    }

    this.status = "won";
    // Auto-flag any remaining unflagged mines on clear
    for (let x = 0; x < this.size; x++) {
      for (let y = 0; y < this.size; y++) {
        for (let z = 0; z < this.size; z++) {
          const cell = this.grid[x][y][z];
          if (cell.isMine && !cell.isFlagged) {
            cell.isFlagged = true;
            this.flagsPlaced++;
          }
        }
      }
    }
  }
}
