import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  ConflictError,
  NotFoundError,
  type RenewFlowService,
} from '../services/renewflowService.js';
import type { DataChannel } from '../types.js';

const vendorStatusSchema = z.enum([
  'active',
  'pending_renewal',
  'approved',
  'at_risk',
  'cancelled',
]);

const billingCycleSchema = z.enum(['monthly', 'quarterly', 'annual', 'one_time']);

const createVendorSchema = z.object({
  name: z.string().trim().min(1, 'Vendor name is required').max(120),
  category: z.string().trim().min(1, 'Category is required').max(60),
  status: vendorStatusSchema.optional(),
  ownerName: z.string().trim().min(1, 'Owner name is required').max(100),
  ownerEmail: z.string().trim().email('Valid owner email is required'),
  billingCycle: billingCycleSchema.optional(),
  annualCostCents: z.number().int().min(0, 'Annual cost must be non-negative'),
  currency: z.string().trim().length(3).optional(),
  renewalDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Renewal date must be YYYY-MM-DD'),
  noticePeriodDays: z.number().int().min(0).max(365).optional(),
  autoRenew: z.boolean().optional(),
  contractUrl: z.string().trim().url().nullable().optional().or(z.literal('')),
  notes: z.string().max(2000).nullable().optional(),
  actor: z.string().trim().min(1).max(100).optional(),
});

const updateVendorSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  status: vendorStatusSchema.optional(),
  ownerName: z.string().trim().min(1).max(100).optional(),
  ownerEmail: z.string().trim().email().optional(),
  billingCycle: billingCycleSchema.optional(),
  annualCostCents: z.number().int().min(0).optional(),
  currency: z.string().trim().length(3).optional(),
  renewalDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Renewal date must be YYYY-MM-DD')
    .optional(),
  noticePeriodDays: z.number().int().min(0).max(365).optional(),
  autoRenew: z.boolean().optional(),
  contractUrl: z.string().trim().url().nullable().optional().or(z.literal('')),
  notes: z.string().max(2000).nullable().optional(),
  actor: z.string().trim().min(1).max(100).optional(),
});

const submitApprovalSchema = z.object({
  vendorId: z.string().trim().min(1, 'Vendor ID is required'),
  requestedBy: z.string().trim().min(1, 'Requester name is required').max(100),
  actionType: z.enum(['renew', 'upgrade', 'cancel', 'renegotiate']),
  proposedCostCents: z.number().int().min(0).nullable().optional(),
  justification: z.string().trim().min(1, 'Justification is required').max(1000),
  actor: z.string().trim().min(1).max(100).optional(),
});

const decideApprovalSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reviewerName: z.string().trim().min(1, 'Reviewer name is required').max(100),
  reviewerNotes: z.string().max(1000).nullable().optional(),
});

function getActor(req: Request, fallback = 'Alex Rivera (Web)'): string {
  const headerActor = req.header('x-renewflow-actor');
  if (headerActor && headerActor.trim().length > 0) {
    return headerActor.trim();
  }
  return fallback;
}

export function createApiRouter(service: RenewFlowService): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'renewflow',
      aiEmbedded: false,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/summary', (_req, res) => {
    res.json(service.getRenewalSummary());
  });

  router.get('/vendors', (req, res) => {
    const status = req.query.status
      ? vendorStatusSchema.parse(req.query.status)
      : undefined;
    const category =
      typeof req.query.category === 'string' && req.query.category.trim()
        ? req.query.category.trim()
        : undefined;
    const search =
      typeof req.query.search === 'string' && req.query.search.trim()
        ? req.query.search.trim()
        : undefined;
    const dueWithinDays =
      typeof req.query.dueWithinDays === 'string' && req.query.dueWithinDays.trim()
        ? Number(req.query.dueWithinDays)
        : undefined;

    if (dueWithinDays !== undefined && Number.isNaN(dueWithinDays)) {
      res.status(400).json({ error: 'dueWithinDays must be a valid number' });
      return;
    }

    const vendors = service.listVendors({ status, category, search, dueWithinDays });
    res.json({ vendors });
  });

  router.get('/vendors/:id', (req, res) => {
    const result = service.getVendor(req.params.id);
    res.json(result);
  });

  router.post('/vendors', (req, res) => {
    const parsed = createVendorSchema.parse(req.body);
    const { actor, contractUrl, ...rest } = parsed;
    const vendor = service.createVendor(
      {
        ...rest,
        contractUrl: contractUrl === '' ? null : contractUrl,
      },
      { actor: actor ?? getActor(req), channel: 'web' }
    );
    res.status(201).json({ vendor });
  });

  router.patch('/vendors/:id', (req, res) => {
    const parsed = updateVendorSchema.parse(req.body);
    const { actor, contractUrl, ...rest } = parsed;
    const vendor = service.updateVendor(
      req.params.id,
      {
        ...rest,
        contractUrl: contractUrl === '' ? null : contractUrl,
      },
      { actor: actor ?? getActor(req), channel: 'web' }
    );
    res.json({ vendor });
  });

  router.delete('/vendors/:id', (req, res) => {
    const result = service.deleteVendor(req.params.id, {
      actor: getActor(req),
      channel: 'web',
    });
    res.json(result);
  });

  router.get('/approvals', (req, res) => {
    const status =
      typeof req.query.status === 'string' && req.query.status
        ? z.enum(['pending', 'approved', 'rejected']).parse(req.query.status)
        : undefined;
    const vendorId =
      typeof req.query.vendorId === 'string' && req.query.vendorId
        ? req.query.vendorId
        : undefined;
    const approvals = service.listApprovals({ status, vendorId });
    res.json({ approvals });
  });

  router.post('/approvals', (req, res) => {
    const parsed = submitApprovalSchema.parse(req.body);
    const { actor, ...rest } = parsed;
    const approval = service.submitApproval(rest, {
      actor: actor ?? parsed.requestedBy,
      channel: 'web',
    });
    res.status(201).json({ approval });
  });

  router.post('/approvals/:id/decide', (req, res) => {
    const parsed = decideApprovalSchema.parse(req.body);
    const approval = service.decideApproval(req.params.id, parsed, {
      actor: parsed.reviewerName,
      channel: 'web',
    });
    res.json({ approval });
  });

  router.get('/activity', (req, res) => {
    const vendorId =
      typeof req.query.vendorId === 'string' && req.query.vendorId
        ? req.query.vendorId
        : undefined;
    const channel =
      typeof req.query.channel === 'string' && req.query.channel
        ? (z.enum(['web', 'mcp', 'system']).parse(req.query.channel) as DataChannel)
        : undefined;
    const limit =
      typeof req.query.limit === 'string' && req.query.limit
        ? Number(req.query.limit)
        : undefined;
    const activity = service.listActivity({ vendorId, channel, limit });
    res.json({ activity });
  });

  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        error: 'Validation failed',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    if (err instanceof NotFoundError) {
      res.status(404).json({ error: err.message });
      return;
    }
    if (err instanceof ConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error('API Error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return router;
}
