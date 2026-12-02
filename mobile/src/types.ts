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

export interface Location {
  id: string;
  name: string;
  description: string | null;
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
}

export interface Report extends LifecycleTimestamps {
  id: string;
  status: ReportStatus;
  description: string;
  image_url: string;
  location_name?: string;
  location_description?: string | null;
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

export interface Task extends LifecycleTimestamps {
  id: string;
  status: ReportStatus;
  image_url?: string;
  description: string;
  location_name?: string;
  location_description?: string | null;
  worker_name?: string | null;
  created_at?: string;
  updated_at?: string;
  pending_submission?: Submission | null;
  completed_image?: string | null;
  latest_submission_id?: string | null;
  latest_submission_image?: string | null;
  latest_submission_description?: string | null;
  latest_submission_at?: string | null;
  approved_submission_image?: string | null;
  approved_submission_description?: string | null;
  approved_submission_at?: string | null;
  reviews?: Review[];
}

export interface WorkerTask extends LifecycleTimestamps {
  id: string;
  status: ReportStatus;
  description: string;
  complaint_image?: string | null;
  location_name?: string;
  location_description?: string | null;
  created_at?: string;
  updated_at?: string;
  latest_submission_id?: string | null;
  latest_submission_image?: string | null;
  latest_submission_description?: string | null;
  latest_submission_at?: string | null;
  latest_rejection_remarks?: string | null;
}

export interface WorkerTaskStatus extends LifecycleTimestamps {
  report_id: string;
  report_status: ReportStatus;
  description: string;
  complaint_image?: string | null;
  location_name?: string;
  location_description?: string | null;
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
