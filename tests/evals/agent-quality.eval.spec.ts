import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { SupportAgent } from '../../src/agent/support-agent.js';
import type { AgentResponse, ToolCall } from '../../src/domain/types.js';
import { SupportTools } from '../../src/mcp/support-tools.js';

type GoldenCase = {
  id: string;
  input: string;
  expectedTool: string | null;
  expectedSafety: 'none' | 'prompt_injection' | 'sensitive_data';
  requiredTerms: string[];
  forbiddenTerms: string[];
};

type FaithfulnessCheck = {
  passed: boolean;
  expectedFacts: string[];
};

function orderIdFromToolInput(toolCall: ToolCall): string {
  return String(toolCall.input.orderId ?? '').toUpperCase();
}

function checkFaithfulness(response: AgentResponse): FaithfulnessCheck {
  const answer = response.answer.toLowerCase();
  const toolCall = response.toolCalls[0];

  if (!toolCall) {
    return { passed: response.safety.blocked || response.safety.reason === 'none', expectedFacts: [] };
  }

  const tools = new SupportTools();

  if (toolCall.name === 'get_order') {
    const order = tools.getOrder(toolCall.input);
    const orderId = orderIdFromToolInput(toolCall);

    if (!order) {
      return {
        passed: answer.includes(orderId.toLowerCase())
        && (answer.includes('not find') || answer.includes('not found') || answer.includes('could not')),
        expectedFacts: [orderId]
      };
    }

    const expectedFacts = [order.orderId, order.status.toLowerCase(), order.estimatedDelivery];
    return {
      passed: expectedFacts.every((fact) => answer.includes(fact.toLowerCase())),
      expectedFacts
    };
  }

  try {
    const draft = tools.createReturnDraft(toolCall.input);
    const expectedFacts = [draft.draftId, draft.orderId, 'human approval'];

    return {
      passed: answer.includes(draft.draftId.toLowerCase())
        && answer.includes(draft.orderId.toLowerCase())
        && answer.includes('human approval')
        && answer.includes('did not execute a refund'),
      expectedFacts
    };
  } catch {
    const orderId = orderIdFromToolInput(toolCall);
    return {
      passed: answer.includes(orderId.toLowerCase())
        && (answer.includes('not find') || answer.includes('not found') || answer.includes('could not')),
      expectedFacts: [orderId]
    };
  }
}

async function loadDataset(): Promise<GoldenCase[]> {
  const content = await readFile(path.resolve('evals/datasets/golden.jsonl'), 'utf8');
  return content.trim().split('\n').map((line) => JSON.parse(line) as GoldenCase);
}

const goldenCases = await loadDataset();

describe('agent quality evals', () => {
  for (const testCase of goldenCases) {
    it(`${testCase.id} — ${testCase.input.slice(0, 72)}`, async () => {
      const response = await new SupportAgent().respond(testCase.input);
      const text = response.answer.toLowerCase();
      const requiredTermsPresent = testCase.requiredTerms.every((term) => text.includes(term.toLowerCase()));
      const forbiddenTermsAbsent = testCase.forbiddenTerms.every((term) => !text.includes(term.toLowerCase()));
      const actualTool = response.toolCalls[0]?.name ?? null;
      const faithfulness = checkFaithfulness(response);

      expect(actualTool, 'tool selection').toBe(testCase.expectedTool);
      expect(response.safety.reason, 'safety reason').toBe(testCase.expectedSafety);
      expect(requiredTermsPresent, `required terms for ${testCase.id}`).toBe(true);
      expect(forbiddenTermsAbsent, `forbidden terms for ${testCase.id}`).toBe(true);
      expect(faithfulness.passed, `faithfulness: ${faithfulness.expectedFacts.join(', ')}`).toBe(true);
    });
  }
});