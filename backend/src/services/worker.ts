import { query, queryOne, withTransaction, lockReport, type Row } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  assertReliableGps,
  haversineDistanceMeters,
  MAX_WORKER_GPS_ACCURACY_M,
  WORKER_VERIFICATION_RADIUS_M,
  type GpsCapture
} from '../lib/geo.js';
import { TIMELINE_COLUMNS, TIMELINE_JOINS } from './timeline.js';

const AI_AND_GPS_COLUMNS = `
  r.reported_latitude, r.reported_longitude, r.gps_accuracy_m, r.gps_captured_at,
  r.ai_analysis_status, r.ai_trash_detected, r.ai_trash_category, r.ai_waste_type,
  r.ai_dim_length_cm, r.ai_dim_width_cm, r.ai_dim_height_cm,
  r.ai_weight_min_kg, r.ai_weight_max_kg, r.ai_estimated_quantity,
  r.ai_description, r.ai_confidence, r.ai_manual_review_required, r.ai_manual_review_reason
`;

export async function listMyTasks(workerId: string) {
  return query<Row>(
    `SELECT r.id, r.status, r.description, r.image_url AS complaint_image, r.created_at, r.updated_at,
            l.name AS location_name, l.description AS location_description,
            ${AI_AND_GPS_COLUMNS},
            ws.id AS latest_submission_id,
            ws.image_url AS latest_submission_image,
            ws.description AS latest_submission_description,
            ws.status AS latest_submission_status,
            ws.submitted_at AS latest_submission_at,
            CASE WHEN ws.status = 'rejected' THEN rr.remarks ELSE NULL END AS latest_rejection_remarks,
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN LATERAL (
       SELECT id, image_url, description, status, submitted_at
       FROM work_submissions
       WHERE report_id = r.id
       ORDER BY submitted_at DESC LIMIT 1
     ) ws ON true
     LEFT JOIN LATERAL (
       SELECT remarks FROM report_reviews
       WHERE report_id = r.id AND review_type = 'work' AND decision = 'rejected'
       ORDER BY created_at DESC LIMIT 1
     ) rr ON true
     ${TIMELINE_JOINS}
     WHERE r.assigned_worker_id = $1
       AND r.status IN ('assigned', 'in_progress', 'work_submitted', 'completed')
     ORDER BY
       CASE r.status
         WHEN 'in_progress' THEN 0
         WHEN 'assigned' THEN 1
         WHEN 'work_submitted' THEN 2
         ELSE 3
       END,
       r.updated_at DESC`,
    [workerId]
  );
}

export async function getMyTask(workerId: string) {
  return queryOne<Row>(
    `SELECT r.id, r.status, r.description, r.image_url AS complaint_image, r.created_at, r.updated_at,
            l.name AS location_name, l.description AS location_description,
            ${AI_AND_GPS_COLUMNS},
            ws.id AS latest_submission_id,
            ws.image_url AS latest_submission_image,
            ws.description AS latest_submission_description,
            ws.status AS latest_submission_status,
            ws.submitted_at AS latest_submission_at,
            CASE WHEN ws.status = 'rejected' THEN rr.remarks ELSE NULL END AS latest_rejection_remarks,
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN LATERAL (
       SELECT id, image_url, description, status, submitted_at
       FROM work_submissions
       WHERE report_id = r.id
       ORDER BY submitted_at DESC LIMIT 1
     ) ws ON true
     LEFT JOIN LATERAL (
       SELECT remarks FROM report_reviews
       WHERE report_id = r.id AND review_type = 'work' AND decision = 'rejected'
       ORDER BY created_at DESC LIMIT 1
     ) rr ON true
     ${TIMELINE_JOINS}
     WHERE r.assigned_worker_id = $1 AND r.status IN ('assigned', 'in_progress', 'work_submitted')
     ORDER BY r.updated_at DESC
     LIMIT 1`,
    [workerId]
  );
}

export type SubmitWorkInput = {
  imageUrl: string;
  description?: string;
  gps?: GpsCapture;
};

export async function startTask(workerId: string, reportId: string) {
  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.assigned_worker_id !== workerId) {
      throw AppError.forbidden('This task is not assigned to you');
    }
    if (report.status !== 'assigned' && report.status !== 'in_progress') {
      throw AppError.conflict('This task cannot be started in its current state');
    }
    if (report.status === 'assigned') {
      await client.query(
        `UPDATE reports
         SET status = 'in_progress', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
         WHERE id = $1`,
        [reportId]
      );
    }
  });
  return getMyTask(workerId);
}

