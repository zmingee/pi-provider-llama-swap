import assert from "node:assert/strict";
import test from "node:test";

import { extractEffortLevels, parseThinkingContract, resolveReasoning } from "../lib/reasoning.js";
import type { LlamaSwapModelEntry } from "../lib/types.js";

function entry(extra: Record<string, unknown>): LlamaSwapModelEntry {
	return { id: "m", ...extra } as LlamaSwapModelEntry;
}

test("parseThinkingContract accepts a boolean contract", () => {
	const { contract, error } = parseThinkingContract(
		entry({ meta: { llamaswap: { thinkingContract: { boolean: { field: "enable_thinking" } } } } }),
	);
	assert.equal(error, undefined);
	assert.deepEqual(contract?.boolean, { field: "enable_thinking" });
});

test("parseThinkingContract accepts kwargs with variable values", () => {
	const { contract, error } = parseThinkingContract(
		entry({
			meta: {
				llamaswap: {
					thinkingContract: {
						extraKwargs: { preserve_thinking: true, enable_thinking: { $var: "thinking.enabled", omitWhenOff: true } },
					},
				},
			},
		}),
	);
	assert.equal(error, undefined);
	assert.deepEqual(contract?.extraKwargs?.preserve_thinking, true);
	assert.deepEqual(contract?.extraKwargs?.enable_thinking, { $var: "thinking.enabled", omitWhenOff: true });
});

test("parseThinkingContract rejects unknown keys", () => {
	const { error } = parseThinkingContract(entry({ meta: { llamaswap: { thinkingContract: { mode: "magic" } } } }));
	assert.ok(error !== undefined && error.includes("unknown"));
});

test("parseThinkingContract rejects malformed boolean and kwargs", () => {
	const badField = parseThinkingContract(
		entry({ meta: { llamaswap: { thinkingContract: { boolean: { field: 5 } } } } }),
	);
	assert.ok(badField.error !== undefined);
	const badKwargs = parseThinkingContract(
		entry({ meta: { llamaswap: { thinkingContract: { extraKwargs: { x: { $var: "nope" } } } } } }),
	);
	assert.ok(badKwargs.error !== undefined);
});

test("extractEffortLevels prefers native efforts", () => {
	const levels = extractEffortLevels(
		entry({
			meta: { llamaswap: { reasoning: { supported: true, efforts: ["low", "high", "xhigh"] } } },
			reasoning: { supported_efforts: ["medium"] },
		}),
	);
	assert.deepEqual(levels, ["low", "high", "xhigh"]);
});

test("extractEffortLevels falls back to top-level supported_efforts", () => {
	const levels = extractEffortLevels(
		entry({ reasoning: { mandatory: false, supported_efforts: ["low", "medium", "xhigh"] } }),
	);
	assert.deepEqual(levels, ["low", "medium", "xhigh"]);
});

test("extractEffortLevels returns undefined without reasoning information", () => {
	assert.equal(extractEffortLevels(entry({})), undefined);
});

test("resolveReasoning maps offered levels to themselves", () => {
	const result = resolveReasoning(
		entry({ meta: { llamaswap: { reasoning: { supported: true, efforts: ["low", "high", "xhigh"] } } } }),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap?.low, "low");
	assert.equal(result.config.thinkingLevelMap?.high, "high");
	assert.equal(result.config.thinkingLevelMap?.xhigh, "xhigh");
	assert.equal(result.config.thinkingLevelMap?.medium, null);
	assert.equal(result.config.thinkingLevelMap?.off, null);
	assert.equal(result.config.compat.thinkingFormat, "openai");
	assert.equal(result.config.compat.supportsReasoningEffort, true);
});

test("resolveReasoning offers off when declared via extraLevels", () => {
	const result = resolveReasoning(
		entry({ meta: { llamaswap: { reasoning: { efforts: ["low"] }, thinkingContract: { extraLevels: ["off"] } } } }),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap?.off, "off");
	assert.equal(result.config.thinkingLevelMap?.low, "low");
	assert.equal(result.config.thinkingLevelMap?.high, null);
});

test("resolveReasoning builds the boolean contract config", () => {
	const result = resolveReasoning(
		entry({ meta: { llamaswap: { thinkingContract: { boolean: { field: "enable_thinking" } } } } }),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap?.medium, "medium");
	assert.equal(result.config.thinkingLevelMap?.low, null);
	assert.equal(result.config.thinkingLevelMap?.off, undefined);
	assert.equal(result.config.compat.thinkingFormat, "chat-template");
	assert.equal(result.config.compat.supportsReasoningEffort, false);
	assert.deepEqual(result.config.compat.chatTemplateKwargs?.enable_thinking, { $var: "thinking.enabled" });
});

