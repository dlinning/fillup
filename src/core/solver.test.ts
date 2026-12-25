import { describe, expect, it } from "vitest";
import { buildRegions, createEmptyBoard } from "./rules";
import { hasConsistentSolution, solveAquarium } from "./solver";
import { CELL_STATE_IDS } from "./types";

describe("aquarium solver", () => {
	it("finds the exact unique solution for the mockup.png 7x7 puzzle", () => {
		const regionGrid = [
			[0, 1, 1, 1, 1, 2, 2],
			[0, 0, 0, 3, 4, 2, 2],
			[5, 5, 5, 5, 5, 2, 2],
			[5, 6, 6, 5, 5, 2, 7],
			[8, 6, 6, 9, 5, 2, 7],
			[8, 8, 9, 9, 9, 2, 7],
			[8, 8, 9, 9, 9, 2, 2],
		];
		const rowClues = [4, 4, 0, 3, 1, 2, 7];
		const colClues = [4, 4, 3, 4, 4, 1, 1];
		const regions = buildRegions(regionGrid);

		const result = solveAquarium(regions, rowClues, colClues, { limit: 2 });
		expect(result.isUnique).toBe(true);
		expect(result.solutions).toHaveLength(1);

		expect(result.solutions[0]).toEqual([
			[false, true, true, true, true, false, false],
			[true, true, true, true, false, false, false],
			[false, false, false, false, false, false, false],
			[true, false, false, true, true, false, false],
			[false, false, false, false, true, false, false],
			[true, true, false, false, false, false, false],
			[true, true, true, true, true, true, true],
		]);
	});

	it("detects multiple solutions and validates consistency for either", () => {
		// Two 1x1 containers in a 2x2 diagonal checkerboard: 2 valid solutions
		const regions = buildRegions([
			[0, 1],
			[2, 3],
		]);
		const rowClues = [1, 1];
		const colClues = [1, 1];

		const res = solveAquarium(regions, rowClues, colClues, { limit: 2 });
		expect(res.isUnique).toBe(false);
		expect(res.solutions).toHaveLength(2);

		const boardA = createEmptyBoard(2);
		boardA[0]![0] = CELL_STATE_IDS.water;
		expect(hasConsistentSolution(regions, rowClues, colClues, boardA)).toBe(
			true
		);

		const boardB = createEmptyBoard(2);
		boardB[0]![1] = CELL_STATE_IDS.water;
		expect(hasConsistentSolution(regions, rowClues, colClues, boardB)).toBe(
			true
		);

		const inconsistent = createEmptyBoard(2);
		inconsistent[0]![0] = CELL_STATE_IDS.water;
		inconsistent[0]![1] = CELL_STATE_IDS.water;
		expect(
			hasConsistentSolution(regions, rowClues, colClues, inconsistent)
		).toBe(false);
	});

	it("detects unsatisfiable boards", () => {
		const regions = buildRegions([
			[0, 0],
			[1, 1],
		]);
		const res = solveAquarium(regions, [1, 1], [1, 1], { limit: 2 });
		expect(res.solutions).toHaveLength(0);
		expect(res.isUnique).toBe(false);
	});
});
