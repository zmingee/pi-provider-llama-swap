# Design

## Context

See proposal.md - Why. Constraints that shape the approach:

- llama-swap v285 discovery replaces static metadata.reasoning with {supported, efforts} in meta.llamaswap, and serves the same levels top-level as reasoning.supported_efforts. Declared capabilities.reasoning_efforts wins over discovery and persists in the SQLite store.
- Verified live against llama-swap v285 and a loaded Qwen4 server: llama-server validates the standard top-level reasoning_effort field against the template levels (rejects medium with a clear 400) and passes accepted values, including off, into the chat template. For Qwen4, reasoning_effort off and enable_thinking false produce the identical template state. Muse-Glimmer's template consumes reasoning_effort only.
- The old extension pi-llama-swap encodes template knowledge as named formats (qwen3.6, qwen3.8, qwen4) with per-family chatTemplateKwargs. That table is what v285 broke and what this design removes.

## Goals / Non-Goals

**Goals:**

- One generic translation path for reasoning: levels in, standard reasoning_effort out.
- Runtime model list updates via refreshModels.
- Fail-safe behavior: Pi starts with an empty provider when llama-swap is down; malformed contracts disable reasoning for one model only.

**Non-Goals:**

- llama-swap below v285.
- Exposing aliases or peers as Pi models.
- Managing llama-swap itself: config generation, model downloads, server lifecycle.
- Runtime /running and /props context probing; the old extension used these as fallbacks, v285 serves context from declared capabilities.
- A Pi models.json alternative; the provider extension is the single integration.

## Decisions

1. **Levels come from native listing fields only.** Read meta.llamaswap.reasoning.efforts, fall back to top-level reasoning.supported_efforts.
   Alternative: parse the legacy metadata.reasoning.levels block. Rejected: v285 overwrites that block for probed models, and the old shape is dead on current servers.

2. **Standard reasoning_effort is the default wire strategy.** Each offered level maps to itself; Pi sends the selected string as the top-level request field; llama-server wires it into the template.
   Alternative: per-family chatTemplateKwargs as in the old extension. Rejected: requires family code and is unnecessary for templates that consume the standard field, which includes Qwen3.8, Qwen4, and Muse-Glimmer.

3. **A declarative reasoning contract covers what the listing cannot express.** Llama-swap metadata declares contract behavior per model (boolean-only thinking with a named field; extra chat_template_kwargs). Generic code applies it; no model-family identifiers appear in provider code. Malformed or unknown contracts leave the model non-reasoning and log a warning.
   Alternatives: (a) a format tag table in code, which reintroduces family branches; (b) inference from /props chat_template_caps, which cannot identify the Qwen3.6 boolean contract and never reports off. Both rejected.

4. **refreshModels is implemented, with last-known-good retention.** Pi calls refreshModels during model refresh; the extension re-fetches and replaces the list. A failed fetch keeps the previous list.
   Alternative: startup-only registration as in the old extension. Rejected: the user asked for runtime updates.

5. **Only meta.llamaswap.type == "model" entries are registered.** Aliases and peers are excluded.
   Alternative: expose aliases as separate Pi models. Rejected: duplicates picker entries and moves alias-specific request parameters client-side where llama-swap already handles them.

6. **Canonical configuration sources only; no custom config file.** Connection settings come from the models.json providers.llama-swap entry, the URL stored via /login, ambient env (LLAMA_SWAP_URL), and the built-in default http://127.0.0.1:8080/v1. Pi composes models.json overrides above the extension-registered provider. Credential precedence follows the canonical order: --api-key, then auth.json, then models.json apiKey, then ambient env.
   Alternative: reuse of ~/.pi/agent/pi-llama-swap.json with env overrides. Rejected by user choice: a custom file is not canonical and keeps two config paths alive. Migration: move pi-llama-swap.json values into models.json or /login.

7. **TypeScript with node --test, matching the old repo toolchain.** tsc --noEmit for checks; node --test with type stripping for tests.
   Alternative: bundler-based build. Rejected: Pi loads the extension source directly via the packages path.

