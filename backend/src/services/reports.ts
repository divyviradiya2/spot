import { query, queryOne, withTransaction, lockReport, type Row } from '../lib/db.js';
import { AppError } from '../lib/errors.js';
import {
  assertReliableGps,
  haversineDistanceMeters,
  MAX_STUDENT_GPS_ACCURACY_M,
  type GpsCapture
} from '../lib/geo.js';
import { analyzeReportImageAsync } from './ai.js';
import { TIMELINE_COMPUTED_COLUMNS, TIMELINE_JOINS } from './timeline.js';

export type Report = Row;

export async function listLocations() {
  return query<Row>(
    `SELECT id, name, description, latitude, longitude, allowed_radius_m, created_at, updated_at
     FROM locations
     ORDER BY name COLLATE "C"`
  );
}

export type CreateReportInput = {
  locationId: string;
  description: string;
  imageUrl: string;
  gps: GpsCapture;
};

export async function createReport(studentId: string, input: CreateReportInput) {
  const location = await queryOne<Row>(
    'SELECT id, name, latitude, longitude, allowed_radius_m FROM locations WHERE id = $1',
    [input.locationId]
  );
  if (!location) throw AppError.badRequest('Unknown location');

  if (location.latitude == null || location.longitude == null) {
    throw AppError.badRequest(
      'This location does not have GPS coordinates configured yet. Ask a contractor to set its coordinates.'
    );
  }

  const capturedAt = assertReliableGps(input.gps, MAX_STUDENT_GPS_ACCURACY_M);
  const distanceM = haversineDistanceMeters(
    input.gps.latitude,
    input.gps.longitude,
    Number(location.latitude),
    Number(location.longitude)
  );
  const allowedRadiusM = Number(location.allowed_radius_m ?? 50);
  if (distanceM > allowedRadiusM) {
    throw AppError.badRequest(
      `You are ${Math.round(distanceM)}m away from ${String(location.name)}. Move within ${allowedRadiusM}m of the location to submit a report.`
    );
  }

  const inserted = await queryOne<Row>(
    `INSERT INTO reports (
       student_id, location_id, description, image_url, status,
       reported_latitude, reported_longitude, gps_accuracy_m, gps_captured_at,
       ai_analysis_status
     )
     VALUES ($1, $2, $3, $4, 'pending', $5, $6, $7, $8, 'processing')
     RETURNING id`,
    [
      studentId,
      input.locationId,
      input.description.trim(),
      input.imageUrl,
      input.gps.latitude,
      input.gps.longitude,
      input.gps.accuracyM,
      capturedAt.toISOString()
    ]
  );
  if (!inserted) throw new Error('Failed to insert report');

  const reportId = inserted.id as string;
  void analyzeReportImageAsync(reportId, input.imageUrl);
  return getReportById(reportId);
}

export async function getReportById(reportId: string) {
  return queryOne<Row>(
    `SELECT r.*, l.name AS location_name, l.description AS location_description,
            l.latitude AS location_latitude, l.longitude AS location_longitude,
            l.allowed_radius_m AS location_allowed_radius_m,
            u.name AS student_name,
            w.name AS worker_name,
            ws.image_url AS last_image_url,
            ws.status AS last_submission_status,
            ws.description AS last_submission_description,
            ws.approved_at AS completed_at,
            ${TIMELINE_COMPUTED_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     JOIN users u ON u.id = r.student_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN LATERAL (
       SELECT image_url, status, description, approved_at
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC
       LIMIT 1
     ) ws ON true
     ${TIMELINE_JOINS}
     WHERE r.id = $1`,
    [reportId]
  );
}

export async function listMyReports(studentId: string) {
  return query<Row>(
    `SELECT r.*, l.name AS location_name, l.description AS location_description,
            w.name AS worker_name,
            ws.image_url AS last_image_url, ws.status AS last_submission_status,
            ${TIMELINE_COMPUTED_COLUMNS}
     FROM reports r
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN LATERAL (
       SELECT image_url, status
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC
       LIMIT 1
     ) ws ON true
     ${TIMELINE_JOINS}
     WHERE r.student_id = $1
     ORDER BY r.created_at DESC`,
    [studentId]
  );
}

export async function assertCanReadReport(reportId: string, userId: string) {
  const report = await queryOne<Row>('SELECT student_id FROM reports WHERE id = $1', [reportId]);
  if (!report) throw AppError.notFound('Report not found');
  if (report.student_id !== userId) throw AppError.forbidden('You can only view your own reports');
}

export async function getReportWithReviews(reportId: string) {
  const report = await getReportById(reportId);
  if (!report) throw AppError.notFound('Report not found');

  const reviews = await query<Row>(
    `SELECT rr.id, rr.review_type, rr.decision, rr.remarks, rr.created_at, u.name AS reviewer_name
     FROM report_reviews rr
     JOIN users u ON u.id = rr.contractor_id
     WHERE rr.report_id = $1
     ORDER BY rr.created_at ASC`,
    [reportId]
  );

  // Only expose contractor-approved cleaning submissions to the student.
  const submissions = await query<Row>(
    `SELECT id, image_url, description, status, submitted_at, approved_at
     FROM work_submissions
     WHERE report_id = $1 AND status = 'approved'
     ORDER BY approved_at DESC NULLS LAST, submitted_at DESC`,
    [reportId]
  );

  return { ...report, reviews, submissions };
}

export async function approveReport(contractorId: string, reportId: string, remarks?: string) {
  const trimmedRemarks = remarks?.trim() || null;
  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.status !== 'pending') {
      throw AppError.conflict('Only pending reports can be approved');
    }
    await client.query(
      `UPDATE reports SET status = 'approved', contractor_id = $2, updated_at = NOW() WHERE id = $1`,
      [reportId, contractorId]
    );
    await client.query(
      `INSERT INTO report_reviews (report_id, contractor_id, review_type, decision, remarks)
       VALUES ($1, $2, 'report', 'approved', $3)`,
      [reportId, contractorId, trimmedRemarks]
    );
  });
  return getReportById(reportId);
}

export async function rejectReport(contractorId: string, reportId: string, remarks?: string) {
  const trimmedRemarks = remarks?.trim() || null;
  await withTransaction(async (client) => {
    const report = await lockReport(client, reportId);
    if (report.status !== 'pending') {
      throw AppError.conflict('Only pending reports can be rejected');
    }
    await client.query(
      `UPDATE reports SET status = 'rejected', contractor_id = $2, updated_at = NOW() WHERE id = $1`,
      [reportId, contractorId]
    );
    await client.query(
      `INSERT INTO report_reviews (report_id, contractor_id, review_type, decision, remarks)
       VALUES ($1, $2, 'report', 'rejected', $3)`,
      [reportId, contractorId, trimmedRemarks]
    );
  });
  return getReportById(reportId);
}
