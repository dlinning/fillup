import { describe, expect, it } from "vitest";
import {
	applyFill,
	applyMark,
	createGameSession,
	formatContainerCompletionStrip,
	getPerfectMoves,
	serializeSession,
} from "./game";
import { buildRegions } from "./rules";
import { CELL_STATE_IDS, type Puzzle } from "./types";

function makeUniqueTestPuzzle(): Puzzle {
	// 2x2: top row is region 0 (empty), bottom row is region 1 (full)
	const regionGrid = [
		[0, 0],
		[1, 1],
	];
	const regions = buildRegions(regionGrid);
	return {
		seed: "5-TEST01",
		size: 2,
		regionGrid,
		regions,
		rowClues: [0, 2],
		colClues: [1, 1],
		solution: [
			[false, false],
			[true, true],
		],
		solutionLevels: [0, 1],
		isUnique: true,
		difficulty: { propagationSolved: true, backtracks: 0, score: 2 },
	};
}

function makeAmbiguousTestPuzzle(): Puzzle {
	// Checkerboard 2x2 with 2 valid solutions: (0,0)+(1,1) OR (0,1)+(1,0)
	const regionGrid = [
		[0, 1],
		[2, 3],
	];
	const regions = buildRegions(regionGrid);
	return {
		seed: "5-MULTI1",
		size: 2,
		regionGrid,
		regions,
		rowClues: [1, 1],
		colClues: [1, 1],
		solution: [
			[true, false],
			[false, true],
		],
		solutionLevels: [1, 0, 0, 1],
		isUnique: false,
		difficulty: { propagationSolved: false, backtracks: 2, score: 31 },
	};
}

