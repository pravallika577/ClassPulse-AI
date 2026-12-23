export type AttendanceStatus = 'present' | 'late' | 'absent';
export type InsightStatus = 'active' | 'applied' | 'dismissed';
export type AgentName =
  | 'Vision Signal Agent'
  | 'Audio DSP Agent'
  | 'Attendance Agent'
  | 'Pedagogical Advisor';

export type NavSection =
  | 'overview'
  | 'monitor'
  | 'attendance'
  | 'analytics'
  | 'agents'
  | 'privacy';

export interface Course {
  id: string;
  code: string;
  title: string;
  instructor: string;
  room: string;
  targetEngagement: number;
  enrolledCount: number;
  schedule: string;
}

export interface Student {
  id: string;
  anonymousToken: string;
  displayLabel: string;
  seatZone: 'front' | 'middle' | 'back';
  courseId: string;
  enrolledAt: string;
}

export interface TelemetryFrame {
  id: string;
  sessionId: string;
  timestamp: string;
  minuteOffset: number;
  phase: 'Intro' | 'Core I' | 'Core II' | 'Wrap-Up';
  engagement: number;
  attention: number;
  motionEnergy: number;
  zoneOccupancy: {
    front: number;
    middle: number;
    back: number;
  };
  rmsDb: number;
  speakingRatio: number;
  zcr: number;
  qaBurst: boolean;
  source: 'simulation' | 'webcam';
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  anonymousToken: string;
  displayLabel: string;
  seatZone: 'front' | 'middle' | 'back';
  status: AttendanceStatus;
  checkedInAt: string | null;
  method: 'edge-token' | 'manual';
}

export interface SessionRecord {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  title: string;
  date: string;
  startedAt: string;
  endedAt: string | null;
  mode: 'simulation' | 'webcam';
  status: 'live' | 'completed';
  avgEngagement: number;
  avgAttention: number;
  avgSpeakingRatio: number;
  qaBurstsCount: number;
  attendanceRate: number;
}

export interface Insight {
  id: string;
  sessionId: string;
  courseCode: string;
  agent: AgentName;
  severity: 'info' | 'warning' | 'action';
  title: string;
  summary: string;
  recommendation: string;
  metricContext: string;
  status: InsightStatus;
  createdAt: string;
  generatedBy: 'gemini' | 'baseline';
}

export interface PrivacySettings {
  edgeOnlyProcessing: boolean;
  kAnonymityMinGroup: number;
  retentionDays: number;
  defaultFilter: 'pixelate' | 'edges' | 'heatmap';
}

export interface PrivacyAuditEntry {
  id: string;
  timestamp: string;
  eventType:
    | 'MEDIA_REDACTED'
    | 'POLICY_UPDATED'
    | 'TOKEN_HASHED'
    | 'RETENTION_PURGE'
    | 'EXPORT_VERIFIED';
  detail: string;
  strippedKeys: string[];
  severity: 'verified' | 'blocked' | 'updated';
}

export interface DashboardOverview {
  kpis: {
    attendanceRate: number;
    avgEngagement: number;
    privacyCompliance: number;
    activeInsights: number;
    totalSessions: number;
    totalStudents: number;
  };
  latestSession: SessionRecord | null;
  recentTelemetry: TelemetryFrame[];
  courseComparisons: Array<{
    courseId: string;
    code: string;
    title: string;
    actualEngagement: number;
    targetEngagement: number;
    attendanceRate: number;
    sessionsCount: number;
  }>;
  topInsights: Insight[];
}

export interface PrivacyStatus {
  settings: PrivacySettings;
  rawMediaStoredBytes: number;
  totalAuditEvents: number;
  redactedPayloadsCount: number;
  telemetryFrameCount: number;
  tokenSaltPreview: string;
  forbiddenKeys: string[];
}
