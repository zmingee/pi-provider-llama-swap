# Tasks

## 1. Scaffolding

- [x] 1.1 Create package.json (type: module, scripts check and test, peerDependency @earendil-works/pi-coding-agent) and tsconfig.json; verify npm install succeeds and npm run check passes on a placeholder index.ts
- [x] 1.2 Create the extension entry index.ts exporting an async factory; verify Pi loads the extension through the packages path without errors using pi --list-models

## 2. Provider configuration

- [x] 2.1 Implement lib/auth.ts: ApiKeyAuth login() prompts for URL and key and stores the credential; resolve() merges stored credential then ambient env (LLAMA_SWAP_URL, LLAMA_SWAP_API_KEY) per the credential-then-env pattern and returns undefined when no key exists; tests cover the merge pattern, the hide-until-key rule, and the stored URL and key path
- [x] 2.2 Implement lib/provider.ts with the native Provider form: createProvider with provider id llama-swap, display name, built-in default base URL http://127.0.0.1:8080/v1, openAICompletionsApi(), and the ApiKeyAuth from lib/auth.ts; tests cover the registration shape and the no-custom-config behavior

## 3. Model discovery

- [x] 3.1 Implement lib/http.ts shared JSON transport with timeout, auth header, and typed errors; tests cover success, 401 with hint, and unreachable server
- [x] 3.2 Implement lib/discovery.ts: fetch GET /v1/models, keep only entries with meta.llamaswap.type == "model", map context window, max tokens, and input modalities with defaults; tests cover alias exclusion, context mapping, image input, and missing context default
- [x] 3.3 Wire initial registration and refreshModels into the extension entry, with empty-provider-plus-warning on startup failure and last-known-good retention on refresh failure; tests cover both failure paths

## 4. Reasoning mapping

- [x] 4.1 Define and parse the declarative reasoning contract (boolean field, extra chat_template_kwargs); malformed or unknown contracts yield no reasoning plus a warning; tests cover a valid boolean contract, a valid kwargs contract, and malformed shapes
- [x] 4.2 Implement level extraction from meta.llamaswap.reasoning.efforts with top-level reasoning.supported_efforts fallback, and build the Pi thinkingLevelMap; tests cover native efforts, the fallback, and no reasoning information
- [x] 4.3 Implement the standard effort wire strategy and contract application: each level maps to itself as reasoning_effort, hidden levels stay out of the picker, the boolean contract sends the declared field as chat_template_kwargs, and extra kwargs merge into requests; tests cover level selection, hidden levels, boolean on and off, and the kwargs merge

## 5. Integration and documentation

- [x] 5.1 Run a live smoke test against the running llama-swap instance: the provider registers discovered models, a models.json providers.llama-swap entry composes above the extension (baseUrl and apiKey), the provider appears in /login, a /login run stores the URL and key and a request uses the stored URL, the canonical credential order holds, the Qwen4 entry exposes the served effort levels, and one completion request carries the selected reasoning_effort; verify with pi --list-models, /login, and real requests. Result: passed against the local llama-swap instance on 2026-12-24. Env credentials registered all 19 models; a models.json providers.llama-swap entry (baseUrl plus literal apiKey, no authHeader) composed for both discovery and requests; a stored auth.json credential in the /login format drove discovery and a completion with no env and no models.json; the hide-until-key rule kept the provider out of --list-models with no credentials; a capture server confirmed one completion carried reasoning_effort high for the selected level. The interactive /login prompt itself uses the standard Pi ApiKeyAuth login flow and was verified against the documented interaction types, not driven headlessly.
- [x] 5.2 Write README.md: install through the packages path, the models.json providers.llama-swap config with env interpolation and authHeader, the /login flow with URL and key prompts and the placeholder note for no-auth servers, the canonical credential order and hide-until-key behavior, ambient env fallback, migration from pi-llama-swap.json, contract schema, and guidance to declare capabilities.reasoning_efforts for restart-proof levels; verify every documented field matches the implementation. Result: written 2026-12-24. Documented fields verified against lib/defaults.ts, lib/auth.ts, lib/reasoning.ts, and the live smoke tests, including the models.json composition answers and the contract schema in lib/reasoning.ts.

## Workflow follow-up

- Operational migration after this change lands: update /etc/llama-swap/config.yaml (remove legacy metadata.reasoning blocks, add capabilities.reasoning_efforts, add the Qwen3.6 boolean contract) and point the settings.json packages entry at this repository. Tracked separately from this change.
