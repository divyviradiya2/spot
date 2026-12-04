import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { locationUpsertSchema, parseUuidParam } from '../lib/validation.js';
import * as contractor from '../services/contractor.js';
import * as reports from '../services/reports.js';
import * as exportService from '../services/export.js';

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

// Campus location management
contractorRouter.get('/locations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ locations: await contractor.listContractorLocations() });
  } catch (err) {
    next(err);
  }
});

contractorRouter.post('/locations', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = locationUpsertSchema.parse(req.body);
    res.status(201).json({ location: await contractor.createLocation(body) });
  } catch (err) {
    next(err);
  }
});

contractorRouter.patch('/locations/:locationId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const locationId = parseUuidParam(req.params.locationId, 'location id');
    const body = locationUpsertSchema.parse(req.body);
    res.json({ location: await contractor.updateLocation(locationId, body) });
  } catch (err) {
    next(err);
  }
});

function parseExportPeriod(req: Request) {
  return exportService.resolveExportPeriod({
    preset: typeof req.query.preset === 'string' ? req.query.preset : undefined,
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined
  });
}

// Report export preview & file downloads (CSV / PDF)
contractorRouter.get('/exports/preview', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parseExportPeriod(req);
    const rows = await exportService.queryExportReports(
      req.user!.id,
      period.startUtc,
      period.endExclusiveUtc
    );
    const byStatus: Record<string, number> = {};
    for (const r of rows) {
      const s = String(r.status);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }
    res.json({
      period: { preset: period.preset, startDate: period.startDate, endDate: period.endDate },
      total: rows.length,
      byStatus,
      reports: rows.slice(0, 25)
    });
  } catch (err) {
    next(err);
  }
});

contractorRouter.get('/exports/csv', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parseExportPeriod(req);
    const rows = await exportService.queryExportReports(
      req.user!.id,
      period.startUtc,
      period.endExclusiveUtc
    );
    const csv = exportService.buildReportsCsv(rows);
    const filename = `spot-reports-${period.startDate}-to-${period.endDate}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

contractorRouter.get('/exports/pdf', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const period = parseExportPeriod(req);
    const rows = await exportService.queryExportReports(
      req.user!.id,
      period.startUtc,
      period.endExclusiveUtc
    );
    const pdfBuffer = await exportService.buildReportsPdf(rows, period);
    const filename = `spot-reports-${period.startDate}-to-${period.endDate}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});
