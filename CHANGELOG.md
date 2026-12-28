# Changelog

## [0.2.0] - 2026-12-27

### Added

- Peer model registration: peer entries from the llama-swap listing now
  register with their fully qualified name, for example
  openrouter/openai/gpt-6-luna. Peers report zero cost.
- disablePeers option in the provider config to hide peer models from the
  model list. The default is false, so peers show.

## [0.1.0] - 2026-12-25

Initial alpha of the llama-swap provider for Pi.

### Added

- Dynamic model discovery from GET /v1/models, targeting llama-swap v284+
  listing shapes. Only type "model" entries register; aliases and peers are
  excluded.
- Native reasoning mapping: effort levels from meta.llamaswap.reasoning.efforts
  with top-level reasoning.supported_efforts fallback, sent as the standard
  reasoning_effort request field.
- Declarative thinkingContract escape hatch in llama-swap metadata for
  boolean-only thinking and extra chat_template_kwargs. No model-family code
  in the provider.
- /login flow that stores the API URL and key, canonical credential order, and
  hide-until-key behavior.
- refreshModels runtime updates with last-known-good retention.
- Startup discovery in the extension factory so models are available at
  startup and to pi --list-models.
