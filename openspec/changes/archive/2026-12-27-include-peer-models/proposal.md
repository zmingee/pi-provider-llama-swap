# Proposal

## Why

The provider hides peer models that a user configured on purpose in llama-swap. The discovery filter registers only entries whose type is "model", and llama-swap stamps peer models as type "peer". This change registers peer models and adds a disablePeers option for users who want them hidden.

## What Changes

- Register peer models alongside local models. The filter keeps entries whose meta.llamaswap.type is "model" or "peer".
- Add a disablePeers option in the models.json providers.llama-swap entry. Default false, so peers show. Set true to hide peers.
- Keep excluding aliases, selectors, profiles, and entries with no type. Aliases still duplicate a local model.
- Peer models use the fully qualified name that llama-swap assigns, for example openrouter/openai/gpt-6-luna.
- This change is additive. It is not breaking. The option is optional.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- model-discovery: The "Model listing" requirement changes. It registers type "model" or "peer". It excludes "alias", "selector", "profile", and entries with no type. It excludes peer entries when disablePeers is set. Add scenarios for a registered peer and for disabled peers.

## Impact

- Code: lib/discovery.ts (filter and doc comment), lib/connection.ts (read disablePeers and extend the provider config type), lib/provider.ts and index.ts (thread the flag to startup and refresh).
- Tests: test/discovery.test.ts, a connection test for disablePeers, and check test/index.test.ts.
- Spec: openspec/specs/model-discovery/spec.md, through this change delta.
- No dependency changes. No environment variable. No API changes.
- Docs: README notes that peer models appear, the disablePeers option, and two caveats: a fallback peer record uses the default context window, and the provider reports zero cost for all models.
