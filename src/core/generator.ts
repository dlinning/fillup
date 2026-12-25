import { createRng, parseSeedInput, randInt, shuffleInPlace } from "./prng";
import {
	buildRegions,
	buildSolutionFromLevels,
	computeCluesFromSolution,
	isRegionConnected,
} from "./rules";
import { solveAquarium } from "./solver";
import type { Puzzle, RegionData } from "./types";

const DIRS = [
	[-1, 0],
	[1, 0],
	[0, -1],
	[0, 1],
] as const;

function targetRegionSize(gridSize: number, rng: () => number): number {
	const r = rng();

	switch (true) {
		case gridSize <= 5:
			switch (true) {
				case r < 0.14:
					return 2;
				case r < 0.55:
					return 3;
				case r < 0.88:
					return 4;
				default:
					return 5;
			}

		default:
			switch (true) {
				case r < 0.08:
					return 1;
				case r < 0.24:
					return 2;
				case r < 0.52:
					return 3;
				case r < 0.78:
					return 4;
				case r < 0.92:
					return 5;
				default:
					return Math.min(gridSize + 1, 7);
			}
	}
}

function generateRegionGrid(size: number, rng: () => number): number[][] {
	const grid: number[][] = Array.from({ length: size }, () =>
		Array.from({ length: size }, () => -1)
	);
	let nextRegionId = 0;

	const findNextEmpty = (): [number, number] | null => {
		const empties: [number, number][] = [];
		for (let r = 0; r < size; r++) {
			for (let c = 0; c < size; c++) {
				if (grid[r]?.[c] === -1) {
					empties.push([r, c]);
				}
			}
		}
		if (empties.length === 0) {
			return null;
		}
		return empties[Math.floor(rng() * empties.length)] ?? null;
	};

	const setCell = (r: number, c: number, id: number): void => {
		const row = grid[r];
		if (row) {
			row[c] = id;
		}
	};

	let start = findNextEmpty();
	while (start) {
		const [sr, sc] = start;
		const id = nextRegionId++;
		const targetSize = targetRegionSize(size, rng);
		const cells: [number, number][] = [[sr, sc]];
		setCell(sr, sc, id);

		while (cells.length < targetSize) {
			const candidates: [number, number][] = [];
			const seen = new Set<string>();

			for (const [cr, cc] of cells) {
				for (const [dr, dc] of DIRS) {
					const nr = cr + dr;
					const nc = cc + dc;
					if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
						continue;
					}
					if (grid[nr]?.[nc] !== -1) {
						continue;
					}
					const key = `${nr},${nc}`;
					if (!seen.has(key)) {
						seen.add(key);
						candidates.push([nr, nc]);
					}
				}
			}

			if (candidates.length === 0) {
				break;
			}
			// Pick from frontier with slight preference for compact or interesting shapes
			const pick = candidates[Math.floor(rng() * candidates.length)];
			if (!pick) {
				break;
			}
			const [nr, nc] = pick;
			setCell(nr, nc, id);
			cells.push([nr, nc]);
		}

		start = findNextEmpty();
	}

	// Absorb excess singletons into a neighboring region when possible
	const counts = new Map<number, number>();
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			const id = grid[r]?.[c] ?? -1;
			counts.set(id, (counts.get(id) ?? 0) + 1);
		}
	}

	const singletonCoords: [number, number][] = [];
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			const id = grid[r]?.[c] ?? -1;
			if ((counts.get(id) ?? 0) === 1) {
				singletonCoords.push([r, c]);
			}
		}
	}

	shuffleInPlace(singletonCoords, rng);
	const maxAllowedSingletons = Math.max(1, Math.floor(size / 3));
	let keptSingletons = singletonCoords.length;

	// First pass: always merge orthogonally adjacent singletons into 2-cell containers
	for (const [r, c] of singletonCoords) {
		const oldId = grid[r]?.[c] ?? -1;
		if ((counts.get(oldId) ?? 0) !== 1) {
			continue;
		}

		for (const [dr, dc] of DIRS) {
			const nr = r + dr;
			const nc = c + dc;
			if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
				continue;
			}
			const nid = grid[nr]?.[nc] ?? -1;
			if (nid !== -1 && nid !== oldId && (counts.get(nid) ?? 0) === 1) {
				setCell(r, c, nid);
				counts.set(oldId, 0);
				counts.set(nid, 2);
				keptSingletons -= 2;
				break;
			}
		}
	}

	// Second pass: absorb excess remaining singletons into neighboring regions
	for (const [r, c] of singletonCoords) {
		if (keptSingletons <= maxAllowedSingletons) {
			break;
		}
		const oldId = grid[r]?.[c] ?? -1;
		if ((counts.get(oldId) ?? 0) !== 1) {
			continue;
		}
		const neighborIds: number[] = [];
		for (const [dr, dc] of DIRS) {
			const nr = r + dr;
			const nc = c + dc;
			if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
				continue;
			}
			const nid = grid[nr]?.[nc] ?? -1;
			if (nid !== -1 && nid !== oldId) {
				neighborIds.push(nid);
			}
		}
		if (neighborIds.length === 0) {
			continue;
		}
		// Prefer absorbing into the smallest neighboring region
		neighborIds.sort((a, b) => (counts.get(a) ?? 99) - (counts.get(b) ?? 99));
		const targetId = neighborIds[0];
		if (targetId === undefined) {
			continue;
		}
		if ((counts.get(targetId) ?? 0) >= size + 1) {
			continue;
		}

		setCell(r, c, targetId);
		counts.set(oldId, 0);
		counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
		keptSingletons--;
	}

	// Re-index regions consecutively starting from 0
	const idRemap = new Map<number, number>();
	let nextId = 0;
	for (let r = 0; r < size; r++) {
		for (let c = 0; c < size; c++) {
			const oldId = grid[r]?.[c] ?? 0;
			let newId = idRemap.get(oldId);
			if (newId === undefined) {
				newId = nextId++;
				idRemap.set(oldId, newId);
			}
			setCell(r, c, newId);
		}
	}

	return grid;
}