export async function submitWork(workerId: string, reportId: string, input: SubmitWorkInput) {
  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.assigned_worker_id !== workerId) {
      throw AppError.forbidden('This task is not assigned to you');
    }
    if (report.status === 'work_submitted') {
      throw AppError.conflict('Work has already been submitted and is awaiting review');
    }
    if (report.status !== 'in_progress') {
      throw AppError.conflict('Start the task before submitting work');
    }

    let capturedAt: Date | null = null;
    if (report.reported_latitude != null && report.reported_longitude != null) {
      if (!input.gps) {
        throw AppError.badRequest('GPS location is required to verify you are at the cleaning spot');
      }
      capturedAt = assertReliableGps(input.gps, MAX_WORKER_GPS_ACCURACY_M);
      const distanceM = haversineDistanceMeters(
        input.gps.latitude,
        input.gps.longitude,
        Number(report.reported_latitude),
        Number(report.reported_longitude)
      );
      if (distanceM > WORKER_VERIFICATION_RADIUS_M) {
        throw AppError.badRequest(
          `You are ${Math.round(distanceM)}m away from the reported spot. Move within ${WORKER_VERIFICATION_RADIUS_M}m to submit completed work.`
        );
      }
    } else if (input.gps) {
      capturedAt = assertReliableGps(input.gps, MAX_WORKER_GPS_ACCURACY_M);
    }

    await client.query(
      `INSERT INTO work_submissions (
         report_id, worker_id, image_url, description, status,
         worker_latitude, worker_longitude, gps_accuracy_m, gps_captured_at
       )
       VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8)`,
      [
        reportId,
        workerId,
        input.imageUrl,
        input.description?.trim() || null,
        input.gps?.latitude ?? null,
        input.gps?.longitude ?? null,
        input.gps?.accuracyM ?? null,
        capturedAt ? capturedAt.toISOString() : null
      ]
    );
    await client.query(
      `UPDATE reports SET status = 'work_submitted', updated_at = NOW() WHERE id = $1`,
      [reportId]
    );
  });
  return getWorkStatus(workerId, reportId);
}

export async function getWorkStatus(workerId: string, reportId: string) {
  const report = await queryOne<Row>(
    `SELECT r.id, r.assigned_worker_id, r.status, r.description, r.image_url AS complaint_image,
            r.created_at, r.updated_at,
            l.name AS location_name, l.description AS location_description,
            ${AI_AND_GPS_COLUMNS},
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     ${TIMELINE_JOINS}
     WHERE r.id = $1`,
    [reportId]
  );
  if (!report) throw AppError.notFound('Task not found');
  if (report.assigned_worker_id !== workerId) {
    throw AppError.forbidden('This task is not assigned to you');
  }

  const submission = await queryOne<Row>(
    `SELECT id, status, image_url, description, submitted_at, approved_at
     FROM work_submissions WHERE report_id = $1 ORDER BY submitted_at DESC LIMIT 1`,
    [reportId]
  );

  let rejectionRemarks: string | null = null;
  if (submission?.status === 'rejected') {
    const remarks = await queryOne<Row>(
      `SELECT remarks FROM report_reviews
       WHERE report_id = $1 AND review_type = 'work' AND decision = 'rejected'
       ORDER BY created_at DESC LIMIT 1`,
      [reportId]
    );
    rejectionRemarks = (remarks?.remarks as string | null) ?? null;
  }

  return {
    report_id: reportId,
    report_status: report.status,
    description: report.description,
    complaint_image: report.complaint_image,
    location_name: report.location_name,
    location_description: report.location_description,
    reported_latitude: report.reported_latitude,
    reported_longitude: report.reported_longitude,
    gps_accuracy_m: report.gps_accuracy_m,
    gps_captured_at: report.gps_captured_at,
    ai_analysis_status: report.ai_analysis_status,
    ai_trash_detected: report.ai_trash_detected,
    ai_trash_category: report.ai_trash_category,
    ai_waste_type: report.ai_waste_type,
    ai_dim_length_cm: report.ai_dim_length_cm,
    ai_dim_width_cm: report.ai_dim_width_cm,
    ai_dim_height_cm: report.ai_dim_height_cm,
    ai_weight_min_kg: report.ai_weight_min_kg,
    ai_weight_max_kg: report.ai_weight_max_kg,
    ai_estimated_quantity: report.ai_estimated_quantity,
    ai_description: report.ai_description,
    ai_confidence: report.ai_confidence,
    ai_manual_review_required: report.ai_manual_review_required,
    ai_manual_review_reason: report.ai_manual_review_reason,
    reported_at: report.reported_at,
    approved_at: report.approved_at,
    assigned_at: report.assigned_at,
    started_at: report.started_at,
    cleaning_completed_at: report.cleaning_completed_at,
    verified_at: report.verified_at,
    rejected_at: report.rejected_at,
    latest_submission_status: report.latest_submission_status,
    work_rejected_at: report.work_rejected_at,
    work_rejection_remarks: report.work_rejection_remarks,
    submission,
    rejection_remarks: rejectionRemarks
  };
}

export async function listCompleted(workerId: string) {
  return query<Row>(
    `SELECT r.id, r.status, r.description, r.image_url AS complaint_image,
            l.name AS location_name, l.description AS location_description,
            ws.image_url AS completed_image, ws.description AS completion_note,
            ${TIMELINE_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN LATERAL (
       SELECT image_url, description, approved_at
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC
       LIMIT 1
     ) ws ON true
     ${TIMELINE_JOINS}
     WHERE r.assigned_worker_id = $1 AND r.status = 'completed'
     ORDER BY COALESCE(tl_ver.verified_at, r.updated_at) DESC`,
    [workerId]
  );
}
