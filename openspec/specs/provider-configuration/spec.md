# provider-configuration Specification

## Purpose

Defines how the extension registers the llama-swap provider with Pi using canonical configuration sources: the models.json providers entry, Pi's /login stored credential, and ambient environment. Includes credential handling and startup failure behavior.

## Requirements

### Requirement: Connection settings

The extension SHALL NOT read a custom config file. Connection settings SHALL come from canonical Pi sources: the providers.llama-swap entry in ~/.pi/agent/models.json, the URL stored via /login, the ambient environment variable LLAMA_SWAP_URL, and the built-in default http://127.0.0.1:8080/v1. Pi SHALL compose models.json overrides above the provider registered by the extension.

#### Scenario: models.json supplies connection settings

- **WHEN** models.json defines providers.llama-swap with a baseUrl and api
- **THEN** those values override the extension's registration defaults

#### Scenario: No configuration sources

- **WHEN** no models.json entry, stored credential, or environment variable exists
- **THEN** the built-in default base URL applies and the extension continues to start

### Requirement: Provider registration

The extension SHALL register a provider with the id "llama-swap" that uses the OpenAI completions API and the configured base URL, before Pi finishes starting.

#### Scenario: Registration on startup

- **WHEN** Pi starts with the extension loaded and llama-swap reachable
- **THEN** the llama-swap provider is registered, and its models are available to model selection when an API key is configured

### Requirement: Provider sign-in

The provider SHALL be available in Pi's /login flow under the display name "llama-swap". The /login flow SHALL prompt for the API URL and the API key, and SHALL store both in auth.json through the stored credential. Pi SHALL use the stored values for provider requests.

#### Scenario: URL and key stored via /login

- **WHEN** the user completes /login with a URL and an API key
- **THEN** requests to llama-swap use the stored URL and carry the stored key as a Bearer token

#### Scenario: Placeholder key for a no-auth server

- **WHEN** the user stores a placeholder key via /login for a server that requires no authentication
- **THEN** the provider is configured and requests succeed

### Requirement: Credential resolution

Pi SHALL resolve credentials for the provider using the canonical order: the runtime --api-key, then the auth.json stored credential, then the models.json apiKey, then ambient environment variables.

#### Scenario: Stored credential used

- **WHEN** a key is stored via /login and models.json also sets an apiKey
- **THEN** the stored credential key is used, following the canonical order

#### Scenario: models.json key configures the provider

- **WHEN** models.json sets an apiKey and no /login credential exists
- **THEN** the provider is configured and its models appear in model selection

### Requirement: Extension auth resolution

The extension's resolve() SHALL follow the stored-credential-then-environment merge pattern for the key and the URL and SHALL supply the resolved values as ModelAuth. When no API key is available from any canonical source, the provider SHALL report itself as not configured and its models SHALL NOT appear in model selection.

#### Scenario: No key hides models

- **WHEN** no API key is set in any canonical source
- **THEN** the provider reports not configured and its models do not appear in model selection
