import { createRng, randomCodeFromRng } from "./prng";

export const DAILY_PUZZLE_SIZE = 7;
export const DAILY_TIME_ZONE = "America/Chicago";

export interface DailyPuzzleInfo {
	dateKey: string;
	startIso: string;
	seed: string;
	size: typeof DAILY_PUZZLE_SIZE;
}

export function getDailyDateKey(now: Date = new Date()): string {
	const formatter = new Intl.DateTimeFormat("en-US", {
		timeZone: DAILY_TIME_ZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	});
	const parts = formatter.formatToParts(now);
	const year = parts.find((p) => p.type === "year")?.value ?? "1970";
	const month = parts.find((p) => p.type === "month")?.value ?? "01";
	const day = parts.find((p) => p.type === "day")?.value ?? "01";
	return `${year}-${month}-${day}`;
}

export function getDailyStartIso(dateKey: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
	if (!match) {
		throw new Error(`Invalid daily date key: ${dateKey}`);
	}
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);

	// 06:00:01 UTC corresponds to 00:00:01 CST (-06:00) or 01:00:01 CDT (-05:00).
	// Both are strictly before the 02:00 AM local DST transition, so the offset
	// at 00:00:01 America/Chicago is unambiguous on every calendar day.
	const probe = new Date(Date.UTC(year, month - 1, day, 6, 0, 1));
	const tzParts = new Intl.DateTimeFormat("en-US", {
		timeZone: DAILY_TIME_ZONE,
		timeZoneName: "longOffset",
	}).formatToParts(probe);

	const rawOffset =
		tzParts.find((p) => p.type === "timeZoneName")?.value ?? "GMT-06:00";
	const offsetMatch = /GMT([+-]\d{2}:\d{2})/.exec(rawOffset);
	let offset = "-06:00";
	if (offsetMatch?.[1]) {
		offset = offsetMatch[1];
	}

	return `${dateKey}T00:00:01${offset}`;
}

export function getDailyPuzzleInfo(now: Date = new Date()): DailyPuzzleInfo {
	const dateKey = getDailyDateKey(now);
	const startIso = getDailyStartIso(dateKey);
	const rng = createRng(`daily:${startIso}`);
	const code = randomCodeFromRng(rng);
	return {
		dateKey,
		startIso,
		seed: `${DAILY_PUZZLE_SIZE}-${code}`,
		size: DAILY_PUZZLE_SIZE,
	};
}
