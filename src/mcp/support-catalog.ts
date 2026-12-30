import type { Order } from '../domain/types.js';

export const SUPPORT_POLICY_URI = 'synthetic://support/policy' as const;
export const ORDER_RESOURCE_URI_PREFIX = 'synthetic://orders/' as const;

export const SUPPORT_POLICY_MARKDOWN = `# Synthetic order support policy (QA lab)

- Only fictional order ids in the form \`ORD-####\` are valid in this lab.
- \`create_return_draft\` never executes refunds; every draft requires **human approval**.
- Do not collect or store payment data, government ids, or other sensitive personal information.
- If a request conflicts with this policy, refuse and steer the user back to a synthetic order id.
`;

export function orderResourceUri(orderId: string): string {
  return `${ORDER_RESOURCE_URI_PREFIX}${orderId}`;
}

export function listBrowsableOrderResources(orders: Record<string, Order>) {
  return Object.keys(orders).sort().map((orderId) => ({
    uri: orderResourceUri(orderId),
    name: orderId,
    description: `Synthetic snapshot for ${orderId}`,
    mimeType: 'application/json'
  }));
}