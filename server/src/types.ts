export type VendorStatus =
  | 'active'
  | 'pending_renewal'
  | 'approved'
  | 'at_risk'
  | 'cancelled';

export type BillingCycle = 'monthly' | 'quarterly' | 'annual' | 'one_time';

export type DataChannel = 'web' | 'mcp' | 'system';

export type ApprovalActionType = 'renew' | 'upgrade' | 'cancel' | 'renegotiate';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Vendor {
  id: string;
  name: string;
  category: string;
  status: VendorStatus;
  ownerName: string;
  ownerEmail: string;
  billingCycle: BillingCycle;
  annualCostCents: number;
  currency: string;
  renewalDate: string; // YYYY-MM-DD
  noticePeriodDays: number;
  autoRenew: boolean;
  contractUrl: string | null;
  notes: string | null;
  source: DataChannel;
  createdAt: string;
  updatedAt: string;
  daysUntilRenewal?: number;
  noticeDeadlineDate?: string;
  noticeDeadlinePassed?: boolean;
}

export interface Approval {
  id: string;
  vendorId: string;
  vendorName?: string;
  requestedBy: string;
  actionType: ApprovalActionType;
  proposedCostCents: number | null;
  justification: string;
  status: ApprovalStatus;
  reviewerName: string | null;
  reviewerNotes: string | null;
  source: DataChannel;
  createdAt: string;
  decidedAt: string | null;
}

export interface ActivityLog {
  id: string;
  vendorId: string | null;
  vendorName: string | null;
  actor: string;
  channel: DataChannel;
  action: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface RenewalSummary {
  totalAnnualSpendCents: number;
  activeVendorCount: number;
  totalVendorCount: number;
  dueWithin30DaysCount: number;
  dueWithin60DaysCount: number;
  dueWithin90DaysCount: number;
  atRiskCount: number;
  pendingApprovalsCount: number;
  mcpCreatedVendorCount: number;
  spendByCategory: Array<{
    category: string;
    annualSpendCents: number;
    vendorCount: number;
  }>;
}

export interface CreateVendorInput {
  name: string;
  category: string;
  status?: VendorStatus;
  ownerName: string;
  ownerEmail: string;
  billingCycle?: BillingCycle;
  annualCostCents: number;
  currency?: string;
  renewalDate: string;
  noticePeriodDays?: number;
  autoRenew?: boolean;
  contractUrl?: string | null;
  notes?: string | null;
}

export interface UpdateVendorInput {
  name?: string;
  category?: string;
  status?: VendorStatus;
  ownerName?: string;
  ownerEmail?: string;
  billingCycle?: BillingCycle;
  annualCostCents?: number;
  currency?: string;
  renewalDate?: string;
  noticePeriodDays?: number;
  autoRenew?: boolean;
  contractUrl?: string | null;
  notes?: string | null;
}

export interface SubmitApprovalInput {
  vendorId: string;
  requestedBy: string;
  actionType: ApprovalActionType;
  proposedCostCents?: number | null;
  justification: string;
}

export interface DecideApprovalInput {
  decision: 'approved' | 'rejected';
  reviewerName: string;
  reviewerNotes?: string | null;
}
