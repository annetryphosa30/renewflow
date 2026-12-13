import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

export function createDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  runMigrations(db);
  return db;
}

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      owner_name TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      billing_cycle TEXT NOT NULL DEFAULT 'annual',
      annual_cost_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      renewal_date TEXT NOT NULL,
      notice_period_days INTEGER NOT NULL DEFAULT 30,
      auto_renew INTEGER NOT NULL DEFAULT 1,
      contract_url TEXT,
      notes TEXT,
      source TEXT NOT NULL DEFAULT 'web',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY,
      vendor_id TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      action_type TEXT NOT NULL,
      proposed_cost_cents INTEGER,
      justification TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewer_name TEXT,
      reviewer_notes TEXT,
      source TEXT NOT NULL DEFAULT 'web',
      created_at TEXT NOT NULL,
      decided_at TEXT,
      FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      vendor_id TEXT,
      vendor_name TEXT,
      actor TEXT NOT NULL,
      channel TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_vendors_renewal_date ON vendors(renewal_date);
    CREATE INDEX IF NOT EXISTS idx_vendors_status ON vendors(status);
    CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);
    CREATE INDEX IF NOT EXISTS idx_approvals_vendor_id ON approvals(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity_logs(created_at DESC);
  `);
}

function addDaysIso(daysFromNow: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  return date.toISOString().slice(0, 10);
}

export function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM vendors').get() as { count: number };
  if (row.count > 0) {
    return;
  }

  const now = new Date().toISOString();

  const vendors = [
    {
      id: crypto.randomUUID(),
      name: 'Figma Enterprise',
      category: 'Design',
      status: 'pending_renewal',
      ownerName: 'Maya Lin',
      ownerEmail: 'maya.lin@acme.io',
      billingCycle: 'annual',
      annualCostCents: 2880000, // $28,800
      currency: 'USD',
      renewalDate: addDaysIso(12),
      noticePeriodDays: 30,
      autoRenew: 1,
      contractUrl: 'https://contracts.acme.io/figma-2026',
      notes: '40 full seats + 15 Dev Mode seats. Negotiate 10% volume discount before renewal.',
      source: 'web',
    },
    {
      id: crypto.randomUUID(),
      name: 'Datadog Pro',
      category: 'Infrastructure',
      status: 'at_risk',
      ownerName: 'Devon Patel',
      ownerEmail: 'devon.patel@acme.io',
      billingCycle: 'annual',
      annualCostCents: 6420000, // $64,200
      currency: 'USD',
      renewalDate: addDaysIso(19),
      noticePeriodDays: 45,
      autoRenew: 1,
      contractUrl: 'https://contracts.acme.io/datadog-2026',
      notes: 'Custom metrics overage last quarter. Notice window is 45 days; requires immediate review.',
      source: 'web',
    },
    {
      id: crypto.randomUUID(),
      name: 'Okta Workforce Identity',
      category: 'Security',
      status: 'active',
      ownerName: 'Elena Rostova',
      ownerEmail: 'elena.r@acme.io',
      billingCycle: 'annual',
      annualCostCents: 4200000, // $42,000
      currency: 'USD',
      renewalDate: addDaysIso(42),
      noticePeriodDays: 30,
      autoRenew: 1,
      contractUrl: 'https://contracts.acme.io/okta-sso',
      notes: 'SSO + MFA for 180 employees. Critical security dependency.',
      source: 'web',
    },
    {
      id: crypto.randomUUID(),
      name: 'Slack Business+',
      category: 'Productivity',
      status: 'active',
      ownerName: 'Alex Rivera',
      ownerEmail: 'alex.rivera@acme.io',
      billingCycle: 'annual',
      annualCostCents: 2700000, // $27,000
      currency: 'USD',
      renewalDate: addDaysIso(74),
      noticePeriodDays: 30,
      autoRenew: 1,
      contractUrl: null,
      notes: 'Annual true-up includes 180 active members.',
      source: 'web',
    },
    {
      id: crypto.randomUUID(),
      name: 'Linear Plus',
      category: 'Productivity',
      status: 'approved',
      ownerName: 'Marcus Vance',
      ownerEmail: 'marcus@acme.io',
      billingCycle: 'annual',
      annualCostCents: 960000, // $9,600
      currency: 'USD',
      renewalDate: addDaysIso(115),
      noticePeriodDays: 14,
      autoRenew: 0,
      contractUrl: null,
      notes: 'Approved for 60 engineering & product seats.',
      source: 'web',
    },
    {
      id: crypto.randomUUID(),
      name: 'Snowflake Standard',
      category: 'Analytics',
      status: 'active',
      ownerName: 'Priya Nair',
      ownerEmail: 'priya.nair@acme.io',
      billingCycle: 'annual',
      annualCostCents: 8500000, // $85,000
      currency: 'USD',
      renewalDate: addDaysIso(55),
      noticePeriodDays: 30,
      autoRenew: 0,
      contractUrl: 'https://contracts.acme.io/snowflake-capacity',
      notes: 'On-demand compute credits + 25TB storage commitment.',
      source: 'web',
    },
  ];

  const insertVendor = db.prepare(`
    INSERT INTO vendors (
      id, name, category, status, owner_name, owner_email, billing_cycle,
      annual_cost_cents, currency, renewal_date, notice_period_days, auto_renew,
      contract_url, notes, source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const v of vendors) {
    insertVendor.run(
      v.id,
      v.name,
      v.category,
      v.status,
      v.ownerName,
      v.ownerEmail,
      v.billingCycle,
      v.annualCostCents,
      v.currency,
      v.renewalDate,
      v.noticePeriodDays,
      v.autoRenew,
      v.contractUrl,
      v.notes,
      v.source,
      now,
      now
    );
  }

  const approval1Id = crypto.randomUUID();
  const approval2Id = crypto.randomUUID();

  const insertApproval = db.prepare(`
    INSERT INTO approvals (
      id, vendor_id, requested_by, action_type, proposed_cost_cents,
      justification, status, reviewer_name, reviewer_notes, source, created_at, decided_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertApproval.run(
    approval1Id,
    vendors[0].id, // Figma
    'Maya Lin',
    'renew',
    2640000,
    'Renew Figma Enterprise for 12 months with negotiated 8.3% multi-year seat discount.',
    'pending',
    null,
    null,
    'web',
    now,
    null
  );

  insertApproval.run(
    approval2Id,
    vendors[1].id, // Datadog
    'Devon Patel',
    'renegotiate',
    5600000,
    'Cap custom metrics ingestion and commit to 1-year volume tier to save $8,200/yr.',
    'pending',
    null,
    null,
    'web',
    now,
    null
  );

  const insertActivity = db.prepare(`
    INSERT INTO activity_logs (
      id, vendor_id, vendor_name, actor, channel, action, summary, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertActivity.run(
    crypto.randomUUID(),
    vendors[0].id,
    vendors[0].name,
    'Maya Lin',
    'web',
    'approval.submitted',
    'Submitted renewal approval for Figma Enterprise ($26,400/yr proposed)',
    JSON.stringify({ actionType: 'renew', proposedCostCents: 2640000 }),
    now
  );

  insertActivity.run(
    crypto.randomUUID(),
    vendors[1].id,
    vendors[1].name,
    'Devon Patel',
    'web',
    'approval.submitted',
    'Submitted renegotiation request for Datadog Pro ($56,000/yr target)',
    JSON.stringify({ actionType: 'renegotiate', proposedCostCents: 5600000 }),
    now
  );
}
