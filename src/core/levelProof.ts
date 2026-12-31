import { GENERATOR_VERSION } from "./types";

export const LEVEL_PROOF_VERSION = 1;
export const MAX_PROOF_WINDOW = 50;
export const GENESIS_HASH = "00000000000000000000000000000000";

const PROOF_SALT = `fillup:level-chain:v${LEVEL_PROOF_VERSION}:g${GENERATOR_VERSION}`;

export interface LevelProofEntry {
	/** Completed level number */
	l: number;
	/** Puzzle seed for the completed level */
	s: string;
	/** Moves taken */
	m: number;
	/** Perfect move target for the completed level */
	p?: number;
	/** Mistakes made */
	k: number;
	/** Chained digest linking to the previous entry's hash */
	h: string;
}

export interface LevelProofChain {
	v: typeof LEVEL_PROOF_VERSION;
	baseLevel: number;
	baseHash: string;
	entries: LevelProofEntry[];
}

function hash128Hex(str: string): string {
	let h1 = 1779033703;
	let h2 = 3144134277;
	let h3 = 1013904242;
	let h4 = 2773480762;
	for (let i = 0; i < str.length; i++) {
		const k = str.charCodeAt(i);
		h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
		h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
		h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
		h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
	}
	h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
	h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
	h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
	h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
	h1 ^= h2 ^ h3 ^ h4;
	h2 ^= h1;
	h3 ^= h1;
	h4 ^= h1;
	return [h1, h2, h3, h4]
		.map((n) => (n >>> 0).toString(16).padStart(8, "0"))
		.join("");
}

function isHexHash(value: unknown): value is string {
	return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
}

function isNonNegativeInt(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export function createEmptyLevelChain(): LevelProofChain {
	return {
		v: LEVEL_PROOF_VERSION,
		baseLevel: 0,
		baseHash: GENESIS_HASH,
		entries: [],
	};
}

export function computeLevelProofHash(
	prevHash: string,
	level: number,
	seed: string,
	moves: number,
	mistakes: number,
	perfectMoves?: number
): string {
	const base = `${PROOF_SALT}|${prevHash}|${level}|${seed}|${moves}|${mistakes}`;
	const payload = perfectMoves === undefined ? base : `${base}|${perfectMoves}`;
	return hash128Hex(payload);
}

function isValidEntry(
	raw: unknown,
	expectedLevel: number,
	prevHash: string
): raw is LevelProofEntry {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return false;
	}
	const entry = raw as Partial<LevelProofEntry>;
	if (
		entry.l !== expectedLevel ||
		typeof entry.s !== "string" ||
		entry.s.length === 0 ||
		!isNonNegativeInt(entry.m) ||
		(entry.p !== undefined && !isNonNegativeInt(entry.p)) ||
		!isNonNegativeInt(entry.k) ||
		!isHexHash(entry.h)
	) {
		return false;
	}
	const expectedHash = computeLevelProofHash(
		prevHash,
		entry.l,
		entry.s,
		entry.m,
		entry.k,
		entry.p
	);
	return entry.h === expectedHash;
}

function trimToWindow(chain: LevelProofChain): LevelProofChain {
	let { baseLevel, baseHash } = chain;
	const entries = [...chain.entries];
	while (entries.length > MAX_PROOF_WINDOW) {
		const dropped = entries.shift()!;
		baseLevel = dropped.l;
		baseHash = dropped.h;
	}
	return {
		v: LEVEL_PROOF_VERSION,
		baseLevel,
		baseHash,
		entries,
	};
}

/**
 * Verifies a stored level proof chain.
 *
 * - If `baseLevel === 0`, entries must start at level 1 and remain consecutive.
 *   Any corrupt tail is truncated at the last valid entry.
 * - If `baseLevel > 0`, the chain must contain a full window of `MAX_PROOF_WINDOW`
 *   (50) consecutive valid entries so higher levels cannot be forged with fewer entries.
 */
export function verifyLevelProofChain(raw: unknown): LevelProofChain {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return createEmptyLevelChain();
	}
	const candidate = raw as Partial<LevelProofChain>;
	if (
		candidate.v !== LEVEL_PROOF_VERSION ||
		!isNonNegativeInt(candidate.baseLevel) ||
		!isHexHash(candidate.baseHash) ||
		!Array.isArray(candidate.entries)
	) {
		return createEmptyLevelChain();
	}

	const { baseLevel, baseHash } = candidate;
	if (baseLevel === 0 && baseHash !== GENESIS_HASH) {
		return createEmptyLevelChain();
	}
	if (baseLevel > 0 && candidate.entries.length < MAX_PROOF_WINDOW) {
		return createEmptyLevelChain();
	}

	let expectedLevel = baseLevel + 1;
	let prevHash = baseHash;
	const validEntries: LevelProofEntry[] = [];

	for (const entry of candidate.entries) {
		if (!isValidEntry(entry, expectedLevel, prevHash)) {
			if (baseLevel > 0) {
				return createEmptyLevelChain();
			}
			break;
		}
		validEntries.push({
			l: entry.l,
			s: entry.s,
			m: entry.m,
			...(entry.p !== undefined ? { p: entry.p } : {}),
			k: entry.k,
			h: entry.h,
		});
		prevHash = entry.h;
		expectedLevel++;
	}

	if (baseLevel > 0 && validEntries.length < MAX_PROOF_WINDOW) {
		return createEmptyLevelChain();
	}

	return trimToWindow({
		v: LEVEL_PROOF_VERSION,
		baseLevel,
		baseHash,
		entries: validEntries,
	});
}

export function getCurrentLevelFromChain(chain: LevelProofChain): number {
	if (chain.entries.length === 0) {
		return 1;
	}
	return chain.entries[chain.entries.length - 1]!.l + 1;
}

export function appendLevelCompletion(
	chain: LevelProofChain,
	completion: {
		level: number;
		seed: string;
		moves: number;
		perfectMoves?: number;
		mistakes: number;
	}
): LevelProofChain {
	const verified = verifyLevelProofChain(chain);
	const expectedLevel = getCurrentLevelFromChain(verified);
	if (completion.level !== expectedLevel) {
		return verified;
	}

	const prevHash =
		verified.entries.length === 0
			? verified.baseHash
			: verified.entries[verified.entries.length - 1]!.h;
	const moves = Math.max(0, Math.floor(completion.moves));
	const mistakes = Math.max(0, Math.floor(completion.mistakes));
	const perfectMoves =
		completion.perfectMoves === undefined
			? undefined
			: Math.max(0, Math.floor(completion.perfectMoves));
	const h = computeLevelProofHash(
		prevHash,
		completion.level,
		completion.seed,
		moves,
		mistakes,
		perfectMoves
	);

	return trimToWindow({
		v: LEVEL_PROOF_VERSION,
		baseLevel: verified.baseLevel,
		baseHash: verified.baseHash,
		entries: [
			...verified.entries,
			{
				l: completion.level,
				s: completion.seed,
				m: moves,
				...(perfectMoves !== undefined ? { p: perfectMoves } : {}),
				k: mistakes,
				h,
			},
		],
	});
}
