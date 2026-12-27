/** Shared types for the pi-provider-llama-swap extension. */

/** OpenAI-compatible model entry from llama-swap GET /v1/models (v284 shape). */
export interface LlamaSwapModelEntry {
	id: string;
	name?: string;
	context_length?: number;
	context_window?: number;
	output_length?: number;
	max_tokens?: number;
	architecture?: {
		input_modalities?: string[];
	};
	reasoning?: {
		mandatory?: boolean;
		supported_efforts?: string[];
	};
	meta?: {
		llamaswap?: Record<string, unknown>;
	};
	[key: string]: unknown;
}

/** OpenAI-compatible models list response. */
export interface LlamaSwapModelsListResponse {
	object?: string;
	data?: LlamaSwapModelEntry[];
}
