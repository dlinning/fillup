import { getDailyPuzzleInfoForDateKey } from "./daily";

export const LEVEL_PUZZLE_SIZE = 7;

export interface LevelPuzzleInfo {
	level: number;
	dateKey: string;
	startIso: string;
	seed: string;
	size: number;
}

export function getDateKeyForLevel(level: number): string {
	if (!Number.isInteger(level) || level < 1) {
		throw new Error(`Invalid level number: ${level}`);
	}
	const dt = new Date(Date.UTC(2000, 0, 1 + level));
	const y = String(dt.getUTCFullYear()).padStart(4, "0");
	const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
	const d = String(dt.getUTCDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function getLevelPuzzleInfo(level: number): LevelPuzzleInfo {
	const dateKey = getDateKeyForLevel(level);
	const daily = getDailyPuzzleInfoForDateKey(dateKey);
	return {
		level,
		dateKey: daily.dateKey,
		startIso: daily.startIso,
		seed: daily.seed,
		size: LEVEL_PUZZLE_SIZE,
	};
}
