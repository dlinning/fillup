import { useMemo } from "preact/hooks";
import { Icon } from "./Icon";

export function ControlFooter() {
	const inputType = useMemo<string>(() => {
		if (window.matchMedia("(pointer: coarse)").matches) {
			return "Tap";
		}
		return "Click";
	}, []);

	return (
		<footer class="control-bar">
			<div class="control-hint" aria-label="Controls">
				<span class="control-hint-item">
					<strong>{inputType}</strong>{" "}
					<span class="hint-icons" role="img" aria-label="X">
						<Icon name="markX" />
					</span>
				</span>
				<span aria-hidden="true">·</span>

				<span class="control-hint-item">
					<strong>Double {inputType}</strong> Fill Up
				</span>
				<span aria-hidden="true">·</span>

				<span class="control-hint-item">
					<strong>{inputType} and Drag</strong>{" "}
					<span class="hint-icons" role="img" aria-label="Multiple X marks">
						<Icon name="markX" />
						<Icon name="markX" />
						<Icon name="markX" />
					</span>
				</span>
			</div>
		</footer>
	);
}
