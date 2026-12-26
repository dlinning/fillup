import { describe, expect, it } from "vitest";
import type { DifficultyInfo } from "../core/types";
import { formatDailyShareText, getDifficultyLabel } from "./format";

function makeDifficulty(
	score: number,
	propagationSolved = true
): DifficultyInfo {
	return { score, propagationSolved, backtracks: propagationSolved ? 0 : 1 };
}

describe("getDifficultyLabel", () => {
	it("maps propagation-solved scores to Easy, Medium, Hard, and Expert", () => {
		expect(getDifficultyLabel(makeDifficulty(10))).toBe("Easy");
		expect(getDifficultyLabel(makeDifficulty(11))).toBe("Medium");
		expect(getDifficultyLabel(makeDifficulty(14))).toBe("Medium");
		expect(getDifficultyLabel(makeDifficulty(15))).toBe("Hard");
		expect(getDifficultyLabel(makeDifficulty(18))).toBe("Hard");
		expect(getDifficultyLabel(makeDifficulty(19))).toBe("Expert");
	});

	it("labels puzzles not solved by propagation as Expert regardless of score", () => {
		expect(getDifficultyLabel(makeDifficulty(5, false))).toBe("Expert");
	});
});

describe("formatDailyShareText", () => {
	it("formats daily summary with singular and plural mistake labels", () => {
		expect(formatDailyShareText("2026-12-26", 4, 1)).toBe(
			"Fillup Daily (2026-12-26)\n4 moves · 1 mistake"
		);
		expect(formatDailyShareText("2026-12-26", 5, 0)).toBe(
			"Fillup Daily (2026-12-26)\n5 moves · 0 mistakes"
		);
	});

	it("includes container completion strip when region data is provided", () => {
		expect(
			formatDailyShareText("2026-12-26", 6, 3, [1, 2, 3], { 2: 1, 3: 2 })
		).toBe("Fillup Daily (2026-12-26)\n🟦🟧🟥\n6 moves · 3 mistakes");
	});
});
