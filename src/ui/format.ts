import { formatContainerCompletionStrip } from "../core/game";
import type { DifficultyInfo } from "../core/types";

export function getDifficultyLabel(difficulty: DifficultyInfo): string {
	if (!difficulty.propagationSolved || difficulty.score >= 19) {
		return "Expert";
	}
	if (difficulty.score <= 10) {
		return "Easy";
	}
	if (difficulty.score <= 14) {
		return "Medium";
	}
	return "Hard";
}

export function formatDailyShareText(
	dateKey: string,
	moves: number,
	mistakes: number,
	completedRegionOrder?: number[],
	regionMistakes?: Record<number, number>
): string {
	const mistakeLabel = mistakes === 1 ? "mistake" : "mistakes";
	const strip = formatContainerCompletionStrip(
		completedRegionOrder ?? [],
		regionMistakes ?? {}
	);
	const lines = [`Fillup Daily (${dateKey})`];
	if (strip) {
		lines.push(strip);
	}
	lines.push(`${moves} moves · ${mistakes} ${mistakeLabel}`);
	return lines.join("\n");
}
