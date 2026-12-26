import { getDailyPuzzleInfoForDateKey } from "./daily";
import { createRng, type Rng } from "./prng";
import type { GridSize } from "./types";

// Size 10 was too small on mobile screens
const BOSS_LEVEL_SIZES: readonly GridSize[] = [7, 8, 9];

export interface LevelPuzzleInfo {
	level: number;
	dateKey: string;
	startIso: string;
	seed: string;
	size: GridSize;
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

export function getLevelSize(level: number, rng: Rng): GridSize {
	if (level % 10 === 0) {
		return BOSS_LEVEL_SIZES[Math.floor(rng() * BOSS_LEVEL_SIZES.length)] ?? 7;
	}
	const roll = rng();
	if (roll < 0.05) {
		return 8;
	}
	const remaining = (roll - 0.05) / 0.95;
	if (remaining < 1 / 3) {
		return 5;
	}
	if (remaining < 2 / 3) {
		return 6;
	}
	return 7;
}

export function getLevelPuzzleInfo(level: number): LevelPuzzleInfo {
	const dateKey = getDateKeyForLevel(level);
	const daily = getDailyPuzzleInfoForDateKey(dateKey);
	const code = daily.seed.split("-")[1] ?? daily.seed;
	const sizeRng = createRng(`level-size:${daily.startIso}`);
	const size = getLevelSize(level, sizeRng);
	return {
		level,
		dateKey: daily.dateKey,
		startIso: daily.startIso,
		seed: `${size}-${code}`,
		size,
	};
}
