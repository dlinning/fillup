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
	type CompletionRecord,
	type DailyRecord,
	type GameSettings,
	type PlayMode,
	type SavedActiveGame,
	type SavedActiveLevel,
} from "../core/types";

const STORAGE_KEYS = {
	history: "fillup:v1:history",
	active: "fillup:v1:active",
	activeLevel: "fillup:v1:activeLevel",
	levelChain: "fillup:v1:levelChain",
	daily: "fillup:v1:daily",
	settings: "fillup:v1:settings",
	lastMode: "fillup:v1:lastMode",
	seenHowToPlay: "fillup:v1:seenHowToPlay",
} as const;

export function hasSeenHowToPlay(): boolean {
	try {
		return window.localStorage.getItem(STORAGE_KEYS.seenHowToPlay) === "true";
	} catch {
		return false;
	}
}

export function markHowToPlaySeen(): void {
	try {
		window.localStorage.setItem(STORAGE_KEYS.seenHowToPlay, "true");
	} catch {
		// ignore
	}
}

export type LastPlayMode = PlayMode;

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

export function saveLastMode(mode: LastPlayMode): void {
	try {
		window.localStorage.setItem(STORAGE_KEYS.lastMode, mode);
	} catch {
		// ignore
	}
}

export function loadLevelProofChain(): LevelProofChain {
	const raw = readJson<unknown>(STORAGE_KEYS.levelChain, null);
	if (!raw) {
		return createEmptyLevelChain();
	}
	return verifyLevelProofChain(raw);
}

export function loadCurrentLevel(): number {
	return getCurrentLevelFromChain(loadLevelProofChain());
}

export function recordLevelCompletionProof(completion: {
	level: number;
	seed: string;
	moves: number;
	mistakes: number;
}): number {
	const currentChain = loadLevelProofChain();
	const nextChain = appendLevelCompletion(currentChain, completion);
	writeJson(STORAGE_KEYS.levelChain, nextChain);
	return getCurrentLevelFromChain(nextChain);
}

const MAX_HISTORY_ENTRIES = 500;

export const DEFAULT_SETTINGS: GameSettings = {
	defaultSize: DEFAULT_GRID_SIZE,
	autoMarkCompleted: true,
	doubleTapToFill: false,
};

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

function writeJson<T>(key: string, value: T): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Ignore quota/private-mode storage failures gracefully
	}
}

export function loadHistory(): CompletionRecord[] {
	const data = readJson<unknown>(STORAGE_KEYS.history, []);
	if (Array.isArray(data)) {
		return data as CompletionRecord[];
	}
	return [];
}

export function recordCompletion(entry: CompletionRecord): void {
	const history = loadHistory();
	history.unshift(entry);
	if (history.length > MAX_HISTORY_ENTRIES) {
		history.length = MAX_HISTORY_ENTRIES;
	}
	writeJson(STORAGE_KEYS.history, history);
}

export function clearHistory(): void {
	writeJson(STORAGE_KEYS.history, []);
}

export function getBestForSeed(seed: string): CompletionRecord | undefined {
	const matches = loadHistory().filter((r) => r.seed === seed && !r.isDaily);
	if (matches.length === 0) {
		return undefined;
	}
	matches.sort((a, b) => {
		if (a.mistakes !== b.mistakes) {
			return a.mistakes - b.mistakes;
		}
		return a.moves - b.moves;
	});
	return matches[0];
}

export interface AggregateStats {
	totalPlayed: number;
	perfectWins: number;
	avgMoves: number;
	avgMistakes: number;
}

export function listLevelHistory(): CompletionRecord[] {
	return loadHistory().filter(
		(r) => !r.isDaily && (r.mode === "levels" || typeof r.level === "number")
	);
}

export function listRandomHistory(): CompletionRecord[] {
	return loadHistory().filter(
		(r) => !r.isDaily && r.mode !== "levels" && typeof r.level !== "number"
	);
}

export function getStatsForRecords(
	history: CompletionRecord[]
): AggregateStats {
	if (history.length === 0) {
		return { totalPlayed: 0, perfectWins: 0, avgMoves: 0, avgMistakes: 0 };
	}
	const totalMoves = history.reduce((sum, r) => sum + r.moves, 0);
	const totalMistakes = history.reduce((sum, r) => sum + r.mistakes, 0);
	const perfectWins = history.filter((r) => r.mistakes === 0).length;
	return {
		totalPlayed: history.length,
		perfectWins,
		avgMoves: Math.round((totalMoves / history.length) * 10) / 10,
		avgMistakes: Math.round((totalMistakes / history.length) * 10) / 10,
	};
}

export function getAggregateStats(): AggregateStats {
	return getStatsForRecords(listRandomHistory());
}

export function loadActiveGame(): SavedActiveGame | null {
	const data = readJson<SavedActiveGame | null>(STORAGE_KEYS.active, null);
	if (!data || typeof data.seed !== "string" || !Array.isArray(data.board)) {
		return null;
	}
	return data;
}

export function saveActiveGame(game: SavedActiveGame): void {
	writeJson(STORAGE_KEYS.active, game);
}

export function clearActiveGame(): void {
	try {
		window.localStorage.removeItem(STORAGE_KEYS.active);
	} catch {
		// ignore
	}
}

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

export function saveActiveLevel(game: SavedActiveLevel): void {
	writeJson(STORAGE_KEYS.activeLevel, game);
}

export function clearActiveLevel(): void {
	try {
		window.localStorage.removeItem(STORAGE_KEYS.activeLevel);
	} catch {
		// ignore
	}
}

function loadDailyMap(): Record<string, DailyRecord> {
	const raw = readJson<unknown>(STORAGE_KEYS.daily, {});
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return {};
	}
	return raw as Record<string, DailyRecord>;
}

export function loadDailyRecord(dateKey: string): DailyRecord | null {
	const map = loadDailyMap();
	return map[dateKey] ?? null;
}

export function saveDailyRecord(record: DailyRecord): void {
	const map = loadDailyMap();
	map[record.dateKey] = record;
	writeJson(STORAGE_KEYS.daily, map);
}

export function listDailyScores(): DailyRecord[] {
	const map = loadDailyMap();
	return Object.values(map)
		.filter((r) => r.status === "completed")
		.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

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
		doubleTapToFill: saved.doubleTapToFill,
		theme: saved.theme,
	};
}

export function saveSettings(settings: GameSettings): void {
	writeJson(STORAGE_KEYS.settings, settings);
}
