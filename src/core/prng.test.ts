import { describe, expect, it } from "vitest";
import {
	createRng,
	generateRandomSeed,
	parseSeedInput,
	SEED_ALPHABET,
} from "./prng";

describe("prng and seed codec", () => {
	it("produces identical sequences for the same seed", () => {
		const a = createRng("7-K9M2PX");
		const b = createRng("7-K9M2PX");
		const seqA = Array.from({ length: 10 }, () => a());
		const seqB = Array.from({ length: 10 }, () => b());
		expect(seqA).toEqual(seqB);
	});

	it("produces distinct sequences for different seeds", () => {
		const a = createRng("7-K9M2PX");
		const b = createRng("7-K9M2PY");
		expect(a()).not.toBe(b());
	});

	it("generates valid size-prefixed unambiguous seeds", () => {
		for (const size of [5, 6, 7, 8, 9, 10]) {
			const seed = generateRandomSeed(size);
			expect(seed.startsWith(`${size}-`)).toBe(true);
			const code = seed.slice(`${size}-`.length);
			expect(code.length).toBe(6);
			for (const ch of code) {
				expect(SEED_ALPHABET.includes(ch)).toBe(true);
			}
			const parsed = parseSeedInput(seed);
			expect(parsed.seed).toBe(seed);
			expect(parsed.size).toBe(size);
		}
	});

	it("parses and normalizes seed inputs", () => {
		expect(parseSeedInput("  7-k9m2px  ")).toEqual({
			seed: "7-K9M2PX",
			size: 7,
			code: "K9M2PX",
		});
		expect(parseSeedInput("10-abc123")).toEqual({
			seed: "10-ABC123",
			size: 10,
			code: "ABC123",
		});
		expect(parseSeedInput("hello_1", 6)).toEqual({
			seed: "6-HELLO_1",
			size: 6,
			code: "HELLO_1",
		});
	});

	it("rejects empty or invalid seed inputs", () => {
		expect(() => parseSeedInput("")).toThrow();
		expect(() => parseSeedInput("   ")).toThrow();
		expect(() => parseSeedInput("4-ABC")).toThrow();
		expect(() => parseSeedInput("11-ABC")).toThrow();
		expect(() => parseSeedInput("7-BAD$SEED")).toThrow();
	});
});
