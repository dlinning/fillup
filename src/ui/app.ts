import { getDailyPuzzleInfo, type DailyPuzzleInfo } from "../core/daily";
import {
	applyFill,
	applyMark,
	createGameSession,
	resetSession,
	serializeSession,
	type GameSession,
} from "../core/game";
import { generatePuzzle } from "../core/generator";
import { generateRandomSeed, parseSeedInput } from "../core/prng";
import type { GameSettings, GridSize, InputMode } from "../core/types";
import {
	clearHistory,
	getBestForSeed,
	loadActiveGame,
	loadDailyRecord,
	loadSettings,
	recordCompletion,
	saveActiveGame,
	saveDailyRecord,
	saveSettings,
} from "../storage/localStore";
import { BoardRenderer } from "./boardRenderer";
import { icons } from "./icons";
import {
	openHistoryModal,
	openHowToPlayModal,
	openSeedModal,
	openSettingsModal,
	openVictoryModal,
} from "./modals";

type PlayMode = "free" | "daily";

export class FillupApp {
	private root: HTMLElement;
	private settings: GameSettings;
	private mode: PlayMode = "free";
	private inputMode: InputMode = "fill";
	private dailyInfo: DailyPuzzleInfo;
	private session!: GameSession;
	private renderer: BoardRenderer;
	private toastTimer: number | null = null;

	// DOM refs
	private dailyBtn!: HTMLButtonElement;
	private seedBtn!: HTMLButtonElement;
	private movesEl!: HTMLElement;
	private mistakesEl!: HTMLElement;
	private modeFillBtn!: HTMLButtonElement;
	private modeMarkBtn!: HTMLButtonElement;
	private resetBtn!: HTMLButtonElement;
	private modeTagEl!: HTMLElement;
	private toastEl!: HTMLElement;

	constructor(root: HTMLElement) {
		this.root = root;
		this.settings = loadSettings();
		this.dailyInfo = getDailyPuzzleInfo();

		this.buildShell();
		const boardMount = this.root.querySelector<HTMLElement>("#board-mount")!;
		this.renderer = new BoardRenderer(boardMount, {
			onCellAction: (r, c, action) => this.handleAction(r, c, action),
			getInputMode: () => this.inputMode,
			getDoubleTapToFill: () => this.settings.doubleTapToFill,
		});

		this.attachGlobalShortcuts();
		this.bootstrapInitialPuzzle();
	}

