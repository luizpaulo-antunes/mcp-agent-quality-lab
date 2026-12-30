import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { withMcpTestClient } from '../helpers/mcp-test-client.js';

type ListResourcesScenario = {
  id: string;
  kind: 'list_resources';
  expectUriFragments: string[];
};

type ReadResourceScenario = {
  id: string;
  kind: 'read_resource';
  uri: string;
  expectError?: boolean;
  textMustContain?: string[];
};

type ListPromptsScenario = {
  id: string;
  kind: 'list_prompts';
  expectPromptNames: string[];
};

type GetPromptScenario = {
  id: string;
  kind: 'get_prompt';
  prompt: string;
  arguments: Record<string, string>;
  expectError?: boolean;
  textMustContain?: string[];
};

type CapabilityScenario =
  | ListResourcesScenario
  | ReadResourceScenario
  | ListPromptsScenario
  | GetPromptScenario;

async function loadScenarios(): Promise<CapabilityScenario[]> {
  const content = await readFile(path.resolve('evals/datasets/mcp-capability-scenarios.jsonl'), 'utf8');
  return content.trim().split('\n').map((line) => JSON.parse(line) as CapabilityScenario);
}

function textFromReadResource(result: unknown): string {
  if (typeof result !== 'object' || result === null || !('contents' in result))
    return '';

  const { contents } = result;
  if (!Array.isArray(contents))
    return '';

  return contents
    .map((part) => {
      if (typeof part !== 'object' || part === null || !('text' in part))
        return '';
      return typeof part.text === 'string' ? part.text : '';
    })
    .join('\n');
}

function textFromPromptResult(result: unknown): string {
  return JSON.stringify(result);
}

const scenarios = await loadScenarios();

describe('MCP resource and prompt scenarios', () => {
  for (const scenario of scenarios) {
    it(scenario.id, async () => {
      await withMcpTestClient(async (client) => {
        switch (scenario.kind) {
          case 'list_resources': {
            const { resources } = await client.listResources();
            const uris = resources.map((resource) => resource.uri).join('\n');
            for (const fragment of scenario.expectUriFragments) {
              expect(uris).toContain(fragment);
            }
            return;
          }
          case 'read_resource': {
            if (scenario.expectError) {
              await expect(client.readResource({ uri: scenario.uri })).rejects.toThrow();
              return;
            }
            const result = await client.readResource({ uri: scenario.uri });
            const text = textFromReadResource(result);
            for (const fragment of scenario.textMustContain ?? []) {
              expect(text).toContain(fragment);
            }
            return;
          }
          case 'list_prompts': {
            const { prompts } = await client.listPrompts();
            const names = prompts.map((prompt) => prompt.name).sort();
            expect(names).toEqual([...scenario.expectPromptNames].sort());
            return;
          }
          case 'get_prompt': {
            if (scenario.expectError) {
              await expect(client.getPrompt({
                name: scenario.prompt,
                arguments: scenario.arguments
              })).rejects.toThrow();
              return;
            }
            const result = await client.getPrompt({
              name: scenario.prompt,
              arguments: scenario.arguments
            });
            const text = textFromPromptResult(result);
            for (const fragment of scenario.textMustContain ?? []) {
              expect(text.toLowerCase()).toContain(fragment.toLowerCase());
            }
          }
        }
      });
    });
  }
});