import assert from "node:assert/strict";
import test from "node:test";

import type { ApiKeyCredential, AuthContext, ProviderAuthInteraction } from "@earendil-works/pi-ai";

import { createLlamaSwapAuth } from "../lib/auth.js";
import { ENV_API_KEY, ENV_URL } from "../lib/defaults.js";

function fakeInteraction(prompts: string[]): ProviderAuthInteraction {
	const queue = [...prompts];
	return {
		signal: new AbortController().signal,
		async prompt() {
			const next = queue.shift();
			if (next === undefined) throw new Error("no prompt queued");
			return next;
		},
		notify() {},
	};
}

function fakeEnv(values: Record<string, string>): AuthContext {
	return {
		async env(name) {
			return values[name];
		},
		async fileExists() {
			return false;
		},
	};
}

const signal = new AbortController().signal;

test("login stores the key and URL in the credential", async () => {
	const auth = createLlamaSwapAuth();
	const credential = await auth.login!(fakeInteraction(["http://host:12434/v1", "secret-key"]));
	assert.equal(credential.type, "api_key");
	assert.equal(credential.key, "secret-key");
	assert.equal(credential.env?.[ENV_URL], "http://host:12434/v1");
});

test("login with a blank key stores no key", async () => {
	const auth = createLlamaSwapAuth();
	const credential = await auth.login!(fakeInteraction(["http://host:12434/v1", ""]));
	assert.equal(credential.key, undefined);
	assert.equal(credential.env?.[ENV_URL], "http://host:12434/v1");
});

test("resolve prefers the stored credential over env", async () => {
	const auth = createLlamaSwapAuth();
	const credential: ApiKeyCredential = { type: "api_key", key: "stored", env: { [ENV_URL]: "http://stored:1/v1" } };
	const result = await auth.resolve!({
		ctx: fakeEnv({ [ENV_API_KEY]: "env-key", [ENV_URL]: "http://env:1/v1" }),
		credential,
		signal,
	});
	assert.deepEqual(result?.auth, { apiKey: "stored", baseUrl: "http://stored:1/v1" });
	assert.equal(result?.source, "stored API key");
});

test("resolve falls back to ambient env", async () => {
	const auth = createLlamaSwapAuth();
	const result = await auth.resolve!({
		ctx: fakeEnv({ [ENV_API_KEY]: "env-key", [ENV_URL]: "http://env:1/v1" }),
		signal,
	});
	assert.deepEqual(result?.auth, { apiKey: "env-key", baseUrl: "http://env:1/v1" });
	assert.equal(result?.source, ENV_API_KEY);
});

test("resolve returns undefined when no key exists anywhere", async () => {
	const auth = createLlamaSwapAuth();
	const result = await auth.resolve!({ ctx: fakeEnv({}), signal });
	assert.equal(result, undefined);
});

test("resolve omits baseUrl when no URL source exists", async () => {
	const auth = createLlamaSwapAuth();
	const result = await auth.resolve!({ ctx: fakeEnv({ [ENV_API_KEY]: "k" }), signal });
	assert.deepEqual(result?.auth, { apiKey: "k" });
});

test("login normalizes a URL without /v1", async () => {
	const auth = createLlamaSwapAuth();
	const credential = await auth.login!(fakeInteraction(["http://host:12434", "secret-key"]));
	assert.equal(credential.env?.[ENV_URL], "http://host:12434/v1");
});

test("resolve normalizes a stored URL without /v1", async () => {
	const auth = createLlamaSwapAuth();
	const credential: ApiKeyCredential = { type: "api_key", key: "stored", env: { [ENV_URL]: "http://stored:1" } };
	const result = await auth.resolve!({ ctx: fakeEnv({}), credential, signal });
	assert.equal(result?.auth.baseUrl, "http://stored:1/v1");
});

test("resolve normalizes an ambient env URL without /v1", async () => {
	const auth = createLlamaSwapAuth();
	const result = await auth.resolve!({ ctx: fakeEnv({ [ENV_API_KEY]: "k", [ENV_URL]: "http://env:1" }), signal });
	assert.equal(result?.auth.baseUrl, "http://env:1/v1");
});
