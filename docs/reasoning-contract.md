# Reasoning contract reference

The thinkingContract declares, in llama-swap model config metadata, the
template behavior the /v1/models listing cannot express. The provider applies
contracts generically; no model-family code exists in the provider.

## Schema

The contract lives at `meta.llamaswap.thinkingContract` and accepts three
keys. Unknown keys make the contract malformed.

### boolean

Boolean-only thinking. Offers the off and medium levels and sends the declared
field through chat_template_kwargs with the thinking on/off value.

```yaml
meta:
  type: model
  thinkingContract:
    boolean:
      field: enable_thinking
```

- `field`: required non-empty string naming the template kwarg.

### extraLevels

Adds levels to the offered set for non-boolean models. Levels outside the
canonical set (off, minimal, low, medium, high, xhigh, max) are accepted but
never offered.

```yaml
meta:
  type: model
  reasoning:
    efforts: [low, high]
  thinkingContract:
    extraLevels: ["off"]
```

### extraKwargs

Merges additional chat_template_kwargs into requests. When extraKwargs are
present, the effort travels as a chat-template kwarg instead of the top-level
reasoning_effort field. A contract with extraKwargs but no effort levels
leaves the model without reasoning.

```yaml
meta:
  type: model
  reasoning:
    efforts: [low, high, xhigh]
  thinkingContract:
    extraKwargs:
      preserve_thinking: true
      enable_thinking:
        $var: thinking.enabled
        omitWhenOff: true
```

Values are literal (string, number, boolean, or null) or a variable reference:

- `$var`: one of thinking.effort, thinking.enabled, or thinking.budget.
- `omitWhenOff`: optional boolean; drop the kwarg when thinking is off.

## Wire behavior

- No contract: the selected level is sent as the top-level reasoning_effort
  field (thinkingFormat openai).
- Boolean contract: the field carries thinking.enabled true or false;
  reasoning_effort is not sent (supportsReasoningEffort false).
- extraKwargs contract: reasoning_effort travels as a chat-template kwarg with
  omitWhenOff, merged with the declared kwargs (thinkingFormat chat-template).

## Malformed contracts

A malformed or unknown contract logs a warning and registers that model
without reasoning support. The rest of the catalog is unaffected.

## Restart-proof levels

Levels discovered by llama-swap depend on the detection store. A model never
loaded since the store was populated serves no reasoning block. Declare the
levels in the model config so they are always served:

```yaml
capabilities:
  reasoning_efforts: [off, low, high, xhigh]
  disableAuto: true
```

- `reasoning_efforts`: the levels the chat template accepts, including off
  when the template supports it.
- `disableAuto`: skip v284 capability auto-discovery and serve the declared
  values verbatim.
