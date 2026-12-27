# AGENTS.md

Pi agent provider extension for llama-swap. TypeScript with no build step;
Pi loads the source directly. Targets llama-swap v284+ listing shapes.

## Layout

- index.ts: extension factory. Resolves the startup connection, runs
  discovery, and registers the provider.
- lib/defaults.ts: provider id, display name, env names, and defaults.
- lib/connection.ts: startup connection resolution from auth.json,
  models.json, and ambient env. Mirrors Pi's canonical order because the
  factory cannot reach Pi's auth chain.
- lib/auth.ts: ApiKeyAuth login and resolve for the /login flow.
- lib/http.ts: JSON transport with typed errors and timeout.
- lib/discovery.ts: listing fetch and model mapping.
- lib/reasoning.ts: effort extraction and the declarative thinkingContract.
- lib/provider.ts: createProvider registration and refreshModels.

## Commands

- npm run check: tsc --noEmit.
- npm test: node --test suite.
- npm run coverage: suite with coverage.
- npm run format / format:check: Prettier.

## Rules

- Keep the provider id "llama-swap" stable.
- No model-family code. Use the thinkingContract for template quirks;
  see docs/reasoning-contract.md.
- Route behavior changes through OpenSpec (openspec/).
- Follow the ASD-STE100 documentation rules from the global agent
  instructions for all prose.
