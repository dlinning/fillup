import { describe, expect, it } from "vitest";
import {
	buildRegions,
	computeLineCounts,
	createEmptyBoard,
	getAutoMarkCells,
	getCellsAtOrBelowRow,
	isRegionConnected,
	isValidCompletedBoard,
} from "./rules";
import { CELL_STATE_IDS } from "./types";

describe("aquarium rules", () => {
	it("fills communicating vessels across arch/U-shaped containers", () => {
		// 3x3 U-shaped container (region 0) wrapping around singleton (region 1)
		// 0 1 0
		// 0 0 0
		// 2 2 2
		const regions = buildRegions([
			[0, 1, 0],
			[0, 0, 0],
			[2, 2, 2],
		]);
		const arch = regions[0]!;
		expect(isRegionConnected(arch)).toBe(true);

		const topFill = getCellsAtOrBelowRow(arch, 0);
		expect(topFill).toHaveLength(5);
		expect(topFill).toEqual(
			expect.arrayContaining([
				{ row: 0, col: 0 },
				{ row: 0, col: 2 },
				{ row: 1, col: 0 },
				{ row: 1, col: 1 },
				{ row: 1, col: 2 },
			])
		);

		const bottomOnly = getCellsAtOrBelowRow(arch, 1);
		expect(bottomOnly).toHaveLength(3);
		expect(bottomOnly.every((c) => c.row === 1)).toBe(true);
	});

	it("counts lines and detects auto-mark X cells including clue 0", () => {
		const board = createEmptyBoard(3);
		board[1]![0] = CELL_STATE_IDS.water;
		board[1]![1] = CELL_STATE_IDS.water;

		const counts = computeLineCounts(board, 3);
		expect(counts.rows).toEqual([0, 2, 0]);
		expect(counts.cols).toEqual([1, 1, 0]);

		const auto = getAutoMarkCells(board, [0, 2, 1], [1, 1, 1]);
		// Row 0 (clue 0), Row 1 (full with 2), Col 0 (full with 1), Col 1 (full with 1)
		expect(auto).toEqual(
			expect.arrayContaining([
				{ row: 0, col: 0 },
				{ row: 0, col: 1 },
				{ row: 0, col: 2 },
				{ row: 1, col: 2 },
				{ row: 2, col: 0 },
				{ row: 2, col: 1 },
			])
		);
		expect(auto.some((c) => c.row === 2 && c.col === 2)).toBe(false);
	});

	it("validates horizontal water-level constraint on completed boards", () => {
		const regions = buildRegions([
			[0, 0],
			[0, 0],
		]);

		const invalid = createEmptyBoard(2);
		invalid[0]![0] = CELL_STATE_IDS.water;
		invalid[1]![0] = CELL_STATE_IDS.water;
		expect(isValidCompletedBoard(invalid, regions, [1, 1], [2, 0])).toBe(false);

		const valid = createEmptyBoard(2);
		valid[1]![0] = CELL_STATE_IDS.water;
		valid[1]![1] = CELL_STATE_IDS.water;
		expect(isValidCompletedBoard(valid, regions, [0, 2], [1, 1])).toBe(true);
	});
});
