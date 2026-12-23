import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AttendanceEntryMeta,
  AttendanceMap,
  AttendanceMetaMap,
  AttendanceMethod,
  AttendanceStatus,
  AudioAnalysisRecord,
  AuditLogEntry,
  AuthUser,
  ClassPulseState,
  PrivacyPreferences,
  SessionEngagement,
  StudentRecord,
  TeachingInsight,
  UserRole,
} from '../src/types/classpulse.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'classpulse.sqlite');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getRecentSchoolDates(count: number): string[] {
  const dates: string[] = [];
  const cursor = new Date();
  while (dates.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      dates.unshift(`${y}-${m}-${d}`);
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates;
}

const DEFAULT_PRIVACY: PrivacyPreferences = {
  offlineModeStrict: true,
  minimizeStudentFields: true,
  requireDeleteConfirmation: true,
  allowLocalCameraPreview: true,
  allowLocalMicrophone: true,
  autoClearAudioWaveformOnExit: false,
  retentionDays: 90,
  classLabel: 'Applied Data & AI Literacy',
  instructorLabel: 'Prof. R. Verma',
};

export class ClassPulseSQLiteDB {
  private db: DatabaseSync;

  constructor(dbPath = DB_FILE) {
    ensureDataDir();
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedIfEmpty();
  }

