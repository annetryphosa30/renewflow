import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { BillingCycle, Vendor, VendorStatus } from '../types';
import type { CreateVendorPayload } from '../api/client';

interface VendorModalProps {
  vendor: Vendor | null;
  onClose: () => void;
  onSave: (payload: CreateVendorPayload, existingId?: string) => Promise<void>;
  onDelete?: (vendorId: string) => Promise<void>;
}

const CATEGORIES = [
  'Infrastructure',
  'Design',
  'Security',
  'Productivity',
  'Analytics',
  'Sales',
  'HR',
  'Finance',
  'Other',
];

export function VendorModal({ vendor, onClose, onSave, onDelete }: VendorModalProps) {
  const isEdit = Boolean(vendor);

  const [name, setName] = useState(vendor?.name ?? '');
  const [category, setCategory] = useState(vendor?.category ?? 'Productivity');
  const [status, setStatus] = useState<VendorStatus>(vendor?.status ?? 'active');
  const [ownerName, setOwnerName] = useState(vendor?.ownerName ?? 'Alex Rivera');
  const [ownerEmail, setOwnerEmail] = useState(vendor?.ownerEmail ?? 'alex.rivera@acme.io');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(vendor?.billingCycle ?? 'annual');
  const [annualCostDollars, setAnnualCostDollars] = useState(
    vendor ? String(Math.round(vendor.annualCostCents / 100)) : ''
  );
  const [renewalDate, setRenewalDate] = useState(
    vendor?.renewalDate ?? new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10)
  );
  const [noticePeriodDays, setNoticePeriodDays] = useState(
    vendor ? String(vendor.noticePeriodDays) : '30'
  );
  const [autoRenew, setAutoRenew] = useState(vendor?.autoRenew ?? true);
  const [contractUrl, setContractUrl] = useState(vendor?.contractUrl ?? '');
  const [notes, setNotes] = useState(vendor?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedCost = Number(annualCostDollars);
    if (Number.isNaN(parsedCost) || parsedCost < 0) {
      setError('Please enter a valid non-negative annual cost.');
      return;
    }

    const parsedNotice = Number(noticePeriodDays);
    if (Number.isNaN(parsedNotice) || parsedNotice < 0) {
      setError('Notice period days must be 0 or greater.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          name: name.trim(),
          category,
          status,
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim(),
          billingCycle,
          annualCostCents: Math.round(parsedCost * 100),
          renewalDate,
          noticePeriodDays: Math.round(parsedNotice),
          autoRenew,
          contractUrl: contractUrl.trim() || null,
          notes: notes.trim() || null,
        },
        vendor?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save vendor');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!vendor || !onDelete) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(vendor.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete vendor');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isEdit ? `Edit ${vendor?.name}` : 'Add New Vendor'}
            </h2>
            <p className="text-xs text-slate-500">
              Changes persist to the RenewFlow database and are immediately visible to Claude via MCP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-name">
                Vendor Name *
              </label>
              <input
                id="vendor-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Figma Enterprise"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-category">
                Category *
              </label>
              <select
                id="vendor-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-cost">
                Annual Cost (USD) *
              </label>
              <input
                id="vendor-cost"
                type="number"
                min="0"
                step="1"
                required
                value={annualCostDollars}
                onChange={(e) => setAnnualCostDollars(e.target.value)}
                placeholder="12000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-renewal">
                Renewal Date *
              </label>
              <input
                id="vendor-renewal"
                type="date"
                required
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-status">
                Status
              </label>
              <select
                id="vendor-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VendorStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="active">Active</option>
                <option value="pending_renewal">Pending Renewal</option>
                <option value="approved">Approved</option>
                <option value="at_risk">At Risk</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-cycle">
                Billing Cycle
              </label>
              <select
                id="vendor-cycle"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
                <option value="one_time">One-Time</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-owner">
                Owner Name *
              </label>
              <input
                id="vendor-owner"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-email">
                Owner Email *
              </label>
              <input
                id="vendor-email"
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-notice">
                Notice Period (Days)
              </label>
              <input
                id="vendor-notice"
                type="number"
                min="0"
                max="365"
                value={noticePeriodDays}
                onChange={(e) => setNoticePeriodDays(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Auto-renews at contract end
              </label>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-contract-url">
              Contract URL
            </label>
            <input
              id="vendor-contract-url"
              type="url"
              value={contractUrl}
              onChange={(e) => setContractUrl(e.target.value)}
              placeholder="https://contracts.acme.io/vendor-2026"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="vendor-notes">
              Contract Notes
            </label>
            <textarea
              id="vendor-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Seat count, discount terms, negotiation reminders..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            {isEdit && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Vendor
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Vendor'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
