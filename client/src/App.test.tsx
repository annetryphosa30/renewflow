import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const mockSummary = {
  totalAnnualSpendCents: 2880000,
  activeVendorCount: 1,
  totalVendorCount: 1,
  dueWithin30DaysCount: 1,
  dueWithin60DaysCount: 1,
  dueWithin90DaysCount: 1,
  atRiskCount: 0,
  pendingApprovalsCount: 1,
  mcpCreatedVendorCount: 1,
  spendByCategory: [{ category: 'Design', annualSpendCents: 2880000, vendorCount: 1 }],
};

const mockVendors = [
  {
    id: 'v-1',
    name: 'Figma Enterprise',
    category: 'Design',
    status: 'pending_renewal',
    ownerName: 'Maya Lin',
    ownerEmail: 'maya@acme.io',
    billingCycle: 'annual',
    annualCostCents: 2880000,
    currency: 'USD',
    renewalDate: '2027-01-10',
    noticePeriodDays: 30,
    autoRenew: true,
    contractUrl: null,
    notes: '40 seats',
    source: 'mcp',
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    daysUntilRenewal: 28,
    noticeDeadlineDate: '2026-12-11',
    noticeDeadlinePassed: true,
  },
];

const mockApprovals = [
  {
    id: 'a-1',
    vendorId: 'v-1',
    vendorName: 'Figma Enterprise',
    requestedBy: 'Maya Lin',
    actionType: 'renew',
    proposedCostCents: 2640000,
    justification: '8% multi-year discount',
    status: 'pending',
    reviewerName: null,
    reviewerNotes: null,
    source: 'mcp',
    createdAt: '2026-12-13T10:00:00.000Z',
    decidedAt: null,
  },
];

const mockActivity = [
  {
    id: 'act-1',
    vendorId: 'v-1',
    vendorName: 'Figma Enterprise',
    actor: 'Claude (MCP)',
    channel: 'mcp',
    action: 'vendor.created',
    summary: 'Created vendor Figma Enterprise ($28,800/yr)',
    metadata: null,
    createdAt: '2026-12-13T10:00:00.000Z',
  },
];

describe('RenewFlow Dashboard UI', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/summary')) {
          return new Response(JSON.stringify(mockSummary), { status: 200 });
        }
        if (url.includes('/api/vendors')) {
          return new Response(JSON.stringify({ vendors: mockVendors }), { status: 200 });
        }
        if (url.includes('/api/approvals')) {
          return new Response(JSON.stringify({ approvals: mockApprovals }), { status: 200 });
        }
        if (url.includes('/api/activity')) {
          return new Response(JSON.stringify({ activity: mockActivity }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );
  });

  it('renders live KPI cards, MCP-created vendor, and switches tabs', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Figma Enterprise')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/\$28,800/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Zero Embedded AI')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Approvals/i }));
    expect(screen.getByText('Renewal Approval Queue')).toBeInTheDocument();
    expect(screen.getByText('8% multi-year discount')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Connect Claude/i }));
    expect(screen.getByText('Connect Claude via MCP')).toBeInTheDocument();
  });
});
