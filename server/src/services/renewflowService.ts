import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  ActivityLog,
  Approval,
  BillingCycle,
  CreateVendorInput,
  DataChannel,
  DecideApprovalInput,
  RenewalSummary,
  SubmitApprovalInput,
  UpdateVendorInput,
  Vendor,
  VendorStatus,
} from '../types.js';

export interface RequestContext {
  actor: string;
  channel: DataChannel;
}

interface VendorRow {
  id: string;
  name: string;
  category: string;
  status: VendorStatus;
  owner_name: string;
  owner_email: string;
  billing_cycle: BillingCycle;
  annual_cost_cents: number;
  currency: string;
  renewal_date: string;
  notice_period_days: number;
  auto_renew: number;
  contract_url: string | null;
  notes: string | null;
  source: DataChannel;
  created_at: string;
  updated_at: string;
}

interface ApprovalRow {
  id: string;
  vendor_id: string;
  vendor_name?: string;
  requested_by: string;
  action_type: Approval['actionType'];
  proposed_cost_cents: number | null;
  justification: string;
  status: Approval['status'];
  reviewer_name: string | null;
  reviewer_notes: string | null;
  source: DataChannel;
  created_at: string;
  decided_at: string | null;
}

interface ActivityRow {
  id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  actor: string;
  channel: DataChannel;
  action: string;
  summary: string;
  metadata_json: string | null;
  created_at: string;
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

function computeRenewalMeta(renewalDateStr: string, noticePeriodDays: number): {
  daysUntilRenewal: number;
  noticeDeadlineDate: string;
  noticeDeadlinePassed: boolean;
} {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const renewalDate = new Date(`${renewalDateStr}T00:00:00.000Z`);
  const msPerDay = 86_400_000;
  const daysUntilRenewal = Math.round((renewalDate.getTime() - today.getTime()) / msPerDay);

  const noticeDeadline = new Date(renewalDate.getTime() - noticePeriodDays * msPerDay);
  const noticeDeadlineDate = noticeDeadline.toISOString().slice(0, 10);
  const noticeDeadlinePassed = today.getTime() > noticeDeadline.getTime();

  return { daysUntilRenewal, noticeDeadlineDate, noticeDeadlinePassed };
}

function mapVendorRow(row: VendorRow): Vendor {
  const meta = computeRenewalMeta(row.renewal_date, row.notice_period_days);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    status: row.status,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    billingCycle: row.billing_cycle,
    annualCostCents: row.annual_cost_cents,
    currency: row.currency,
    renewalDate: row.renewal_date,
    noticePeriodDays: row.notice_period_days,
    autoRenew: Boolean(row.auto_renew),
    contractUrl: row.contract_url,
    notes: row.notes,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...meta,
  };
}

function mapApprovalRow(row: ApprovalRow): Approval {
  return {
    id: row.id,
    vendorId: row.vendor_id,
    vendorName: row.vendor_name,
    requestedBy: row.requested_by,
    actionType: row.action_type,
    proposedCostCents: row.proposed_cost_cents,
    justification: row.justification,
    status: row.status,
    reviewerName: row.reviewer_name,
    reviewerNotes: row.reviewer_notes,
    source: row.source,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
  };
}

function mapActivityRow(row: ActivityRow): ActivityLog {
  let metadata: Record<string, unknown> | null = null;
  if (row.metadata_json) {
    try {
      metadata = JSON.parse(row.metadata_json) as Record<string, unknown>;
    } catch {
      metadata = null;
    }
  }
  return {
    id: row.id,
    vendorId: row.vendor_id,
    vendorName: row.vendor_name,
    actor: row.actor,
    channel: row.channel,
    action: row.action,
    summary: row.summary,
    metadata,
    createdAt: row.created_at,
  };
}

