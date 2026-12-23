import type {
  AttendanceEntryMeta,
  AttendanceMethod,
  AttendanceStatus,
  AudioAnalysisRecord,
  AuditLogEntry,
  AuthStatusResponse,
  AuthUser,
  ClassPulseState,
  PrivacyPreferences,
  SessionEngagement,
  StudentRecord,
  SystemOverviewInfo,
  TeachingInsight,
} from '../types/classpulse.ts';

// Bearer session token is kept strictly in JS memory (never localStorage/sessionStorage).
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(path, { ...options, headers });
  let payload: Record<string, unknown> = {};
  try {
    payload = (await res.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }
  if (!res.ok) {
    const errMsg = typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return payload as T;
}

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  getStatus: () => apiFetch<AuthStatusResponse>('/api/auth/status'),
  setupAdmin: (data: { email: string; name: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  registerTeacher: (data: { email: string; name: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => apiFetch<{ user: AuthUser }>('/api/auth/me'),
};

// ── Data & Sync ───────────────────────────────────────────────────────────────
export const classPulseApi = {
  fetchState: () =>
    apiFetch<{ state: ClassPulseState; system: SystemOverviewInfo }>('/api/state'),

  addStudent: (student: StudentRecord) =>
    apiFetch<{ student: StudentRecord }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(student),
    }),

  updateStudent: (oldId: string, updated: StudentRecord) =>
    apiFetch<{ ok: boolean }>(`/api/students/${encodeURIComponent(oldId)}`, {
      method: 'PUT',
      body: JSON.stringify(updated),
    }),

  updateStudentConsent: (id: string, biometricConsent: boolean, consentNote?: string) =>
    apiFetch<{ ok: boolean }>(`/api/students/${encodeURIComponent(id)}/consent`, {
      method: 'PATCH',
      body: JSON.stringify({ biometricConsent, consentNote }),
    }),

  deleteStudent: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  setAttendance: (
    date: string,
    studentId: string,
    status: AttendanceStatus,
    method: AttendanceMethod = 'manual',
    confidence: number | null = null
  ) =>
    apiFetch<{ meta: AttendanceEntryMeta }>('/api/attendance', {
      method: 'POST',
      body: JSON.stringify({ date, studentId, status, method, confidence }),
    }),

  markAllAttendance: (date: string, status: AttendanceStatus, section?: string) =>
    apiFetch<{ updatedCount: number }>('/api/attendance/bulk', {
      method: 'POST',
      body: JSON.stringify({ date, status, section }),
    }),

  simulateRecognition: (date: string, section?: string) =>
    apiFetch<{
      simulated: boolean;
      note: string;
      matched: Array<{ id: string; name: string; section: string; confidence: number }>;
      skippedNoConsent: Array<{ id: string; name: string; section: string }>;
      absentOrUnseen: Array<{ id: string; name: string; section: string }>;
    }>('/api/attendance/simulate-recognition', {
      method: 'POST',
      body: JSON.stringify({ date, section }),
    }),

  addSession: (session: SessionEngagement) =>
    apiFetch<{ session: SessionEngagement }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ session }),
    }),

  addAudio: (record: AudioAnalysisRecord) =>
    apiFetch<{ record: AudioAnalysisRecord }>('/api/audio', {
      method: 'POST',
      body: JSON.stringify({ record }),
    }),

  deleteAudio: (id: string) =>
    apiFetch<{ deleted: boolean }>(`/api/audio/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getPayloadPreview: () =>
    apiFetch<{ sanitizedObject: Record<string, unknown> }>('/api/ai/payload-preview'),

  generateGeminiInsights: (allowOnlineOnce = false) =>
    apiFetch<{ insights: TeachingInsight[] }>('/api/ai/generate-insights', {
      method: 'POST',
      body: JSON.stringify({ allowOnlineOnce }),
    }),

  askGeminiAssistant: (question: string, allowOnlineOnce = false) =>
    apiFetch<{ answer: string }>('/api/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ question, allowOnlineOnce }),
    }),

  updateInsightStatus: (id: string, status: 'active' | 'acknowledged' | 'dismissed') =>
    apiFetch<{ ok: boolean }>(`/api/insights/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  restoreInsights: () =>
    apiFetch<{ ok: boolean }>('/api/insights/restore', { method: 'POST' }),

  updatePrivacy: (partial: Partial<PrivacyPreferences>) =>
    apiFetch<{ privacy: PrivacyPreferences }>('/api/privacy/settings', {
      method: 'PUT',
      body: JSON.stringify(partial),
    }),

  getAuditLogs: () => apiFetch<{ logs: AuditLogEntry[] }>('/api/audit'),

  getUsers: () => apiFetch<{ users: AuthUser[] }>('/api/users'),

  clearAttendance: () =>
    apiFetch<{ ok: boolean }>('/api/privacy/clear-attendance', { method: 'POST' }),

  clearAudio: () =>
    apiFetch<{ ok: boolean }>('/api/privacy/clear-audio', { method: 'POST' }),

  resetSampleData: () =>
    apiFetch<{ ok: boolean }>('/api/privacy/reset-sample', { method: 'POST' }),

  wipeAllData: () =>
    apiFetch<{ ok: boolean }>('/api/privacy/wipe-all', { method: 'POST' }),
};
