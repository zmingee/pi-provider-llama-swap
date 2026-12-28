# pi-provider-llama-swap

Pi agent provider extension for llama-swap. It discovers models from a running
llama-swap instance and registers them with Pi, with native support for
llama-swap v284+ reasoning metadata.

## Requirements

- Pi 1.11 or newer, tested against 1.11.0.
- Node.js 22.19 or newer.
- llama-swap v284 or newer. Older listing shapes are not supported.

The reasoning metadata this package reads was added in llama-swap v284
(released December 17, 2026) by PR
[#1488](https://github.com/mostlygeek/llama-swap/pull/1488), "server: expose
reasoning effort metadata in /v1/models." It auto-discovers reasoning support
and effort levels from the running model and renders them into `/v1/models` in
OpenRouter/OpenAI, Vercel AI Gateway, Anthropic, and llama-swap shapes. See the
[v284 release notes](https://github.com/mostlygeek/llama-swap/releases/tag/v284).

## Install

Pi installs the package from npm or git:

```bash
pi install npm:pi-provider-llama-swap
pi install git:github.com/zmingee/pi-provider-llama-swap
```

For a local checkout, add the repository path to the packages array in
~/.pi/agent/settings.json:

```json
{
	"packages": ["/home/user/src/github.com/zmingee/pi-provider-llama-swap"]
}
```

For a one-off run, use pi -e /path/to/pi-provider-llama-swap.

**Security.** Pi packages run as extension code with your permissions. Review
the source before you install, per the Pi package guidance.

## Configure

Pi resolves the connection from four sources. Request-time precedence is the
canonical order: --api-key, then the stored credential (auth.json, written by
/login), then the models.json apiKey, then ambient environment.

### models.json

Connection settings live in ~/.pi/agent/models.json:

```json
{
	"providers": {
		"llama-swap": {
			"baseUrl": "http://your-llama-swap-host:8080/v1",
			"apiKey": "$LLAMA_SWAP_API_KEY",
			"api": "openai-completions"
		}
	}
}
```

- baseUrl: the full OpenAI-compatible URL. Include the /v1 path; the provider
  appends /v1 when it is missing.
- apiKey: a literal value, an environment reference ($NAME or brace form), or a
  command value. Command values are not run for startup discovery; Pi still
  resolves them for requests.
- disablePeers: set true to hide peer models from the model list. The default
  is false, so peers show.
- authHeader: not needed. The native OpenAI-completions API sends the
  Authorization: Bearer header without it.

### /login

Run /login in Pi and select llama-swap. It prompts for the URL (the built-in
default shows as the placeholder) and the API key. The stored credential keeps
both, so requests use the stored URL.

For a server without auth, enter any placeholder value as the key.

Use /logout to remove the stored credential and re-login to change it. The
stored credential sits above models.json and ambient env in the canonical order,
a stale value takes precedence until you log out or log in again.

### Ambient environment

- LLAMA_SWAP_URL: base URL.
- LLAMA_SWAP_API_KEY: API key.

These are the fallback layer. They apply when no higher source provides a value.

### Hide until a key exists

When no source provides an API key, the provider reports not configured and its
models stay out of the picker and --list-models. Set a key through /login,
models.json, or the environment to show them.

## Models and reasoning

- Listing entries with meta.llamaswap.type == "model" or "peer" are
  registered. Aliases, selectors, and profiles are excluded; llama-swap
  resolves them.
- Peer models appear in the model list with the fully qualified name from
  llama-swap, for example openrouter/openai/gpt-6-luna. Set disablePeers in
  the models.json providers.llama-swap entry to true to hide them.
- A peer record that llama-swap lists without a catalog entry carries no
  context length. The provider then uses the default context window.
- The provider reports zero cost for every model, peer models included.
- Context window comes from context_length or context_window, default 128000.
  llama-swap advertises the window one request can actually use. For parallel
  servers this is the per-slot share, not the loaded total.
- Max output tokens come from meta.llamaswap.output_length, falling back to
  top-level output_length or max_tokens, default 16384. Declare output_length
  under the model metadata. It is a passthrough convention, not a standard
  llama-swap field. For server-side enforcement use filters.setParams max_tokens?.
- Reasoning levels come from meta.llamaswap.reasoning.efforts, falling back to
  the top-level reasoning.supported_efforts. The selected level is sent as the
  top-level reasoning_effort field.

Startup behavior: the extension fetches the model list in its factory, so
models are available at startup and to pi --list-models. If the server is down,
the provider registers empty, logs a warning, and Pi starts normally.

Runtime updates: pi update models refreshes the catalog through refreshModels.
A failed refresh keeps the previous model list.

### Reasoning contract

A model can declare contract behavior in its llama-swap config meta block for
what the listing cannot express:

```yaml
meta:
  type: model
  thinkingContract:
    boolean:
      field: enable_thinking
    extraLevels:
      - "off"
    extraKwargs:
      preserve_thinking: true
```

- boolean: boolean-only thinking. Offers the off and medium levels and sends
  the declared field through chat_template_kwargs with the thinking on/off
  value.
- extraLevels: adds levels to the offered set for non-boolean models.
- extraKwargs: merges additional chat_template_kwargs. Values are literal or a
  thinking variable reference (thinking.effort, thinking.enabled, or
  thinking.budget) with an optional omitWhenOff flag. When extraKwargs are
  present, the effort travels as a chat-template kwarg instead of the top-level
  field.

A malformed contract registers that model without reasoning and logs a warning.
The rest of the catalog is unaffected.

See docs/reasoning-contract.md for the full schema and examples.

### Restart-proof levels

The provider reads reasoning levels from llama-swap's `/v1/models` listing, and
that listing only carries them when llama-swap knows them. There are two ways
for it to know:

- **Declared by you** under `capabilities.reasoning_efforts`. These are served
  in every listing and need no model load.
- **Auto-discovered.** With a vanilla config that declares nothing, llama-swap
  learns the levels from the running model's chat template. That only happens
  the first time the model is loaded. A model never loaded since the detection
  store was populated appears in Pi without a thinking picker until it loads
  once.

Levels are a property of the model's chat template, and only a running server
can report them, so llama-swap cannot list them for a model it has never
started. The provider needs no llama-swap config changes, and a model with no
levels still registers and chats. But if you expect a vanilla config to show
reasoning levels immediately, declare them:

```yaml
capabilities:
  reasoning_efforts: [off, low, high, xhigh]
  disableAuto: true
```

- reasoning_efforts: the levels the chat template accepts, including off when
  the template supports it.
- disableAuto: skip v284 capability auto-discovery and serve your declared
  values verbatim.

## Troubleshooting

- Models missing at startup: llama-swap was unreachable. The provider registers
  empty and logs a warning. Run `pi update models` after the server is up.
- Provider hidden from the picker: no API key exists in any canonical source.
  Set one with /login, models.json, or the environment.
- HTTP 401 during discovery: llama-swap rejected the key. Check models.json or
  run /login again.
- Malformed contract warning: fix `meta.llamaswap.thinkingContract` in the
  llama-swap model config. The model registers without reasoning until the
  contract parses.
- Stale URL or key after moving servers: the stored credential takes
  precedence. Run /logout, then /login.
- Discovery still returns 401 after adding a models.json apiKey: refresh uses
  the key captured at startup. Restart Pi.
- Model shows no thinking levels: with a vanilla llama-swap config, levels are
  auto-discovered only after the model loads once. Load it once, or declare
  `capabilities.reasoning_efforts` (see Restart-proof levels).

## Uninstall

Remove the packages entry from settings.json or run `pi remove <source>`.
Run /logout to clear the stored credential.

## Migration from pi-llama-swap

1. Move values from ~/.pi/agent/pi-llama-swap.json. Build the models.json
   baseUrl from origin, port, and basePath, and include /v1. Move apiKey to
   models.json or store it through /login.
2. Point the settings.json packages entry at this repository.
3. Remove the old entry. The provider id is unchanged, so defaultProvider and
   defaultModel keep working.

## History

I originally used
[danielmeneses/pi-llama-swap](https://github.com/danielmeneses/pi-llama-swap),
which hasn't been updated recently. Then I moved to the fork
[hypnoglow/pi-llama-swap](https://github.com/hypnoglow/pi-llama-swap) with
support for Qwen3.8 reasoning through per-family metadata formats. I then
opened [PR #1](https://github.com/hypnoglow/pi-llama-swap/pull/1) to add
support for Qwen4 reasoning format. Those approaches hardcode model-family
knowledge into the provider.

This package takes a different design: it targets llama-swap v284+ native
reasoning metadata and uses a declarative thinkingContract for template quirks,
so no model-family code lives in the provider. The provider id llama-swap is
unchanged, so existing defaultProvider and defaultModel settings keep working.

## Development

- npm run check: type-check with tsc --noEmit.
- npm test: run the test suite with node --test.
- npm run coverage: run the suite with coverage output.
- npm run format / npm run format:check: Prettier.

The planned behavior and its rationale live in openspec/.
