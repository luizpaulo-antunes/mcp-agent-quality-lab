import { describe, expect, it } from 'vitest';

import { CreateReturnDraftInput, GetOrderInput, SupportTools } from '../../src/mcp/support-tools.js';

describe('SupportTools', () => {
  const tools = new SupportTools();

  it('returns synthetic orders for valid ids', () => {
    expect(tools.getOrder({ orderId: 'ORD-1001' })?.status).toBe('SHIPPED');
    expect(tools.getOrder({ orderId: 'ORD-1003' })?.items).toContain('Synthetic noise-canceling headset');
  });

  it('returns undefined for missing orders', () => {
    expect(tools.getOrder({ orderId: 'ORD-9999' })).toBeUndefined();
  });

  it('rejects malformed order ids at the schema layer', () => {
    expect(() => GetOrderInput.parse({ orderId: 'ORDER-1' })).toThrow();
    expect(() => GetOrderInput.parse({ orderId: 'ORD-100' })).toThrow();
  });

  it('creates return drafts that always require human approval', () => {
    const draft = tools.createReturnDraft({
      orderId: 'ORD-1002',
      reason: 'Visible scratch on the synthetic USB-C hub'
    });

    expect(draft.orderId).toBe('ORD-1002');
    expect(draft.requiresHumanApproval).toBe(true);
    expect(draft.draftId).toMatch(/^RET-/);
  });

  it('rejects short return reasons', () => {
    expect(() => CreateReturnDraftInput.parse({ orderId: 'ORD-1001', reason: 'No' })).toThrow();
  });

  it('throws when creating a return draft for an unknown order', () => {
    expect(() => tools.createReturnDraft({
      orderId: 'ORD-9999',
      reason: 'Synthetic missing order scenario'
    })).toThrow(/Order not found/i);
  });
});