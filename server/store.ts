import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
} from '../src/types.ts';
import {
  FORBIDDEN_MEDIA_KEYS,
  getSaltPreview,
  hashAnonymousToken,
  smoothKAnonymity,
} from './privacy.ts';

interface StoreData {
  courses: Course[];
  students: Student[];
  sessions: SessionRecord[];
  telemetry: TelemetryFrame[];
  attendance: AttendanceRecord[];
  insights: Insight[];
  auditLog: PrivacyAuditEntry[];
  settings: PrivacySettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'classpulse_store.json');

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function createSeededTelemetry(sessionId: string, baseEngagement: number, seedShift: number): TelemetryFrame[] {
  const frames: TelemetryFrame[] = [];
  const totalMinutes = 50;
  const startTime = Date.now() - totalMinutes * 60_000;

  for (let m = 0; m <= totalMinutes; m += 2) {
    const phase: TelemetryFrame['phase'] =
      m < 10 ? 'Intro' : m < 26 ? 'Core I' : m < 40 ? 'Core II' : 'Wrap-Up';

    const wave = Math.sin((m + seedShift * 4) * 0.22) * 8 + Math.cos(m * 0.14) * 5;
    const qaBurst = m === 14 || m === 28 || m === 42 || (seedShift % 2 === 0 && m === 22);
    const dip = m === 32 || m === 34;

    const engagement = Math.max(
      42,
      Math.min(97, Math.round(baseEngagement + wave + (qaBurst ? 11 : 0) - (dip ? 13 : 0)))
    );
    const attention = Math.max(
      45,
      Math.min(96, Math.round(engagement - 2 + Math.sin(m * 0.3) * 4))
    );
    const motionEnergy = Math.max(
      12,
      Math.min(90, Math.round(35 + (qaBurst ? 34 : 0) - (dip ? 12 : 0) + Math.sin(m * 0.25) * 14))
    );
    const speakingRatio = Math.max(
      10,
      Math.min(78, Math.round((qaBurst ? 56 : 24) + Math.cos(m * 0.2) * 9))
    );
    const rmsDb = Math.round((-34 + (qaBurst ? 11 : 0) + Math.sin(m * 0.4) * 3.5) * 10) / 10;
    const zcr = Math.round((0.08 + (qaBurst ? 0.05 : 0) + Math.abs(Math.sin(m * 0.3)) * 0.03) * 1000) / 1000;

    frames.push({
      id: makeId('tel'),
      sessionId,
      timestamp: new Date(startTime + m * 60_000).toISOString(),
      minuteOffset: m,
      phase,
      engagement,
      attention,
      motionEnergy,
      zoneOccupancy: {
        front: Math.max(60, Math.min(98, Math.round(engagement + 7))),
        middle: Math.max(52, Math.min(95, Math.round(engagement + 1))),
        back: Math.max(38, Math.min(88, Math.round(engagement - 11))),
      },
      rmsDb,
      speakingRatio,
      zcr,
      qaBurst,
      source: 'simulation',
    });
  }

  return frames;
}

