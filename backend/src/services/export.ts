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
    dayOfWeek: shifted.getUTCDay() // 0 = Sun ... 6 = Sat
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
    // Monday-Sunday of previous week in Asia/Kolkata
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
    if (!params.startDate || !params.endDate || !dateRe.test(params.startDate) || !dateRe.test(params.endDate)) {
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
            r.status,
            w.name AS worker_name,
            c.name AS contractor_name,
            ws.submitted_at AS work_submitted_at,
            aws.approved_at AS completed_at,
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
            r.ai_manual_review_required,
            r.ai_manual_review_reason
     FROM reports r
     JOIN users s ON s.id = r.student_id
     JOIN locations l ON l.id = r.location_id
     LEFT JOIN users w ON w.id = r.assigned_worker_id
     LEFT JOIN users c ON c.id = r.contractor_id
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
    return `${r.ai_weight_min_kg}–${r.ai_weight_max_kg} kg`;
  }
  return `${r.ai_weight_min_kg ?? r.ai_weight_max_kg} kg`;
}

export function buildReportsCsv(rows: Row[]): string {
  const headers = [
    'Report ID',
    'Student Name',
    'Campus Location',
    'Original Description',
    'Report Submission Date (IST)',
    'Current Status',
    'Assigned Worker',
    'Contractor',
    'Work Submission Date (IST)',
    'Completion Date (IST)',
    'AI Trash Detected',
    'Trash Category',
    'Waste Type',
    'Estimated Dimensions',
    'Estimated Weight',
    'Estimated Quantity',
    'AI Description',
    'Manual Review Status',
    'Original Complaint Image',
    'Cleaning Completion Image'
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    const manualStatus = r.ai_manual_review_required
      ? `Required (${r.ai_manual_review_reason ?? r.ai_analysis_status})`
      : String(r.ai_analysis_status ?? 'not_run');
    const trashDetected =
      r.ai_trash_detected === true ? 'Yes' : r.ai_trash_detected === false ? 'No' : 'Pending / N/A';

    lines.push(
      [
        r.id,
        r.student_name,
        r.location_name,
        r.description,
        formatIstDateTime(r.submitted_at),
        r.status,
        r.worker_name ?? '',
        r.contractor_name ?? '',
        formatIstDateTime(r.work_submitted_at),
        formatIstDateTime(r.completed_at),
        trashDetected,
        r.ai_trash_category ?? '',
        r.ai_waste_type ?? '',
        formatDimensions(r),
        formatWeight(r),
        r.ai_estimated_quantity ?? '',
        r.ai_description ?? '',
        manualStatus,
        r.complaint_image_url ?? '',
        r.completion_image_url ?? ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  // UTF-8 BOM for Excel compatibility
  return '\uFEFF' + lines.join('\r\n');
}

export async function buildReportsPdf(
  rows: Row[],
  period: { startDate: string; endDate: string }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.fontSize(18).fillColor('#1C1C1E').text('spot — Campus Cleaning Report');
    doc
      .fontSize(10)
      .fillColor('#6E6E73')
      .text(`Period: ${period.startDate} to ${period.endDate} (Asia/Kolkata)`)
      .text(`Generated: ${formatIstDateTime(new Date())}`);
    doc.moveDown(0.8);

    // Summary counts
    const byStatus: Record<string, number> = {};
    for (const r of rows) {
      const s = String(r.status);
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }
    const summaryText =
      `Total Reports: ${rows.length}` +
      (rows.length > 0
        ? '   |   ' +
          Object.entries(byStatus)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' · ')
        : '');

    doc
      .rect(40, doc.y, 515, 26)
      .fill('#F2F2F7')
      .fillColor('#1C1C1E')
      .fontSize(9.5)
      .text(summaryText, 50, doc.y - 18, { width: 495 });
    doc.moveDown(1.4);

    if (rows.length === 0) {
      doc.fontSize(11).fillColor('#6E6E73').text('No reports found in the selected period.');
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (doc.y > 680) doc.addPage();

      doc
        .fontSize(11)
        .fillColor('#1C1C1E')
        .text(`${i + 1}. ${String(r.location_name)}  [${String(r.status).toUpperCase()}]`);
      doc
        .fontSize(8.5)
        .fillColor('#6E6E73')
        .text(
          `ID: ${r.id}  ·  Student: ${r.student_name}  ·  Submitted: ${formatIstDateTime(r.submitted_at)}`
        );
      doc.fontSize(9.5).fillColor('#1C1C1E').text(`Description: ${r.description}`);
      doc
        .fontSize(8.5)
        .fillColor('#6E6E73')
        .text(
          `Contractor: ${r.contractor_name ?? '—'}  ·  Worker: ${r.worker_name ?? '—'}  ·  Work Submitted: ${formatIstDateTime(r.work_submitted_at) || '—'}  ·  Completed: ${formatIstDateTime(r.completed_at) || '—'}`
        );

      const aiParts = [
        `AI Status: ${r.ai_analysis_status ?? 'not_run'}`,
        r.ai_trash_category ? `Category: ${r.ai_trash_category}` : null,
        r.ai_waste_type ? `Type: ${r.ai_waste_type}` : null,
        formatDimensions(r) ? `Est. Size: ${formatDimensions(r)}` : null,
        formatWeight(r) ? `Est. Weight: ${formatWeight(r)}` : null,
        r.ai_estimated_quantity ? `Qty: ${r.ai_estimated_quantity}` : null
      ]
        .filter(Boolean)
        .join('  ·  ');
      doc.fontSize(8.5).fillColor('#374151').text(aiParts);
      if (r.ai_description) {
        doc.fontSize(8.5).fillColor('#4B5563').text(`AI Note: ${r.ai_description}`);
      }
      if (r.ai_manual_review_required && r.ai_manual_review_reason) {
        doc.fontSize(8.5).fillColor('#B45309').text(`Manual Review: ${r.ai_manual_review_reason}`);
      }

      doc
        .fontSize(8)
        .fillColor('#007AFF')
        .text(`Complaint Image: ${r.complaint_image_url}`, { link: String(r.complaint_image_url) });
      if (r.completion_image_url) {
        doc
          .fontSize(8)
          .fillColor('#007AFF')
          .text(`Completion Image: ${r.completion_image_url}`, {
            link: String(r.completion_image_url)
          });
      }

      doc
        .moveDown(0.35)
        .moveTo(40, doc.y)
        .lineTo(555, doc.y)
        .lineWidth(0.5)
        .strokeColor('#E5E5EA')
        .stroke();
      doc.moveDown(0.55);
    }

    doc.end();
  });
}