	private buildShell(): void {
		this.root.innerHTML = `
			<div class="app-shell">
				<header class="top-bar">
					<div class="brand">
						<span class="brand-logo">${icons.logo}</span>
						<span class="brand-name">Fillup</span>
					</div>
					<div class="top-actions">
						<button type="button" class="chip-btn daily-btn" id="btn-daily" aria-label="Daily Puzzle">
							${icons.calendar}<span class="daily-label">Daily</span>
						</button>
						<button type="button" class="chip-btn seed-btn" id="btn-seed" aria-label="Seed picker"></button>
						<button type="button" class="icon-btn" id="btn-new" title="New random puzzle" aria-label="New random puzzle">${icons.shuffle}</button>
						<button type="button" class="icon-btn" id="btn-help" title="How to play" aria-label="How to play">${icons.help}</button>
						<button type="button" class="icon-btn" id="btn-history" title="History and Daily Scores" aria-label="History and Daily Scores">${icons.history}</button>
						<button type="button" class="icon-btn" id="btn-settings" title="Settings" aria-label="Settings">${icons.settings}</button>
					</div>
				</header>

				<section class="hud-bar" aria-label="Game status">
					<div class="hud-stat">
						<span class="hud-label">Moves</span>
						<span class="hud-value" id="hud-moves">0</span>
					</div>
					<div class="hud-mode" id="hud-mode">Free Play</div>
					<div class="hud-stat">
						<span class="hud-label">Mistakes</span>
						<span class="hud-value" id="hud-mistakes">0</span>
					</div>
				</section>

				<main class="board-area" id="board-mount"></main>

				<footer class="control-bar">
					<div class="mode-toggle" role="group" aria-label="Input mode">
						<button type="button" class="mode-btn is-active" id="mode-fill" aria-pressed="true">
							${icons.water}<span>Fill</span>
						</button>
						<button type="button" class="mode-btn" id="mode-mark" aria-pressed="false">
							${icons.markX}<span>Mark X</span>
						</button>
					</div>
					<div class="control-actions">
						<button type="button" class="btn" id="btn-reset" title="Restart puzzle" aria-label="Restart puzzle">
							${icons.reset}<span>Reset</span>
						</button>
						<button type="button" class="btn" id="btn-new-footer" title="New random puzzle" aria-label="New random puzzle">
							${icons.shuffle}<span>New</span>
						</button>
					</div>
				</footer>

				<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
			</div>
		`;

		this.dailyBtn = this.root.querySelector("#btn-daily")!;
		this.seedBtn = this.root.querySelector("#btn-seed")!;
		this.movesEl = this.root.querySelector("#hud-moves")!;
		this.mistakesEl = this.root.querySelector("#hud-mistakes")!;
		this.modeFillBtn = this.root.querySelector("#mode-fill")!;
		this.modeMarkBtn = this.root.querySelector("#mode-mark")!;
		this.resetBtn = this.root.querySelector("#btn-reset")!;
		this.modeTagEl = this.root.querySelector("#hud-mode")!;
		this.toastEl = this.root.querySelector("#toast")!;

		this.dailyBtn.addEventListener("click", () => this.openDaily());
		this.seedBtn.addEventListener("click", () => {
			openSeedModal({
				currentSeed: this.session.puzzle.seed,
				currentSize: this.settings.defaultSize,
				onLoadSeed: (seed) => this.loadFreePlaySeed(seed),
				onRandomSeed: (size) => this.startRandomFreePlay(size),
				onCopyText: (text, label) => this.copyText(text, label),
			});
		});

		const newRandom = () => this.startRandomFreePlay(this.settings.defaultSize);
		this.root.querySelector("#btn-new")?.addEventListener("click", newRandom);
		this.root
			.querySelector("#btn-new-footer")
			?.addEventListener("click", newRandom);

		this.root
			.querySelector("#btn-help")
			?.addEventListener("click", () => openHowToPlayModal());
		this.root.querySelector("#btn-history")?.addEventListener("click", () => {
			this.dailyInfo = getDailyPuzzleInfo();
			openHistoryModal({
				todayKey: this.dailyInfo.dateKey,
				onReplaySeed: (seed) => this.loadFreePlaySeed(seed),
			});
		});
		this.root.querySelector("#btn-settings")?.addEventListener("click", () => {
			openSettingsModal({
				settings: this.settings,
				canRestart: this.mode === "free",
				onChange: (next) => {
					this.settings = next;
					saveSettings(next);
				},
				onRestart: () => this.restartCurrent(),
				onClearHistory: () => {
					clearHistory();
					this.showToast("Free-play history cleared");
				},
			});
		});

		this.modeFillBtn.addEventListener("click", () => this.setInputMode("fill"));
		this.modeMarkBtn.addEventListener("click", () => this.setInputMode("mark"));
		this.resetBtn.addEventListener("click", () => this.restartCurrent());
	}

	private attachGlobalShortcuts(): void {
		window.addEventListener("keydown", (e) => {
			const target = e.target as HTMLElement | null;
			if (
				target &&
				(target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.closest("dialog[open]"))
			) {
				return;
			}
			if (e.key === "f" || e.key === "F") {
				this.setInputMode("fill");
			} else if (e.key === "x" || e.key === "X") {
				this.setInputMode("mark");
			}
		});
	}

