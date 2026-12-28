/**
 * Pi extension entry: llama-swap provider with dynamic model discovery.
 *
 * Usage: pi -e /path/to/pi-provider-llama-swap, or via the packages path.
 */

import type { Model } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import { resolveConnection } from "./lib/connection.js";
import { fetchModelList, mapModelEntry } from "./lib/discovery.js";
import { errorMessage } from "./lib/http.js";
import { createLlamaSwapProvider } from "./lib/provider.js";

/** Test seams for the extension factory. */
export interface LlamaSwapExtensionDependencies {
	/** Injectable fetch for the startup discovery fetch. */
	fetchImpl?: typeof fetch;
	/** Ambient environment. Defaults to process.env. */
	env?: NodeJS.ProcessEnv;
	/** Pi agent directory. Defaults to getAgentDir(). */
	agentDir?: string;
	/** Warning sink. Defaults to console.warn with the extension prefix. */
	warn?: (message: string) => void;
}

/**
 * Pi extension factory. Discovers models before startup so they are
 * available to normal startup and to pi --list-models.
 * @param pi - Extension API instance.
 * @param dependencies - Test seams and startup connection overrides.
 */
export async function llamaSwapExtension(
	pi: ExtensionAPI,
	dependencies: LlamaSwapExtensionDependencies = {},
): Promise<void> {
	const warn = dependencies.warn ?? ((message: string) => console.warn(`[llama-swap] ${message}`));
	const connection = resolveConnection(dependencies.env, dependencies.agentDir);
	let initialModels: Model<"openai-completions">[] = [];

	if (connection.apiKey !== undefined) {
		try {
			const entries = await fetchModelList(connection.baseUrl, {
				apiKey: connection.apiKey,
				fetchImpl: dependencies.fetchImpl,
				disablePeers: connection.disablePeers,
			});
			initialModels = entries.map((entry) => mapModelEntry(entry, connection.baseUrl, warn));
		} catch (err) {
			warn(`startup discovery failed: ${errorMessage(err)}`);
		}
	}

	pi.registerProvider(
		createLlamaSwapProvider({
			baseUrl: connection.baseUrl,
			apiKey: connection.apiKey,
			disablePeers: connection.disablePeers,
			initialModels,
		}),
	);
}

export default llamaSwapExtension;
