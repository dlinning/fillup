import { isPerfectGame } from "../core/game";
import {
	appendLevelCompletion,
	createEmptyLevelChain,
	getCurrentLevelFromChain,
	verifyLevelProofChain,
	type LevelProofChain,
} from "../core/levelProof";
import { isValidGridSize } from "../core/prng";
import {
	DEFAULT_GRID_SIZE,
	type DailyRecord,
	type GameSettings,
	type PlayMode,
	type SavedActiveGame,
	type SavedActiveLevel,
} from "../core/types";

const STORAGE_KEYS = {
	active: "fillup:v1:active",
	activeLevel: "fillup:v1:activeLevel",
	levelChain: "fillup:v1:levelChain",
	levelStats: "fillup:v1:levelStats",
	daily: "fillup:v1:daily",
	settings: "fillup:v1:settings",
	lastMode: "fillup:v1:lastMode",
	seenHowToPlay: "fillup:v1:seenHowToPlay",
} as const;

export interface LifetimeLevelStats {
	gamesPlayed: number;
	perfectGames: number;
	totalMoves: number;
	totalMistakes: number;
}

//#region How to Play
/** Returns `false` if the localStorage "has seen how to play" flag is not true */
export function hasSeenHowToPlay(): boolean {
	try {
		return window.localStorage.getItem(STORAGE_KEYS.seenHowToPlay) === "true";
	} catch {
		return false;
	}
}

/** Persists that the onboarding guide has been shown; silently ignores storage errors. */
export function markHowToPlaySeen(): void {
	try {
		window.localStorage.setItem(STORAGE_KEYS.seenHowToPlay, "true");
	} catch {
		// ignore
	}
}
//#endregion

//#region Play Mode State
export type LastPlayMode = PlayMode;

/** Returns the last active play mode, defaulting to `"levels"` if missing, invalid, or unreadable. */
export function loadLastMode(): LastPlayMode {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEYS.lastMode);
		if (raw === "daily" || raw === "random" || raw === "levels") {
			return raw;
		}
		return "levels";
	} catch {
		return "levels";
	}
}

/** Persists the last active play mode; silently ignores storage errors. */
export function saveLastMode(mode: LastPlayMode): void {
	try {
		window.localStorage.setItem(STORAGE_KEYS.lastMode, mode);
	} catch {
		// ignore
	}
}
//#endregion

/** Loads and verifies the stored {@link LevelProofChain}, returning an empty chain if missing or corrupt. */
export function loadLevelProofChain(): LevelProofChain {
	const raw = readJson<unknown>(STORAGE_KEYS.levelChain, null);
	if (!raw) {
		return createEmptyLevelChain();
	}
	return verifyLevelProofChain(raw);
}

/** Returns the next unlocked level number derived from the current {@link LevelProofChain}. */
export function loadCurrentLevel(): number {
	return getCurrentLevelFromChain(loadLevelProofChain());
}

/** Type guard for integers greater than or equal to zero. */
function isNonNegativeInt(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Type guard verifying that a parsed value has all non-negative integer lifetime stat fields. */
function isValidLifetimeLevelStats(
	value: unknown
): value is LifetimeLevelStats {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}
	const stats = value as Partial<LifetimeLevelStats>;
	return (
		isNonNegativeInt(stats.gamesPlayed) &&
		isNonNegativeInt(stats.perfectGames) &&
		isNonNegativeInt(stats.totalMoves) &&
		isNonNegativeInt(stats.totalMistakes)
	);
}

/** Aggregates level stats from the proof chain window (at most the last `MAX_PROOF_WINDOW` levels). */
function computeLevelStatsFromChain(
	chain: LevelProofChain
): LifetimeLevelStats {
	let perfectGames = 0;
	let totalMoves = 0;
	let totalMistakes = 0;
	for (const entry of chain.entries) {
		const isPerfect =
			entry.p !== undefined ? isPerfectGame(entry.m, entry.p) : entry.k === 0;
		if (isPerfect) {
			perfectGames++;
		}
		totalMoves += entry.m;
		totalMistakes += entry.k;
	}
	return {
		gamesPlayed: chain.entries.length,
		perfectGames,
		totalMoves,
		totalMistakes,
	};
}

/**
 * Loads cumulative level stats, falling back to recomputing them from the
 * verified proof chain if the stored record is missing or invalid.
 */
export function loadLifetimeLevelStats(): LifetimeLevelStats {
	const raw = readJson<unknown>(STORAGE_KEYS.levelStats, null);
	if (isValidLifetimeLevelStats(raw)) {
		return raw;
	}
	return computeLevelStatsFromChain(loadLevelProofChain());
}

/**
 * Appends a completed level to the proof chain and updates lifetime stats.
 *
 * Out-of-order or duplicate completions leave both the chain and lifetime stats
 * unchanged. Returns the next unlocked level number.
 */
export function recordLevelCompletionProof(completion: {
	level: number;
	seed: string;
	moves: number;
	perfectMoves: number;
	mistakes: number;
}): number {
	const currentChain = loadLevelProofChain();
	const prevLevel = getCurrentLevelFromChain(currentChain);
	const nextChain = appendLevelCompletion(currentChain, completion);
	const nextLevel = getCurrentLevelFromChain(nextChain);
	writeJson(STORAGE_KEYS.levelChain, nextChain);

	if (nextLevel > prevLevel) {
		const rawStats = readJson<unknown>(STORAGE_KEYS.levelStats, null);
		const baseStats = isValidLifetimeLevelStats(rawStats)
			? rawStats
			: computeLevelStatsFromChain(currentChain);
		const moves = Math.max(0, Math.floor(completion.moves));
		const perfectMoves = Math.max(0, Math.floor(completion.perfectMoves));
		const mistakes = Math.max(0, Math.floor(completion.mistakes));
		writeJson<LifetimeLevelStats>(STORAGE_KEYS.levelStats, {
			gamesPlayed: baseStats.gamesPlayed + 1,
			perfectGames:
				baseStats.perfectGames + (isPerfectGame(moves, perfectMoves) ? 1 : 0),
			totalMoves: baseStats.totalMoves + moves,
			totalMistakes: baseStats.totalMistakes + mistakes,
		});
	}

	return nextLevel;
}

