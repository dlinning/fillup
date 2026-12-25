import { buildSolutionFromLevels } from "./rules";
import {
	CELL_STATE_IDS,
	type CellStateId,
	type DifficultyInfo,
	type RegionData,
} from "./types";

export interface SolveOptions {
	limit?: number;
	initialBoard?: CellStateId[][];
}

export interface SolveResult {
	solutions: boolean[][][];
	solutionLevels: number[][];
	isUnique: boolean;
	difficulty: DifficultyInfo;
}

interface SolverModel {
	size: number;
	regions: RegionData[];
	rowClues: number[];
	colClues: number[];
	rowRegions: number[][];
	colRegions: number[][];
	rowContrib: Int8Array[][];
	colContrib: Int8Array[][];
	maxLevel: number[];
}

function popcount(mask: number): number {
	let m = mask;
	let count = 0;
	while (m !== 0) {
		m &= m - 1;
		count++;
	}
	return count;
}

function trailingZeros(mask: number): number {
	return 31 - Math.clz32(mask & -mask);
}

function buildModel(
	regions: RegionData[],
	rowClues: number[],
	colClues: number[]
): SolverModel {
	const size = rowClues.length;
	const rowRegions: number[][] = Array.from({ length: size }, () => []);
	const colRegions: number[][] = Array.from({ length: size }, () => []);
	const rowContrib: Int8Array[][] = Array.from({ length: regions.length }, () =>
		Array.from({ length: size }, () => new Int8Array(0))
	);
	const colContrib: Int8Array[][] = Array.from({ length: regions.length }, () =>
		Array.from({ length: size }, () => new Int8Array(0))
	);
	const maxLevel: number[] = new Array<number>(regions.length).fill(0);

	for (let ri = 0; ri < regions.length; ri++) {
		const region = regions[ri];
		if (!region) {
			continue;
		}
		const h = region.rows.length;
		maxLevel[ri] = h;

		const touchedRows = new Set<number>();
		const touchedCols = new Set<number>();
		for (const cell of region.cells) {
			touchedRows.add(cell.row);
			touchedCols.add(cell.col);
		}

		for (const r of touchedRows) {
			rowRegions[r]?.push(ri);
			const arr = new Int8Array(h + 1);
			for (let level = 1; level <= h; level++) {
				const startRowIdx = h - level;
				let count = 0;
				for (let idx = startRowIdx; idx < h; idx++) {
					if (region.rows[idx] === r) {
						count = region.cellsByRow.get(r)?.length ?? 0;
						break;
					}
				}
				arr[level] = count;
			}
			const rRow = rowContrib[ri];
			if (rRow) {
				rRow[r] = arr;
			}
		}

		for (const c of touchedCols) {
			colRegions[c]?.push(ri);
			const arr = new Int8Array(h + 1);
			for (let level = 1; level <= h; level++) {
				const startRowIdx = h - level;
				let count = 0;
				for (let idx = startRowIdx; idx < h; idx++) {
					const r = region.rows[idx];
					if (r === undefined) {
						continue;
					}
					const cells = region.cellsByRow.get(r) ?? [];
					for (const cell of cells) {
						if (cell.col === c) {
							count++;
						}
					}
				}
				arr[level] = count;
			}
			const cRow = colContrib[ri];
			if (cRow) {
				cRow[c] = arr;
			}
		}
	}

	return {
		size,
		regions,
		rowClues,
		colClues,
		rowRegions,
		colRegions,
		rowContrib,
		colContrib,
		maxLevel,
	};
}

function buildInitialDomains(
	model: SolverModel,
	board?: CellStateId[][]
): Int32Array | null {
	const domains = new Int32Array(model.regions.length);

	for (let ri = 0; ri < model.regions.length; ri++) {
		const region = model.regions[ri];
		if (!region) {
			continue;
		}
		const h = region.rows.length;
		let mask = (1 << (h + 1)) - 1;

		if (board) {
			for (let level = 0; level <= h; level++) {
				const fillStartRowIdx = h - level;
				let valid = true;
				for (let rowIdx = 0; rowIdx < h; rowIdx++) {
					const r = region.rows[rowIdx];
					if (r === undefined) {
						continue;
					}
					const isFilled = rowIdx >= fillStartRowIdx;
					const cells = region.cellsByRow.get(r) ?? [];
					for (const cell of cells) {
						const state = board[cell.row]?.[cell.col];
						if (isFilled && state === CELL_STATE_IDS.marked) {
							valid = false;
							break;
						}
						if (!isFilled && state === CELL_STATE_IDS.water) {
							valid = false;
							break;
						}
					}
					if (!valid) {
						break;
					}
				}
				if (!valid) {
					mask &= ~(1 << level);
				}
			}
		}

		if (mask === 0) {
			return null;
		}
		domains[ri] = mask;
	}

	return domains;
}

