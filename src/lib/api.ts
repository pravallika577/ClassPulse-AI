import type {
  AttendanceRecord,
  AttendanceStatus,
  Course,
  DashboardOverview,
  Insight,
  InsightStatus,
  PrivacyAuditEntry,
  PrivacySettings,
  PrivacyStatus,
  SessionRecord,
  Student,
  TelemetryFrame,
} from '../types.ts';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) {
        message = errBody.error;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export const api = {
  getOverview: () => request<DashboardOverview>('/api/dashboard/overview'),

  getCourses: () => request<{ courses: Course[] }>('/api/courses'),
  createCourse: (payload: {
    code: string;
    title: string;
    instructor: string;
    room: string;
    targetEngagement: number;
    schedule: string;
  }) =>
    request<{ course: Course }>('/api/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getStudents: (courseId?: string) =>
    request<{ students: Student[] }>(
      courseId ? `/api/students?courseId=${encodeURIComponent(courseId)}` : '/api/students'
    ),
  createStudent: (payload: {
    displayLabel: string;
    seatZone: 'front' | 'middle' | 'back';
    courseId: string;
  }) =>
    request<{ student: Student }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteStudent: (id: string) =>
    request<{ deleted: boolean }>(`/api/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSessions: () => request<{ sessions: SessionRecord[] }>('/api/sessions'),
  getSessionDetail: (id: string) =>
    request<{
      session: SessionRecord;
      telemetry: TelemetryFrame[];
      attendance: AttendanceRecord[];
    }>(`/api/sessions/${encodeURIComponent(id)}`),
  createSession: (payload: { courseId: string; title: string; mode: 'simulation' | 'webcam' }) =>
    request<{ session: SessionRecord }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  postTelemetry: (sessionId: string, payload: Record<string, unknown>) =>
    request<{ frame: TelemetryFrame; redactedKeys: string[] }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/telemetry`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  endSession: (sessionId: string) =>
    request<{ session: SessionRecord }>(`/api/sessions/${encodeURIComponent(sessionId)}/end`, {
      method: 'POST',
    }),

  getAttendance: (sessionId: string) =>
    request<{ attendance: AttendanceRecord[] }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/attendance`
    ),
  updateAttendance: (sessionId: string, studentId: string, status: AttendanceStatus) =>
    request<{ record: AttendanceRecord }>(
      `/api/sessions/${encodeURIComponent(sessionId)}/attendance`,
      {
        method: 'POST',
        body: JSON.stringify({ studentId, status }),
      }
    ),

  getInsights: (status?: string) =>
    request<{ insights: Insight[] }>(
      status && status !== 'all' ? `/api/insights?status=${encodeURIComponent(status)}` : '/api/insights'
    ),
  updateInsightStatus: (id: string, status: InsightStatus) =>
    request<{ insight: Insight }>(`/api/insights/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  runAgentAnalysis: (sessionId: string) =>
    request<{ insights: Insight[]; session: SessionRecord }>(
      `/api/insights/analyze/${encodeURIComponent(sessionId)}`,
      { method: 'POST' }
    ),

  askCopilot: (question: string) =>
    request<{ answer: string; groundedSessions: number }>('/api/agent/ask', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  getPrivacyStatus: () => request<PrivacyStatus>('/api/privacy/status'),
  updatePrivacySettings: (settings: Partial<PrivacySettings>) =>
    request<{ settings: PrivacySettings }>('/api/privacy/settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    }),
  getPrivacyAudit: () => request<{ auditLog: PrivacyAuditEntry[] }>('/api/privacy/audit'),
  purgeTelemetry: (olderThanDays?: number) =>
    request<{ purgedCount: number; remainingCount: number }>('/api/privacy/purge', {
      method: 'POST',
      body: JSON.stringify(olderThanDays ? { olderThanDays } : {}),
    }),
};
