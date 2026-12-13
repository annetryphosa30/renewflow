import type { ApprovalStatus, DataChannel, VendorStatus } from '../types';

const VENDOR_STATUS_STYLES: Record<VendorStatus, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  pending_renewal: {
    label: 'Pending Renewal',
    cls: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  approved: { label: 'Approved', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20' },
  at_risk: { label: 'At Risk', cls: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
};

const APPROVAL_STATUS_STYLES: Record<ApprovalStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
};

export function VendorStatusBadge({ status }: { status: VendorStatus }) {
  const cfg = VENDOR_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const cfg = APPROVAL_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function ChannelBadge({ channel }: { channel: DataChannel }) {
  if (channel === 'mcp') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20">
        Claude MCP
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-500/15">
      Web App
    </span>
  );
}