	private bootstrapInitialPuzzle(): void {
		const params = new URLSearchParams(window.location.search);
		const urlSeed = params.get("seed");
		if (urlSeed) {
			try {
				const parsed = parseSeedInput(urlSeed, this.settings.defaultSize);
				this.loadFreePlaySeed(parsed.seed);
				return;
			} catch {
				this.showToast("Invalid seed in URL — starting a random puzzle");
			}
		}

		const saved = loadActiveGame();
		if (saved) {
			try {
				const puzzle = generatePuzzle(saved.seed);
				this.mode = "free";
				this.session = createGameSession(puzzle, saved);
				this.syncUrlSeed(puzzle.seed);
				this.renderAll();
				return;
			} catch {
				// fall through to fresh random
			}
		}

		this.startRandomFreePlay(this.settings.defaultSize);
	}

	private openDaily(): void {
		this.dailyInfo = getDailyPuzzleInfo();
		const existing = loadDailyRecord(this.dailyInfo.dateKey);

		if (existing && existing.status === "completed") {
			openVictoryModal({
				isDaily: true,
				dateKey: existing.dateKey,
				seed: existing.seed,
				size: this.dailyInfo.size,
				moves: existing.moves,
				mistakes: existing.mistakes,
				onShare: () =>
					this.copyText(
						this.formatShareText(
							true,
							existing.seed,
							existing.moves,
							existing.mistakes,
							existing.dateKey
						),
						"Daily result copied"
					),
				onNewRandom: () => this.startRandomFreePlay(this.settings.defaultSize),
			});
			return;
		}

		const puzzle = generatePuzzle(this.dailyInfo.seed);
		this.mode = "daily";
		this.session = createGameSession(
			puzzle,
			existing
				? {
						board: existing.board,
						moves: existing.moves,
						mistakes: existing.mistakes,
					}
				: undefined
		);

		this.persistCurrent();
		this.syncUrlSeed(null);
		this.renderAll();
	}

	private startRandomFreePlay(size: GridSize): void {
		const seed = generateRandomSeed(size);
		this.loadFreePlaySeed(seed);
	}

	private loadFreePlaySeed(seed: string): void {
		const puzzle = generatePuzzle(seed);
		this.mode = "free";
		const saved = loadActiveGame();
		this.session = createGameSession(
			puzzle,
			saved && saved.seed === puzzle.seed ? saved : undefined
		);
		this.persistCurrent();
		this.syncUrlSeed(puzzle.seed);
		this.renderAll();
	}

	private restartCurrent(): void {
		if (this.mode === "daily") {
			this.showToast("Daily Puzzle allows one attempt per day");
			return;
		}
		resetSession(this.session);
		this.persistCurrent();
		this.renderAll();
	}

	private handleAction(
		row: number,
		col: number,
		action: "fill" | "mark"
	): void {
		if (this.session.solved) return;

		const result =
			action === "fill"
				? applyFill(this.session, row, col, {
						autoMarkCompleted: this.settings.autoMarkCompleted,
					})
				: applyMark(this.session, row, col);

		if (result.kind === "noop") return;

		if (result.kind === "mistake") {
			this.renderer.flashMistake(result.attempt, result.cells);
			this.updateHud();
			this.persistCurrent();
			return;
		}

		this.renderer.updateBoard(this.session.board);
		this.updateHud();
		this.persistCurrent();

		if (this.session.solved) {
			this.handleVictory();
		}
	}

	private handleVictory(): void {
		const { puzzle, moves, mistakes } = this.session;
		const completedAt = new Date().toISOString();

		if (this.mode === "daily") {
			saveDailyRecord({
				dateKey: this.dailyInfo.dateKey,
				startIso: this.dailyInfo.startIso,
				seed: puzzle.seed,
				status: "completed",
				board: this.session.board,
				moves,
				mistakes,
				completedAt,
			});
			recordCompletion({
				seed: puzzle.seed,
				size: puzzle.size,
				moves,
				mistakes,
				completedAt,
				isDaily: true,
				dateKey: this.dailyInfo.dateKey,
			});
			this.updateDailyButton();
		} else {
			recordCompletion({
				seed: puzzle.seed,
				size: puzzle.size,
				moves,
				mistakes,
				completedAt,
				isDaily: false,
			});
		}

		const isDaily = this.mode === "daily";
		const dateKey = isDaily ? this.dailyInfo.dateKey : undefined;
		const best = isDaily ? undefined : getBestForSeed(puzzle.seed);

		window.setTimeout(() => {
			openVictoryModal({
				isDaily,
				dateKey,
				seed: puzzle.seed,
				size: puzzle.size,
				moves,
				mistakes,
				best,
				onShare: () =>
					this.copyText(
						this.formatShareText(
							isDaily,
							puzzle.seed,
							moves,
							mistakes,
							dateKey
						),
						"Result copied"
					),
				onNewRandom: () => this.startRandomFreePlay(this.settings.defaultSize),
			});
		}, 260);
	}

