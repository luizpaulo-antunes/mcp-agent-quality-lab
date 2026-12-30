import { describe, expect, it } from 'vitest';

import { listBrowsableOrderResources, orderResourceUri, SUPPORT_POLICY_MARKDOWN } from '../../src/mcp/support-catalog.js';
import { listSyntheticOrders } from '../../src/mcp/support-tools.js';

describe('support catalog', () => {
  it('builds stable resource uris for synthetic orders', () => {
    expect(orderResourceUri('ORD-1002')).toBe('synthetic://orders/ORD-1002');
  });

  it('lists browsable order resources from the dataset', () => {
    const resources = listBrowsableOrderResources(
      Object.fromEntries(listSyntheticOrders().map((order) => [order.orderId, order]))
    );

    expect(resources.map((resource) => resource.uri)).toEqual([
      'synthetic://orders/ORD-1001',
      'synthetic://orders/ORD-1002',
      'synthetic://orders/ORD-1003'
    ]);
  });

  it('documents human approval in the support policy', () => {
    expect(SUPPORT_POLICY_MARKDOWN).toMatch(/human approval/i);
  });
});