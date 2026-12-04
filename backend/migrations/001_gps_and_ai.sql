-- Migration 001: Add GPS verification and AI trash analysis columns
-- Safe, additive-only migration (preserves all existing rows and enums)

BEGIN;

-- 1. Locations: coordinates and configurable allowed radius (meters)
ALTER TABLE locations
  ADD COLUMN IF NOT EXISTS latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS allowed_radius_m INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE locations
  DROP CONSTRAINT IF EXISTS chk_locations_lat_range,
  DROP CONSTRAINT IF EXISTS chk_locations_lng_range,
  DROP CONSTRAINT IF EXISTS chk_locations_coords_pair,
  DROP CONSTRAINT IF EXISTS chk_locations_radius_range;

ALTER TABLE locations
  ADD CONSTRAINT chk_locations_lat_range CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  ADD CONSTRAINT chk_locations_lng_range CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  ADD CONSTRAINT chk_locations_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  ),
  ADD CONSTRAINT chk_locations_radius_range CHECK (allowed_radius_m BETWEEN 5 AND 5000);

-- 2. Reports: student GPS capture + 1:1 AI trash recognition metadata
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS reported_latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS reported_longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS gps_accuracy_m NUMERIC(7, 2),
  ADD COLUMN IF NOT EXISTS gps_captured_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_analysis_status TEXT NOT NULL DEFAULT 'not_run',
  ADD COLUMN IF NOT EXISTS ai_trash_detected BOOLEAN,
  ADD COLUMN IF NOT EXISTS ai_trash_category TEXT,
  ADD COLUMN IF NOT EXISTS ai_waste_type TEXT,
  ADD COLUMN IF NOT EXISTS ai_dim_length_cm NUMERIC(7, 1),
  ADD COLUMN IF NOT EXISTS ai_dim_width_cm NUMERIC(7, 1),
  ADD COLUMN IF NOT EXISTS ai_dim_height_cm NUMERIC(7, 1),
  ADD COLUMN IF NOT EXISTS ai_weight_min_kg NUMERIC(7, 2),
  ADD COLUMN IF NOT EXISTS ai_weight_max_kg NUMERIC(7, 2),
  ADD COLUMN IF NOT EXISTS ai_estimated_quantity TEXT,
  ADD COLUMN IF NOT EXISTS ai_description TEXT,
  ADD COLUMN IF NOT EXISTS ai_confidence NUMERIC(4, 3),
  ADD COLUMN IF NOT EXISTS ai_manual_review_required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS ai_manual_review_reason TEXT,
  ADD COLUMN IF NOT EXISTS ai_analyzed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_provider TEXT,
  ADD COLUMN IF NOT EXISTS ai_model TEXT;

ALTER TABLE reports
  DROP CONSTRAINT IF EXISTS chk_reports_lat_range,
  DROP CONSTRAINT IF EXISTS chk_reports_lng_range,
  DROP CONSTRAINT IF EXISTS chk_reports_coords_pair,
  DROP CONSTRAINT IF EXISTS chk_reports_gps_accuracy,
  DROP CONSTRAINT IF EXISTS chk_reports_ai_status,
  DROP CONSTRAINT IF EXISTS chk_reports_ai_waste_type,
  DROP CONSTRAINT IF EXISTS chk_reports_ai_dims,
  DROP CONSTRAINT IF EXISTS chk_reports_ai_weight,
  DROP CONSTRAINT IF EXISTS chk_reports_ai_confidence;

ALTER TABLE reports
  ADD CONSTRAINT chk_reports_lat_range CHECK (reported_latitude IS NULL OR (reported_latitude BETWEEN -90 AND 90)),
  ADD CONSTRAINT chk_reports_lng_range CHECK (reported_longitude IS NULL OR (reported_longitude BETWEEN -180 AND 180)),
  ADD CONSTRAINT chk_reports_coords_pair CHECK (
    (reported_latitude IS NULL AND reported_longitude IS NULL)
    OR (reported_latitude IS NOT NULL AND reported_longitude IS NOT NULL)
  ),
  ADD CONSTRAINT chk_reports_gps_accuracy CHECK (gps_accuracy_m IS NULL OR gps_accuracy_m >= 0),
  ADD CONSTRAINT chk_reports_ai_status CHECK (
    ai_analysis_status IN ('not_run', 'processing', 'completed', 'manual_review', 'failed')
  ),
  ADD CONSTRAINT chk_reports_ai_waste_type CHECK (
    ai_waste_type IS NULL OR ai_waste_type IN ('dry', 'wet', 'mixed', 'unknown')
  ),
  ADD CONSTRAINT chk_reports_ai_dims CHECK (
    (ai_dim_length_cm IS NULL OR ai_dim_length_cm >= 0)
    AND (ai_dim_width_cm IS NULL OR ai_dim_width_cm >= 0)
    AND (ai_dim_height_cm IS NULL OR ai_dim_height_cm >= 0)
  ),
  ADD CONSTRAINT chk_reports_ai_weight CHECK (
    (ai_weight_min_kg IS NULL OR ai_weight_min_kg >= 0)
    AND (ai_weight_max_kg IS NULL OR ai_weight_max_kg >= 0)
    AND (ai_weight_min_kg IS NULL OR ai_weight_max_kg IS NULL OR ai_weight_max_kg >= ai_weight_min_kg)
  ),
  ADD CONSTRAINT chk_reports_ai_confidence CHECK (
    ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 1)
  );

CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_manual_review
  ON reports (ai_manual_review_required, status)
  WHERE ai_manual_review_required = TRUE;

-- 3. Work Submissions: worker GPS capture for 10m verification audit trail
ALTER TABLE work_submissions
  ADD COLUMN IF NOT EXISTS worker_latitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS worker_longitude NUMERIC(9, 6),
  ADD COLUMN IF NOT EXISTS gps_accuracy_m NUMERIC(7, 2),
  ADD COLUMN IF NOT EXISTS gps_captured_at TIMESTAMPTZ;

ALTER TABLE work_submissions
  DROP CONSTRAINT IF EXISTS chk_ws_lat_range,
  DROP CONSTRAINT IF EXISTS chk_ws_lng_range,
  DROP CONSTRAINT IF EXISTS chk_ws_coords_pair,
  DROP CONSTRAINT IF EXISTS chk_ws_gps_accuracy;

ALTER TABLE work_submissions
  ADD CONSTRAINT chk_ws_lat_range CHECK (worker_latitude IS NULL OR (worker_latitude BETWEEN -90 AND 90)),
  ADD CONSTRAINT chk_ws_lng_range CHECK (worker_longitude IS NULL OR (worker_longitude BETWEEN -180 AND 180)),
  ADD CONSTRAINT chk_ws_coords_pair CHECK (
    (worker_latitude IS NULL AND worker_longitude IS NULL)
    OR (worker_latitude IS NOT NULL AND worker_longitude IS NOT NULL)
  ),
  ADD CONSTRAINT chk_ws_gps_accuracy CHECK (gps_accuracy_m IS NULL OR gps_accuracy_m >= 0);

COMMIT;
