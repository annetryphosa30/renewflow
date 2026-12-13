import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  ConflictError,
  NotFoundError,
  type RenewFlowService,
} from '../services/renewflowService.js';

const MCP_CONTEXT = {
  actor: 'Claude (MCP)',
  channel: 'mcp' as const,
};

function okResult(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errorResult(err: unknown) {
  const message =
    err instanceof Error ? err.message : 'Unexpected error executing MCP tool';
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ error: message }, null, 2),
      },
    ],
  };
}

export function createRenewFlowMcpServer(service: RenewFlowService): McpServer {
  const server = new McpServer({
    name: 'renewflow',
    version: '1.0.0',
  });

  server.tool(
    'list_vendors',
    'List SaaS vendors and upcoming contract renewals from RenewFlow. Supports filtering by status, category, search term, or dueWithinDays.',
    {
      status: z
        .enum(['active', 'pending_renewal', 'approved', 'at_risk', 'cancelled'])
        .optional()
        .describe('Filter vendors by renewal status'),
      category: z
        .string()
        .optional()
        .describe('Filter by category (e.g. Design, Infrastructure, Security)'),
      search: z
        .string()
        .optional()
        .describe('Search by vendor name, owner name, or category'),
      dueWithinDays: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Only return non-cancelled vendors renewing within N days'),
    },
    async (args) => {
      try {
        const vendors = service.listVendors(args);
        return okResult({ count: vendors.length, vendors });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'get_vendor',
    'Get full details for a specific vendor by its ID or name, including its approval requests and recent activity history.',
    {
      idOrName: z
        .string()
        .min(1)
        .describe('Vendor UUID or vendor name (exact or partial match)'),
    },
    async ({ idOrName }) => {
      try {
        const result = service.getVendor(idOrName);
        return okResult(result);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'create_vendor',
    'Create a new SaaS vendor contract and renewal record in RenewFlow. Use annualCostDollars (or annualCostCents) and YYYY-MM-DD renewalDate.',
    {
      name: z.string().min(1).describe('Vendor or SaaS product name'),
      category: z
        .string()
        .min(1)
        .describe('Category such as Infrastructure, Design, Security, Productivity, Analytics, Sales, HR'),
      ownerName: z.string().min(1).describe('Internal owner full name'),
      ownerEmail: z.string().email().describe('Internal owner email'),
      annualCostDollars: z
        .number()
        .min(0)
        .optional()
        .describe('Annual contract cost in dollars (e.g. 12000 for $12,000/yr)'),
      annualCostCents: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Annual contract cost in cents (alternative to annualCostDollars)'),
      currency: z.string().length(3).optional().describe('3-letter currency code, default USD'),
      billingCycle: z
        .enum(['monthly', 'quarterly', 'annual', 'one_time'])
        .optional()
        .describe('Billing cycle, default annual'),
      renewalDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .describe('Next renewal date in YYYY-MM-DD format'),
      noticePeriodDays: z
        .number()
        .int()
        .min(0)
        .max(365)
        .optional()
        .describe('Cancellation notice window in days, default 30'),
      autoRenew: z.boolean().optional().describe('Whether contract auto-renews, default true'),
      status: z
        .enum(['active', 'pending_renewal', 'approved', 'at_risk', 'cancelled'])
        .optional()
        .describe('Initial vendor status, default active'),
      contractUrl: z.string().url().optional().describe('Link to contract document'),
      notes: z.string().optional().describe('Contract terms, seat counts, or negotiation notes'),
    },
    async (args) => {
      try {
        const annualCostCents =
          args.annualCostCents !== undefined
            ? args.annualCostCents
            : args.annualCostDollars !== undefined
              ? Math.round(args.annualCostDollars * 100)
              : 0;

        const vendor = service.createVendor(
          {
            name: args.name,
            category: args.category,
            ownerName: args.ownerName,
            ownerEmail: args.ownerEmail,
            annualCostCents,
            currency: args.currency,
            billingCycle: args.billingCycle,
            renewalDate: args.renewalDate,
            noticePeriodDays: args.noticePeriodDays,
            autoRenew: args.autoRenew,
            status: args.status,
            contractUrl: args.contractUrl ?? null,
            notes: args.notes ?? null,
          },
          MCP_CONTEXT
        );
        return okResult({ created: true, vendor });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'update_vendor',
    'Update an existing vendor contract in RenewFlow by ID or name. Only provided fields are updated.',
    {
      idOrName: z.string().min(1).describe('Vendor UUID or vendor name'),
      name: z.string().min(1).optional(),
      category: z.string().min(1).optional(),
      status: z
        .enum(['active', 'pending_renewal', 'approved', 'at_risk', 'cancelled'])
        .optional(),
      ownerName: z.string().min(1).optional(),
      ownerEmail: z.string().email().optional(),
      billingCycle: z.enum(['monthly', 'quarterly', 'annual', 'one_time']).optional(),
      annualCostDollars: z.number().min(0).optional(),
      annualCostCents: z.number().int().min(0).optional(),
      renewalDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      noticePeriodDays: z.number().int().min(0).max(365).optional(),
      autoRenew: z.boolean().optional(),
      contractUrl: z.string().url().nullable().optional(),
      notes: z.string().nullable().optional(),
    },
    async ({ idOrName, annualCostDollars, annualCostCents, ...rest }) => {
      try {
        const resolvedCents =
          annualCostCents !== undefined
            ? annualCostCents
            : annualCostDollars !== undefined
              ? Math.round(annualCostDollars * 100)
              : undefined;

        const vendor = service.updateVendor(
          idOrName,
          {
            ...rest,
            ...(resolvedCents !== undefined ? { annualCostCents: resolvedCents } : {}),
          },
          MCP_CONTEXT
        );
        return okResult({ updated: true, vendor });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'submit_approval',
    'Submit a renewal, upgrade, renegotiation, or cancellation approval request for a vendor.',
    {
      vendorIdOrName: z.string().min(1).describe('Vendor UUID or vendor name'),
      requestedBy: z.string().min(1).describe('Name of person requesting approval'),
      actionType: z
        .enum(['renew', 'upgrade', 'cancel', 'renegotiate'])
        .describe('Type of renewal action requested'),
      proposedCostDollars: z
        .number()
        .min(0)
        .optional()
        .describe('Proposed new annual cost in dollars'),
      proposedCostCents: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Proposed new annual cost in cents'),
      justification: z.string().min(1).describe('Business justification for this request'),
    },
    async (args) => {
      try {
        const proposedCostCents =
          args.proposedCostCents !== undefined
            ? args.proposedCostCents
            : args.proposedCostDollars !== undefined
              ? Math.round(args.proposedCostDollars * 100)
              : null;

        const approval = service.submitApproval(
          {
            vendorId: args.vendorIdOrName,
            requestedBy: args.requestedBy,
            actionType: args.actionType,
            proposedCostCents,
            justification: args.justification,
          },
          MCP_CONTEXT
        );
        return okResult({ submitted: true, approval });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'decide_approval',
    'Approve or reject a pending vendor renewal approval request.',
    {
      approvalId: z.string().min(1).describe('Approval request UUID'),
      decision: z.enum(['approved', 'rejected']).describe('Approval decision'),
      reviewerName: z.string().min(1).describe('Name of the reviewer'),
      reviewerNotes: z.string().optional().describe('Optional decision notes'),
    },
    async ({ approvalId, decision, reviewerName, reviewerNotes }) => {
      try {
        const approval = service.decideApproval(
          approvalId,
          { decision, reviewerName, reviewerNotes: reviewerNotes ?? null },
          MCP_CONTEXT
        );
        return okResult({ decided: true, approval });
      } catch (err) {
        if (err instanceof NotFoundError || err instanceof ConflictError) {
          return errorResult(err);
        }
        return errorResult(err);
      }
    }
  );

  server.tool(
    'get_renewal_summary',
    'Get real-time portfolio summary statistics: total annual spend, active vendors, renewals due in 30/60/90 days, at-risk vendors, pending approvals, and spend by category.',
    {},
    async () => {
      try {
        const summary = service.getRenewalSummary();
        return okResult(summary);
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.tool(
    'list_activity',
    'List recent audit and activity logs across both Claude (MCP) and the RenewFlow web app.',
    {
      vendorId: z.string().optional().describe('Optional vendor UUID to filter activity'),
      channel: z
        .enum(['web', 'mcp', 'system'])
        .optional()
        .describe('Optional channel filter'),
      limit: z.number().int().min(1).max(100).optional().describe('Max entries to return'),
    },
    async (args) => {
      try {
        const activity = service.listActivity(args);
        return okResult({ count: activity.length, activity });
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}

export async function handleMcpPostRequest(
  service: RenewFlowService,
  req: Request,
  res: Response
): Promise<void> {
  const server = createRenewFlowMcpServer(service);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