test("resolveReasoning merges extra kwargs with effort levels", () => {
	const result = resolveReasoning(
		entry({
			meta: {
				llamaswap: {
					reasoning: { efforts: ["low", "high"] },
					thinkingContract: { extraKwargs: { preserve_thinking: true } },
				},
			},
		}),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.compat.thinkingFormat, "chat-template");
	assert.deepEqual(result.config.compat.chatTemplateKwargs?.reasoning_effort, {
		$var: "thinking.effort",
		omitWhenOff: true,
	});
	assert.deepEqual(result.config.compat.chatTemplateKwargs?.preserve_thinking, true);
});

test("resolveReasoning reports malformed contracts", () => {
	const result = resolveReasoning(entry({ meta: { llamaswap: { thinkingContract: { boolean: {} } } } }));
	assert.equal(result.status, "malformed-contract");
});

test("resolveReasoning returns no-reasoning without information", () => {
	const result = resolveReasoning(entry({}));
	assert.equal(result.status, "no-reasoning");
});

test("extractEffortLevels filters non-string and empty entries", () => {
	const mixed = extractEffortLevels(
		entry({ meta: { llamaswap: { reasoning: { efforts: ["low", 5, "", null, "high"] } } } }),
	);
	assert.deepEqual(mixed, ["low", "high"]);
	const allInvalid = extractEffortLevels(entry({ meta: { llamaswap: { reasoning: { efforts: [5, "", null] } } } }));
	assert.equal(allInvalid, undefined);
});

test("resolveReasoning collapses duplicate effort levels", () => {
	const result = resolveReasoning(entry({ meta: { llamaswap: { reasoning: { efforts: ["low", "low", "high"] } } } }));
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap?.low, "low");
	assert.equal(result.config.thinkingLevelMap?.high, "high");
	assert.equal(result.config.thinkingLevelMap?.medium, null);
});

test("resolveReasoning accepts unknown extraLevels without offering them", () => {
	const result = resolveReasoning(
		entry({
			meta: {
				llamaswap: {
					reasoning: { efforts: ["low"] },
					thinkingContract: { extraLevels: ["off", "turbo"] },
				},
			},
		}),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	const keys = Object.keys(result.config.thinkingLevelMap);
	assert.ok(keys.includes("low") && keys.includes("off"));
	assert.ok(!keys.includes("turbo"));
});

test("resolveReasoning boolean contract ignores extraLevels", () => {
	const result = resolveReasoning(
		entry({
			meta: {
				llamaswap: {
					reasoning: { efforts: ["high"] },
					thinkingContract: { boolean: { field: "enable_thinking" }, extraLevels: ["high"] },
				},
			},
		}),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap?.medium, "medium");
	assert.equal(result.config.thinkingLevelMap?.high, null);
});

test("resolveReasoning treats extraKwargs without levels as no-reasoning", () => {
	const result = resolveReasoning(
		entry({ meta: { llamaswap: { thinkingContract: { extraKwargs: { preserve_thinking: true } } } } }),
	);
	assert.equal(result.status, "no-reasoning");
});

test("mandatory reasoning keeps the off level unavailable", () => {
	const result = resolveReasoning(entry({ reasoning: { mandatory: true, supported_efforts: ["off", "low", "high"] } }));
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap.off, null);
	assert.equal(result.config.thinkingLevelMap.low, "low");
	assert.equal(result.config.thinkingLevelMap.high, "high");
});

test("mandatory boolean contract keeps the off level unavailable", () => {
	const result = resolveReasoning(
		entry({
			reasoning: { mandatory: true, supported_efforts: ["high"] },
			meta: { llamaswap: { thinkingContract: { boolean: { field: "enable_thinking" } } } },
		}),
	);
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap.off, null);
	assert.equal(result.config.thinkingLevelMap.medium, "medium");
});

test("mandatory reasoning without effort levels gets no controls", () => {
	const result = resolveReasoning(entry({ reasoning: { mandatory: true } }));
	assert.equal(result.status, "no-reasoning");
});

test("non-mandatory reasoning offers off when declared", () => {
	const result = resolveReasoning(entry({ reasoning: { mandatory: false, supported_efforts: ["off", "low"] } }));
	assert.equal(result.status, "configured");
	if (result.status !== "configured") return;
	assert.equal(result.config.thinkingLevelMap.off, "off");
});
