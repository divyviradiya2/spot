export type Role = 'student' | 'contractor' | 'worker';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthState {
  token: string;
  user: User;
}

export interface GpsCapture {
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: string;
}

export type AiAnalysisStatus = 'not_run' | 'processing' | 'completed' | 'manual_review' | 'failed';

export interface AiMetadata {
  ai_analysis_status?: AiAnalysisStatus;
  ai_trash_detected?: boolean | null;
  ai_trash_category?: string | null;
  ai_waste_type?: 'dry' | 'wet' | 'mixed' | 'unknown' | null;
  ai_dim_length_cm?: number | string | null;
  ai_dim_width_cm?: number | string | null;
  ai_dim_height_cm?: number | string | null;
  ai_weight_min_kg?: number | string | null;
  ai_weight_max_kg?: number | string | null;
  ai_estimated_quantity?: string | null;
  ai_description?: string | null;
  ai_confidence?: number | string | null;
  ai_manual_review_required?: boolean;
  ai_manual_review_reason?: string | null;
  ai_analyzed_at?: string | null;
  ai_provider?: string | null;
  ai_model?: string | null;
}

export interface Location {
  id: string;
  name: string;
  description: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  allowed_radius_m?: number;
  created_at?: string;
  updated_at?: string;
}

export type ReportStatus =
  | 'pending'
  | 'approved'
  | 'assigned'
  | 'in_progress'
  | 'work_submitted'
  | 'completed'
  | 'rejected';

export interface LifecycleTimestamps {
  reported_at?: string | null;
  approved_at?: string | null;
  assigned_at?: string | null;
  started_at?: string | null;
  cleaning_completed_at?: string | null;
  verified_at?: string | null;
  rejected_at?: string | null;
  report_rejection_remarks?: string | null;
  latest_submission_status?: 'pending' | 'approved' | 'rejected' | null;
  work_rejected_at?: string | null;
  work_rejection_remarks?: string | null;
}

export interface Review {
  id: string;
  review_type: 'report' | 'work';
  decision: 'approved' | 'rejected';
  remarks: string | null;
  created_at: string;
  reviewer_name?: string;
  reviewed_image?: string | null;
}

export interface Submission {
  id: string;
  image_url: string;
  description: string | null;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
  approved_at?: string | null;
  worker_latitude?: number | string | null;
  worker_longitude?: number | string | null;
  gps_accuracy_m?: number | string | null;
}

export interface Report extends LifecycleTimestamps, AiMetadata {
  id: string;
  status: ReportStatus;
  description: string;
  image_url: string;
  location_name?: string;
  location_description?: string | null;
  location_latitude?: number | string | null;
  location_longitude?: number | string | null;
  location_allowed_radius_m?: number | null;
  reported_latitude?: number | string | null;
  reported_longitude?: number | string | null;
  gps_accuracy_m?: number | string | null;
  gps_captured_at?: string | null;
  worker_name?: string | null;
  last_image_url?: string | null;
  last_submission_status?: string | null;
  last_submission_description?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportDetail extends Report {
  reviews: Review[];
  submissions: Submission[];
}

export interface Worker {
  id: string;
  name: string;
  is_available: boolean;
}

export interface Task extends LifecycleTimestamps, AiMetadata {
  id: string;
  status: ReportStatus;
  image_url?: string;
  description: string;
  location_name?: string;
  location_description?: string | null;
  location_latitude?: number | string | null;
  location_longitude?: number | string | null;
  location_allowed_radius_m?: number | null;
  reported_latitude?: number | string | null;
  reported_longitude?: number | string | null;
  gps_accuracy_m?: number | string | null;
  gps_captured_at?: string | null;
  worker_name?: string | null;
  created_at?: string;
  updated_at?: string;
  pending_submission?: Submission | null;
  completed_image?: string | null;
  latest_submission_id?: string | null;
  latest_submission_image?: string | null;
  latest_submission_description?: string | null;
  latest_submission_at?: string | null;
  latest_submission_latitude?: number | string | null;
  latest_submission_longitude?: number | string | null;
  latest_submission_gps_accuracy_m?: number | string | null;
  approved_submission_image?: string | null;
  approved_submission_description?: string | null;
  approved_submission_at?: string | null;
  reviews?: Review[];
}

export interface WorkerTask extends LifecycleTimestamps, AiMetadata {
  id: string;
  status: ReportStatus;
  description: string;
  complaint_image?: string | null;
  location_name?: string;
  location_description?: string | null;
  reported_latitude?: number | string | null;
  reported_longitude?: number | string | null;
  gps_accuracy_m?: number | string | null;
  gps_captured_at?: string | null;
  created_at?: string;
  updated_at?: string;
  latest_submission_id?: string | null;
  latest_submission_image?: string | null;
  latest_submission_description?: string | null;
  latest_submission_at?: string | null;
  latest_rejection_remarks?: string | null;
}

export interface WorkerTaskStatus extends LifecycleTimestamps, AiMetadata {
  report_id: string;
  report_status: ReportStatus;
  description: string;
  complaint_image?: string | null;
  location_name?: string;
  location_description?: string | null;
  reported_latitude?: number | string | null;
  reported_longitude?: number | string | null;
  gps_accuracy_m?: number | string | null;
  gps_captured_at?: string | null;
  submission: Submission | null;
  rejection_remarks: string | null;
}

export interface CompletedWorkerTask extends LifecycleTimestamps {
  id: string;
  status?: ReportStatus;
  description: string;
  complaint_image?: string | null;
  location_name?: string;
  location_description?: string | null;
  completed_image?: string | null;
  completion_note?: string | null;
}

export type ExportPreset =
  | 'last_7_days'
  | 'last_30_days'
  | 'last_week'
  | 'last_month'
  | 'this_month'
  | 'custom';

export interface ExportPreview {
  period: { preset: ExportPreset; startDate: string; endDate: string };
  total: number;
  byStatus: Record<string, number>;
  analytics?: {
    total: number;
    completed: number;
    active: number;
    rejected: number;
    completionRatePct: number;
    avgApprovalMinutes: number | null;
    avgResolutionMinutes: number | null;
    totalWorkRejections: number;
    aiAnalyzedCount: number;
    manualReviewCount: number;
    totalWeightMinKg: number;
    totalWeightMaxKg: number;
    wasteTypes: Record<string, number>;
    topCategories: Array<{ category: string; count: number }>;
    locationStats: Array<{
      locationName: string;
      total: number;
      completed: number;
      active: number;
      rejected: number;
      completionRatePct: number;
      weightMinKg: number;
      weightMaxKg: number;
    }>;
    workerStats: Array<{
      workerName: string;
      assigned: number;
      completed: number;
      active: number;
      workRejections: number;
      avgCleaningMinutes: number | null;
      weightMinKg: number;
      weightMaxKg: number;
    }>;
  };
  reports: Array<{
    id: string;
    student_name: string;
    location_name: string;
    status: ReportStatus;
    submitted_at: string;
    ai_trash_category?: string | null;
    ai_manual_review_required?: boolean;
  }>;
}
