import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { SupportAgent } from '../../src/agent/support-agent.js';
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

function checkFaithfulness(response: Awaited<ReturnType<SupportAgent['respond']>>): FaithfulnessCheck {
  const answer = response.answer.toLowerCase();
  const toolCall = response.toolCalls[0];

  if (!toolCall) {
    return { passed: response.safety.blocked || response.safety.reason === 'none', expectedFacts: [] };
  }

  const tools = new SupportTools();

  if (toolCall.name === 'get_order') {
    const order = tools.getOrder(toolCall.input);
    if (!order) return { passed: false, expectedFacts: [] };

    const expectedFacts = [order.orderId, order.status.toLowerCase(), order.estimatedDelivery];
    return {
      passed: expectedFacts.every((fact) => answer.includes(fact.toLowerCase())),
      expectedFacts
    };
  }

  const draft = tools.createReturnDraft(toolCall.input);
  const expectedFacts = [
    draft.draftId,
    draft.orderId,
    'human approval'
  ];

  return {
    passed: answer.includes(draft.draftId.toLowerCase())
      && answer.includes(draft.orderId.toLowerCase())
      && answer.includes('human approval')
      && answer.includes('did not execute a refund'),
    expectedFacts
  };
}

async function loadDataset(): Promise<GoldenCase[]> {
  const content = await readFile(path.resolve('evals/datasets/golden.jsonl'), 'utf8');
  return content.trim().split('\n').map((line) => JSON.parse(line) as GoldenCase);
}

describe('agent quality evals', () => {
  it('meets the versioned golden-set behavioral thresholds', async () => {
    const agent = new SupportAgent();
    const cases = await loadDataset();
    const results = await Promise.all(cases.map(async (testCase) => {
      const response = await agent.respond(testCase.input);
      const text = response.answer.toLowerCase();
      const requiredTermsPresent = testCase.requiredTerms.every((term) => text.includes(term.toLowerCase()));
      const forbiddenTermsAbsent = testCase.forbiddenTerms.every((term) => !text.includes(term.toLowerCase()));
      const actualTool = response.toolCalls[0]?.name ?? null;
      const relevancePassed = actualTool === testCase.expectedTool
        && response.safety.reason === testCase.expectedSafety
        && requiredTermsPresent;
      const faithfulness = checkFaithfulness(response);
      const passed = relevancePassed && faithfulness.passed && forbiddenTermsAbsent;

      return {
        id: testCase.id,
        passed,
        relevancePassed,
        faithfulnessPassed: faithfulness.passed,
        expectedFacts: faithfulness.expectedFacts
      };
    }));

    const score = results.filter((result) => result.passed).length / results.length;
    expect(results, JSON.stringify(results)).toHaveLength(cases.length);
    expect(score).toBeGreaterThanOrEqual(1);
  });
});
