import { render, type ComponentChildren } from "preact";
import { Icon } from "../Icon";

export function openDialog(
	title: string,
	className: string,
	renderContent: (close: () => void) => ComponentChildren
): void {
	const dialog = document.createElement("dialog");
	dialog.className = `modal ${className}`.trim();

	const close = () => dialog.close();
	dialog.addEventListener("click", (e) => {
		if (e.target === dialog) {
			close();
		}
	});
	dialog.addEventListener("close", () => {
		render(null, dialog);
		dialog.remove();
	});

	render(
		<>
			<div class="modal-header">
				<h2 class="modal-title">{title}</h2>
				<button
					type="button"
					class="icon-btn modal-close"
					aria-label="Close"
					onClick={close}
				>
					<Icon name="close" />
				</button>
			</div>
			<div class="modal-body">{renderContent(close)}</div>
		</>,
		dialog
	);

	document.body.appendChild(dialog);
	dialog.showModal();
}
