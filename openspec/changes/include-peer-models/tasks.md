# Tasks

## 1. Discovery includes peers with a disable option

- [ ] 1.1 Read disablePeers from the models.json providers.llama-swap entry in lib/connection.ts. Extend the provider config type and StartupConnection. Default false. Verify: npm run check passes.
- [ ] 1.2 Update fetchModelList in lib/discovery.ts to register type "model" always and type "peer" unless disablePeers is set. Update the doc comment. Verify: npm run check passes.
- [ ] 1.3 Thread disablePeers from the provider factory into the discovery fetch at startup and refresh in index.ts and provider.ts. Verify: npm run check passes.
- [ ] 1.4 Add tests: a connection test for disablePeers resolution, and a discovery test that a peer registers by default and is excluded when disablePeers is set. Verify: npm test passes.

## 2. Documentation

- [ ] 2.1 Update the README: peer models appear in the model list, the disablePeers option hides them, a fallback peer record uses the default context window, and the provider reports zero cost. Verify: the notes appear in the README.

## 3. Integration check

- [ ] 3.1 Run npm run check, npm test, and npm run format:check. Confirm the test/index.test.ts model plus alias case still passes. Verify: all three commands succeed.

## Workflow follow-up

- Archive the change after the project review requirements are satisfied.
- Verify the archived result with openspec validate --all.
