import "./style.css";
import { Minesweeper3D, type Difficulty } from "./game";
import { VolumetricRenderer } from "./renderer";
import { findLogicalHint } from "./solver";
import { TutorialController } from "./tutorial";

const SEEN_TUTORIAL_KEY = "minesweeper3d_seen_tutorial";
const BEST_TIMES_KEY = "minesweeper3d_best_times";

const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const mineCountEl = document.getElementById("mine-count")!;
const timerDisplayEl = document.getElementById("timer-display")!;

const menuToggleBtn = document.getElementById("menu-toggle-btn")!;
const menuPopover = document.getElementById("menu-popover")!;
const helpToggleBtn = document.getElementById("help-toggle-btn")!;
const helpPopover = document.getElementById("help-popover")!;
const hintBtn = document.getElementById("hint-btn") as HTMLButtonElement;
const soundBtn = document.getElementById("sound-btn")!;
const newGameBtn = document.getElementById("new-game-btn")!;
const tutorialBtn = document.getElementById("tutorial-btn")!;

const hintBanner = document.getElementById("hint-banner")!;
const hintTitleEl = document.getElementById("hint-title")!;
const hintBodyEl = document.getElementById("hint-body")!;
const hintCloseBtn = document.getElementById("hint-close")!;

const endBanner = document.getElementById("end-banner")!;
const endTitle = document.getElementById("end-title")!;
const endTimeEl = document.getElementById("end-time")!;
const playAgainBtn = document.getElementById("play-again-btn")!;

const diffPillButtons =
  document.querySelectorAll<HTMLButtonElement>(".diff-pill");

const game = new Minesweeper3D("Beginner");
let selectedDifficulty: Difficulty = "Beginner";

let timerInterval: number | null = null;
let startTime = 0;
let elapsedSec = 0;
let timerRunning = false;

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getBestTimes(): Partial<Record<Difficulty, number>> {
  try {
    return JSON.parse(localStorage.getItem(BEST_TIMES_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function saveBestTime(difficulty: Difficulty, seconds: number): boolean {
  const bests = getBestTimes();
  const prev = bests[difficulty];
  if (prev === undefined || seconds < prev) {
    bests[difficulty] = seconds;
    localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(bests));
    return true;
  }
  return false;
}

function stopTimer(): void {
  timerRunning = false;
  if (timerInterval !== null) {
    window.clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resetTimer(): void {
  stopTimer();
  elapsedSec = 0;
  timerDisplayEl.textContent = "00:00";
}

function startTimer(): void {
  if (timerRunning || tutorial.active) return;
  timerRunning = true;
  startTime = performance.now() - elapsedSec * 1000;
  timerInterval = window.setInterval(() => {
    elapsedSec = Math.floor((performance.now() - startTime) / 1000);
    timerDisplayEl.textContent = formatTime(elapsedSec);
  }, 250);
}

function hasAnyProgress(): boolean {
  for (let x = 0; x < game.size; x++) {
    for (let y = 0; y < game.size; y++) {
      for (let z = 0; z < game.size; z++) {
        const cell = game.grid[x][y][z];
        if (cell.isRevealed || cell.isFlagged) return true;
      }
    }
  }
  return false;
}

function syncDifficultyPills(difficulty: Difficulty): void {
  selectedDifficulty = difficulty;
  diffPillButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.diff === difficulty);
  });
}

function clearHint(): void {
  hintBanner.classList.add("hidden");
  renderer.setHintSources([]);
  if (!tutorial.active) {
    renderer.setBeacon(null);
  }
}

function updateHud(): void {
  const remaining = game.mineCount - game.flagsPlaced;
  mineCountEl.textContent = String(remaining);

  if (!hintBanner.classList.contains("hidden")) {
    clearHint();
  }

  if (
    !tutorial.active &&
    game.status === "playing" &&
    hasAnyProgress() &&
    !timerRunning
  ) {
    startTimer();
  }

  if (game.status === "won") {
    stopTimer();
    const isNewBest =
      !tutorial.active && saveBestTime(game.difficulty, elapsedSec);
    const best = getBestTimes()[game.difficulty];

    endBanner.className = "status-won";
    endBanner.classList.remove("hidden");
    endTitle.textContent = "🎉 Board Cleared!";

    if (tutorial.active) {
      endTimeEl.textContent = "Tutorial Complete";
    } else if (isNewBest) {
      endTimeEl.textContent = `Time: ${formatTime(elapsedSec)} (New Best!)`;
    } else if (best !== undefined) {
      endTimeEl.textContent = `Time: ${formatTime(elapsedSec)} • Best: ${formatTime(best)}`;
    } else {
      endTimeEl.textContent = `Time: ${formatTime(elapsedSec)}`;
    }
  } else if (game.status === "lost") {
    stopTimer();
    endBanner.className = "status-lost";
    endBanner.classList.remove("hidden");
    endTitle.textContent = "💥 Mine Detonated";
    endTimeEl.textContent = `Time: ${formatTime(elapsedSec)}`;
  } else {
    endBanner.classList.add("hidden");
  }

  tutorial.evaluate();
}

const renderer = new VolumetricRenderer(canvas, game, updateHud);

const tutorial = new TutorialController(game, renderer, () => {
  localStorage.setItem(SEEN_TUTORIAL_KEY, "true");
  startNewGame(selectedDifficulty);
});

function startNewGame(difficulty: Difficulty): void {
  if (tutorial.active) {
    tutorial.stop(false);
  }
  syncDifficultyPills(difficulty);
  clearHint();
  endBanner.classList.add("hidden");
  resetTimer();

  game.setDifficulty(difficulty);
  renderer.buildBoard();
  updateHud();
}

diffPillButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const diff = btn.dataset.diff as Difficulty | undefined;
    if (!diff) return;
    syncDifficultyPills(diff);

    if (btn.closest("#menu-popover")) {
      menuPopover.classList.add("hidden");
      startNewGame(diff);
    }
  });
});

