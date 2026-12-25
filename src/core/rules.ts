import {
	CELL_STATE_IDS,
	type CellCoord,
	type CellStateId,
	type Puzzle,
	type RegionData,
} from "./types";

export function createEmptyBoard(size: number): CellStateId[][] {
	return Array.from({ length: size }, () =>
		Array.from({ length: size }, (): CellStateId => CELL_STATE_IDS.unknown)
	);
}

export function cloneBoard(board: CellStateId[][]): CellStateId[][] {
	return board.map((row) => row.slice());
}

export function buildRegions(regionGrid: number[][]): RegionData[] {
	const size = regionGrid.length;
	const regionMap = new Map<number, CellCoord[]>();

	for (let r = 0; r < size; r++) {
		const row = regionGrid[r];
		if (!row || row.length !== size) {
			throw new Error(`Region grid row ${r} has invalid length`);
		}
		for (let c = 0; c < size; c++) {
			const id = row[c];
			if (id === undefined || !Number.isInteger(id) || id < 0) {
				throw new Error(`Invalid region id at (${r}, ${c})`);
			}
			let list = regionMap.get(id);
			if (!list) {
				list = [];
				regionMap.set(id, list);
			}
			list.push({ row: r, col: c });
		}
	}

	const sortedIds = Array.from(regionMap.keys()).sort((a, b) => a - b);
	return sortedIds.map((id) => {
		const cells = regionMap.get(id) ?? [];
		const cellsByRow = new Map<number, CellCoord[]>();
		for (const cell of cells) {
			let rowCells = cellsByRow.get(cell.row);
			if (!rowCells) {
				rowCells = [];
				cellsByRow.set(cell.row, rowCells);
			}
			rowCells.push(cell);
		}
		const rows = Array.from(cellsByRow.keys()).sort((a, b) => a - b);
		return { id, cells, rows, cellsByRow };
	});
}

export function isRegionConnected(region: RegionData): boolean {
	if (region.cells.length <= 1) {
		return true;
	}
	const cellSet = new Set(region.cells.map((c) => `${c.row},${c.col}`));
	const start = region.cells[0];
	if (!start) {
		return true;
	}

	const queue: CellCoord[] = [start];
	const visited = new Set<string>([`${start.row},${start.col}`]);
	const dirs = [
		[-1, 0],
		[1, 0],
		[0, -1],
		[0, 1],
	] as const;

	while (queue.length > 0) {
		const cur = queue.pop();
		if (!cur) {
			continue;
		}
		for (const [dr, dc] of dirs) {
			const key = `${cur.row + dr},${cur.col + dc}`;
			if (cellSet.has(key) && !visited.has(key)) {
				visited.add(key);
				queue.push({ row: cur.row + dr, col: cur.col + dc });
			}
		}
	}

	return visited.size === cellSet.size;
}

/**
 * Standard Aquarium communicating-vessels physics:
 * Filling cell (r, c) inside a container fills every cell in that container
 * at row r and below (r' >= r).
 */
export function getCellsAtOrBelowRow(
	region: RegionData,
	row: number
): CellCoord[] {
	const result: CellCoord[] = [];
	for (const r of region.rows) {
		if (r >= row) {
			const rowCells = region.cellsByRow.get(r);
			if (rowCells) {
				for (const cell of rowCells) {
					result.push(cell);
				}
			}
		}
	}
	return result;
}

export function computeLineCounts(
	board: CellStateId[][],
	size: number
): { rows: number[]; cols: number[] } {
	const rows = new Array<number>(size).fill(0);
	const cols = new Array<number>(size).fill(0);

	for (let r = 0; r < size; r++) {
		const row = board[r];
		if (!row) {
			continue;
		}
		for (let c = 0; c < size; c++) {
			if (row[c] === CELL_STATE_IDS.water) {
				rows[r] = (rows[r] ?? 0) + 1;
				cols[c] = (cols[c] ?? 0) + 1;
			}
		}
	}

	return { rows, cols };
}

