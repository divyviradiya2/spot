import PDFDocument from 'pdfkit';
import { query, type Row } from '../lib/db.js';
import { AppError } from '../lib/errors.js';

export type ExportPreset =
  | 'last_7_days'
  | 'last_30_days'
  | 'last_week'
  | 'last_month'
  | 'this_month'
  | 'custom';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function istParts(date: Date): { year: number; month: number; day: number; dayOfWeek: number } {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay()
  };
}

function istMidnightUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function formatIstDate(date: Date): string {
  const p = istParts(date);
  return `${p.year}-${String(p.month + 1).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function formatIstDateTime(value: unknown): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function formatDurationMinutes(mins: number | null): string {
  if (mins == null || !Number.isFinite(mins)) return '—';
  if (mins < 60) return `${Math.round(mins)}m`;
  const hrs = Math.floor(mins / 60);
  const rem = Math.round(mins % 60);
  if (hrs < 24) return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
}

function diffMinutes(start: unknown, end: unknown): number | null {
  if (!start || !end) return null;
  const s = start instanceof Date ? start : new Date(String(start));
  const e = end instanceof Date ? end : new Date(String(end));
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
  const mins = (e.getTime() - s.getTime()) / 60_000;
  return mins >= 0 ? mins : null;
}

/** Resolves inclusive Asia/Kolkata date boundaries [startUtc, endExclusiveUtc). */
export function resolveExportPeriod(params: {
  preset?: string;
  startDate?: string;
  endDate?: string;
}): {
  preset: ExportPreset;
  startDate: string;
  endDate: string;
  startUtc: Date;
  endExclusiveUtc: Date;
} {
  const preset = (params.preset || 'last_7_days') as ExportPreset;
  const now = new Date();
  const today = istParts(now);
  const todayStart = istMidnightUtc(today.year, today.month, today.day);

  if (preset === 'last_7_days') {
    const startUtc = new Date(todayStart.getTime() - 6 * DAY_MS);
    const endExclusiveUtc = new Date(todayStart.getTime() + DAY_MS);
    return {
      preset,
      startDate: formatIstDate(startUtc),
      endDate: formatIstDate(todayStart),
      startUtc,
      endExclusiveUtc
    };
  }

  if (preset === 'last_30_days') {
    const startUtc = new Date(todayStart.getTime() - 29 * DAY_MS);
    const endExclusiveUtc = new Date(todayStart.getTime() + DAY_MS);
    return {
      preset,
      startDate: formatIstDate(startUtc),
      endDate: formatIstDate(todayStart),
      startUtc,
      endExclusiveUtc
    };
  }

  if (preset === 'last_week') {
    const daysSinceMon = (today.dayOfWeek + 6) % 7;
    const thisWeekMon = new Date(todayStart.getTime() - daysSinceMon * DAY_MS);
    const lastWeekMon = new Date(thisWeekMon.getTime() - 7 * DAY_MS);
    const lastWeekSun = new Date(thisWeekMon.getTime() - DAY_MS);
    return {
      preset,
      startDate: formatIstDate(lastWeekMon),
      endDate: formatIstDate(lastWeekSun),
      startUtc: lastWeekMon,
      endExclusiveUtc: thisWeekMon
    };
  }

  if (preset === 'this_month') {
    const monthStart = istMidnightUtc(today.year, today.month, 1);
    const endExclusiveUtc = new Date(todayStart.getTime() + DAY_MS);
    return {
      preset,
      startDate: formatIstDate(monthStart),
      endDate: formatIstDate(todayStart),
      startUtc: monthStart,
      endExclusiveUtc
    };
  }

  if (preset === 'last_month') {
    const thisMonthStart = istMidnightUtc(today.year, today.month, 1);
    const prevMonthYear = today.month === 0 ? today.year - 1 : today.year;
    const prevMonth = today.month === 0 ? 11 : today.month - 1;
    const prevMonthStart = istMidnightUtc(prevMonthYear, prevMonth, 1);
    const prevMonthEnd = new Date(thisMonthStart.getTime() - DAY_MS);
    return {
      preset,
      startDate: formatIstDate(prevMonthStart),
      endDate: formatIstDate(prevMonthEnd),
      startUtc: prevMonthStart,
      endExclusiveUtc: thisMonthStart
    };
  }

  if (preset === 'custom') {
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (
      !params.startDate ||
      !params.endDate ||
      !dateRe.test(params.startDate) ||
      !dateRe.test(params.endDate)
    ) {
      throw AppError.badRequest('Custom range requires valid startDate and endDate (YYYY-MM-DD)');
    }
    const [sy, sm, sd] = params.startDate.split('-').map(Number);
    const [ey, em, ed] = params.endDate.split('-').map(Number);
    const startUtc = istMidnightUtc(sy, sm - 1, sd);
    const endStartUtc = istMidnightUtc(ey, em - 1, ed);
    if (endStartUtc.getTime() < startUtc.getTime()) {
      throw AppError.badRequest('End date must be on or after start date');
    }
    return {
      preset,
      startDate: params.startDate,
      endDate: params.endDate,
      startUtc,
      endExclusiveUtc: new Date(endStartUtc.getTime() + DAY_MS)
    };
  }

  throw AppError.badRequest('Unsupported date preset');
}

export async function queryExportReports(
  contractorId: string,
  startUtc: Date,
  endExclusiveUtc: Date
) {
  return query<Row>(
    `SELECT r.id,
            s.name AS student_name,
            l.name AS location_name,
            r.description,
            r.created_at AS submitted_at,
            apr.approved_at,
            r.assigned_at,
            r.started_at,
            r.status,
            w.name AS worker_name,
            c.name AS contractor_name,
            ws.submitted_at AS work_submitted_at,
            aws.approved_at AS completed_at,
            rej.rejected_at,
            rej.rejection_remarks,
            COALESCE(wrk_rej.work_rejection_count, 0)::int AS work_rejection_count,
            r.reported_latitude,
            r.reported_longitude,
            r.gps_accuracy_m,
            r.image_url AS complaint_image_url,
            COALESCE(aws.image_url, ws.image_url) AS completion_image_url,
            r.ai_analysis_status,
            r.ai_trash_detected,
            r.ai_trash_category,
            r.ai_waste_type,
            r.ai_dim_length_cm,
            r.ai_dim_width_cm,
            r.ai_dim_height_cm,
            r.ai_weight_min_kg,
            r.ai_weight_max_kg,
            r.ai_estimated_quantity,
            r.ai_description,
            r.ai_confidence,
            r.ai_manual_review_required,
            r.ai_manual_review_reason
     FROM reports r
     JOIN users s ON s.id = r.student_id
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN users c ON c.id = r.contractor_id
     LEFT JOIN LATERAL (
       SELECT created_at AS approved_at
       FROM report_reviews
       WHERE report_id = r.id AND review_type = 'report' AND decision = 'approved'
       ORDER BY created_at ASC
       LIMIT 1
     ) apr ON true
     LEFT JOIN LATERAL (
       SELECT created_at AS rejected_at, remarks AS rejection_remarks
       FROM report_reviews
       WHERE report_id = r.id AND review_type = 'report' AND decision = 'rejected'
       ORDER BY created_at DESC
       LIMIT 1
     ) rej ON true
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS work_rejection_count
       FROM report_reviews
       WHERE report_id = r.id AND review_type = 'work' AND decision = 'rejected'
     ) wrk_rej ON true
     LEFT JOIN LATERAL (
       SELECT image_url, submitted_at
       FROM work_submissions
       WHERE report_id = r.id
       ORDER BY submitted_at DESC
       LIMIT 1
     ) ws ON true
     LEFT JOIN LATERAL (
       SELECT image_url, approved_at
       FROM work_submissions
       WHERE report_id = r.id AND status = 'approved'
       ORDER BY approved_at DESC NULLS LAST, submitted_at DESC
       LIMIT 1
     ) aws ON true
     WHERE (r.contractor_id = $1 OR r.status = 'pending')
       AND r.created_at >= $2
       AND r.created_at < $3
     ORDER BY r.created_at DESC`,
    [contractorId, startUtc.toISOString(), endExclusiveUtc.toISOString()]
  );
}

export interface LocationAnalytics {
  locationName: string;
  total: number;
  completed: number;
  active: number;
  rejected: number;
  completionRatePct: number;
  weightMinKg: number;
  weightMaxKg: number;
}

export interface WorkerAnalytics {
  workerName: string;
  assigned: number;
  completed: number;
  active: number;
  workRejections: number;
  avgCleaningMinutes: number | null;
  weightMinKg: number;
  weightMaxKg: number;
}

export interface ExportAnalytics {
  total: number;
  completed: number;
  active: number;
  rejected: number;
  completionRatePct: number;
  byStatus: Record<string, number>;
  avgApprovalMinutes: number | null;
  avgResolutionMinutes: number | null;
  totalWorkRejections: number;
  aiAnalyzedCount: number;
  manualReviewCount: number;
  totalWeightMinKg: number;
  totalWeightMaxKg: number;
  wasteTypes: Record<string, number>;
  topCategories: Array<{ category: string; count: number }>;
  locationStats: LocationAnalytics[];
  workerStats: WorkerAnalytics[];
}

export function computeExportAnalytics(rows: Row[]): ExportAnalytics {
  const byStatus: Record<string, number> = {};
  const wasteTypes: Record<string, number> = {};
  const categoryMap = new Map<string, number>();

  const locMap = new Map<string, LocationAnalytics>();
  const workerMap = new Map<
    string,
    WorkerAnalytics & { cleanMinsSum: number; cleanMinsCount: number }
  >();

  let completed = 0;
  let active = 0;
  let rejected = 0;
  let approvalSum = 0;
  let approvalCount = 0;
  let resolutionSum = 0;
  let resolutionCount = 0;
  let totalWorkRejections = 0;
  let aiAnalyzedCount = 0;
  let manualReviewCount = 0;
  let totalWeightMinKg = 0;
  let totalWeightMaxKg = 0;

  for (const r of rows) {
    const status = String(r.status);
    byStatus[status] = (byStatus[status] ?? 0) + 1;

    const isCompleted = status === 'completed';
    const isRejected = status === 'rejected';
    const isActive = !isCompleted && !isRejected;
    if (isCompleted) completed++;
    else if (isRejected) rejected++;
    else active++;

    const apprM = diffMinutes(r.submitted_at, r.approved_at);
    if (apprM !== null) {
      approvalSum += apprM;
      approvalCount++;
    }
    if (isCompleted) {
      const resM = diffMinutes(r.submitted_at, r.completed_at);
      if (resM !== null) {
        resolutionSum += resM;
        resolutionCount++;
      }
    }

    const workRej = Number(r.work_rejection_count ?? 0);
    totalWorkRejections += workRej;

    if (r.ai_analysis_status === 'completed') aiAnalyzedCount++;
    if (r.ai_manual_review_required) manualReviewCount++;
    if (r.ai_waste_type) {
      const wt = String(r.ai_waste_type);
      wasteTypes[wt] = (wasteTypes[wt] ?? 0) + 1;
    }
    if (r.ai_trash_category) {
      const cat = String(r.ai_trash_category);
      categoryMap.set(cat, (categoryMap.get(cat) ?? 0) + 1);
    }

    const wMin = r.ai_weight_min_kg != null ? Number(r.ai_weight_min_kg) : 0;
    const wMax = r.ai_weight_max_kg != null ? Number(r.ai_weight_max_kg) : wMin;
    if (Number.isFinite(wMin)) totalWeightMinKg += wMin;
    if (Number.isFinite(wMax)) totalWeightMaxKg += wMax;

    // Location aggregation
    const locName = String(r.location_name);
    const loc = locMap.get(locName) ?? {
      locationName: locName,
      total: 0,
      completed: 0,
      active: 0,
      rejected: 0,
      completionRatePct: 0,
      weightMinKg: 0,
      weightMaxKg: 0
    };
    loc.total++;
    if (isCompleted) loc.completed++;
    else if (isRejected) loc.rejected++;
    else loc.active++;
    if (Number.isFinite(wMin)) loc.weightMinKg += wMin;
    if (Number.isFinite(wMax)) loc.weightMaxKg += wMax;
    locMap.set(locName, loc);

    // Worker aggregation
    if (r.worker_name) {
      const wName = String(r.worker_name);
      const w = workerMap.get(wName) ?? {
        workerName: wName,
        assigned: 0,
        completed: 0,
        active: 0,
        workRejections: 0,
        avgCleaningMinutes: null,
        weightMinKg: 0,
        weightMaxKg: 0,
        cleanMinsSum: 0,
        cleanMinsCount: 0
      };
      w.assigned++;
      if (isCompleted) w.completed++;
      else if (isActive) w.active++;
      w.workRejections += workRej;
      if (isCompleted) {
        w.weightMinKg += Number.isFinite(wMin) ? wMin : 0;
        w.weightMaxKg += Number.isFinite(wMax) ? wMax : 0;
      }
      const cleanM = diffMinutes(r.started_at ?? r.assigned_at, r.completed_at ?? r.work_submitted_at);
      if (cleanM !== null) {
        w.cleanMinsSum += cleanM;
        w.cleanMinsCount++;
      }
      workerMap.set(wName, w);
    }
  }

  const locationStats = Array.from(locMap.values())
    .map((l) => ({
      ...l,
      completionRatePct: l.total > 0 ? Math.round((l.completed / l.total) * 100) : 0,
      weightMinKg: Math.round(l.weightMinKg * 10) / 10,
      weightMaxKg: Math.round(l.weightMaxKg * 10) / 10
    }))
    .sort((a, b) => b.total - a.total || b.completed - a.completed || a.locationName.localeCompare(b.locationName));

  const workerStats = Array.from(workerMap.values())
    .map(({ cleanMinsSum, cleanMinsCount, ...rest }) => ({
      ...rest,
      avgCleaningMinutes: cleanMinsCount > 0 ? cleanMinsSum / cleanMinsCount : null,
      weightMinKg: Math.round(rest.weightMinKg * 10) / 10,
      weightMaxKg: Math.round(rest.weightMaxKg * 10) / 10
    }))
    .sort((a, b) => b.completed - a.completed || b.assigned - a.assigned || a.workerName.localeCompare(b.workerName));

  const topCategories = Array.from(categoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const total = rows.length;
  return {
    total,
    completed,
    active,
    rejected,
    completionRatePct: total > 0 ? Math.round((completed / total) * 100) : 0,
    byStatus,
    avgApprovalMinutes: approvalCount > 0 ? approvalSum / approvalCount : null,
    avgResolutionMinutes: resolutionCount > 0 ? resolutionSum / resolutionCount : null,
    totalWorkRejections,
    aiAnalyzedCount,
    manualReviewCount,
    totalWeightMinKg: Math.round(totalWeightMinKg * 10) / 10,
    totalWeightMaxKg: Math.round(totalWeightMaxKg * 10) / 10,
    wasteTypes,
    topCategories,
    locationStats,
    workerStats
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatDimensions(r: Row): string {
  if (r.ai_dim_length_cm == null && r.ai_dim_width_cm == null && r.ai_dim_height_cm == null) return '';
  return `${r.ai_dim_length_cm ?? '?'} x ${r.ai_dim_width_cm ?? '?'} x ${r.ai_dim_height_cm ?? '?'} cm`;
}

function formatWeight(r: Row): string {
  if (r.ai_weight_min_kg == null && r.ai_weight_max_kg == null) return '';
  if (r.ai_weight_min_kg != null && r.ai_weight_max_kg != null) {
    return `${r.ai_weight_min_kg}-${r.ai_weight_max_kg} kg`;
  }
  return `${r.ai_weight_min_kg ?? r.ai_weight_max_kg} kg`;
}

function formatStatusLabel(status: unknown): string {
  switch (String(status)) {
    case 'pending':
      return 'Reported';
    case 'approved':
      return 'Approved';
    case 'assigned':
      return 'Worker Assigned';
    case 'in_progress':
      return 'Cleaning Started';
    case 'work_submitted':
      return 'Cleaning Completed';
    case 'completed':
      return 'Verified';
    case 'rejected':
      return 'Report Rejected';
    default:
      return String(status);
  }
}

function formatWasteTypeLabel(wasteType: unknown): string {
  if (!wasteType) return '';
  const s = String(wasteType).toLowerCase();
  if (s === 'dry') return 'Dry';
  if (s === 'wet') return 'Wet';
  if (s === 'mixed') return 'Mixed';
  if (s === 'unknown') return 'Unspecified';
  return String(wasteType);
}

function formatAiStatusLabel(status: unknown, manualRequired: unknown): string {
  if (manualRequired) return 'Manual Review Required';
  switch (String(status)) {
    case 'completed':
      return 'Verified by AI';
    case 'processing':
      return 'Analyzing';
    case 'manual_review':
      return 'Manual Review Required';
    case 'failed':
      return 'Manual Review Required';
    case 'not_run':
      return 'Not Analyzed';
    default:
      return 'Not Analyzed';
  }
}

export function buildReportsCsv(
  rows: Row[],
  period?: { startDate: string; endDate: string }
): string {
  const analytics = computeExportAnalytics(rows);
  const lines: string[] = [];
  const pushRow = (cells: unknown[]) => lines.push(cells.map(escapeCsvCell).join(','));

  // Section 1: Executive & Billing Summary
  pushRow(['spot — Campus Cleaning Operations & Billing Report']);
  if (period) {
    pushRow(['Reporting Period (Asia/Kolkata)', `${period.startDate} to ${period.endDate}`]);
  }
  pushRow(['Generated At (IST)', formatIstDateTime(new Date())]);
  pushRow([]);
  pushRow(['EXECUTIVE & SLA SUMMARY', 'VALUE']);
  pushRow(['Total Reports', analytics.total]);
  pushRow(['Verified / Billed Reports', analytics.completed]);
  pushRow(['Completion Rate', `${analytics.completionRatePct}%`]);
  pushRow(['Active Pipeline Reports', analytics.active]);
  pushRow(['Rejected Reports', analytics.rejected]);
  pushRow(['Avg Contractor Approval Time', formatDurationMinutes(analytics.avgApprovalMinutes)]);
  pushRow(['Avg Resolution Time', formatDurationMinutes(analytics.avgResolutionMinutes)]);
  pushRow(['Total Work Rework / Rejections', analytics.totalWorkRejections]);
  pushRow([
    'Estimated Total Waste Weight',
    analytics.totalWeightMaxKg > 0
      ? `${analytics.totalWeightMinKg}-${analytics.totalWeightMaxKg} kg`
      : 'N/A'
  ]);
  pushRow(['AI Auto-Classified Reports', analytics.aiAnalyzedCount]);
  pushRow(['Manual Review Required', analytics.manualReviewCount]);
  pushRow([
    'Waste Type Mix',
    Object.keys(analytics.wasteTypes).length > 0
      ? Object.entries(analytics.wasteTypes)
          .map(([k, v]) => `${formatWasteTypeLabel(k)}: ${v}`)
          .join(' | ')
      : 'N/A'
  ]);

  // Section 2: Location Hotspots
  if (analytics.locationStats.length > 0) {
    pushRow([]);
    pushRow(['LOCATION HOTSPOTS (MOST REPORTED AREAS)']);
    pushRow([
      'Location',
      'Total Reports',
      'Verified',
      'Active',
      'Rejected',
      'Completion Rate',
      'Est. Weight Range (kg)'
    ]);
    for (const l of analytics.locationStats) {
      pushRow([
        l.locationName,
        l.total,
        l.completed,
        l.active,
        l.rejected,
        `${l.completionRatePct}%`,
        l.weightMaxKg > 0 ? `${l.weightMinKg}-${l.weightMaxKg}` : ''
      ]);
    }
  }

  // Section 3: Worker Performance & Billing
  if (analytics.workerStats.length > 0) {
    pushRow([]);
    pushRow(['WORKER PERFORMANCE & BILLING SUMMARY']);
    pushRow([
      'Worker',
      'Assigned',
      'Verified',
      'Active',
      'Work Rework',
      'Avg Cleaning Time',
      'Est. Weight Cleared (kg)'
    ]);
    for (const w of analytics.workerStats) {
      pushRow([
        w.workerName,
        w.assigned,
        w.completed,
        w.active,
        w.workRejections,
        formatDurationMinutes(w.avgCleaningMinutes),
        w.weightMaxKg > 0 ? `${w.weightMinKg}-${w.weightMaxKg}` : ''
      ]);
    }
  }

  // Section 4: Trash Categories
  if (analytics.topCategories.length > 0) {
    pushRow([]);
    pushRow(['TRASH CATEGORIES BREAKDOWN']);
    pushRow(['Category', 'Reports']);
    for (const c of analytics.topCategories) {
      pushRow([c.category, c.count]);
    }
  }

  // Section 5: Detailed Report Records
  pushRow([]);
  pushRow(['DETAILED REPORT RECORDS']);
  const headers = [
    'Report ID',
    'Student Name',
    'Campus Location',
    'Original Description',
    'Report Submission Date (IST)',
    'Approved Date (IST)',
    'Assigned Date (IST)',
    'Cleaning Started Date (IST)',
    'Work Submission Date (IST)',
    'Completion Date (IST)',
    'Current Status',
    'Assigned Worker',
    'Contractor',
    'Work Rework Count',
    'Reported GPS',
    'GPS Accuracy (m)',
    'AI Analysis Status',
    'AI Trash Detected',
    'Trash Category',
    'Waste Type',
    'Estimated Dimensions',
    'Estimated Weight',
    'Estimated Quantity',
    'AI Confidence %',
    'AI Description',
    'Manual Review Reason',
    'Original Complaint Image',
    'Cleaning Completion Image'
  ];

  pushRow(headers);
  for (const r of rows) {
    const aiStatus = formatAiStatusLabel(r.ai_analysis_status, r.ai_manual_review_required);
    const trashDetected =
      r.ai_trash_detected === true ? 'Yes' : r.ai_trash_detected === false ? 'No' : 'Pending / N/A';
    const gpsCoords =
      r.reported_latitude != null && r.reported_longitude != null
        ? `${r.reported_latitude}, ${r.reported_longitude}`
        : '';
    const confPct =
      r.ai_confidence != null ? `${Math.round(Number(r.ai_confidence) * 100)}%` : '';

    pushRow([
      r.id,
      r.student_name,
      r.location_name,
      r.description,
      formatIstDateTime(r.submitted_at),
      formatIstDateTime(r.approved_at),
      formatIstDateTime(r.assigned_at),
      formatIstDateTime(r.started_at),
      formatIstDateTime(r.work_submitted_at),
      formatIstDateTime(r.completed_at),
      formatStatusLabel(r.status),
      r.worker_name ?? '',
      r.contractor_name ?? '',
      Number(r.work_rejection_count ?? 0),
      gpsCoords,
      r.gps_accuracy_m != null ? Math.round(Number(r.gps_accuracy_m)) : '',
      aiStatus,
      trashDetected,
      r.ai_trash_category ?? '',
      formatWasteTypeLabel(r.ai_waste_type),
      formatDimensions(r),
      formatWeight(r),
      r.ai_estimated_quantity ?? '',
      confPct,
      r.ai_description ?? '',
      r.ai_manual_review_reason ?? '',
      r.complaint_image_url ?? '',
      r.completion_image_url ?? ''
    ]);
  }
  return '\uFEFF' + lines.join('\r\n');
}

const LEFT = 40;
const PAGE_WIDTH = 595.28; // A4
const CONTENT_WIDTH = PAGE_WIDTH - LEFT * 2; // 515.28
const PAGE_BOTTOM = 775;

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number) {
  if (doc.y + neededHeight > PAGE_BOTTOM) {
    doc.addPage();
  }
}

function drawSectionHeading(doc: PDFKit.PDFDocument, title: string) {
  ensureSpace(doc, 32);
  doc.moveDown(0.5);
  const y = doc.y;
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#1C1C1E').text(title, LEFT, y);
  const lineY = doc.y + 3;
  doc
    .moveTo(LEFT, lineY)
    .lineTo(LEFT + CONTENT_WIDTH, lineY)
    .lineWidth(0.75)
    .strokeColor('#D1D1D6')
    .stroke();
  doc.y = lineY + 8;
}

function drawTable(
  doc: PDFKit.PDFDocument,
  columns: Array<{ label: string; width: number; align?: 'left' | 'right' }>,
  rows: string[][]
) {
  const headerH = 20;
  const rowH = 19;

  const drawHeader = () => {
    ensureSpace(doc, headerH + rowH);
    const y = doc.y;
    doc.rect(LEFT, y, CONTENT_WIDTH, headerH).fill('#F2F2F7');
    let x = LEFT + 6;
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#6E6E73');
    for (const col of columns) {
      doc.text(col.label, x, y + 6, {
        width: col.width - 8,
        align: col.align ?? 'left',
        lineBreak: false
      });
      x += col.width;
    }
    doc.y = y + headerH;
  };

  drawHeader();

  for (let i = 0; i < rows.length; i++) {
    if (doc.y + rowH > PAGE_BOTTOM) {
      doc.addPage();
      drawHeader();
    }
    const y = doc.y;
    if (i % 2 === 1) {
      doc.rect(LEFT, y, CONTENT_WIDTH, rowH).fill('#FAFAFC');
    }
    let x = LEFT + 6;
    doc.font('Helvetica').fontSize(8.5).fillColor('#1C1C1E');
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      doc.text(rows[i][c] ?? '', x, y + 5, {
        width: col.width - 8,
        align: col.align ?? 'left',
        lineBreak: false,
        ellipsis: true
      });
      x += col.width;
    }
    doc
      .moveTo(LEFT, y + rowH)
      .lineTo(LEFT + CONTENT_WIDTH, y + rowH)
      .lineWidth(0.4)
      .strokeColor('#E5E5EA')
      .stroke();
    doc.y = y + rowH;
  }
  doc.moveDown(0.5);
}

export async function buildReportsPdf(
  rows: Row[],
  period: { startDate: string; endDate: string }
): Promise<Buffer> {
  const analytics = computeExportAnalytics(rows);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: LEFT, size: 'A4', bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // 1. Report Title Header
    doc.font('Helvetica-Bold').fontSize(18).fillColor('#1C1C1E').text('spot — Operations & Billing Report', LEFT, 40);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#6E6E73')
      .text(`Reporting Period: ${period.startDate} to ${period.endDate} (Asia/Kolkata)`, LEFT, doc.y + 3)
      .text(`Generated: ${formatIstDateTime(new Date())}`, LEFT, doc.y + 1);
    doc.y += 12;

    // 2. KPI Cards (4 equal boxes on one clean row)
    const cardGap = 8;
    const cardW = (CONTENT_WIDTH - cardGap * 3) / 4;
    const cardH = 48;
    const cardsY = doc.y;
    const kpis = [
      { label: 'TOTAL REPORTS', value: String(analytics.total) },
      { label: 'VERIFIED / BILLED', value: `${analytics.completed} (${analytics.completionRatePct}%)` },
      { label: 'AVG RESOLUTION', value: formatDurationMinutes(analytics.avgResolutionMinutes) },
      {
        label: 'EST. WASTE WEIGHT',
        value:
          analytics.totalWeightMaxKg > 0
            ? `${analytics.totalWeightMinKg}–${analytics.totalWeightMaxKg} kg`
            : '—'
      }
    ];

    for (let i = 0; i < kpis.length; i++) {
      const cx = LEFT + i * (cardW + cardGap);
      doc
        .roundedRect(cx, cardsY, cardW, cardH, 5)
        .fillAndStroke('#F8F8FA', '#E5E5EA');
      doc
        .font('Helvetica-Bold')
        .fontSize(7)
        .fillColor('#6E6E73')
        .text(kpis[i].label, cx + 10, cardsY + 9, { width: cardW - 20, lineBreak: false });
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#1C1C1E')
        .text(kpis[i].value, cx + 10, cardsY + 23, { width: cardW - 20, lineBreak: false });
    }
    doc.y = cardsY + cardH + 10;

    // 3. Performance & Quality Summary
    drawSectionHeading(doc, 'Performance, SLA & Quality Summary');
    const summaryPairs: Array<[string, string]> = [
      ['Active Pipeline', `${analytics.active} reports (pending / approved / in cleaning)`],
      ['Rejected Reports', `${analytics.rejected} reports`],
      ['Avg Contractor Approval Time', formatDurationMinutes(analytics.avgApprovalMinutes)],
      ['Work Rework / Rejections', `${analytics.totalWorkRejections} resubmission(s) required`],
      [
        'AI Analysis Coverage',
        `${analytics.aiAnalyzedCount} auto-classified · ${analytics.manualReviewCount} manual review`
      ],
      [
        'Waste Type Mix',
        Object.keys(analytics.wasteTypes).length > 0
          ? Object.entries(analytics.wasteTypes)
              .map(([k, v]) => `${formatWasteTypeLabel(k)}: ${v}`)
              .join('  ·  ')
          : 'No AI waste classification in period'
      ]
    ];

    for (const [k, v] of summaryPairs) {
      ensureSpace(doc, 16);
      const rowY = doc.y;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6E6E73').text(k, LEFT, rowY, {
        width: 175,
        lineBreak: false
      });
      doc.font('Helvetica').fontSize(8.5).fillColor('#1C1C1E').text(v, LEFT + 180, rowY, {
        width: CONTENT_WIDTH - 180
      });
      doc.y = Math.max(doc.y, rowY + 14);
    }

    // 4. Location Hotspots (which location got the most reports)
    if (analytics.locationStats.length > 0) {
      drawSectionHeading(doc, 'Location Hotspots (Most Reported Areas)');
      drawTable(
        doc,
        [
          { label: 'Location', width: 215 },
          { label: 'Total', width: 50, align: 'right' },
          { label: 'Verified', width: 58, align: 'right' },
          { label: 'Active', width: 52, align: 'right' },
          { label: 'Rejected', width: 58, align: 'right' },
          { label: 'Rate', width: 82, align: 'right' }
        ],
        analytics.locationStats.map((l) => [
          l.locationName,
          String(l.total),
          String(l.completed),
          String(l.active),
          String(l.rejected),
          `${l.completionRatePct}%`
        ])
      );
    }

    // 5. Worker Performance & Billing Summary
    if (analytics.workerStats.length > 0) {
      drawSectionHeading(doc, 'Worker Performance & Billing Summary');
      drawTable(
        doc,
        [
          { label: 'Worker', width: 155 },
          { label: 'Assigned', width: 60, align: 'right' },
          { label: 'Verified', width: 60, align: 'right' },
          { label: 'Rework', width: 55, align: 'right' },
          { label: 'Avg Clean', width: 85, align: 'right' },
          { label: 'Est. Weight', width: 100, align: 'right' }
        ],
        analytics.workerStats.map((w) => [
          w.workerName,
          String(w.assigned),
          String(w.completed),
          String(w.workRejections),
          formatDurationMinutes(w.avgCleaningMinutes),
          w.weightMaxKg > 0 ? `${w.weightMinKg}–${w.weightMaxKg} kg` : '—'
        ])
      );
    }

    // 6. Top Trash Categories
    if (analytics.topCategories.length > 0) {
      drawSectionHeading(doc, 'Trash Categories Breakdown');
      drawTable(
        doc,
        [
          { label: 'Trash Category', width: 350 },
          { label: 'Reports', width: 165, align: 'right' }
        ],
        analytics.topCategories.map((c) => [c.category, String(c.count)])
      );
    }

    // 7. Detailed Report Records
    drawSectionHeading(doc, `Detailed Report Log (${rows.length})`);
    if (rows.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#6E6E73').text('No reports found in this period.', LEFT);
    } else {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        ensureSpace(doc, 105);

        const cardTop = doc.y;
        const headerH = 22;
        const statusLabel = formatStatusLabel(r.status);
        const statusColor =
          r.status === 'completed'
            ? '#15803D'
            : r.status === 'rejected'
              ? '#DC2626'
              : r.status === 'work_submitted'
                ? '#007AFF'
                : '#B45309';

        // Card header strip
        doc.rect(LEFT, cardTop, CONTENT_WIDTH, headerH).fill('#F2F2F7');
        doc
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .fillColor('#1C1C1E')
          .text(`${i + 1}. ${String(r.location_name)}`, LEFT + 10, cardTop + 6, {
            width: CONTENT_WIDTH - 140,
            lineBreak: false,
            ellipsis: true
          });
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(statusColor)
          .text(statusLabel, LEFT + CONTENT_WIDTH - 130, cardTop + 6.5, {
            width: 120,
            align: 'right',
            lineBreak: false
          });

        doc.y = cardTop + headerH + 8;
        const bodyLeft = LEFT + 10;
        const bodyW = CONTENT_WIDTH - 20;

        // People & Issue description
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#1C1C1E')
          .text(String(r.description), bodyLeft, doc.y, { width: bodyW });

        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor('#6E6E73')
          .text(
            `Reported by ${r.student_name}  ·  Contractor: ${r.contractor_name ?? 'Unclaimed'}  ·  Worker: ${r.worker_name ?? 'Unassigned'}` +
              (Number(r.work_rejection_count ?? 0) > 0
                ? `  ·  Rework: ${Number(r.work_rejection_count)}x`
                : ''),
            bodyLeft,
            doc.y + 3,
            { width: bodyW }
          );

        // Lifecycle Timestamps (human-readable milestones)
        const milestones = [
          r.submitted_at ? `Reported: ${formatIstDateTime(r.submitted_at)}` : null,
          r.approved_at ? `Approved: ${formatIstDateTime(r.approved_at)}` : null,
          r.assigned_at ? `Assigned: ${formatIstDateTime(r.assigned_at)}` : null,
          r.started_at ? `Started: ${formatIstDateTime(r.started_at)}` : null,
          r.work_submitted_at ? `Submitted: ${formatIstDateTime(r.work_submitted_at)}` : null,
          r.completed_at ? `Verified: ${formatIstDateTime(r.completed_at)}` : null,
          r.rejected_at ? `Rejected: ${formatIstDateTime(r.rejected_at)}` : null
        ].filter(Boolean);

        if (milestones.length > 0) {
          doc
            .font('Helvetica')
            .fontSize(7.8)
            .fillColor('#374151')
            .text(milestones.join('   |   '), bodyLeft, doc.y + 3, { width: bodyW });
        }

        // AI Analysis (only meaningful fields, no raw enum noise)
        const aiStatusText = formatAiStatusLabel(r.ai_analysis_status, r.ai_manual_review_required);
        const aiParts = [
          `Trash Analysis: ${aiStatusText}`,
          r.ai_trash_category ? `Category: ${r.ai_trash_category}` : null,
          r.ai_waste_type && r.ai_waste_type !== 'unknown'
            ? `Type: ${formatWasteTypeLabel(r.ai_waste_type)}`
            : null,
          formatDimensions(r) ? `Est. Size: ${formatDimensions(r)}` : null,
          formatWeight(r) ? `Est. Weight: ${formatWeight(r)}` : null,
          r.ai_estimated_quantity ? `Qty: ${r.ai_estimated_quantity}` : null,
          r.ai_confidence != null ? `Match: ${Math.round(Number(r.ai_confidence) * 100)}%` : null
        ]
          .filter(Boolean)
          .join('  ·  ');

        doc
          .font('Helvetica')
          .fontSize(7.8)
          .fillColor('#4B5563')
          .text(aiParts, bodyLeft, doc.y + 3, { width: bodyW });

        if (r.ai_description) {
          doc
            .font('Helvetica')
            .fontSize(7.8)
            .fillColor('#4B5563')
            .text(`Summary: ${r.ai_description}`, bodyLeft, doc.y + 2, { width: bodyW });
        }

        // Photo links
        doc
          .font('Helvetica')
          .fontSize(7.8)
          .fillColor('#007AFF')
          .text('View Complaint Photo', bodyLeft, doc.y + 4, {
            link: String(r.complaint_image_url),
            continued: Boolean(r.completion_image_url)
          });
        if (r.completion_image_url) {
          doc.fillColor('#8E8E93').text('   ·   ', { continued: true });
          doc.fillColor('#007AFF').text('View Completion Photo', {
            link: String(r.completion_image_url)
          });
        }

        const cardBottom = doc.y + 8;
        doc
          .roundedRect(LEFT, cardTop, CONTENT_WIDTH, cardBottom - cardTop, 4)
          .lineWidth(0.6)
          .strokeColor('#E5E5EA')
          .stroke();
        doc.y = cardBottom + 10;
      }
    }

    // 8. Stamp Page Numbers on every page (disable bottom margin temporarily so footer never spawns extra pages)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#8E8E93')
        .text(
          `spot Campus Cleaning Report  ·  Page ${i + 1} of ${range.count}`,
          LEFT,
          805,
          { width: CONTENT_WIDTH, align: 'center', lineBreak: false }
        );
      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
  });
}
