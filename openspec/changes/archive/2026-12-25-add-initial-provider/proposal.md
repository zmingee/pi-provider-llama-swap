# Proposal

## Why

Pi's existing llama-swap extension depends on an upstream project that has had no commits since August 2026, and its reasoning support hardcodes a table of model families. llama-swap v285 changed the /v1/models reasoning metadata contract: automatic discovery now replaces static metadata.reasoning blocks, and Pi shows no thinking options for probed models. A new provider that targets v285+ can read the native listing fields, serve every current model template through one standard mechanism, and remove family-specific code.

## What Changes

- Add a new TypeScript Pi extension that registers the llama-swap provider.
- Discover models from GET /v1/models and list models only. Exclude aliases and peers.
- Map context window, max output tokens, and input modalities from native listing fields. Drop the runtime /running and /props probing that the old extension uses.
- Implement refreshModels so model list and capability updates reach a running Pi session. When llama-swap is unreachable, keep the last successful list.
- Map reasoning effort levels from native listing fields (meta.llamaswap.reasoning.efforts, falling back to top-level reasoning.supported_efforts) and send the standard OpenAI reasoning_effort request field. Verified: llama-server passes the field into the chat template and validates it against the template levels.
- Add a declarative contract escape hatch in llama-swap metadata for template contracts the listing cannot express, such as boolean-only thinking and extra chat_template_kwargs. Generic code applies it. No model-family branches in the provider.
- Use canonical Pi configuration sources only: the providers.llama-swap entry in ~/.pi/agent/models.json for connection settings, Pi's /login for credentials, and ambient environment variables as a fallback. The extension reads no custom config file.
- Support Pi's /login flow for connection settings: the provider appears in the login menu as "Llama Swap", /login prompts for the API URL and API key, and Pi stores both in auth.json and uses them for requests. Models stay hidden until an API key exists from any canonical source. No-auth servers save a placeholder key through /login.
- Scaffold the repository: package.json, tsconfig.json, extension entry, library modules, and tests.

## Capabilities

### New Capabilities

- provider-configuration: Connection settings from file and environment overrides, and provider registration with Pi.
- model-discovery: Fetch the model listing, filter to models, map listing fields to Pi model configs, and refresh at runtime.
- reasoning-mapping: Translate llama-swap reasoning metadata into Pi thinking controls and request behavior, including effort level extraction, the standard-effort wire strategy, and the declarative contract escape hatch.

### Modified Capabilities

None. This is a new repository with no existing specs.

## Impact

- New repository at ~/src/github.com/zmingee/pi-provider-llama-swap. It replaces pi-llama-swap for personal use. The old repository stays as reference.
- Pi settings: the packages entry in ~/.pi/agent/settings.json switches to the new extension path. defaultProvider and defaultModel keep working because the provider id stays llama-swap.
- llama-swap config migration is an operational follow-up, not part of this change: remove the legacy metadata.reasoning blocks, add capabilities.reasoning_efforts to reasoning models, and add the boolean contract for Qwen3.6 models.
- No changes to llama-swap itself or to Pi.
- Scope target: llama-swap v285+ listing shapes. Older llama-swap versions are out of scope.
