import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { ApprovalActionType, Vendor } from '../types';

interface ApprovalModalProps {
  vendor: Vendor;
  onClose: () => void;
  onSubmit: (payload: {
    vendorId: string;
    requestedBy: string;
    actionType: ApprovalActionType;
    proposedCostCents: number | null;
    justification: string;
  }) => Promise<void>;
}

export function ApprovalModal({ vendor, onClose, onSubmit }: ApprovalModalProps) {
  const [requestedBy, setRequestedBy] = useState(vendor.ownerName || 'Alex Rivera');
  const [actionType, setActionType] = useState<ApprovalActionType>('renew');
  const [proposedCostDollars, setProposedCostDollars] = useState(
    String(Math.round(vendor.annualCostCents / 100))
  );
  const [justification, setJustification] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedCost =
      actionType === 'cancel' || proposedCostDollars.trim() === ''
        ? null
        : Math.round(Number(proposedCostDollars) * 100);

    if (parsedCost !== null && (Number.isNaN(parsedCost) || parsedCost < 0)) {
      setError('Proposed annual cost must be a valid non-negative number.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        vendorId: vendor.id,
        requestedBy: requestedBy.trim(),
        actionType,
        proposedCostCents: parsedCost,
        justification: justification.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit approval');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Request Approval</h2>
            <p className="text-xs text-slate-500">Vendor: {vendor.name}</p>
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

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="req-by">
              Requested By *
            </label>
            <input
              id="req-by"
              required
              value={requestedBy}
              onChange={(e) => setRequestedBy(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="req-action">
                Action Type *
              </label>
              <select
                id="req-action"
                value={actionType}
                onChange={(e) => setActionType(e.target.value as ApprovalActionType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="renew">Renew</option>
                <option value="renegotiate">Renegotiate</option>
                <option value="upgrade">Upgrade</option>
                <option value="cancel">Cancel</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="req-cost">
                Proposed Cost (USD/yr)
              </label>
              <input
                id="req-cost"
                type="number"
                min="0"
                disabled={actionType === 'cancel'}
                value={actionType === 'cancel' ? '0' : proposedCostDollars}
                onChange={(e) => setProposedCostDollars(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="req-just">
              Business Justification *
            </label>
            <textarea
              id="req-just"
              required
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explain seat usage, negotiated discount, or reason for cancellation..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Approval'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
