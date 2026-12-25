import { describe, expect, it } from "vitest";
import { generatePuzzle } from "./generator";
import { isRegionConnected, isValidCompletedBoard } from "./rules";
import { CELL_STATE_IDS, GRID_SIZES } from "./types";

describe("puzzle generator", () => {
	it("generates identical puzzles deterministically for the same seed", () => {
		const p1 = generatePuzzle("7-K9M2PX");
		const p2 = generatePuzzle("7-k9m2px");
		expect(p1.regionGrid).toEqual(p2.regionGrid);
		expect(p1.rowClues).toEqual(p2.rowClues);
		expect(p1.colClues).toEqual(p2.colClues);
		expect(p1.solution).toEqual(p2.solution);
		expect(p1.isUnique).toBe(p2.isUnique);
	});

	it("generates distinct puzzles for different seeds", () => {
		const p1 = generatePuzzle("7-ALPHA1");
		const p2 = generatePuzzle("7-ALPHA2");
		expect(
			JSON.stringify(p1.regionGrid) !== JSON.stringify(p2.regionGrid) ||
				JSON.stringify(p1.rowClues) !== JSON.stringify(p2.rowClues)
		).toBe(true);
	});

	it("generates valid, connected, solvable puzzles across all sizes 5-10", () => {
		for (const size of GRID_SIZES) {
			for (const suffix of ["A2B3C4", "X7Y8Z9"]) {
				const start = performance.now();
				const puzzle = generatePuzzle(`${size}-${suffix}`);
				const elapsed = performance.now() - start;

				expect(puzzle.size).toBe(size);
				expect(puzzle.regions.length).toBeGreaterThan(0);
				for (const region of puzzle.regions) {
					expect(isRegionConnected(region)).toBe(true);
				}

				const rowSum = puzzle.rowClues.reduce((a, b) => a + b, 0);
				const colSum = puzzle.colClues.reduce((a, b) => a + b, 0);
				expect(rowSum).toBe(colSum);

				const solBoard = puzzle.solution.map((row) =>
					row.map((v) => (v ? CELL_STATE_IDS.water : CELL_STATE_IDS.unknown))
				);
				expect(
					isValidCompletedBoard(
						solBoard,
						puzzle.regions,
						puzzle.rowClues,
						puzzle.colClues
					)
				).toBe(true);

				expect(elapsed).toBeLessThan(2000);
			}
		}
	});

	it("keeps zero-clue rows and columns rare across all grid sizes", () => {
		const sampleSize = 30;
		for (const size of GRID_SIZES) {
			let totalZeros = 0;
			for (let i = 0; i < sampleSize; i++) {
				const code = `Z${i.toString(36).toUpperCase().padStart(5, "0")}`;
				const puzzle = generatePuzzle(`${size}-${code}`);
				const zeros =
					puzzle.rowClues.filter((v) => v === 0).length +
					puzzle.colClues.filter((v) => v === 0).length;
				expect(zeros).toBeLessThanOrEqual(1);
				totalZeros += zeros;
			}
			expect(totalZeros / sampleSize).toBeLessThan(0.25);
		}
	});
});
