/**
 * ApiKeyAuth for the llama-swap provider. The /login flow stores the URL and
 * key; resolve() merges the stored credential then ambient environment, and
 * reports the provider unconfigured when no key exists anywhere. Stored and
 * resolved URLs are normalized to end in /v1.
 */

import type { ApiKeyAuth, ApiKeyCredential, AuthResult, ProviderAuthInteraction } from "@earendil-works/pi-ai";

import { normalizeBaseUrl } from "./connection.js";
import { DEFAULT_BASE_URL, ENV_API_KEY, ENV_URL, PROVIDER_NAME } from "./defaults.js";

/**
 * Builds the provider's API-key auth.
 * @returns ApiKeyAuth with a /login flow and credential-then-env resolution.
 */
export function createLlamaSwapAuth(): ApiKeyAuth {
	return {
		name: `${PROVIDER_NAME} API key`,
		async login(interaction: ProviderAuthInteraction): Promise<ApiKeyCredential> {
			const url = await interaction.prompt({
				type: "text",
				message: "llama-swap URL",
				placeholder: DEFAULT_BASE_URL,
			});
			const key = await interaction.prompt({
				type: "secret",
				message: "API key (enter a placeholder for servers without auth)",
			});
			return {
				type: "api_key",
				key: key.length > 0 ? key : undefined,
				env: url.length > 0 ? { [ENV_URL]: normalizeBaseUrl(url) } : undefined,
			};
		},
		async resolve({ ctx, credential }): Promise<AuthResult | undefined> {
			const apiKey = credential?.key ?? (await ctx.env(ENV_API_KEY)) ?? undefined;
			if (apiKey === undefined) return undefined;
			const baseUrl = credential?.env?.[ENV_URL] ?? (await ctx.env(ENV_URL)) ?? undefined;
			const auth: { apiKey: string; baseUrl?: string } = { apiKey };
			if (baseUrl !== undefined) auth.baseUrl = normalizeBaseUrl(baseUrl);
			return {
				auth,
				source: credential?.key === apiKey ? "stored API key" : ENV_API_KEY,
			};
		},
	};
}