newGameBtn.addEventListener("click", () => {
  menuPopover.classList.add("hidden");
  startNewGame(selectedDifficulty);
});

playAgainBtn.addEventListener("click", () => {
  startNewGame(selectedDifficulty);
});

menuToggleBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  helpPopover.classList.add("hidden");
  menuPopover.classList.toggle("hidden");
});

helpToggleBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  menuPopover.classList.add("hidden");
  helpPopover.classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
  const target = e.target as Node;
  if (!menuPopover.contains(target) && target !== menuToggleBtn) {
    menuPopover.classList.add("hidden");
  }
  if (!helpPopover.contains(target) && target !== helpToggleBtn) {
    helpPopover.classList.add("hidden");
  }
});

hintCloseBtn?.addEventListener("click", clearHint);

hintBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  menuPopover.classList.add("hidden");
  helpPopover.classList.add("hidden");
  if (tutorial.active || game.status !== "playing") return;

  if (game.isFirstClick) {
    if (hintTitleEl) hintTitleEl.textContent = "💡 First Move is Always Safe";
    if (hintBodyEl)
      hintBodyEl.textContent =
        "Click any cube to carve open a guaranteed safe 3×3×3 starting pocket!";
    hintBanner?.classList.remove("hidden");
    return;
  }

  const hint = findLogicalHint(game);
  if (!hint) {
    if (hintTitleEl) hintTitleEl.textContent = "💡 No Logical Hint Available";
    if (hintBodyEl)
      hintBodyEl.textContent =
        "Check any existing flags on the board to make sure none were placed by mistake.";
    hintBanner?.classList.remove("hidden");
    return;
  }

  const { x, y, z } = hint.cell;
  renderer.setBeacon({ x, y, z });
  renderer.setHintSources(hint.sources);
  // renderer.focusCell(hint.cell);

  if (hintTitleEl) {
    if (hint.action === "safe") {
      hintTitleEl.textContent = `💡 Guaranteed Safe: (${x}, ${y}, ${z})`;
    } else if (hint.action === "mine") {
      hintTitleEl.textContent = `🚩 Guaranteed Mine: (${x}, ${y}, ${z})`;
    } else {
      hintTitleEl.textContent = `⚠️ False Flag Suspected: (${x}, ${y}, ${z})`;
    }
  }
  if (hintBodyEl) hintBodyEl.textContent = hint.reason;
  hintBanner?.classList.remove("hidden");
});

soundBtn.textContent = renderer.sound.isMuted() ? "🔇" : "🔊";
soundBtn.addEventListener("click", () => {
  const muted = renderer.sound.toggleMute();
  soundBtn.textContent = muted ? "🔇" : "🔊";
});

tutorialBtn.addEventListener("click", () => {
  menuPopover.classList.add("hidden");
  helpPopover.classList.add("hidden");
  clearHint();
  endBanner.classList.add("hidden");
  resetTimer();
  tutorial.start();
  updateHud();
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "SELECT" || tag === "BUTTON" || tag === "INPUT") return;
    e.preventDefault();
    renderer.focusOrResetCamera();
  } else if (e.code === "Escape") {
    menuPopover.classList.add("hidden");
    helpPopover.classList.add("hidden");
    clearHint();
  } else if (e.key === "?") {
    menuPopover.classList.add("hidden");
    helpPopover.classList.toggle("hidden");
  }
});

if (!localStorage.getItem(SEEN_TUTORIAL_KEY)) {
  resetTimer();
  tutorial.start();
  updateHud();
} else {
  startNewGame("Beginner");
}
