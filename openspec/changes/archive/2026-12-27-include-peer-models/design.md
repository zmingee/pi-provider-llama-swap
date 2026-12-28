# Design

## Context

See proposal.md - Why. The discovery filter in lib/discovery.ts keeps only entries whose meta.llamaswap.type is "model". llama-swap stamps peer models with type "peer" and a fully qualified name id, such as openrouter/openai/gpt-6-luna. The rest of the pipeline already handles peer entries. mapModelEntry reads context length, input modalities, and reasoning fields. llama-swap normalizes peer reasoning through normalizePeerReasoning. Chat requests use the FQN against the same /v1/chat/completions endpoint. The peer API key stays in llama-swap config. resolveConnection in lib/connection.ts already reads the models.json providers.llama-swap entry for baseUrl and apiKey.

## Goals / Non-Goals

**Goals:**

- Register peer models as Pi chat models, alongside local models.
- Provide a disablePeers option in models.json to hide peer models.
- Keep the change within config resolution, the discovery filter, and their tests.

**Non-Goals:**

- No environment variable for the option.
- No per-peer filtering or allowlist.
- No change to how chat requests are sent or authenticated.
- No cost reporting for peer models.

## Decisions

- **Include peers by default.** The filter keeps type "model" or "peer". Rationale: Pi shows what llama-swap advertises, and the user configured the peer on purpose.
- **Provide a disablePeers opt-out in models.json.** The option lives in the models.json providers.llama-swap entry, next to baseUrl and apiKey. Default false, so peers show. Set true to hide peers. Rationale: it matches the existing config pattern, and the user chose it. Alternative: an environment variable LLAMA_SWAP_DISABLE_PEERS. Rejected: it puts a behavior flag in the environment and diverges from the config-file pattern.
- **Let model-discovery own the option.** The option and its effect live in the model-discovery spec, not provider-configuration. Rationale: it is a discovery behavior toggle. provider-configuration governs connection settings and auth, which do not change.
- **Keep aliases, selectors, and profiles excluded.** An alias duplicates a local model already listed. A selector target already appears as its own peer or model entry. Registering them too duplicates the picker.

## Risks / Trade-offs

- **Fallback peer records lack context length.** When llama-swap has no catalog record for a peer, it lists a bare record with no context length or capabilities. The provider uses DEFAULT_CONTEXT_WINDOW and DEFAULT_MAX_TOKENS. The guess can be wrong for a remote model. Mitigation: document this in the README. It is inherent to the fallback shape.
- **Zero cost for peer models.** The provider reports zero cost for every model. Peer models have real costs that the listing does not carry. Mitigation: keep zero cost and note it in the README.
- **Reasoning on peers.** Catalog-backed peers carry normalized reasoning metadata, so resolveReasoning works unchanged. Fallback records carry no reasoning block, so the model registers without reasoning. The existing malformed-contract warning path handles this.
- **The flag must apply on refresh, not just startup.** disablePeers is read at startup, and a refresh must filter peers the same way. Mitigation: thread the resolved flag into the discovery fetch used by both startup and refresh.

## Migration Plan

No migration. The change is additive. Peer models appear in the model list after upgrade, and disablePeers is optional. Rollback reverts the filter and config changes.
