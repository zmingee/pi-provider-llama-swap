# reasoning-mapping Specification

## Purpose

Covers how the provider turns llama-swap reasoning metadata into Pi thinking controls and request behavior for any model template, without model-family-specific code.

## Requirements

### Requirement: Effort level extraction

The provider SHALL read a model's effort levels from meta.llamaswap.reasoning.efforts in the listing, falling back to the top-level reasoning.supported_efforts. If neither source reports levels and no contract declares thinking, the model SHALL be registered without reasoning support.

#### Scenario: Native efforts used

- **WHEN** a listing entry reports meta.llamaswap.reasoning.efforts with low, high, and xhigh
- **THEN** those three levels are offered for the model

#### Scenario: Fallback to top-level

- **WHEN** meta.llamaswap.reasoning is absent but reasoning.supported_efforts is present
- **THEN** the top-level efforts are used

#### Scenario: No reasoning information

- **WHEN** neither source reports effort levels and no contract is declared
- **THEN** the model is registered without reasoning support

### Requirement: Standard effort strategy

The provider SHALL map each offered effort level to the same string and send the selected level as the standard OpenAI reasoning_effort request field. Levels not offered SHALL NOT appear in the thinking picker.

#### Scenario: Level selection

- **WHEN** the model offers low, high, and xhigh and the user selects high
- **THEN** requests carry reasoning_effort set to high

#### Scenario: Hidden levels

- **WHEN** a level is reported but excluded by a declared contract
- **THEN** the thinking picker does not offer it

### Requirement: Declarative reasoning contract

Llama-swap metadata SHALL be able to declare a reasoning contract for template behavior the listing cannot express, including boolean-only thinking and extra chat_template_kwargs. The provider SHALL apply the contract generically without branching on model family. A malformed or unknown contract SHALL leave the model non-reasoning and log a warning.

#### Scenario: Boolean contract

- **WHEN** a model declares a boolean contract with field enable_thinking
- **THEN** the picker offers off and one enabled level, and requests carry enable_thinking true or false in chat_template_kwargs

#### Scenario: Extra kwargs

- **WHEN** a contract declares additional chat_template_kwargs
- **THEN** those kwargs are included in requests for the model

#### Scenario: Malformed contract

- **WHEN** a declared contract has an unsupported shape
- **THEN** the model is registered without reasoning support and a warning is logged