8. **Native Provider auth for /login, with a hide-until-key rule.** Register a complete Provider through createProvider with ApiKeyAuth. login() prompts for the API URL (text) and the API key (secret); the credential stores the key and the URL in provider-scoped env. resolve() follows the documented merge pattern: stored credential first, then ambient env (LLAMA_SWAP_URL, LLAMA_SWAP_API_KEY), and returns the resolved baseUrl and apiKey as ModelAuth. models.json composition is Pi's job and layers above the extension registration. When no API key is available from any canonical source, the provider reports not configured and its models stay out of the picker until /login runs or a models.json or env key exists. No-auth servers save a placeholder key through /login.
   Alternatives: (a) the legacy registration form with /login key storage, rejected because the legacy form stores only a key string and cannot carry the API URL; (b) an always-configured resolve() with a built-in default, rejected by user choice: models must stay hidden until a key exists; (c) OAuth auth, rejected because llama-swap has no OAuth server and static keys need no refresh.

9. **Startup discovery runs in the extension factory; refreshModels handles later updates.** Discovered at apply time: Pi's session-start refresh is offline (no flow enables network refresh at create), so a fetchModels-only provider starts with an empty catalog. The documented pattern for startup availability is an async factory that fetches and registers models. The factory resolves the connection itself from canonical sources (auth.json stored credential, then models.json, then ambient env; URL: stored, then models.json, then env, then default; models.json command values are skipped for discovery) because the factory cannot reach Pi's auth chain. Request authentication remains fully canonical through the native ApiKeyAuth. Without a key in any source, the factory skips the fetch, the provider registers empty, and models stay hidden.
   Alternative: rely on fetchModels at startup. Rejected: the initial session refresh never carries allowNetwork, so models would never appear until an explicit pi update models run.

## Risks / Trade-offs

- [Declared level rejected by a template] -> llama-server returns 400 naming the supported levels. No client-side pre-validation; the server is authoritative and its message is actionable.
- [A future template family wires effort non-standardly] -> needs a contract declaration; if the contract schema cannot express it, the extension needs a change. Acceptable: contracts are small and additive.
- [Levels depend on discovery for never-loaded models] -> a model never loaded since the store was populated serves no reasoning block. Mitigation is operational: declare capabilities.reasoning_efforts. Documented in README.
- [llama-swap restart loses in-memory memo] -> SQLite store persists detection with a 30-day TTL; declared levels are unaffected.
- [Contract schema drift between docs and code] -> keep the schema minimal and fail-safe; malformed input disables one model, not the provider.
- [Stale stored URL or key] -> the canonical order puts the stored credential above models.json and env; /logout and re-login are the canonical fixes.

## Migration Plan

1. Implement the extension in this repository.
2. Operational follow-up, separate from this change: update /etc/llama-swap/config.yaml. Remove legacy metadata.reasoning blocks; add capabilities.reasoning_efforts to reasoning models; add the boolean contract for Qwen3.6 models.
3. Switch the packages entry in ~/.pi/agent/settings.json to this repository path. defaultProvider and defaultModel keep working; the provider id is unchanged.
4. Rollback: restore the old repository path in settings.json and the config backup. Both artifacts are retained.

## Open Questions

- [Resolved at apply time] Contract schema: meta.llamaswap.thinkingContract with boolean.field, extraLevels, and extraKwargs; malformed contracts disable one model and log a warning. Implemented in lib/reasoning.ts.
- [Resolved at apply time] models.json composition: (a) a models.json apiKey alone configures the provider and authenticates requests; (b) a models.json baseUrl and a stored /login URL both work; the extension prefers the stored URL for its own discovery fallback while Pi composes models.json above the extension for requests; (c) the native openAICompletionsApi sends Authorization: Bearer without models.json authHeader set to true.
- Whether the Qwen3.8 template needs an explicit preserve_thinking kwarg on v285; unverified because no Qwen3.8 model loaded since the upgrade. The contract covers it if needed; settle during the operational config migration.
