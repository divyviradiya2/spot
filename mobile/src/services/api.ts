import { API_URL } from '@/constants';
import type {
  AuthState,
  CompletedWorkerTask,
  Location,
  Report,
  ReportDetail,
  Task,
  User,
  Worker,
  WorkerTask,
  WorkerTaskStatus
} from '@/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedListener: (() => void) | null = null;
let handling401 = false;

export function setOnUnauthorized(listener: (() => void) | null) {
  unauthorizedListener = listener;
}

function notifyUnauthorized() {
  if (handling401) return;
  handling401 = true;
  try {
    unauthorizedListener?.();
  } finally {
    setTimeout(() => {
      handling401 = false;
    }, 500);
  }
}

export function resolveImageUrl(uri?: string | null): string | null {
  if (!uri) return null;
  if (uri.startsWith('http://') || uri.startsWith('https://') || uri.startsWith('file://')) {
    return uri;
  }
  return `${API_URL}${uri.startsWith('/') ? uri : `/${uri}`}`;
}

async function parseResponseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object' && 'error' in data) {
    const msg = (data as { error?: { message?: string } }).error?.message;
    if (msg) return String(msg);
  }
  return `Request failed (${status})`;
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: string; timeoutMs?: number } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth) headers['Authorization'] = `Bearer ${options.auth}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 35000);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
  } catch {
    throw new ApiError(
      0,
      `Cannot reach the server (${API_URL}). Check that the backend is running and your device is on the same network.`
    );
  } finally {
    clearTimeout(timer);
  }

  const data = await parseResponseBody(res);

  if (res.status === 401 && options.auth) {
    notifyUnauthorized();
  }
  if (!res.ok) {
    throw new ApiError(res.status, extractErrorMessage(data, res.status));
  }
  return data as T;
}

export const api = {
  login(email: string, password: string): Promise<AuthState> {
    return request<AuthState>('/auth/login', { method: 'POST', body: { email, password } });
  },
  me(auth: string): Promise<{ user: User }> {
    return request<{ user: User }>('/auth/me', { auth, timeoutMs: 15000 });
  },

  // Student
  getLocations(auth: string) {
    return request<{ locations: Location[] }>('/students/locations', { auth });
  },
  createReport(auth: string, body: { locationId: string; description: string; imageUrl: string }) {
    return request<{ report: Report }>('/students/reports', { method: 'POST', body, auth });
  },
  myReports(auth: string) {
    return request<{ reports: Report[] }>('/students/reports', { auth });
  },
  reportDetail(auth: string, id: string) {
    return request<{ report: ReportDetail }>(`/students/reports/${id}`, { auth });
  },

  // Contractor
  inbox(auth: string) {
    return request<{ reports: Task[] }>('/contractors/inbox', { auth });
  },
  reviewReport(
    auth: string,
    reportId: string,
    body: { decision: 'approved' | 'rejected'; remarks?: string }
  ) {
    return request<{ report: Task }>(`/contractors/reports/${reportId}/review`, {
      method: 'POST',
      body,
      auth
    });
  },
  assignWorker(auth: string, reportId: string, workerId: string) {
    return request<{ task: Task }>(`/contractors/reports/${reportId}/assign`, {
      method: 'POST',
      body: { workerId },
      auth
    });
  },
  availableWorkers(auth: string) {
    return request<{ workers: Worker[] }>('/contractors/workers/available', { auth });
  },
  contractorTasks(auth: string, status?: string) {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return request<{ tasks: Task[] }>(`/contractors/tasks${q}`, { auth });
  },
  taskDetail(auth: string, reportId: string) {
    return request<{ task: Task }>(`/contractors/tasks/${reportId}`, { auth });
  },
  reviewSubmission(
    auth: string,
    reportId: string,
    body: { submissionId: string; decision: 'approved' | 'rejected'; remarks?: string }
  ) {
    return request<{ task: Task }>(`/contractors/tasks/${reportId}/review-submission`, {
      method: 'POST',
      body,
      auth
    });
  },

  // Worker
  workerTask(auth: string) {
    return request<{ task: WorkerTask | null }>('/workers/task', { auth });
  },
  startTask(auth: string, reportId: string) {
    return request<{ task: WorkerTask }>(`/workers/task/${reportId}/start`, {
      method: 'POST',
      auth
    });
  },
  submitWork(auth: string, reportId: string, body: { imageUrl: string; description?: string }) {
    return request<{ status: WorkerTaskStatus }>(`/workers/task/${reportId}/submit`, {
      method: 'POST',
      body,
      auth
    });
  },
  workStatus(auth: string, reportId: string) {
    return request<WorkerTaskStatus>(`/workers/task/${reportId}/status`, { auth });
  },
  completed(auth: string) {
    return request<{ reports: CompletedWorkerTask[] }>('/workers/completed', { auth });
  },

  // Image upload
  async uploadImage(auth: string, uri: string, mimeType = 'image/jpeg'): Promise<string> {
    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
    const ext = normalizedMime.split('/')[1] ?? 'jpg';
    const formData = new FormData();
    formData.append('image', {
      uri,
      name: `photo.${ext === 'jpeg' ? 'jpg' : ext}`,
      type: normalizedMime
    } as unknown as Blob);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    let res: Response;
    try {
      res = await fetch(`${API_URL}/auth/image/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth}` },
        body: formData,
        signal: controller.signal
      });
    } catch {
      throw new ApiError(
        0,
        `Cannot reach the server (${API_URL}) to upload photo. Check your network connection.`
      );
    } finally {
      clearTimeout(timer);
    }

    const data = await parseResponseBody(res);
    if (res.status === 401) {
      notifyUnauthorized();
    }
    if (!res.ok || !data || typeof data !== 'object' || !('imageUrl' in data)) {
      throw new ApiError(res.status, extractErrorMessage(data, res.status));
    }
    return String((data as { imageUrl: string }).imageUrl);
  }
};
