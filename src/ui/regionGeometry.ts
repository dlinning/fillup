import type { RegionData } from "../core/types";

export interface Point {
	x: number;
	y: number;
}

interface Edge {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
}

function pointKey(x: number, y: number): string {
	return `${x},${y}`;
}

/**
 * Traces closed directed boundary loops for a single polyomino region.
 * Edges are oriented clockwise around filled cells (interior is to the right).
 */
export function buildRegionLoops(
	region: RegionData,
	regionGrid: number[][],
	cellSize: number
): Point[][] {
	const size = regionGrid.length;
	const same = (r: number, c: number): boolean => {
		if (r < 0 || r >= size || c < 0 || c >= size) {
			return false;
		}
		return regionGrid[r]?.[c] === region.id;
	};

	const edges: Edge[] = [];
	for (const { row: r, col: c } of region.cells) {
		const x = c * cellSize;
		const y = r * cellSize;
		const top = !same(r - 1, c);
		const right = !same(r, c + 1);
		const bottom = !same(r + 1, c);
		const left = !same(r, c - 1);

		if (top) {
			edges.push({ x1: x, y1: y, x2: x + cellSize, y2: y });
		}
		if (right) {
			edges.push({
				x1: x + cellSize,
				y1: y,
				x2: x + cellSize,
				y2: y + cellSize,
			});
		}
		if (bottom) {
			edges.push({
				x1: x + cellSize,
				y1: y + cellSize,
				x2: x,
				y2: y + cellSize,
			});
		}
		if (left) {
			edges.push({ x1: x, y1: y + cellSize, x2: x, y2: y });
		}
	}

	const outgoing = new Map<string, Edge[]>();
	for (const edge of edges) {
		const key = pointKey(edge.x1, edge.y1);
		let list = outgoing.get(key);
		if (!list) {
			list = [];
			outgoing.set(key, list);
		}
		list.push(edge);
	}

	const used = new Set<Edge>();
	const loops: Point[][] = [];

	const pickNextEdge = (prev: Edge, candidates: Edge[]): Edge | undefined => {
		const dx = prev.x2 - prev.x1;
		const dy = prev.y2 - prev.y1;
		// Prefer turning right (convex corner), then straight, then left (concave)
		const turnScore = (e: Edge): number => {
			const ndx = e.x2 - e.x1;
			const ndy = e.y2 - e.y1;
			const cross = dx * ndy - dy * ndx;
			if (cross > 0) {
				return 0; // right turn in screen coords (y down)
			}
			if (cross === 0) {
				return 1; // straight
			}
			return 2; // left turn
		};
		return [...candidates].sort((a, b) => turnScore(a) - turnScore(b))[0];
	};

	for (const startEdge of edges) {
		if (used.has(startEdge)) {
			continue;
		}
		const loop: Point[] = [];
		let cur: Edge | undefined = startEdge;

		while (cur && !used.has(cur)) {
			used.add(cur);
			loop.push({ x: cur.x1, y: cur.y1 });
			const nextCandidates = (
				outgoing.get(pointKey(cur.x2, cur.y2)) ?? []
			).filter((e) => !used.has(e));
			if (nextCandidates.length === 0) {
				break;
			}
			cur = pickNextEdge(cur, nextCandidates);
		}

		if (loop.length >= 4) {
			loops.push(simplifyCollinear(loop));
		}
	}

	return loops;
}

export function simplifyCollinear(pts: Point[]): Point[] {
	const out: Point[] = [];
	const n = pts.length;
	for (let i = 0; i < n; i++) {
		const prev = pts[(i - 1 + n) % n]!;
		const cur = pts[i]!;
		const next = pts[(i + 1) % n]!;
		const cross =
			(cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
		if (cross !== 0) {
			out.push(cur);
		}
	}
	return out;
}

/**
 * Computes an inset polygon with rounded convex and concave corners via Q curves.
 */
export function buildRoundedLoopPath(
	pts: Point[],
	inset: number,
	radius: number
): string {
	const n = pts.length;
	if (n < 4) {
		return "";
	}

	// Offset each edge inward (to the right of the directed edge in screen coords)
	const offsetEdges = pts.map((p1, i) => {
		const p2 = pts[(i + 1) % n]!;
		const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
		const dx = (p2.x - p1.x) / len;
		const dy = (p2.y - p1.y) / len;
		// Right-hand normal in screen coordinates (y down): (-dy, dx)
		const nx = -dy;
		const ny = dx;
		return {
			x1: p1.x + nx * inset,
			y1: p1.y + ny * inset,
			x2: p2.x + nx * inset,
			y2: p2.y + ny * inset,
		};
	});

	// Intersect consecutive offset edges to get inset vertices
	const insetPts = pts.map((_, i) => {
		const prev = offsetEdges[(i - 1 + n) % n]!;
		const cur = offsetEdges[i]!;
		const isPrevHoriz = Math.abs(prev.y2 - prev.y1) < 0.01;
		if (isPrevHoriz) {
			return { x: cur.x1, y: prev.y1 };
		}
		return { x: prev.x1, y: cur.y1 };
	});

	const parts: string[] = [];
	for (let i = 0; i < n; i++) {
		const prev = insetPts[(i - 1 + n) % n]!;
		const cur = insetPts[i]!;
		const next = insetPts[(i + 1) % n]!;

		const v1x = cur.x - prev.x;
		const v1y = cur.y - prev.y;
		const l1 = Math.hypot(v1x, v1y) || 1;
		const v2x = next.x - cur.x;
		const v2y = next.y - cur.y;
		const l2 = Math.hypot(v2x, v2y) || 1;

		const r = Math.min(radius, l1 * 0.45, l2 * 0.45);
		const sx = cur.x - (v1x / l1) * r;
		const sy = cur.y - (v1y / l1) * r;
		const ex = cur.x + (v2x / l2) * r;
		const ey = cur.y + (v2y / l2) * r;

		if (i === 0) {
			parts.push(`M ${sx.toFixed(1)} ${sy.toFixed(1)}`);
		} else {
			parts.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
		}
		parts.push(
			`Q ${cur.x.toFixed(1)} ${cur.y.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
		);
	}
	parts.push("Z");
	return parts.join(" ");
}
