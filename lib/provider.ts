/** Native provider registration with discovery-backed model refresh. */

import { createProvider, openAICompletionsApi } from "@earendil-works/pi-ai/compat";
import type { Model, Provider } from "@earendil-works/pi-ai";

import { createLlamaSwapAuth } from "./auth.js";
import { normalizeBaseUrl } from "./connection.js";
import { DEFAULT_BASE_URL, ENV_API_KEY, ENV_URL, PROVIDER_ID, PROVIDER_NAME } from "./defaults.js";
import { fetchModelList, mapModelEntry } from "./discovery.js";
import { errorMessage } from "./http.js";

type LlamaSwapChatModel = Model<"openai-completions">;

export interface ProviderDependencies {
	/** Base URL for registration and discovery fallback. Defaults to the built-in URL. */
	baseUrl?: string;
	/** Startup connection key used when the refresh credential carries none. */
	apiKey?: string;
	/** When true, the discovery fetch excludes peer entries. Default false. */
	disablePeers?: boolean;
	/** Models discovered at factory time; the registration baseline. */
	initialModels?: LlamaSwapChatModel[];
	/** Injectable fetch for tests. */
	fetchImpl?: typeof fetch;
	/** Warning sink. Defaults to console.warn with the extension prefix. */
	warn?: (message: string) => void;
	/** Ambient environment. Defaults to process.env. */
	env?: Record<string, string | undefined>;
}

/**
 * Builds the llama-swap provider. Discovery failure never breaks the provider:
 * startup failure yields the baseline list, refresh failure keeps the last list.
 * @param dependencies - Test seams and startup connection values.
 * @returns Native Pi provider.
 */
export function createLlamaSwapProvider(dependencies: ProviderDependencies = {}): Provider<"openai-completions"> {
	const warn = dependencies.warn ?? ((message: string) => console.warn(`[llama-swap] ${message}`));
	const env = dependencies.env ?? process.env;
	const baseUrl = dependencies.baseUrl ?? DEFAULT_BASE_URL;
	let lastKnownGood: LlamaSwapChatModel[] = dependencies.initialModels ?? [];

	return createProvider<"openai-completions">({
		id: PROVIDER_ID,
		name: PROVIDER_NAME,
		baseUrl,
		auth: { apiKey: createLlamaSwapAuth() },
		models: dependencies.initialModels ?? [],
		api: openAICompletionsApi(),
		fetchModels: async (context) => {
			const credential = context.credential;
			const storedKey = credential?.type === "api_key" ? credential.key : undefined;
			const storedUrl = credential?.type === "api_key" ? credential.env?.[ENV_URL] : undefined;
			// RefreshModelsContext carries no models.json apiKey, so the startup
			// connection key is the fallback for refresh fetches.
			const apiKey = storedKey ?? dependencies.apiKey ?? env[ENV_API_KEY];
			// Mirror the request URL precedence: the stored credential URL wins,
			// then the effective provider baseUrl (Pi applies models.json
			// overrides before refresh), then the registration baseUrl. Normalize
			// so discovery and the model stamps always end in /v1.
			const discoveryUrl = normalizeBaseUrl(storedUrl || context.baseUrl || baseUrl);
			try {
				const entries = await fetchModelList(discoveryUrl, {
					apiKey,
					fetchImpl: dependencies.fetchImpl,
					disablePeers: dependencies.disablePeers,
				});
				const models = entries.map((entry) => mapModelEntry(entry, discoveryUrl, warn));
				lastKnownGood = models;
				return models;
			} catch (err) {
				warn(`model discovery failed: ${errorMessage(err)}; keeping the previous model list`);
				return lastKnownGood;
			}
		},
	});
}
