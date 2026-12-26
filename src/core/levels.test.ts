import { describe, expect, it } from "vitest";
import { getDailyPuzzleInfoForDateKey } from "./daily";
import { getDateKeyForLevel, getLevelPuzzleInfo } from "./levels";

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

	it("reuses daily puzzle code deterministically with matching seed size prefix", () => {
		const level1 = getLevelPuzzleInfo(1);
		const level1Again = getLevelPuzzleInfo(1);
		const level2 = getLevelPuzzleInfo(2);
		const dailyForLevel1 = getDailyPuzzleInfoForDateKey("2000-01-02");
		const dailyCode = dailyForLevel1.seed.split("-")[1];

		expect(level1.level).toBe(1);
		expect(level1.dateKey).toBe(dailyForLevel1.dateKey);
		expect(level1.startIso).toBe(dailyForLevel1.startIso);
		expect(level1.seed).toBe(`${level1.size}-${dailyCode}`);
		expect(level1).toEqual(level1Again);
		expect(level2.seed).not.toBe(level1.seed);
	});

	it("splits non-10x levels across 5/6/7 with rare 8x8, and every 10th level >= 7", () => {
		const normalCounts = { 5: 0, 6: 0, 7: 0, 8: 0 };
		const bossSizes = new Set<number>();

		for (let level = 1; level <= 200; level++) {
			const info = getLevelPuzzleInfo(level);
			expect(info.seed.startsWith(`${info.size}-`)).toBe(true);

			if (level % 10 === 0) {
				expect(info.size).toBeGreaterThanOrEqual(7);
				expect(info.size).toBeLessThanOrEqual(10);
				bossSizes.add(info.size);
			} else {
				expect(info.size).toBeGreaterThanOrEqual(5);
				expect(info.size).toBeLessThanOrEqual(8);
				normalCounts[info.size as 5 | 6 | 7 | 8] += 1;
			}
		}

		expect(normalCounts[5]).toBeGreaterThan(0);
		expect(normalCounts[6]).toBeGreaterThan(0);
		expect(normalCounts[7]).toBeGreaterThan(0);
		expect(normalCounts[8]).toBeGreaterThan(0);
		expect(normalCounts[8]).toBeLessThan(normalCounts[5]);
		expect(bossSizes.size).toBeGreaterThan(1);
	});
});
