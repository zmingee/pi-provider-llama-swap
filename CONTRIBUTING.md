# Contributing

Thanks for your interest in improving pi-provider-llama-swap.

## Development setup

```bash
npm install
npm run check
npm test
```

## Commands

- `npm run check`: type-check with tsc --noEmit.
- `npm test`: run the test suite with node --test.
- `npm run coverage`: run the suite with coverage output.
- `npm run format` / `npm run format:check`: Prettier.

## Conventions

- TypeScript ESM with strict mode. Import specifiers use the .js extension;
  the test loader resolves them to .ts files.
- No build step. Pi loads the extension source directly through the packages
  path.
- No model-family-specific code. Reasoning behavior comes from llama-swap
  metadata and the declarative thinkingContract. See docs/reasoning-contract.md.
- Target llama-swap v284+ listing shapes only.
- Keep the provider id "llama-swap" stable. settings.json defaultProvider
  depends on it.
- Test seams: injectable fetchImpl, warn sink, env, and agentDir. Use them in
  new tests instead of patching globals.

## OpenSpec

Behavior changes go through the OpenSpec workflow in openspec/: propose,
apply, archive. Read openspec/config.yaml for the project context before
authoring artifacts.

## Release process

1. Update the version in package.json and add a CHANGELOG.md entry with a
   `## [x.y.z]` heading.
2. Run npm run check, npm test, and npm run format:check.
3. Run npm pack --dry-run and review the tarball contents.
4. Commit the version bump, tag the commit as vNext, and push the tag.
5. The release workflow publishes to npm through OIDC trusted publishing.
   Check the run in the GitHub Actions tab.

If the trusted publishing configuration expired, run `npm trust github`
again before the next tag.
