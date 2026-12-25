import { computeLineCounts, getCellsAtOrBelowRow } from "../core/rules";
import type {
	CellCoord,
	CellState,
	InputMode,
	Puzzle,
	RegionData,
} from "../core/types";
import { icons } from "./icons";

export interface BoardCallbacks {
	onCellAction: (row: number, col: number, action: "fill" | "mark") => void;
	getInputMode: () => InputMode;
	getDoubleTapToFill: () => boolean;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const CELL_SIZE = 100;
const OUTER_INSET = 4;
const CORNER_RADIUS = 16;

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
function buildRegionLoops(
	region: RegionData,
	regionGrid: number[][]
): Array<Array<{ x: number; y: number }>> {
	const size = regionGrid.length;
	const same = (r: number, c: number): boolean => {
		if (r < 0 || r >= size || c < 0 || c >= size) return false;
		return regionGrid[r]?.[c] === region.id;
	};

	const edges: Edge[] = [];
	for (const { row: r, col: c } of region.cells) {
		const x = c * CELL_SIZE;
		const y = r * CELL_SIZE;
		const top = !same(r - 1, c);
		const right = !same(r, c + 1);
		const bottom = !same(r + 1, c);
		const left = !same(r, c - 1);

		if (top) edges.push({ x1: x, y1: y, x2: x + CELL_SIZE, y2: y });
		if (right)
			edges.push({
				x1: x + CELL_SIZE,
				y1: y,
				x2: x + CELL_SIZE,
				y2: y + CELL_SIZE,
			});
		if (bottom)
			edges.push({
				x1: x + CELL_SIZE,
				y1: y + CELL_SIZE,
				x2: x,
				y2: y + CELL_SIZE,
			});
		if (left) edges.push({ x1: x, y1: y + CELL_SIZE, x2: x, y2: y });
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
	const loops: Array<Array<{ x: number; y: number }>> = [];

	const pickNextEdge = (prev: Edge, candidates: Edge[]): Edge | undefined => {
		const dx = prev.x2 - prev.x1;
		const dy = prev.y2 - prev.y1;
		// Prefer turning right (convex corner), then straight, then left (concave)
		const turnScore = (e: Edge): number => {
			const ndx = e.x2 - e.x1;
			const ndy = e.y2 - e.y1;
			const cross = dx * ndy - dy * ndx;
			if (cross > 0) return 0; // right turn in screen coords (y down)
			if (cross === 0) return 1; // straight
			return 2; // left turn
		};
		return [...candidates].sort((a, b) => turnScore(a) - turnScore(b))[0];
	};

	for (const startEdge of edges) {
		if (used.has(startEdge)) continue;
		const loop: Array<{ x: number; y: number }> = [];
		let cur: Edge | undefined = startEdge;

		while (cur && !used.has(cur)) {
			used.add(cur);
			loop.push({ x: cur.x1, y: cur.y1 });
			const nextCandidates = (
				outgoing.get(pointKey(cur.x2, cur.y2)) ?? []
			).filter((e) => !used.has(e));
			if (nextCandidates.length === 0) break;
			cur = pickNextEdge(cur, nextCandidates);
		}

		if (loop.length >= 4) {
			loops.push(simplifyCollinear(loop));
		}
	}

	return loops;
}

function simplifyCollinear(
	pts: Array<{ x: number; y: number }>
): Array<{ x: number; y: number }> {
	const out: Array<{ x: number; y: number }> = [];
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
function buildRoundedLoopPath(
	pts: Array<{ x: number; y: number }>,
	inset: number,
	radius: number
): string {
	const n = pts.length;
	if (n < 4) return "";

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

function createClueElement(
	target: number,
	orientation: "row" | "col",
	index: number
): { el: HTMLDivElement; update: (count: number) => void } {
	const el = document.createElement("div");
	el.className = `clue clue-${orientation}`;
	el.dataset[orientation] = String(index);

	const r = 16;
	const circumference = 2 * Math.PI * r;
	el.innerHTML = `
		<svg class="clue-ring" viewBox="0 0 40 40" aria-hidden="true">
			<circle class="clue-ring-bg" cx="20" cy="20" r="${r}" />
			<circle class="clue-ring-progress" cx="20" cy="20" r="${r}"
				stroke-dasharray="${circumference.toFixed(2)}"
				stroke-dashoffset="${circumference.toFixed(2)}" />
		</svg>
		<span class="clue-num">${target}</span>
	`;

	const progressCircle = el.querySelector<SVGCircleElement>(
		".clue-ring-progress"
	)!;

	const update = (count: number): void => {
		const done = count === target;
		const ratio =
			target === 0 ? 1 : Math.max(0, Math.min(1, count / Math.max(1, target)));
		const offset = circumference * (1 - ratio);
		progressCircle.style.strokeDashoffset = offset.toFixed(2);
		el.classList.toggle("clue-complete", done);
		el.setAttribute(
			"aria-label",
			`${orientation === "row" ? "Row" : "Column"} ${index + 1}: ${count} of ${target} filled`
		);
	};

	update(0);
	return { el, update };
}

export class BoardRenderer {
	private root: HTMLElement;
	private callbacks: BoardCallbacks;
	private puzzle: Puzzle | null = null;
	private cellButtons: HTMLButtonElement[][] = [];
	private rowClueUpdaters: Array<(count: number) => void> = [];
	private colClueUpdaters: Array<(count: number) => void> = [];
	private lastTap: { key: string; time: number } | null = null;
	private activeFocus: CellCoord = { row: 0, col: 0 };

	constructor(root: HTMLElement, callbacks: BoardCallbacks) {
		this.root = root;
		this.callbacks = callbacks;
	}

	renderPuzzle(puzzle: Puzzle, board: CellState[][]): void {
		this.puzzle = puzzle;
		this.cellButtons = [];
		this.rowClueUpdaters = [];
		this.colClueUpdaters = [];
		this.activeFocus = { row: 0, col: 0 };

		const size = puzzle.size;
		const boardCard = document.createElement("div");
		boardCard.className = "board-card";
		boardCard.dataset.size = String(size);

		const gridShell = document.createElement("div");
		gridShell.className = "board-shell";
		gridShell.style.setProperty("--grid-size", String(size));

		// Top-left spacer
		const corner = document.createElement("div");
		corner.className = "clue-corner";
		gridShell.appendChild(corner);

		// Column clues row
		const colCluesWrap = document.createElement("div");
		colCluesWrap.className = "col-clues";
		for (let c = 0; c < size; c++) {
			const clue = createClueElement(puzzle.colClues[c] ?? 0, "col", c);
			colCluesWrap.appendChild(clue.el);
			this.colClueUpdaters.push(clue.update);
		}
		gridShell.appendChild(colCluesWrap);

		// Row clues column
		const rowCluesWrap = document.createElement("div");
		rowCluesWrap.className = "row-clues";
		for (let r = 0; r < size; r++) {
			const clue = createClueElement(puzzle.rowClues[r] ?? 0, "row", r);
			rowCluesWrap.appendChild(clue.el);
			this.rowClueUpdaters.push(clue.update);
		}
		gridShell.appendChild(rowCluesWrap);

		// Playfield: CSS Grid cells + SVG rounded container outlines
		const playfield = document.createElement("div");
		playfield.className = "playfield";
		playfield.setAttribute("role", "grid");
		playfield.setAttribute(
			"aria-label",
			`${size} by ${size} Aquarium puzzle board`
		);

		// Layer 1: SVG rounded container fills + clipped water backdrop
		const svgOverlay = this.buildContainerSvg(puzzle);

		// Layer 2: Interactive CSS Grid cells
		const cellsGrid = document.createElement("div");
		cellsGrid.className = "cells-grid";

		for (let r = 0; r < size; r++) {
			const rowBtns: HTMLButtonElement[] = [];
			for (let c = 0; c < size; c++) {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "cell";
				btn.dataset.row = String(r);
				btn.dataset.col = String(c);
				btn.setAttribute("role", "gridcell");
				btn.tabIndex = r === 0 && c === 0 ? 0 : -1;

				// Mark cell corner rounding so cell water fill clips cleanly to outer corners
				const id = puzzle.regionGrid[r]?.[c];
				const sameTop = r > 0 && puzzle.regionGrid[r - 1]?.[c] === id;
				const sameBottom = r < size - 1 && puzzle.regionGrid[r + 1]?.[c] === id;
				const sameLeft = c > 0 && puzzle.regionGrid[r]?.[c - 1] === id;
				const sameRight = c < size - 1 && puzzle.regionGrid[r]?.[c + 1] === id;

				if (!sameTop && !sameLeft) btn.classList.add("round-tl");
				if (!sameTop && !sameRight) btn.classList.add("round-tr");
				if (!sameBottom && !sameLeft) btn.classList.add("round-bl");
				if (!sameBottom && !sameRight) btn.classList.add("round-br");
				if (!sameTop) btn.classList.add("edge-t");
				if (!sameBottom) btn.classList.add("edge-b");
				if (!sameLeft) btn.classList.add("edge-l");
				if (!sameRight) btn.classList.add("edge-r");

				btn.innerHTML = `
					<span class="cell-water" aria-hidden="true"></span>
					<span class="cell-mark" aria-hidden="true">${icons.markX}</span>
					<span class="cell-preview" aria-hidden="true"></span>
				`;

				btn.addEventListener("click", (e) => {
					e.preventDefault();
					this.handleCellTap(r, c);
				});

				btn.addEventListener("contextmenu", (e) => {
					e.preventDefault();
					const opposite =
						this.callbacks.getInputMode() === "fill" ? "mark" : "fill";
					this.callbacks.onCellAction(r, c, opposite);
				});

				btn.addEventListener("pointerenter", (e) => {
					if (e.pointerType === "mouse") {
						this.updateHoverPreview(r, c);
					}
				});

				btn.addEventListener("keydown", (e) => this.handleKeyDown(e, r, c));

				cellsGrid.appendChild(btn);
				rowBtns.push(btn);
			}
			this.cellButtons.push(rowBtns);
		}

		playfield.addEventListener("pointerleave", () => this.clearHoverPreview());

		playfield.appendChild(cellsGrid);
		playfield.appendChild(svgOverlay);
		gridShell.appendChild(playfield);
		boardCard.appendChild(gridShell);

		// Subtle size pill below board (echoing mockup.png)
		const sizeBadge = document.createElement("div");
		sizeBadge.className = "board-size-badge";
		sizeBadge.textContent = `${size}×${size}`;
		boardCard.appendChild(sizeBadge);

		this.root.replaceChildren(boardCard);
		this.updateBoard(board);
	}

	private buildContainerSvg(puzzle: Puzzle): SVGSVGElement {
		const size = puzzle.size;
		const total = size * CELL_SIZE;
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("class", "container-svg");
		svg.setAttribute("viewBox", `0 0 ${total} ${total}`);
		svg.setAttribute("aria-hidden", "true");

		// Internal dashed dividers between same-region orthogonal neighbors
		const dividersGroup = document.createElementNS(SVG_NS, "g");
		dividersGroup.setAttribute("class", "container-dividers");

		for (let r = 0; r < size; r++) {
			for (let c = 0; c < size; c++) {
				const id = puzzle.regionGrid[r]?.[c];
				if (c < size - 1 && puzzle.regionGrid[r]?.[c + 1] === id) {
					const line = document.createElementNS(SVG_NS, "line");
					const x = (c + 1) * CELL_SIZE;
					line.setAttribute("x1", String(x));
					line.setAttribute("y1", String(r * CELL_SIZE + 8));
					line.setAttribute("x2", String(x));
					line.setAttribute("y2", String((r + 1) * CELL_SIZE - 8));
					dividersGroup.appendChild(line);
				}
				if (r < size - 1 && puzzle.regionGrid[r + 1]?.[c] === id) {
					const line = document.createElementNS(SVG_NS, "line");
					const y = (r + 1) * CELL_SIZE;
					line.setAttribute("x1", String(c * CELL_SIZE + 8));
					line.setAttribute("y1", String(y));
					line.setAttribute("x2", String((c + 1) * CELL_SIZE - 8));
					line.setAttribute("y2", String(y));
					dividersGroup.appendChild(line);
				}
			}
		}
		svg.appendChild(dividersGroup);

		// Rounded outer walls per container
		const wallsGroup = document.createElementNS(SVG_NS, "g");
		wallsGroup.setAttribute("class", "container-walls");

		for (const region of puzzle.regions) {
			const loops = buildRegionLoops(region, puzzle.regionGrid);
			const d = loops
				.map((loop) => buildRoundedLoopPath(loop, OUTER_INSET, CORNER_RADIUS))
				.filter(Boolean)
				.join(" ");
			if (!d) continue;

			const path = document.createElementNS(SVG_NS, "path");
			path.setAttribute("d", d);
			path.setAttribute("fill-rule", "evenodd");
			wallsGroup.appendChild(path);
		}
		svg.appendChild(wallsGroup);

		return svg;
	}

	updateBoard(board: CellState[][]): void {
		if (!this.puzzle) return;
		const size = this.puzzle.size;

		for (let r = 0; r < size; r++) {
			for (let c = 0; c < size; c++) {
				const btn = this.cellButtons[r]?.[c];
				const state = board[r]?.[c] ?? "unknown";
				if (!btn) continue;

				btn.classList.toggle("is-water", state === "water");
				btn.classList.toggle("is-marked", state === "marked");

				const waterTop =
					state === "water" && (r === 0 || board[r - 1]?.[c] !== "water");
				btn.classList.toggle("is-water-surface", waterTop);

				const stateLabel =
					state === "water"
						? "filled with water"
						: state === "marked"
							? "marked empty"
							: "empty";
				btn.setAttribute(
					"aria-label",
					`Row ${r + 1}, Column ${c + 1}, ${stateLabel}`
				);
			}
		}

		const { rows, cols } = computeLineCounts(board, size);
		for (let r = 0; r < size; r++) {
			this.rowClueUpdaters[r]?.(rows[r] ?? 0);
		}
		for (let c = 0; c < size; c++) {
			this.colClueUpdaters[c]?.(cols[c] ?? 0);
		}
	}

	flashMistake(attempt: "fill" | "mark", cells: CellCoord[]): void {
		const cls = attempt === "fill" ? "cell-mistake-fill" : "cell-mistake-mark";
		for (const { row, col } of cells) {
			const btn = this.cellButtons[row]?.[col];
			if (!btn) continue;
			btn.classList.remove("cell-mistake-fill", "cell-mistake-mark");
			// Force reflow to replay animation cleanly on repeated mistakes
			void btn.offsetWidth;
			btn.classList.add(cls);
			window.setTimeout(() => {
				btn.classList.remove(cls);
			}, 520);
		}
	}

	private handleCellTap(row: number, col: number): void {
		this.setFocus(row, col, false);
		const mode = this.callbacks.getInputMode();
		const doubleTapEnabled = this.callbacks.getDoubleTapToFill();

		if (mode === "mark" && doubleTapEnabled) {
			const key = `${row},${col}`;
			const now = Date.now();
			if (
				this.lastTap &&
				this.lastTap.key === key &&
				now - this.lastTap.time < 320
			) {
				this.lastTap = null;
				this.callbacks.onCellAction(row, col, "fill");
				return;
			}
			this.lastTap = { key, time: now };
		}

		this.callbacks.onCellAction(row, col, mode);
	}

	private handleKeyDown(e: KeyboardEvent, row: number, col: number): void {
		if (!this.puzzle) return;
		const size = this.puzzle.size;
		let nr = row;
		let nc = col;

		switch (e.key) {
			case "ArrowUp":
				nr = Math.max(0, row - 1);
				break;
			case "ArrowDown":
				nr = Math.min(size - 1, row + 1);
				break;
			case "ArrowLeft":
				nc = Math.max(0, col - 1);
				break;
			case "ArrowRight":
				nc = Math.min(size - 1, col + 1);
				break;
			case "Enter":
			case " ":
				e.preventDefault();
				this.callbacks.onCellAction(row, col, this.callbacks.getInputMode());
				return;
			default:
				return;
		}

		e.preventDefault();
		this.setFocus(nr, nc, true);
		this.updateHoverPreview(nr, nc);
	}

	private setFocus(row: number, col: number, moveFocus: boolean): void {
		const prevBtn =
			this.cellButtons[this.activeFocus.row]?.[this.activeFocus.col];
		if (prevBtn) prevBtn.tabIndex = -1;

		this.activeFocus = { row, col };
		const nextBtn = this.cellButtons[row]?.[col];
		if (nextBtn) {
			nextBtn.tabIndex = 0;
			if (moveFocus) nextBtn.focus();
		}
	}

	private updateHoverPreview(row: number, col: number): void {
		this.clearHoverPreview();
		if (!this.puzzle) return;

		const mode = this.callbacks.getInputMode();
		if (mode === "mark") {
			this.cellButtons[row]?.[col]?.classList.add("is-preview-mark");
			return;
		}

		const id = this.puzzle.regionGrid[row]?.[col];
		const region = this.puzzle.regions.find((r) => r.id === id);
		if (!region) return;
		const cells = getCellsAtOrBelowRow(region, row);
		for (const cell of cells) {
			const btn = this.cellButtons[cell.row]?.[cell.col];
			if (btn && !btn.classList.contains("is-water")) {
				btn.classList.add("is-preview-fill");
			}
		}
	}

	private clearHoverPreview(): void {
		for (const row of this.cellButtons) {
			for (const btn of row) {
				btn.classList.remove("is-preview-fill", "is-preview-mark");
			}
		}
	}
}
