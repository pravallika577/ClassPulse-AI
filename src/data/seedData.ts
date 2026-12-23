import type {
  AttendanceMap,
  AudioAnalysisRecord,
  ClassPulseState,
  SessionEngagement,
  StudentRecord,
} from '../types/classpulse.ts';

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

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeedState(): ClassPulseState {
  const dates = getRecentSchoolDates(18);
  const startDate = dates[0];

  const students: StudentRecord[] = [
    { id: 'CP-2026-001', name: 'Aarav Nair', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-002', name: 'Maya Patel', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-003', name: 'Liam O’Connor', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-004', name: 'Sofia Morales', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-005', name: 'Noah Kim', section: 'Section A', registeredAt: startDate, biometricConsent: false, consentUpdatedAt: startDate },
    { id: 'CP-2026-006', name: 'Ananya Reddy', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-007', name: 'Ethan Brooks', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-008', name: 'Zara Hassan', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-009', name: 'Lucas Fernandez', section: 'Section A', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-010', name: 'Chloe Nguyen', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-011', name: 'Daniel Adeyemi', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-012', name: 'Priya Sharma', section: 'Section B', registeredAt: startDate, biometricConsent: false, consentUpdatedAt: startDate },
    { id: 'CP-2026-013', name: 'Hannah Lindqvist', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-014', name: 'Mateo Silva', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-015', name: 'Grace Tan', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-016', name: 'Rohan Kulkarni', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-017', name: 'Claire Dubois', section: 'Section B', registeredAt: startDate, biometricConsent: true, consentUpdatedAt: startDate },
    { id: 'CP-2026-018', name: 'Omar Farooq', section: 'Section B', registeredAt: startDate, biometricConsent: false, consentUpdatedAt: startDate },
  ];

  // Deterministic realistic attendance generation so a few students show patterns insights can detect
  const attendance: AttendanceMap = {};
  dates.forEach((date, dayIdx) => {
    const dayMap: Record<string, 'present' | 'absent'> = {};
    students.forEach((student, sIdx) => {
      // Create varied attendance patterns (e.g., sIdx 6 and 13 miss slightly more frequently)
      let absent = false;
      if (sIdx === 6 && (dayIdx % 3 === 1 || dayIdx === dates.length - 1)) absent = true;
      else if (sIdx === 13 && (dayIdx % 4 === 2 || dayIdx === dates.length - 2)) absent = true;
      else if (sIdx === 17 && dayIdx % 5 === 0) absent = true;
      else if ((sIdx * 7 + dayIdx * 13) % 19 === 0) absent = true;
      else if (dayIdx === dates.length - 1 && (sIdx === 4 || sIdx === 11)) absent = true;

      dayMap[student.id] = absent ? 'absent' : 'present';
    });
    attendance[date] = dayMap;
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

  const sessions: SessionEngagement[] = sessionConfigs.map((cfg, idx) => {
    const dateIdx = Math.max(0, dates.length - sessionConfigs.length + idx);
    return {
      id: `SES-${101 + idx}`,
      date: dates[dateIdx],
      topic: cfg.topic,
      section: cfg.section,
      durationMinutes: 50,
      participationIndex: cfg.p,
      questionTurns: cfg.q,
      groupDiscussionMinutes: cfg.d,
      instructorTalkRatio: cfg.iTalk,
      studentTalkRatio: cfg.sTalk,
      silenceRatio: cfg.sil,
      audioActivityAvg: cfg.audio,
      timeline: buildTimeline(cfg.p - 6, cfg.audio - 4, idx),
      isSimulated: true,
      observation: cfg.obs,
    };
  });

  const makeBars = (seed: number, len = 48): number[] =>
    Array.from({ length: len }, (_, i) => {
      const env = Math.sin((i / len) * Math.PI) * 0.55 + 0.45;
      const val = Math.abs(Math.sin(i * 0.45 + seed) * 0.65 + Math.cos(i * 1.13 + seed) * 0.35);
      return Math.max(10, Math.min(96, Math.round(val * env * 100)));
    });

  const audioAnalyses: AudioAnalysisRecord[] = [
    {
      id: 'AUD-201',
      title: 'Demo Seminar Clip — Case Synthesis',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      sourceType: 'simulated-demo',
      durationSeconds: 185,
      sampleRate: 44100,
      peakLevel: 84,
      avgEnergy: 62,
      speechActivityPercent: 78,
      silencePercent: 22,
      turnCount: 16,
      interactionRating: 'High Interaction',
      waveformBars: makeBars(1.4),
      summary:
        'Simulated demonstration output: alternating speech bursts suggest active classroom turn-taking with brief reflective pauses.',
      isSimulatedAnalysis: true,
    },
    {
      id: 'AUD-202',
      title: 'Demo Lecture Segment — Matrix Proofs',
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
      sourceType: 'simulated-demo',
      durationSeconds: 240,
      sampleRate: 44100,
      peakLevel: 71,
      avgEnergy: 46,
      speechActivityPercent: 86,
      silencePercent: 14,
      turnCount: 5,
      interactionRating: 'Mostly Lecture',
      waveformBars: makeBars(3.7),
      summary:
        'Simulated demonstration output: continuous single-channel cadence with fewer pauses may benefit from scheduled student check-ins.',
      isSimulatedAnalysis: true,
    },
  ];

  return {
    version: 1,
    students,
    attendance,
    sessions,
    audioAnalyses,
    dismissedInsightIds: [],
    acknowledgedInsightIds: [],
    role: 'teacher',
    privacy: {
      offlineModeStrict: true,
      minimizeStudentFields: true,
      requireDeleteConfirmation: true,
      allowLocalCameraPreview: false,
      allowLocalMicrophone: true,
      autoClearAudioWaveformOnExit: false,
      retentionDays: 90,
      classLabel: 'Applied Data & AI Literacy',
      instructorLabel: 'Prof. R. Verma',
    },
    lastUpdated: new Date().toISOString(),
  };
}
