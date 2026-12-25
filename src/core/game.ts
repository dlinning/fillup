import {
	cloneBoard,
	createEmptyBoard,
	getAutoMarkCells,
	getCellsAtOrBelowRow,
	isBoardSolved,
} from "./rules";
import { hasConsistentSolution } from "./solver";
import {
	CELL_STATE_IDS,
	type ActionResult,
	type CellCoord,
	type CellStateId,
	type Puzzle,
	type RegionData,
	type SavedActiveGame,
} from "./types";

export interface GameSession {
	puzzle: Puzzle;
	board: CellStateId[][];
	moves: number;
	mistakes: number;
	regionMistakes: Record<number, number>;
	completedRegionOrder: number[];
	mistakeMarkKeys: string[];
	solved: boolean;
}

export interface ActionOptions {
	autoMarkCompleted?: boolean;
}

function findRegionAt(
	puzzle: Puzzle,
	row: number,
	col: number
): RegionData | undefined {
	const id = puzzle.regionGrid[row]?.[col];
	if (id === undefined) {
		return undefined;
	}
	return puzzle.regions.find((r) => r.id === id);
}

function recordRegionMistake(session: GameSession, regionId: number): void {
	session.regionMistakes[regionId] =
		(session.regionMistakes[regionId] ?? 0) + 1;
}

function updateCompletedRegions(session: GameSession): void {
	const seen = new Set(session.completedRegionOrder);
	for (const region of session.puzzle.regions) {
		if (seen.has(region.id)) {
			continue;
		}
		const allResolved = region.cells.every(
			(cell) => session.board[cell.row]?.[cell.col] !== CELL_STATE_IDS.unknown
		);
		if (allResolved || session.solved) {
			session.completedRegionOrder.push(region.id);
			seen.add(region.id);
		}
	}
}

export function formatContainerCompletionStrip(
	completedRegionOrder: number[],
	regionMistakes: Record<number, number>
): string {
	return completedRegionOrder
		.map((id) => {
			const count = regionMistakes[id] ?? 0;
			if (count === 0) {
				return "🟦";
			}
			if (count === 1) {
				return "🟧";
			}
			return "🟥";
		})
		.join("");
}

export function createGameSession(
	puzzle: Puzzle,
	saved?: Pick<
		SavedActiveGame,
		| "board"
		| "moves"
		| "mistakes"
		| "regionMistakes"
		| "completedRegionOrder"
		| "mistakeMarkKeys"
	>
): GameSession {
	const isValidSaved =
		saved &&
		saved.board.length === puzzle.size &&
		saved.board.every((row) => row.length === puzzle.size);

	let board = createEmptyBoard(puzzle.size);
	let moves = 0;
	let mistakes = 0;
	let regionMistakes: Record<number, number> = {};
	let completedRegionOrder: number[] = [];
	let mistakeMarkKeys: string[] = [];
	if (isValidSaved) {
		board = cloneBoard(saved.board);
		moves = saved.moves;
		mistakes = saved.mistakes;
		if (saved.regionMistakes) {
			regionMistakes = { ...saved.regionMistakes };
		}
		if (Array.isArray(saved.completedRegionOrder)) {
			completedRegionOrder = [...saved.completedRegionOrder];
		}
		if (Array.isArray(saved.mistakeMarkKeys)) {
			mistakeMarkKeys = [...saved.mistakeMarkKeys];
		}
	}

	return {
		puzzle,
		board,
		moves,
		mistakes,
		regionMistakes,
		completedRegionOrder,
		mistakeMarkKeys,
		solved: isBoardSolved(board, puzzle),
	};
}

export function serializeSession(session: GameSession): SavedActiveGame {
	return {
		seed: session.puzzle.seed,
		board: cloneBoard(session.board),
		moves: session.moves,
		mistakes: session.mistakes,
		regionMistakes: { ...session.regionMistakes },
		completedRegionOrder: [...session.completedRegionOrder],
		mistakeMarkKeys: [...session.mistakeMarkKeys],
		updatedAt: new Date().toISOString(),
	};
}

