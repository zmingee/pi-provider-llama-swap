import assert from "node:assert/strict";
import test from "node:test";

import type { Model, RefreshModelsContext } from "@earendil-works/pi-ai";

import { DEFAULT_BASE_URL, ENV_URL, PROVIDER_ID, PROVIDER_NAME } from "../lib/defaults.js";
import { createLlamaSwapProvider } from "../lib/provider.js";

type LlamaSwapChatModel = Model<"openai-completions">;

function refreshContext(credential?: unknown, overrides: Partial<RefreshModelsContext> = {}): RefreshModelsContext {
	return {
		credential,
		stored: undefined,
		publish: async (publication: { update?: () => void }) => {
			publication.update?.();
			return true;
		},
		allowNetwork: true,
		signal: new AbortController().signal,
		...overrides,
	} as unknown as RefreshModelsContext;
}

const modelEntry = { id: "m1", context_length: 32768, meta: { llamaswap: { type: "model" } } };

function listingResponse(models: unknown[]): Response {
	return new Response(JSON.stringify({ object: "list", data: models }), {
		headers: { "content-type": "application/json" },
	});
}

function recordingFetch(
	onRequest: (url: string, init?: RequestInit) => void,
	models: unknown[] = [modelEntry],
): typeof fetch {
	return (async (url: string | URL | Request, init?: RequestInit) => {
		onRequest(String(url), init);
		return listingResponse(models);
	}) as unknown as typeof fetch;
}

function authHeader(init: RequestInit | undefined): string | undefined {
	return (init?.headers as Record<string, string> | undefined)?.authorization;
}

test("provider registers with canonical identity and apiKey auth", () => {
	const provider = createLlamaSwapProvider({ env: {} });
	assert.equal(provider.id, PROVIDER_ID);
	assert.equal(provider.name, PROVIDER_NAME);
	assert.equal(provider.baseUrl, DEFAULT_BASE_URL);
	assert.ok(provider.auth?.apiKey !== undefined);
	assert.equal(typeof provider.auth?.apiKey?.login, "function");
	assert.equal(typeof provider.auth?.apiKey?.resolve, "function");
	assert.deepEqual(provider.getModels(), []);
});

test("refresh publishes discovered models", async () => {
	const provider = createLlamaSwapProvider({
		env: {},
		fetchImpl: recordingFetch(() => {}),
	});
	await provider.refreshModels?.(refreshContext({ type: "api_key", key: "k", env: { [ENV_URL]: "http://fake:1/v1" } }));
	const models = provider.getModels();
	assert.equal(models.length, 1);
	assert.equal(models[0]?.id, "m1");
});

test("startup discovery failure yields an empty list and warns", async () => {
	const warnings: string[] = [];
	const failingFetch = (async () => {
		throw new Error("connect refused");
	}) as unknown as typeof fetch;
	const provider = createLlamaSwapProvider({
		fetchImpl: failingFetch,
		env: {},
		warn: (message) => warnings.push(message),
	});
	await provider.refreshModels?.(refreshContext({ type: "api_key", key: "k" }));
	assert.deepEqual(provider.getModels(), []);
	assert.equal(warnings.length, 1);
	assert.ok(warnings[0]?.includes("discovery failed"));
});

test("refresh failure keeps the last-known-good list", async () => {
	let fail = false;
	const fetchImpl = (async () => {
		if (fail) throw new Error("server gone");
		return listingResponse([modelEntry]);
	}) as unknown as typeof fetch;
	const provider = createLlamaSwapProvider({ fetchImpl, env: {} });
	await provider.refreshModels?.(refreshContext(undefined));
	assert.equal(provider.getModels().length, 1);
	fail = true;
	await provider.refreshModels?.(refreshContext(undefined));
	assert.equal(provider.getModels().length, 1);
	assert.equal(provider.getModels()[0]?.id, "m1");
});

test("registration exposes the factory-time baseline models", () => {
	const baseline: LlamaSwapChatModel[] = [
		{
			id: "baseline-model",
			name: "baseline-model",
			api: "openai-completions",
			provider: "llama-swap",
			baseUrl: "http://llama-swap.test/v1",
			input: ["text"],
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
			contextWindow: 128000,
			maxTokens: 16384,
			reasoning: false,
		},
	];
	const provider = createLlamaSwapProvider({ initialModels: baseline });
	assert.equal(provider.getModels().length, 1);
	assert.equal(provider.getModels()[0].id, "baseline-model");
});

test("refresh falls back to the startup connection key", async () => {
	const calls: Array<string | undefined> = [];
	const provider = createLlamaSwapProvider({
		baseUrl: "http://llama-swap.test/v1",
		apiKey: "conn-key",
		env: {},
		fetchImpl: recordingFetch((_url, init) => {
			calls.push(authHeader(init));
		}),
	});
	await provider.refreshModels?.(refreshContext(undefined));
	assert.equal(calls[0], "Bearer conn-key");
});

test("refresh uses context.baseUrl when no stored credential URL exists", async () => {
	const urls: string[] = [];
	const provider = createLlamaSwapProvider({
		baseUrl: "http://registered:1/v1",
		env: {},
		fetchImpl: recordingFetch((url) => {
			urls.push(url);
		}),
	});
	await provider.refreshModels?.(refreshContext(undefined, { baseUrl: "http://override:9/v1" }));
	assert.equal(urls[0], "http://override:9/v1/models");
});

test("stored credential URL wins over context.baseUrl", async () => {
	const urls: string[] = [];
	const provider = createLlamaSwapProvider({
		baseUrl: "http://registered:1/v1",
		env: {},
		fetchImpl: recordingFetch((url) => {
			urls.push(url);
		}),
	});
	await provider.refreshModels?.(
		refreshContext(
			{ type: "api_key", key: "k", env: { [ENV_URL]: "http://stored:2/v1" } },
			{ baseUrl: "http://override:9/v1" },
		),
	);
	assert.equal(urls[0], "http://stored:2/v1/models");
});

test("refresh normalizes context.baseUrl without /v1", async () => {
	const urls: string[] = [];
	const provider = createLlamaSwapProvider({
		baseUrl: "http://registered:1/v1",
		env: {},
		fetchImpl: recordingFetch((url) => {
			urls.push(url);
		}),
	});
	await provider.refreshModels?.(refreshContext(undefined, { baseUrl: "http://override:9" }));
	assert.equal(urls[0], "http://override:9/v1/models");
});

test("stored credential URL without /v1 is normalized", async () => {
	const urls: string[] = [];
	const provider = createLlamaSwapProvider({
		baseUrl: "http://registered:1/v1",
		env: {},
		fetchImpl: recordingFetch((url) => {
			urls.push(url);
		}),
	});
	await provider.refreshModels?.(refreshContext({ type: "api_key", key: "k", env: { [ENV_URL]: "http://stored:2" } }));
	assert.equal(urls[0], "http://stored:2/v1/models");
});
