import { useState } from "preact/hooks";
import { GRID_SIZES, type GridSize } from "../../core/types";
import { Icon } from "../Icon";
import { openDialog } from "./openDialog";

export interface RandomPuzzleModalOptions {
	initialSize: GridSize;
	onStart: (size: GridSize) => void;
}

export function RandomPuzzleModal({
	initialSize,
	onStart,
	close,
}: RandomPuzzleModalOptions & { close: () => void }) {
	const [selectedSize, setSelectedSize] = useState<GridSize>(initialSize);

	return (
		<>
			<div class="modal-section">
				<div class="field-label">Puzzle Size</div>
				<div class="size-pills">
					{GRID_SIZES.map((s) => (
						<button
							key={s}
							type="button"
							class={`size-pill${s === selectedSize ? " is-active" : ""}`}
							onClick={() => setSelectedSize(s)}
						>
							{s}×{s}
						</button>
					))}
				</div>
			</div>
			<div class="modal-actions">
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						onStart(selectedSize);
					}}
				>
					<Icon name="shuffle" />
					<span>Start Puzzle</span>
				</button>
				<button type="button" class="btn" onClick={close}>
					Cancel
				</button>
			</div>
		</>
	);
}

export function openRandomPuzzleModal(opts: RandomPuzzleModalOptions): void {
	openDialog("Random Puzzle", "modal-random", (close) => (
		<RandomPuzzleModal {...opts} close={close} />
	));
}