export function applyFill(
	session: GameSession,
	row: number,
	col: number,
	options: ActionOptions = {}
): ActionResult {
	if (session.solved) {
		return { kind: "noop" };
	}
	const current = session.board[row]?.[col];
	if (current === undefined || current === CELL_STATE_IDS.water) {
		return { kind: "noop" };
	}

	const region = findRegionAt(session.puzzle, row, col);
	if (!region) {
		return { kind: "noop" };
	}

	const targetCells = getCellsAtOrBelowRow(region, row);
	const cellsToFill = targetCells.filter(
		(cell) => session.board[cell.row]?.[cell.col] !== CELL_STATE_IDS.water
	);
	if (cellsToFill.length === 0) {
		return { kind: "noop" };
	}

	let isInvalid = false;
	if (session.puzzle.isUnique) {
		isInvalid = cellsToFill.some(
			(cell) => session.puzzle.solution[cell.row]?.[cell.col] !== true
		);
	} else {
		const testBoard = cloneBoard(session.board);
		for (const cell of cellsToFill) {
			const targetRow = testBoard[cell.row];
			if (targetRow) {
				targetRow[cell.col] = CELL_STATE_IDS.water;
			}
		}
		isInvalid = !hasConsistentSolution(
			session.puzzle.regions,
			session.puzzle.rowClues,
			session.puzzle.colClues,
			testBoard
		);
	}

	if (isInvalid) {
		session.moves += 1;
		session.mistakes += 1;
		recordRegionMistake(session, region.id);
		const targetRow = session.board[row];
		let markedCell: CellCoord | undefined;
		if (targetRow && targetRow[col] !== CELL_STATE_IDS.water) {
			targetRow[col] = CELL_STATE_IDS.marked;
			markedCell = { row, col };
			const key = `${row},${col}`;
			if (!session.mistakeMarkKeys.includes(key)) {
				session.mistakeMarkKeys.push(key);
			}
			updateCompletedRegions(session);
		}
		return {
			kind: "mistake",
			attempt: "fill",
			cells: cellsToFill,
			markedCell,
		};
	}

	for (const cell of cellsToFill) {
		const targetRow = session.board[cell.row];
		if (targetRow) {
			targetRow[cell.col] = CELL_STATE_IDS.water;
		}
	}
	session.moves += 1;

	let autoMarked = getAutoMarkCells(
		session.board,
		session.puzzle.rowClues,
		session.puzzle.colClues
	);
	if (options.autoMarkCompleted === false) {
		autoMarked = [];
	}
	for (const cell of autoMarked) {
		const targetRow = session.board[cell.row];
		if (targetRow) {
			targetRow[cell.col] = CELL_STATE_IDS.marked;
		}
	}

	session.solved = isBoardSolved(session.board, session.puzzle);
	updateCompletedRegions(session);

	return {
		kind: "filled",
		cells: cellsToFill,
		autoMarked,
		solved: session.solved,
	};
}

export function applyMark(
	session: GameSession,
	row: number,
	col: number
): ActionResult {
	if (session.solved) {
		return { kind: "noop" };
	}
	const current = session.board[row]?.[col];
	if (current === undefined || current === CELL_STATE_IDS.water) {
		return { kind: "noop" };
	}

	if (current === CELL_STATE_IDS.marked) {
		const targetRow = session.board[row];
		if (targetRow) {
			targetRow[col] = CELL_STATE_IDS.unknown;
		}
		const key = `${row},${col}`;
		session.mistakeMarkKeys = session.mistakeMarkKeys.filter((k) => k !== key);
		return { kind: "marked", cell: { row, col }, value: false };
	}

	let isInvalid = false;
	if (session.puzzle.isUnique) {
		isInvalid = session.puzzle.solution[row]?.[col] === true;
	} else {
		const testBoard = cloneBoard(session.board);
		const targetRow = testBoard[row];
		if (targetRow) {
			targetRow[col] = CELL_STATE_IDS.marked;
		}
		isInvalid = !hasConsistentSolution(
			session.puzzle.regions,
			session.puzzle.rowClues,
			session.puzzle.colClues,
			testBoard
		);
	}

	if (isInvalid) {
		session.moves += 1;
		session.mistakes += 1;
		const regionId = session.puzzle.regionGrid[row]?.[col];
		if (regionId !== undefined) {
			recordRegionMistake(session, regionId);
		}
		return {
			kind: "mistake",
			attempt: "mark",
			cells: [{ row, col }],
		};
	}

	const targetRow = session.board[row];
	if (targetRow) {
		targetRow[col] = CELL_STATE_IDS.marked;
	}
	session.moves += 1;
	updateCompletedRegions(session);

	return { kind: "marked", cell: { row, col }, value: true };
}

export function resetSession(session: GameSession): void {
	session.board = createEmptyBoard(session.puzzle.size);
	session.moves = 0;
	session.mistakes = 0;
	session.regionMistakes = {};
	session.completedRegionOrder = [];
	session.mistakeMarkKeys = [];
	session.solved = false;
}
