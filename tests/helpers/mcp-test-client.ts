import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { createSupportMcpServer } from '../../src/mcp/server.js';

export async function withMcpTestClient(run: (client: Client) => Promise<void>): Promise<void> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createSupportMcpServer();
  await server.connect(serverTransport);

  const client = new Client({ name: 'mcp-agent-quality-lab-qa', version: '0.1.0' });
  await client.connect(clientTransport);

  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}