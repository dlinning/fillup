import { computeLineCounts } from "../core/rules";
import {
	CELL_STATE_IDS,
	type CellCoord,
	type CellStateId,
	type Puzzle,
} from "../core/types";
import { BoardInputController } from "./boardInput";
import { icons } from "./icons";
import { buildRegionLoops, buildRoundedLoopPath } from "./regionGeometry";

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
const AUTO_MARK_BASE_DELAY_MS = 150;
const AUTO_MARK_STEP_MS = 30;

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
	private input: BoardInputController;

	constructor(root: HTMLElement, callbacks: BoardCallbacks) {
		this.root = root;
		this.callbacks = callbacks;
		this.input = new BoardInputController({
			onCellAction: callbacks.onCellAction,
			getCellState: callbacks.getCellState,
		});
	}

	destroy(): void {
		this.input.destroy();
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
					<span class="cell-mistake-icon" aria-hidden="true">${icons.prohibition}</span>
					<span class="cell-preview" aria-hidden="true"></span>
				`;

				btn.addEventListener("contextmenu", (e) =>
					this.input.handleContextMenu(e, r, c)
				);

				btn.addEventListener("pointerenter", (e) =>
					this.input.handlePointerEnter(e, r, c)
				);

				btn.addEventListener("keydown", (e) =>
					this.input.handleKeyDown(e, r, c)
				);

				cellsGrid.appendChild(btn);
				rowBtns.push(btn);
			}
			this.cellButtons.push(rowBtns);
		}

		this.input.attachBoard(size, this.cellButtons);

		playfield.addEventListener("pointerdown", (e) =>
			this.input.handlePointerDown(e)
		);
		playfield.addEventListener("pointerleave", () =>
			this.input.handlePointerLeave()
		);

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
			const loops = buildRegionLoops(region, puzzle.regionGrid, CELL_SIZE);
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

				const isMistakeMark =
					state === CELL_STATE_IDS.marked && mistakeMarks.has(key);
				btn.classList.toggle("is-water", state === CELL_STATE_IDS.water);
				btn.classList.toggle("is-marked", state === CELL_STATE_IDS.marked);
				btn.classList.toggle("is-mistake-mark", isMistakeMark);
				this.mistakeRects
					.get(key)
					?.classList.toggle("is-mistake-persisted", isMistakeMark);

				let stateLabel = "empty";
				if (state === CELL_STATE_IDS.water) {
					stateLabel = "filled with water";
				} else if (isMistakeMark) {
					stateLabel = "mistake, marked empty";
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
}
