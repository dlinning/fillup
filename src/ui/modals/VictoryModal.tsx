import { formatTimeUntilNextDaily } from "../../core/daily";
import { isPerfectGame } from "../../core/game";
import type { PlayMode } from "../../core/types";
import { Icon } from "../Icon";
import { openDialog } from "./openDialog";

export interface VictoryModalOptions {
	mode: PlayMode;
	level?: number;
	dateKey?: string;
	seed: string;
	size: number;
	moves: number;
	perfectMoves: number;
	mistakes: number;
	onShare?: () => void;
	onPrimaryAction: () => void;
}

export function VictoryModal({
	mode,
	level,
	dateKey,
	seed,
	size,
	moves,
	perfectMoves,
	mistakes,
	onShare,
	onPrimaryAction,
	close,
}: VictoryModalOptions & { close: () => void }) {
	let badge = `Random · ${seed}`;
	if (mode === "daily") {
		badge = `Daily · ${dateKey ?? ""}`;
	} else if (mode === "levels") {
		badge = `Level ${level ?? ""}`;
	}

	const primaryLabel = mode === "random" ? "New Puzzle" : "Next Level";
	const primaryIcon = mode === "random" ? "shuffle" : "arrowRight";
	const isPerfect = isPerfectGame(moves, perfectMoves);

	return (
		<>
			<div class="victory-badge">{badge}</div>
			<div class="stats-grid">
				<div class="stat-box">
					<div class="stat-value">
						{size}×{size}
					</div>
					<div class="stat-label">Size</div>
				</div>
				<div class="stat-box">
					<div class="stat-value">
						<span class={isPerfect ? "is-perfect" : ""}>{moves}</span>
						<span class="moves-perfect">/{perfectMoves}</span>
					</div>
					<div class="stat-label">Moves</div>
				</div>
				<div class="stat-box">
					<div class="stat-value">{mistakes}</div>
					<div class="stat-label">Mistakes</div>
				</div>
			</div>
			{isPerfect && <p class="victory-perfect">Perfect Game!</p>}
			{mode === "daily" && (
				<p class="victory-note">
					New Daily Puzzle in {formatTimeUntilNextDaily()}
				</p>
			)}
			<div class="modal-actions">
				{mode === "daily" && onShare && (
					<button type="button" class="btn" onClick={() => onShare()}>
						<Icon name="share" />
						<span>Share Result</span>
					</button>
				)}
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						onPrimaryAction();
					}}
				>
					<Icon name={primaryIcon} />
					<span>{primaryLabel}</span>
				</button>
			</div>
		</>
	);
}

export function openVictoryModal(opts: VictoryModalOptions): void {
	let title = "Puzzle Solved!";
	if (opts.mode === "daily") {
		title = "Daily Complete!";
	} else if (opts.mode === "levels") {
		title = `Level ${opts.level ?? ""} Complete!`.trim();
	}

	openDialog(title, "modal-victory", (close) => (
		<VictoryModal {...opts} close={close} />
	));
}