describe("game session", () => {
	it("counts valid fills, auto-marks completed lines, and detects win", () => {
		const session = createGameSession(makeUniqueTestPuzzle());
		const result = applyFill(session, 1, 0, { autoMarkCompleted: true });

		expect(result.kind).toBe("filled");
		if (result.kind === "filled") {
			expect(result.solved).toBe(true);
			expect(result.cells).toHaveLength(2);
			expect(result.autoMarked).toHaveLength(2);
		}
		expect(session.moves).toBe(1);
		expect(session.mistakes).toBe(0);
		expect(session.solved).toBe(true);
	});

	it("marks invalid fill as a red X and increments both moves and mistakes", () => {
		const session = createGameSession(makeUniqueTestPuzzle());

		const badFill = applyFill(session, 0, 0);
		expect(badFill.kind).toBe("mistake");
		if (badFill.kind === "mistake") {
			expect(badFill.markedCell).toEqual({ row: 0, col: 0 });
		}
		expect(session.board[0]![0]).toBe(CELL_STATE_IDS.marked);
		expect(session.mistakeMarkKeys).toEqual(["0,0"]);
		expect(session.moves).toBe(1);
		expect(session.mistakes).toBe(1);
	});

	it("prevents removing mistake indicators while allowing manual X marks to be removed", () => {
		const session = createGameSession(makeUniqueTestPuzzle());

		// Trigger a mistake mark at (0, 0)
		const badFill = applyFill(session, 0, 0);
		expect(badFill.kind).toBe("mistake");
		expect(session.board[0]![0]).toBe(CELL_STATE_IDS.marked);
		expect(session.mistakeMarkKeys).toEqual(["0,0"]);

		// Attempting to unmark the mistake indicator is a no-op
		const unmarkMistake = applyMark(session, 0, 0);
		expect(unmarkMistake).toEqual({ kind: "noop" });
		expect(session.board[0]![0]).toBe(CELL_STATE_IDS.marked);
		expect(session.mistakeMarkKeys).toEqual(["0,0"]);

		// Manually marking and unmarking another cell still works
		expect(applyMark(session, 0, 1)).toEqual({
			kind: "marked",
			cell: { row: 0, col: 1 },
			value: true,
		});
		expect(applyMark(session, 0, 1)).toEqual({
			kind: "marked",
			cell: { row: 0, col: 1 },
			value: false,
		});
		expect(session.board[0]![1]).toBe(CELL_STATE_IDS.unknown);
	});

	it("allows marking an X anywhere without counting a mistake, and blocks fill until undone", () => {
		const session = createGameSession(makeUniqueTestPuzzle());

		// Mark a cell that should be water
		const wrongMark = applyMark(session, 1, 0);
		expect(wrongMark).toEqual({
			kind: "marked",
			cell: { row: 1, col: 0 },
			value: true,
		});
		expect(session.board[1]![0]).toBe(CELL_STATE_IDS.marked);
		expect(session.moves).toBe(0);
		expect(session.mistakes).toBe(0);

		// Cannot fill the marked cell or another cell in the same region while marked
		expect(applyFill(session, 1, 0).kind).toBe("noop");
		expect(applyFill(session, 1, 1).kind).toBe("noop");
		expect(session.moves).toBe(0);

		// Undo the X, then fill succeeds
		const unmark = applyMark(session, 1, 0);
		expect(unmark).toEqual({
			kind: "marked",
			cell: { row: 1, col: 0 },
			value: false,
		});
		expect(session.board[1]![0]).toBe(CELL_STATE_IDS.unknown);
		expect(applyFill(session, 1, 0).kind).toBe("filled");
		expect(session.mistakes).toBe(0);
		expect(session.moves).toBe(1);
	});

	it("does not increment moves or penalize marking/unmarking an X", () => {
		const session = createGameSession(makeUniqueTestPuzzle());
		const mark = applyMark(session, 0, 0);
		expect(mark.kind).toBe("marked");
		expect(session.moves).toBe(0);

		const unmark = applyMark(session, 0, 0);
		expect(unmark).toEqual({
			kind: "marked",
			cell: { row: 0, col: 0 },
			value: false,
		});
		expect(session.moves).toBe(0);
		expect(session.mistakes).toBe(0);
	});

	it("accepts alternative valid solutions on multi-solution puzzles", () => {
		const session = createGameSession(makeAmbiguousTestPuzzle());

		// Pick the solution NOT stored in puzzle.solution
		const r1 = applyFill(session, 0, 1);
		expect(r1.kind).toBe("filled");
		expect(session.mistakes).toBe(0);

		const r2 = applyFill(session, 1, 0);
		expect(r2.kind).toBe("filled");
		expect(session.solved).toBe(true);
		expect(session.mistakes).toBe(0);
	});

	it("restores saved session state accurately", () => {
		const puzzle = makeUniqueTestPuzzle();
		const session = createGameSession(puzzle);
		applyMark(session, 0, 1);
		const saved = serializeSession(session);

		const restored = createGameSession(puzzle, saved);
		expect(restored.board).toEqual(session.board);
		expect(restored.moves).toBe(0);
		expect(restored.mistakes).toBe(0);
	});

	it("tracks container mistakes and completion order for spoiler-free sharing", () => {
		const puzzle = makeUniqueTestPuzzle();
		const session = createGameSession(puzzle);

		// 1 fill mistake in region 0
		applyFill(session, 0, 0);
		expect(session.regionMistakes).toEqual({ 0: 1 });
		expect(session.completedRegionOrder).toEqual([]);

		// Solve region 0 first (cell 0,0 is already marked from the fill mistake)
		applyMark(session, 0, 1);
		expect(session.completedRegionOrder).toEqual([0]);

		// Wrong X marks do not count as mistakes and do not prevent clean completion once undone
		applyMark(session, 1, 0);
		applyMark(session, 1, 0);
		applyFill(session, 1, 0);
		expect(session.solved).toBe(true);
		expect(session.completedRegionOrder).toEqual([0, 1]);

		const saved = serializeSession(session);
		const restored = createGameSession(puzzle, saved);
		expect(restored.regionMistakes).toEqual({ 0: 1 });
		expect(restored.completedRegionOrder).toEqual([0, 1]);

		expect(
			formatContainerCompletionStrip(
				restored.completedRegionOrder,
				restored.regionMistakes
			)
		).toBe("🟧🟦");
		expect(formatContainerCompletionStrip([0, 1, 2], { 1: 1, 2: 3 })).toBe(
			"🟦🟧🟥"
		);
	});

	it("computes perfect moves as the number of regions with water in the solution", () => {
		const puzzle = makeUniqueTestPuzzle();
		// Region 0 is empty, region 1 is filled
		expect(getPerfectMoves(puzzle)).toBe(1);
	});
});
