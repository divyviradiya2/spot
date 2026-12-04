import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { gpsCaptureSchema, imageUrlSchema, parseUuidParam } from '../lib/validation.js';
import * as reports from '../services/reports.js';

export const studentRouter = Router();
studentRouter.use(authMiddleware, requireRole('student'));

const createReportSchema = z.object({
  locationId: z.string().uuid('A valid location id is required'),
  description: z.string().trim().min(5, 'Describe the issue in at least 5 characters').max(2000),
  imageUrl: imageUrlSchema,
  gps: gpsCaptureSchema
});

studentRouter.get('/locations', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ locations: await reports.listLocations() });
  } catch (err) {
    next(err);
  }
});

studentRouter.post('/reports', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = createReportSchema.parse(req.body);
    const report = await reports.createReport(req.user!.id, {
      locationId: body.locationId,
      description: body.description,
      imageUrl: body.imageUrl,
      gps: body.gps
    });
    res.status(201).json({ report });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/reports', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ reports: await reports.listMyReports(req.user!.id) });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/reports/:reportId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    await reports.assertCanReadReport(reportId, req.user!.id);
    res.json({ report: await reports.getReportWithReviews(reportId) });
  } catch (err) {
    next(err);
  }
});
