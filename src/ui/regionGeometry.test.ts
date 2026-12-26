import { describe, expect, it } from "vitest";
import type { RegionData } from "../core/types";
import {
	buildRegionLoops,
	buildRoundedLoopPath,
	simplifyCollinear,
} from "./regionGeometry";

function makeRegion(id: number, cells: Array<[number, number]>): RegionData {
	const cellCoords = cells.map(([row, col]) => ({ row, col }));
	const cellsByRow = new Map<number, Array<{ row: number; col: number }>>();
	for (const cell of cellCoords) {
		const list = cellsByRow.get(cell.row) ?? [];
		list.push(cell);
		cellsByRow.set(cell.row, list);
	}
	const rows = Array.from(cellsByRow.keys()).sort((a, b) => a - b);
	return { id, cells: cellCoords, rows, cellsByRow };
}

describe("simplifyCollinear", () => {
	it("removes intermediate collinear points along edges", () => {
		const pts = [
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 200, y: 0 },
			{ x: 200, y: 100 },
			{ x: 0, y: 100 },
		];
		expect(simplifyCollinear(pts)).toEqual([
			{ x: 0, y: 0 },
			{ x: 200, y: 0 },
			{ x: 200, y: 100 },
			{ x: 0, y: 100 },
		]);
	});
});

describe("buildRegionLoops", () => {
	it("returns a single 4-corner loop for a 1x1 cell", () => {
		const grid = [[1]];
		const region = makeRegion(1, [[0, 0]]);
		const loops = buildRegionLoops(region, grid, 100);
		expect(loops).toHaveLength(1);
		expect(loops[0]).toEqual([
			{ x: 0, y: 0 },
			{ x: 100, y: 0 },
			{ x: 100, y: 100 },
			{ x: 0, y: 100 },
		]);
	});

	it("simplifies a 2x2 square region to 4 corners", () => {
		const grid = [
			[1, 1],
			[1, 1],
		];
		const region = makeRegion(1, [
			[0, 0],
			[0, 1],
			[1, 0],
			[1, 1],
		]);
		const loops = buildRegionLoops(region, grid, 100);
		expect(loops).toHaveLength(1);
		expect(loops[0]).toHaveLength(4);
	});

	it("produces a 6-corner loop for an L-shaped region", () => {
		const grid = [
			[1, 0],
			[1, 1],
		];
		const region = makeRegion(1, [
			[0, 0],
			[1, 0],
			[1, 1],
		]);
		const loops = buildRegionLoops(region, grid, 100);
		expect(loops).toHaveLength(1);
		expect(loops[0]).toHaveLength(6);
	});

	it("produces an outer and inner loop for a region with a hole", () => {
		const grid = [
			[1, 1, 1],
			[1, 2, 1],
			[1, 1, 1],
		];
		const region = makeRegion(1, [
			[0, 0],
			[0, 1],
			[0, 2],
			[1, 0],
			[1, 2],
			[2, 0],
			[2, 1],
			[2, 2],
		]);
		const loops = buildRegionLoops(region, grid, 100);
		expect(loops).toHaveLength(2);
		expect(loops.every((l) => l.length === 4)).toBe(true);
	});
});

describe("buildRoundedLoopPath", () => {
	it("returns empty string for fewer than 4 points", () => {
		expect(
			buildRoundedLoopPath(
				[
					{ x: 0, y: 0 },
					{ x: 10, y: 0 },
					{ x: 10, y: 10 },
				],
				6,
				20
			)
		).toBe("");
	});

	it("builds a closed SVG path with quadratic curves for a square loop", () => {
		const path = buildRoundedLoopPath(
			[
				{ x: 0, y: 0 },
				{ x: 100, y: 0 },
				{ x: 100, y: 100 },
				{ x: 0, y: 100 },
			],
			6,
			20
		);
		expect(path.startsWith("M ")).toBe(true);
		expect(path.endsWith(" Z")).toBe(true);
		expect(path.match(/Q /g)).toHaveLength(4);
	});
});