	private persistCurrent(): void {
		if (this.mode === "daily") {
			saveDailyRecord({
				dateKey: this.dailyInfo.dateKey,
				startIso: this.dailyInfo.startIso,
				seed: this.session.puzzle.seed,
				status: this.session.solved ? "completed" : "in_progress",
				board: this.session.board,
				moves: this.session.moves,
				mistakes: this.session.mistakes,
				completedAt: this.session.solved ? new Date().toISOString() : undefined,
			});
		} else {
			saveActiveGame(serializeSession(this.session));
		}
	}

	private setInputMode(mode: InputMode): void {
		this.inputMode = mode;
		const isFill = mode === "fill";
		this.modeFillBtn.classList.toggle("is-active", isFill);
		this.modeFillBtn.setAttribute("aria-pressed", String(isFill));
		this.modeMarkBtn.classList.toggle("is-active", !isFill);
		this.modeMarkBtn.setAttribute("aria-pressed", String(!isFill));
	}

	private renderAll(): void {
		this.renderer.renderPuzzle(this.session.puzzle, this.session.board);
		this.seedBtn.textContent = this.session.puzzle.seed;
		this.modeTagEl.textContent =
			this.mode === "daily" ? `Daily · ${this.dailyInfo.dateKey}` : "Free Play";
		this.modeTagEl.classList.toggle("is-daily", this.mode === "daily");
		this.resetBtn.disabled = this.mode === "daily";
		this.updateDailyButton();
		this.updateHud();
	}

	private updateDailyButton(): void {
		this.dailyInfo = getDailyPuzzleInfo();
		const daily = loadDailyRecord(this.dailyInfo.dateKey);
		const completed = daily?.status === "completed";
		this.dailyBtn.classList.toggle("is-done", completed);
		this.dailyBtn.classList.toggle("is-active", this.mode === "daily");
		this.dailyBtn.innerHTML = completed
			? `${icons.check}<span>Daily</span>`
			: `${icons.calendar}<span>Daily</span>`;
	}

	private updateHud(): void {
		this.movesEl.textContent = String(this.session.moves);
		this.mistakesEl.textContent = String(this.session.mistakes);
		this.mistakesEl.classList.toggle("has-mistakes", this.session.mistakes > 0);
	}

	private syncUrlSeed(seed: string | null): void {
		const url = new URL(window.location.href);
		if (seed) {
			url.searchParams.set("seed", seed);
		} else {
			url.searchParams.delete("seed");
		}
		window.history.replaceState(null, "", url.toString());
	}

	private formatShareText(
		isDaily: boolean,
		seed: string,
		moves: number,
		mistakes: number,
		dateKey?: string
	): string {
		if (isDaily) {
			return `Fillup Daily (${dateKey ?? ""}) · 7×7\n${moves} moves · ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`;
		}
		return `Fillup · Seed ${seed}\n${moves} moves · ${mistakes} ${mistakes === 1 ? "mistake" : "mistakes"}`;
	}

	private async copyText(text: string, label: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
			this.showToast(label);
		} catch {
			this.showToast("Could not copy automatically");
		}
	}

	private showToast(message: string): void {
		this.toastEl.textContent = message;
		this.toastEl.hidden = false;
		if (this.toastTimer !== null) {
			window.clearTimeout(this.toastTimer);
		}
		this.toastTimer = window.setTimeout(() => {
			this.toastEl.hidden = true;
			this.toastTimer = null;
		}, 2200);
	}
}