function propagateLine(
	domains: Int32Array,
	lineIndex: number,
	target: number,
	regionIndices: number[],
	contribTable: Int8Array[][],
	maxLevel: number[]
): { changed: boolean; valid: boolean } {
	const n = regionIndices.length;
	let totalMin = 0;
	let totalMax = 0;
	const mins = new Int16Array(n);
	const maxs = new Int16Array(n);

	for (let i = 0; i < n; i++) {
		const ri = regionIndices[i] ?? 0;
		const mask = domains[ri] ?? 0;
		const contrib = contribTable[ri]?.[lineIndex];
		const h = maxLevel[ri] ?? 0;
		if (!contrib || mask === 0) {
			return { changed: false, valid: false };
		}

		let rMin = 127;
		let rMax = -1;
		for (let level = 0; level <= h; level++) {
			if ((mask & (1 << level)) === 0) {
				continue;
			}
			const w = contrib[level] ?? 0;
			if (w < rMin) {
				rMin = w;
			}
			if (w > rMax) {
				rMax = w;
			}
		}
		if (rMax < 0) {
			return { changed: false, valid: false };
		}
		mins[i] = rMin;
		maxs[i] = rMax;
		totalMin += rMin;
		totalMax += rMax;
	}

	if (totalMin > target || totalMax < target) {
		return { changed: false, valid: false };
	}

	let changed = false;
	for (let i = 0; i < n; i++) {
		const ri = regionIndices[i] ?? 0;
		const mask = domains[ri] ?? 0;
		const contrib = contribTable[ri]?.[lineIndex];
		const h = maxLevel[ri] ?? 0;
		if (!contrib) {
			return { changed: false, valid: false };
		}

		const minOthers = totalMin - (mins[i] ?? 0);
		const maxOthers = totalMax - (maxs[i] ?? 0);

		let nextMask = mask;
		for (let level = 0; level <= h; level++) {
			const bit = 1 << level;
			if ((nextMask & bit) === 0) {
				continue;
			}
			const w = contrib[level] ?? 0;
			if (minOthers + w > target || maxOthers + w < target) {
				nextMask &= ~bit;
			}
		}

		if (nextMask === 0) {
			return { changed: true, valid: false };
		}
		if (nextMask !== mask) {
			domains[ri] = nextMask;
			changed = true;
		}
	}

	return { changed, valid: true };
}

function propagateAll(model: SolverModel, domains: Int32Array): boolean {
	let changed = true;
	while (changed) {
		changed = false;
		for (let r = 0; r < model.size; r++) {
			const res = propagateLine(
				domains,
				r,
				model.rowClues[r] ?? 0,
				model.rowRegions[r] ?? [],
				model.rowContrib,
				model.maxLevel
			);
			if (!res.valid) {
				return false;
			}
			if (res.changed) {
				changed = true;
			}
		}
		for (let c = 0; c < model.size; c++) {
			const res = propagateLine(
				domains,
				c,
				model.colClues[c] ?? 0,
				model.colRegions[c] ?? [],
				model.colContrib,
				model.maxLevel
			);
			if (!res.valid) {
				return false;
			}
			if (res.changed) {
				changed = true;
			}
		}
	}
	return true;
}

export function solveAquarium(
	regions: RegionData[],
	rowClues: number[],
	colClues: number[],
	options: SolveOptions = {}
): SolveResult {
	const limit = options.limit ?? 2;
	const model = buildModel(regions, rowClues, colClues);
	const initialDomains = buildInitialDomains(model, options.initialBoard);
	const solutions: boolean[][][] = [];
	const solutionLevels: number[][] = [];
	let backtracks = 0;

	if (!initialDomains) {
		return {
			solutions,
			solutionLevels,
			isUnique: false,
			difficulty: { propagationSolved: false, backtracks: 0, score: 0 },
		};
	}

	let propagationSolved = false;

	const search = (domains: Int32Array, depth: number): void => {
		if (solutions.length >= limit) {
			return;
		}
		if (!propagateAll(model, domains)) {
			return;
		}

		let branchRegion = -1;
		let bestSize = Infinity;
		for (let ri = 0; ri < domains.length; ri++) {
			const size = popcount(domains[ri] ?? 0);
			if (size === 0) {
				return;
			}
			if (size > 1 && size < bestSize) {
				bestSize = size;
				branchRegion = ri;
			}
		}

		if (branchRegion === -1) {
			if (depth === 0) {
				propagationSolved = true;
			}
			const levels = Array.from(domains, (mask) => trailingZeros(mask));
			solutionLevels.push(levels);
			solutions.push(buildSolutionFromLevels(model.size, regions, levels));
			return;
		}

		const mask = domains[branchRegion] ?? 0;
		const h = model.maxLevel[branchRegion] ?? 0;
		for (let level = 0; level <= h; level++) {
			if (solutions.length >= limit) {
				return;
			}
			if ((mask & (1 << level)) === 0) {
				continue;
			}
			backtracks++;
			const next = domains.slice();
			next[branchRegion] = 1 << level;
			search(next, depth + 1);
		}
	};

	search(initialDomains, 0);

	let score = Math.min(100, 25 + backtracks * 3);
	if (propagationSolved) {
		score = Math.min(20, regions.length);
	}

	return {
		solutions,
		solutionLevels,
		isUnique: solutions.length === 1,
		difficulty: {
			propagationSolved,
			backtracks,
			score,
		},
	};
}

export function hasConsistentSolution(
	regions: RegionData[],
	rowClues: number[],
	colClues: number[],
	board: CellStateId[][]
): boolean {
	const result = solveAquarium(regions, rowClues, colClues, {
		limit: 1,
		initialBoard: board,
	});
	return result.solutions.length > 0;
}
