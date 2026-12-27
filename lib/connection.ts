/**
 * Startup connection resolution for the discovery fetch.
 *
 * The extension factory cannot reach Pi's auth chain, so it resolves the
 * connection from the canonical sources itself, mirroring the canonical
 * credential order: stored auth.json credential, then models.json, then
 * ambient environment. Request authentication stays in Pi's hands; this
 * resolution only feeds the initial discovery fetch and the provider
 * registration defaults.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { getAgentDir } from "@earendil-works/pi-coding-agent";

import { DEFAULT_BASE_URL, ENV_API_KEY, ENV_URL, PROVIDER_ID } from "./defaults.js";

export interface StartupConnection {
	apiKey?: string;
	baseUrl: string;
	/** Peer filter resolved from models.json. True hides peer entries. */
	disablePeers: boolean;
}

interface AuthFileEntry {
	type?: string;
	key?: string;
	env?: Record<string, string>;
}

interface ModelsJsonProvider {
	baseUrl?: string;
	apiKey?: string;
	/** Set true to hide peer models from discovery. Default false. */
	disablePeers?: boolean;
}

function readJsonFile(path: string): unknown {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return undefined;
	}
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

/**
 * Resolves a models.json apiKey value: literal or an environment variable
 * reference ($NAME or brace form). Command values are skipped here; Pi
 * still resolves them for requests.
 */
export function resolveModelsJsonApiKey(value: string | undefined, env: NodeJS.ProcessEnv): string | undefined {
	if (!isNonEmptyString(value)) return undefined;
	if (value.startsWith("!")) return undefined;
	if (value.startsWith("$")) {
		const name = value.slice(1).replace(/[{}]/g, "");
		const resolved = env[name];
		return isNonEmptyString(resolved) ? resolved : undefined;
	}
	return value;
}

/**
 * Normalizes a base URL so the API path ends in /v1, matching the
 * OpenAI-compatible layout llama-swap serves.
 */
export function normalizeBaseUrl(url: string): string {
	try {
		const parsed = new URL(url);
		let pathname = parsed.pathname;
		while (pathname.length > 0 && pathname.endsWith("/")) {
			pathname = pathname.slice(0, -1);
		}
		if (!pathname.endsWith("/v1")) pathname += "/v1";
		parsed.pathname = pathname;
		return parsed.toString();
	} catch {
		return DEFAULT_BASE_URL;
	}
}

/**
 * Resolves the connection used for the startup discovery fetch and the
 * provider registration defaults.
 * @param env - Ambient environment. Defaults to process.env.
 * @param agentDir - Pi agent directory. Defaults to getAgentDir().
 * @returns API key when one exists in any source, the best-known base URL,
 * and the disablePeers flag.
 */
export function resolveConnection(
	env: NodeJS.ProcessEnv = process.env,
	agentDir: string = getAgentDir(),
): StartupConnection {
	const auth = readJsonFile(join(agentDir, "auth.json")) as Record<string, AuthFileEntry> | undefined;
	const stored = auth?.[PROVIDER_ID];
	const storedKey = stored?.type === "api_key" ? stored.key : undefined;
	const storedUrl = stored?.type === "api_key" ? stored.env?.[ENV_URL] : undefined;

	const modelsJson = readJsonFile(join(agentDir, "models.json")) as
		{ providers?: Record<string, ModelsJsonProvider> } | undefined;
	const providerConfig = modelsJson?.providers?.[PROVIDER_ID];
	const modelsKey = resolveModelsJsonApiKey(providerConfig?.apiKey, env);
	const modelsUrl = isNonEmptyString(providerConfig?.baseUrl) ? providerConfig.baseUrl : undefined;
	const disablePeers = providerConfig?.disablePeers === true;

	const envKey = isNonEmptyString(env[ENV_API_KEY]) ? env[ENV_API_KEY] : undefined;
	const envUrl = isNonEmptyString(env[ENV_URL]) ? env[ENV_URL] : undefined;

	const apiKey = isNonEmptyString(storedKey) ? storedKey : (modelsKey ?? envKey);
	const baseUrlSource = isNonEmptyString(storedUrl) ? storedUrl : (modelsUrl ?? envUrl ?? DEFAULT_BASE_URL);

	return { apiKey, baseUrl: normalizeBaseUrl(baseUrlSource), disablePeers };
}
