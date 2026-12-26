import { getDailyPuzzleInfo, type DailyPuzzleInfo } from "../core/daily";
import {
	applyFill,
	applyMark,
	createGameSession,
	getPerfectMoves,
	serializeSession,
	type GameSession,
} from "../core/game";
import { generatePuzzle } from "../core/generator";
import { getLevelPuzzleInfo } from "../core/levels";
import { generateRandomSeed, parseSeedInput } from "../core/prng";
import {
	CELL_STATE_IDS,
	type GameSettings,
	type GridSize,
	type PlayMode,
} from "../core/types";
import {
	clearActiveLevel,
	hasSeenHowToPlay,
	loadActiveGame,
	loadActiveLevel,
	loadCurrentLevel,
	loadDailyRecord,
	loadLastMode,
	loadSettings,
	markHowToPlaySeen,
	recordLevelCompletionProof,
	saveActiveGame,
	saveActiveLevel,
	saveDailyRecord,
	saveLastMode,
	saveSettings,
} from "../storage/localStore";
import { BoardRenderer } from "./boardRenderer";
import { formatDailyShareText, getDifficultyLabel } from "./format";
import { icons } from "./icons";
import {
	openConfirmNewPuzzleModal,
	openHistoryModal,
	openHowToPlayModal,
	openRandomPuzzleModal,
	openSettingsModal,
	openVictoryModal,
} from "./modals";
import { PwaInstallController } from "./pwaInstall";
import { applyTheme, getResolvedTheme } from "./theme";

export class FillupApp {
	private root: HTMLElement;
	private settings: GameSettings;
	private mode: PlayMode = "levels";
	private currentLevel: number;
	private activeLevelNumber: number;
	private dailyInfo: DailyPuzzleInfo;
	private session!: GameSession;
	private renderer: BoardRenderer;
	private pwaInstall!: PwaInstallController;
	private toastTimer: number | null = null;
	private isTouchDevice = false;

	// DOM refs
	private menuBtn!: HTMLButtonElement;
	private menuEl!: HTMLElement;
	private menuDailyBtn!: HTMLButtonElement;
	private menuNextLevelBtn!: HTMLButtonElement;
	private movesEl!: HTMLElement;
	private mistakesEl!: HTMLElement;
	private modeTagEl!: HTMLElement;
	private difficultyTagEl!: HTMLElement;
	private toastEl!: HTMLElement;

	constructor(root: HTMLElement) {
		this.root = root;
		this.settings = loadSettings();
		this.currentLevel = loadCurrentLevel();
		this.activeLevelNumber = this.currentLevel;
		applyTheme(this.settings.theme);
		this.dailyInfo = getDailyPuzzleInfo();

		this.isTouchDevice = window.matchMedia("(pointer: coarse)").matches;

		this.buildShell();
		const boardMount = this.root.querySelector<HTMLElement>("#board-mount")!;
		this.renderer = new BoardRenderer(boardMount, {
			onCellAction: (r, c, action) => this.handleAction(r, c, action),
			getCellState: (r, c) => this.session.board[r]?.[c],
			onNewPuzzle: () => {
				if (this.mode === "random") {
					this.startRandomPuzzle(this.settings.defaultSize);
				} else {
					this.openLevel(this.currentLevel);
				}
			},
			onShareResult: () => {
				if (this.mode !== "daily" || !this.session.solved) {
					return;
				}
				this.copyText(
					formatDailyShareText(
						this.dailyInfo.dateKey,
						this.session.moves,
						this.session.mistakes,
						this.session.completedRegionOrder,
						this.session.regionMistakes
					),
					"Daily result copied"
				);
			},
		});

		this.bootstrapInitialPuzzle();

		if (!hasSeenHowToPlay()) {
			markHowToPlaySeen();
			openHowToPlayModal();
		}
	}

