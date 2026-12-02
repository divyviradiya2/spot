import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { parseUuidParam } from '../lib/validation.js';
import * as contractor from '../services/contractor.js';
import * as reports from '../services/reports.js';

export const contractorRouter = Router();
contractorRouter.use(authMiddleware, requireRole('contractor'));

const reviewSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  remarks: z.string().max(2000).optional()
});

const assignSchema = z.object({
  workerId: z.string().uuid('A valid worker id is required')
});

const submissionReviewSchema = z.object({
  submissionId: z.string().uuid('A valid submission id is required'),
  decision: z.enum(['approved', 'rejected']),
  remarks: z.string().max(2000).optional()
});

contractorRouter.get('/inbox', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ reports: await contractor.listIncomingReports() });
  } catch (err) {
    next(err);
  }
});

contractorRouter.get('/workers/available', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ workers: await contractor.listAvailableWorkers() });
  } catch (err) {
    next(err);
  }
});

// Approve or reject a pending student report
contractorRouter.post('/reports/:reportId/review', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    const { decision, remarks } = reviewSchema.parse(req.body);
    const report =
      decision === 'approved'
        ? await reports.approveReport(req.user!.id, reportId, remarks)
        : await reports.rejectReport(req.user!.id, reportId, remarks);
    res.json({ report });
  } catch (err) {
    next(err);
  }
});

// Assign an available worker to an approved report
contractorRouter.post('/reports/:reportId/assign', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    const { workerId } = assignSchema.parse(req.body);
    res.json({ task: await contractor.assignWorker(req.user!.id, reportId, workerId) });
  } catch (err) {
    next(err);
  }
});

// Active pipeline (or filtered list via ?status=completed|rejected|...)
contractorRouter.get('/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query.status === 'string' && req.query.status.trim() !== ''
      ? req.query.status.trim()
      : undefined;
    res.json({ tasks: await contractor.listContractorTasks(req.user!.id, status) });
  } catch (err) {
    next(err);
  }
});

// Full task detail incl. reviews
contractorRouter.get('/tasks/:reportId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    res.json({ task: await contractor.getContractorTask(req.user!.id, reportId) });
  } catch (err) {
    next(err);
  }
});

// Approve or reject a worker's submitted work
contractorRouter.post('/tasks/:reportId/review-submission', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    const { submissionId, decision, remarks } = submissionReviewSchema.parse(req.body);
    res.json({
      task: await contractor.reviewSubmission(req.user!.id, reportId, submissionId, decision, remarks)
    });
  } catch (err) {
    next(err);
  }
});
