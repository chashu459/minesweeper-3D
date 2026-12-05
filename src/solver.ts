export interface SolverGrid {
  size: number;
  mineCount: number;
  isMine: boolean[][][];
}

interface Constraint {
  cells: number[]; // Flat cell indices: (x * size + y) * size + z
  mines: number;
}

export function isBoardLogicallySolvable(
  board: SolverGrid,
  startX: number,
  startY: number,
  startZ: number,
): boolean {
  const { size, mineCount, isMine } = board;
  const total = size * size * size;

  const toIdx = (x: number, y: number, z: number): number =>
    (x * size + y) * size + z;

  // Precompute flat neighbor lists and exact adjacency counts
  const neighbors: number[][] = new Array(total);
  const adjMines = new Uint8Array(total);
  const mineFlat = new Uint8Array(total);

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const idx = toIdx(x, y, z);
        mineFlat[idx] = isMine[x][y][z] ? 1 : 0;
        const list: number[] = [];
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              if (dx === 0 && dy === 0 && dz === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              const nz = z + dz;
              if (
                nx >= 0 &&
                nx < size &&
                ny >= 0 &&
                ny < size &&
                nz >= 0 &&
                nz < size
              ) {
                list.push(toIdx(nx, ny, nz));
              }
            }
          }
        }
        neighbors[idx] = list;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    if (mineFlat[i]) continue;
    let count = 0;
    for (const n of neighbors[i]) {
      if (mineFlat[n]) count++;
    }
    adjMines[i] = count;
  }

  // 0 = unknown, 1 = revealed safe, 2 = deduced mine
  const state = new Uint8Array(total);
  let revealedSafeCount = 0;
  let deducedMineCount = 0;
  const targetSafeCount = total - mineCount;

  const queue: number[] = [];
  const revealCell = (idx: number): boolean => {
    if (state[idx] !== 0) return true;
    if (mineFlat[idx]) return false; // Should never happen in pure logic
    state[idx] = 1;
    revealedSafeCount++;
    if (adjMines[idx] === 0) {
      queue.push(idx);
    }
    return true;
  };

  const flagCell = (idx: number): void => {
    if (state[idx] !== 0) return;
    state[idx] = 2;
    deducedMineCount++;
  };

  // Start from the player's first-click safe pocket
  revealCell(toIdx(startX, startY, startZ));

  while (revealedSafeCount < targetSafeCount) {
    // 1. Expand all 0-clue flood-fill cavities
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      for (const n of neighbors[cur]) {
        if (state[n] === 0) {
          revealCell(n);
        }
      }
    }
    queue.length = 0;

    if (revealedSafeCount >= targetSafeCount) return true;

    let madeProgress = false;

    // 2. Build active frontier constraints from revealed numbered clues
    const constraints: Constraint[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < total; i++) {
      if (state[i] !== 1 || adjMines[i] === 0) continue;

      let flagged = 0;
      const unknown: number[] = [];
      for (const n of neighbors[i]) {
        if (state[n] === 2) flagged++;
        else if (state[n] === 0) unknown.push(n);
      }

      if (unknown.length === 0) continue;
      const rem = adjMines[i] - flagged;

      // Single-clue certainty check
      if (rem === 0) {
        for (const u of unknown) revealCell(u);
        madeProgress = true;
      } else if (rem === unknown.length) {
        for (const u of unknown) flagCell(u);
        madeProgress = true;
      } else {
        unknown.sort((a, b) => a - b);
        const key = `${unknown.join(",")}:${rem}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          constraints.push({ cells: unknown, mines: rem });
        }
      }
    }

    if (madeProgress) continue;

    // 3. Pairwise 3D subset & overlap difference deduction (A vs B)
    for (let i = 0; i < constraints.length; i++) {
      const a = constraints[i];
      for (let j = i + 1; j < constraints.length; j++) {
        const b = constraints[j];

        // Compute A \ B and B \ A on sorted cell lists
        const onlyA: number[] = [];
        const onlyB: number[] = [];
        let p = 0;
        let q = 0;
        let overlap = 0;

        while (p < a.cells.length && q < b.cells.length) {
          if (a.cells[p] === b.cells[q]) {
            overlap++;
            p++;
            q++;
          } else if (a.cells[p] < b.cells[q]) {
            onlyA.push(a.cells[p++]);
          } else {
            onlyB.push(b.cells[q++]);
          }
        }
        while (p < a.cells.length) onlyA.push(a.cells[p++]);
        while (q < b.cells.length) onlyB.push(b.cells[q++]);

        if (overlap === 0) continue;

        // Maximum mines in overlap <= min(a.mines, b.mines)
        // Minimum mines in overlap >= max(0, a.mines - onlyA.length, b.mines - onlyB.length)
        // If (b.mines - a.mines) === onlyB.length, then all of onlyB MUST be mines and all of onlyA MUST be safe!
        const diffBA = b.mines - a.mines;
        if (diffBA === onlyB.length && (onlyB.length > 0 || onlyA.length > 0)) {
          for (const u of onlyB) flagCell(u);
          for (const u of onlyA) revealCell(u);
          madeProgress = true;
        } else {
          const diffAB = a.mines - b.mines;
          if (
            diffAB === onlyA.length &&
            (onlyA.length > 0 || onlyB.length > 0)
          ) {
            for (const u of onlyA) flagCell(u);
            for (const u of onlyB) revealCell(u);
            madeProgress = true;
          }
        }
      }
    }

    if (madeProgress) continue;

    // 4. Global remaining-mine count check (e.g., all remaining mines accounted for, or all remaining unknowns are mines)
    const remTotalMines = mineCount - deducedMineCount;
    const allUnknown: number[] = [];
    for (let i = 0; i < total; i++) {
      if (state[i] === 0) allUnknown.push(i);
    }

    if (remTotalMines === 0) {
      for (const u of allUnknown) revealCell(u);
      return true;
    }
    if (remTotalMines === allUnknown.length) {
      for (const u of allUnknown) flagCell(u);
      return true;
    }

    // Stuck: requires guessing
    return false;
  }

  return true;
}

function scoreCellVisibility(
  grid: Cell[][][],
  size: number,
  cell: Cell,
): number {
  let score = 0;

  // 1. Count already-revealed neighbors (directly exposed on a visible cavern wall)
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dy === 0 && dz === 0) continue;
        const nx = cell.x + dx;
        const ny = cell.y + dy;
        const nz = cell.z + dz;
        if (
          nx >= 0 &&
          nx < size &&
          ny >= 0 &&
          ny < size &&
          nz >= 0 &&
          nz < size &&
          grid[nx][ny][nz].isRevealed
        ) {
          score += 10;
        }
      }
    }
  }

  // 2. Bonus for sitting on the outer surface of the overall cube
  if (
    cell.x === 0 ||
    cell.x === size - 1 ||
    cell.y === 0 ||
    cell.y === size - 1 ||
    cell.z === 0 ||
    cell.z === size - 1
  ) {
    score += 4;
  }

  return score;
}

function pickMostVisibleHint(
  grid: Cell[][][],
  size: number,
  hints: LogicalHint[],
): LogicalHint | null {
  if (hints.length === 0) return null;
  let best = hints[0];
  let bestScore = scoreCellVisibility(grid, size, best.cell);

  for (let i = 1; i < hints.length; i++) {
    const score = scoreCellVisibility(grid, size, hints[i].cell);
    if (score > bestScore) {
      bestScore = score;
      best = hints[i];
    }
  }
  return best;
}

import type { Cell, Minesweeper3D } from "./game";

export interface LogicalHint {
  cell: Cell;
  sources: Cell[];
  action: "safe" | "mine" | "fix-flag";
  reason: string;
}

export function findLogicalHint(game: Minesweeper3D): LogicalHint | null {
  if (game.status !== "playing" || game.isFirstClick) return null;

  const { size, mineCount, grid } = game;
  const total = size * size * size;
  const toIdx = (x: number, y: number, z: number): number =>
    (x * size + y) * size + z;
  const fromIdx = (idx: number): Cell => {
    const z = idx % size;
    const rem = Math.floor(idx / size);
    const y = rem % size;
    const x = Math.floor(rem / size);
    return grid[x][y][z];
  };

  const neighbors: number[][] = new Array(total);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const idx = toIdx(x, y, z);
        const list: number[] = [];
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              if (dx === 0 && dy === 0 && dz === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              const nz = z + dz;
              if (
                nx >= 0 &&
                nx < size &&
                ny >= 0 &&
                ny < size &&
                nz >= 0 &&
                nz < size
              ) {
                list.push(toIdx(nx, ny, nz));
              }
            }
          }
        }
        neighbors[idx] = list;
      }
    }
  }

  interface LiveConstraint {
    clue: Cell;
    cells: number[];
    mines: number;
  }

  const constraints: LiveConstraint[] = [];
  let userFlaggedCount = 0;
  let anyFlaggedCell: Cell | null = null;

  // PASS 0A: Scan the ENTIRE board for direct over-flagging (rem < 0)
  // and under-supply contradictions (rem > unknown.length caused by a nearby false flag)
  let starvedClue: { clue: Cell; rem: number; unknownCount: number } | null =
    null;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const cell = grid[x][y][z];
        if (cell.isFlagged) {
          userFlaggedCount++;
          if (!anyFlaggedCell) anyFlaggedCell = cell;
        }
        if (!cell.isRevealed || cell.isMine || cell.adjacentMines === 0)
          continue;

        const idx = toIdx(x, y, z);
        let flagged = 0;
        const unknown: number[] = [];

        for (const nIdx of neighbors[idx]) {
          const nCell = fromIdx(nIdx);
          if (nCell.isFlagged) flagged++;
          else if (!nCell.isRevealed) unknown.push(nIdx);
        }

        const rem = cell.adjacentMines - flagged;

        // Direct over-flagging on this clue
        if (rem < 0) {
          const flaggedNeighbor = neighbors[idx]
            .map(fromIdx)
            .find((n) => n.isFlagged);
          if (flaggedNeighbor) {
            return {
              cell: flaggedNeighbor,
              sources: [cell],
              action: "fix-flag",
              reason: `Clue (${x}, ${y}, ${z}) shows ${cell.adjacentMines}, but has ${flagged} flags around it.`,
            };
          }
        }

        // Starved clue: not enough unrevealed neighbors left to satisfy remaining mines
        if (rem > unknown.length && !starvedClue) {
          starvedClue = { clue: cell, rem, unknownCount: unknown.length };
        }

        if (unknown.length > 0) {
          unknown.sort((a, b) => a - b);
          constraints.push({ clue: cell, cells: unknown, mines: rem });
        }
      }
    }
  }

  // If a clue is starved (rem > unknown.length), locate the nearest user flag causing the contradiction
  if (starvedClue) {
    const { clue, rem, unknownCount } = starvedClue;
    const suspectFlag =
      findNearestFlagTo(grid, size, clue, true) ?? anyFlaggedCell;
    if (suspectFlag) {
      return {
        cell: suspectFlag,
        sources: [clue],
        action: "fix-flag",
        reason: `Clue (${clue.x}, ${clue.y}, ${clue.z}) still needs ${rem} mine(s) but only has ${unknownCount} unrevealed neighbor(s) left—check nearby flags.`,
      };
    }
  }

  // Global flag cap check
  if (userFlaggedCount > mineCount && anyFlaggedCell) {
    return {
      cell: anyFlaggedCell,
      sources: [],
      action: "fix-flag",
      reason: `You have placed ${userFlaggedCount} flags, which exceeds the ${mineCount} mines on this board.`,
    };
  }

  // PASS 0B: Pairwise 3D contradiction check (when two clues make contradictory demands on shared cells)
  for (let i = 0; i < constraints.length; i++) {
    const a = constraints[i];
    for (let j = i + 1; j < constraints.length; j++) {
      const b = constraints[j];

      const onlyA: number[] = [];
      const onlyB: number[] = [];
      let p = 0;
      let q = 0;
      let overlap = 0;

      while (p < a.cells.length && q < b.cells.length) {
        if (a.cells[p] === b.cells[q]) {
          overlap++;
          p++;
          q++;
        } else if (a.cells[p] < b.cells[q]) {
          onlyA.push(a.cells[p++]);
        } else {
          onlyB.push(b.cells[q++]);
        }
      }
      while (p < a.cells.length) onlyA.push(a.cells[p++]);
      while (q < b.cells.length) onlyB.push(b.cells[q++]);

      if (overlap === 0) continue;

      // Inconsistent pair: B requires more extra mines than it has exclusive cells,
      // OR the minimum overlap required by A exceeds the maximum overlap allowed by B
      const minOverlapA = Math.max(0, a.mines - onlyA.length);
      const maxOverlapB = Math.min(overlap, b.mines);
      const minOverlapB = Math.max(0, b.mines - onlyB.length);
      const maxOverlapA = Math.min(overlap, a.mines);

      if (minOverlapA > maxOverlapB || minOverlapB > maxOverlapA) {
        const suspectFlag =
          findNearestFlagTo(grid, size, a.clue, false) ??
          findNearestFlagTo(grid, size, b.clue, false) ??
          anyFlaggedCell;
        if (suspectFlag) {
          return {
            cell: suspectFlag,
            sources: [a.clue, b.clue],
            action: "fix-flag",
            reason: `Clues (${a.clue.x}, ${a.clue.y}, ${a.clue.z}) and (${b.clue.x}, ${b.clue.y}, ${b.clue.z}) contradict each other—likely caused by a false flag nearby.`,
          };
        }
      }
    }
  }

    // PASS 1: Single-clue certainty (prioritizing most visible/exposed cells)
  const pass1Hints: LogicalHint[] = [];
  for (const c of constraints) {
    const { x, y, z, adjacentMines } = c.clue;
    if (c.mines === 0) {
      for (const idx of c.cells) {
        pass1Hints.push({
          cell: fromIdx(idx),
          sources: [c.clue],
          action: 'safe',
          reason: `Clue (${x}, ${y}, ${z}) already has all ${adjacentMines} mine(s) flagged.`,
        });
      }
    } else if (c.mines === c.cells.length) {
      for (const idx of c.cells) {
        pass1Hints.push({
          cell: fromIdx(idx),
          sources: [c.clue],
          action: 'mine',
          reason: `Clue (${x}, ${y}, ${z}) needs ${c.mines} more mine(s) and only has ${c.cells.length} unrevealed neighbor(s).`,
        });
      }
    }
  }
  if (pass1Hints.length > 0) {
    return pickMostVisibleHint(grid, size, pass1Hints);
  }

  // PASS 2: Pairwise 3D subset & overlap difference deduction
  const pass2Hints: LogicalHint[] = [];
  for (let i = 0; i < constraints.length; i++) {
    const a = constraints[i];
    for (let j = i + 1; j < constraints.length; j++) {
      const b = constraints[j];

      const onlyA: number[] = [];
      const onlyB: number[] = [];
      let p = 0;
      let q = 0;
      let overlap = 0;

      while (p < a.cells.length && q < b.cells.length) {
        if (a.cells[p] === b.cells[q]) {
          overlap++;
          p++;
          q++;
        } else if (a.cells[p] < b.cells[q]) {
          onlyA.push(a.cells[p++]);
        } else {
          onlyB.push(b.cells[q++]);
        }
      }
      while (p < a.cells.length) onlyA.push(a.cells[p++]);
      while (q < b.cells.length) onlyB.push(b.cells[q++]);

      if (overlap === 0) continue;

      const diffBA = b.mines - a.mines;
      if (diffBA === onlyB.length && (onlyB.length > 0 || onlyA.length > 0)) {
        for (const idx of onlyA) {
          pass2Hints.push({
            cell: fromIdx(idx),
            sources: [a.clue, b.clue],
            action: 'safe',
            reason: `Comparing (${a.clue.x}, ${a.clue.y}, ${a.clue.z}) and (${b.clue.x}, ${b.clue.y}, ${b.clue.z}) proves this cell is safe.`,
          });
        }
        for (const idx of onlyB) {
          pass2Hints.push({
            cell: fromIdx(idx),
            sources: [a.clue, b.clue],
            action: 'mine',
            reason: `Comparing (${a.clue.x}, ${a.clue.y}, ${a.clue.z}) and (${b.clue.x}, ${b.clue.y}, ${b.clue.z}) proves this cell is a mine.`,
          });
        }
      }

      const diffAB = a.mines - b.mines;
      if (diffAB === onlyA.length && (onlyA.length > 0 || onlyB.length > 0)) {
        for (const idx of onlyB) {
          pass2Hints.push({
            cell: fromIdx(idx),
            sources: [a.clue, b.clue],
            action: 'safe',
            reason: `Comparing (${a.clue.x}, ${a.clue.y}, ${a.clue.z}) and (${b.clue.x}, ${b.clue.y}, ${b.clue.z}) proves this cell is safe.`,
          });
        }
        for (const idx of onlyA) {
          pass2Hints.push({
            cell: fromIdx(idx),
            sources: [a.clue, b.clue],
            action: 'mine',
            reason: `Comparing (${a.clue.x}, ${a.clue.y}, ${a.clue.z}) and (${b.clue.x}, ${b.clue.y}, ${b.clue.z}) proves this cell is a mine.`,
          });
        }
      }
    }
  }
  if (pass2Hints.length > 0) {
    return pickMostVisibleHint(grid, size, pass2Hints);
  }


  // PASS 3: Global remaining-mine count check
  const remTotalMines = mineCount - userFlaggedCount;
  const allUnknown: number[] = [];
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        if (!grid[x][y][z].isRevealed && !grid[x][y][z].isFlagged) {
          allUnknown.push(toIdx(x, y, z));
        }
      }
    }
  }

  if (allUnknown.length > 0) {
    if (remTotalMines === 0) {
      return {
        cell: fromIdx(allUnknown[0]),
        sources: [],
        action: "safe",
        reason: `All ${mineCount} mines are already flagged—every remaining cube is safe!`,
      };
    }
    if (remTotalMines === allUnknown.length) {
      return {
        cell: fromIdx(allUnknown[0]),
        sources: [],
        action: "mine",
        reason: `Only ${remTotalMines} unrevealed cube(s) remain for ${remTotalMines} unflagged mine(s).`,
      };
    }
  }

  return null;
}

/** Finds the closest flagged cell to `origin`, preferring actual false flags (!isMine) if available. */
function findNearestFlagTo(
  grid: Cell[][][],
  size: number,
  origin: Cell,
  excludeDirectNeighbors: boolean,
): Cell | null {
  let bestWrong: Cell | null = null;
  let bestWrongDist = Infinity;
  let bestAny: Cell | null = null;
  let bestAnyDist = Infinity;

  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      for (let z = 0; z < size; z++) {
        const c = grid[x][y][z];
        if (!c.isFlagged) continue;
        const chebyshev = Math.max(
          Math.abs(x - origin.x),
          Math.abs(y - origin.y),
          Math.abs(z - origin.z),
        );
        if (excludeDirectNeighbors && chebyshev <= 1) continue;
        const dist = Math.hypot(x - origin.x, y - origin.y, z - origin.z);
        if (!c.isMine && dist < bestWrongDist) {
          bestWrongDist = dist;
          bestWrong = c;
        }
        if (dist < bestAnyDist) {
          bestAnyDist = dist;
          bestAny = c;
        }
      }
    }
  }
  return bestWrong ?? bestAny;
}
