import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { gpsCaptureSchema, imageUrlSchema, parseUuidParam } from '../lib/validation.js';
import * as worker from '../services/worker.js';

export const workerRouter = Router();
workerRouter.use(authMiddleware, requireRole('worker'));

const submitWorkSchema = z.object({
  imageUrl: imageUrlSchema,
  description: z.string().max(2000).optional(),
  gps: gpsCaptureSchema.optional()
});

// All tasks assigned to this worker (active + completed).
workerRouter.get('/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ tasks: await worker.listMyTasks(req.user!.id) });
  } catch (err) {
    next(err);
  }
});

// The worker's current active task, if any.
workerRouter.get('/task', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ task: await worker.getMyTask(req.user!.id) });
  } catch (err) {
    next(err);
  }
});

// Start working on the assigned task.
workerRouter.post('/task/:reportId/start', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    res.json({ task: await worker.startTask(req.user!.id, reportId) });
  } catch (err) {
    next(err);
  }
});

// Submit (or resubmit) completed work with a photo.
workerRouter.post('/task/:reportId/submit', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    const body = submitWorkSchema.parse(req.body);
    res.json({ status: await worker.submitWork(req.user!.id, reportId, body) });
  } catch (err) {
    next(err);
  }
});

// Check submission status / rejection remarks.
workerRouter.get('/task/:reportId/status', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const reportId = parseUuidParam(req.params.reportId, 'report id');
    res.json(await worker.getWorkStatus(req.user!.id, reportId));
  } catch (err) {
    next(err);
  }
});

// Reports this worker has completed.
workerRouter.get('/completed', async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ reports: await worker.listCompleted(req.user!.id) });
  } catch (err) {
    next(err);
  }
});
