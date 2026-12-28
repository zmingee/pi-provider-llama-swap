/** Tests for startup connection resolution. */

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import test from "node:test";
import assert from "node:assert/strict";

import { normalizeBaseUrl, resolveConnection, resolveModelsJsonApiKey } from "../lib/connection.js";

function makeAgentDir(authJson?: unknown, modelsJson?: unknown): string {
	const dir = mkdtempSync(join(tmpdir(), "llama-swap-conn-"));
	if (authJson !== undefined) writeFileSync(join(dir, "auth.json"), JSON.stringify(authJson));
	if (modelsJson !== undefined) writeFileSync(join(dir, "models.json"), JSON.stringify(modelsJson));
	return dir;
}

test("stored auth.json key wins over models.json and env", () => {
	const dir = makeAgentDir(
		{ "llama-swap": { type: "api_key", key: "stored-key" } },
		{ providers: { "llama-swap": { apiKey: "models-key" } } },
	);
	const connection = resolveConnection({ LLAMA_SWAP_API_KEY: "env-key" }, dir);
	assert.equal(connection.apiKey, "stored-key");
});

test("models.json key with env interpolation is used when no stored credential", () => {
	const dir = makeAgentDir(undefined, { providers: { "llama-swap": { apiKey: "$MY_KEY" } } });
	const connection = resolveConnection({ MY_KEY: "interp-key" }, dir);
	assert.equal(connection.apiKey, "interp-key");
});

test("models.json command values are skipped for discovery", () => {
	const dir = makeAgentDir(undefined, { providers: { "llama-swap": { apiKey: "!echo secret" } } });
	const connection = resolveConnection({ LLAMA_SWAP_API_KEY: "env-key" }, dir);
	assert.equal(connection.apiKey, "env-key");
});

test("env key is the last resort", () => {
	const dir = makeAgentDir();
	const connection = resolveConnection({ LLAMA_SWAP_API_KEY: "env-key" }, dir);
	assert.equal(connection.apiKey, "env-key");
});

test("no key anywhere yields undefined", () => {
	const dir = makeAgentDir();
	const connection = resolveConnection({}, dir);
	assert.equal(connection.apiKey, undefined);
});

test("baseUrl order: stored, models.json, env, default", () => {
	const stored = makeAgentDir({
		"llama-swap": { type: "api_key", key: "k", env: { LLAMA_SWAP_URL: "http://stored:1/v1" } },
	});
	assert.equal(resolveConnection({}, stored).baseUrl, "http://stored:1/v1");

	const models = makeAgentDir(undefined, { providers: { "llama-swap": { baseUrl: "http://models:2/v1" } } });
	assert.equal(resolveConnection({}, models).baseUrl, "http://models:2/v1");

	const empty = makeAgentDir();
	assert.equal(resolveConnection({ LLAMA_SWAP_URL: "http://env:3/v1" }, empty).baseUrl, "http://env:3/v1");
	assert.equal(resolveConnection({}, empty).baseUrl, "http://127.0.0.1:8080/v1");
});

test("baseUrl without /v1 is normalized", () => {
	const dir = makeAgentDir(undefined, { providers: { "llama-swap": { baseUrl: "http://host:12434" } } });
	assert.equal(resolveConnection({}, dir).baseUrl, "http://host:12434/v1");
});

test("malformed config files are ignored", () => {
	const dir = mkdtempSync(join(tmpdir(), "llama-swap-conn-"));
	writeFileSync(join(dir, "auth.json"), "{not json");
	writeFileSync(join(dir, "models.json"), "[]");
	const connection = resolveConnection({ LLAMA_SWAP_API_KEY: "env-key" }, dir);
	assert.equal(connection.apiKey, "env-key");
	assert.equal(connection.baseUrl, "http://127.0.0.1:8080/v1");
});

test("resolveModelsJsonApiKey handles literal, env, and command values", () => {
	assert.equal(resolveModelsJsonApiKey("plain", {}), "plain");
	assert.equal(resolveModelsJsonApiKey("$X", { X: "val" }), "val");
	assert.equal(resolveModelsJsonApiKey("$" + "{X}", { X: "val" }), "val");
	assert.equal(resolveModelsJsonApiKey("$MISSING", {}), undefined);
	assert.equal(resolveModelsJsonApiKey("!cmd", {}), undefined);
	assert.equal(resolveModelsJsonApiKey(undefined, {}), undefined);
});

test("disablePeers is false by default and true when set in models.json", () => {
	const plain = makeAgentDir(undefined, { providers: { "llama-swap": { apiKey: "k" } } });
	assert.equal(resolveConnection({}, plain).disablePeers, false);

	const disabled = makeAgentDir(undefined, { providers: { "llama-swap": { disablePeers: true } } });
	assert.equal(resolveConnection({}, disabled).disablePeers, true);
});

test("normalizeBaseUrl falls back for invalid URLs", () => {
	assert.equal(normalizeBaseUrl("not a url"), "http://127.0.0.1:8080/v1");
});
