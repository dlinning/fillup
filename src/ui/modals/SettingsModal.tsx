import { useState } from "preact/hooks";
import {
	GRID_SIZES,
	type GameSettings,
	type ThemePreference,
} from "../../core/types";
import { openDialog } from "./openDialog";

export interface SettingsModalOptions {
	settings: GameSettings;
	resolvedTheme: ThemePreference;
	onChange: (next: GameSettings) => void;
}

export function SettingsModal({
	settings,
	resolvedTheme,
	onChange,
}: SettingsModalOptions) {
	const [current, setCurrent] = useState<GameSettings>({ ...settings });
	const activeTheme: ThemePreference = current.theme ?? resolvedTheme;

	const update = (patch: Partial<GameSettings>) => {
		const next = { ...current, ...patch };
		setCurrent(next);
		onChange(next);
	};

	return (
		<>
			<div class="modal-section">
				<div class="field-label">Theme</div>
				<div class="theme-pills">
					{(["light", "dark"] as const).map((theme) => (
						<button
							key={theme}
							type="button"
							class={`size-pill${activeTheme === theme ? " is-active" : ""}`}
							onClick={() => update({ theme })}
						>
							{theme === "light" ? "Light" : "Dark"}
						</button>
					))}
				</div>
			</div>
			<div class="modal-section">
				<div class="field-label">Random Puzzle Size</div>
				<div class="size-pills">
					{GRID_SIZES.map((s) => (
						<button
							key={s}
							type="button"
							class={`size-pill${s === current.defaultSize ? " is-active" : ""}`}
							onClick={() => update({ defaultSize: s })}
						>
							{s}×{s}
						</button>
					))}
				</div>
			</div>
			<label class="toggle-row">
				<div>
					<strong>Auto-X Remaining Cells</strong>
					<p>
						Mark remaining cells when a row or column hits its target number.
					</p>
				</div>
				<input
					type="checkbox"
					checked={current.autoMarkCompleted}
					onChange={(e) =>
						update({ autoMarkCompleted: e.currentTarget.checked })
					}
				/>
			</label>
		</>
	);
}

export function openSettingsModal(opts: SettingsModalOptions): void {
	openDialog("Settings", "modal-settings", () => <SettingsModal {...opts} />);
}