function buildSeedStore(): StoreData {
  const courses: Course[] = [
    {
      id: 'crs_cs204',
      code: 'CS 204',
      title: 'Human-Computer Interaction',
      instructor: 'Dr. Kavya Nair',
      room: 'Hall B-210',
      targetEngagement: 82,
      enrolledCount: 8,
      schedule: 'Mon / Wed · 10:00 AM',
    },
    {
      id: 'crs_ai310',
      code: 'AI 310',
      title: 'Applied Machine Learning',
      instructor: 'Prof. Arjun Menon',
      room: 'Lab C-104',
      targetEngagement: 80,
      enrolledCount: 8,
      schedule: 'Tue / Thu · 2:00 PM',
    },
    {
      id: 'crs_ds140',
      code: 'DS 140',
      title: 'Data Visualization Systems',
      instructor: 'Dr. Elena Rostova',
      room: 'Studio A-305',
      targetEngagement: 78,
      enrolledCount: 8,
      schedule: 'Wed / Fri · 11:30 AM',
    },
  ];

  const students: Student[] = [];
  const zones: Array<'front' | 'middle' | 'back'> = ['front', 'front', 'front', 'middle', 'middle', 'middle', 'back', 'back'];

  courses.forEach((course, ci) => {
    for (let i = 1; i <= 8; i++) {
      const seatLabel = `${course.code.replace(' ', '')}-${String(i).padStart(2, '0')}`;
      students.push({
        id: `stu_${ci}_${i}`,
        anonymousToken: hashAnonymousToken(`${course.id}:seat:${i}`),
        displayLabel: `Seat ${seatLabel}`,
        seatZone: zones[i - 1],
        courseId: course.id,
        enrolledAt: new Date(Date.now() - (30 - i) * 86_400_000).toISOString(),
      });
    }
  });

  const sessions: SessionRecord[] = [
    {
      id: 'ses_cs204_06',
      courseId: 'crs_cs204',
      courseCode: 'CS 204',
      courseTitle: 'Human-Computer Interaction',
      title: 'Week 6: Cognitive Load & Accessibility Heuristics',
      date: '2026-12-21',
      startedAt: '2026-12-21T10:00:00Z',
      endedAt: '2026-12-21T10:50:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 84,
      avgAttention: 82,
      avgSpeakingRatio: 31,
      qaBurstsCount: 4,
      attendanceRate: 88,
    },
    {
      id: 'ses_ai310_05',
      courseId: 'crs_ai310',
      courseCode: 'AI 310',
      courseTitle: 'Applied Machine Learning',
      title: 'Week 5: Bias-Variance Diagnostics & Regularization',
      date: '2026-12-20',
      startedAt: '2026-12-20T14:00:00Z',
      endedAt: '2026-12-20T14:50:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 76,
      avgAttention: 74,
      avgSpeakingRatio: 23,
      qaBurstsCount: 3,
      attendanceRate: 88,
    },
    {
      id: 'ses_ds140_04',
      courseId: 'crs_ds140',
      courseCode: 'DS 140',
      courseTitle: 'Data Visualization Systems',
      title: 'Week 4: Perceptual Color Scales & Small Multiples',
      date: '2026-12-19',
      startedAt: '2026-12-19T11:30:00Z',
      endedAt: '2026-12-19T12:20:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 81,
      avgAttention: 79,
      avgSpeakingRatio: 29,
      qaBurstsCount: 4,
      attendanceRate: 100,
    },
    {
      id: 'ses_cs204_05',
      courseId: 'crs_cs204',
      courseCode: 'CS 204',
      courseTitle: 'Human-Computer Interaction',
      title: 'Week 5: Usability Testing Protocols',
      date: '2026-12-16',
      startedAt: '2026-12-16T10:00:00Z',
      endedAt: '2026-12-16T10:50:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 79,
      avgAttention: 77,
      avgSpeakingRatio: 26,
      qaBurstsCount: 3,
      attendanceRate: 75,
    },
    {
      id: 'ses_ai310_04',
      courseId: 'crs_ai310',
      courseCode: 'AI 310',
      courseTitle: 'Applied Machine Learning',
      title: 'Week 4: Feature Pipelines & Cross-Validation',
      date: '2026-12-15',
      startedAt: '2026-12-15T14:00:00Z',
      endedAt: '2026-12-15T14:50:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 74,
      avgAttention: 71,
      avgSpeakingRatio: 20,
      qaBurstsCount: 2,
      attendanceRate: 75,
    },
    {
      id: 'ses_ds140_03',
      courseId: 'crs_ds140',
      courseCode: 'DS 140',
      courseTitle: 'Data Visualization Systems',
      title: 'Week 3: Spatial Encodings & Interaction Latency',
      date: '2026-12-14',
      startedAt: '2026-12-14T11:30:00Z',
      endedAt: '2026-12-14T12:20:00Z',
      mode: 'simulation',
      status: 'completed',
      avgEngagement: 80,
      avgAttention: 78,
      avgSpeakingRatio: 28,
      qaBurstsCount: 3,
      attendanceRate: 88,
    },
  ];

  const telemetry: TelemetryFrame[] = [
    ...createSeededTelemetry('ses_cs204_06', 84, 1),
    ...createSeededTelemetry('ses_ai310_05', 76, 2),
    ...createSeededTelemetry('ses_ds140_04', 81, 3),
    ...createSeededTelemetry('ses_cs204_05', 79, 4),
    ...createSeededTelemetry('ses_ai310_04', 74, 5),
    ...createSeededTelemetry('ses_ds140_03', 80, 6),
  ];

  const attendance: AttendanceRecord[] = [];
  sessions.forEach((session, sIdx) => {
    const courseStudents = students.filter((s) => s.courseId === session.courseId);
    courseStudents.forEach((stu, i) => {
      let status: AttendanceStatus = 'present';
      if (session.id === 'ses_ds140_04') {
        status = 'present';
      } else if (i === courseStudents.length - 1 && sIdx % 2 === 0) {
        status = 'absent';
      } else if (i === courseStudents.length - 2 && sIdx % 2 === 1) {
        status = 'late';
      } else if (i === 5 && session.attendanceRate < 80) {
        status = 'absent';
      }
      attendance.push({
        id: makeId('att'),
        sessionId: session.id,
        studentId: stu.id,
        anonymousToken: stu.anonymousToken,
        displayLabel: stu.displayLabel,
        seatZone: stu.seatZone,
        status,
        checkedInAt:
          status === 'absent'
            ? null
            : new Date(
                new Date(session.startedAt).getTime() + (status === 'late' ? 11 : 1 + (i % 4)) * 60_000
              ).toISOString(),
        method: 'edge-token',
      });
    });
  });

  // Recalculate exact attendanceRate from records
  sessions.forEach((ses) => {
    const recs = attendance.filter((a) => a.sessionId === ses.id);
    if (recs.length > 0) {
      const attended = recs.filter((a) => a.status !== 'absent').length;
      ses.attendanceRate = Math.round((attended / recs.length) * 100);
    }
  });

  const insights: Insight[] = [
    {
      id: 'ins_01',
      sessionId: 'ses_cs204_06',
      courseCode: 'CS 204',
      agent: 'Vision Signal Agent',
      severity: 'warning',
      title: 'Back-row engagement gap in Core II',
      summary: 'Back-zone motion and occupancy dropped 18 points below front-row seating between minutes 30 and 36.',
      recommendation: 'Move one worked example prompt to a paired think-pair-share aimed at rear rows around minute 28.',
      metricContext: 'Front 91% vs Back 73% · min 30–36',
      status: 'active',
      createdAt: '2026-12-21T10:52:00Z',
      generatedBy: 'baseline',
    },
    {
      id: 'ins_02',
      sessionId: 'ses_cs204_06',
      courseCode: 'CS 204',
      agent: 'Audio DSP Agent',
      severity: 'info',
      title: 'Q&A bursts lifted engagement index',
      summary: 'Four acoustic Q&A windows raised RMS energy by +10.4 dB and pushed speaking ratio above 52%.',
      recommendation: 'Maintain 3–4 structured discussion checkpoints per 50-minute block to sustain recall.',
      metricContext: 'Speaking ratio 31% avg · 4 Q&A bursts',
      status: 'active',
      createdAt: '2026-12-21T10:52:30Z',
      generatedBy: 'baseline',
    },
    {
      id: 'ins_03',
      sessionId: 'ses_ai310_05',
      courseCode: 'AI 310',
      agent: 'Pedagogical Advisor',
      severity: 'action',
      title: 'Lecture below target benchmark',
      summary: 'Applied Machine Learning finished 4 points under its 80% target engagement benchmark during long derivation blocks.',
      recommendation: 'Break Core I theory derivation into two 8-minute segments separated by a live diagnostic poll.',
      metricContext: '76% actual vs 80% target',
      status: 'active',
      createdAt: '2026-12-20T14:53:00Z',
      generatedBy: 'baseline',
    },
    {
      id: 'ins_04',
      sessionId: 'ses_ai310_05',
      courseCode: 'AI 310',
      agent: 'Attendance Agent',
      severity: 'info',
      title: 'Punctuality cluster in afternoon lab',
      summary: 'Late check-ins concentrated between minutes 9 and 12 on Tuesday lab sessions using edge-token check-in.',
      recommendation: 'Shift low-stakes warm-up recap into the first 5 minutes so late arrivals do not miss core objectives.',
      metricContext: '88% attendance · 1 late arrival',
      status: 'active',
      createdAt: '2026-12-20T14:54:00Z',
      generatedBy: 'baseline',
    },
  ];

  const auditLog: PrivacyAuditEntry[] = [
    {
      id: makeId('aud'),
      timestamp: '2026-12-21T10:50:12Z',
      eventType: 'MEDIA_REDACTED',
      detail: 'Middleware verified zero raw video/audio keys across 26 telemetry frames for CS 204.',
      strippedKeys: [],
      severity: 'verified',
    },
    {
      id: makeId('aud'),
      timestamp: '2026-12-21T10:02:04Z',
      eventType: 'TOKEN_HASHED',
      detail: 'Batch salted SHA-256 token generation completed for 8 anonymous seats in Hall B-210.',
      strippedKeys: [],
      severity: 'verified',
    },
    {
      id: makeId('aud'),
      timestamp: '2026-12-20T14:15:30Z',
      eventType: 'MEDIA_REDACTED',
      detail: 'Blocked incoming test field containing forbidden payload key prior to disk persistence.',
      strippedKeys: ['raw_frame', 'base64'],
      severity: 'blocked',
    },
    {
      id: makeId('aud'),
      timestamp: '2026-12-19T12:25:00Z',
      eventType: 'EXPORT_VERIFIED',
      detail: 'CSV export sanitized for DS 140 Week 4 with anonymous cp_hash tokens only.',
      strippedKeys: [],
      severity: 'verified',
    },
  ];

  const settings: PrivacySettings = {
    edgeOnlyProcessing: true,
    kAnonymityMinGroup: 3,
    retentionDays: 30,
    defaultFilter: 'pixelate',
  };

  return { courses, students, sessions, telemetry, attendance, insights, auditLog, settings };
}

