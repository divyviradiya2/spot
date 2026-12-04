import { query, queryOne, withTransaction, lockReport, type Row } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import { TIMELINE_COLUMNS, TIMELINE_COMPUTED_COLUMNS, TIMELINE_JOINS } from './timeline.js';

const ALLOWED_TASK_FILTERS = new Set([
  'all',
  'pending',
  'manual_review',
  'approved',
  'assigned',
  'in_progress',
  'work_submitted',
  'completed',
  'rejected'
]);

/** Pending reports no contractor has claimed yet — the inbox. */
export async function listIncomingReports() {
  return query<Row>(
    `SELECT r.id, r.status, r.description, r.image_url, r.created_at,
            r.reported_latitude, r.reported_longitude, r.gps_accuracy_m, r.gps_captured_at,
            r.ai_analysis_status, r.ai_trash_detected, r.ai_trash_category, r.ai_waste_type,
            r.ai_estimated_quantity, r.ai_manual_review_required, r.ai_manual_review_reason,
            l.name AS location_name, l.description AS location_description,
            l.latitude AS location_latitude, l.longitude AS location_longitude,
            l.allowed_radius_m AS location_allowed_radius_m,
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     ${TIMELINE_JOINS}
     WHERE r.status = 'pending'
     ORDER BY r.created_at ASC`
  );
}

/**
 * Assign an available worker to an approved report managed by this contractor.
 * Prevents double-booking: locks the worker's availability row, requires
 * is_available = TRUE and no active reports, then flips availability and stamps assigned_at.
 */
