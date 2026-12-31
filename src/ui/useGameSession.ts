import type { RefObject } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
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
	type CellStateId,
	type GameSettings,
	type GridSize,
	type PlayMode,
} from "../core/types";
import {
	clearActiveLevel,
	loadActiveGame,
	loadActiveLevel,
	loadCurrentLevel,
	loadDailyRecord,
	loadLastMode,
	loadSettings,
	recordLevelCompletionProof,
	saveActiveGame,
	saveActiveLevel,
	saveDailyRecord,
	saveLastMode,
	saveSettings,
} from "../storage/localStore";
import type { BoardRenderer } from "./boardRenderer";
import { formatDailyShareText } from "./format";
import { openConfirmNewPuzzleModal, openVictoryModal } from "./modals";
import { applyTheme } from "./theme";

function syncUrlSeed(seed: string | null): void {
	const url = new URL(window.location.href);
	if (seed) {
		url.searchParams.set("seed", seed);
	} else {
		url.searchParams.delete("seed");
	}
	window.history.replaceState(null, "", url.toString());
}

function isSessionInProgress(session: GameSession | null): boolean {
	if (!session || session.solved) {
		return false;
	}
	if (session.moves > 0 || session.mistakes > 0) {
		return true;
	}
	return session.board.some((row) =>
		row.some((cell) => cell !== CELL_STATE_IDS.unknown)
	);
}

function persistSession(
	mode: PlayMode,
	session: GameSession,
	activeLevelNumber: number,
	dailyInfo: DailyPuzzleInfo
): void {
	if (mode === "daily") {
		let status: "completed" | "in_progress" = "in_progress";
		let completedAt: string | undefined;
		if (session.solved) {
			status = "completed";
			completedAt = new Date().toISOString();
		}
		saveDailyRecord({
			dateKey: dailyInfo.dateKey,
			startIso: dailyInfo.startIso,
			seed: session.puzzle.seed,
			status,
			board: session.board,
			moves: session.moves,
			mistakes: session.mistakes,
			regionMistakes: { ...session.regionMistakes },
			completedRegionOrder: [...session.completedRegionOrder],
			mistakeMarkKeys: [...session.mistakeMarkKeys],
			completedAt,
		});
	} else if (mode === "levels") {
		if (session.solved) {
			clearActiveLevel();
		} else {
			saveActiveLevel({
				...serializeSession(session),
				level: activeLevelNumber,
			});
		}
	} else {
		saveActiveGame(serializeSession(session));
	}
}

export interface UseGameSessionOptions {
	rendererRef: RefObject<BoardRenderer | null>;
	showToast: (message: string) => void;
	copyText: (text: string, label: string) => void;
}

