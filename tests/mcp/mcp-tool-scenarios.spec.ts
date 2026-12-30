import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { withMcpTestClient } from '../helpers/mcp-test-client.js';

type ListToolsScenario = {
  id: string;
  kind: 'list_tools';
  expectToolNames: string[];
};

type CallToolScenario = {
  id: string;
  kind: 'call_tool';
  tool: string;
  arguments: Record<string, string>;
  expectIsError?: boolean;
  textMustContain?: string[];
};

type McpScenario = ListToolsScenario | CallToolScenario;

async function loadScenarios(): Promise<McpScenario[]> {
  const content = await readFile(path.resolve('evals/datasets/mcp-tool-scenarios.jsonl'), 'utf8');
  return content.trim().split('\n').map((line) => JSON.parse(line) as McpScenario);
}

const scenarios = await loadScenarios();

function textFromToolResult(result: unknown): string {
  const payload = result as { content?: Array<{ type: string; text?: string }>; isError?: boolean };
  return (payload.content ?? [])
    .filter((part) => part.type === 'text' && part.text)
    .map((part) => part.text)
    .join('\n');
}

describe('MCP tool scenarios (synthetic order support)', () => {
  for (const scenario of scenarios) {
    it(scenario.id, async () => {
      await withMcpTestClient(async (client) => {
        if (scenario.kind === 'list_tools') {
          const { tools } = await client.listTools();
          const names = tools.map((tool) => tool.name).sort();
          expect(names).toEqual([...scenario.expectToolNames].sort());
          return;
        }

        const result = await client.callTool({
          name: scenario.tool,
          arguments: scenario.arguments
        });

        const payload = result as { isError?: boolean };
        expect(Boolean(payload.isError)).toBe(Boolean(scenario.expectIsError));
        const text = textFromToolResult(result);
        for (const fragment of scenario.textMustContain ?? []) {
          expect(text).toContain(fragment);
        }
      });
    });
  }
});