function countZeroClues(rowClues: number[], colClues: number[]): number {
	let zeros = 0;
	for (const v of rowClues) {
		if (v === 0) {
			zeros++;
		}
	}
	for (const v of colClues) {
		if (v === 0) {
			zeros++;
		}
	}
	return zeros;
}

function isInterestingClueDistribution(
	size: number,
	rowClues: number[],
	colClues: number[]
): boolean {
	const totalCells = size * size;
	const filled = rowClues.reduce((sum, v) => sum + v, 0);
	const ratio = filled / totalCells;
	if (ratio < 0.3 || ratio > 0.72) {
		return false;
	}

	if (countZeroClues(rowClues, colClues) > 1) {
		return false;
	}

	let extremeLines = 0;
	for (const v of rowClues) {
		if (v === 0 || v === size) {
			extremeLines++;
		}
	}
	for (const v of colClues) {
		if (v === 0 || v === size) {
			extremeLines++;
		}
	}
	return extremeLines <= Math.max(2, Math.floor(size / 2));
}

function sampleLevels(regions: RegionData[], rng: () => number): number[] {
	return regions.map((region) => {
		const h = region.rows.length;
		return randInt(rng, 0, h);
	});
}

function candidateRank(puzzle: Puzzle, isInteresting: boolean): number {
	let rank = 0;
	if (puzzle.isUnique) {
		rank += 100;
	}
	if (isInteresting) {
		rank += 40;
	}
	rank -= Math.min(4, countZeroClues(puzzle.rowClues, puzzle.colClues)) * 12;
	if (puzzle.difficulty.propagationSolved) {
		rank += 30;
	}
	// Prefer a modest number of backtracks if not propagation-solved
	if (!puzzle.difficulty.propagationSolved && puzzle.isUnique) {
		rank += Math.max(0, 20 - Math.min(20, puzzle.difficulty.backtracks));
	}
	return rank;
}

export function generatePuzzle(rawSeed: string): Puzzle {
	const { seed, size } = parseSeedInput(rawSeed);
	const rng = createRng(seed);

	let maxLayouts = 3;
	let maxTriesPerLayout = 8;
	if (size <= 7) {
		maxLayouts = 4;
		maxTriesPerLayout = 12;
	}

	let best: Puzzle | null = null;
	let bestRank = -Infinity;

	for (let layoutAttempt = 0; layoutAttempt < maxLayouts; layoutAttempt++) {
		const regionGrid = generateRegionGrid(size, rng);
		const regions = buildRegions(regionGrid);
		if (!regions.every((r) => isRegionConnected(r))) {
			continue;
		}

		for (let tryIdx = 0; tryIdx < maxTriesPerLayout; tryIdx++) {
			const levels = sampleLevels(regions, rng);
			const solution = buildSolutionFromLevels(size, regions, levels);
			const { rowClues, colClues } = computeCluesFromSolution(solution);
			const isInteresting = isInterestingClueDistribution(
				size,
				rowClues,
				colClues
			);

			if (!isInteresting && best !== null) {
				continue;
			}

			const zeroClues = countZeroClues(rowClues, colClues);
			const solveResult = solveAquarium(regions, rowClues, colClues, {
				limit: 2,
			});

			const candidate: Puzzle = {
				seed,
				size,
				regionGrid,
				regions,
				rowClues,
				colClues,
				solution,
				solutionLevels: levels,
				isUnique: solveResult.isUnique,
				difficulty: solveResult.difficulty,
			};

			const rank = candidateRank(candidate, isInteresting);
			if (rank > bestRank) {
				best = candidate;
				bestRank = rank;
			}

			// Stop early once we find a unique, clean puzzle with no zero clues
			if (
				isInteresting &&
				zeroClues === 0 &&
				candidate.isUnique &&
				candidate.difficulty.propagationSolved
			) {
				return candidate;
			}
			if (
				isInteresting &&
				zeroClues <= 1 &&
				candidate.isUnique &&
				layoutAttempt >= 1
			) {
				return candidate;
			}
		}
	}

	if (best) {
		return best;
	}

	// Fallback deterministic construction (always valid and solvable)
	const regionGrid = generateRegionGrid(size, rng);
	const regions = buildRegions(regionGrid);
	const levels = sampleLevels(regions, rng);
	const solution = buildSolutionFromLevels(size, regions, levels);
	const { rowClues, colClues } = computeCluesFromSolution(solution);
	const solveResult = solveAquarium(regions, rowClues, colClues, { limit: 2 });

	return {
		seed,
		size,
		regionGrid,
		regions,
		rowClues,
		colClues,
		solution,
		solutionLevels: levels,
		isUnique: solveResult.isUnique,
		difficulty: solveResult.difficulty,
	};
}