export function getAutoMarkCells(
	board: CellStateId[][],
	rowClues: number[],
	colClues: number[]
): CellCoord[] {
	const size = rowClues.length;
	const { rows: rowCounts, cols: colCounts } = computeLineCounts(board, size);
	const coords: CellCoord[] = [];
	const seen = new Set<string>();

	for (let r = 0; r < size; r++) {
		if ((rowCounts[r] ?? 0) !== (rowClues[r] ?? -1)) {
			continue;
		}
		for (let c = 0; c < size; c++) {
			if (board[r]?.[c] === CELL_STATE_IDS.unknown) {
				const key = `${r},${c}`;
				if (!seen.has(key)) {
					seen.add(key);
					coords.push({ row: r, col: c });
				}
			}
		}
	}

	for (let c = 0; c < size; c++) {
		if ((colCounts[c] ?? 0) !== (colClues[c] ?? -1)) {
			continue;
		}
		for (let r = 0; r < size; r++) {
			if (board[r]?.[c] === CELL_STATE_IDS.unknown) {
				const key = `${r},${c}`;
				if (!seen.has(key)) {
					seen.add(key);
					coords.push({ row: r, col: c });
				}
			}
		}
	}

	return coords;
}

export function isValidCompletedBoard(
	board: CellStateId[][],
	regions: RegionData[],
	rowClues: number[],
	colClues: number[]
): boolean {
	const size = rowClues.length;
	const { rows, cols } = computeLineCounts(board, size);

	for (let r = 0; r < size; r++) {
		if ((rows[r] ?? 0) !== (rowClues[r] ?? -1)) {
			return false;
		}
	}
	for (let c = 0; c < size; c++) {
		if ((cols[c] ?? 0) !== (colClues[c] ?? -1)) {
			return false;
		}
	}

	// Verify horizontal water-level physics for every container
	for (const region of regions) {
		let foundWater = false;
		for (const r of region.rows) {
			const rowCells = region.cellsByRow.get(r) ?? [];
			let waterInRow = 0;
			for (const cell of rowCells) {
				if (board[cell.row]?.[cell.col] === CELL_STATE_IDS.water) {
					waterInRow++;
				}
			}
			if (waterInRow !== 0 && waterInRow !== rowCells.length) {
				return false;
			}
			if (waterInRow === rowCells.length) {
				foundWater = true;
			} else if (foundWater) {
				return false;
			}
		}
	}

	return true;
}

export function isBoardSolved(board: CellStateId[][], puzzle: Puzzle): boolean {
	if (puzzle.isUnique) {
		for (let r = 0; r < puzzle.size; r++) {
			for (let c = 0; c < puzzle.size; c++) {
				const shouldBeWater = puzzle.solution[r]?.[c] === true;
				const isWater = board[r]?.[c] === CELL_STATE_IDS.water;
				if (shouldBeWater !== isWater) {
					return false;
				}
			}
		}
		return true;
	}

	return isValidCompletedBoard(
		board,
		puzzle.regions,
		puzzle.rowClues,
		puzzle.colClues
	);
}

export function buildSolutionFromLevels(
	size: number,
	regions: RegionData[],
	levels: number[]
): boolean[][] {
	const grid: boolean[][] = Array.from({ length: size }, () =>
		Array.from({ length: size }, () => false)
	);
	for (let i = 0; i < regions.length; i++) {
		const region = regions[i];
		const level = levels[i] ?? 0;
		if (!region || level <= 0) {
			continue;
		}
		const h = region.rows.length;
		const startRowIdx = h - level;
		for (let ri = startRowIdx; ri < h; ri++) {
			const r = region.rows[ri];
			if (r === undefined) {
				continue;
			}
			const rowCells = region.cellsByRow.get(r) ?? [];
			for (const cell of rowCells) {
				const targetRow = grid[cell.row];
				if (targetRow) {
					targetRow[cell.col] = true;
				}
			}
		}
	}
	return grid;
}

export function computeCluesFromSolution(solution: boolean[][]): {
	rowClues: number[];
	colClues: number[];
} {
	const size = solution.length;
	const rowClues = new Array<number>(size).fill(0);
	const colClues = new Array<number>(size).fill(0);

	for (let r = 0; r < size; r++) {
		const row = solution[r];
		if (!row) {
			continue;
		}
		for (let c = 0; c < size; c++) {
			if (row[c]) {
				rowClues[r] = (rowClues[r] ?? 0) + 1;
				colClues[c] = (colClues[c] ?? 0) + 1;
			}
		}
	}

	return { rowClues, colClues };
}
