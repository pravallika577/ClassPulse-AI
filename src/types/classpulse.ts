export type NavRoute =
  | 'dashboard'
  | 'students'
  | 'attendance'
  | 'engagement'
  | 'audio'
  | 'insights'
  | 'reports'
  | 'privacy'
  | 'architecture';

export type UserRole = 'teacher' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export type AttendanceStatus = 'present' | 'absent';
export type AttendanceMethod = 'manual' | 'simulated-recognition';

export interface StudentRecord {
  id: string; // e.g., CP-2026-001
  name: string;
  section: string;
  registeredAt: string; // ISO date string YYYY-MM-DD
  biometricConsent: boolean;
  consentUpdatedAt?: string | null;
  consentNote?: string;
}

export interface AttendanceEntryMeta {
  status: AttendanceStatus;
  method: AttendanceMethod;
  confidence?: number | null; // simulated confidence 0-100 when simulated-recognition
  updatedAt?: string;
  updatedBy?: string;
}

// Date string (YYYY-MM-DD) -> Student ID -> 'present' | 'absent'
export type AttendanceMap = Record<string, Record<string, AttendanceStatus>>;
// Detailed metadata map matching AttendanceMap
export type AttendanceMetaMap = Record<string, Record<string, AttendanceEntryMeta>>;

export interface SessionEngagement {
  id: string;
  date: string; // YYYY-MM-DD
  topic: string;
  section: string;
  durationMinutes: number;
  participationIndex: number; // 0-100 simulated classroom participation indicator
  questionTurns: number; // simulated Q&A turns
  groupDiscussionMinutes: number; // simulated peer discussion duration
  instructorTalkRatio: number; // 0-100%
  studentTalkRatio: number; // 0-100%
  silenceRatio: number; // 0-100%
  audioActivityAvg: number; // 0-100 simulated normalized energy
  timeline: Array<{
    minute: number;
    participation: number;
    audioActivity: number;
    interactionType: 'Lecture' | 'Q&A' | 'Discussion' | 'Pause';
  }>;
  isSimulated: true;
  observation: string;
}

export interface AudioAnalysisRecord {
  id: string;
  title: string;
  createdAt: string; // ISO timestamp
  sourceType: 'live-mic' | 'file-upload' | 'simulated-demo';
  durationSeconds: number;
  sampleRate?: number;
  peakLevel: number; // 0-100
  avgEnergy: number; // 0-100
  speechActivityPercent: number; // simulated estimate
  silencePercent: number; // simulated estimate
  turnCount: number; // simulated speaker-turn estimate
  interactionRating: 'High Interaction' | 'Balanced' | 'Mostly Lecture' | 'Quiet Session';
  waveformBars: number[]; // normalized 0-100 array for visualization
  summary: string;
  isSimulatedAnalysis: true;
}

export interface TeachingInsight {
  id: string;
  category:
    | 'Session Summary'
    | 'Participation Trend'
    | 'Attendance'
    | 'Interaction Suggestion'
    | 'Teacher Recommendation';
  priority: 'high' | 'medium' | 'low';
  title: string;
  explanation: string;
  recommendation: string;
  evidence: string;
  dataBasis: 'Local Attendance' | 'Simulated Engagement' | 'Combined Local & Demo';
  source?: 'local-rule' | 'gemini-ai';
  status: 'active' | 'acknowledged' | 'dismissed';
  createdAt?: string;
}

export interface PrivacyPreferences {
  offlineModeStrict: boolean;
  minimizeStudentFields: boolean;
  requireDeleteConfirmation: boolean;
  allowLocalCameraPreview: boolean;
  allowLocalMicrophone: boolean;
  autoClearAudioWaveformOnExit: boolean;
  retentionDays: number;
  classLabel: string;
  instructorLabel: string;
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  actorEmail: string;
  actorRole: UserRole | 'system';
  action: string;
  details: string;
  mediaStoredBytes: number;
}

export interface ClassPulseState {
  version: number;
  students: StudentRecord[];
  attendance: AttendanceMap;
  attendanceMeta?: AttendanceMetaMap;
  sessions: SessionEngagement[];
  audioAnalyses: AudioAnalysisRecord[];
  aiInsights?: TeachingInsight[];
  dismissedInsightIds: string[];
  acknowledgedInsightIds: string[];
  role: UserRole;
  privacy: PrivacyPreferences;
  lastUpdated: string;
}

export interface AuthStatusResponse {
  hasAdminAccount: boolean;
  envAdminConfigured: boolean;
  totalUsers: number;
  sqliteReady: boolean;
  dbPath: string;
  geminiConfigured: boolean;
}

export interface SystemOverviewInfo {
  storageEngine: 'SQLite (Local)' | 'Offline Cache (Browser)';
  dbPath: string;
  rawMediaStoredBytes: number;
  geminiConfigured: boolean;
  connectedOnline: boolean;
}