/**
 * Default Game settings object
 */
export const DEFAULT_SETTINGS: GameSettings = {
	defaultSize: DEFAULT_GRID_SIZE,
	autoMarkCompleted: false,
};

/** Parses a JSON value from `localStorage`, returning `fallback` when missing, malformed, or inaccessible. */
function readJson<T>(key: string, fallback: T): T {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) {
			return fallback;
		}
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

/** Serializes and writes a value to `localStorage`; ignores quota and private-mode failures. */
function writeJson<T>(key: string, value: T): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Ignore quota/private-mode storage failures gracefully
	}
}

/** Loads the in-progress random puzzle, returning `null` if absent or missing required shape fields. */
export function loadActiveGame(): SavedActiveGame | null {
	const data = readJson<SavedActiveGame | null>(STORAGE_KEYS.active, null);
	if (!data || typeof data.seed !== "string" || !Array.isArray(data.board)) {
		return null;
	}
	return data;
}

/** Persists the in-progress random puzzle snapshot. */
export function saveActiveGame(game: SavedActiveGame): void {
	writeJson(STORAGE_KEYS.active, game);
}

/** Removes the saved in-progress random puzzle; silently ignores storage errors. */
export function clearActiveGame(): void {
	try {
		window.localStorage.removeItem(STORAGE_KEYS.active);
	} catch {
		// ignore
	}
}

/** Loads the in-progress level snapshot, returning `null` if absent or failing shape/level validation. */
export function loadActiveLevel(): SavedActiveLevel | null {
	const data = readJson<SavedActiveLevel | null>(
		STORAGE_KEYS.activeLevel,
		null
	);
	if (
		!data ||
		typeof data.level !== "number" ||
		!Number.isInteger(data.level) ||
		data.level < 1 ||
		typeof data.seed !== "string" ||
		!Array.isArray(data.board)
	) {
		return null;
	}
	return data;
}

/** Persists the in-progress level snapshot. */
export function saveActiveLevel(game: SavedActiveLevel): void {
	writeJson(STORAGE_KEYS.activeLevel, game);
}

/** Removes the saved in-progress level snapshot; silently ignores storage errors. */
export function clearActiveLevel(): void {
	try {
		window.localStorage.removeItem(STORAGE_KEYS.activeLevel);
	} catch {
		// ignore
	}
}

/** Loads the map of daily puzzle records keyed by `YYYY-MM-DD`, returning `{}` if missing or invalid. */
function loadDailyMap(): Record<string, DailyRecord> {
	const raw = readJson<unknown>(STORAGE_KEYS.daily, {});
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return {};
	}
	return raw as Record<string, DailyRecord>;
}

/** Returns the daily record for `dateKey` (`YYYY-MM-DD`), or `null` if none exists. */
export function loadDailyRecord(dateKey: string): DailyRecord | null {
	const map = loadDailyMap();
	return map[dateKey] ?? null;
}

/** Inserts or replaces a daily puzzle record keyed by its `dateKey`. */
export function saveDailyRecord(record: DailyRecord): void {
	const map = loadDailyMap();
	map[record.dateKey] = record;
	writeJson(STORAGE_KEYS.daily, map);
}

/** Returns completed daily puzzle records sorted newest first by `dateKey`. */
export function listDailyScores(): DailyRecord[] {
	const map = loadDailyMap();
	return Object.values(map)
		.filter((r) => r.status === "completed")
		.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

/**
 * Counts consecutive completed daily puzzles ending on `todayKey` (`YYYY-MM-DD`).
 * Preserves the streak if today is still incomplete as long as yesterday was completed.
 */
export function computeDailyStreak(todayKey: string): number {
	const completedKeys = new Set(listDailyScores().map((r) => r.dateKey));
	if (completedKeys.size === 0) {
		return 0;
	}

	const parseDate = (key: string): Date => {
		const [y, m, d] = key.split("-").map(Number);
		return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
	};
	const formatKey = (dt: Date): string => dt.toISOString().slice(0, 10);

	const cursor = parseDate(todayKey);
	if (!completedKeys.has(todayKey)) {
		cursor.setUTCDate(cursor.getUTCDate() - 1);
	}

	let streak = 0;
	while (completedKeys.has(formatKey(cursor))) {
		streak++;
		cursor.setUTCDate(cursor.getUTCDate() - 1);
	}
	return streak;
}

/** Loads user settings, substituting `DEFAULT_GRID_SIZE` when the stored grid size is invalid. */
export function loadSettings(): GameSettings {
	const saved = readJson<GameSettings>(STORAGE_KEYS.settings, {
		...DEFAULT_SETTINGS,
	});

	let defaultSize = DEFAULT_SETTINGS.defaultSize;
	if (isValidGridSize(saved.defaultSize)) {
		defaultSize = saved.defaultSize;
	}

	return {
		defaultSize,
		autoMarkCompleted: saved.autoMarkCompleted,
		theme: saved.theme,
	};
}

/** Persists user settings to `localStorage`. */
export function saveSettings(settings: GameSettings): void {
	writeJson(STORAGE_KEYS.settings, settings);
}
