# Spec Delta

## MODIFIED Requirements

### Requirement: Model listing

The extension SHALL fetch the model listing from GET /v1/models and register an entry as a Pi chat model when its meta.llamaswap.type is "model" or "peer". The extension SHALL exclude peer entries when the models.json providers.llama-swap entry sets disablePeers. Entries of type "alias", "selector", "profile", or with no type SHALL be excluded.

#### Scenario: Aliases excluded

- **WHEN** the listing contains a model entry and an alias entry for the same model
- **THEN** only the model entry is registered

#### Scenario: Peer registered

- **WHEN** the listing contains a peer entry and disablePeers is not set
- **THEN** the provider registers the peer entry as a Pi chat model with its fully qualified name id

#### Scenario: Peers disabled

- **WHEN** the listing contains a peer entry and models.json sets disablePeers
- **THEN** the peer entry is not registered

#### Scenario: Selector and profile excluded

- **WHEN** the listing contains a selector entry or a profile entry
- **THEN** neither entry is registered