export function useGameSession({
	rendererRef,
	showToast,
	copyText,
}: UseGameSessionOptions) {
	const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
	const [mode, setMode] = useState<PlayMode>("levels");
	const [currentLevel, setCurrentLevel] = useState<number>(() =>
		loadCurrentLevel()
	);
	const [activeLevelNumber, setActiveLevelNumber] = useState<number>(() =>
		loadCurrentLevel()
	);
	const [dailyInfo, setDailyInfo] = useState<DailyPuzzleInfo>(() =>
		getDailyPuzzleInfo()
	);
	const [dailyCompleted, setDailyCompleted] = useState<boolean>(() => {
		const info = getDailyPuzzleInfo();
		return loadDailyRecord(info.dateKey)?.status === "completed";
	});
	const [session, setSession] = useState<GameSession | null>(null);
	const [, setRevision] = useState(0);

	const settingsRef = useRef(settings);
	const modeRef = useRef(mode);
	const currentLevelRef = useRef(currentLevel);
	const activeLevelRef = useRef(activeLevelNumber);
	const dailyInfoRef = useRef(dailyInfo);
	const sessionRef = useRef<GameSession | null>(session);
	const victoryTimerRef = useRef<number | null>(null);

	settingsRef.current = settings;
	modeRef.current = mode;
	currentLevelRef.current = currentLevel;
	activeLevelRef.current = activeLevelNumber;
	dailyInfoRef.current = dailyInfo;
	sessionRef.current = session;

	const cancelPendingVictoryModal = useCallback(() => {
		if (victoryTimerRef.current !== null) {
			window.clearTimeout(victoryTimerRef.current);
			victoryTimerRef.current = null;
		}
	}, []);

	useEffect(() => cancelPendingVictoryModal, [cancelPendingVictoryModal]);

	const refreshDailyStatus = useCallback(() => {
		const info = getDailyPuzzleInfo();
		dailyInfoRef.current = info;
		setDailyInfo(info);
		setDailyCompleted(loadDailyRecord(info.dateKey)?.status === "completed");
		return info;
	}, []);

	const syncRenderer = useCallback(
		(nextMode: PlayMode, nextSession: GameSession) => {
			const renderer = rendererRef.current;
			if (!renderer) {
				return;
			}
			renderer.renderPuzzle(
				nextSession.puzzle,
				nextSession.board,
				nextSession.mistakeMarkKeys
			);
			renderer.setSolved(
				nextSession.solved,
				nextMode === "daily",
				nextMode === "random" ? "new-puzzle" : "next-level"
			);
		},
		[rendererRef]
	);

	const applySession = useCallback(
		(
			nextMode: PlayMode,
			nextSession: GameSession,
			nextActiveLevel: number,
			nextDailyInfo: DailyPuzzleInfo
		) => {
			cancelPendingVictoryModal();
			modeRef.current = nextMode;
			sessionRef.current = nextSession;
			activeLevelRef.current = nextActiveLevel;
			setMode(nextMode);
			setSession(nextSession);
			setActiveLevelNumber(nextActiveLevel);
			syncRenderer(nextMode, nextSession);
			setDailyCompleted(
				loadDailyRecord(nextDailyInfo.dateKey)?.status === "completed"
			);
		},
		[cancelPendingVictoryModal, syncRenderer]
	);

	const openLevel = useCallback(
		(level: number) => {
			const info = getLevelPuzzleInfo(level);
			const puzzle = generatePuzzle(info.seed);
			saveLastMode("levels");
			const saved = loadActiveLevel();
			const matchingSaved =
				saved && saved.level === level && saved.seed === puzzle.seed
					? saved
					: undefined;
			const nextSession = createGameSession(puzzle, matchingSaved);
			persistSession("levels", nextSession, level, dailyInfoRef.current);
			syncUrlSeed(null);
			applySession("levels", nextSession, level, dailyInfoRef.current);
		},
		[applySession]
	);

	const loadRandomSeed = useCallback(
		(seed: string) => {
			const puzzle = generatePuzzle(seed);
			saveLastMode("random");
			const saved = loadActiveGame();
			const matchingSaved =
				saved && saved.seed === puzzle.seed ? saved : undefined;
			const nextSession = createGameSession(puzzle, matchingSaved);
			persistSession(
				"random",
				nextSession,
				activeLevelRef.current,
				dailyInfoRef.current
			);
			syncUrlSeed(puzzle.seed);
			applySession(
				"random",
				nextSession,
				activeLevelRef.current,
				dailyInfoRef.current
			);
		},
		[applySession]
	);

	const startRandomPuzzle = useCallback(
		(size: GridSize) => {
			loadRandomSeed(generateRandomSeed(size));
		},
		[loadRandomSeed]
	);

	const requestNewRandomPuzzle = useCallback(
		(size: GridSize) => {
			if (
				modeRef.current === "random" &&
				isSessionInProgress(sessionRef.current)
			) {
				openConfirmNewPuzzleModal({
					onConfirm: () => startRandomPuzzle(size),
				});
				return;
			}
			startRandomPuzzle(size);
		},
		[startRandomPuzzle]
	);

	const requestNextLevel = useCallback(() => {
		if (modeRef.current !== "levels") {
			openLevel(currentLevelRef.current);
			return;
		}
		if (!sessionRef.current?.solved) {
			showToast(
				`Complete Level ${activeLevelRef.current} to unlock the next level`
			);
			return;
		}
		openLevel(currentLevelRef.current);
	}, [openLevel, showToast]);

	const openDaily = useCallback(() => {
		const info = refreshDailyStatus();
		const existing = loadDailyRecord(info.dateKey);

		if (existing && existing.status === "completed") {
			const completedPuzzle = generatePuzzle(existing.seed);
			openVictoryModal({
				mode: "daily",
				dateKey: existing.dateKey,
				seed: existing.seed,
				size: info.size,
				moves: existing.moves,
				perfectMoves: getPerfectMoves(completedPuzzle),
				mistakes: existing.mistakes,
				onShare: () =>
					copyText(
						formatDailyShareText(
							existing.dateKey,
							existing.moves,
							existing.mistakes,
							existing.completedRegionOrder,
							existing.regionMistakes
						),
						"Daily result copied"
					),
				onPrimaryAction: () => openLevel(currentLevelRef.current),
			});
			return;
		}

		const puzzle = generatePuzzle(info.seed);
		saveLastMode("daily");
		const nextSession = createGameSession(puzzle, existing ?? undefined);
		persistSession("daily", nextSession, activeLevelRef.current, info);
		syncUrlSeed(null);
		applySession("daily", nextSession, activeLevelRef.current, info);
	}, [applySession, copyText, openLevel, refreshDailyStatus]);

	const bootstrapInitialPuzzle = useCallback(() => {
		const params = new URLSearchParams(window.location.search);
		const urlSeed = params.get("seed");
		if (urlSeed) {
			try {
				const parsed = parseSeedInput(urlSeed, settingsRef.current.defaultSize);
				loadRandomSeed(parsed.seed);
				return;
			} catch {
				showToast("Invalid seed in URL — starting current level");
			}
		}

		const lastMode = loadLastMode();
		if (lastMode === "daily") {
			const info = refreshDailyStatus();
			const existing = loadDailyRecord(info.dateKey);
			const puzzle = generatePuzzle(info.seed);
			const nextSession = createGameSession(puzzle, existing ?? undefined);
			syncUrlSeed(null);
			applySession("daily", nextSession, activeLevelRef.current, info);
			return;
		}

		if (lastMode === "random") {
			const saved = loadActiveGame();
			if (saved) {
				try {
					const puzzle = generatePuzzle(saved.seed);
					const nextSession = createGameSession(puzzle, saved);
					syncUrlSeed(puzzle.seed);
					applySession(
						"random",
						nextSession,
						activeLevelRef.current,
						dailyInfoRef.current
					);
					return;
				} catch {
					// fall through to fresh random
				}
			}
			startRandomPuzzle(settingsRef.current.defaultSize);
			return;
		}

		openLevel(currentLevelRef.current);
	}, [
		applySession,
		loadRandomSeed,
		openLevel,
		refreshDailyStatus,
		showToast,
		startRandomPuzzle,
	]);

	const handleVictory = useCallback(
		(completedSession: GameSession) => {
			const { puzzle, moves, mistakes } = completedSession;
			const completedAt = new Date().toISOString();
			const completedMode = modeRef.current;
			const completedLevel =
				completedMode === "levels" ? activeLevelRef.current : undefined;
			const info = dailyInfoRef.current;

			if (completedMode === "daily") {
				saveDailyRecord({
					dateKey: info.dateKey,
					startIso: info.startIso,
					seed: puzzle.seed,
					status: "completed",
					board: completedSession.board,
					moves,
					mistakes,
					regionMistakes: { ...completedSession.regionMistakes },
					completedRegionOrder: [...completedSession.completedRegionOrder],
					mistakeMarkKeys: [...completedSession.mistakeMarkKeys],
					completedAt,
				});
				setDailyCompleted(true);
			} else if (completedMode === "levels") {
				const nextLevel = recordLevelCompletionProof({
					level: activeLevelRef.current,
					seed: puzzle.seed,
					moves,
					perfectMoves: getPerfectMoves(puzzle),
					mistakes,
				});
				currentLevelRef.current = nextLevel;
				setCurrentLevel(nextLevel);
				clearActiveLevel();
			}

			const dateKey = completedMode === "daily" ? info.dateKey : undefined;

			cancelPendingVictoryModal();
			victoryTimerRef.current = window.setTimeout(() => {
				victoryTimerRef.current = null;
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
									copyText(
										formatDailyShareText(
											dateKey ?? "",
											moves,
											mistakes,
											completedSession.completedRegionOrder,
											completedSession.regionMistakes
										),
										"Daily result copied"
									)
							: undefined,
					onPrimaryAction: () => {
						if (completedMode === "random") {
							startRandomPuzzle(settingsRef.current.defaultSize);
						} else {
							openLevel(currentLevelRef.current);
						}
					},
				});
			}, 260);
		},
		[cancelPendingVictoryModal, copyText, openLevel, startRandomPuzzle]
	);

	const handleCellAction = useCallback(
		(row: number, col: number, action: "fill" | "mark") => {
			const current = sessionRef.current;
			if (!current || current.solved) {
				return;
			}

			const result =
				action === "fill"
					? applyFill(current, row, col, {
							autoMarkCompleted: settingsRef.current.autoMarkCompleted,
						})
					: applyMark(current, row, col);

			if (result.kind === "noop") {
				return;
			}

			const renderer = rendererRef.current;
			if (result.kind === "mistake") {
				if (result.markedCell) {
					renderer?.updateBoard(current.board, current.mistakeMarkKeys);
				}
				renderer?.flashMistake(result.attempt, result.cells);
				persistSession(
					modeRef.current,
					current,
					activeLevelRef.current,
					dailyInfoRef.current
				);
				setRevision((r) => r + 1);
				return;
			}

			const autoMarked = result.kind === "filled" ? result.autoMarked : [];
			const origin = result.kind === "filled" ? { row, col } : undefined;
			renderer?.updateBoard(
				current.board,
				current.mistakeMarkKeys,
				autoMarked,
				origin
			);
			persistSession(
				modeRef.current,
				current,
				activeLevelRef.current,
				dailyInfoRef.current
			);
			setRevision((r) => r + 1);

			if (current.solved) {
				renderer?.setSolved(
					true,
					modeRef.current === "daily",
					modeRef.current === "random" ? "new-puzzle" : "next-level"
				);
				handleVictory(current);
			}
		},
		[handleVictory, rendererRef]
	);

	const getCellState = useCallback(
		(row: number, col: number): CellStateId | undefined =>
			sessionRef.current?.board[row]?.[col],
		[]
	);

	const handleBoardNewPuzzle = useCallback(() => {
		if (modeRef.current === "random") {
			startRandomPuzzle(settingsRef.current.defaultSize);
		} else {
			openLevel(currentLevelRef.current);
		}
	}, [openLevel, startRandomPuzzle]);

	const handleBoardShareResult = useCallback(() => {
		const current = sessionRef.current;
		if (modeRef.current !== "daily" || !current?.solved) {
			return;
		}
		copyText(
			formatDailyShareText(
				dailyInfoRef.current.dateKey,
				current.moves,
				current.mistakes,
				current.completedRegionOrder,
				current.regionMistakes
			),
			"Daily result copied"
		);
	}, [copyText]);

	const updateSettings = useCallback((next: GameSettings) => {
		settingsRef.current = next;
		setSettings(next);
		saveSettings(next);
		applyTheme(next.theme);
	}, []);

	return {
		settings,
		mode,
		activeLevelNumber,
		dailyInfo,
		dailyCompleted,
		session,
		bootstrapInitialPuzzle,
		refreshDailyStatus,
		openLevel,
		openDaily,
		requestNextLevel,
		requestNewRandomPuzzle,
		handleCellAction,
		getCellState,
		handleBoardNewPuzzle,
		handleBoardShareResult,
		updateSettings,
	};
}
