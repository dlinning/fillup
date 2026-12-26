import { useGame } from "./GameContext";

export function ToastDisplay() {
	const { toastMessage } = useGame();

	return (
		<div
			class="toast"
			role="status"
			aria-live="polite"
			hidden={toastMessage === null}
		>
			{toastMessage ?? ""}
		</div>
	);
}
