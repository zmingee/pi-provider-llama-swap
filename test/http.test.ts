import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import test from "node:test";

import { fetchJson, LlamaSwapConnectionError, LlamaSwapHttpError } from "../lib/http.js";

async function withServer(
	handler: (req: IncomingMessage, res: ServerResponse) => void,
	run: (baseUrl: string) => Promise<void>,
): Promise<void> {
	const server = createServer(handler);
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port = typeof address === "object" && address !== null ? address.port : 0;
	try {
		await run(`http://127.0.0.1:${port}`);
	} finally {
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
}

test("fetchJson returns the parsed body and sends Bearer", async () => {
	let seenAuth: string | undefined;
	await withServer(
		(req, res) => {
			seenAuth = req.headers.authorization;
			res.setHeader("content-type", "application/json");
			res.end(JSON.stringify({ ok: true }));
		},
		async (baseUrl) => {
			const body = await fetchJson<{ ok: boolean }>(`${baseUrl}/models`, { apiKey: "k1" });
			assert.deepEqual(body, { ok: true });
			assert.equal(seenAuth, "Bearer k1");
		},
	);
});

test("fetchJson throws a typed 401 with a hint", async () => {
	await withServer(
		(_req, res) => {
			res.statusCode = 401;
			res.end(JSON.stringify({ error: "unauthorized" }));
		},
		async (baseUrl) => {
			await assert.rejects(fetchJson(`${baseUrl}/models`), (err: unknown) => {
				assert.ok(err instanceof LlamaSwapHttpError);
				assert.equal(err.status, 401);
				assert.ok(err.hint !== undefined && err.hint.includes("/login"));
				return true;
			});
		},
	);
});

test("fetchJson throws a connection error when the server is unreachable", async () => {
	const server = createServer(() => {});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port = typeof address === "object" && address !== null ? address.port : 0;
	await new Promise<void>((resolve) => server.close(() => resolve()));
	await assert.rejects(fetchJson(`http://127.0.0.1:${port}/models`), LlamaSwapConnectionError);
});

test("fetchJson times out a server that never responds", async () => {
	const server = createServer(() => {
		// Never respond; the client timeout fires.
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	const port = typeof address === "object" && address !== null ? address.port : 0;
	try {
		await assert.rejects(fetchJson(`http://127.0.0.1:${port}/models`, { timeoutMs: 50 }), (err: unknown) => {
			assert.ok(err instanceof LlamaSwapConnectionError);
			assert.ok(err.message.includes("timed out"));
			return true;
		});
	} finally {
		server.closeAllConnections();
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
});

test("fetchJson throws a typed error for a non-JSON body", async () => {
	await withServer(
		(_req, res) => {
			res.statusCode = 200;
			res.setHeader("content-type", "text/html");
			res.end("<html>not json</html>");
		},
		async (baseUrl) => {
			await assert.rejects(fetchJson(`${baseUrl}/models`), (err: unknown) => {
				assert.ok(err instanceof LlamaSwapHttpError);
				assert.ok(err.message.includes("invalid JSON"));
				return true;
			});
		},
	);
});