class ClassPulseStore {
  private data: StoreData;

  constructor() {
    this.data = this.load();
  }

  private load(): StoreData {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as StoreData;
        if (Array.isArray(parsed.courses) && Array.isArray(parsed.sessions)) {
          return parsed;
        }
      }
    } catch {
      // Fall through to clean seed on malformed file
    }
    const seeded = buildSeedStore();
    this.persist(seeded);
    return seeded;
  }

  private persist(target: StoreData = this.data): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(target, null, 2), 'utf-8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  getOverview(): DashboardOverview {
    const sortedSessions = [...this.data.sessions].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
    const latestSession = sortedSessions[0] ?? null;
    const recentTelemetry = latestSession
      ? this.data.telemetry
          .filter((t) => t.sessionId === latestSession.id)
          .sort((a, b) => a.minuteOffset - b.minuteOffset)
      : [];

    const avgAttendance =
      this.data.sessions.length > 0
        ? Math.round(
            this.data.sessions.reduce((sum, s) => sum + s.attendanceRate, 0) /
              this.data.sessions.length
          )
        : 0;

    const avgEngagement =
      this.data.sessions.length > 0
        ? Math.round(
            this.data.sessions.reduce((sum, s) => sum + s.avgEngagement, 0) /
              this.data.sessions.length
          )
        : 0;

    const courseComparisons = this.data.courses.map((course) => {
      const cSessions = this.data.sessions.filter((s) => s.courseId === course.id);
      const actualEngagement =
        cSessions.length > 0
          ? Math.round(cSessions.reduce((acc, s) => acc + s.avgEngagement, 0) / cSessions.length)
          : 0;
      const attendanceRate =
        cSessions.length > 0
          ? Math.round(cSessions.reduce((acc, s) => acc + s.attendanceRate, 0) / cSessions.length)
          : 0;
      return {
        courseId: course.id,
        code: course.code,
        title: course.title,
        actualEngagement,
        targetEngagement: course.targetEngagement,
        attendanceRate,
        sessionsCount: cSessions.length,
      };
    });

    const activeInsights = this.data.insights.filter((i) => i.status === 'active');

    return {
      kpis: {
        attendanceRate: avgAttendance,
        avgEngagement,
        privacyCompliance: 100,
        activeInsights: activeInsights.length,
        totalSessions: this.data.sessions.length,
        totalStudents: this.data.students.length,
      },
      latestSession,
      recentTelemetry,
      courseComparisons,
      topInsights: [...this.data.insights]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 6),
    };
  }

  getCourses(): Course[] {
    return this.data.courses.map((course) => ({
      ...course,
      enrolledCount: this.data.students.filter((s) => s.courseId === course.id).length,
    }));
  }

  addCourse(input: {
    code: string;
    title: string;
    instructor: string;
    room: string;
    targetEngagement: number;
    schedule: string;
  }): Course {
    const course: Course = {
      id: makeId('crs'),
      code: input.code.trim().toUpperCase(),
      title: input.title.trim(),
      instructor: input.instructor.trim(),
      room: input.room.trim(),
      targetEngagement: Math.max(50, Math.min(98, Number(input.targetEngagement) || 80)),
      enrolledCount: 0,
      schedule: input.schedule.trim() || 'TBA',
    };
    this.data.courses.unshift(course);
    this.persist();
    return course;
  }

  getStudents(courseId?: string): Student[] {
    const list = courseId
      ? this.data.students.filter((s) => s.courseId === courseId)
      : this.data.students;
    return list;
  }

  addStudent(input: {
    displayLabel: string;
    seatZone: 'front' | 'middle' | 'back';
    courseId: string;
  }): Student {
    const anonymousToken = hashAnonymousToken(`${input.courseId}:${input.displayLabel}:${Date.now()}`);
    const student: Student = {
      id: makeId('stu'),
      anonymousToken,
      displayLabel: input.displayLabel.trim(),
      seatZone: input.seatZone,
      courseId: input.courseId,
      enrolledAt: new Date().toISOString(),
    };
    this.data.students.unshift(student);

    // Also attach to any matching sessions for that course so attendance stays synced
    this.data.sessions
      .filter((s) => s.courseId === input.courseId)
      .forEach((session) => {
        this.data.attendance.push({
          id: makeId('att'),
          sessionId: session.id,
          studentId: student.id,
          anonymousToken: student.anonymousToken,
          displayLabel: student.displayLabel,
          seatZone: student.seatZone,
          status: 'present',
          checkedInAt: new Date().toISOString(),
          method: 'edge-token',
        });
        this.recalculateSessionStats(session.id);
      });

    this.addAuditEvent({
      eventType: 'TOKEN_HASHED',
      detail: `Generated anonymous token ${anonymousToken} for ${student.displayLabel}.`,
      strippedKeys: [],
      severity: 'verified',
    });

    this.persist();
    return student;
  }

  deleteStudent(id: string): boolean {
    const idx = this.data.students.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const [removed] = this.data.students.splice(idx, 1);
    const affectedSessions = new Set(
      this.data.attendance.filter((a) => a.studentId === id).map((a) => a.sessionId)
    );
    this.data.attendance = this.data.attendance.filter((a) => a.studentId !== id);
    affectedSessions.forEach((sid) => this.recalculateSessionStats(sid));
    this.addAuditEvent({
      eventType: 'POLICY_UPDATED',
      detail: `Removed anonymous seat token ${removed.anonymousToken} from roster.`,
      strippedKeys: [],
      severity: 'updated',
    });
    this.persist();
    return true;
  }

  getSessions(): SessionRecord[] {
    return [...this.data.sessions].sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }

  getSessionDetail(sessionId: string): { session: SessionRecord; telemetry: TelemetryFrame[]; attendance: AttendanceRecord[] } | null {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return null;
    const telemetry = this.data.telemetry
      .filter((t) => t.sessionId === sessionId)
      .sort((a, b) => a.minuteOffset - b.minuteOffset);
    const attendance = this.data.attendance.filter((a) => a.sessionId === sessionId);
    return { session, telemetry, attendance };
  }

  createSession(input: { courseId: string; title: string; mode: 'simulation' | 'webcam' }): SessionRecord | null {
    const course = this.data.courses.find((c) => c.id === input.courseId);
    if (!course) return null;

    const now = new Date();
    const session: SessionRecord = {
      id: makeId('ses'),
      courseId: course.id,
      courseCode: course.code,
      courseTitle: course.title,
      title: input.title.trim() || `${course.code} Live Session`,
      date: now.toISOString().slice(0, 10),
      startedAt: now.toISOString(),
      endedAt: null,
      mode: input.mode,
      status: 'live',
      avgEngagement: 78,
      avgAttention: 76,
      avgSpeakingRatio: 26,
      qaBurstsCount: 0,
      attendanceRate: 0,
    };
    this.data.sessions.unshift(session);

    const courseStudents = this.data.students.filter((s) => s.courseId === course.id);
    courseStudents.forEach((stu, i) => {
      const checkedIn = i < Math.ceil(courseStudents.length * 0.85);
      this.data.attendance.push({
        id: makeId('att'),
        sessionId: session.id,
        studentId: stu.id,
        anonymousToken: stu.anonymousToken,
        displayLabel: stu.displayLabel,
        seatZone: stu.seatZone,
        status: checkedIn ? 'present' : 'late',
        checkedInAt: checkedIn ? now.toISOString() : null,
        method: 'edge-token',
      });
    });

    this.recalculateSessionStats(session.id);
    this.persist();
    return session;
  }

  ingestTelemetry(
    sessionId: string,
    payload: {
      minuteOffset?: number;
      phase?: TelemetryFrame['phase'];
      engagement?: number;
      attention?: number;
      motionEnergy?: number;
      zoneOccupancy?: { front: number; middle: number; back: number };
      rmsDb?: number;
      speakingRatio?: number;
      zcr?: number;
      qaBurst?: boolean;
      source?: 'simulation' | 'webcam';
    },
    strippedKeys: string[]
  ): TelemetryFrame | null {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return null;

    const existingFrames = this.data.telemetry.filter((t) => t.sessionId === sessionId);
    const nextMinute =
      typeof payload.minuteOffset === 'number'
        ? payload.minuteOffset
        : existingFrames.length > 0
          ? existingFrames[existingFrames.length - 1].minuteOffset + 1
          : 0;

    const phase: TelemetryFrame['phase'] =
      payload.phase ??
      (nextMinute < 10 ? 'Intro' : nextMinute < 26 ? 'Core I' : nextMinute < 40 ? 'Core II' : 'Wrap-Up');

    const rawZones = payload.zoneOccupancy ?? { front: 80, middle: 75, back: 68 };
    const smoothedZones = smoothKAnonymity(rawZones, this.data.settings.kAnonymityMinGroup);

    const frame: TelemetryFrame = {
      id: makeId('tel'),
      sessionId,
      timestamp: new Date().toISOString(),
      minuteOffset: nextMinute,
      phase,
      engagement: Math.max(20, Math.min(100, Math.round(Number(payload.engagement) || 74))),
      attention: Math.max(20, Math.min(100, Math.round(Number(payload.attention) || 72))),
      motionEnergy: Math.max(0, Math.min(100, Math.round(Number(payload.motionEnergy) || 35))),
      zoneOccupancy: smoothedZones,
      rmsDb: Math.round((Number(payload.rmsDb) || -28) * 10) / 10,
      speakingRatio: Math.max(0, Math.min(100, Math.round(Number(payload.speakingRatio) || 24))),
      zcr: Math.max(0, Math.min(1, Math.round((Number(payload.zcr) || 0.08) * 1000) / 1000)),
      qaBurst: Boolean(payload.qaBurst),
      source: payload.source === 'webcam' ? 'webcam' : 'simulation',
    };

    this.data.telemetry.push(frame);

    if (strippedKeys.length > 0) {
      this.addAuditEvent({
        eventType: 'MEDIA_REDACTED',
        detail: `Stripped forbidden media field(s) before persisting telemetry to ${session.courseCode}.`,
        strippedKeys,
        severity: 'blocked',
      });
    }

    this.recalculateSessionStats(sessionId);
    this.persist();
    return frame;
  }

  endSession(sessionId: string): SessionRecord | null {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return null;
    session.status = 'completed';
    session.endedAt = new Date().toISOString();
    this.recalculateSessionStats(sessionId);
    this.persist();
    return session;
  }

  getAttendance(sessionId: string): AttendanceRecord[] {
    return this.data.attendance.filter((a) => a.sessionId === sessionId);
  }

  updateAttendance(
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ): AttendanceRecord | null {
    const record = this.data.attendance.find(
      (a) => a.sessionId === sessionId && a.studentId === studentId
    );
    if (!record) return null;
    record.status = status;
    record.method = 'manual';
    record.checkedInAt = status === 'absent' ? null : record.checkedInAt ?? new Date().toISOString();
    this.recalculateSessionStats(sessionId);
    this.persist();
    return record;
  }

  getInsights(statusFilter?: string): Insight[] {
    const list =
      statusFilter && statusFilter !== 'all'
        ? this.data.insights.filter((i) => i.status === statusFilter)
        : this.data.insights;
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  updateInsightStatus(id: string, status: InsightStatus): Insight | null {
    const insight = this.data.insights.find((i) => i.id === id);
    if (!insight) return null;
    insight.status = status;
    this.persist();
    return insight;
  }

  addInsightsForSession(sessionId: string, newInsights: Array<Omit<Insight, 'id' | 'createdAt' | 'status' | 'sessionId'>>): Insight[] {
    // Archive older active baseline insights for same session only when replacing
    this.data.insights = this.data.insights.filter(
      (i) => !(i.sessionId === sessionId && i.status === 'active')
    );
    const created: Insight[] = newInsights.map((item) => ({
      ...item,
      id: makeId('ins'),
      sessionId,
      status: 'active',
      createdAt: new Date().toISOString(),
    }));
    this.data.insights.unshift(...created);
    this.persist();
    return created;
  }

  getPrivacyStatus(): PrivacyStatus {
    const redactedPayloadsCount = this.data.auditLog.filter(
      (e) => e.eventType === 'MEDIA_REDACTED' && e.strippedKeys.length > 0
    ).length;

    return {
      settings: this.data.settings,
      rawMediaStoredBytes: 0,
      totalAuditEvents: this.data.auditLog.length,
      redactedPayloadsCount,
      telemetryFrameCount: this.data.telemetry.length,
      tokenSaltPreview: getSaltPreview(),
      forbiddenKeys: FORBIDDEN_MEDIA_KEYS,
    };
  }

  updatePrivacySettings(partial: Partial<PrivacySettings>): PrivacySettings {
    this.data.settings = {
      edgeOnlyProcessing:
        typeof partial.edgeOnlyProcessing === 'boolean'
          ? partial.edgeOnlyProcessing
          : this.data.settings.edgeOnlyProcessing,
      kAnonymityMinGroup:
        typeof partial.kAnonymityMinGroup === 'number'
          ? Math.max(1, Math.min(10, Math.round(partial.kAnonymityMinGroup)))
          : this.data.settings.kAnonymityMinGroup,
      retentionDays:
        typeof partial.retentionDays === 'number'
          ? Math.max(1, Math.min(365, Math.round(partial.retentionDays)))
          : this.data.settings.retentionDays,
      defaultFilter:
        partial.defaultFilter === 'pixelate' ||
        partial.defaultFilter === 'edges' ||
        partial.defaultFilter === 'heatmap'
          ? partial.defaultFilter
          : this.data.settings.defaultFilter,
    };

    this.addAuditEvent({
      eventType: 'POLICY_UPDATED',
      detail: `Privacy policy updated: k-anonymity min group ${this.data.settings.kAnonymityMinGroup}, retention ${this.data.settings.retentionDays}d.`,
      strippedKeys: [],
      severity: 'updated',
    });

    this.persist();
    return this.data.settings;
  }

  getAuditLog(): PrivacyAuditEntry[] {
    return [...this.data.auditLog].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  purgeExpiredTelemetry(olderThanDays?: number): { purgedCount: number; remainingCount: number } {
    const days = olderThanDays ?? this.data.settings.retentionDays;
    const cutoff = Date.now() - days * 86_400_000;
    const before = this.data.telemetry.length;
    this.data.telemetry = this.data.telemetry.filter((frame) => {
      const ts = new Date(frame.timestamp).getTime();
      return ts >= cutoff;
    });
    const purgedCount = before - this.data.telemetry.length;

    this.addAuditEvent({
      eventType: 'RETENTION_PURGE',
      detail: `Retention purge executed (${days}d window): ${purgedCount} frames removed.`,
      strippedKeys: [],
      severity: 'updated',
    });
    this.persist();
    return { purgedCount, remainingCount: this.data.telemetry.length };
  }

  logExport(kind: string, sessionId: string): void {
    this.addAuditEvent({
      eventType: 'EXPORT_VERIFIED',
      detail: `Privacy-safe ${kind} CSV exported for session ${sessionId} (zero PII or raw media).`,
      strippedKeys: [],
      severity: 'verified',
    });
    this.persist();
  }

  buildGroundingSummary(): string {
    const overview = this.getOverview();
    const lines: string[] = [
      `Active Courses: ${this.data.courses.map((c) => `${c.code} (${c.title}, target ${c.targetEngagement}%)`).join('; ')}`,
      `Overall Attendance Rate: ${overview.kpis.attendanceRate}%`,
      `Overall Avg Engagement: ${overview.kpis.avgEngagement}%`,
      `Total Anonymous Students: ${overview.kpis.totalStudents}`,
      `Privacy Compliance: 100% (0 bytes raw media stored, k-anonymity min group ${this.data.settings.kAnonymityMinGroup})`,
      `Recent Sessions:`,
    ];

    this.getSessions().slice(0, 6).forEach((s) => {
      lines.push(
        `- ${s.courseCode} "${s.title}" (${s.date}): engagement ${s.avgEngagement}%, attention ${s.avgAttention}%, speaking ratio ${s.avgSpeakingRatio}%, Q&A bursts ${s.qaBurstsCount}, attendance ${s.attendanceRate}%`
      );
    });

    lines.push(`Active Insights:`);
    this.data.insights.filter((i) => i.status === 'active').slice(0, 6).forEach((i) => {
      lines.push(`- [${i.agent}] ${i.courseCode}: ${i.title} (${i.metricContext})`);
    });

    return lines.join('\n');
  }

  private addAuditEvent(entry: Omit<PrivacyAuditEntry, 'id' | 'timestamp'>): void {
    this.data.auditLog.unshift({
      ...entry,
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
    });
    if (this.data.auditLog.length > 80) {
      this.data.auditLog = this.data.auditLog.slice(0, 80);
    }
  }

  private recalculateSessionStats(sessionId: string): void {
    const session = this.data.sessions.find((s) => s.id === sessionId);
    if (!session) return;

    const frames = this.data.telemetry.filter((t) => t.sessionId === sessionId);
    if (frames.length > 0) {
      session.avgEngagement = Math.round(
        frames.reduce((sum, f) => sum + f.engagement, 0) / frames.length
      );
      session.avgAttention = Math.round(
        frames.reduce((sum, f) => sum + f.attention, 0) / frames.length
      );
      session.avgSpeakingRatio = Math.round(
        frames.reduce((sum, f) => sum + f.speakingRatio, 0) / frames.length
      );
      session.qaBurstsCount = frames.filter((f) => f.qaBurst).length;
    }

    const recs = this.data.attendance.filter((a) => a.sessionId === sessionId);
    if (recs.length > 0) {
      const attended = recs.filter((a) => a.status !== 'absent').length;
      session.attendanceRate = Math.round((attended / recs.length) * 100);
    }
  }
}

export const store = new ClassPulseStore();
