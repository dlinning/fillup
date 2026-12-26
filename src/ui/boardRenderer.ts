import { computeLineCounts } from "../core/rules";
import {
	CELL_STATE_IDS,
	type CellCoord,
	type CellStateId,
	type Puzzle,
	type RegionData,
} from "../core/types";
import { icons } from "./icons";

export interface BoardCallbacks {
	onCellAction: (row: number, col: number, action: "fill" | "mark") => void;
	getCellState: (row: number, col: number) => CellStateId | undefined;
	onNewPuzzle: () => void;
	onShareResult: () => void;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const CELL_SIZE = 100;
const OUTER_INSET = 6;
const CORNER_RADIUS = 20;
const DOUBLE_TAP_MS = 200;
const AUTO_MARK_BASE_DELAY_MS = 150;
const AUTO_MARK_STEP_MS = 30;

interface DragState {
	pointerId: number;
	startRow: number;
	startCol: number;
	dragged: boolean;
	mode: "mark" | "unmark";
	visited: Set<string>;
}

interface PendingTap {
	row: number;
	col: number;
	timer: number;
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
function buildRegionLoops(
	region: RegionData,
	regionGrid: number[][]
): Array<Array<{ x: number; y: number }>> {
	const size = regionGrid.length;
	const same = (r: number, c: number): boolean => {
		if (r < 0 || r >= size || c < 0 || c >= size) {
			return false;
		}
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

		if (top) {
			edges.push({ x1: x, y1: y, x2: x + CELL_SIZE, y2: y });
		}
		if (right) {
			edges.push({
				x1: x + CELL_SIZE,
				y1: y,
				x2: x + CELL_SIZE,
				y2: y + CELL_SIZE,
			});
		}
		if (bottom) {
			edges.push({
				x1: x + CELL_SIZE,
				y1: y + CELL_SIZE,
				x2: x,
				y2: y + CELL_SIZE,
			});
		}
		if (left) {
			edges.push({ x1: x, y1: y + CELL_SIZE, x2: x, y2: y });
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
	const loops: Array<Array<{ x: number; y: number }>> = [];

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
		const loop: Array<{ x: number; y: number }> = [];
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

	let segmentsHtml = "";
	if (target === 1) {
		segmentsHtml = `<circle class="clue-ring-seg" cx="20" cy="20" r="${r}" />`;
	} else if (target > 1) {
		const step = circumference / target;
		const gap = Math.min(step * 0.4, 7.5);
		const segLen = Math.max(0.5, step - gap);
		const restLen = circumference - segLen;
		const parts: string[] = [];
		for (let i = 0; i < target; i++) {
			const offset = -(i * step + gap / 2);
			parts.push(
				`<circle class="clue-ring-seg" cx="20" cy="20" r="${r}" stroke-dasharray="${segLen.toFixed(2)} ${restLen.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" />`
			);
		}
		segmentsHtml = parts.join("");
	}

	el.innerHTML = `
		<svg class="clue-ring" viewBox="0 0 40 40" aria-hidden="true">
			<circle class="clue-ring-bg" cx="20" cy="20" r="${r}" />
			${segmentsHtml}
		</svg>
		<span class="clue-num">${target}</span>
	`;

	const segments = Array.from(
		el.querySelectorAll<SVGCircleElement>(".clue-ring-seg")
	);

	const update = (count: number): void => {
		const done = count === target;
		for (let i = 0; i < segments.length; i++) {
			segments[i]?.classList.toggle("is-filled", i < count);
		}
		el.classList.toggle("clue-complete", done);
		let axisLabel = "Column";
		if (orientation === "row") {
			axisLabel = "Row";
		}
		el.setAttribute(
			"aria-label",
			`${axisLabel} ${index + 1}: ${count} of ${target} filled`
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
	private waterBodies = new Map<number, { el: SVGGElement; bottomY: number }>();
	private lineCompleteRects = new Map<string, SVGRectElement>();
	private mistakeRects = new Map<string, SVGRectElement>();
	private newPuzzleBtn: HTMLButtonElement | null = null;
	private shareResultBtn: HTMLButtonElement | null = null;
	private svgCounter = 0;
	private dragState: DragState | null = null;
	private pendingTap: PendingTap | null = null;
	private activeFocus: CellCoord = { row: 0, col: 0 };
	private boundPointerMove: (e: PointerEvent) => void;
	private boundPointerUp: (e: PointerEvent) => void;

	constructor(root: HTMLElement, callbacks: BoardCallbacks) {
		this.root = root;
		this.callbacks = callbacks;
		this.boundPointerMove = (e) => this.handlePointerMove(e);
		this.boundPointerUp = (e) => this.handlePointerUp(e);
		window.addEventListener("pointermove", this.boundPointerMove);
		window.addEventListener("pointerup", this.boundPointerUp);
		window.addEventListener("pointercancel", this.boundPointerUp);
	}

	renderPuzzle(
		puzzle: Puzzle,
		board: CellStateId[][],
		mistakeMarkKeys: string[] = []
	): void {
		this.puzzle = puzzle;
		this.cellButtons = [];
		this.rowClueUpdaters = [];
		this.colClueUpdaters = [];
		this.activeFocus = { row: 0, col: 0 };

		const size = puzzle.size;
		const boardCard = document.createElement("div");
		boardCard.className = "board-card";
		boardCard.dataset.size = String(size);

		const sizePill = document.createElement("div");
		sizePill.className = "hud-mode board-size-pill";
		sizePill.textContent = `${size}×${size}`;
		sizePill.setAttribute("aria-label", `Board size ${size} by ${size}`);
		boardCard.appendChild(sizePill);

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

		// Layer 0: SVG rounded container backgrounds + clipped full-width water bodies
		// Layer 2: SVG internal dashed dividers + rounded container outer walls
		const { backdropSvg, wallsSvg } = this.buildContainerSvgs(puzzle);

		// Layer 1: Interactive CSS Grid cells (transparent, marks & hover preview)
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

				btn.innerHTML = `
					<span class="cell-mark" aria-hidden="true">${icons.markX}</span>
					<span class="cell-preview" aria-hidden="true"></span>
				`;

				btn.addEventListener("contextmenu", (e) => {
					e.preventDefault();
					this.cancelPendingTap();
					this.callbacks.onCellAction(r, c, "fill");
				});

				btn.addEventListener("pointerenter", (e) => {
					if (e.pointerType === "mouse" && !this.dragState) {
						this.updateHoverPreview(r, c);
					}
				});

				btn.addEventListener("keydown", (e) => this.handleKeyDown(e, r, c));

				cellsGrid.appendChild(btn);
				rowBtns.push(btn);
			}
			this.cellButtons.push(rowBtns);
		}

		playfield.addEventListener("pointerdown", (e) => this.handlePointerDown(e));
		playfield.addEventListener("pointerleave", () => this.clearHoverPreview());

		playfield.appendChild(backdropSvg);
		playfield.appendChild(cellsGrid);
		playfield.appendChild(wallsSvg);
		gridShell.appendChild(playfield);
		boardCard.appendChild(gridShell);

		// Reserved 40px slot below the grid so showing the New button never shifts the board
		const newSlot = document.createElement("div");
		newSlot.className = "board-new-slot";
		const shareBtn = document.createElement("button");
		shareBtn.type = "button";
		shareBtn.className = "btn board-share-btn";
		shareBtn.hidden = true;
		shareBtn.innerHTML = `${icons.share}<span>Share Result</span>`;
		shareBtn.addEventListener("click", () => this.callbacks.onShareResult());
		const newBtn = document.createElement("button");
		newBtn.type = "button";
		newBtn.className = "btn btn-primary board-new-btn";
		newBtn.innerHTML = `${icons.shuffle}<span>New Puzzle</span>`;
		newBtn.addEventListener("click", () => this.callbacks.onNewPuzzle());
		newSlot.append(shareBtn, newBtn);
		boardCard.appendChild(newSlot);
		this.shareResultBtn = shareBtn;
		this.newPuzzleBtn = newBtn;

		this.root.replaceChildren(boardCard);
		// Position initial water levels immediately without bounce animation
		backdropSvg.classList.add("no-water-transition");
		this.updateBoard(board, mistakeMarkKeys);
		backdropSvg.getBoundingClientRect();
		backdropSvg.classList.remove("no-water-transition");
	}

	private buildContainerSvgs(puzzle: Puzzle): {
		backdropSvg: SVGSVGElement;
		wallsSvg: SVGSVGElement;
	} {
		const size = puzzle.size;
		const total = size * CELL_SIZE;
		const prefix = `fillup-${++this.svgCounter}`;
		this.waterBodies.clear();
		this.lineCompleteRects.clear();
		this.mistakeRects.clear();

		const backdropSvg = document.createElementNS(SVG_NS, "svg");
		backdropSvg.setAttribute("class", "container-svg container-svg-backdrop");
		backdropSvg.setAttribute("viewBox", `0 0 ${total} ${total}`);
		backdropSvg.setAttribute("aria-hidden", "true");

		const defs = document.createElementNS(SVG_NS, "defs");
		const gradId = `${prefix}-water-grad`;
		const grad = document.createElementNS(SVG_NS, "linearGradient");
		grad.setAttribute("id", gradId);
		grad.setAttribute("x1", "0");
		grad.setAttribute("y1", "0");
		grad.setAttribute("x2", "0");
		grad.setAttribute("y2", "1");
		const stop1 = document.createElementNS(SVG_NS, "stop");
		stop1.setAttribute("offset", "0%");
		stop1.setAttribute("stop-color", "var(--water-fill)");
		const stop2 = document.createElementNS(SVG_NS, "stop");
		stop2.setAttribute("offset", "100%");
		stop2.setAttribute("stop-color", "var(--water-fill-deep)");
		grad.append(stop1, stop2);
		defs.appendChild(grad);
		backdropSvg.appendChild(defs);

		const bgGroup = document.createElementNS(SVG_NS, "g");
		bgGroup.setAttribute("class", "container-backgrounds");
		const waterGroup = document.createElementNS(SVG_NS, "g");
		waterGroup.setAttribute("class", "container-waters");

		const wallsSvg = document.createElementNS(SVG_NS, "svg");
		wallsSvg.setAttribute("class", "container-svg container-svg-walls");
		wallsSvg.setAttribute("viewBox", `0 0 ${total} ${total}`);
		wallsSvg.setAttribute("aria-hidden", "true");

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

		// Rounded outer walls + exact matching clip paths & full-width water rects per container
		const wallsGroup = document.createElementNS(SVG_NS, "g");
		wallsGroup.setAttribute("class", "container-walls");

		for (const region of puzzle.regions) {
			const loops = buildRegionLoops(region, puzzle.regionGrid);
			const d = loops
				.map((loop) => buildRoundedLoopPath(loop, OUTER_INSET, CORNER_RADIUS))
				.filter(Boolean)
				.join(" ");
			if (!d) {
				continue;
			}

			// Exact rounded clipPath for this container
			const clipId = `${prefix}-clip-${region.id}`;
			const clipPath = document.createElementNS(SVG_NS, "clipPath");
			clipPath.setAttribute("id", clipId);
			const clipShape = document.createElementNS(SVG_NS, "path");
			clipShape.setAttribute("d", d);
			clipShape.setAttribute("clip-rule", "evenodd");
			clipPath.appendChild(clipShape);
			defs.appendChild(clipPath);

			// Container background
			const bgPath = document.createElementNS(SVG_NS, "path");
			bgPath.setAttribute("d", d);
			bgPath.setAttribute("fill-rule", "evenodd");
			bgPath.setAttribute("class", "container-bg");
			bgGroup.appendChild(bgPath);

			// Bounding box for the single full-width rising water rectangle
			let minRow = size;
			let maxRow = 0;
			let minCol = size;
			let maxCol = 0;
			for (const cell of region.cells) {
				if (cell.row < minRow) {
					minRow = cell.row;
				}
				if (cell.row > maxRow) {
					maxRow = cell.row;
				}
				if (cell.col < minCol) {
					minCol = cell.col;
				}
				if (cell.col > maxCol) {
					maxCol = cell.col;
				}
			}
			const x = minCol * CELL_SIZE;
			const width = (maxCol - minCol + 1) * CELL_SIZE;
			const bottomY = (maxRow + 1) * CELL_SIZE;
			// Extra height below bottom edge ensures upward elastic overshoot never opens a gap
			const height = (maxRow - minRow + 1) * CELL_SIZE + 80;

			const clipWrapper = document.createElementNS(SVG_NS, "g");
			clipWrapper.setAttribute("clip-path", `url(#${clipId})`);

			// Clipped completed-line overlay rects per cell behind water so only non-water tiles are greyed out
			for (const cell of region.cells) {
				const rect = document.createElementNS(SVG_NS, "rect");
				rect.setAttribute("x", String(cell.col * CELL_SIZE));
				rect.setAttribute("y", String(cell.row * CELL_SIZE));
				rect.setAttribute("width", String(CELL_SIZE));
				rect.setAttribute("height", String(CELL_SIZE));
				rect.setAttribute("class", "container-line-complete-rect");
				clipWrapper.appendChild(rect);
				this.lineCompleteRects.set(`${cell.row},${cell.col}`, rect);
			}

			const waterBody = document.createElementNS(SVG_NS, "g");
			waterBody.setAttribute("class", "container-water-body");
			waterBody.style.transform = `translateY(${bottomY + 10}px)`;

			const waterRect = document.createElementNS(SVG_NS, "rect");
			waterRect.setAttribute("x", String(x));
			waterRect.setAttribute("y", "0");
			waterRect.setAttribute("width", String(width));
			waterRect.setAttribute("height", String(height));
			waterRect.setAttribute("fill", `url(#${gradId})`);

			const surfaceRect = document.createElementNS(SVG_NS, "rect");
			surfaceRect.setAttribute("x", String(x));
			surfaceRect.setAttribute("y", "0");
			surfaceRect.setAttribute("width", String(width));
			surfaceRect.setAttribute("height", "7");
			surfaceRect.setAttribute("class", "container-water-surface");

			waterBody.append(waterRect, surfaceRect);
			clipWrapper.appendChild(waterBody);

			// Clipped mistake highlight rects per cell so flashes match container corners
			for (const cell of region.cells) {
				const rect = document.createElementNS(SVG_NS, "rect");
				rect.setAttribute("x", String(cell.col * CELL_SIZE));
				rect.setAttribute("y", String(cell.row * CELL_SIZE));
				rect.setAttribute("width", String(CELL_SIZE));
				rect.setAttribute("height", String(CELL_SIZE));
				rect.setAttribute("class", "container-mistake-rect");
				clipWrapper.appendChild(rect);
				this.mistakeRects.set(`${cell.row},${cell.col}`, rect);
			}

			waterGroup.appendChild(clipWrapper);
			this.waterBodies.set(region.id, { el: waterBody, bottomY });

			// Crisp outer wall stroke
			const wallPath = document.createElementNS(SVG_NS, "path");
			wallPath.setAttribute("d", d);
			wallPath.setAttribute("fill-rule", "evenodd");
			wallsGroup.appendChild(wallPath);
		}

		backdropSvg.append(bgGroup, waterGroup);
		wallsSvg.append(dividersGroup, wallsGroup);

		return { backdropSvg, wallsSvg };
	}

	updateBoard(
		board: CellStateId[][],
		mistakeMarkKeys: string[] = [],
		autoMarked: CellCoord[] = [],
		origin?: CellCoord
	): void {
		if (!this.puzzle) {
			return;
		}
		const size = this.puzzle.size;
		const mistakeMarks = new Set(mistakeMarkKeys);
		const autoMarkDelays = new Map<string, number>();
		if (autoMarked.length > 0) {
			const originRow = origin?.row ?? 0;
			const originCol = origin?.col ?? 0;
			for (const cell of autoMarked) {
				const key = `${cell.row},${cell.col}`;
				if (!autoMarkDelays.has(key)) {
					const dist = Math.hypot(cell.row - originRow, cell.col - originCol);
					autoMarkDelays.set(
						key,
						Math.round(AUTO_MARK_BASE_DELAY_MS + dist * AUTO_MARK_STEP_MS)
					);
				}
			}
		}

		// Update single full-width water body per container
		for (const region of this.puzzle.regions) {
			const entry = this.waterBodies.get(region.id);
			if (!entry) {
				continue;
			}

			let topWaterRow: number | null = null;
			for (const r of region.rows) {
				const rowCells = region.cellsByRow.get(r) ?? [];
				if (
					rowCells.some(
						(cell) => board[cell.row]?.[cell.col] === CELL_STATE_IDS.water
					)
				) {
					topWaterRow = r;
					break;
				}
			}

			if (topWaterRow === null) {
				entry.el.style.transform = `translateY(${entry.bottomY + 10}px)`;
			} else {
				entry.el.style.transform = `translateY(${topWaterRow * CELL_SIZE}px)`;
			}
		}

		for (let r = 0; r < size; r++) {
			for (let c = 0; c < size; c++) {
				const btn = this.cellButtons[r]?.[c];
				const state = board[r]?.[c] ?? CELL_STATE_IDS.unknown;
				if (!btn) {
					continue;
				}

				const key = `${r},${c}`;
				const markEl = btn.querySelector<HTMLElement>(".cell-mark");
				if (markEl) {
					if (state === CELL_STATE_IDS.marked) {
						const delay = autoMarkDelays.get(key);
						if (delay !== undefined) {
							markEl.style.transitionDelay = `${delay}ms`;
							markEl.addEventListener(
								"transitionend",
								() => {
									markEl.style.transitionDelay = "";
								},
								{ once: true }
							);
						}
					} else {
						markEl.style.transitionDelay = "";
					}
				}

				btn.classList.toggle("is-water", state === CELL_STATE_IDS.water);
				btn.classList.toggle("is-marked", state === CELL_STATE_IDS.marked);
				btn.classList.toggle(
					"is-mistake-mark",
					state === CELL_STATE_IDS.marked && mistakeMarks.has(key)
				);

				let stateLabel = "empty";
				if (state === CELL_STATE_IDS.water) {
					stateLabel = "filled with water";
				} else if (state === CELL_STATE_IDS.marked) {
					stateLabel = "marked empty";
				}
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
		for (let r = 0; r < size; r++) {
			const rowDone = (rows[r] ?? 0) === (this.puzzle.rowClues[r] ?? -1);
			for (let c = 0; c < size; c++) {
				const colDone = (cols[c] ?? 0) === (this.puzzle.colClues[c] ?? -1);
				this.lineCompleteRects
					.get(`${r},${c}`)
					?.classList.toggle("is-line-complete", rowDone || colDone);
			}
		}
	}

	setSolved(
		solved: boolean,
		isDaily: boolean = false,
		nextAction: "next-level" | "new-puzzle" = "new-puzzle"
	): void {
		if (!this.newPuzzleBtn) {
			return;
		}
		if (nextAction === "next-level") {
			this.newPuzzleBtn.innerHTML = `${icons.arrowRight}<span>Next Level</span>`;
		} else {
			this.newPuzzleBtn.innerHTML = `${icons.shuffle}<span>New Puzzle</span>`;
		}
		this.newPuzzleBtn.classList.toggle("is-visible", solved);
		let tabIndex = -1;
		if (solved) {
			tabIndex = 0;
		}
		this.newPuzzleBtn.tabIndex = tabIndex;
		this.newPuzzleBtn.setAttribute("aria-hidden", String(!solved));

		if (this.shareResultBtn) {
			const showShare = solved && isDaily;
			this.shareResultBtn.hidden = !isDaily;
			this.shareResultBtn.classList.toggle("is-visible", showShare);
			let shareTabIndex = -1;
			if (showShare) {
				shareTabIndex = 0;
			}
			this.shareResultBtn.tabIndex = shareTabIndex;
			this.shareResultBtn.setAttribute("aria-hidden", String(!showShare));
		}
	}

	flashMistake(attempt: "fill" | "mark", cells: CellCoord[]): void {
		let cls = "cell-mistake-mark";
		let rectCls = "is-mistake-mark";
		if (attempt === "fill") {
			cls = "cell-mistake-fill";
			rectCls = "is-mistake-fill";
		}
		for (const { row, col } of cells) {
			const rect = this.mistakeRects.get(`${row},${col}`);
			if (rect) {
				rect.classList.remove("is-mistake-fill", "is-mistake-mark");
				// Force reflow to replay animation cleanly on repeated mistakes
				void rect.getBoundingClientRect();
				rect.classList.add(rectCls);
				window.setTimeout(() => {
					rect.classList.remove(rectCls);
				}, 520);
			}

			const btn = this.cellButtons[row]?.[col];
			if (!btn) {
				continue;
			}
			btn.classList.remove("cell-mistake-fill", "cell-mistake-mark");
			// Force reflow to replay animation cleanly on repeated mistakes
			void btn.offsetWidth;
			btn.classList.add(cls);
			window.setTimeout(() => {
				btn.classList.remove(cls);
			}, 520);
		}
	}

	private getCellFromPoint(clientX: number, clientY: number): CellCoord | null {
		const el = document
			.elementFromPoint(clientX, clientY)
			?.closest<HTMLButtonElement>(".cell");
		if (!el) {
			return null;
		}
		const row = Number(el.dataset.row);
		const col = Number(el.dataset.col);
		if (!Number.isInteger(row) || !Number.isInteger(col)) {
			return null;
		}
		return { row, col };
	}

	private applyDragMark(
		row: number,
		col: number,
		mode: "mark" | "unmark"
	): void {
		const state = this.callbacks.getCellState(row, col);
		if (mode === "mark" && state === CELL_STATE_IDS.unknown) {
			this.callbacks.onCellAction(row, col, "mark");
		} else if (mode === "unmark" && state === CELL_STATE_IDS.marked) {
			this.callbacks.onCellAction(row, col, "mark");
		}
	}

	private cancelPendingTap(): void {
		if (this.pendingTap !== null) {
			window.clearTimeout(this.pendingTap.timer);
			this.pendingTap = null;
		}
	}

	private flushPendingTap(): void {
		if (this.pendingTap !== null) {
			const { row, col, timer } = this.pendingTap;
			window.clearTimeout(timer);
			this.pendingTap = null;
			this.callbacks.onCellAction(row, col, "mark");
		}
	}

	private handlePointerDown(e: PointerEvent): void {
		if (!this.puzzle) {
			return;
		}
		if (e.pointerType === "mouse" && e.button !== 0) {
			return;
		}

		const cell = this.getCellFromPoint(e.clientX, e.clientY);
		if (!cell) {
			return;
		}

		e.preventDefault();
		this.setFocus(cell.row, cell.col, false);
		const startState = this.callbacks.getCellState(cell.row, cell.col);
		const mode = startState === CELL_STATE_IDS.marked ? "unmark" : "mark";
		this.dragState = {
			pointerId: e.pointerId,
			startRow: cell.row,
			startCol: cell.col,
			dragged: false,
			mode,
			visited: new Set([`${cell.row},${cell.col}`]),
		};
	}

	private handlePointerMove(e: PointerEvent): void {
		if (!this.dragState || e.pointerId !== this.dragState.pointerId) {
			return;
		}

		const cell = this.getCellFromPoint(e.clientX, e.clientY);
		if (!cell) {
			return;
		}

		const key = `${cell.row},${cell.col}`;
		if (!this.dragState.dragged) {
			const startKey = `${this.dragState.startRow},${this.dragState.startCol}`;
			if (key === startKey) {
				return;
			}

			this.dragState.dragged = true;
			this.clearHoverPreview();
			if (
				this.pendingTap &&
				(this.pendingTap.row !== this.dragState.startRow ||
					this.pendingTap.col !== this.dragState.startCol)
			) {
				this.flushPendingTap();
			} else {
				this.cancelPendingTap();
			}
			this.applyDragMark(
				this.dragState.startRow,
				this.dragState.startCol,
				this.dragState.mode
			);
		}

		if (!this.dragState.visited.has(key)) {
			this.dragState.visited.add(key);
			this.applyDragMark(cell.row, cell.col, this.dragState.mode);
		}
	}

	private handlePointerUp(e: PointerEvent): void {
		if (!this.dragState || e.pointerId !== this.dragState.pointerId) {
			return;
		}
		const { startRow, startCol, dragged } = this.dragState;
		this.dragState = null;

		if (dragged) {
			return;
		}

		const state = this.callbacks.getCellState(startRow, startCol);
		if (state === CELL_STATE_IDS.water || state === undefined) {
			return;
		}

		if (
			this.pendingTap &&
			this.pendingTap.row === startRow &&
			this.pendingTap.col === startCol
		) {
			this.cancelPendingTap();
			this.callbacks.onCellAction(startRow, startCol, "fill");
			return;
		}

		this.flushPendingTap();
		const timer = window.setTimeout(() => {
			if (
				this.pendingTap &&
				this.pendingTap.row === startRow &&
				this.pendingTap.col === startCol
			) {
				this.pendingTap = null;
				this.callbacks.onCellAction(startRow, startCol, "mark");
			}
		}, DOUBLE_TAP_MS);

		this.pendingTap = { row: startRow, col: startCol, timer };
	}

	private handleKeyDown(e: KeyboardEvent, row: number, col: number): void {
		if (!this.puzzle) {
			return;
		}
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
				this.callbacks.onCellAction(row, col, e.shiftKey ? "fill" : "mark");
				return;
			case "f":
			case "F":
				e.preventDefault();
				this.callbacks.onCellAction(row, col, "fill");
				return;
			case "x":
			case "X":
				e.preventDefault();
				this.callbacks.onCellAction(row, col, "mark");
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
		if (prevBtn) {
			prevBtn.tabIndex = -1;
		}

		this.activeFocus = { row, col };
		const nextBtn = this.cellButtons[row]?.[col];
		if (nextBtn) {
			nextBtn.tabIndex = 0;
			if (moveFocus) {
				nextBtn.focus();
			}
		}
	}

	private updateHoverPreview(row: number, col: number): void {
		this.clearHoverPreview();
		if (!this.puzzle) {
			return;
		}
		this.cellButtons[row]?.[col]?.classList.add("is-preview-mark");
	}

	private clearHoverPreview(): void {
		for (const row of this.cellButtons) {
			for (const btn of row) {
				btn.classList.remove("is-preview-fill", "is-preview-mark");
			}
		}
	}
}