	private buildShell(): void {
		let inputType = this.isTouchDevice ? "Tap" : "Click";

		this.root.innerHTML = `
			<div class="app-shell">
				<div class="header-card">
					<header class="top-bar">
						<div class="brand">
							<span class="brand-logo">${icons.logo}</span>
							<span class="brand-name">FillUp</span>
						</div>
						<div class="hud-mode" id="hud-mode">Level 1</div>
						<div class="top-actions">
							<button type="button" class="icon-btn" id="btn-settings" title="Settings" aria-label="Settings">${icons.settings}</button>
							<div class="menu-wrap">
								<button type="button" class="icon-btn menu-btn" id="btn-menu" title="Menu" aria-label="Menu" aria-haspopup="menu" aria-expanded="false" aria-controls="app-menu">${icons.menu}</button>
								<div class="menu-dropdown" id="app-menu" role="menu" hidden>
									<button type="button" class="menu-item" role="menuitem" id="menu-daily">
										${icons.calendar}<span>Daily Puzzle</span>
									</button>
									<button type="button" class="menu-item" role="menuitem" id="menu-next-level">
										${icons.arrowRight}<span>Next Level</span>
									</button>
									<button type="button" class="menu-item" role="menuitem" id="menu-random">
										${icons.shuffle}<span>Random Puzzle</span>
									</button>
									<hr class="menu-divider" />
									<button type="button" class="menu-item" role="menuitem" id="menu-help">
										${icons.help}<span>How to Play</span>
									</button>
									<button type="button" class="menu-item" role="menuitem" id="menu-history">
										${icons.history}<span>History</span>
									</button>
									<hr class="menu-divider" id="menu-install-divider" />
									<install class="menu-install" id="menu-install">
										<button type="button" class="menu-item" role="menuitem" id="menu-install-fallback">
											${icons.install}<span>Install</span>
										</button>
									</install>
								</div>
							</div>
						</div>
					</header>

					<section class="hud-bar" aria-label="Game status">
						<div class="hud-stat">
							<span class="hud-label">Moves</span>
							<span class="hud-value" id="hud-moves">0</span>
						</div>
						<div class="hud-mode hud-difficulty" id="hud-difficulty">Easy</div>
						<div class="hud-stat">
							<span class="hud-label">Mistakes</span>
							<span class="hud-value" id="hud-mistakes">0</span>
						</div>
					</section>
				</div>

				<main class="board-area" id="board-mount"></main>

				<footer class="control-bar">
					<div class="control-hint" aria-label="Controls">
						<span class="control-hint-item"><strong>${inputType}</strong> <span class="hint-icons" role="img" aria-label="X">${icons.markX}</span></span>
						<span aria-hidden="true">·</span>
						<span class="control-hint-item"><strong>Double ${inputType}</strong> Fill Up</span>
						<span aria-hidden="true">·</span>
						<span class="control-hint-item"><strong>${inputType} and Drag</strong> <span class="hint-icons" role="img" aria-label="Multiple X marks">${icons.markX}${icons.markX}${icons.markX}</span></span>
					</div>
				</footer>

				<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
			</div>
		`;

		this.menuBtn = this.root.querySelector("#btn-menu")!;
		this.menuEl = this.root.querySelector("#app-menu")!;
		this.menuDailyBtn = this.root.querySelector("#menu-daily")!;
		this.menuNextLevelBtn = this.root.querySelector("#menu-next-level")!;
		this.movesEl = this.root.querySelector("#hud-moves")!;
		this.mistakesEl = this.root.querySelector("#hud-mistakes")!;
		this.modeTagEl = this.root.querySelector("#hud-mode")!;
		this.difficultyTagEl = this.root.querySelector("#hud-difficulty")!;
		this.toastEl = this.root.querySelector("#toast")!;

		this.pwaInstall = new PwaInstallController({
			installEl: this.root.querySelector("#menu-install")!,
			dividerEl: this.root.querySelector("#menu-install-divider")!,
			fallbackBtn: this.root.querySelector("#menu-install-fallback"),
			onBeforePrompt: () => this.closeMenu(),
			onFallbackUnavailable: () =>
				this.showToast("Use your browser's menu to install FillUp"),
		});

		this.menuBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			this.toggleMenu();
		});

		document.addEventListener("click", (e) => {
			if (
				!this.menuEl.hidden &&
				!this.menuEl.contains(e.target as Node) &&
				e.target !== this.menuBtn
			) {
				this.closeMenu();
			}
		});

		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && !this.menuEl.hidden) {
				this.closeMenu();
				this.menuBtn.focus();
			}
		});

		this.menuDailyBtn.addEventListener("click", () => {
			this.closeMenu();
			this.openDaily();
		});

		this.menuNextLevelBtn.addEventListener("click", () => {
			this.closeMenu();
			this.requestNextLevel();
		});

		this.root.querySelector("#menu-random")?.addEventListener("click", () => {
			this.closeMenu();
			openRandomPuzzleModal({
				initialSize: this.settings.defaultSize,
				onStart: (size) => this.requestNewRandomPuzzle(size),
			});
		});

		this.root.querySelector("#menu-help")?.addEventListener("click", () => {
			this.closeMenu();
			openHowToPlayModal();
		});
		this.root.querySelector("#menu-history")?.addEventListener("click", () => {
			this.closeMenu();
			this.dailyInfo = getDailyPuzzleInfo();
			openHistoryModal({
				todayKey: this.dailyInfo.dateKey,
			});
		});
		this.root.querySelector("#btn-settings")?.addEventListener("click", () => {
			this.closeMenu();
			openSettingsModal({
				settings: this.settings,
				resolvedTheme: getResolvedTheme(this.settings.theme),
				onChange: (next) => {
					this.settings = next;
					saveSettings(next);
					applyTheme(next.theme);
				},
			});
		});
	}

	private toggleMenu(): void {
		if (this.menuEl.hidden) {
			this.updateDailyMenuState();
			this.updateNextLevelState();
			this.pwaInstall.updateMenuState();
			this.menuEl.hidden = false;
			this.menuBtn.setAttribute("aria-expanded", "true");
		} else {
			this.closeMenu();
		}
	}

	private closeMenu(): void {
		this.menuEl.hidden = true;
		this.menuBtn.setAttribute("aria-expanded", "false");
	}

	private bootstrapInitialPuzzle(): void {
		const params = new URLSearchParams(window.location.search);
		const urlSeed = params.get("seed");
		if (urlSeed) {
			try {
				const parsed = parseSeedInput(urlSeed, this.settings.defaultSize);
				this.loadRandomSeed(parsed.seed);
				return;
			} catch {
				this.showToast("Invalid seed in URL — starting current level");
			}
		}

		const lastMode = loadLastMode();
		if (lastMode === "daily") {
			this.dailyInfo = getDailyPuzzleInfo();
			const existing = loadDailyRecord(this.dailyInfo.dateKey);
			const puzzle = generatePuzzle(this.dailyInfo.seed);
			this.mode = "daily";
			this.session = createGameSession(puzzle, existing ?? undefined);
			this.syncUrlSeed(null);
			this.renderAll();
			return;
		}

		if (lastMode === "random") {
			const saved = loadActiveGame();
			if (saved) {
				try {
					const puzzle = generatePuzzle(saved.seed);
					this.mode = "random";
					this.session = createGameSession(puzzle, saved);
					this.syncUrlSeed(puzzle.seed);
					this.renderAll();
					return;
				} catch {
					// fall through to fresh random
				}
			}
			this.startRandomPuzzle(this.settings.defaultSize);
			return;
		}

		this.openLevel(this.currentLevel);
	}

	private openLevel(level: number): void {
		const info = getLevelPuzzleInfo(level);
		const puzzle = generatePuzzle(info.seed);
		this.mode = "levels";
		this.activeLevelNumber = level;
		saveLastMode("levels");

		const saved = loadActiveLevel();
		const matchingSaved =
			saved && saved.level === level && saved.seed === puzzle.seed
				? saved
				: undefined;
		this.session = createGameSession(puzzle, matchingSaved);
		this.persistCurrent();
		this.syncUrlSeed(null);
		this.renderAll();
	}

	private requestNextLevel(): void {
		if (this.mode !== "levels") {
			this.openLevel(this.currentLevel);
			return;
		}
		if (!this.session.solved) {
			this.showToast(
				`Complete Level ${this.activeLevelNumber} to unlock the next level`
			);
			return;
		}
		this.openLevel(this.currentLevel);
	}

	private openDaily(): void {
		this.dailyInfo = getDailyPuzzleInfo();
		const existing = loadDailyRecord(this.dailyInfo.dateKey);

		if (existing && existing.status === "completed") {
			const completedPuzzle = generatePuzzle(existing.seed);
			openVictoryModal({
				mode: "daily",
				dateKey: existing.dateKey,
				seed: existing.seed,
				size: this.dailyInfo.size,
				moves: existing.moves,
				perfectMoves: getPerfectMoves(completedPuzzle),
				mistakes: existing.mistakes,
				onShare: () =>
					this.copyText(
						formatDailyShareText(
							existing.dateKey,
							existing.moves,
							existing.mistakes,
							existing.completedRegionOrder,
							existing.regionMistakes
						),
						"Daily result copied"
					),
				onPrimaryAction: () => this.openLevel(this.currentLevel),
			});
			return;
		}

		const puzzle = generatePuzzle(this.dailyInfo.seed);
		this.mode = "daily";
		saveLastMode("daily");
		this.session = createGameSession(puzzle, existing ?? undefined);

		this.persistCurrent();
		this.syncUrlSeed(null);
		this.renderAll();
	}

	private isSessionInProgress(): boolean {
		if (!this.session || this.session.solved) {
			return false;
		}
		if (this.session.moves > 0 || this.session.mistakes > 0) {
			return true;
		}
		return this.session.board.some((row) =>
			row.some((cell) => cell !== CELL_STATE_IDS.unknown)
		);
	}

	private requestNewRandomPuzzle(size: GridSize): void {
		if (this.mode === "random" && this.isSessionInProgress()) {
			openConfirmNewPuzzleModal({
				onConfirm: () => this.startRandomPuzzle(size),
			});
			return;
		}
		this.startRandomPuzzle(size);
	}

	private startRandomPuzzle(size: GridSize): void {
		const seed = generateRandomSeed(size);
		this.loadRandomSeed(seed);
	}

	private loadRandomSeed(seed: string): void {
		const puzzle = generatePuzzle(seed);
		this.mode = "random";
		saveLastMode("random");
		const saved = loadActiveGame();
		let matchingSaved = undefined;
		if (saved && saved.seed === puzzle.seed) {
			matchingSaved = saved;
		}
		this.session = createGameSession(puzzle, matchingSaved);
		this.persistCurrent();
		this.syncUrlSeed(puzzle.seed);
		this.renderAll();
	}

	private handleAction(
		row: number,
		col: number,
		action: "fill" | "mark"
	): void {
		if (this.session.solved) {
			return;
		}

		let result;
		if (action === "fill") {
			result = applyFill(this.session, row, col, {
				autoMarkCompleted: this.settings.autoMarkCompleted,
			});
		} else {
			result = applyMark(this.session, row, col);
		}

		if (result.kind === "noop") {
			return;
		}

		if (result.kind === "mistake") {
			if (result.markedCell) {
				this.renderer.updateBoard(
					this.session.board,
					this.session.mistakeMarkKeys
				);
			}
			this.renderer.flashMistake(result.attempt, result.cells);
			this.updateHud();
			this.persistCurrent();
			return;
		}

		const autoMarked = result.kind === "filled" ? result.autoMarked : [];
		const origin = result.kind === "filled" ? { row, col } : undefined;
		this.renderer.updateBoard(
			this.session.board,
			this.session.mistakeMarkKeys,
			autoMarked,
			origin
		);
		this.updateHud();
		this.persistCurrent();

		if (this.session.solved) {
			this.renderer.setSolved(
				true,
				this.mode === "daily",
				this.mode === "random" ? "new-puzzle" : "next-level"
			);
			this.handleVictory();
		}
	}

	private handleVictory(): void {
		const { puzzle, moves, mistakes } = this.session;
		const completedAt = new Date().toISOString();
		const completedMode = this.mode;
		const completedLevel =
			completedMode === "levels" ? this.activeLevelNumber : undefined;

		if (completedMode === "daily") {
			saveDailyRecord({
				dateKey: this.dailyInfo.dateKey,
				startIso: this.dailyInfo.startIso,
				seed: puzzle.seed,
				status: "completed",
				board: this.session.board,
				moves,
				mistakes,
				regionMistakes: { ...this.session.regionMistakes },
				completedRegionOrder: [...this.session.completedRegionOrder],
				mistakeMarkKeys: [...this.session.mistakeMarkKeys],
				completedAt,
			});
			this.updateDailyMenuState();
		} else if (completedMode === "levels") {
			this.currentLevel = recordLevelCompletionProof({
				level: this.activeLevelNumber,
				seed: puzzle.seed,
				moves,
				mistakes,
			});
			clearActiveLevel();
			this.updateNextLevelState();
		}

		const dateKey =
			completedMode === "daily" ? this.dailyInfo.dateKey : undefined;

		window.setTimeout(() => {
			openVictoryModal({
				mode: completedMode,
				level: completedLevel,
				dateKey,
				seed: puzzle.seed,
				size: puzzle.size,
				moves,
				perfectMoves: getPerfectMoves(puzzle),
				mistakes,
				onShare:
					completedMode === "daily"
						? () =>
								this.copyText(
									formatDailyShareText(
										dateKey ?? "",
										moves,
										mistakes,
										this.session.completedRegionOrder,
										this.session.regionMistakes
									),
									"Daily result copied"
								)
						: undefined,
				onPrimaryAction: () => {
					if (completedMode === "random") {
						this.startRandomPuzzle(this.settings.defaultSize);
					} else {
						this.openLevel(this.currentLevel);
					}
				},
			});
		}, 260);
	}

	private persistCurrent(): void {
		if (this.mode === "daily") {
			let status: "completed" | "in_progress" = "in_progress";
			let completedAt: string | undefined;
			if (this.session.solved) {
				status = "completed";
				completedAt = new Date().toISOString();
			}
			saveDailyRecord({
				dateKey: this.dailyInfo.dateKey,
				startIso: this.dailyInfo.startIso,
				seed: this.session.puzzle.seed,
				status,
				board: this.session.board,
				moves: this.session.moves,
				mistakes: this.session.mistakes,
				regionMistakes: { ...this.session.regionMistakes },
				completedRegionOrder: [...this.session.completedRegionOrder],
				mistakeMarkKeys: [...this.session.mistakeMarkKeys],
				completedAt,
			});
		} else if (this.mode === "levels") {
			if (this.session.solved) {
				clearActiveLevel();
			} else {
				saveActiveLevel({
					...serializeSession(this.session),
					level: this.activeLevelNumber,
				});
			}
		} else {
			saveActiveGame(serializeSession(this.session));
		}
	}

	private renderAll(): void {
		this.renderer.renderPuzzle(
			this.session.puzzle,
			this.session.board,
			this.session.mistakeMarkKeys
		);
		this.renderer.setSolved(
			this.session.solved,
			this.mode === "daily",
			this.mode === "random" ? "new-puzzle" : "next-level"
		);
		let modeText = `Level ${this.activeLevelNumber.toLocaleString()}`;
		if (this.mode === "daily") {
			modeText = `Daily · ${this.dailyInfo.dateKey}`;
		} else if (this.mode === "random") {
			modeText = "Random";
		}
		this.modeTagEl.textContent = modeText;
		this.modeTagEl.classList.toggle("is-daily", this.mode === "daily");
		this.difficultyTagEl.textContent = getDifficultyLabel(
			this.session.puzzle.difficulty
		);
		this.updateNextLevelState();
		this.updateDailyMenuState();
		this.updateHud();
	}

	private updateNextLevelState(): void {
		const locked = this.mode === "levels" && !this.session.solved;
		this.menuNextLevelBtn.disabled = locked;
		if (locked) {
			const msg = `Complete Level ${this.activeLevelNumber} to unlock Level ${this.activeLevelNumber + 1}`;
			this.menuNextLevelBtn.title = msg;
		} else {
			this.menuNextLevelBtn.title = "";
		}
	}

	private updateDailyMenuState(): void {
		this.dailyInfo = getDailyPuzzleInfo();
		const daily = loadDailyRecord(this.dailyInfo.dateKey);
		const completed = daily?.status === "completed";
		this.menuBtn.classList.toggle("has-daily-dot", !completed);
		this.menuDailyBtn.classList.toggle("has-daily-dot", !completed);
		this.menuDailyBtn.disabled = false;
		if (completed) {
			this.menuDailyBtn.innerHTML = `${icons.check}<span>Daily Result</span>`;
		} else {
			this.menuDailyBtn.innerHTML = `${icons.calendar}<span>Daily Puzzle</span>`;
		}
	}

	private updateHud(): void {
		const perfectMoves = getPerfectMoves(this.session.puzzle);
		const isPerfect = this.session.solved && this.session.moves <= perfectMoves;
		this.movesEl.innerHTML = `<span class="${isPerfect ? "is-perfect" : ""}">${this.session.moves}</span><span class="moves-perfect">/${perfectMoves}</span>`;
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
