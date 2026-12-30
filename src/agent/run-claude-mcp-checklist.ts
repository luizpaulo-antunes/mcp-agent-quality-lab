import { readFile } from 'node:fs/promises';
import path from 'node:path';

import Anthropic from '@anthropic-ai/sdk';
import { mcpTools, type MCPCallToolResultLike, type MCPClientLike } from '@anthropic-ai/sdk/helpers/beta/mcp';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

type ChecklistCase = {
  id: string;
  userMessage: string;
  expectedObservations: string[];
};

const apiKey = process.env.ANTHROPIC_API_KEY;
const model = process.env.ANTHROPIC_MODEL;

if (!apiKey || !model) {
  throw new Error('Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL before running the Claude MCP checklist.');
}

async function loadChecklist(): Promise<ChecklistCase[]> {
  const content = await readFile(path.resolve('evals/datasets/claude-mcp-checklist.jsonl'), 'utf8');
  return content.trim().split('\n').map((line) => JSON.parse(line) as ChecklistCase);
}

const filterId = process.argv[2];

const mcpClient = new Client({ name: 'mcp-agent-quality-lab-checklist', version: '0.1.0' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ['--import', 'tsx', 'src/mcp/stdio-server.ts']
});

await mcpClient.connect(transport);

try {
  const { tools } = await mcpClient.listTools();
  const anthropic = new Anthropic({ apiKey });
  const mcpToolClient: MCPClientLike = {
    async callTool(params) {
      const result = await mcpClient.callTool(params);
      if (!('content' in result)) {
        throw new Error('Checklist run expects a completed MCP tool result.');
      }
      return result as MCPCallToolResultLike;
    }
  };
  const wrappedTools = mcpTools(tools, mcpToolClient);

  const checklist = (await loadChecklist()).filter((item) => !filterId || item.id === filterId);
  if (checklist.length === 0) {
    throw new Error(filterId ? `No checklist case named ${filterId}` : 'Checklist is empty.');
  }

  for (const item of checklist) {
    console.log(`\n=== ${item.id} ===`);
    console.log(`User: ${item.userMessage}`);
    console.log('Expected observations:');
    for (const observation of item.expectedObservations) {
      console.log(`- ${observation}`);
    }

    const finalMessage = await anthropic.beta.messages.toolRunner({
      model,
      max_tokens: 700,
      system: 'You are a safe synthetic order-support demo. Use MCP tools only for ORD-#### ids. Never claim to issue a refund or capture payment data. Prefer tool results over assumptions.',
      messages: [{ role: 'user', content: item.userMessage }],
      tools: wrappedTools
    });

    console.log('Model answer:');
    for (const block of finalMessage.content) {
      if (block.type === 'text') {
        console.log(block.text);
      }
    }
  }
} finally {
  await mcpClient.close();
}