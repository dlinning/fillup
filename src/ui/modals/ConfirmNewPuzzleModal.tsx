import { openDialog } from "./openDialog";

export interface ConfirmNewPuzzleModalOptions {
	title?: string;
	message?: string;
	confirmLabel?: string;
	onConfirm: () => void;
}

export function ConfirmNewPuzzleModal({
	message,
	confirmLabel,
	onConfirm,
	close,
}: ConfirmNewPuzzleModalOptions & { close: () => void }) {
	return (
		<>
			<p class="confirm-message">
				{message ?? "You won't be able to come back to this one."}
			</p>
			<div class="modal-actions">
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						onConfirm();
					}}
				>
					{confirmLabel ?? "New Puzzle"}
				</button>
				<button type="button" class="btn" onClick={close}>
					Cancel
				</button>
			</div>
		</>
	);
}

export function openConfirmNewPuzzleModal(
	opts: ConfirmNewPuzzleModalOptions
): void {
	openDialog(opts.title ?? "Start a new puzzle?", "modal-confirm", (close) => (
		<ConfirmNewPuzzleModal {...opts} close={close} />
	));
}
