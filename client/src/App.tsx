import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Layers,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api, type CreateVendorPayload } from './api/client';
import { ApprovalModal } from './components/ApprovalModal';
import { McpConnectModal } from './components/McpConnectModal';
import {
  ApprovalStatusBadge,
  ChannelBadge,
  VendorStatusBadge,
} from './components/StatusBadge';
import { VendorModal } from './components/VendorModal';
import type {
  ActivityLog,
  Approval,
  ApprovalActionType,
  RenewalSummary,
  Vendor,
} from './types';
import {
  formatCurrency,
  formatDaysUntil,
  formatRelativeDate,
} from './utils/format';

type TabId = 'overview' | 'vendors' | 'approvals' | 'activity';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [summary, setSummary] = useState<RenewalSummary | null>(null);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [creatingVendor, setCreatingVendor] = useState(false);
  const [approvalTarget, setApprovalTarget] = useState<Vendor | null>(null);
  const [showMcpModal, setShowMcpModal] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [sumRes, venRes, appRes, actRes] = await Promise.all([
        api.getSummary(),
        api.listVendors(),
        api.listApprovals(),
        api.listActivity(50),
      ]);
      setSummary(sumRes);
      setVendors(venRes.vendors);
      setApprovals(appRes.approvals);
      setActivity(actRes.activity);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load RenewFlow data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const categories = useMemo(() => {
    const set = new Set(vendors.map((v) => v.category));
    return Array.from(set).sort();
  }, [vendors]);

  const filteredVendors = useMemo(() => {
    return vendors.filter((v) => {
      if (statusFilter && v.status !== statusFilter) return false;
      if (categoryFilter && v.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          v.name.toLowerCase().includes(q) ||
          v.ownerName.toLowerCase().includes(q) ||
          v.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [vendors, statusFilter, categoryFilter, searchQuery]);

  const upcomingRenewals = useMemo(
    () =>
      vendors
        .filter((v) => v.status !== 'cancelled')
        .slice(0, 6),
    [vendors]
  );

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'pending'),
    [approvals]
  );

  async function handleSaveVendor(payload: CreateVendorPayload, existingId?: string) {
    if (existingId) {
      await api.updateVendor(existingId, payload);
    } else {
      await api.createVendor(payload);
    }
    await loadAll(true);
  }

  async function handleDeleteVendor(vendorId: string) {
    await api.deleteVendor(vendorId);
    await loadAll(true);
  }

  async function handleSubmitApproval(payload: {
    vendorId: string;
    requestedBy: string;
    actionType: ApprovalActionType;
    proposedCostCents: number | null;
    justification: string;
  }) {
    await api.submitApproval(payload);
    await loadAll(true);
  }

  async function handleDecideApproval(
    approvalId: string,
    decision: 'approved' | 'rejected'
  ) {
    await api.decideApproval(approvalId, {
      decision,
      reviewerName: 'Alex Rivera (Finance)',
      reviewerNotes:
        decision === 'approved'
          ? 'Approved via RenewFlow dashboard'
          : 'Rejected via RenewFlow dashboard',
    });
    await loadAll(true);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  RenewFlow
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Zero Embedded AI
                </span>
              </div>
              <p className="text-xs text-slate-500">
                SaaS Vendor &amp; Renewal Control · Powered by Claude MCP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowMcpModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100"
            >
              <Plug className="h-3.5 w-3.5" />
              Connect Claude (MCP)
            </button>
            <button
              type="button"
              onClick={() => void loadAll(true)}
              disabled={refreshing}
              title="Refresh from database"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setCreatingVendor(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Vendor
            </button>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 px-4 sm:px-6">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'vendors', label: `Vendors (${vendors.length})` },
              {
                id: 'approvals',
                label: `Approvals${pendingApprovals.length > 0 ? ` (${pendingApprovals.length})` : ''}`,
              },
              { id: 'activity', label: 'Activity Log' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadAll(true)}
              className="font-semibold underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && summary && (
              <div className="space-y-6">
                {/* KPI Cards */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>Annual SaaS Spend</span>
                      <CreditCard className="h-4 w-4 text-indigo-600" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">
                      {formatCurrency(summary.totalAnnualSpendCents)}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Across {summary.activeVendorCount} active vendors
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>Due Within 30 Days</span>
                      <CalendarClock className="h-4 w-4 text-amber-600" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">
                      {summary.dueWithin30DaysCount}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {summary.dueWithin60DaysCount} due in 60d · {summary.dueWithin90DaysCount} due in 90d
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>Pending Approvals</span>
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">
                      {summary.pendingApprovalsCount}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {summary.atRiskCount} at-risk or past notice window
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>Created via Claude MCP</span>
                      <Plug className="h-4 w-4 text-violet-600" />
                    </div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">
                      {summary.mcpCreatedVendorCount}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Synced live over Streamable HTTP
                    </div>
                  </div>
                </div>

                {/* Two-column layout: Upcoming Renewals + Category Spend & Recent Activity */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Upcoming Renewals
                        </h2>
                        <p className="text-xs text-slate-500">
                          Click any vendor to edit contract terms or request renewal approval.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('vendors')}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        View all →
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {upcomingRenewals.map((v) => {
                        const due = formatDaysUntil(v.daysUntilRenewal);
                        return (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingVendor(v)}
                                  className="font-semibold text-slate-900 hover:text-indigo-600 text-left"
                                >
                                  {v.name}
                                </button>
                                <VendorStatusBadge status={v.status} />
                                {v.source === 'mcp' && <ChannelBadge channel="mcp" />}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span>{v.category}</span>
                                <span>·</span>
                                <span>Owner: {v.ownerName}</span>
                                {v.noticeDeadlinePassed && (
                                  <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                                    <AlertTriangle className="h-3 w-3" />
                                    Notice deadline passed ({v.noticeDeadlineDate})
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-right">
                                <div className="text-sm font-semibold text-slate-900">
                                  {formatCurrency(v.annualCostCents, v.currency)}
                                  <span className="text-xs font-normal text-slate-500">/yr</span>
                                </div>
                                <div
                                  className={`text-xs font-medium ${
                                    due.tone === 'danger'
                                      ? 'text-rose-600'
                                      : due.tone === 'warn'
                                        ? 'text-amber-600'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {v.renewalDate} ({due.label})
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditingVendor(v)}
                                aria-label={`Edit ${v.name}`}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-white hover:text-indigo-600"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-6">
                    {/* Spend by Category */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Spend by Category
                      </h2>
                      <div className="mt-4 space-y-3">
                        {summary.spendByCategory.map((cat) => {
                          const pct =
                            summary.totalAnnualSpendCents > 0
                              ? Math.round(
                                  (cat.annualSpendCents / summary.totalAnnualSpendCents) * 100
                                )
                              : 0;
                          return (
                            <div key={cat.category}>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-700">
                                  {cat.category}{' '}
                                  <span className="text-slate-400">({cat.vendorCount})</span>
                                </span>
                                <span className="font-semibold text-slate-900">
                                  {formatCurrency(cat.annualSpendCents)}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-indigo-600"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Recent Activity */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-900">
                          Recent Activity
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('activity')}
                          className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          View all →
                        </button>
                      </div>
                      <div className="mt-3 space-y-3">
                        {activity.slice(0, 5).map((item) => (
                          <div key={item.id} className="text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <ChannelBadge channel={item.channel} />
                              <span className="text-[11px] text-slate-400">
                                {formatRelativeDate(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-700">{item.summary}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VENDORS TAB */}
            {activeTab === 'vendors' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="relative min-w-[240px] flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search vendors, owners, or categories..."
                      className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                    >
                      <option value="">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="pending_renewal">Pending Renewal</option>
                      <option value="approved">Approved</option>
                      <option value="at_risk">At Risk</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <select
                      aria-label="Filter by category"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                    >
                      <option value="">All Categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3.5">Vendor</th>
                          <th className="px-5 py-3.5">Category</th>
                          <th className="px-5 py-3.5">Owner</th>
                          <th className="px-5 py-3.5">Annual Cost</th>
                          <th className="px-5 py-3.5">Renewal Date</th>
                          <th className="px-5 py-3.5">Status</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredVendors.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                              No vendors match your current filters.
                            </td>
                          </tr>
                        ) : (
                          filteredVendors.map((v) => {
                            const due = formatDaysUntil(v.daysUntilRenewal);
                            return (
                              <tr key={v.id} className="hover:bg-slate-50/70">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900">{v.name}</span>
                                    {v.source === 'mcp' && <ChannelBadge channel="mcp" />}
                                  </div>
                                  {v.notes && (
                                    <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500">
                                      {v.notes}
                                    </p>
                                  )}
                                </td>
                                <td className="px-5 py-3.5 text-slate-600">{v.category}</td>
                                <td className="px-5 py-3.5">
                                  <div className="text-slate-900">{v.ownerName}</div>
                                  <div className="text-xs text-slate-500">{v.ownerEmail}</div>
                                </td>
                                <td className="px-5 py-3.5 font-semibold text-slate-900">
                                  {formatCurrency(v.annualCostCents, v.currency)}
                                </td>
                                <td className="px-5 py-3.5">
                                  <div className="text-slate-900">{v.renewalDate}</div>
                                  <div className="text-xs text-slate-500">
                                    {due.label} · {v.noticePeriodDays}d notice
                                  </div>
                                </td>
                                <td className="px-5 py-3.5">
                                  <VendorStatusBadge status={v.status} />
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setApprovalTarget(v)}
                                      className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                    >
                                      Request Approval
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingVendor(v)}
                                      className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* APPROVALS TAB */}
            {activeTab === 'approvals' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-base font-semibold text-slate-900">
                      Renewal Approval Queue
                    </h2>
                    <p className="text-xs text-slate-500">
                      Review renewal, renegotiation, upgrade, and cancellation requests submitted via Web or Claude MCP.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {approvals.length === 0 ? (
                      <div className="px-5 py-10 text-center text-sm text-slate-500">
                        No approval requests yet.
                      </div>
                    ) : (
                      approvals.map((appItem) => (
                        <div
                          key={appItem.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">
                                {appItem.vendorName ?? appItem.vendorId}
                              </span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium uppercase text-slate-700">
                                {appItem.actionType}
                              </span>
                              <ApprovalStatusBadge status={appItem.status} />
                              <ChannelBadge channel={appItem.source} />
                            </div>
                            <p className="text-sm text-slate-700">{appItem.justification}</p>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              <span>Requested by {appItem.requestedBy}</span>
                              {appItem.proposedCostCents !== null && (
                                <span>
                                  Proposed: {formatCurrency(appItem.proposedCostCents)}/yr
                                </span>
                              )}
                              <span>{formatRelativeDate(appItem.createdAt)}</span>
                              {appItem.reviewerName && (
                                <span>
                                  Reviewed by {appItem.reviewerName}
                                  {appItem.reviewerNotes ? ` — "${appItem.reviewerNotes}"` : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          {appItem.status === 'pending' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleDecideApproval(appItem.id, 'rejected')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDecideApproval(appItem.id, 'approved')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ACTIVITY TAB */}
            {activeTab === 'activity' && (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
                  <Activity className="h-4 w-4 text-indigo-600" />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Audit &amp; Activity History
                    </h2>
                    <p className="text-xs text-slate-500">
                      Complete persisted log of every vendor edit and approval decision from Web and Claude MCP.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {activity.length === 0 ? (
                    <div className="px-5 py-10 text-center text-sm text-slate-500">
                      No activity recorded yet.
                    </div>
                  ) : (
                    activity.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <ChannelBadge channel={entry.channel} />
                            <span className="text-xs font-semibold text-slate-900">
                              {entry.actor}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                              {entry.action}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700">{entry.summary}</p>
                        </div>
                        <span className="text-xs text-slate-400">
                          {formatRelativeDate(entry.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {(creatingVendor || editingVendor) && (
        <VendorModal
          vendor={editingVendor}
          onClose={() => {
            setCreatingVendor(false);
            setEditingVendor(null);
          }}
          onSave={handleSaveVendor}
          onDelete={editingVendor ? handleDeleteVendor : undefined}
        />
      )}

      {approvalTarget && (
        <ApprovalModal
          vendor={approvalTarget}
          onClose={() => setApprovalTarget(null)}
          onSubmit={handleSubmitApproval}
        />
      )}

      {showMcpModal && <McpConnectModal onClose={() => setShowMcpModal(false)} />}
    </div>
  );
}
