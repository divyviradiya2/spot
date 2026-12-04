import { Platform } from 'react-native';
import { File, Paths, UploadTask, UploadType } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { API_URL } from '@/constants';
import type {
  AuthState,
  CompletedWorkerTask,
  ExportPreset,
  ExportPreview,
  GpsCapture,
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
  createReport(
    auth: string,
    body: { locationId: string; description: string; imageUrl: string; gps: GpsCapture }
  ) {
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
  contractorLocations(auth: string) {
    return request<{ locations: Location[] }>('/contractors/locations', { auth });
  },
  createLocation(
    auth: string,
    body: {
      name: string;
      description?: string | null;
      latitude: number;
      longitude: number;
      allowedRadiusM: number;
    }
  ) {
    return request<{ location: Location }>('/contractors/locations', {
      method: 'POST',
      body,
      auth
    });
  },
  updateLocation(
    auth: string,
    locationId: string,
    body: {
      name: string;
      description?: string | null;
      latitude: number;
      longitude: number;
      allowedRadiusM: number;
    }
  ) {
    return request<{ location: Location }>(`/contractors/locations/${locationId}`, {
      method: 'PATCH',
      body,
      auth
    });
  },
  exportPreview(
    auth: string,
    params: { preset: ExportPreset; startDate?: string; endDate?: string }
  ) {
    const qs = new URLSearchParams({ preset: params.preset });
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    return request<ExportPreview>(`/contractors/exports/preview?${qs.toString()}`, { auth });
  },
  async downloadAndShareExport(
    auth: string,
    format: 'csv' | 'pdf',
    params: { preset: ExportPreset; startDate?: string; endDate?: string }
  ): Promise<void> {
    const qs = new URLSearchParams({ preset: params.preset });
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
    const url = `${API_URL}/contractors/exports/${format}?${qs.toString()}`;
    const filename = `spot-reports-${params.preset}.${format}`;

    if (Platform.OS === 'web') {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${auth}` } });
      if (!res.ok) throw new ApiError(res.status, `Export failed (${res.status})`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(blobUrl);
      return;
    }

    const destFile = new File(Paths.cache, filename);
    const downloaded = await File.downloadFileAsync(url, destFile, {
      headers: { Authorization: `Bearer ${auth}` },
      idempotent: true
    });
    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      throw new ApiError(0, `Saved export to ${downloaded.uri}`);
    }
    await Sharing.shareAsync(downloaded.uri, {
      mimeType: format === 'csv' ? 'text/csv' : 'application/pdf',
      dialogTitle: `Share ${format.toUpperCase()} Report`
    });
  },

  // Worker
  workerTasks(auth: string) {
    return request<{ tasks: WorkerTask[] }>('/workers/tasks', { auth });
  },
  workerTask(auth: string) {
    return request<{ task: WorkerTask | null }>('/workers/task', { auth });
  },
  startTask(auth: string, reportId: string) {
    return request<{ task: WorkerTask }>(`/workers/task/${reportId}/start`, {
      method: 'POST',
      auth
    });
  },
  submitWork(
    auth: string,
    reportId: string,
    body: { imageUrl: string; description?: string; gps?: GpsCapture }
  ) {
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
    let uploadUri = uri;
    let uploadMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;

    // Resize & compress on native devices so large camera photos upload fast and reliably.
    if (Platform.OS !== 'web') {
      try {
        const ctx = ImageManipulator.manipulate(uri, { maxWidth: 1400, maxHeight: 1400 });
        const imgRef = await ctx.renderAsync();
        const saved = await imgRef.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
        uploadUri = saved.uri;
        uploadMime = 'image/jpeg';
      } catch {
        // Fall back to original URI if manipulation fails on an unusual format.
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);

    try {
      let status: number;
      let data: unknown = null;

      if (Platform.OS === 'web') {
        const blobRes = await fetch(uploadUri);
        const blob = await blobRes.blob();
        const ext = (uploadMime.split('/')[1] ?? 'jpg').replace('jpeg', 'jpg');
        const formData = new FormData();
        formData.append('image', blob, `photo.${ext}`);
        const res = await fetch(`${API_URL}/auth/image/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${auth}` },
          body: formData,
          signal: controller.signal
        });
        status = res.status;
        data = await parseResponseBody(res);
      } else {
        const task = new UploadTask(new File(uploadUri), `${API_URL}/auth/image/upload`, {
          httpMethod: 'POST',
          uploadType: UploadType.MULTIPART,
          fieldName: 'image',
          mimeType: uploadMime,
          headers: { Authorization: `Bearer ${auth}` },
          signal: controller.signal
        });
        const res = await task.uploadAsync();
        status = res.status;
        try {
          data = res.body ? JSON.parse(res.body) : null;
        } catch {
          data = null;
        }
      }

      if (status === 401) {
        notifyUnauthorized();
      }
      if (status < 200 || status >= 300 || !data || typeof data !== 'object' || !('imageUrl' in data)) {
        throw new ApiError(status, extractErrorMessage(data, status));
      }
      return String((data as { imageUrl: string }).imageUrl);
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const reason = err instanceof Error && err.message ? err.message : 'Network error';
      throw new ApiError(0, `Photo upload failed (${reason}). Check your connection and try again.`);
    } finally {
      clearTimeout(timer);
    }
  }
};
