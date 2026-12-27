import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_CONTEXT_WINDOW, DEFAULT_MAX_TOKENS } from "../lib/defaults.js";
import { fetchModelList, mapModelEntry } from "../lib/discovery.js";

function fakeFetch(payload: unknown): typeof fetch {
	return (async () =>
		new Response(JSON.stringify(payload), {
			status: 200,
			headers: { "content-type": "application/json" },
		})) as unknown as typeof fetch;
}

test("fetchModelList keeps model entries and peer entries by default", async () => {
	const fetchImpl = fakeFetch({
		object: "list",
		data: [
			{ id: "model-a", meta: { llamaswap: { type: "model" } } },
			{ id: "alias-a", meta: { llamaswap: { type: "alias" } } },
			{ id: "peer-b", meta: { llamaswap: { type: "peer" } } },
			{ id: "plain" },
		],
	});
	const entries = await fetchModelList("http://x:1/v1", { fetchImpl });
	assert.deepEqual(
		entries.map((entry) => entry.id),
		["model-a", "peer-b"],
	);
});

test("fetchModelList excludes peer entries when disablePeers is set", async () => {
	const fetchImpl = fakeFetch({
		object: "list",
		data: [
			{ id: "model-a", meta: { llamaswap: { type: "model" } } },
			{ id: "alias-a", meta: { llamaswap: { type: "alias" } } },
			{ id: "peer-b", meta: { llamaswap: { type: "peer" } } },
			{ id: "plain" },
		],
	});
	const entries = await fetchModelList("http://x:1/v1", { fetchImpl, disablePeers: true });
	assert.deepEqual(
		entries.map((entry) => entry.id),
		["model-a"],
	);
});

test("fetchModelList builds the models URL from the base", async () => {
	let seenUrl = "";
	const fetchImpl = (async (url: string | URL | Request) => {
		seenUrl = String(url);
		return new Response(JSON.stringify({ data: [] }), { headers: { "content-type": "application/json" } });
	}) as unknown as typeof fetch;
	await fetchModelList("http://x:1/v1", { fetchImpl });
	assert.equal(seenUrl, "http://x:1/v1/models");
});

test("mapModelEntry maps context length and image input", () => {
	const model = mapModelEntry(
		{ id: "m1", context_length: 262144, architecture: { input_modalities: ["text", "image"] } },
		"http://x:1/v1",
	);
	assert.equal(model.contextWindow, 262144);
	assert.deepEqual(model.input, ["text", "image"]);
	assert.equal(model.provider, "llama-swap");
	assert.equal(model.baseUrl, "http://x:1/v1");
});

test("mapModelEntry falls back to context_window then the default", () => {
	const fromWindow = mapModelEntry({ id: "m2", context_window: 65536 }, "http://x:1/v1");
	assert.equal(fromWindow.contextWindow, 65536);
	const missing = mapModelEntry({ id: "m3" }, "http://x:1/v1");
	assert.equal(missing.contextWindow, DEFAULT_CONTEXT_WINDOW);
	assert.deepEqual(missing.input, ["text"]);
});

test("mapModelEntry uses the name when present and the id otherwise", () => {
	const named = mapModelEntry({ id: "m4", name: "  Pretty Name  " }, "http://x:1/v1");
	assert.equal(named.name, "Pretty Name");
	const unnamed = mapModelEntry({ id: "m5" }, "http://x:1/v1");
	assert.equal(unnamed.name, "m5");
});

test("mapModelEntry warns on a malformed contract and drops reasoning", () => {
	const warnings: string[] = [];
	const model = mapModelEntry(
		{ id: "m6", meta: { llamaswap: { type: "model", thinkingContract: { mode: "magic" } } } },
		"http://x:1/v1",
		(message) => warnings.push(message),
	);
	assert.equal(model.reasoning, false);
	assert.equal(warnings.length, 1);
	assert.ok(warnings[0]?.includes("m6"));
});

test("mapModelEntry reads max output tokens from the listing", () => {
	const fromLlamaSwap = mapModelEntry(
		{ id: "mt1", meta: { llamaswap: { type: "model", output_length: 131072 } } },
		"http://x:1/v1",
	);
	assert.equal(fromLlamaSwap.maxTokens, 131072);
	const fromTopLevel = mapModelEntry({ id: "mt2", output_length: 32768 }, "http://x:1/v1");
	assert.equal(fromTopLevel.maxTokens, 32768);
	const fromMaxTokens = mapModelEntry({ id: "mt3", max_tokens: 8192 }, "http://x:1/v1");
	assert.equal(fromMaxTokens.maxTokens, 8192);
	const missing = mapModelEntry({ id: "mt4" }, "http://x:1/v1");
	assert.equal(missing.maxTokens, DEFAULT_MAX_TOKENS);
});

test("mapModelEntry prefers the llamaswap output_length over top-level fields", () => {
	const model = mapModelEntry(
		{
			id: "mt5",
			output_length: 32768,
			max_tokens: 8192,
			meta: { llamaswap: { type: "model", output_length: 131072 } },
		},
		"http://x:1/v1",
	);
	assert.equal(model.maxTokens, 131072);
});
