/** Model discovery: fetch the llama-swap listing and map entries to Pi models. */

import type { Model } from "@earendil-works/pi-ai";

import { DEFAULT_CONTEXT_WINDOW, DEFAULT_MAX_TOKENS, PROVIDER_ID } from "./defaults.js";
import { fetchJson, type FetchJsonOptions } from "./http.js";
import { resolveReasoning } from "./reasoning.js";
import type { LlamaSwapModelEntry, LlamaSwapModelsListResponse } from "./types.js";

type LlamaSwapChatModel = Model<"openai-completions">;

/** Options for the discovery fetch: transport options plus the peer filter. */
export interface FetchModelListOptions extends FetchJsonOptions {
	/** When true, exclude peer entries from the listing. Default false. */
	disablePeers?: boolean;
}

function ensureTrailingSlash(url: string): string {
	return url.endsWith("/") ? url : `${url}/`;
}

/**
 * Fetches model entries from the listing. Keeps type "model" entries always.
 * Keeps type "peer" entries only when disablePeers is false. Alias, selector,
 * profile, and entries with no type are excluded.
 * @param baseUrl - Provider base URL ending in /v1.
 * @param options - Auth, transport, and peer filter options.
 * @returns Model entries.
 */
export async function fetchModelList(
	baseUrl: string,
	options: FetchModelListOptions = {},
): Promise<LlamaSwapModelEntry[]> {
	const url = new URL("models", ensureTrailingSlash(baseUrl)).toString();
	const response = await fetchJson<LlamaSwapModelsListResponse>(url, options);
	const disablePeers = options.disablePeers === true;
	return (response.data ?? []).filter((entry) => {
		const type = entry.meta?.llamaswap?.type;
		if (type === "model") return true;
		if (type === "peer") return !disablePeers;
		return false;
	});
}

/** Coerces a value to a positive integer, or undefined. */
function positiveInt(value: unknown): number | undefined {
	return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

/**
 * Maps one listing entry to a Pi chat model.
 * @param entry - Model entry from the listing.
 * @param baseUrl - Endpoint serving the model; stamped on the catalog entry.
 * @param warn - Optional warning sink for malformed contracts.
 * @returns Pi chat model config.
 */
export function mapModelEntry(
	entry: LlamaSwapModelEntry,
	baseUrl: string,
	warn?: (message: string) => void,
): LlamaSwapChatModel {
	const contextWindow = entry.context_length ?? entry.context_window ?? DEFAULT_CONTEXT_WINDOW;
	const inputModalities = entry.architecture?.input_modalities ?? [];
	const input: ("text" | "image")[] = inputModalities.includes("image") ? ["text", "image"] : ["text"];
	const name = typeof entry.name === "string" && entry.name.trim().length > 0 ? entry.name.trim() : entry.id;

	const reasoning = resolveReasoning(entry);
	const reasoningFields: Pick<LlamaSwapChatModel, "reasoning" | "thinkingLevelMap" | "compat"> =
		reasoning.status === "configured"
			? { reasoning: true, thinkingLevelMap: reasoning.config.thinkingLevelMap, compat: reasoning.config.compat }
			: { reasoning: false };

	if (reasoning.status === "malformed-contract") {
		warn?.(`model ${entry.id}: ${reasoning.detail}; registering without reasoning support`);
	}

	return {
		id: entry.id,
		name,
		api: "openai-completions",
		provider: PROVIDER_ID,
		baseUrl,
		...reasoningFields,
		input,
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow,
		maxTokens:
			positiveInt(entry.meta?.llamaswap?.output_length) ??
			positiveInt(entry.output_length) ??
			positiveInt(entry.max_tokens) ??
			DEFAULT_MAX_TOKENS,
	};
}
