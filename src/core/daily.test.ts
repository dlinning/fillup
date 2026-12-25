import { describe, expect, it } from "vitest";
import {
	DAILY_PUZZLE_SIZE,
	formatTimeUntilNextDaily,
	getDailyDateKey,
	getDailyPuzzleInfo,
	getDailyStartIso,
} from "./daily";

describe("daily puzzle helpers", () => {
	it("resolves America/Chicago date key accurately around UTC midnight", () => {
		// 2026-12-26T04:30:00Z is 2026-12-25 22:30:00 CST in Chicago
		expect(getDailyDateKey(new Date("2026-12-26T04:30:00Z"))).toBe(
			"2026-12-25"
		);
		// 2026-12-26T06:00:01Z is 2026-12-26 00:00:01 CST in Chicago
		expect(getDailyDateKey(new Date("2026-12-26T06:00:01Z"))).toBe(
			"2026-12-26"
		);
	});

	it("returns exact CST/CDT offsets including DST transition dates", () => {
		expect(getDailyStartIso("2026-12-25")).toBe("2026-12-25T00:00:01-06:00");
		expect(getDailyStartIso("2026-07-04")).toBe("2026-07-04T00:00:01-05:00");
		// Spring forward: 2026-03-08 00:00:01 is still CST (-06:00)
		expect(getDailyStartIso("2026-03-08")).toBe("2026-03-08T00:00:01-06:00");
		// Fall back: 2026-11-01 00:00:01 is still CDT (-05:00)
		expect(getDailyStartIso("2026-11-01")).toBe("2026-11-01T00:00:01-05:00");
	});

	it("generates deterministic size-7 daily seeds that change each day", () => {
		const morning = getDailyPuzzleInfo(new Date("2026-12-25T14:00:00Z"));
		const evening = getDailyPuzzleInfo(new Date("2026-12-26T03:00:00Z"));
		const nextDay = getDailyPuzzleInfo(new Date("2026-12-26T06:00:05Z"));

		expect(morning.size).toBe(DAILY_PUZZLE_SIZE);
		expect(morning.seed.startsWith("7-")).toBe(true);
		expect(morning.startIso).toBe("2026-12-25T00:00:01-06:00");
		expect(evening).toEqual(morning);
		expect(nextDay.dateKey).toBe("2026-12-26");
		expect(nextDay.seed).not.toBe(morning.seed);
	});

	it("formats time remaining until next daily puzzle down to whole seconds", () => {
		// 2026-12-25 22:30:00.750 CST -> 1h 30m 0s until 2026-12-26 00:00:01 CST (truncated to seconds)
		expect(formatTimeUntilNextDaily(new Date("2026-12-26T04:30:00.750Z"))).toBe(
			"1h 30m 0s"
		);
		// Exact transition boundary
		expect(formatTimeUntilNextDaily(new Date("2026-12-26T06:00:01Z"))).toBe(
			"24h 0m 0s"
		);
		// Spring forward day (2026-03-08 00:00:01 CST -> 2026-03-09 00:00:01 CDT is 23 hours)
		expect(formatTimeUntilNextDaily(new Date("2026-03-08T06:00:01Z"))).toBe(
			"23h 0m 0s"
		);
	});
});
