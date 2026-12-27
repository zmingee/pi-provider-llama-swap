/** Tests for the extension factory in index.ts. */

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import test from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { Provider } from "@earendil-works/pi-ai";

import llamaSwapExtension from "../index.js";

function makeAgentDir(authJson?: unknown, modelsJson?: unknown): string {
	const dir = mkdtempSync(join(tmpdir(), "llama-swap-ext-"));
	if (authJson !== undefined) writeFileSync(join(dir, "auth.json"), JSON.stringify(authJson));
	if (modelsJson !== undefined) writeFileSync(join(dir, "models.json"), JSON.stringify(modelsJson));
	return dir;
}

function fakePi(): { api: ExtensionAPI; registered: Provider<"openai-completions">[] } {
	const registered: Provider<"openai-completions">[] = [];
	const api = {
		registerProvider: (provider: Provider<"openai-completions">) => {
			registered.push(provider);
		},
	} as unknown as ExtensionAPI;
	return { api, registered };
}

function listingResponse(models: unknown[]): Response {
	return new Response(JSON.stringify({ object: "list", data: models }), {
		status: 200,
		headers: { "content-type": "application/json" },
	});
}

function recordingFetch(onRequest: (url: string, init?: RequestInit) => void, models: unknown[]): typeof fetch {
	return (async (url: string | URL | Request, init?: RequestInit) => {
		onRequest(String(url), init);
		return listingResponse(models);
	}) as unknown as typeof fetch;
}

function authHeader(init: RequestInit | undefined): string | undefined {
	return (init?.headers as Record<string, string> | undefined)?.authorization;
}

const modelEntry = { id: "m1", context_length: 32768, meta: { llamaswap: { type: "model" } } };

test("default export is the factory function", () => {
	assert.equal(typeof llamaSwapExtension, "function");
});

test("factory skips discovery and registers an empty provider without a key", async () => {
	const fetchCalls: unknown[] = [];
	const fetchImpl = (async (...args: unknown[]) => {
		fetchCalls.push(args);
		return listingResponse([modelEntry]);
	}) as unknown as typeof fetch;
	const { api, registered } = fakePi();
	await llamaSwapExtension(api, { fetchImpl, env: {}, agentDir: makeAgentDir() });
	assert.equal(fetchCalls.length, 0);
	assert.equal(registered.length, 1);
	assert.deepEqual(registered[0]?.getModels(), []);
});

test("factory discovers models with an env key and normalized URL", async () => {
	let seenUrl = "";
	let seenAuth: string | undefined;
	const { api, registered } = fakePi();
	await llamaSwapExtension(api, {
		fetchImpl: recordingFetch(
			(url, init) => {
				seenUrl = url;
				seenAuth = authHeader(init);
			},
			[modelEntry, { id: "alias-a", meta: { llamaswap: { type: "alias" } } }],
		),
		env: { LLAMA_SWAP_API_KEY: "env-key", LLAMA_SWAP_URL: "http://host:12434" },
		agentDir: makeAgentDir(),
	});
	assert.equal(seenUrl, "http://host:12434/v1/models");
	assert.equal(seenAuth, "Bearer env-key");
	const models = registered[0]?.getModels() ?? [];
	assert.equal(models.length, 1);
	assert.equal(models[0]?.id, "m1");
});

test("factory discovers models from a models.json entry", async () => {
	let seenUrl = "";
	const { api, registered } = fakePi();
	await llamaSwapExtension(api, {
		fetchImpl: recordingFetch(
			(url) => {
				seenUrl = url;
			},
			[modelEntry],
		),
		env: {},
		agentDir: makeAgentDir(undefined, {
			providers: { "llama-swap": { baseUrl: "http://models:2/v1", apiKey: "models-key" } },
		}),
	});
	assert.equal(seenUrl, "http://models:2/v1/models");
	assert.equal(registered[0]?.getModels().length, 1);
});

test("factory warns and registers empty when discovery fails", async () => {
	const warnings: string[] = [];
	const failingFetch = (async () => {
		throw new Error("connect refused");
	}) as unknown as typeof fetch;
	const { api, registered } = fakePi();
	await llamaSwapExtension(api, {
		fetchImpl: failingFetch,
		env: { LLAMA_SWAP_API_KEY: "k" },
		agentDir: makeAgentDir(),
		warn: (message) => warnings.push(message),
	});
	assert.equal(warnings.length, 1);
	assert.ok(warnings[0]?.includes("startup discovery failed"));
	assert.deepEqual(registered[0]?.getModels(), []);
});

test("factory uses the stored auth.json credential", async () => {
	let seenUrl = "";
	let seenAuth: string | undefined;
	const { api, registered } = fakePi();
	await llamaSwapExtension(api, {
		fetchImpl: recordingFetch(
			(url, init) => {
				seenUrl = url;
				seenAuth = authHeader(init);
			},
			[modelEntry],
		),
		env: {},
		agentDir: makeAgentDir({
			"llama-swap": { type: "api_key", key: "stored-key", env: { LLAMA_SWAP_URL: "http://stored:2/v1" } },
		}),
	});
	assert.equal(seenUrl, "http://stored:2/v1/models");
	assert.equal(seenAuth, "Bearer stored-key");
	assert.equal(registered[0]?.getModels().length, 1);
});
