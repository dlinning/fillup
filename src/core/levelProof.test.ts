import { describe, expect, it } from "vitest";
import {
	appendLevelCompletion,
	createEmptyLevelChain,
	GENESIS_HASH,
	getCurrentLevelFromChain,
	LEVEL_PROOF_VERSION,
	MAX_PROOF_WINDOW,
	verifyLevelProofChain,
} from "./levelProof";

function buildChain(count: number) {
	let chain = createEmptyLevelChain();
	for (let level = 1; level <= count; level++) {
		chain = appendLevelCompletion(chain, {
			level,
			seed: `7-SEED${level}`,
			moves: 10 + level,
			mistakes: level % 3,
		});
	}
	return chain;
}

describe("level proof hash chain", () => {
	it("starts empty at level 1 and chains consecutive completions", () => {
		const empty = createEmptyLevelChain();
		expect(getCurrentLevelFromChain(empty)).toBe(1);

		const chain = buildChain(5);
		expect(chain.baseLevel).toBe(0);
		expect(chain.baseHash).toBe(GENESIS_HASH);
		expect(chain.entries).toHaveLength(5);
		expect(getCurrentLevelFromChain(verifyLevelProofChain(chain))).toBe(6);
	});

	it("ignores out-of-order or skipped level completions", () => {
		const chain = buildChain(2);
		const skipped = appendLevelCompletion(chain, {
			level: 5,
			seed: "7-SKIPPED",
			moves: 12,
			mistakes: 0,
		});
		expect(skipped).toEqual(chain);
		expect(getCurrentLevelFromChain(skipped)).toBe(3);
	});

	it("truncates to the last valid entry if a baseLevel=0 chain is tampered with", () => {
		const chain = buildChain(4);
		const tampered = {
			...chain,
			entries: chain.entries.map((e, idx) =>
				idx === 2 ? { ...e, m: e.m + 1 } : e
			),
		};

		const verified = verifyLevelProofChain(tampered);
		expect(verified.entries).toHaveLength(2);
		expect(getCurrentLevelFromChain(verified)).toBe(3);
	});

	it("keeps only the prior 50 levels in a rolling window", () => {
		const totalLevels = MAX_PROOF_WINDOW + 15; // 65
		const chain = buildChain(totalLevels);

		expect(chain.baseLevel).toBe(15);
		expect(chain.entries).toHaveLength(MAX_PROOF_WINDOW);
		expect(chain.entries[0]?.l).toBe(16);
		expect(chain.entries[chain.entries.length - 1]?.l).toBe(65);
		expect(getCurrentLevelFromChain(verifyLevelProofChain(chain))).toBe(66);
	});

	it("rejects windowed chains with fewer than 50 valid entries", () => {
		const full = buildChain(MAX_PROOF_WINDOW + 10);
		const shortened = {
			...full,
			entries: full.entries.slice(1), // 49 entries
		};
		const verified = verifyLevelProofChain(shortened);
		expect(verified).toEqual(createEmptyLevelChain());
		expect(getCurrentLevelFromChain(verified)).toBe(1);
	});

	it("rejects a forged level jump with a fake baseLevel", () => {
		const forged = {
			v: LEVEL_PROOF_VERSION,
			baseLevel: 99,
			baseHash: GENESIS_HASH,
			entries: [
				{
					l: 100,
					s: "7-FAKE",
					m: 1,
					k: 0,
					h: GENESIS_HASH,
				},
			],
		};
		const verified = verifyLevelProofChain(forged);
		expect(verified).toEqual(createEmptyLevelChain());
		expect(getCurrentLevelFromChain(verified)).toBe(1);
	});

	it("rejects tampering with perfectMoves inside a chain", () => {
		let chain = createEmptyLevelChain();
		chain = appendLevelCompletion(chain, {
			level: 1,
			seed: "7-SEED1",
			moves: 8,
			perfectMoves: 7,
			mistakes: 0,
		});
		const tampered = {
			...chain,
			entries: chain.entries.map((e) => ({ ...e, p: 8 })),
		};
		expect(verifyLevelProofChain(chain).entries[0]?.p).toBe(7);
		expect(verifyLevelProofChain(tampered).entries).toHaveLength(0);
	});

	it("rejects tampering anywhere inside a windowed chain", () => {
		const full = buildChain(MAX_PROOF_WINDOW + 5);
		const tampered = {
			...full,
			entries: full.entries.map((e, idx) =>
				idx === 10 ? { ...e, k: e.k + 1 } : e
			),
		};
		const verified = verifyLevelProofChain(tampered);
		expect(verified).toEqual(createEmptyLevelChain());
		expect(getCurrentLevelFromChain(verified)).toBe(1);
	});
});
