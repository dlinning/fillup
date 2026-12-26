import { createRef, render } from "preact";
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
import { AppShell } from "./AppShell";
import { BoardRenderer } from "./boardRenderer";
import { formatDailyShareText, getDifficultyLabel } from "./format";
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
	private toastMessage: string | null = null;
	private menuOpen = false;
	private dailyCompleted = false;
	private isTouchDevice = false;

	// DOM refs
	private menuBtnRef = createRef<HTMLButtonElement>();
	private menuElRef = createRef<HTMLDivElement>();
	private installElRef = createRef<HTMLElement>();
	private installDividerRef = createRef<HTMLHRElement>();
	private installFallbackBtnRef = createRef<HTMLButtonElement>();
	private boardMountRef = createRef<HTMLElement>();

	constructor(root: HTMLElement) {
		this.root = root;
		this.settings = loadSettings();
		this.currentLevel = loadCurrentLevel();
		this.activeLevelNumber = this.currentLevel;
		applyTheme(this.settings.theme);
		this.dailyInfo = getDailyPuzzleInfo();
		this.isTouchDevice = window.matchMedia("(pointer: coarse)").matches;

		this.renderShell();

		this.pwaInstall = new PwaInstallController({
			installEl: this.installElRef.current!,
			dividerEl: this.installDividerRef.current!,
			fallbackBtn: this.installFallbackBtnRef.current,
			onBeforePrompt: () => this.closeMenu(),
			onFallbackUnavailable: () =>
				this.showToast("Use your browser's menu to install FillUp"),
		});

		this.setupGlobalMenuListeners();

		this.renderer = new BoardRenderer(this.boardMountRef.current!, {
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

	private renderShell(): void {
		const inputType = this.isTouchDevice ? "Tap" : "Click";
		let modeText = `Level ${this.activeLevelNumber.toLocaleString()}`;
		if (this.mode === "daily") {
			modeText = `Daily · ${this.dailyInfo.dateKey}`;
		} else if (this.mode === "random") {
			modeText = "Random";
		}

		const nextLevelLocked =
			this.mode === "levels" && !(this.session?.solved ?? false);
		const nextLevelTitle = nextLevelLocked
			? `Complete Level ${this.activeLevelNumber} to unlock Level ${this.activeLevelNumber + 1}`
			: "";

		const moves = this.session?.moves ?? 0;
		const mistakes = this.session?.mistakes ?? 0;
		const perfectMoves = this.session
			? getPerfectMoves(this.session.puzzle)
			: 0;
		const isPerfect = Boolean(this.session?.solved && moves <= perfectMoves);
		const difficultyLabel = this.session
			? getDifficultyLabel(this.session.puzzle.difficulty)
			: "Easy";

		render(
			<AppShell
				inputType={inputType}
				modeText={modeText}
				isDailyMode={this.mode === "daily"}
				difficultyLabel={difficultyLabel}
				moves={moves}
				perfectMoves={perfectMoves}
				isPerfect={isPerfect}
				mistakes={mistakes}
				menuOpen={this.menuOpen}
				dailyCompleted={this.dailyCompleted}
				nextLevelLocked={nextLevelLocked}
				nextLevelTitle={nextLevelTitle}
				toastMessage={this.toastMessage}
				menuBtnRef={this.menuBtnRef}
				menuElRef={this.menuElRef}
				installElRef={this.installElRef}
				installDividerRef={this.installDividerRef}
				installFallbackBtnRef={this.installFallbackBtnRef}
				boardMountRef={this.boardMountRef}
				onToggleMenu={() => this.toggleMenu()}
				onOpenSettings={() => {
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
				}}
				onOpenDaily={() => {
					this.closeMenu();
					this.openDaily();
				}}
				onRequestNextLevel={() => {
					this.closeMenu();
					this.requestNextLevel();
				}}
				onOpenRandom={() => {
					this.closeMenu();
					openRandomPuzzleModal({
						initialSize: this.settings.defaultSize,
						onStart: (size) => this.requestNewRandomPuzzle(size),
					});
				}}
				onOpenHelp={() => {
					this.closeMenu();
					openHowToPlayModal();
				}}
				onOpenHistory={() => {
					this.closeMenu();
					this.dailyInfo = getDailyPuzzleInfo();
					openHistoryModal({
						todayKey: this.dailyInfo.dateKey,
					});
				}}
			/>,
			this.root
		);
	}

	private setupGlobalMenuListeners(): void {
		document.addEventListener("click", (e) => {
			const menuEl = this.menuElRef.current;
			const menuBtn = this.menuBtnRef.current;
			if (
				this.menuOpen &&
				menuEl &&
				!menuEl.contains(e.target as Node) &&
				e.target !== menuBtn
			) {
				this.closeMenu();
			}
		});

		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && this.menuOpen) {
				this.closeMenu();
				this.menuBtnRef.current?.focus();
			}
		});
	}

	private toggleMenu(): void {
		if (!this.menuOpen) {
			this.refreshDailyStatus();
			this.pwaInstall.updateMenuState();
			this.menuOpen = true;
			this.renderShell();
		} else {
			this.closeMenu();
		}
	}

	private closeMenu(): void {
		if (!this.menuOpen) {
			return;
		}
		this.menuOpen = false;
		this.renderShell();
	}

	private refreshDailyStatus(): void {
		this.dailyInfo = getDailyPuzzleInfo();
		const daily = loadDailyRecord(this.dailyInfo.dateKey);
		this.dailyCompleted = daily?.status === "completed";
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
			this.renderShell();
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
		this.renderShell();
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
			this.refreshDailyStatus();
			this.renderShell();
		} else if (completedMode === "levels") {
			this.currentLevel = recordLevelCompletionProof({
				level: this.activeLevelNumber,
				seed: puzzle.seed,
				moves,
				mistakes,
			});
			clearActiveLevel();
			this.renderShell();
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
		this.refreshDailyStatus();
		this.renderShell();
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
		this.toastMessage = message;
		this.renderShell();
		if (this.toastTimer !== null) {
			window.clearTimeout(this.toastTimer);
		}
		this.toastTimer = window.setTimeout(() => {
			this.toastMessage = null;
			this.toastTimer = null;
			this.renderShell();
		}, 2200);
	}
}
