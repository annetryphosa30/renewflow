import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase, seedIfEmpty } from '../src/db/database.js';

function createTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'renewflow-test-'));
  return path.join(dir, 'test.db');
}

describe('RenewFlow Backend, Database & MCP Integration', () => {
  const cleanupDirs: string[] = [];

  afterEach(() => {
    for (const dir of cleanupDirs) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // ignore Windows file lock cleanup if any
      }
    }
    cleanupDirs.length = 0;
  });

  it('persists vendors, approvals, and activity across database restarts', () => {
    const dbPath = createTempDbPath();
    cleanupDirs.push(path.dirname(dbPath));

    // Boot 1: create & seed
    const db1 = createDatabase(dbPath);
    seedIfEmpty(db1);
    const app1 = createApp({ db: db1 });
    const created = app1.service.createVendor(
      {
        name: 'Linear Enterprise',
        category: 'Productivity',
        ownerName: 'Samira Khan',
        ownerEmail: 'samira@acme.io',
        annualCostCents: 1800000,
        renewalDate: '2027-02-15',
        noticePeriodDays: 30,
        autoRenew: true,
        notes: 'Persisted across restart test',
      },
      { actor: 'Claude (MCP)', channel: 'mcp' }
    );
    db1.close();

    // Boot 2: reopen same SQLite file
    const db2 = createDatabase(dbPath);
    const app2 = createApp({ db: db2 });
    const fetched = app2.service.getVendor(created.id);
    expect(fetched.vendor.name).toBe('Linear Enterprise');
    expect(fetched.vendor.source).toBe('mcp');
    expect(fetched.activity.some((a) => a.action === 'vendor.created')).toBe(true);
    db2.close();
  });

  it('serves REST API CRUD, approvals workflow, and computed summary', async () => {
    const db = createDatabase(':memory:');
    seedIfEmpty(db);
    const { app } = createApp({ db });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.aiEmbedded).toBe(false);

    const summaryBefore = await request(app).get('/api/summary');
    expect(summaryBefore.status).toBe(200);
    expect(summaryBefore.body.activeVendorCount).toBe(6);

    const createRes = await request(app).post('/api/vendors').send({
      name: 'Notion Plus',
      category: 'Productivity',
      ownerName: 'Jordan Lee',
      ownerEmail: 'jordan@acme.io',
      annualCostCents: 1440000,
      renewalDate: '2027-01-20',
      noticePeriodDays: 30,
      autoRenew: true,
    });
    expect(createRes.status).toBe(201);
    const vendorId = createRes.body.vendor.id as string;

    const approvalRes = await request(app).post('/api/approvals').send({
      vendorId,
      requestedBy: 'Jordan Lee',
      actionType: 'renew',
      proposedCostCents: 1320000,
      justification: 'Locked 2-year rate',
    });
    expect(approvalRes.status).toBe(201);
    const approvalId = approvalRes.body.approval.id as string;

    const decideRes = await request(app)
      .post(`/api/approvals/${approvalId}/decide`)
      .send({
        decision: 'approved',
        reviewerName: 'Alex Rivera',
        reviewerNotes: 'Approved at discounted rate',
      });
    expect(decideRes.status).toBe(200);
    expect(decideRes.body.approval.status).toBe('approved');

    const vendorAfter = await request(app).get(`/api/vendors/${vendorId}`);
    expect(vendorAfter.status).toBe(200);
    expect(vendorAfter.body.vendor.status).toBe('approved');
    expect(vendorAfter.body.vendor.annualCostCents).toBe(1320000);

    db.close();
  });

  it('connects a real MCP client, discovers tools, creates/updates vendors, and syncs with REST API', async () => {
    const db = createDatabase(':memory:');
    seedIfEmpty(db);
    const { app } = createApp({ db });

    const httpServer = app.listen(0);
    const { port } = httpServer.address() as AddressInfo;
    const mcpUrl = new URL(`http://127.0.0.1:${port}/mcp`);

    const client = new Client({ name: 'vitest-mcp-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(mcpUrl);

    try {
      await client.connect(transport);

      const toolsResult = await client.listTools();
      const toolNames = toolsResult.tools.map((t) => t.name);
      expect(toolNames).toEqual(
        expect.arrayContaining([
          'list_vendors',
          'get_vendor',
          'create_vendor',
          'update_vendor',
          'submit_approval',
          'decide_approval',
          'get_renewal_summary',
          'list_activity',
        ])
      );

      // 1. Claude creates a vendor via MCP
      const createCall = await client.callTool({
        name: 'create_vendor',
        arguments: {
          name: 'Sentry Team',
          category: 'Infrastructure',
          ownerName: 'Devon Patel',
          ownerEmail: 'devon.patel@acme.io',
          annualCostDollars: 9600,
          renewalDate: '2027-03-01',
          noticePeriodDays: 30,
          autoRenew: true,
          notes: 'Error monitoring for production API',
        },
      });
      const createPayload = JSON.parse(
        (createCall.content as Array<{ text: string }>)[0].text
      );
      expect(createPayload.created).toBe(true);
      expect(createPayload.vendor.name).toBe('Sentry Team');
      expect(createPayload.vendor.source).toBe('mcp');
      const sentryId = createPayload.vendor.id as string;

      // 2. Verify it appears in the REST API (what the dashboard reads)
      const apiList = await request(app).get('/api/vendors?search=Sentry');
      expect(apiList.status).toBe(200);
      expect(apiList.body.vendors).toHaveLength(1);
      expect(apiList.body.vendors[0].annualCostCents).toBe(960000);

      // 3. Edit the vendor in the web app (REST API)
      const apiPatch = await request(app).patch(`/api/vendors/${sentryId}`).send({
        annualCostCents: 1120000,
        notes: 'Upgraded to 200k error events/mo',
      });
      expect(apiPatch.status).toBe(200);

      // 4. Claude retrieves the updated vendor via MCP
      const getCall = await client.callTool({
        name: 'get_vendor',
        arguments: { idOrName: 'Sentry Team' },
      });
      const getPayload = JSON.parse(
        (getCall.content as Array<{ text: string }>)[0].text
      );
      expect(getPayload.vendor.annualCostCents).toBe(1120000);
      expect(getPayload.vendor.notes).toBe('Upgraded to 200k error events/mo');

      // 5. Claude submits an approval via MCP
      const approvalCall = await client.callTool({
        name: 'submit_approval',
        arguments: {
          vendorIdOrName: 'Sentry Team',
          requestedBy: 'Devon Patel',
          actionType: 'upgrade',
          proposedCostDollars: 11200,
          justification: 'Need higher event quota for Q1 launch',
        },
      });
      const approvalPayload = JSON.parse(
        (approvalCall.content as Array<{ text: string }>)[0].text
      );
      expect(approvalPayload.submitted).toBe(true);
      expect(approvalPayload.approval.status).toBe('pending');

      // 6. Claude checks summary & activity
      const summaryCall = await client.callTool({
        name: 'get_renewal_summary',
        arguments: {},
      });
      const summaryPayload = JSON.parse(
        (summaryCall.content as Array<{ text: string }>)[0].text
      );
      expect(summaryPayload.mcpCreatedVendorCount).toBe(1);
      expect(summaryPayload.pendingApprovalsCount).toBe(3);
    } finally {
      await client.close();
      httpServer.close();
      db.close();
    }
  });
});
