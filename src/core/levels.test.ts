import { describe, expect, it } from "vitest";
import { getDailyPuzzleInfoForDateKey } from "./daily";
import {
	getDateKeyForLevel,
	getLevelPuzzleInfo,
	LEVEL_PUZZLE_SIZE,
} from "./levels";

describe("level puzzle helpers", () => {
	it("maps level numbers to days since 2000-01-01", () => {
		expect(getDateKeyForLevel(1)).toBe("2000-01-02");
		expect(getDateKeyForLevel(31)).toBe("2000-02-01");
		expect(getDateKeyForLevel(366)).toBe("2001-01-01"); // 2000 is a leap year
	});

	it("rejects non-positive or non-integer level numbers", () => {
		expect(() => getDateKeyForLevel(0)).toThrow();
		expect(() => getDateKeyForLevel(-5)).toThrow();
		expect(() => getDateKeyForLevel(1.5)).toThrow();
	});

	it("reuses daily puzzle seed logic for each level at 7x7", () => {
		const level1 = getLevelPuzzleInfo(1);
		const level2 = getLevelPuzzleInfo(2);
		const dailyForLevel1 = getDailyPuzzleInfoForDateKey("2000-01-02");

		expect(level1.level).toBe(1);
		expect(level1.size).toBe(LEVEL_PUZZLE_SIZE);
		expect(level1.dateKey).toBe(dailyForLevel1.dateKey);
		expect(level1.startIso).toBe(dailyForLevel1.startIso);
		expect(level1.seed).toBe(dailyForLevel1.seed);
		expect(level2.seed).not.toBe(level1.seed);
	});
});
