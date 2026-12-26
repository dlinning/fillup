import {
	CELL_STATE_IDS,
	type CellCoord,
	type CellStateId,
} from "../core/types";

const DOUBLE_TAP_MS = 200;

export interface BoardInputCallbacks {
	onCellAction: (row: number, col: number, action: "fill" | "mark") => void;
	getCellState: (row: number, col: number) => CellStateId | undefined;
}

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

export class BoardInputController {
	private callbacks: BoardInputCallbacks;
	private size = 0;
	private cellButtons: HTMLButtonElement[][] = [];
	private dragState: DragState | null = null;
	private pendingTap: PendingTap | null = null;
	private activeFocus: CellCoord = { row: 0, col: 0 };
	private boundPointerMove: (e: PointerEvent) => void;
	private boundPointerUp: (e: PointerEvent) => void;

	constructor(callbacks: BoardInputCallbacks) {
		this.callbacks = callbacks;
		this.boundPointerMove = (e) => this.handlePointerMove(e);
		this.boundPointerUp = (e) => this.handlePointerUp(e);
		window.addEventListener("pointermove", this.boundPointerMove);
		window.addEventListener("pointerup", this.boundPointerUp);
		window.addEventListener("pointercancel", this.boundPointerUp);
	}

	attachBoard(size: number, cellButtons: HTMLButtonElement[][]): void {
		this.cancelPendingTap();
		this.dragState = null;
		this.size = size;
		this.cellButtons = cellButtons;
		this.activeFocus = { row: 0, col: 0 };
	}

	destroy(): void {
		this.cancelPendingTap();
		this.dragState = null;
		window.removeEventListener("pointermove", this.boundPointerMove);
		window.removeEventListener("pointerup", this.boundPointerUp);
		window.removeEventListener("pointercancel", this.boundPointerUp);
	}

	handleContextMenu(e: MouseEvent, row: number, col: number): void {
		e.preventDefault();
		this.cancelPendingTap();
		this.callbacks.onCellAction(row, col, "fill");
	}

	handlePointerEnter(e: PointerEvent, row: number, col: number): void {
		if (e.pointerType === "mouse" && !this.dragState) {
			this.updateHoverPreview(row, col);
		}
	}

	handlePointerLeave(): void {
		this.clearHoverPreview();
	}

	handlePointerDown(e: PointerEvent): void {
		if (this.size === 0) {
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

	handleKeyDown(e: KeyboardEvent, row: number, col: number): void {
		if (this.size === 0) {
			return;
		}
		let nr = row;
		let nc = col;

		switch (e.key) {
			case "ArrowUp":
				nr = Math.max(0, row - 1);
				break;
			case "ArrowDown":
				nr = Math.min(this.size - 1, row + 1);
				break;
			case "ArrowLeft":
				nc = Math.max(0, col - 1);
				break;
			case "ArrowRight":
				nc = Math.min(this.size - 1, col + 1);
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
		if (this.size === 0) {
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
