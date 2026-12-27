/** Shared constants for the llama-swap provider extension. */

/** Provider id registered with Pi. Keep stable so settings.json defaultProvider keeps working. */
export const PROVIDER_ID = "llama-swap";

/** Display name shown in Pi and the /login menu. */
export const PROVIDER_NAME = "llama-swap";

/** Built-in fallback base URL, matching llama-swap defaults. */
export const DEFAULT_BASE_URL = "http://127.0.0.1:8080/v1";

/** Ambient environment variable carrying the llama-swap URL. */
export const ENV_URL = "LLAMA_SWAP_URL";

/** Ambient environment variable carrying the llama-swap API key. */
export const ENV_API_KEY = "LLAMA_SWAP_API_KEY";

/** Default context window when the listing reports none. */
export const DEFAULT_CONTEXT_WINDOW = 128000;

/** Fallback max output tokens when the listing declares none. */
export const DEFAULT_MAX_TOKENS = 16384;
