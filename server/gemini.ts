import { GoogleGenAI } from '@google/genai';
import type { AgentName, AttendanceRecord, Insight, SessionRecord, TelemetryFrame } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured. Check your Settings > Secrets panel.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function askPedagogicalCopilot(question: string, groundingSummary: string): Promise<string> {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are the ClassPulse AI Pedagogical Copilot. Answer instructor questions concisely, clearly, and practically in 2-5 short sentences or tight bullet points using only the privacy-safe classroom metrics provided below. Never fabricate raw student names or claim to have accessed video/audio recordings—only anonymous seat tokens and scalar DSP metrics exist.',
    input: `Classroom Telemetry Context:\n${groundingSummary}\n\nInstructor Question: ${question}`,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response. Please try rephrasing your question.');
  }
  return text;
}

interface GeneratedInsightPayload {
  agent: AgentName;
  severity: 'info' | 'warning' | 'action';
  title: string;
  summary: string;
  recommendation: string;
  metricContext: string;
}

export async function generateMultiAgentInsights(params: {
  session: SessionRecord;
  telemetry: TelemetryFrame[];
  attendance: AttendanceRecord[];
}): Promise<Array<Omit<Insight, 'id' | 'createdAt' | 'status' | 'sessionId'>>> {
  const ai = getGeminiClient();
  const { session, telemetry, attendance } = params;

  const frontAvg =
    telemetry.length > 0
      ? Math.round(telemetry.reduce((s, f) => s + f.zoneOccupancy.front, 0) / telemetry.length)
      : 0;
  const middleAvg =
    telemetry.length > 0
      ? Math.round(telemetry.reduce((s, f) => s + f.zoneOccupancy.middle, 0) / telemetry.length)
      : 0;
  const backAvg =
    telemetry.length > 0
      ? Math.round(telemetry.reduce((s, f) => s + f.zoneOccupancy.back, 0) / telemetry.length)
      : 0;
  const avgDb =
    telemetry.length > 0
      ? Math.round((telemetry.reduce((s, f) => s + f.rmsDb, 0) / telemetry.length) * 10) / 10
      : -30;

  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const lateCount = attendance.filter((a) => a.status === 'late').length;
  const absentCount = attendance.filter((a) => a.status === 'absent').length;

  const sessionSummary = `Course: ${session.courseCode} - ${session.courseTitle}
Session: ${session.title} (${session.date})
Mode: ${session.mode}
Telemetry frames: ${telemetry.length}
Average engagement: ${session.avgEngagement}%
Average attention: ${session.avgAttention}%
Average speaking ratio: ${session.avgSpeakingRatio}%
Q&A bursts: ${session.qaBurstsCount}
Average RMS audio level: ${avgDb} dB
Zone occupancy avg -> Front: ${frontAvg}%, Middle: ${middleAvg}%, Back: ${backAvg}%
Attendance -> Present: ${presentCount}, Late: ${lateCount}, Absent: ${absentCount} (${session.attendanceRate}% attended)`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You coordinate four cooperative classroom analysis agents: "Vision Signal Agent", "Audio DSP Agent", "Attendance Agent", and "Pedagogical Advisor". Return exactly 4 concise, actionable, privacy-safe insights (one per agent) grounded strictly in the provided scalar metrics.',
    input: `Analyze this completed/active session and output one insight for each of the four agents:\n\n${sessionSummary}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            agent: {
              type: 'string',
              enum: [
                'Vision Signal Agent',
                'Audio DSP Agent',
                'Attendance Agent',
                'Pedagogical Advisor',
              ],
            },
            severity: {
              type: 'string',
              enum: ['info', 'warning', 'action'],
            },
            title: { type: 'string' },
            summary: { type: 'string' },
            recommendation: { type: 'string' },
            metricContext: { type: 'string' },
          },
          required: ['agent', 'severity', 'title', 'summary', 'recommendation', 'metricContext'],
        },
      },
    },
  });

  const jsonStr = interaction.output_text?.trim();
  if (!jsonStr) {
    throw new Error('Gemini did not return structured agent insights.');
  }

  const parsed = JSON.parse(jsonStr) as GeneratedInsightPayload[];
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Gemini returned an unexpected insight format.');
  }

  return parsed.slice(0, 4).map((item) => ({
    courseCode: session.courseCode,
    agent: item.agent,
    severity: item.severity,
    title: item.title,
    summary: item.summary,
    recommendation: item.recommendation,
    metricContext: item.metricContext,
    generatedBy: 'gemini',
  }));
}