  public getDbDisplayPath(): string {
    return 'data/classpulse.sqlite';
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('teacher', 'admin')),
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        section TEXT NOT NULL,
        registered_at TEXT NOT NULL,
        biometric_consent INTEGER NOT NULL DEFAULT 0,
        consent_updated_at TEXT,
        consent_note TEXT
      );

      CREATE TABLE IF NOT EXISTS attendance (
        date TEXT NOT NULL,
        student_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('present', 'absent')),
        method TEXT NOT NULL CHECK(method IN ('manual', 'simulated-recognition')) DEFAULT 'manual',
        confidence REAL,
        updated_by TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (date, student_id),
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        date TEXT NOT NULL,
        topic TEXT NOT NULL,
        section TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        participation_index INTEGER NOT NULL,
        question_turns INTEGER NOT NULL,
        group_discussion_minutes INTEGER NOT NULL,
        instructor_talk_ratio INTEGER NOT NULL,
        student_talk_ratio INTEGER NOT NULL,
        silence_ratio INTEGER NOT NULL,
        audio_activity_avg INTEGER NOT NULL,
        timeline_json TEXT NOT NULL,
        is_simulated INTEGER NOT NULL DEFAULT 1,
        observation TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audio_analyses (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        source_type TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL,
        sample_rate INTEGER,
        peak_level INTEGER NOT NULL,
        avg_energy INTEGER NOT NULL,
        speech_activity_percent INTEGER NOT NULL,
        silence_percent INTEGER NOT NULL,
        turn_count INTEGER NOT NULL,
        interaction_rating TEXT NOT NULL,
        waveform_bars_json TEXT NOT NULL,
        summary TEXT NOT NULL,
        is_simulated_analysis INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS ai_insights (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        priority TEXT NOT NULL,
        title TEXT NOT NULL,
        explanation TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        evidence TEXT NOT NULL,
        data_basis TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'gemini-ai',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL,
        actor_email TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT NOT NULL,
        media_stored_bytes INTEGER NOT NULL DEFAULT 0
      );
    `);
  }

  private getSetting<T>(key: string, fallback: T): T {
    const stmt = this.db.prepare('SELECT value_json FROM settings WHERE key = ?');
    const row = stmt.get(key) as { value_json: string } | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(row.value_json) as T;
    } catch {
      return fallback;
    }
  }

  private setSetting(key: string, value: unknown): void {
    const stmt = this.db.prepare(`
      INSERT INTO settings (key, value_json) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json
    `);
    stmt.run(key, JSON.stringify(value));
  }

  public logAudit(
    actorEmail: string,
    actorRole: UserRole | 'system',
    action: string,
    details: string,
    mediaStoredBytes = 0
  ): void {
    const stmt = this.db.prepare(`
      INSERT INTO audit_logs (timestamp, actor_email, actor_role, action, details, media_stored_bytes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(new Date().toISOString(), actorEmail, actorRole, action, details, mediaStoredBytes);
  }

  public getAuditLogs(limit = 60): AuditLogEntry[] {
    const stmt = this.db.prepare(`
      SELECT id, timestamp, actor_email, actor_role, action, details, media_stored_bytes
      FROM audit_logs
      ORDER BY id DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as Array<{
      id: number;
      timestamp: string;
      actor_email: string;
      actor_role: UserRole | 'system';
      action: string;
      details: string;
      media_stored_bytes: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      actorEmail: r.actor_email,
      actorRole: r.actor_role,
      action: r.action,
      details: r.details,
      mediaStoredBytes: r.media_stored_bytes,
    }));
  }

  private seedIfEmpty(): void {
    const initialized = this.getSetting<boolean>('initialized_v2', false);
    if (initialized) return;

    this.populateSampleClassroomData('system', 'system');
    this.setSetting('privacy', DEFAULT_PRIVACY);
    this.setSetting('acknowledgedInsightIds', []);
    this.setSetting('dismissedInsightIds', []);
    this.setSetting('initialized_v2', true);
    this.logAudit(
      'system',
      'system',
      'Database Initialized',
      'Created local SQLite schema and populated clearly labeled sample demonstration records (0 bytes raw images/audio stored).'
    );
  }

  public populateSampleClassroomData(actorEmail: string, actorRole: UserRole | 'system'): void {
    const dates = getRecentSchoolDates(20);
    const startDate = dates[0];

    const studentList: Array<{ id: string; name: string; section: string; consent: boolean }> = [
      { id: 'CP-2026-001', name: 'Aarav Nair', section: 'Section A', consent: true },
      { id: 'CP-2026-002', name: 'Maya Patel', section: 'Section A', consent: true },
      { id: 'CP-2026-003', name: 'Liam O’Connor', section: 'Section A', consent: true },
      { id: 'CP-2026-004', name: 'Sofia Morales', section: 'Section A', consent: true },
      { id: 'CP-2026-005', name: 'Noah Kim', section: 'Section A', consent: false },
      { id: 'CP-2026-006', name: 'Ananya Reddy', section: 'Section A', consent: true },
      { id: 'CP-2026-007', name: 'Ethan Brooks', section: 'Section A', consent: true },
      { id: 'CP-2026-008', name: 'Zara Hassan', section: 'Section A', consent: true },
      { id: 'CP-2026-009', name: 'Lucas Fernandez', section: 'Section A', consent: true },
      { id: 'CP-2026-010', name: 'Chloe Nguyen', section: 'Section B', consent: true },
      { id: 'CP-2026-011', name: 'Daniel Adeyemi', section: 'Section B', consent: true },
      { id: 'CP-2026-012', name: 'Priya Sharma', section: 'Section B', consent: false },
      { id: 'CP-2026-013', name: 'Hannah Lindqvist', section: 'Section B', consent: true },
      { id: 'CP-2026-014', name: 'Mateo Silva', section: 'Section B', consent: true },
      { id: 'CP-2026-015', name: 'Grace Tan', section: 'Section B', consent: true },
      { id: 'CP-2026-016', name: 'Rohan Kulkarni', section: 'Section B', consent: true },
      { id: 'CP-2026-017', name: 'Claire Dubois', section: 'Section B', consent: true },
      { id: 'CP-2026-018', name: 'Omar Farooq', section: 'Section B', consent: false },
    ];

    this.db.exec('DELETE FROM attendance; DELETE FROM students; DELETE FROM sessions; DELETE FROM audio_analyses;');

    const insertStudent = this.db.prepare(`
      INSERT INTO students (id, name, section, registered_at, biometric_consent, consent_updated_at, consent_note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const st of studentList) {
      insertStudent.run(
        st.id,
        st.name,
        st.section,
        startDate,
        st.consent ? 1 : 0,
        startDate,
        st.consent
          ? 'Opt-in signed for local ephemeral recognition check only (no images stored).'
          : 'Biometric recognition opted out; manual roll-call only.'
      );
    }

    const insertAttendance = this.db.prepare(`
      INSERT INTO attendance (date, student_id, status, method, confidence, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const nowIso = new Date().toISOString();
    dates.forEach((date, dayIdx) => {
      studentList.forEach((student, sIdx) => {
        let absent = false;
        if (sIdx === 6 && (dayIdx % 3 === 1 || dayIdx === dates.length - 1)) absent = true;
        else if (sIdx === 13 && (dayIdx % 4 === 2 || dayIdx === dates.length - 2)) absent = true;
        else if (sIdx === 17 && dayIdx % 5 === 0) absent = true;
        else if ((sIdx * 7 + dayIdx * 13) % 19 === 0) absent = true;
        else if (dayIdx === dates.length - 1 && (sIdx === 4 || sIdx === 11)) absent = true;

        const status: AttendanceStatus = absent ? 'absent' : 'present';
        const useSimRec = student.consent && !absent && dayIdx >= dates.length - 4 && sIdx % 2 === 0;
        insertAttendance.run(
          date,
          student.id,
          status,
          useSimRec ? 'simulated-recognition' : 'manual',
          useSimRec ? Number((91 + ((sIdx * 3 + dayIdx) % 8) + 0.2).toFixed(1)) : null,
          useSimRec ? 'OpenCV Demo Pipeline' : 'Faculty Roll Call',
          nowIso
        );
      });
    });

    const buildTimeline = (baseP: number, baseA: number, shift: number) => {
      const points: SessionEngagement['timeline'] = [];
      for (let m = 5; m <= 50; m += 5) {
        let interactionType: SessionEngagement['timeline'][number]['interactionType'] = 'Lecture';
        let pBoost = 0;
        let aBoost = 0;
        if (m === 15 || m === 35) {
          interactionType = 'Q&A';
          pBoost = 14;
          aBoost = 16;
        } else if (m === 25 || m === 30) {
          interactionType = 'Discussion';
          pBoost = 18;
          aBoost = 20;
        } else if (m === 45) {
          interactionType = 'Pause';
          pBoost = -6;
          aBoost = -18;
        }
        const wave = Math.sin((m + shift * 3) / 7) * 5;
        points.push({
          minute: m,
          participation: Math.max(32, Math.min(96, Math.round(baseP + pBoost + wave))),
          audioActivity: Math.max(18, Math.min(95, Math.round(baseA + aBoost + wave * 0.9))),
          interactionType,
        });
      }
      return points;
    };

    const sessionConfigs = [
      {
        topic: 'Linear Regression & Error Metrics',
        section: 'Section A',
        p: 71,
        q: 9,
        d: 10,
        iTalk: 66,
        sTalk: 24,
        sil: 10,
        audio: 58,
        obs: 'Simulated summary indicates balanced Q&A bursts around minute 15 and 35 following worked examples.',
      },
      {
        topic: 'Probability Distributions Workshop',
        section: 'Section B',
        p: 82,
        q: 14,
        d: 18,
        iTalk: 50,
        sTalk: 40,
        sil: 10,
        audio: 74,
        obs: 'Peer group discussion raised simulated vocal turn frequency compared to lecture-heavy sessions.',
      },
      {
        topic: 'Data Ethics & Privacy Principles',
        section: 'Section A',
        p: 86,
        q: 17,
        d: 20,
        iTalk: 44,
        sTalk: 46,
        sil: 10,
        audio: 79,
        obs: 'Open-ended case prompts coincided with the highest simulated student-to-instructor speaking balance.',
      },
      {
        topic: 'Matrix Operations & Transformations',
        section: 'Section B',
        p: 63,
        q: 5,
        d: 6,
        iTalk: 76,
        sTalk: 14,
        sil: 10,
        audio: 48,
        obs: 'Extended uninterrupted instructor talk correlated with fewer simulated question turns in the second half.',
      },
      {
        topic: 'Hypothesis Testing & P-Values',
        section: 'Section A',
        p: 75,
        q: 11,
        d: 12,
        iTalk: 61,
        sTalk: 29,
        sil: 10,
        audio: 63,
        obs: 'Mid-session check-in questions helped recover simulated interaction activity after dense concept explanation.',
      },
      {
        topic: 'Decision Trees & Interpretability',
        section: 'Section B',
        p: 79,
        q: 13,
        d: 15,
        iTalk: 55,
        sTalk: 35,
        sil: 10,
        audio: 69,
        obs: 'Structured pair walkthroughs kept simulated classroom participation steady through minute 40.',
      },
      {
        topic: 'Audio Signals & Fourier Intuition',
        section: 'Section A',
        p: 74,
        q: 10,
        d: 11,
        iTalk: 62,
        sTalk: 27,
        sil: 11,
        audio: 66,
        obs: 'Interactive waveform demonstrations generated steady simulated Q&A exchange during core instruction.',
      },
      {
        topic: 'Review Seminar & Case Synthesis',
        section: 'Section B',
        p: 84,
        q: 16,
        d: 19,
        iTalk: 47,
        sTalk: 43,
        sil: 10,
        audio: 77,
        obs: 'Synthesis roundtable produced strong simulated participation distribution across the 50-minute block.',
      },
    ];

    const insertSession = this.db.prepare(`
      INSERT INTO sessions (
        id, date, topic, section, duration_minutes, participation_index,
        question_turns, group_discussion_minutes, instructor_talk_ratio,
        student_talk_ratio, silence_ratio, audio_activity_avg,
        timeline_json, is_simulated, observation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    sessionConfigs.forEach((cfg, idx) => {
      const dateIdx = Math.max(0, dates.length - sessionConfigs.length + idx);
      insertSession.run(
        `SES-${101 + idx}`,
        dates[dateIdx],
        cfg.topic,
        cfg.section,
        50,
        cfg.p,
        cfg.q,
        cfg.d,
        cfg.iTalk,
        cfg.sTalk,
        cfg.sil,
        cfg.audio,
        JSON.stringify(buildTimeline(cfg.p - 6, cfg.audio - 4, idx)),
        1,
        cfg.obs
      );
    });

    const makeBars = (seed: number, len = 48): number[] =>
      Array.from({ length: len }, (_, i) => {
        const env = Math.sin((i / len) * Math.PI) * 0.55 + 0.45;
        const val = Math.abs(Math.sin(i * 0.45 + seed) * 0.65 + Math.cos(i * 1.13 + seed) * 0.35);
        return Math.max(10, Math.min(96, Math.round(val * env * 100)));
      });

    const insertAudio = this.db.prepare(`
      INSERT INTO audio_analyses (
        id, title, created_at, source_type, duration_seconds, sample_rate,
        peak_level, avg_energy, speech_activity_percent, silence_percent,
        turn_count, interaction_rating, waveform_bars_json, summary, is_simulated_analysis
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudio.run(
      'AUD-201',
      'Demo Seminar Clip — Case Synthesis',
      new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      'simulated-demo',
      185,
      44100,
      84,
      62,
      78,
      22,
      16,
      'High Interaction',
      JSON.stringify(makeBars(1.4)),
      'Simulated demonstration output: alternating speech bursts suggest active classroom turn-taking with brief reflective pauses.',
      1
    );
    insertAudio.run(
      'AUD-202',
      'Demo Lecture Segment — Matrix Proofs',
      new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
      'simulated-demo',
      240,
      44100,
      71,
      46,
      86,
      14,
      5,
      'Mostly Lecture',
      JSON.stringify(makeBars(3.7)),
      'Simulated demonstration output: continuous single-channel cadence with fewer pauses may benefit from scheduled student check-ins.',
      1
    );

    this.logAudit(
      actorEmail,
      actorRole,
      'Sample Dataset Restored',
      `Seeded ${studentList.length} students (${studentList.filter((s) => s.consent).length} consented), ${dates.length} attendance days, and ${sessionConfigs.length} simulated sessions.`
    );
  }

  // ── Authentication & Users ──────────────────────────────────────────────────
  public hasAdminAccount(): boolean {
    const row = this.db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
    return row.cnt > 0;
  }

  public getUserCount(): number {
    const row = this.db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
    return row.cnt;
  }

  public createAdminFirstRun(email: string, name: string, password: string): AuthUser {
    if (this.hasAdminAccount()) {
      throw new Error('Administrator account has already been configured.');
    }
    const cleanEmail = email.trim().toLowerCase();
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      throw new Error('An account with that email already exists.');
    }
    const id = `USR-${crypto.randomUUID().slice(0, 8)}`;
    const { hash, salt } = hashPassword(password);
    const createdAt = new Date().toISOString();
    this.db
      .prepare('INSERT INTO users (id, email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, cleanEmail, name.trim(), 'admin', hash, salt, createdAt);
    this.logAudit(cleanEmail, 'admin', 'First-Run Admin Claimed', 'Administrator account initialized with scrypt password hashing.');
    return { id, email: cleanEmail, name: name.trim(), role: 'admin', createdAt };
  }

  public registerTeacher(email: string, name: string, password: string): AuthUser {
    const cleanEmail = email.trim().toLowerCase();
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      throw new Error('An account with that email already exists.');
    }
    const id = `USR-${crypto.randomUUID().slice(0, 8)}`;
    const { hash, salt } = hashPassword(password);
    const createdAt = new Date().toISOString();
    // Self-registration is strictly scoped to the 'teacher' role
    this.db
      .prepare('INSERT INTO users (id, email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, cleanEmail, name.trim(), 'teacher', hash, salt, createdAt);
    this.logAudit(cleanEmail, 'teacher', 'Teacher Account Created', 'Registered new faculty teacher account in local SQLite.');
    return { id, email: cleanEmail, name: name.trim(), role: 'teacher', createdAt };
  }

  public authenticateUser(email: string, password: string): AuthUser | null {
    const cleanEmail = email.trim().toLowerCase();
    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();

    const row = this.db
      .prepare('SELECT id, email, name, role, password_hash, salt, created_at FROM users WHERE email = ?')
      .get(cleanEmail) as
      | {
          id: string;
          email: string;
          name: string;
          role: UserRole;
          password_hash: string;
          salt: string;
          created_at: string;
        }
      | undefined;

    if (row) {
      // Configured ADMIN_PASSCODE overrides admin credential check
      if (row.role === 'admin' && envAdminPasscode && envAdminPasscode.length > 0) {
        const a = Buffer.from(password);
        const b = Buffer.from(envAdminPasscode);
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          return { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
        }
      }
      if (verifyPassword(password, row.password_hash, row.salt)) {
        return { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
      }
      return null;
    }

    // If ADMIN_PASSCODE is set and no admin row exists yet, allow env-backed admin sign-in directly
    if (envAdminPasscode && envAdminPasscode.length > 0 && cleanEmail === 'admin@classpulse.local') {
      const a = Buffer.from(password);
      const b = Buffer.from(envAdminPasscode);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        const id = 'USR-ENV-ADMIN';
        const createdAt = new Date().toISOString();
        const { hash, salt } = hashPassword(envAdminPasscode);
        this.db
          .prepare('INSERT OR IGNORE INTO users (id, email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .run(id, cleanEmail, 'Institution Administrator', 'admin', hash, salt, createdAt);
        return { id, email: cleanEmail, name: 'Institution Administrator', role: 'admin', createdAt };
      }
    }

    return null;
  }

  public createSessionToken(userId: string): string {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const hashed = hashToken(rawToken);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 1000 * 60 * 60 * 24 * 7); // 7 days
    this.db
      .prepare('INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
      .run(hashed, userId, expiresAt.toISOString(), createdAt.toISOString());
    return rawToken;
  }

  public getUserByToken(rawToken: string): AuthUser | null {
    if (!rawToken) return null;
    const hashed = hashToken(rawToken);
    const row = this.db
      .prepare(`
        SELECT u.id, u.email, u.name, u.role, u.created_at, s.expires_at
        FROM auth_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ?
      `)
      .get(hashed) as
      | { id: string; email: string; name: string; role: UserRole; created_at: string; expires_at: string }
      | undefined;
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) {
      this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashed);
      return null;
    }
    return { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
  }

  public revokeSessionToken(rawToken: string): void {
    if (!rawToken) return;
    this.db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(rawToken));
  }

  public listUsers(): AuthUser[] {
    const rows = this.db
      .prepare('SELECT id, email, name, role, created_at FROM users ORDER BY created_at ASC')
      .all() as Array<{ id: string; email: string; name: string; role: UserRole; created_at: string }>;
    return rows.map((r) => ({ id: r.id, email: r.email, name: r.name, role: r.role, createdAt: r.created_at }));
  }

  // ── Full Classroom State Read ───────────────────────────────────────────────
  public getFullState(activeRole: UserRole): ClassPulseState {
    const studentRows = this.db
      .prepare(
        'SELECT id, name, section, registered_at, biometric_consent, consent_updated_at, consent_note FROM students ORDER BY id ASC'
      )
      .all() as Array<{
      id: string;
      name: string;
      section: string;
      registered_at: string;
      biometric_consent: number;
      consent_updated_at: string | null;
      consent_note: string | null;
    }>;

    const students: StudentRecord[] = studentRows.map((s) => ({
      id: s.id,
      name: s.name,
      section: s.section,
      registeredAt: s.registered_at,
      biometricConsent: Boolean(s.biometric_consent),
      consentUpdatedAt: s.consent_updated_at,
      consentNote: s.consent_note ?? '',
    }));

    const attRows = this.db
      .prepare('SELECT date, student_id, status, method, confidence, updated_by, updated_at FROM attendance')
      .all() as Array<{
      date: string;
      student_id: string;
      status: AttendanceStatus;
      method: AttendanceMethod;
      confidence: number | null;
      updated_by: string | null;
      updated_at: string;
    }>;

    const attendance: AttendanceMap = {};
    const attendanceMeta: AttendanceMetaMap = {};
    for (const row of attRows) {
      if (!attendance[row.date]) attendance[row.date] = {};
      if (!attendanceMeta[row.date]) attendanceMeta[row.date] = {};
      attendance[row.date][row.student_id] = row.status;
      attendanceMeta[row.date][row.student_id] = {
        status: row.status,
        method: row.method,
        confidence: row.confidence,
        updatedBy: row.updated_by ?? undefined,
        updatedAt: row.updated_at,
      };
    }

    const sessionRows = this.db
      .prepare('SELECT * FROM sessions ORDER BY date ASC, id ASC')
      .all() as Array<{
      id: string;
      date: string;
      topic: string;
      section: string;
      duration_minutes: number;
      participation_index: number;
      question_turns: number;
      group_discussion_minutes: number;
      instructor_talk_ratio: number;
      student_talk_ratio: number;
      silence_ratio: number;
      audio_activity_avg: number;
      timeline_json: string;
      is_simulated: number;
      observation: string;
    }>;

    const sessions: SessionEngagement[] = sessionRows.map((r) => ({
      id: r.id,
      date: r.date,
      topic: r.topic,
      section: r.section,
      durationMinutes: r.duration_minutes,
      participationIndex: r.participation_index,
      questionTurns: r.question_turns,
      groupDiscussionMinutes: r.group_discussion_minutes,
      instructorTalkRatio: r.instructor_talk_ratio,
      studentTalkRatio: r.student_talk_ratio,
      silenceRatio: r.silence_ratio,
      audioActivityAvg: r.audio_activity_avg,
      timeline: JSON.parse(r.timeline_json),
      isSimulated: true,
      observation: r.observation,
    }));

    const audioRows = this.db
      .prepare('SELECT * FROM audio_analyses ORDER BY created_at DESC')
      .all() as Array<{
      id: string;
      title: string;
      created_at: string;
      source_type: AudioAnalysisRecord['sourceType'];
      duration_seconds: number;
      sample_rate: number | null;
      peak_level: number;
      avg_energy: number;
      speech_activity_percent: number;
      silence_percent: number;
      turn_count: number;
      interaction_rating: AudioAnalysisRecord['interactionRating'];
      waveform_bars_json: string;
      summary: string;
      is_simulated_analysis: number;
    }>;

    const audioAnalyses: AudioAnalysisRecord[] = audioRows.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      sourceType: r.source_type,
      durationSeconds: r.duration_seconds,
      sampleRate: r.sample_rate ?? undefined,
      peakLevel: r.peak_level,
      avgEnergy: r.avg_energy,
      speechActivityPercent: r.speech_activity_percent,
      silencePercent: r.silence_percent,
      turnCount: r.turn_count,
      interactionRating: r.interaction_rating,
      waveformBars: JSON.parse(r.waveform_bars_json),
      summary: r.summary,
      isSimulatedAnalysis: true,
    }));

    const insightRows = this.db
      .prepare('SELECT * FROM ai_insights ORDER BY created_at DESC')
      .all() as Array<{
      id: string;
      category: TeachingInsight['category'];
      priority: TeachingInsight['priority'];
      title: string;
      explanation: string;
      recommendation: string;
      evidence: string;
      data_basis: TeachingInsight['dataBasis'];
      source: 'local-rule' | 'gemini-ai';
      status: TeachingInsight['status'];
      created_at: string;
    }>;

    const aiInsights: TeachingInsight[] = insightRows.map((r) => ({
      id: r.id,
      category: r.category,
      priority: r.priority,
      title: r.title,
      explanation: r.explanation,
      recommendation: r.recommendation,
      evidence: r.evidence,
      dataBasis: r.data_basis,
      source: r.source,
      status: r.status,
      createdAt: r.created_at,
    }));

    const privacy = {
      ...DEFAULT_PRIVACY,
      ...this.getSetting<Partial<PrivacyPreferences>>('privacy', DEFAULT_PRIVACY),
    };

    return {
      version: 2,
      students,
      attendance,
      attendanceMeta,
      sessions,
      audioAnalyses,
      aiInsights,
      acknowledgedInsightIds: this.getSetting<string[]>('acknowledgedInsightIds', []),
      dismissedInsightIds: this.getSetting<string[]>('dismissedInsightIds', []),
      role: activeRole,
      privacy,
      lastUpdated: new Date().toISOString(),
    };
  }

  // ── Student Mutations ───────────────────────────────────────────────────────
  public addStudent(student: StudentRecord, actor: AuthUser): StudentRecord {
    const stmt = this.db.prepare(`
      INSERT INTO students (id, name, section, registered_at, biometric_consent, consent_updated_at, consent_note)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const consentDate = new Date().toISOString().slice(0, 10);
    stmt.run(
      student.id,
      student.name,
      student.section,
      student.registeredAt,
      student.biometricConsent ? 1 : 0,
      consentDate,
      student.consentNote ?? (student.biometricConsent ? 'Consent recorded during enrollment.' : 'Opted out of biometric scan.')
    );
    this.logAudit(
      actor.email,
      actor.role,
      'Student Enrolled',
      `Registered ${student.id} (${student.section}) · Biometric consent: ${student.biometricConsent ? 'Granted' : 'Declined'}.`
    );
    return { ...student, consentUpdatedAt: consentDate };
  }

  public updateStudent(oldId: string, updated: StudentRecord, actor: AuthUser): void {
    const nowDate = new Date().toISOString().slice(0, 10);
    if (oldId !== updated.id) {
      this.db.prepare(`
        INSERT INTO students (id, name, section, registered_at, biometric_consent, consent_updated_at, consent_note)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        updated.id,
        updated.name,
        updated.section,
        updated.registeredAt,
        updated.biometricConsent ? 1 : 0,
        nowDate,
        updated.consentNote ?? ''
      );
      this.db.prepare('UPDATE attendance SET student_id = ? WHERE student_id = ?').run(updated.id, oldId);
      this.db.prepare('DELETE FROM students WHERE id = ?').run(oldId);
    } else {
      this.db.prepare(`
        UPDATE students
        SET name = ?, section = ?, biometric_consent = ?, consent_updated_at = ?, consent_note = ?
        WHERE id = ?
      `).run(
        updated.name,
        updated.section,
        updated.biometricConsent ? 1 : 0,
        nowDate,
        updated.consentNote ?? '',
        oldId
      );
    }
    this.logAudit(
      actor.email,
      actor.role,
      'Student Updated',
      `Updated ${updated.id} (${updated.section}) · Biometric consent: ${updated.biometricConsent ? 'Granted' : 'Declined'}.`
    );
  }

  public updateStudentConsent(id: string, consent: boolean, note: string, actor: AuthUser): boolean {
    const nowDate = new Date().toISOString().slice(0, 10);
    const info = this.db
      .prepare('UPDATE students SET biometric_consent = ?, consent_updated_at = ?, consent_note = ? WHERE id = ?')
      .run(consent ? 1 : 0, nowDate, note, id);
    if (info.changes > 0) {
      this.logAudit(
        actor.email,
        actor.role,
        consent ? 'Biometric Consent Granted' : 'Biometric Consent Revoked',
        `Student ${id} consent set to ${consent ? 'granted' : 'revoked'} — ${note}`
      );
      return true;
    }
    return false;
  }

  public deleteStudent(id: string, actor: AuthUser): boolean {
    const info = this.db.prepare('DELETE FROM students WHERE id = ?').run(id);
    if (info.changes > 0) {
      this.logAudit(actor.email, actor.role, 'Student Deleted', `Removed student record ${id} and associated attendance rows from SQLite.`);
      return true;
    }
    return false;
  }

  // ── Attendance Mutations ────────────────────────────────────────────────────
  public setAttendance(
    date: string,
    studentId: string,
    status: AttendanceStatus,
    method: AttendanceMethod,
    confidence: number | null,
    actor: AuthUser
  ): AttendanceEntryMeta {
    const updatedAt = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO attendance (date, student_id, status, method, confidence, updated_by, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(date, student_id) DO UPDATE SET
          status = excluded.status,
          method = excluded.method,
          confidence = excluded.confidence,
          updated_by = excluded.updated_by,
          updated_at = excluded.updated_at
      `)
      .run(date, studentId, status, method, confidence, actor.name, updatedAt);

    return { status, method, confidence, updatedBy: actor.name, updatedAt };
  }

  public markAllAttendance(date: string, status: AttendanceStatus, section: string | undefined, actor: AuthUser): number {
    const rows = section
      ? (this.db.prepare('SELECT id FROM students WHERE section = ?').all(section) as Array<{ id: string }>)
      : (this.db.prepare('SELECT id FROM students').all() as Array<{ id: string }>);
    const updatedAt = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO attendance (date, student_id, status, method, confidence, updated_by, updated_at)
      VALUES (?, ?, ?, 'manual', NULL, ?, ?)
      ON CONFLICT(date, student_id) DO UPDATE SET
        status = excluded.status,
        method = 'manual',
        confidence = NULL,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `);
    for (const r of rows) {
      stmt.run(date, r.id, status, actor.name, updatedAt);
    }
    this.logAudit(
      actor.email,
      actor.role,
      'Bulk Attendance Updated',
      `Marked ${rows.length} students (${section ?? 'All Sections'}) as ${status} for ${date}.`
    );
    return rows.length;
  }

  public runSimulatedFaceRecognition(
    date: string,
    section: string | undefined,
    actor: AuthUser
  ): {
    matched: Array<{ id: string; name: string; section: string; confidence: number }>;
    skippedNoConsent: Array<{ id: string; name: string; section: string }>;
    absentOrUnseen: Array<{ id: string; name: string; section: string }>;
  } {
    const rows = section
      ? (this.db
          .prepare('SELECT id, name, section, biometric_consent FROM students WHERE section = ? ORDER BY id ASC')
          .all(section) as Array<{ id: string; name: string; section: string; biometric_consent: number }>)
      : (this.db
          .prepare('SELECT id, name, section, biometric_consent FROM students ORDER BY id ASC')
          .all() as Array<{ id: string; name: string; section: string; biometric_consent: number }>);

    const matched: Array<{ id: string; name: string; section: string; confidence: number }> = [];
    const skippedNoConsent: Array<{ id: string; name: string; section: string }> = [];
    const absentOrUnseen: Array<{ id: string; name: string; section: string }> = [];

    const nowIso = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO attendance (date, student_id, status, method, confidence, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(date, student_id) DO UPDATE SET
        status = excluded.status,
        method = excluded.method,
        confidence = excluded.confidence,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `);

    rows.forEach((student, idx) => {
      if (!student.biometric_consent) {
        skippedNoConsent.push({ id: student.id, name: student.name, section: student.section });
        return;
      }
      // Realistic simulated detection rate (~88% matched, ~12% not detected/absent)
      const isDetected = (idx + date.charCodeAt(date.length - 1)) % 8 !== 0;
      if (isDetected) {
        const confidence = Number((90.5 + ((idx * 17) % 85) / 10).toFixed(1));
        matched.push({ id: student.id, name: student.name, section: student.section, confidence });
        stmt.run(date, student.id, 'present', 'simulated-recognition', confidence, `${actor.name} (Sim CV)`, nowIso);
      } else {
        absentOrUnseen.push({ id: student.id, name: student.name, section: student.section });
        stmt.run(date, student.id, 'absent', 'simulated-recognition', null, `${actor.name} (Sim CV)`, nowIso);
      }
    });

    this.logAudit(
      actor.email,
      actor.role,
      'Simulated Recognition Run',
      `Date ${date} (${section ?? 'All Sections'}): ${matched.length} matched (sim), ${skippedNoConsent.length} skipped (no biometric consent), ${absentOrUnseen.length} absent. 0 camera frames saved.`,
      0
    );

    return { matched, skippedNoConsent, absentOrUnseen };
  }

  // ── Sessions, Audio & Insights Mutations ────────────────────────────────────
  public addSession(session: SessionEngagement, actor: AuthUser): void {
    this.db
      .prepare(`
        INSERT INTO sessions (
          id, date, topic, section, duration_minutes, participation_index,
          question_turns, group_discussion_minutes, instructor_talk_ratio,
          student_talk_ratio, silence_ratio, audio_activity_avg,
          timeline_json, is_simulated, observation
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        session.id,
        session.date,
        session.topic,
        session.section,
        session.durationMinutes,
        session.participationIndex,
        session.questionTurns,
        session.groupDiscussionMinutes,
        session.instructorTalkRatio,
        session.studentTalkRatio,
        session.silenceRatio,
        session.audioActivityAvg,
        JSON.stringify(session.timeline),
        1,
        session.observation
      );
    this.logAudit(actor.email, actor.role, 'Demo Session Added', `Added simulated session "${session.topic}" (${session.section}).`);
  }

  public addAudioAnalysis(record: AudioAnalysisRecord, actor: AuthUser): void {
    this.db
      .prepare(`
        INSERT INTO audio_analyses (
          id, title, created_at, source_type, duration_seconds, sample_rate,
          peak_level, avg_energy, speech_activity_percent, silence_percent,
          turn_count, interaction_rating, waveform_bars_json, summary, is_simulated_analysis
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        record.id,
        record.title,
        record.createdAt,
        record.sourceType,
        record.durationSeconds,
        record.sampleRate ?? null,
        record.peakLevel,
        record.avgEnergy,
        record.speechActivityPercent,
        record.silencePercent,
        record.turnCount,
        record.interactionRating,
        JSON.stringify(record.waveformBars),
        record.summary,
        1
      );
    this.logAudit(
      actor.email,
      actor.role,
      'Audio Summary Saved',
      `Stored amplitude envelope summary "${record.title}" (${record.sourceType}) — 0 bytes raw audio saved.`,
      0
    );
  }

  public deleteAudioAnalysis(id: string): boolean {
    const info = this.db.prepare('DELETE FROM audio_analyses WHERE id = ?').run(id);
    return info.changes > 0;
  }

  public saveAiInsights(insights: TeachingInsight[], actor: AuthUser): void {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO ai_insights (
        id, category, priority, title, explanation, recommendation,
        evidence, data_basis, source, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ins of insights) {
      stmt.run(
        ins.id,
        ins.category,
        ins.priority,
        ins.title,
        ins.explanation,
        ins.recommendation,
        ins.evidence,
        ins.dataBasis,
        ins.source ?? 'gemini-ai',
        ins.status,
        ins.createdAt ?? new Date().toISOString()
      );
    }
    this.logAudit(
      actor.email,
      actor.role,
      'AI Insights Generated',
      `Generated ${insights.length} Gemini teaching insights from privacy-sanitized aggregate stats (no names/images/audio sent).`
    );
  }

  public updateInsightFeedback(id: string, status: 'active' | 'acknowledged' | 'dismissed'): void {
    // Update AI insight table if it exists there
    this.db.prepare('UPDATE ai_insights SET status = ? WHERE id = ?').run(status, id);

    // Also update local-rule acknowledged/dismissed sets
    const ack = new Set(this.getSetting<string[]>('acknowledgedInsightIds', []));
    const dis = new Set(this.getSetting<string[]>('dismissedInsightIds', []));
    if (status === 'acknowledged') {
      ack.add(id);
      dis.delete(id);
    } else if (status === 'dismissed') {
      dis.add(id);
      ack.delete(id);
    } else {
      ack.delete(id);
      dis.delete(id);
    }
    this.setSetting('acknowledgedInsightIds', Array.from(ack));
    this.setSetting('dismissedInsightIds', Array.from(dis));
  }

  public restoreAllInsights(): void {
    this.db.prepare("UPDATE ai_insights SET status = 'active'").run();
    this.setSetting('acknowledgedInsightIds', []);
    this.setSetting('dismissedInsightIds', []);
  }

  public updatePrivacyPreferences(partial: Partial<PrivacyPreferences>, actor: AuthUser): PrivacyPreferences {
    const current = {
      ...DEFAULT_PRIVACY,
      ...this.getSetting<Partial<PrivacyPreferences>>('privacy', DEFAULT_PRIVACY),
    };
    const next: PrivacyPreferences = { ...current };
    if (typeof partial.offlineModeStrict === 'boolean') next.offlineModeStrict = partial.offlineModeStrict;
    if (typeof partial.minimizeStudentFields === 'boolean') next.minimizeStudentFields = partial.minimizeStudentFields;
    if (typeof partial.requireDeleteConfirmation === 'boolean') next.requireDeleteConfirmation = partial.requireDeleteConfirmation;
    if (typeof partial.allowLocalCameraPreview === 'boolean') next.allowLocalCameraPreview = partial.allowLocalCameraPreview;
    if (typeof partial.allowLocalMicrophone === 'boolean') next.allowLocalMicrophone = partial.allowLocalMicrophone;
    if (typeof partial.autoClearAudioWaveformOnExit === 'boolean') next.autoClearAudioWaveformOnExit = partial.autoClearAudioWaveformOnExit;
    if (typeof partial.classLabel === 'string') next.classLabel = partial.classLabel.slice(0, 80);
    if (typeof partial.instructorLabel === 'string') next.instructorLabel = partial.instructorLabel.slice(0, 80);
    // Retention policy is strictly Admin-only
    if (actor.role === 'admin' && typeof partial.retentionDays === 'number' && [30, 90, 180, 365].includes(partial.retentionDays)) {
      next.retentionDays = partial.retentionDays;
    }
    this.setSetting('privacy', next);
    this.logAudit(actor.email, actor.role, 'Privacy Settings Updated', `Offline strict: ${next.offlineModeStrict}, Retention: ${next.retentionDays}d.`);
    return next;
  }

  public clearAttendance(actor: AuthUser): void {
    this.db.exec('DELETE FROM attendance;');
    this.logAudit(actor.email, actor.role, 'Attendance Cleared', 'All attendance records removed from local SQLite database.');
  }

  public clearAudioAnalyses(actor: AuthUser): void {
    this.db.exec('DELETE FROM audio_analyses;');
    this.logAudit(actor.email, actor.role, 'Audio Summaries Cleared', 'All saved amplitude summaries removed from SQLite.');
  }

  public wipeAllClassroomData(actor: AuthUser): void {
    this.db.exec('DELETE FROM attendance; DELETE FROM students; DELETE FROM sessions; DELETE FROM audio_analyses; DELETE FROM ai_insights;');
    this.setSetting('acknowledgedInsightIds', []);
    this.setSetting('dismissedInsightIds', []);
    this.logAudit(actor.email, actor.role, 'Full Data Wipe (Admin)', 'Permanently purged all classroom records from SQLite database.');
  }

  // Builds a strictly anonymized summary safe to send to Gemini API (no PII, names, IDs, images, or audio)
  public buildAnonymizedSummaryPayload(): {
    payloadText: string;
    sanitizedObject: Record<string, unknown>;
  } {
    const state = this.getFullState('teacher');
    const totalStudents = state.students.length;
    const consentedCount = state.students.filter((s) => s.biometricConsent).length;
    const dates = Object.keys(state.attendance).sort();

    let totalPresent = 0;
    let totalAbsent = 0;
    dates.forEach((d) => {
      Object.values(state.attendance[d]).forEach((status) => {
        if (status === 'present') totalPresent += 1;
        else totalAbsent += 1;
      });
    });
    const overallRate = totalPresent + totalAbsent > 0 ? Math.round((totalPresent / (totalPresent + totalAbsent)) * 100) : 0;

    const latestDate = dates[dates.length - 1] ?? null;
    const latestDay = latestDate ? state.attendance[latestDate] : {};
    const latestPresent = Object.values(latestDay).filter((s) => s === 'present').length;
    const latestAbsent = Object.values(latestDay).filter((s) => s === 'absent').length;

    const sectionStats = Array.from(new Set(state.students.map((s) => s.section))).map((sec) => {
      const secIds = new Set(state.students.filter((s) => s.section === sec).map((s) => s.id));
      let p = 0;
      let a = 0;
      dates.forEach((d) => {
        Object.entries(state.attendance[d]).forEach(([sid, st]) => {
          if (!secIds.has(sid)) return;
          if (st === 'present') p += 1;
          else a += 1;
        });
      });
      return {
        section: sec,
        studentCount: secIds.size,
        attendanceRatePct: p + a > 0 ? Math.round((p / (p + a)) * 100) : 0,
      };
    });

    const sessionSummaries = state.sessions.slice(-6).map((s) => ({
      topic: s.topic,
      section: s.section,
      date: s.date,
      participationIndex: s.participationIndex,
      questionTurns: s.questionTurns,
      groupDiscussionMinutes: s.groupDiscussionMinutes,
      instructorTalkRatioPct: s.instructorTalkRatio,
      studentTalkRatioPct: s.studentTalkRatio,
      simulated: true,
    }));

    const sanitizedObject = {
      privacyNote: 'Zero student names, IDs, images, or audio recordings included.',
      classLabel: state.privacy.classLabel,
      totalRegisteredStudents: totalStudents,
      biometricConsentedStudents: consentedCount,
      recordedClassDays: dates.length,
      overallAttendanceRatePct: overallRate,
      latestSessionAttendance: {
        date: latestDate,
        present: latestPresent,
        absent: latestAbsent,
      },
      sectionBreakdown: sectionStats,
      recentSimulatedSessions: sessionSummaries,
      savedAudioSummaryProfiles: state.audioAnalyses.slice(0, 4).map((a) => ({
        profile: a.interactionRating,
        speechActivityPct: a.speechActivityPercent,
        turnCount: a.turnCount,
        simulated: true,
      })),
    };

    return {
      sanitizedObject,
      payloadText: JSON.stringify(sanitizedObject, null, 2),
    };
  }
}

export const sqliteDb = new ClassPulseSQLiteDB();
