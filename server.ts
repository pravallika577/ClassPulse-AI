import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  AttendanceMethod,
  AttendanceStatus,
  AudioAnalysisRecord,
  AuthUser,
  SessionEngagement,
  StudentRecord,
} from './src/types/classpulse.ts';
import {
  askClassroomAssistant,
  generateStructuredTeachingInsights,
  isGeminiConfigured,
} from './server/geminiInsights.ts';
import { sqliteDb } from './server/sqliteDb.ts';

interface AuthedRequest extends Request {
  user?: AuthUser;
  rawToken?: string;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = sqliteDb.getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.user = user;
  req.rawToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission is required for this action.' });
    return;
  }
  next();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidDateISO(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ── Public Health & Auth Status ─────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'ClassPulse AI',
      storageEngine: 'SQLite (Local)',
      rawMediaStoredBytes: 0,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      hasAdminAccount: sqliteDb.hasAdminAccount(),
      envAdminConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      totalUsers: sqliteDb.getUserCount(),
      sqliteReady: true,
      dbPath: sqliteDb.getDbDisplayPath(),
      geminiConfigured: isGeminiConfigured(),
    });
  });

  // First-run atomic Admin claim route (locks permanently once any admin exists)
  app.post('/api/auth/setup-admin', (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid administrator email address.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter a full name (at least 2 characters).' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (sqliteDb.hasAdminAccount()) {
      res.status(403).json({ error: 'Administrator setup is already locked. Please sign in.' });
      return;
    }
    try {
      const user = sqliteDb.createAdminFirstRun(email, name, password);
      const token = sqliteDb.createSessionToken(user.id);
      res.status(201).json({ token, user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create administrator account.';
      res.status(409).json({ error: msg });
    }
  });

  // Teacher self-registration (strictly scoped to 'teacher' role)
  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your display name (at least 2 characters).' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    try {
      const user = sqliteDb.registerTeacher(email, name, password);
      const token = sqliteDb.createSessionToken(user.id);
      res.status(201).json({ token, user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create teacher account.';
      res.status(409).json({ error: msg });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const user = sqliteDb.authenticateUser(email, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = sqliteDb.createSessionToken(user.id);
    sqliteDb.logAudit(user.email, user.role, 'User Signed In', 'Authenticated against local SQLite credentials.');
    res.json({ token, user });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.rawToken) {
      sqliteDb.revokeSessionToken(req.rawToken);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  // ── Full Classroom State (Authenticated) ────────────────────────────────────
  app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
    const state = sqliteDb.getFullState(req.user!.role);
    res.json({
      state,
      system: {
        storageEngine: 'SQLite (Local)',
        dbPath: sqliteDb.getDbDisplayPath(),
        rawMediaStoredBytes: 0,
        geminiConfigured: isGeminiConfigured(),
        connectedOnline: true,
      },
    });
  });

  // ── Students & Biometric Consent ────────────────────────────────────────────
  app.post('/api/students', requireAuth, (req: AuthedRequest, res) => {
    const { id, name, section, registeredAt, biometricConsent, consentNote } = req.body ?? {};
    const cleanId = String(id ?? '').trim().toUpperCase();
    const cleanName = String(name ?? '').trim();
    const cleanSection = String(section ?? 'Section A').trim();
    if (!cleanId || cleanName.length < 2) {
      res.status(400).json({ error: 'Valid student ID and name are required.' });
      return;
    }
    try {
      const saved = sqliteDb.addStudent(
        {
          id: cleanId,
          name: cleanName,
          section: cleanSection,
          registeredAt: isValidDateISO(String(registeredAt))
            ? String(registeredAt)
            : new Date().toISOString().slice(0, 10),
          biometricConsent: Boolean(biometricConsent),
          consentNote: typeof consentNote === 'string' ? consentNote.slice(0, 200) : '',
        } as StudentRecord,
        req.user!
      );
      res.status(201).json({ student: saved });
    } catch {
      res.status(409).json({ error: `Student ID "${cleanId}" already exists in SQLite.` });
    }
  });

  app.put('/api/students/:oldId', requireAuth, (req: AuthedRequest, res) => {
    const oldId = req.params.oldId;
    const { id, name, section, registeredAt, biometricConsent, consentNote } = req.body ?? {};
    const cleanId = String(id ?? oldId).trim().toUpperCase();
    const cleanName = String(name ?? '').trim();
    if (!cleanId || cleanName.length < 2) {
      res.status(400).json({ error: 'Valid student ID and name are required.' });
      return;
    }
    try {
      sqliteDb.updateStudent(
        oldId,
        {
          id: cleanId,
          name: cleanName,
          section: String(section ?? 'Section A').trim(),
          registeredAt: isValidDateISO(String(registeredAt))
            ? String(registeredAt)
            : new Date().toISOString().slice(0, 10),
          biometricConsent: Boolean(biometricConsent),
          consentNote: typeof consentNote === 'string' ? consentNote.slice(0, 200) : '',
        },
        req.user!
      );
      res.json({ ok: true });
    } catch {
      res.status(409).json({ error: 'Could not update student record (ID may already exist).' });
    }
  });

  app.patch('/api/students/:id/consent', requireAuth, (req: AuthedRequest, res) => {
    const consent = Boolean(req.body?.biometricConsent);
    const note =
      typeof req.body?.consentNote === 'string' && req.body.consentNote.trim()
        ? req.body.consentNote.trim().slice(0, 200)
        : consent
        ? 'Opt-in consent granted for local recognition simulation.'
        : 'Biometric consent revoked; manual attendance only.';
    const updated = sqliteDb.updateStudentConsent(req.params.id, consent, note, req.user!);
    if (!updated) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/students/:id', requireAuth, (req: AuthedRequest, res) => {
    const ok = sqliteDb.deleteStudent(req.params.id, req.user!);
    if (!ok) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ── Attendance & Automated Recognition Simulation ───────────────────────────
  app.post('/api/attendance', requireAuth, (req: AuthedRequest, res) => {
    const { date, studentId, status, method, confidence } = req.body ?? {};
    const validStatus: AttendanceStatus | null =
      status === 'present' || status === 'absent' ? status : null;
    const validMethod: AttendanceMethod =
      method === 'simulated-recognition' ? 'simulated-recognition' : 'manual';
    if (!isValidDateISO(String(date)) || !studentId || !validStatus) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD), studentId, and status are required.' });
      return;
    }
    try {
      const meta = sqliteDb.setAttendance(
        String(date),
        String(studentId),
        validStatus,
        validMethod,
        typeof confidence === 'number' ? confidence : null,
        req.user!
      );
      res.json({ meta });
    } catch {
      res.status(400).json({ error: 'Could not save attendance (student may not exist).' });
    }
  });

  app.post('/api/attendance/bulk', requireAuth, (req: AuthedRequest, res) => {
    const { date, status, section } = req.body ?? {};
    const validStatus: AttendanceStatus | null =
      status === 'present' || status === 'absent' ? status : null;
    if (!isValidDateISO(String(date)) || !validStatus) {
      res.status(400).json({ error: 'Valid date and status are required.' });
      return;
    }
    const count = sqliteDb.markAllAttendance(
      String(date),
      validStatus,
      typeof section === 'string' && section !== 'all' ? section : undefined,
      req.user!
    );
    res.json({ updatedCount: count });
  });

  app.post('/api/attendance/simulate-recognition', requireAuth, (req: AuthedRequest, res) => {
    const { date, section } = req.body ?? {};
    if (!isValidDateISO(String(date))) {
      res.status(400).json({ error: 'Valid date (YYYY-MM-DD) is required.' });
      return;
    }
    const result = sqliteDb.runSimulatedFaceRecognition(
      String(date),
      typeof section === 'string' && section !== 'all' ? section : undefined,
      req.user!
    );
    res.json({
      simulated: true,
      note: 'Simulated recognition pipeline — zero camera frames stored or transmitted. Students without biometric consent were strictly skipped.',
      ...result,
    });
  });

  // ── Sessions & Audio Summaries ──────────────────────────────────────────────
  app.post('/api/sessions', requireAuth, (req: AuthedRequest, res) => {
    const session = req.body?.session as SessionEngagement | undefined;
    if (!session || !session.id || !session.topic) {
      res.status(400).json({ error: 'Invalid session payload.' });
      return;
    }
    sqliteDb.addSession(session, req.user!);
    res.status(201).json({ session });
  });

  app.post('/api/audio', requireAuth, (req: AuthedRequest, res) => {
    const record = req.body?.record as AudioAnalysisRecord | undefined;
    if (!record || !record.id || !record.title) {
      res.status(400).json({ error: 'Invalid audio analysis summary payload.' });
      return;
    }
    sqliteDb.addAudioAnalysis(record, req.user!);
    res.status(201).json({ record });
  });

  app.delete('/api/audio/:id', requireAuth, (req: AuthedRequest, res) => {
    const ok = sqliteDb.deleteAudioAnalysis(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Audio summary not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // ── AI Teaching Insights (Gemini + Local Rule Feedback) ─────────────────────
  app.get('/api/ai/payload-preview', requireAuth, (_req, res) => {
    const { sanitizedObject } = sqliteDb.buildAnonymizedSummaryPayload();
    res.json({ sanitizedObject });
  });

  app.post('/api/ai/generate-insights', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const state = sqliteDb.getFullState(req.user!.role);
      if (state.privacy.offlineModeStrict && req.body?.allowOnlineOnce !== true) {
        res.status(409).json({
          error:
            'Strict Offline Mode is enabled in Privacy Settings. Confirm one-time anonymized Gemini request or disable Strict Offline Mode.',
        });
        return;
      }
      const { payloadText } = sqliteDb.buildAnonymizedSummaryPayload();
      const generated = await generateStructuredTeachingInsights(payloadText);
      sqliteDb.saveAiInsights(generated, req.user!);
      res.json({ insights: generated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI teaching insights.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/ai/ask', requireAuth, async (req: AuthedRequest, res) => {
    const question = String(req.body?.question ?? '').trim();
    if (!question) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }
    try {
      const state = sqliteDb.getFullState(req.user!.role);
      if (state.privacy.offlineModeStrict && req.body?.allowOnlineOnce !== true) {
        res.status(409).json({
          error:
            'Strict Offline Mode is active. Enable one-time anonymized AI query to consult Gemini.',
        });
        return;
      }
      const { payloadText } = sqliteDb.buildAnonymizedSummaryPayload();
      const answer = await askClassroomAssistant(question, payloadText);
      res.json({ answer });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
      res.status(502).json({ error: msg });
    }
  });

  app.patch('/api/insights/:id/status', requireAuth, (req, res) => {
    const status = req.body?.status;
    if (status !== 'active' && status !== 'acknowledged' && status !== 'dismissed') {
      res.status(400).json({ error: 'Status must be active, acknowledged, or dismissed.' });
      return;
    }
    sqliteDb.updateInsightFeedback(req.params.id, status);
    res.json({ ok: true });
  });

  app.post('/api/insights/restore', requireAuth, (_req, res) => {
    sqliteDb.restoreAllInsights();
    res.json({ ok: true });
  });

  // ── Privacy, Audit Logs, Users & Admin Controls ─────────────────────────────
  app.put('/api/privacy/settings', requireAuth, (req: AuthedRequest, res) => {
    const next = sqliteDb.updatePrivacyPreferences(req.body ?? {}, req.user!);
    res.json({ privacy: next });
  });

  app.get('/api/audit', requireAuth, (_req, res) => {
    res.json({ logs: sqliteDb.getAuditLogs(60) });
  });

  app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
    res.json({ users: sqliteDb.listUsers() });
  });

  app.post('/api/privacy/clear-attendance', requireAuth, (req: AuthedRequest, res) => {
    sqliteDb.clearAttendance(req.user!);
    res.json({ ok: true });
  });

  app.post('/api/privacy/clear-audio', requireAuth, (req: AuthedRequest, res) => {
    sqliteDb.clearAudioAnalyses(req.user!);
    res.json({ ok: true });
  });

  app.post('/api/privacy/reset-sample', requireAuth, (req: AuthedRequest, res) => {
    sqliteDb.populateSampleClassroomData(req.user!.email, req.user!.role);
    res.json({ ok: true });
  });

  // Strictly Admin-Only permanent data wipe
  app.post('/api/privacy/wipe-all', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    sqliteDb.wipeAllClassroomData(req.user!);
    res.json({ ok: true });
  });

  // ── Vite Middleware / Static Production Assets ──────────────────────────────
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClassPulse AI running on http://localhost:${port} (SQLite: data/classpulse.sqlite)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassPulse AI server:', err);
  process.exit(1);
});
