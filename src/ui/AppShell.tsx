import type { Ref } from "preact";
import { Icon } from "./Icon";

export interface AppShellProps {
	inputType: "Tap" | "Click";
	modeText: string;
	isDailyMode: boolean;
	difficultyLabel: string;
	moves: number;
	perfectMoves: number;
	isPerfect: boolean;
	mistakes: number;
	menuOpen: boolean;
	dailyCompleted: boolean;
	nextLevelLocked: boolean;
	nextLevelTitle: string;
	toastMessage: string | null;
	menuBtnRef: Ref<HTMLButtonElement>;
	menuElRef: Ref<HTMLDivElement>;
	installElRef: Ref<HTMLElement>;
	installDividerRef: Ref<HTMLHRElement>;
	installFallbackBtnRef: Ref<HTMLButtonElement>;
	boardMountRef: Ref<HTMLElement>;
	onToggleMenu: () => void;
	onOpenSettings: () => void;
	onOpenDaily: () => void;
	onRequestNextLevel: () => void;
	onOpenRandom: () => void;
	onOpenHelp: () => void;
	onOpenHistory: () => void;
}

export function AppShell(props: AppShellProps) {
	return (
		<div class="app-shell">
			<div class="header-card">
				<header class="top-bar">
					<div class="brand">
						<span class="brand-logo">
							<Icon name="logo" />
						</span>
						<span class="brand-name">FillUp</span>
					</div>
					<div class={`hud-mode${props.isDailyMode ? " is-daily" : ""}`}>
						{props.modeText}
					</div>
					<div class="top-actions">
						<button
							type="button"
							class="icon-btn"
							title="Settings"
							aria-label="Settings"
							onClick={props.onOpenSettings}
						>
							<Icon name="settings" />
						</button>
						<div class="menu-wrap">
							<button
								ref={props.menuBtnRef}
								type="button"
								class={`icon-btn menu-btn${props.dailyCompleted ? "" : " has-daily-dot"}`}
								title="Menu"
								aria-label="Menu"
								aria-haspopup="menu"
								aria-expanded={props.menuOpen ? "true" : "false"}
								aria-controls="app-menu"
								onClick={(e) => {
									e.stopPropagation();
									props.onToggleMenu();
								}}
							>
								<Icon name="menu" />
							</button>
							<div
								ref={props.menuElRef}
								class="menu-dropdown"
								id="app-menu"
								role="menu"
								hidden={!props.menuOpen}
							>
								<button
									type="button"
									class={`menu-item${props.dailyCompleted ? "" : " has-daily-dot"}`}
									role="menuitem"
									onClick={props.onOpenDaily}
								>
									<Icon name={props.dailyCompleted ? "check" : "calendar"} />
									<span>
										{props.dailyCompleted ? "Daily Result" : "Daily Puzzle"}
									</span>
								</button>
								<button
									type="button"
									class="menu-item"
									role="menuitem"
									disabled={props.nextLevelLocked}
									title={props.nextLevelTitle}
									onClick={props.onRequestNextLevel}
								>
									<Icon name="arrowRight" />
									<span>Next Level</span>
								</button>
								<button
									type="button"
									class="menu-item"
									role="menuitem"
									onClick={props.onOpenRandom}
								>
									<Icon name="shuffle" />
									<span>Random Puzzle</span>
								</button>
								<hr class="menu-divider" />
								<button
									type="button"
									class="menu-item"
									role="menuitem"
									onClick={props.onOpenHelp}
								>
									<Icon name="help" />
									<span>How to Play</span>
								</button>
								<button
									type="button"
									class="menu-item"
									role="menuitem"
									onClick={props.onOpenHistory}
								>
									<Icon name="history" />
									<span>History</span>
								</button>
								<hr ref={props.installDividerRef} class="menu-divider" />
								<install ref={props.installElRef} class="menu-install">
									<button
										ref={props.installFallbackBtnRef}
										type="button"
										class="menu-item"
										role="menuitem"
									>
										<Icon name="install" />
										<span>Install</span>
									</button>
								</install>
							</div>
						</div>
					</div>
				</header>

				<section class="hud-bar" aria-label="Game status">
					<div class="hud-stat">
						<span class="hud-label">Moves</span>
						<span class="hud-value">
							<span class={props.isPerfect ? "is-perfect" : ""}>
								{props.moves}
							</span>
							<span class="moves-perfect">/{props.perfectMoves}</span>
						</span>
					</div>
					<div class="hud-mode hud-difficulty">{props.difficultyLabel}</div>
					<div class="hud-stat">
						<span class="hud-label">Mistakes</span>
						<span
							class={`hud-value${props.mistakes > 0 ? " has-mistakes" : ""}`}
						>
							{props.mistakes}
						</span>
					</div>
				</section>
			</div>

			<main ref={props.boardMountRef} class="board-area" />

			<footer class="control-bar">
				<div class="control-hint" aria-label="Controls">
					<span class="control-hint-item">
						<strong>{props.inputType}</strong>{" "}
						<span class="hint-icons" role="img" aria-label="X">
							<Icon name="markX" />
						</span>
					</span>
					<span aria-hidden="true">·</span>
					<span class="control-hint-item">
						<strong>Double {props.inputType}</strong> Fill Up
					</span>
					<span aria-hidden="true">·</span>
					<span class="control-hint-item">
						<strong>{props.inputType} and Drag</strong>{" "}
						<span class="hint-icons" role="img" aria-label="Multiple X marks">
							<Icon name="markX" />
							<Icon name="markX" />
							<Icon name="markX" />
						</span>
					</span>
				</div>
			</footer>

			<div
				class="toast"
				role="status"
				aria-live="polite"
				hidden={props.toastMessage === null}
			>
				{props.toastMessage ?? ""}
			</div>
		</div>
	);
}
