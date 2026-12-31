import { getPerfectMoves, isPerfectGame } from "../core/game";
import { AppMenu } from "./AppMenu";
import { getDifficultyLabel } from "./format";
import { useGame } from "./GameContext";
import { Icon } from "./Icon";
import { openSettingsModal } from "./modals";
import { getResolvedTheme } from "./theme";

export function HudHeader() {
	const {
		mode,
		activeLevelNumber,
		dailyInfo,
		session,
		settings,
		updateSettings,
	} = useGame();

	let modeText = `Level ${activeLevelNumber.toLocaleString()}`;
	if (mode === "daily") {
		modeText = `Daily · ${dailyInfo.dateKey}`;
	} else if (mode === "random") {
		modeText = "Random";
	}

	const moves = session?.moves ?? 0;
	const mistakes = session?.mistakes ?? 0;
	const perfectMoves = session ? getPerfectMoves(session.puzzle) : 0;
	const isPerfect = Boolean(
		session?.solved && isPerfectGame(moves, perfectMoves)
	);
	const difficultyLabel = session
		? getDifficultyLabel(session.puzzle.difficulty)
		: "Easy";

	return (
		<div class="header-card">
			<header class="top-bar">
				<div class="brand">
					<span class="brand-logo">
						<Icon name="logo" />
					</span>
					<span class="brand-name">FillUp</span>
				</div>
				<div class={`hud-mode${mode === "daily" ? " is-daily" : ""}`}>
					{modeText}
				</div>
				<div class="top-actions">
					<button
						type="button"
						class="icon-btn"
						title="Settings"
						aria-label="Settings"
						onClick={() =>
							openSettingsModal({
								settings,
								resolvedTheme: getResolvedTheme(settings.theme),
								onChange: updateSettings,
							})
						}
					>
						<Icon name="settings" />
					</button>
					<AppMenu />
				</div>
			</header>

			<section class="hud-bar" aria-label="Game status">
				<div class="hud-stat">
					<span class="hud-label">Moves</span>
					<span class="hud-value">
						<span class={isPerfect ? "is-perfect" : ""}>{moves}</span>
						<span class="moves-perfect">/{perfectMoves}</span>
					</span>
				</div>
				<div class="hud-mode hud-difficulty">{difficultyLabel}</div>
				<div class="hud-stat">
					<span class="hud-label">Mistakes</span>
					<span class={`hud-value${mistakes > 0 ? " has-mistakes" : ""}`}>
						{mistakes}
					</span>
				</div>
			</section>
		</div>
	);
}
