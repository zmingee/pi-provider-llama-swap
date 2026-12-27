/**
 * Declarative reasoning mapping: llama-swap listing fields and per-model
 * contracts in, Pi thinking config out. No model-family code.
 */

import type { ChatTemplateKwargValue, OpenAICompletionsCompat, ThinkingLevelMap } from "@earendil-works/pi-ai";

import type { LlamaSwapModelEntry } from "./types.js";

// Mirrors MODEL_THINKING_LEVELS from pi-ai, which the package root does not
// export. Keep in sync with the pi-ai model schema.
const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

const CONTRACT_KEYS = new Set(["boolean", "extraKwargs", "extraLevels"]);

const THINKING_VARS = new Set(["thinking.enabled", "thinking.effort", "thinking.budget"]);

/** Declarative contract declared in meta.llamaswap.thinkingContract. */
export interface ThinkingContract {
	boolean?: { field: string };
	extraKwargs?: Record<string, ChatTemplateKwargValue>;
	extraLevels?: string[];
}

/** Reasoning settings for a model that supports thinking. */
export interface ReasoningModelConfig {
	reasoning: true;
	thinkingLevelMap: ThinkingLevelMap;
	compat: OpenAICompletionsCompat;
}

/** Outcome of resolving a model's reasoning settings. */
export type ReasoningResolution =
	| { status: "configured"; config: ReasoningModelConfig }
	| { status: "no-reasoning" }
	| { status: "malformed-contract"; detail: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isKwargValue(value: unknown): value is ChatTemplateKwargValue {
	if (typeof value === "string" || typeof value === "number" || typeof value === "boolean" || value === null) {
		return true;
	}
	if (!isRecord(value)) return false;
	return (
		typeof value.$var === "string" &&
		THINKING_VARS.has(value.$var) &&
		(value.omitWhenOff === undefined || typeof value.omitWhenOff === "boolean")
	);
}

/**
 * Parses the declarative reasoning contract from meta.llamaswap.thinkingContract.
 * @param entry - Listing entry.
 * @returns The contract when absent or valid, or an error detail when malformed.
 */
export function parseThinkingContract(entry: LlamaSwapModelEntry): { contract?: ThinkingContract; error?: string } {
	const raw = entry.meta?.llamaswap?.thinkingContract;
	if (raw === undefined) return {};
	if (!isRecord(raw)) return { error: "thinkingContract is not an object" };
	for (const key of Object.keys(raw)) {
		if (!CONTRACT_KEYS.has(key)) return { error: `unknown thinkingContract key: ${key}` };
	}

	const contract: ThinkingContract = {};

	if (raw.boolean !== undefined) {
		if (!isRecord(raw.boolean) || typeof raw.boolean.field !== "string" || raw.boolean.field.length === 0) {
			return { error: "thinkingContract.boolean requires a non-empty field string" };
		}
		contract.boolean = { field: raw.boolean.field };
	}

	if (raw.extraKwargs !== undefined) {
		if (!isRecord(raw.extraKwargs)) return { error: "thinkingContract.extraKwargs is not an object" };
		const extraKwargs: Record<string, ChatTemplateKwargValue> = {};
		for (const [key, value] of Object.entries(raw.extraKwargs)) {
			if (!isKwargValue(value)) {
				return { error: `thinkingContract.extraKwargs.${key} is not a valid chat_template_kwargs value` };
			}
			extraKwargs[key] = value;
		}
		contract.extraKwargs = extraKwargs;
	}

	if (raw.extraLevels !== undefined) {
		if (!Array.isArray(raw.extraLevels) || raw.extraLevels.some((level) => typeof level !== "string")) {
			return { error: "thinkingContract.extraLevels is not a string array" };
		}
		contract.extraLevels = [...raw.extraLevels];
	}

	return { contract };
}

/**
 * Extracts effort levels from native listing fields.
 * @param entry - Listing entry.
 * @returns Levels from meta.llamaswap.reasoning.efforts, falling back to top-level
 *   reasoning.supported_efforts, or undefined when neither reports levels.
 */
export function extractEffortLevels(entry: LlamaSwapModelEntry): string[] | undefined {
	const metaReasoning = entry.meta?.llamaswap?.reasoning;
	if (isRecord(metaReasoning) && Array.isArray(metaReasoning.efforts)) {
		const efforts = metaReasoning.efforts.filter(
			(level): level is string => typeof level === "string" && level.length > 0,
		);
		if (efforts.length > 0) return efforts;
	}

	const topReasoning = entry.reasoning;
	if (isRecord(topReasoning) && Array.isArray(topReasoning.supported_efforts)) {
		const efforts = topReasoning.supported_efforts.filter(
			(level): level is string => typeof level === "string" && level.length > 0,
		);
		if (efforts.length > 0) return efforts;
	}

	return undefined;
}

/**
 * Builds Pi reasoning settings for one listing entry.
 * @param entry - Listing entry.
 * @returns Configured, no-reasoning, or malformed-contract outcome.
 */
export function resolveReasoning(entry: LlamaSwapModelEntry): ReasoningResolution {
	const { contract, error } = parseThinkingContract(entry);
	if (error !== undefined) return { status: "malformed-contract", detail: error };

	// llama-swap marks mandatory when the upstream reports the model always
	// reasons. The off level then stays unavailable. A mandatory model without
	// effort levels gets no reasoning controls: fabricating levels risks a 400
	// from llama-server reasoning_effort validation.
	const mandatory = entry.reasoning?.mandatory === true;

	const offeredLevels = new Set<string>(extractEffortLevels(entry) ?? []);
	if (contract?.extraLevels !== undefined) {
		for (const level of contract.extraLevels) offeredLevels.add(level);
	}

	if (contract?.boolean !== undefined) {
		const thinkingLevelMap: ThinkingLevelMap = {
			minimal: null,
			low: null,
			medium: "medium",
			high: null,
			xhigh: null,
			max: null,
		};
		// Off stays unmapped so Pi offers it; $thinking.enabled resolves to false.
		if (mandatory) thinkingLevelMap.off = null;
		return {
			status: "configured",
			config: {
				reasoning: true,
				thinkingLevelMap,
				compat: {
					thinkingFormat: "chat-template",
					supportsReasoningEffort: false,
					chatTemplateKwargs: {
						[contract.boolean.field]: { $var: "thinking.enabled" },
						...contract.extraKwargs,
					},
				},
			},
		};
	}

	if (offeredLevels.size === 0) return { status: "no-reasoning" };

	const kwargs: Record<string, ChatTemplateKwargValue> | undefined =
		contract?.extraKwargs === undefined
			? undefined
			: { reasoning_effort: { $var: "thinking.effort", omitWhenOff: true }, ...contract.extraKwargs };

	return {
		status: "configured",
		config: {
			reasoning: true,
			thinkingLevelMap: Object.fromEntries(
				THINKING_LEVELS.map((level) => {
					if (mandatory && level === "off") return [level, null];
					return [level, offeredLevels.has(level) ? level : null];
				}),
			) as ThinkingLevelMap,
			compat:
				kwargs === undefined
					? { thinkingFormat: "openai", supportsReasoningEffort: true }
					: { thinkingFormat: "chat-template", supportsReasoningEffort: true, chatTemplateKwargs: kwargs },
		},
	};
}