function formatCurrency(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export class RenewFlowService {
  constructor(private readonly db: DatabaseSync) {}

  private logActivity(params: {
    vendorId: string | null;
    vendorName: string | null;
    actor: string;
    channel: DataChannel;
    action: string;
    summary: string;
    metadata?: Record<string, unknown> | null;
  }): ActivityLog {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const metadataJson = params.metadata ? JSON.stringify(params.metadata) : null;

    this.db
      .prepare(
        `INSERT INTO activity_logs (
          id, vendor_id, vendor_name, actor, channel, action, summary, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.vendorId,
        params.vendorName,
        params.actor,
        params.channel,
        params.action,
        params.summary,
        metadataJson,
        createdAt
      );

    return {
      id,
      vendorId: params.vendorId,
      vendorName: params.vendorName,
      actor: params.actor,
      channel: params.channel,
      action: params.action,
      summary: params.summary,
      metadata: params.metadata ?? null,
      createdAt,
    };
  }

  private resolveVendorRow(idOrName: string): VendorRow {
    const byId = this.db
      .prepare('SELECT * FROM vendors WHERE id = ?')
      .get(idOrName) as VendorRow | undefined;
    if (byId) return byId;

    const exactName = this.db
      .prepare('SELECT * FROM vendors WHERE LOWER(name) = LOWER(?) LIMIT 1')
      .get(idOrName.trim()) as VendorRow | undefined;
    if (exactName) return exactName;

    const partialMatches = this.db
      .prepare('SELECT * FROM vendors WHERE LOWER(name) LIKE LOWER(?) ORDER BY renewal_date ASC LIMIT 2')
      .all(`%${idOrName.trim()}%`) as unknown as VendorRow[];
    if (partialMatches.length === 1) {
      return partialMatches[0];
    }

    throw new NotFoundError(`Vendor not found: "${idOrName}"`);
  }

  listVendors(filters?: {
    status?: VendorStatus;
    category?: string;
    search?: string;
    dueWithinDays?: number;
  }): Vendor[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.status) {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.category) {
      clauses.push('LOWER(category) = LOWER(?)');
      params.push(filters.category);
    }
    if (filters?.search) {
      clauses.push('(LOWER(name) LIKE LOWER(?) OR LOWER(owner_name) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?))');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM vendors ${whereSql} ORDER BY renewal_date ASC, name ASC`)
      .all(...params) as unknown as VendorRow[];

    let vendors = rows.map(mapVendorRow);

    if (filters?.dueWithinDays !== undefined) {
      vendors = vendors.filter(
        (v) =>
          v.status !== 'cancelled' &&
          (v.daysUntilRenewal ?? 9999) <= filters.dueWithinDays!
      );
    }

    return vendors;
  }

  getVendor(idOrName: string): {
    vendor: Vendor;
    approvals: Approval[];
    activity: ActivityLog[];
  } {
    const row = this.resolveVendorRow(idOrName);
    const vendor = mapVendorRow(row);
    const approvals = this.listApprovals({ vendorId: vendor.id });
    const activity = this.listActivity({ vendorId: vendor.id, limit: 20 });
    return { vendor, approvals, activity };
  }

  createVendor(input: CreateVendorInput, ctx: RequestContext): Vendor {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const status = input.status ?? 'active';
    const billingCycle = input.billingCycle ?? 'annual';
    const currency = (input.currency ?? 'USD').toUpperCase();
    const noticePeriodDays = input.noticePeriodDays ?? 30;
    const autoRenew = input.autoRenew ?? true;

    this.db
      .prepare(
        `INSERT INTO vendors (
          id, name, category, status, owner_name, owner_email, billing_cycle,
          annual_cost_cents, currency, renewal_date, notice_period_days, auto_renew,
          contract_url, notes, source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.name.trim(),
        input.category.trim(),
        status,
        input.ownerName.trim(),
        input.ownerEmail.trim(),
        billingCycle,
        Math.round(input.annualCostCents),
        currency,
        input.renewalDate,
        noticePeriodDays,
        autoRenew ? 1 : 0,
        input.contractUrl ?? null,
        input.notes ?? null,
        ctx.channel,
        now,
        now
      );

    this.logActivity({
      vendorId: id,
      vendorName: input.name.trim(),
      actor: ctx.actor,
      channel: ctx.channel,
      action: 'vendor.created',
      summary: `Created vendor ${input.name.trim()} (${formatCurrency(input.annualCostCents, currency)}/yr, renews ${input.renewalDate})`,
      metadata: {
        category: input.category.trim(),
        annualCostCents: Math.round(input.annualCostCents),
        renewalDate: input.renewalDate,
      },
    });

    const created = this.db.prepare('SELECT * FROM vendors WHERE id = ?').get(id) as unknown as VendorRow;
    return mapVendorRow(created);
  }

  updateVendor(idOrName: string, input: UpdateVendorInput, ctx: RequestContext): Vendor {
    const existing = this.resolveVendorRow(idOrName);
    const now = new Date().toISOString();

    const updates: Array<{ col: string; val: string | number | null; field: string }> = [];

    if (input.name !== undefined) updates.push({ col: 'name', val: input.name.trim(), field: 'name' });
    if (input.category !== undefined) updates.push({ col: 'category', val: input.category.trim(), field: 'category' });
    if (input.status !== undefined) updates.push({ col: 'status', val: input.status, field: 'status' });
    if (input.ownerName !== undefined) updates.push({ col: 'owner_name', val: input.ownerName.trim(), field: 'ownerName' });
    if (input.ownerEmail !== undefined) updates.push({ col: 'owner_email', val: input.ownerEmail.trim(), field: 'ownerEmail' });
    if (input.billingCycle !== undefined) updates.push({ col: 'billing_cycle', val: input.billingCycle, field: 'billingCycle' });
    if (input.annualCostCents !== undefined) updates.push({ col: 'annual_cost_cents', val: Math.round(input.annualCostCents), field: 'annualCostCents' });
    if (input.currency !== undefined) updates.push({ col: 'currency', val: input.currency.toUpperCase(), field: 'currency' });
    if (input.renewalDate !== undefined) updates.push({ col: 'renewal_date', val: input.renewalDate, field: 'renewalDate' });
    if (input.noticePeriodDays !== undefined) updates.push({ col: 'notice_period_days', val: input.noticePeriodDays, field: 'noticePeriodDays' });
    if (input.autoRenew !== undefined) updates.push({ col: 'auto_renew', val: input.autoRenew ? 1 : 0, field: 'autoRenew' });
    if (input.contractUrl !== undefined) updates.push({ col: 'contract_url', val: input.contractUrl, field: 'contractUrl' });
    if (input.notes !== undefined) updates.push({ col: 'notes', val: input.notes, field: 'notes' });

    if (updates.length === 0) {
      return mapVendorRow(existing);
    }

    const setClause = [...updates.map((u) => `${u.col} = ?`), 'updated_at = ?'].join(', ');
    const values = [...updates.map((u) => u.val), now, existing.id];

    this.db.prepare(`UPDATE vendors SET ${setClause} WHERE id = ?`).run(...values);

    const updatedName = input.name !== undefined ? input.name.trim() : existing.name;
    const changedFields = updates.map((u) => u.field);

    this.logActivity({
      vendorId: existing.id,
      vendorName: updatedName,
      actor: ctx.actor,
      channel: ctx.channel,
      action: 'vendor.updated',
      summary: `Updated ${updatedName} (${changedFields.join(', ')})`,
      metadata: { changedFields },
    });

    const updated = this.db.prepare('SELECT * FROM vendors WHERE id = ?').get(existing.id) as unknown as VendorRow;
    return mapVendorRow(updated);
  }

  deleteVendor(idOrName: string, ctx: RequestContext): { deletedId: string; name: string } {
    const existing = this.resolveVendorRow(idOrName);
    this.logActivity({
      vendorId: existing.id,
      vendorName: existing.name,
      actor: ctx.actor,
      channel: ctx.channel,
      action: 'vendor.deleted',
      summary: `Deleted vendor ${existing.name}`,
      metadata: { deletedVendorId: existing.id },
    });
    this.db.prepare('DELETE FROM vendors WHERE id = ?').run(existing.id);
    return { deletedId: existing.id, name: existing.name };
  }

  listApprovals(filters?: { status?: Approval['status']; vendorId?: string }): Approval[] {
    const clauses: string[] = [];
    const params: string[] = [];

    if (filters?.status) {
      clauses.push('a.status = ?');
      params.push(filters.status);
    }
    if (filters?.vendorId) {
      clauses.push('a.vendor_id = ?');
      params.push(filters.vendorId);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT a.*, v.name AS vendor_name
         FROM approvals a
         JOIN vendors v ON v.id = a.vendor_id
         ${whereSql}
         ORDER BY CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END, a.created_at DESC`
      )
      .all(...params) as unknown as ApprovalRow[];

    return rows.map(mapApprovalRow);
  }

  submitApproval(input: SubmitApprovalInput, ctx: RequestContext): Approval {
    const vendor = this.resolveVendorRow(input.vendorId);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO approvals (
          id, vendor_id, requested_by, action_type, proposed_cost_cents,
          justification, status, reviewer_name, reviewer_notes, source, created_at, decided_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, ?, NULL)`
      )
      .run(
        id,
        vendor.id,
        input.requestedBy.trim(),
        input.actionType,
        input.proposedCostCents ?? null,
        input.justification.trim(),
        ctx.channel,
        now
      );

    if (vendor.status === 'active') {
      this.db
        .prepare('UPDATE vendors SET status = ?, updated_at = ? WHERE id = ?')
        .run('pending_renewal', now, vendor.id);
    }

    const proposedStr =
      input.proposedCostCents !== undefined && input.proposedCostCents !== null
        ? ` at ${formatCurrency(input.proposedCostCents, vendor.currency)}/yr`
        : '';

    this.logActivity({
      vendorId: vendor.id,
      vendorName: vendor.name,
      actor: ctx.actor,
      channel: ctx.channel,
      action: 'approval.submitted',
      summary: `Submitted ${input.actionType} approval for ${vendor.name}${proposedStr}`,
      metadata: {
        approvalId: id,
        actionType: input.actionType,
        proposedCostCents: input.proposedCostCents ?? null,
      },
    });

    const created = this.db
      .prepare(
        `SELECT a.*, v.name AS vendor_name
         FROM approvals a JOIN vendors v ON v.id = a.vendor_id
         WHERE a.id = ?`
      )
      .get(id) as unknown as ApprovalRow;
    return mapApprovalRow(created);
  }

  decideApproval(approvalId: string, input: DecideApprovalInput, ctx: RequestContext): Approval {
    const row = this.db
      .prepare(
        `SELECT a.*, v.name AS vendor_name
         FROM approvals a JOIN vendors v ON v.id = a.vendor_id
         WHERE a.id = ?`
      )
      .get(approvalId) as ApprovalRow | undefined;

    if (!row) {
      throw new NotFoundError(`Approval request not found: "${approvalId}"`);
    }
    if (row.status !== 'pending') {
      throw new ConflictError(`Approval "${approvalId}" has already been ${row.status}`);
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE approvals
         SET status = ?, reviewer_name = ?, reviewer_notes = ?, decided_at = ?
         WHERE id = ?`
      )
      .run(
        input.decision,
        input.reviewerName.trim(),
        input.reviewerNotes ?? null,
        now,
        approvalId
      );

    if (input.decision === 'approved') {
      const nextVendorStatus: VendorStatus =
        row.action_type === 'cancel' ? 'cancelled' : 'approved';
      if (row.proposed_cost_cents !== null && row.action_type !== 'cancel') {
        this.db
          .prepare('UPDATE vendors SET status = ?, annual_cost_cents = ?, updated_at = ? WHERE id = ?')
          .run(nextVendorStatus, row.proposed_cost_cents, now, row.vendor_id);
      } else {
        this.db
          .prepare('UPDATE vendors SET status = ?, updated_at = ? WHERE id = ?')
          .run(nextVendorStatus, now, row.vendor_id);
      }
    } else {
      this.db
        .prepare('UPDATE vendors SET status = ?, updated_at = ? WHERE id = ?')
        .run('at_risk', now, row.vendor_id);
    }

    this.logActivity({
      vendorId: row.vendor_id,
      vendorName: row.vendor_name ?? null,
      actor: ctx.actor,
      channel: ctx.channel,
      action: input.decision === 'approved' ? 'approval.approved' : 'approval.rejected',
      summary: `${input.decision === 'approved' ? 'Approved' : 'Rejected'} ${row.action_type} request for ${row.vendor_name ?? row.vendor_id}`,
      metadata: {
        approvalId,
        decision: input.decision,
        reviewerName: input.reviewerName.trim(),
      },
    });

    const updated = this.db
      .prepare(
        `SELECT a.*, v.name AS vendor_name
         FROM approvals a JOIN vendors v ON v.id = a.vendor_id
         WHERE a.id = ?`
      )
      .get(approvalId) as unknown as ApprovalRow;
    return mapApprovalRow(updated);
  }

  getRenewalSummary(): RenewalSummary {
    const vendors = this.listVendors();
    const nonCancelled = vendors.filter((v) => v.status !== 'cancelled');

    const totalAnnualSpendCents = nonCancelled.reduce(
      (sum, v) => sum + v.annualCostCents,
      0
    );

    const dueWithin30DaysCount = nonCancelled.filter(
      (v) => (v.daysUntilRenewal ?? 9999) <= 30
    ).length;
    const dueWithin60DaysCount = nonCancelled.filter(
      (v) => (v.daysUntilRenewal ?? 9999) <= 60
    ).length;
    const dueWithin90DaysCount = nonCancelled.filter(
      (v) => (v.daysUntilRenewal ?? 9999) <= 90
    ).length;

    const atRiskCount = nonCancelled.filter(
      (v) => v.status === 'at_risk' || v.noticeDeadlinePassed
    ).length;

    const pendingRow = this.db
      .prepare("SELECT COUNT(*) AS count FROM approvals WHERE status = 'pending'")
      .get() as { count: number };

    const mcpCreatedVendorCount = vendors.filter((v) => v.source === 'mcp').length;

    const categoryMap = new Map<string, { annualSpendCents: number; vendorCount: number }>();
    for (const v of nonCancelled) {
      const entry = categoryMap.get(v.category) ?? { annualSpendCents: 0, vendorCount: 0 };
      entry.annualSpendCents += v.annualCostCents;
      entry.vendorCount += 1;
      categoryMap.set(v.category, entry);
    }

    const spendByCategory = Array.from(categoryMap.entries())
      .map(([category, data]) => ({
        category,
        annualSpendCents: data.annualSpendCents,
        vendorCount: data.vendorCount,
      }))
      .sort((a, b) => b.annualSpendCents - a.annualSpendCents);

    return {
      totalAnnualSpendCents,
      activeVendorCount: nonCancelled.length,
      totalVendorCount: vendors.length,
      dueWithin30DaysCount,
      dueWithin60DaysCount,
      dueWithin90DaysCount,
      atRiskCount,
      pendingApprovalsCount: pendingRow.count,
      mcpCreatedVendorCount,
      spendByCategory,
    };
  }

  listActivity(filters?: {
    vendorId?: string;
    channel?: DataChannel;
    limit?: number;
  }): ActivityLog[] {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.vendorId) {
      clauses.push('vendor_id = ?');
      params.push(filters.vendorId);
    }
    if (filters?.channel) {
      clauses.push('channel = ?');
      params.push(filters.channel);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limit = Math.min(Math.max(filters?.limit ?? 50, 1), 200);
    params.push(limit);

    const rows = this.db
      .prepare(`SELECT * FROM activity_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`)
      .all(...params) as unknown as ActivityRow[];

    return rows.map(mapActivityRow);
  }
}
