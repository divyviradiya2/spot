/**
 * Shared SQL fragments for extracting the canonical 6-stage report lifecycle timestamps
 * (+ rejection timestamp) from normalized tables without duplicating join logic.
 */
export const TIMELINE_COLUMNS = `
  r.created_at AS reported_at,
  tl_app.approved_at AS approved_at,
  r.assigned_at AS assigned_at,
  r.started_at AS started_at,
  tl_sub.cleaning_completed_at AS cleaning_completed_at,
  tl_ver.verified_at AS verified_at,
  tl_rej.rejected_at AS rejected_at
`;

/** Use when the query already includes `r.*` (which contains `assigned_at` and `started_at`). */
export const TIMELINE_COMPUTED_COLUMNS = `
  r.created_at AS reported_at,
  tl_app.approved_at AS approved_at,
  tl_sub.cleaning_completed_at AS cleaning_completed_at,
  tl_ver.verified_at AS verified_at,
  tl_rej.rejected_at AS rejected_at
`;

export const TIMELINE_JOINS = `
  LEFT JOIN LATERAL (
    SELECT created_at AS approved_at
    FROM report_reviews
    WHERE report_id = r.id AND review_type = 'report' AND decision = 'approved'
    ORDER BY created_at DESC LIMIT 1
  ) tl_app ON true
  LEFT JOIN LATERAL (
    SELECT created_at AS rejected_at
    FROM report_reviews
    WHERE report_id = r.id AND review_type = 'report' AND decision = 'rejected'
    ORDER BY created_at DESC LIMIT 1
  ) tl_rej ON true
  LEFT JOIN LATERAL (
    SELECT submitted_at AS cleaning_completed_at
    FROM work_submissions
    WHERE report_id = r.id AND status IN ('pending', 'approved')
    ORDER BY submitted_at DESC LIMIT 1
  ) tl_sub ON true
  LEFT JOIN LATERAL (
    SELECT approved_at AS verified_at
    FROM work_submissions
    WHERE report_id = r.id AND status = 'approved'
    ORDER BY approved_at DESC NULLS LAST LIMIT 1
  ) tl_ver ON true
`;
