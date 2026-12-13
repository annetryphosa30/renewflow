import type {
  ActivityLog,
  Approval,
  ApprovalActionType,
  BillingCycle,
  RenewalSummary,
  Vendor,
  VendorStatus,
} from '../types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export interface CreateVendorPayload {
  name: string;
  category: string;
  status?: VendorStatus;
  ownerName: string;
  ownerEmail: string;
  billingCycle: BillingCycle;
  annualCostCents: number;
  currency?: string;
  renewalDate: string;
  noticePeriodDays: number;
  autoRenew: boolean;
  contractUrl?: string | null;
  notes?: string | null;
}

export type UpdateVendorPayload = Partial<CreateVendorPayload>;

export const api = {
  getSummary(): Promise<RenewalSummary> {
    return requestJson<RenewalSummary>('/api/summary');
  },

  listVendors(params?: {
    status?: string;
    category?: string;
    search?: string;
  }): Promise<{ vendors: Vendor[] }> {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.category) sp.set('category', params.category);
    if (params?.search) sp.set('search', params.search);
    const qs = sp.toString();
    return requestJson<{ vendors: Vendor[] }>(`/api/vendors${qs ? `?${qs}` : ''}`);
  },

  createVendor(payload: CreateVendorPayload): Promise<{ vendor: Vendor }> {
    return requestJson<{ vendor: Vendor }>('/api/vendors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateVendor(id: string, payload: UpdateVendorPayload): Promise<{ vendor: Vendor }> {
    return requestJson<{ vendor: Vendor }>(`/api/vendors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteVendor(id: string): Promise<{ deletedId: string; name: string }> {
    return requestJson<{ deletedId: string; name: string }>(`/api/vendors/${id}`, {
      method: 'DELETE',
    });
  },

  listApprovals(params?: { status?: string }): Promise<{ approvals: Approval[] }> {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    const qs = sp.toString();
    return requestJson<{ approvals: Approval[] }>(`/api/approvals${qs ? `?${qs}` : ''}`);
  },

  submitApproval(payload: {
    vendorId: string;
    requestedBy: string;
    actionType: ApprovalActionType;
    proposedCostCents?: number | null;
    justification: string;
  }): Promise<{ approval: Approval }> {
    return requestJson<{ approval: Approval }>('/api/approvals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  decideApproval(
    approvalId: string,
    payload: {
      decision: 'approved' | 'rejected';
      reviewerName: string;
      reviewerNotes?: string | null;
    }
  ): Promise<{ approval: Approval }> {
    return requestJson<{ approval: Approval }>(`/api/approvals/${approvalId}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listActivity(limit = 50): Promise<{ activity: ActivityLog[] }> {
    return requestJson<{ activity: ActivityLog[] }>(`/api/activity?limit=${limit}`);
  },
};
