# model-discovery Specification

## Purpose

Covers how the provider discovers models from a running llama-swap instance, maps listing fields to Pi model settings, and keeps the list current during a session.

## Requirements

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

### Requirement: Model field mapping

The extension SHALL map each registered model's context window, maximum output tokens, and input modalities from the listing. Input modalities SHALL come from architecture.input_modalities. A model SHALL include image input only when the listing reports it.

#### Scenario: Context mapped

- **WHEN** a listing entry reports a context length of 262144
- **THEN** the Pi model's context window is 262144

#### Scenario: Image input

- **WHEN** a listing entry reports image input modality
- **THEN** the Pi model accepts text and image input

#### Scenario: Missing context

- **WHEN** a listing entry reports no context length
- **THEN** the Pi model uses the default context window

### Requirement: Runtime refresh

The extension SHALL implement refreshModels so a running Pi session can update its model list from llama-swap without restarting.

#### Scenario: Refresh updates models

- **WHEN** Pi refreshes models and the llama-swap listing changed
- **THEN** the session's model list reflects the new listing

### Requirement: Unavailability

When the listing fetch fails at startup, the extension SHALL register an empty provider, log a warning, and allow Pi to start. When a refresh fetch fails, the extension SHALL keep the last successful model list.

#### Scenario: Server down at startup

- **WHEN** llama-swap is unreachable during startup
- **THEN** Pi starts with an empty llama-swap provider and a logged warning

#### Scenario: Refresh failure keeps last list

- **WHEN** a refresh fetch fails
- **THEN** the previously registered models remain available
