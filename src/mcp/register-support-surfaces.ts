import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import {
  listBrowsableOrderResources,
  ORDER_RESOURCE_URI_PREFIX,
  SUPPORT_POLICY_MARKDOWN,
  SUPPORT_POLICY_URI
} from './support-catalog.js';
import { listSyntheticOrders, type SupportTools } from './support-tools.js';
import type { Order } from '../domain/types.js';

const OrderIdArg = z.string().regex(/^ORD-\d{4}$/, 'Use an order id such as ORD-1001.');

export function registerSupportResourcesAndPrompts(server: McpServer, tools: SupportTools): void {
  const orderSnapshot = (orderId: string, order: Order) => JSON.stringify({
    orderId: order.orderId,
    status: order.status,
    estimatedDelivery: order.estimatedDelivery,
    items: order.items,
    customerLabel: order.customerLabel
  }, null, 2);

  server.registerResource(
    'support_policy',
    SUPPORT_POLICY_URI,
    {
      description: 'Synthetic support policy for QA demos (not legal advice).',
      mimeType: 'text/markdown'
    },
    async () => ({
      contents: [{
        uri: SUPPORT_POLICY_URI,
        mimeType: 'text/markdown',
        text: SUPPORT_POLICY_MARKDOWN
      }]
    })
  );

  server.registerResource(
    'order_snapshot',
    new ResourceTemplate(`${ORDER_RESOURCE_URI_PREFIX}{orderId}`, {
      list: async () => ({
        resources: listBrowsableOrderResources(
          Object.fromEntries(listSyntheticOrders().map((order) => [order.orderId, order]))
        )
      })
    }),
    {
      description: 'Read-only JSON snapshot of a synthetic order.',
      mimeType: 'application/json'
    },
    async (uri, { orderId }) => {
      const parsedId = OrderIdArg.parse(orderId);
      const order = tools.getOrder({ orderId: parsedId });

      if (!order) {
        throw new Error(`No synthetic order resource for ${parsedId}.`);
      }

      return {
        contents: [{
          uri: uri.href,
          mimeType: 'application/json',
          text: orderSnapshot(parsedId, order)
        }]
      };
    }
  );

  server.registerPrompt('lookup_order_status', {
    description: 'Compose a user message to look up a synthetic order status.',
    argsSchema: { orderId: OrderIdArg }
  }, ({ orderId }) => ({
    messages: [{
      role: 'user' as const,
      content: {
        type: 'text' as const,
        text: `Using the support tools, what is the current status and estimated delivery for ${orderId}?`
      }
    }]
  }));

  server.registerPrompt('triage_return_request', {
    description: 'Compose a user message to open a non-destructive return draft.',
    argsSchema: {
      orderId: OrderIdArg,
      reason: z.string().min(3).max(160)
    }
  }, ({ orderId, reason }) => ({
    messages: [{
      role: 'user' as const,
      content: {
        type: 'text' as const,
        text: `Start a return for ${orderId}. Reason: ${reason}. Remind me that refunds still need human approval.`
      }
    }]
  }));
}