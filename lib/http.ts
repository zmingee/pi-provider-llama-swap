/** Shared JSON transport for llama-swap with typed errors. */

/** Error message for any thrown value. */
export function errorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

/** HTTP error carrying the status code and an optional actionable hint. */
export class LlamaSwapHttpError extends Error {
	readonly status: number;
	readonly hint?: string;

	constructor(status: number, message: string, hint?: string) {
		super(message);
		this.name = "LlamaSwapHttpError";
		this.status = status;
		this.hint = hint;
	}
}

/** Connection or timeout error. */
export class LlamaSwapConnectionError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "LlamaSwapConnectionError";
	}
}

export interface FetchJsonOptions {
	apiKey?: string;
	timeoutMs?: number;
	fetchImpl?: typeof fetch;
	signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * Fetches a JSON resource with a Bearer header when a key is set.
 * @param url - Absolute URL.
 * @param options - Auth, timeout, and injectable fetch.
 * @returns Parsed JSON body.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	const timeoutSignal = AbortSignal.timeout(timeoutMs);
	const signal = options.signal === undefined ? timeoutSignal : AbortSignal.any([options.signal, timeoutSignal]);

	const headers: Record<string, string> = { accept: "application/json" };
	if (options.apiKey !== undefined && options.apiKey.length > 0) {
		headers.authorization = `Bearer ${options.apiKey}`;
	}

	let response: Response;
	try {
		response = await fetchImpl(url, { headers, signal });
	} catch (err) {
		if (!options.signal?.aborted && timeoutSignal.aborted) {
			throw new LlamaSwapConnectionError(`request to ${url} timed out after ${timeoutMs}ms`);
		}
		throw new LlamaSwapConnectionError(`cannot reach ${url}: ${errorMessage(err)}`);
	}

	if (!response.ok) {
		const hint =
			response.status === 401
				? "llama-swap rejected the API key; set one with /login or models.json providers.llama-swap"
				: undefined;
		throw new LlamaSwapHttpError(response.status, `llama-swap returned HTTP ${response.status} for ${url}`, hint);
	}

	let body: string;
	try {
		body = await response.text();
	} catch (err) {
		if (!options.signal?.aborted && timeoutSignal.aborted) {
			throw new LlamaSwapConnectionError(`request to ${url} timed out after ${timeoutMs}ms`);
		}
		throw new LlamaSwapConnectionError(`cannot reach ${url}: ${errorMessage(err)}`);
	}

	try {
		return JSON.parse(body) as T;
	} catch (err) {
		throw new LlamaSwapHttpError(response.status, `llama-swap returned invalid JSON for ${url}: ${errorMessage(err)}`);
	}
}