export async function assignWorker(contractorId: string, reportId: string, workerId: string) {
  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.contractor_id && report.contractor_id !== contractorId) {
      throw AppError.forbidden('You can only assign workers to reports you manage');
    }
    if (report.status !== 'approved' || report.contractor_id !== contractorId) {
      throw AppError.conflict('Only your approved reports can be assigned to a worker');
    }

    const worker = await client.query(
      "SELECT u.id FROM users u WHERE u.id = $1 AND u.role = 'worker' FOR UPDATE",
      [workerId]
    );
    if (worker.rowCount === 0) throw AppError.badRequest('Unknown worker');

    await client.query(
      'INSERT INTO worker_availability (worker_id, is_available) VALUES ($1, TRUE) ON CONFLICT (worker_id) DO NOTHING',
      [workerId]
    );
    const avail = await client.query(
      'SELECT is_available FROM worker_availability WHERE worker_id = $1 FOR UPDATE',
      [workerId]
    );
    const available = avail.rows[0]?.is_available === true;

    const active = await client.query(
      `SELECT COUNT(*)::int AS n FROM reports
       WHERE assigned_worker_id = $1 AND status IN ('assigned', 'in_progress', 'work_submitted')`,
      [workerId]
    );
    if (!available || (active.rows[0] as Row).n > 0) {
      throw AppError.conflict('This worker is not available — they already have an active task');
    }

    await client.query(
      `UPDATE reports
       SET assigned_worker_id = $2, status = 'assigned', assigned_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [reportId, workerId]
    );
    await client.query('UPDATE worker_availability SET is_available = FALSE WHERE worker_id = $1', [workerId]);
  });
  return getContractorTask(contractorId, reportId);
}

/** Workers with no active reports, eligible for assignment. */
export async function listAvailableWorkers() {
  return query<Row>(
    `SELECT u.id, u.name, COALESCE(ua.is_available, TRUE) AS is_available
     FROM users u
     LEFT JOIN worker_availability ua ON ua.worker_id = u.id
     WHERE u.role = 'worker'
       AND COALESCE(ua.is_available, TRUE) = TRUE
       AND NOT EXISTS (
         SELECT 1 FROM reports r
         WHERE r.assigned_worker_id = u.id
           AND r.status IN ('assigned', 'in_progress', 'work_submitted')
       )
     ORDER BY u.name COLLATE "C"`
  );
}

/**
 * A single task from the contractor's point of view, with submission & review history.
 * Pending reports are visible to any contractor for initial triage; once claimed,
 * only the managing contractor may access the report.
 */
export async function getContractorTask(contractorId: string, reportId: string) {
  const report = await queryOne<Row>(
    `SELECT r.*, l.name AS location_name, l.description AS location_description,
            l.latitude AS location_latitude, l.longitude AS location_longitude,
            l.allowed_radius_m AS location_allowed_radius_m,
            w.name AS worker_name,
            pws.id AS latest_submission_id,
            pws.image_url AS latest_submission_image,
            pws.description AS latest_submission_description,
            pws.submitted_at AS latest_submission_at,
            pws.worker_latitude AS latest_submission_latitude,
            pws.worker_longitude AS latest_submission_longitude,
            pws.gps_accuracy_m AS latest_submission_gps_accuracy_m,
            aws.image_url AS approved_submission_image,
            aws.description AS approved_submission_description,
            aws.approved_at AS approved_submission_at,
            ${TIMELINE_COMPUTED_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN LATERAL (
       SELECT id, image_url, description, submitted_at, worker_latitude, worker_longitude, gps_accuracy_m
       FROM work_submissions
       WHERE report_id = r.id AND status = 'pending'
       ORDER BY submitted_at DESC LIMIT 1
     ) pws ON true
     LEFT JOIN LATERAL (
       SELECT image_url, description, approved_at
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC LIMIT 1
     ) aws ON true
     ${TIMELINE_JOINS}
     WHERE r.id = $1`,
    [reportId]
  );
  if (!report) throw AppError.notFound('Report not found');

  if (report.status !== 'pending' && report.contractor_id !== contractorId) {
    throw AppError.forbidden('You can only access reports assigned to you');
  }

  const reviews = await query<Row>(
    `SELECT rr.id, rr.review_type, rr.decision, rr.remarks, rr.created_at,
            u.name AS reviewer_name, ws.image_url AS reviewed_image
     FROM report_reviews rr
     JOIN users u ON u.id = rr.contractor_id
     LEFT JOIN work_submissions ws ON ws.id = rr.work_submission_id
     WHERE rr.report_id = $1
     ORDER BY rr.created_at ASC`,
    [reportId]
  );

  return { ...report, reviews };
}

/**
 * Contractor's tasks. Without a status filter, returns the active pipeline
 * (approved / assigned / in_progress / work_submitted); otherwise filters by
 * the requested valid report status (e.g., 'completed', 'rejected').
 */
export async function listContractorTasks(contractorId: string, status?: string) {
  if (status !== undefined && !ALLOWED_TASK_FILTERS.has(status)) {
    throw AppError.badRequest('Invalid status filter');
  }

  let whereClause: string;
  let params: unknown[];
  if (status === 'all') {
    whereClause = `WHERE (r.status = 'pending' OR r.contractor_id = $1)`;
    params = [contractorId];
  } else if (status === 'pending') {
    whereClause = `WHERE r.status = 'pending'`;
    params = [];
  } else if (status === 'manual_review') {
    whereClause = `WHERE (r.status = 'pending' OR r.contractor_id = $1) AND r.ai_manual_review_required = TRUE`;
    params = [contractorId];
  } else if (status === undefined) {
    whereClause = `WHERE r.contractor_id = $1 AND r.status IN ('approved', 'assigned', 'in_progress', 'work_submitted')`;
    params = [contractorId];
  } else {
    whereClause = `WHERE r.contractor_id = $1 AND r.status = $2`;
    params = [contractorId, status];
  }

  return query<Row>(
    `SELECT r.id, r.status, r.description, r.image_url, r.created_at, r.updated_at,
            r.reported_latitude, r.reported_longitude, r.gps_accuracy_m, r.gps_captured_at,
            r.ai_analysis_status, r.ai_trash_detected, r.ai_trash_category, r.ai_waste_type,
            r.ai_estimated_quantity, r.ai_manual_review_required, r.ai_manual_review_reason,
            l.name AS location_name, l.description AS location_description,
            l.latitude AS location_latitude, l.longitude AS location_longitude,
            l.allowed_radius_m AS location_allowed_radius_m,
            w.name AS worker_name,
            CASE WHEN ws.id IS NOT NULL THEN json_build_object(
              'id', ws.id,
              'image_url', ws.image_url,
              'description', ws.description,
              'status', ws.status,
              'submitted_at', ws.submitted_at,
              'approved_at', ws.approved_at
            ) ELSE NULL END AS pending_submission,
            aws.image_url AS completed_image,
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN LATERAL (
       SELECT id, image_url, description, status, submitted_at, approved_at
       FROM work_submissions
       WHERE report_id = r.id AND status = 'pending'
       ORDER BY submitted_at DESC LIMIT 1
     ) ws ON true
     LEFT JOIN LATERAL (
       SELECT image_url
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC LIMIT 1
     ) aws ON true
     ${TIMELINE_JOINS}
     ${whereClause}
     ORDER BY
       CASE r.status
         WHEN 'pending' THEN 0
         WHEN 'work_submitted' THEN 1
         WHEN 'approved' THEN 2
         WHEN 'in_progress' THEN 3
         WHEN 'assigned' THEN 4
         ELSE 5
       END,
       r.updated_at DESC`,
    params
  );
}

/**
 * Approve or reject a worker's submitted work.
 *  - approve: submission -> approved, report -> completed, worker freed.
 *  - reject:  submission -> rejected, report -> in_progress, worker resubmits.
 */
export async function reviewSubmission(
  contractorId: string,
  reportId: string,
  submissionId: string,
  decision: 'approved' | 'rejected',
  remarks?: string
) {
  const trimmedRemarks = remarks?.trim() || null;

  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.contractor_id !== contractorId) {
      throw AppError.forbidden('You can only review submissions for your own tasks');
    }
    if (report.status !== 'work_submitted') {
      throw AppError.conflict('This report has no work awaiting review');
    }

    const sub = await client.query(
      `SELECT * FROM work_submissions WHERE id = $1 AND report_id = $2 AND status = 'pending' FOR UPDATE`,
      [submissionId, reportId]
    );
    if (sub.rowCount === 0) {
      throw AppError.badRequest('That submission is not pending review for this report');
    }

    if (decision === 'approved') {
      await client.query(
        `UPDATE work_submissions SET status = 'approved', approved_at = NOW() WHERE id = $1`,
        [submissionId]
      );
      await client.query(
        `UPDATE reports SET status = 'completed', updated_at = NOW() WHERE id = $1`,
        [reportId]
      );
      if (report.assigned_worker_id) {
        await client.query(
          'INSERT INTO worker_availability (worker_id, is_available) VALUES ($1, TRUE) ON CONFLICT (worker_id) DO UPDATE SET is_available = TRUE',
          [report.assigned_worker_id]
        );
      }
    } else {
      await client.query(`UPDATE work_submissions SET status = 'rejected' WHERE id = $1`, [submissionId]);
      // Worker corrects and resubmits; the task stays with them.
      await client.query(
        `UPDATE reports SET status = 'in_progress', updated_at = NOW() WHERE id = $1`,
        [reportId]
      );
    }

    await client.query(
      `INSERT INTO report_reviews (report_id, work_submission_id, contractor_id, review_type, decision, remarks)
       VALUES ($1, $2, $3, 'work', $4, $5)`,
      [reportId, submissionId, contractorId, decision, trimmedRemarks]
    );
  });
  return getContractorTask(contractorId, reportId);
}

export async function listContractorLocations() {
  return query<Row>(
    `SELECT id, name, description, latitude, longitude, allowed_radius_m, created_at, updated_at
     FROM locations
     ORDER BY name COLLATE "C"`
  );
}

export type LocationUpsertInput = {
  name: string;
  description?: string | null;
  latitude: number;
  longitude: number;
  allowedRadiusM: number;
};

export async function createLocation(input: LocationUpsertInput) {
  const row = await queryOne<Row>(
    `INSERT INTO locations (name, description, latitude, longitude, allowed_radius_m)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, description, latitude, longitude, allowed_radius_m, created_at, updated_at`,
    [input.name.trim(), input.description?.trim() || null, input.latitude, input.longitude, input.allowedRadiusM]
  );
  return row;
}

export async function updateLocation(locationId: string, input: LocationUpsertInput) {
  const row = await queryOne<Row>(
    `UPDATE locations
     SET name = $2,
         description = $3,
         latitude = $4,
         longitude = $5,
         allowed_radius_m = $6,
         updated_at = NOW()
     WHERE id = $1
     RETURNING id, name, description, latitude, longitude, allowed_radius_m, created_at, updated_at`,
    [
      locationId,
      input.name.trim(),
      input.description?.trim() || null,
      input.latitude,
      input.longitude,
      input.allowedRadiusM
    ]
  );
  if (!row) throw AppError.notFound('Location not found');
  return row;
}
